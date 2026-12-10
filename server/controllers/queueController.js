import mongoose from 'mongoose';
import QRCode from 'qrcode';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import { NOTIFICATION_TYPES } from '../models/Notification.js';
import Queue from '../models/Queue.js';
import QueueTicket, {
  ACTIVE_TICKET_STATUSES,
  TICKET_STATUSES,
} from '../models/QueueTicket.js';
import Service from '../models/Service.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import User, { USER_ROLES } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import { estimateTravel } from '../services/routingService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyBusinessAndBranchAccess } from '../utils/businessAuth.js';
import { getIO } from '../utils/socketRegistry.js';

const formatTicketNumber = (prefix, seq) =>
  `${prefix || 'Q'}-${String(seq).padStart(3, '0')}`;

const computeQueueLoad = (waitingCount, maxActiveTickets = 0) => {
  if (maxActiveTickets > 0) {
    const ratio = waitingCount / maxActiveTickets;
    if (ratio >= 0.8) return 'HIGH';
    if (ratio >= 0.4) return 'MODERATE';
    return 'LOW';
  }
  if (waitingCount >= 10) return 'HIGH';
  if (waitingCount >= 4) return 'MODERATE';
  return 'LOW';
};

const VALID_TICKET_TRANSITIONS = {
  [TICKET_STATUSES.WAITING]: [
    TICKET_STATUSES.CALLED,
    TICKET_STATUSES.CANCELLED,
    TICKET_STATUSES.NO_SHOW,
  ],
  [TICKET_STATUSES.CALLED]: [
    TICKET_STATUSES.SERVING,
    TICKET_STATUSES.COMPLETED,
    TICKET_STATUSES.CANCELLED,
    TICKET_STATUSES.NO_SHOW,
  ],
  [TICKET_STATUSES.SERVING]: [
    TICKET_STATUSES.COMPLETED,
    TICKET_STATUSES.CANCELLED,
    TICKET_STATUSES.NO_SHOW,
  ],
  [TICKET_STATUSES.COMPLETED]: [],
  [TICKET_STATUSES.CANCELLED]: [],
  [TICKET_STATUSES.NO_SHOW]: [],
};

/**
 * Compute average service duration from recent COMPLETED tickets when >= 3 samples exist,
 * falling back to the queue's configured averageServiceMinutes.
 */
const getEffectiveAvgServiceMinutes = async (queue) => {
  const recentCompleted = await QueueTicket.find({
    queue: queue._id,
    status: TICKET_STATUSES.COMPLETED,
    calledAt: { $ne: null },
    completedAt: { $ne: null },
  })
    .select('calledAt completedAt')
    .sort({ completedAt: -1 })
    .limit(20);

  const validSamples = recentCompleted
    .map((t) => (t.completedAt.getTime() - t.calledAt.getTime()) / 60000)
    .filter((mins) => mins >= 1 && mins <= 240);

  if (validSamples.length >= 3) {
    const avg = validSamples.reduce((sum, m) => sum + m, 0) / validSamples.length;
    return Math.round(avg);
  }

  return queue.averageServiceMinutes || 15;
};

const computeQueueMetrics = async (queue) => {
  const [waitingTickets, avgMinutes] = await Promise.all([
    QueueTicket.find({
      queue: queue._id,
      status: TICKET_STATUSES.WAITING,
    }).sort({ priority: -1, sequenceNumber: 1 }),
    getEffectiveAvgServiceMinutes(queue),
  ]);

  return waitingTickets.map((ticket, index) => {
    const estimatedWaitMinutes = index * avgMinutes;
    return {
      ticket,
      position: index + 1,
      estimatedWaitMinutes,
      estimatedCompletionAt: new Date(
        Date.now() + (estimatedWaitMinutes + avgMinutes) * 60000
      ),
    };
  });
};

const buildArrivalEstimate = async ({ customerUser, branch, queueWaitMinutes, travelMode }) => {
  const travel = await estimateTravel({
    originLat: customerUser?.address?.latitude ?? null,
    originLng: customerUser?.address?.longitude ?? null,
    destLat: branch?.location?.latitude ?? null,
    destLng: branch?.location?.longitude ?? null,
    mode: travelMode,
  });

  const travelMinutes = travel.available ? travel.durationMinutes : null;
  const totalEstimatedMinutes =
    travelMinutes !== null ? travelMinutes + (queueWaitMinutes || 0) : null;

  return {
    available: travel.available,
    mode: travel.mode,
    travelMinutes,
    distanceMeters: travel.distanceMeters,
    queueWaitMinutes: queueWaitMinutes || 0,
    totalEstimatedMinutes,
    reason: travel.reason || '',
    updatedAt: travel.updatedAt,
    disclaimer: 'Informational estimate only; actual travel and wait times may vary.',
  };
};

const emitQueueSnapshot = async (queue) => {
  const io = getIO();
  if (!io) return;

  const metrics = await computeQueueMetrics(queue);
  const servingOrCalled = await QueueTicket.find({
    queue: queue._id,
    status: { $in: [TICKET_STATUSES.CALLED, TICKET_STATUSES.SERVING] },
  })
    .select('ticketNumber status sequenceNumber calledAt')
    .sort({ sequenceNumber: 1 });

  // Emit public-safe snapshot (no private customer emails/IDs)
  io.to(`queue:${queue._id.toString()}`).emit('queue:updated', {
    queueId: queue._id.toString(),
    waitingCount: metrics.length,
    activeTickets: servingOrCalled.map((t) => ({
      id: t._id.toString(),
      ticketNumber: t.ticketNumber,
      status: t.status,
      calledAt: t.calledAt,
    })),
    waitingTickets: metrics.map((m) => ({
      id: m.ticket._id.toString(),
      ticketNumber: m.ticket.ticketNumber,
      position: m.position,
      estimatedWaitMinutes: m.estimatedWaitMinutes,
    })),
  });

  // Notify each customer with a private position update on their personal user room
  for (const m of metrics) {
    if (m.ticket.customer) {
      io.to(`user:${m.ticket.customer.toString()}`).emit('ticket:position', {
        ticketId: m.ticket._id.toString(),
        queueId: queue._id.toString(),
        ticketNumber: m.ticket.ticketNumber,
        position: m.position,
        estimatedWaitMinutes: m.estimatedWaitMinutes,
      });
    }
  }
};

/**
 * POST /api/queues
 * Business owner or authorized staff creates a queue for an approved business branch.
 */
export const createQueue = asyncHandler(async (req, res) => {
  const { businessId, branchId, serviceId, name, ticketPrefix, averageServiceMinutes } =
    req.body;

  if (!businessId || !branchId || !name || !String(name).trim()) {
    res.status(400);
    throw new Error('businessId, branchId, and name are required');
  }

  await verifyBusinessAndBranchAccess(businessId, branchId, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageQueues',
  });

  if (!mongoose.isValidObjectId(branchId)) {
    res.status(400);
    throw new Error('Invalid branchId');
  }

  const branch = await Branch.findOne({ _id: branchId, business: businessId });
  if (!branch || !branch.isActive) {
    res.status(404);
    throw new Error('Active branch not found for this business');
  }

  let validServiceId = null;
  if (serviceId) {
    if (!mongoose.isValidObjectId(serviceId)) {
      res.status(400);
      throw new Error('Invalid serviceId');
    }
    const service = await Service.findOne({
      _id: serviceId,
      business: businessId,
      isActive: true,
    });
    if (!service) {
      res.status(404);
      throw new Error('Active service not found for this business');
    }
    validServiceId = service._id;
  }

  const queue = await Queue.create({
    business: businessId,
    branch: branch._id,
    service: validServiceId,
    name: String(name).trim(),
    ticketPrefix: ticketPrefix ? String(ticketPrefix).trim().toUpperCase() : 'Q',
    averageServiceMinutes: averageServiceMinutes ? Number(averageServiceMinutes) : 15,
  });

  await queue.populate([
    { path: 'branch', select: 'branchName city' },
    { path: 'service', select: 'serviceName durationMinutes' },
  ]);

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'QUEUE_CREATED',
    entityType: 'Queue',
    entityId: queue._id,
    business: businessId,
    branch: branch._id,
    metadata: { name: queue.name },
  });

  return res.status(201).json({
    status: 'success',
    message: 'Queue created',
    queue,
  });
});

/**
 * GET /api/queues/manage
 * List queues managed by the authenticated owner or staff (scoped to owned/assigned branches).
 */
export const getManagedQueues = asyncHandler(async (req, res) => {
  const { businessId, branchId } = req.query;
  const filter = {};

  if (req.user.role === USER_ROLES.BUSINESS_OWNER) {
    const ownedBusinesses = await Business.find({ owner: req.user.id }).select('_id');
    const ownedIds = ownedBusinesses.map((b) => b._id.toString());

    if (businessId) {
      if (!ownedIds.includes(String(businessId))) {
        res.status(403);
        throw new Error('Access denied. You do not own this business.');
      }
      filter.business = businessId;
    } else {
      filter.business = { $in: ownedIds };
    }

    if (branchId) {
      filter.branch = branchId;
    }
  } else if (req.user.role === USER_ROLES.BUSINESS_STAFF) {
    const memberships = await StaffMembership.find({
      user: req.user.id,
      status: STAFF_STATUSES.ACTIVE,
    });

    if (memberships.length === 0) {
      return res.status(200).json({ status: 'success', queues: [] });
    }

    const assignedBranchIds = memberships.flatMap((m) =>
      m.assignedBranches.map((id) => id.toString())
    );

    if (branchId) {
      if (!assignedBranchIds.includes(String(branchId))) {
        res.status(403);
        throw new Error('Access denied. You are not assigned to this branch.');
      }
      filter.branch = branchId;
    } else {
      filter.branch = { $in: assignedBranchIds };
    }

    if (businessId) {
      const hasBiz = memberships.some((m) => m.business.toString() === String(businessId));
      if (!hasBiz) {
        res.status(403);
        throw new Error('Access denied. You are not assigned to this business.');
      }
      filter.business = businessId;
    }
  }

  const queues = await Queue.find(filter)
    .populate('business', 'businessName')
    .populate('branch', 'branchName city')
    .populate('service', 'serviceName durationMinutes')
    .sort({ createdAt: -1 });

  const queueIds = queues.map((q) => q._id);
  const counts = await QueueTicket.aggregate([
    { $match: { queue: { $in: queueIds }, status: TICKET_STATUSES.WAITING } },
    { $group: { _id: '$queue', waitingCount: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id.toString(), c.waitingCount]));

  return res.status(200).json({
    status: 'success',
    queues: queues.map((q) => {
      const waitingCount = countMap.get(q._id.toString()) || 0;
      return {
        ...q.toJSON(),
        waitingCount,
        loadIndicator: computeQueueLoad(waitingCount, q.maxActiveTickets),
      };
    }),
  });
});

/**
 * GET /api/queues/available
 * Customers browse active queues for approved, active businesses & branches.
 */
export const getAvailableQueues = asyncHandler(async (req, res) => {
  const { businessId, branchId, travelMode = 'DRIVE' } = req.query;

  const [approvedBusinesses, customerUser] = await Promise.all([
    Business.find({
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      isActive: true,
      isSuspended: { $ne: true },
    }).select('_id'),
    req.user ? User.findById(req.user.id).select('address') : Promise.resolve(null),
  ]);
  const approvedIds = approvedBusinesses.map((b) => b._id);

  const activeBranches = await Branch.find({
    business: { $in: approvedIds },
    isActive: true,
  }).select('_id');
  const activeBranchIds = activeBranches.map((b) => b._id);

  const filter = {
    business: businessId || { $in: approvedIds },
    branch: branchId || { $in: activeBranchIds },
    isActive: true,
    name: { $not: /^E2E Queue \d+$/i },
  };

  if (businessId && !approvedIds.some((id) => id.toString() === String(businessId))) {
    return res.status(200).json({ status: 'success', queues: [] });
  }
  if (branchId && !activeBranchIds.some((id) => id.toString() === String(branchId))) {
    return res.status(200).json({ status: 'success', queues: [] });
  }

  const rawQueues = await Queue.find(filter)
    .populate('business', 'businessName category')
    .populate('branch', 'branchName city address location')
    .populate('service', 'serviceName durationMinutes price isActive branch')
    .sort({ createdAt: -1 });

  const queues = rawQueues.filter((q) => {
    if (!q.branch) return false;
    if (!q.service) return true;
    if (!q.service.isActive) return false;
    if (q.service.branch && q.service.branch.toString() !== q.branch._id.toString()) {
      return false;
    }
    return true;
  });

  const queueIds = queues.map((q) => q._id);
  const counts = await QueueTicket.aggregate([
    { $match: { queue: { $in: queueIds }, status: TICKET_STATUSES.WAITING } },
    { $group: { _id: '$queue', waitingCount: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id.toString(), c.waitingCount]));

  const enrichedQueues = await Promise.all(
    queues.map(async (q) => {
      const waitingCount = countMap.get(q._id.toString()) || 0;
      const isFull = q.maxActiveTickets > 0 && waitingCount >= q.maxActiveTickets;
      const estimatedWaitMinutes = waitingCount * (q.averageServiceMinutes || 15);
      const travelEstimate = await buildArrivalEstimate({
        customerUser,
        branch: q.branch,
        queueWaitMinutes: estimatedWaitMinutes,
        travelMode,
      });
      return {
        ...q.toJSON(),
        waitingCount,
        isFull,
        loadIndicator: computeQueueLoad(waitingCount, q.maxActiveTickets),
        estimatedWaitMinutes,
        travelEstimate,
      };
    })
  );

  return res.status(200).json({
    status: 'success',
    queues: enrichedQueues,
  });
});

const issueTicketAtomic = async ({
  queueId,
  customerId,
  walkInName,
  serviceId,
  priority = 0,
  idempotencyKey = null,
  transferredFromQueue = null,
  actorUser = null,
  res,
}) => {
  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
  }

  if (idempotencyKey) {
    const existingIdempotent = await QueueTicket.findOne({
      queue: queueId,
      idempotencyKey: String(idempotencyKey),
    });
    if (existingIdempotent) {
      return { ticket: existingIdempotent, queue: await Queue.findById(queueId), position: 1, deduplicated: true };
    }
  }

  const preCheckQueue = await Queue.findById(queueId);
  if (!preCheckQueue || !preCheckQueue.isActive) {
    res.status(404);
    throw new Error('Active queue not found');
  }

  const [bizCheck, branchCheck] = await Promise.all([
    Business.findOne({
      _id: preCheckQueue.business,
      approvalStatus: APPROVAL_STATUSES.APPROVED,
      isActive: true,
      isSuspended: { $ne: true },
    }).select('_id'),
    Branch.findOne({ _id: preCheckQueue.branch, isActive: true }).select('_id'),
  ]);

  if (!bizCheck || !branchCheck) {
    res.status(403);
    throw new Error('Queue is unavailable because the business or branch is inactive or suspended.');
  }

  if (preCheckQueue.isPaused) {
    res.status(400);
    throw new Error('This queue is currently paused and not accepting new tickets.');
  }

  const parsedPriority = Number(priority) === 1 ? 1 : 0;
  if (parsedPriority === 1 && !preCheckQueue.priorityEnabled) {
    res.status(403);
    throw new Error('Priority tickets are not enabled for this queue.');
  }

  if (preCheckQueue.maxActiveTickets > 0) {
    const activeCount = await QueueTicket.countDocuments({
      queue: queueId,
      status: { $in: ACTIVE_TICKET_STATUSES },
    });
    if (activeCount >= preCheckQueue.maxActiveTickets) {
      res.status(409);
      throw new Error('Queue has reached maximum active ticket capacity.');
    }
  }

  if (customerId) {
    const existingActive = await QueueTicket.findOne({
      queue: queueId,
      customer: customerId,
      status: { $in: ACTIVE_TICKET_STATUSES },
    });
    if (existingActive) {
      res.status(409);
      throw new Error('You already have an active ticket in this queue');
    }
  }

  const queue = await Queue.findOneAndUpdate(
    { _id: queueId, isActive: true, isPaused: { $ne: true } },
    { $inc: { nextSequence: 1 } },
    { new: true }
  );

  if (!queue) {
    res.status(404);
    throw new Error('Active queue not found or paused');
  }

  const [waitingAhead, avgMinutes] = await Promise.all([
    QueueTicket.countDocuments({
      queue: queue._id,
      status: TICKET_STATUSES.WAITING,
      ...(parsedPriority === 1 ? { priority: 1 } : {}),
    }),
    getEffectiveAvgServiceMinutes(queue),
  ]);

  const ticketNumber = formatTicketNumber(queue.ticketPrefix, queue.nextSequence);
  const estimatedWaitMinutes = waitingAhead * avgMinutes;
  const estimatedCompletionAt = new Date(
    Date.now() + (estimatedWaitMinutes + avgMinutes) * 60000
  );

  let ticket;
  try {
    ticket = await QueueTicket.create({
      business: queue.business,
      branch: queue.branch,
      queue: queue._id,
      service: serviceId || queue.service || null,
      customer: customerId || null,
      walkInName: walkInName ? String(walkInName).trim() : '',
      ticketNumber,
      sequenceNumber: queue.nextSequence,
      status: TICKET_STATUSES.WAITING,
      estimatedWaitMinutes,
      estimatedCompletionAt,
      priority: parsedPriority,
      transferredFromQueue,
      idempotencyKey: idempotencyKey ? String(idempotencyKey) : null,
    });
  } catch (err) {
    if (err.code === 11000) {
      res.status(409);
      throw new Error('Duplicate active ticket or idempotency key in this queue');
    }
    throw err;
  }

  const position = waitingAhead + 1;

  if (parsedPriority === 1 && actorUser) {
    await recordAuditLog({
      actor: actorUser.id,
      actorRole: actorUser.role,
      action: 'QUEUE_PRIORITY_ASSIGNED',
      entityType: 'QueueTicket',
      entityId: ticket._id,
      business: queue.business,
      branch: queue.branch,
      metadata: { ticketNumber, queueId: queue._id.toString() },
    });

    // Clearly communicate position changes to existing waiting customers
    const shifted = await QueueTicket.find({
      queue: queue._id,
      status: TICKET_STATUSES.WAITING,
      priority: 0,
      customer: { $ne: null },
    })
      .sort({ sequenceNumber: 1 })
      .limit(10);

    for (const s of shifted) {
      await createNotification({
        recipient: s.customer,
        type: NOTIFICATION_TYPES.QUEUE_POSITION_CHANGED,
        title: `Queue position updated (${s.ticketNumber})`,
        message: `A priority ticket was added in ${queue.name}. Please check your live position.`,
        metadata: { queueId: queue._id.toString(), ticketId: s._id.toString() },
      });
    }
  }

  if (customerId) {
    await createNotification({
      recipient: customerId,
      type: NOTIFICATION_TYPES.QUEUE_TICKET_CREATED,
      title: `Queue ticket ${ticketNumber} issued`,
      message: `You joined ${queue.name} at position #${position}. Estimated wait: ${estimatedWaitMinutes} min.`,
      metadata: {
        queueId: queue._id.toString(),
        ticketId: ticket._id.toString(),
        ticketNumber,
      },
      dedupeKey: `ticket-created:${ticket._id}`,
    });
  }

  await emitQueueSnapshot(queue);

  return { ticket, queue, position };
};

/**
 * POST /api/queues/:queueId/join
 */
export const joinQueue = asyncHandler(async (req, res) => {
  const { queueId } = req.params;
  const idempotencyKey = req.body?.idempotencyKey || req.headers['x-idempotency-key'] || null;
  const { ticket, queue, position } = await issueTicketAtomic({
    queueId,
    customerId: req.user.id,
    idempotencyKey,
    res,
  });

  return res.status(201).json({
    status: 'success',
    message: `Joined ${queue.name}`,
    ticket: {
      ...ticket.toJSON(),
      position,
    },
  });
});

/**
 * POST /api/queues/:queueId/walk-in
 */
export const createWalkInTicket = asyncHandler(async (req, res) => {
  const { queueId } = req.params;
  const { walkInName, serviceId, priority = 0, idempotencyKey = null } = req.body;

  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
  }

  const queueDoc = await Queue.findById(queueId);
  if (!queueDoc) {
    res.status(404);
    throw new Error('Queue not found');
  }

  await verifyBusinessAndBranchAccess(queueDoc.business, queueDoc.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageQueues',
  });

  const { ticket, position } = await issueTicketAtomic({
    queueId,
    walkInName: walkInName || 'Walk-in Guest',
    serviceId,
    priority,
    idempotencyKey,
    actorUser: req.user,
    res,
  });

  return res.status(201).json({
    status: 'success',
    message: 'Walk-in ticket created',
    ticket: {
      ...ticket.toJSON(),
      position,
    },
  });
});

/**
 * GET /api/queues/:queueId/tickets
 */
export const getQueueTickets = asyncHandler(async (req, res) => {
  const { queueId } = req.params;
  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
  }

  const queue = await Queue.findById(queueId);
  if (!queue) {
    res.status(404);
    throw new Error('Queue not found');
  }

  await verifyBusinessAndBranchAccess(queue.business, queue.branch, req.user, res, {
    requiredPermission: 'canManageQueues',
  });

  const tickets = await QueueTicket.find({ queue: queueId })
    .populate('customer', 'name email')
    .populate('service', 'serviceName durationMinutes')
    .sort({ sequenceNumber: 1 });

  let waitingIndex = 0;
  const enriched = tickets.map((t) => {
    const obj = t.toJSON();
    if (t.status === TICKET_STATUSES.WAITING) {
      waitingIndex += 1;
      obj.position = waitingIndex;
      obj.estimatedWaitMinutes = (waitingIndex - 1) * (queue.averageServiceMinutes || 15);
    } else {
      obj.position = null;
    }
    return obj;
  });

  return res.status(200).json({
    status: 'success',
    queue,
    tickets: enriched,
  });
});

/**
 * GET /api/queues/my-tickets
 */
export const getMyTickets = asyncHandler(async (req, res) => {
  const travelMode = req.query.travelMode || 'DRIVE';
  const [tickets, customerUser] = await Promise.all([
    QueueTicket.find({ customer: req.user.id })
      .populate('business', 'businessName')
      .populate('branch', 'branchName city location')
      .populate('queue', 'name averageServiceMinutes')
      .sort({ joinedAt: -1 })
      .limit(50),
    User.findById(req.user.id).select('address'),
  ]);

  const waitingQueueIds = [
    ...new Set(
      tickets
        .filter((t) => t.status === TICKET_STATUSES.WAITING && t.queue)
        .map((t) => t.queue._id.toString())
    ),
  ];

  const allWaitingInQueues =
    waitingQueueIds.length > 0
      ? await QueueTicket.find({
          queue: { $in: waitingQueueIds },
          status: TICKET_STATUSES.WAITING,
        })
          .select('queue priority sequenceNumber')
          .sort({ priority: -1, sequenceNumber: 1 })
      : [];

  const posMap = new Map();
  const queueCounters = new Map();
  for (const wt of allWaitingInQueues) {
    const qid = wt.queue.toString();
    const pos = (queueCounters.get(qid) || 0) + 1;
    queueCounters.set(qid, pos);
    posMap.set(wt._id.toString(), pos);
  }

  const enriched = await Promise.all(
    tickets.map(async (t) => {
      const obj = t.toJSON();
      if (t.status === TICKET_STATUSES.WAITING && t.queue) {
        const pos = posMap.get(t._id.toString()) || 1;
        const waitMins = (pos - 1) * (t.queue.averageServiceMinutes || 15);
        obj.position = pos;
        obj.estimatedWaitMinutes = waitMins;
        obj.travelEstimate = await buildArrivalEstimate({
          customerUser,
          branch: t.branch,
          queueWaitMinutes: waitMins,
          travelMode,
        });
      } else {
        obj.position = null;
      }
      return obj;
    })
  );

  return res.status(200).json({
    status: 'success',
    tickets: enriched,
  });
});

/**
 * POST /api/queues/:queueId/call-next
 */
export const callNextTicket = asyncHandler(async (req, res) => {
  const { queueId } = req.params;
  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
  }

  const queue = await Queue.findById(queueId);
  if (!queue) {
    res.status(404);
    throw new Error('Queue not found');
  }

  await verifyBusinessAndBranchAccess(queue.business, queue.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageQueues',
  });

  const ticket = await QueueTicket.findOneAndUpdate(
    { queue: queueId, status: TICKET_STATUSES.WAITING },
    { $set: { status: TICKET_STATUSES.CALLED, calledAt: new Date() } },
    { sort: { priority: -1, sequenceNumber: 1 }, new: true }
  ).populate('customer', 'name email');

  if (!ticket) {
    res.status(404);
    throw new Error('No waiting tickets in this queue');
  }

  if (ticket.customer?._id) {
    await createNotification({
      recipient: ticket.customer._id,
      type: NOTIFICATION_TYPES.CUSTOMER_CALLED,
      title: `Now calling ticket ${ticket.ticketNumber}`,
      message: `Please proceed to the counter for ${queue.name}.`,
      metadata: {
        queueId: queue._id.toString(),
        ticketId: ticket._id.toString(),
        ticketNumber: ticket.ticketNumber,
      },
    });
  }

  const nextWaiting = await QueueTicket.find({
    queue: queue._id,
    status: TICKET_STATUSES.WAITING,
    customer: { $ne: null },
  })
    .sort({ sequenceNumber: 1 })
    .limit(3);

  for (let i = 0; i < nextWaiting.length; i += 1) {
    await createNotification({
      recipient: nextWaiting[i].customer,
      type: NOTIFICATION_TYPES.QUEUE_POSITION_CHANGED,
      title: `Queue position updated (${nextWaiting[i].ticketNumber})`,
      message: `You are now #${i + 1} in ${queue.name}.`,
      metadata: {
        queueId: queue._id.toString(),
        ticketId: nextWaiting[i]._id.toString(),
        position: i + 1,
      },
    });
  }

  await emitQueueSnapshot(queue);

  return res.status(200).json({
    status: 'success',
    message: `Called ticket ${ticket.ticketNumber}`,
    ticket,
  });
});

/**
 * PATCH /api/queues/:queueId/tickets/:ticketId/status
 */
export const updateTicketStatus = asyncHandler(async (req, res) => {
  const { queueId, ticketId } = req.params;
  const { status } = req.body;

  const allowedTargets = [
    TICKET_STATUSES.SERVING,
    TICKET_STATUSES.COMPLETED,
    TICKET_STATUSES.CANCELLED,
    TICKET_STATUSES.NO_SHOW,
  ];

  const nextStatus = status ? String(status).trim().toUpperCase() : '';
  if (!allowedTargets.includes(nextStatus)) {
    res.status(400);
    throw new Error(`Status must be one of: ${allowedTargets.join(', ')}`);
  }

  if (!mongoose.isValidObjectId(queueId) || !mongoose.isValidObjectId(ticketId)) {
    res.status(400);
    throw new Error('Invalid queue or ticket ID');
  }

  const queue = await Queue.findById(queueId);
  if (!queue) {
    res.status(404);
    throw new Error('Queue not found');
  }

  await verifyBusinessAndBranchAccess(queue.business, queue.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageQueues',
  });

  const ticket = await QueueTicket.findOne({ _id: ticketId, queue: queueId });
  if (!ticket) {
    res.status(404);
    throw new Error('Ticket not found in this queue');
  }

  const allowedNext = VALID_TICKET_TRANSITIONS[ticket.status] || [];
  if (!allowedNext.includes(nextStatus)) {
    res.status(400);
    throw new Error(
      `Invalid ticket status transition from ${ticket.status} to ${nextStatus}`
    );
  }

  ticket.status = nextStatus;
  if (
    [TICKET_STATUSES.COMPLETED, TICKET_STATUSES.CANCELLED, TICKET_STATUSES.NO_SHOW].includes(
      nextStatus
    )
  ) {
    ticket.completedAt = new Date();
  }
  await ticket.save();

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'QUEUE_TICKET_STATUS_UPDATED',
    entityType: 'QueueTicket',
    entityId: ticket._id,
    business: queue.business,
    branch: queue.branch,
    metadata: { ticketNumber: ticket.ticketNumber, status: nextStatus },
  });

  await emitQueueSnapshot(queue);

  return res.status(200).json({
    status: 'success',
    message: `Ticket marked as ${nextStatus}`,
    ticket,
  });
});

/**
 * PATCH /api/queues/tickets/:ticketId/cancel
 */
export const cancelMyTicket = asyncHandler(async (req, res) => {
  const { ticketId } = req.params;
  if (!mongoose.isValidObjectId(ticketId)) {
    res.status(400);
    throw new Error('Invalid ticket ID');
  }

  const ticket = await QueueTicket.findById(ticketId);
  if (!ticket) {
    res.status(404);
    throw new Error('Ticket not found');
  }

  if (!ticket.customer || ticket.customer.toString() !== req.user.id) {
    res.status(403);
    throw new Error('Access denied. You can only cancel your own tickets.');
  }

  if (ticket.status !== TICKET_STATUSES.WAITING) {
    res.status(400);
    throw new Error(`Only WAITING tickets can be cancelled (current: ${ticket.status})`);
  }

  ticket.status = TICKET_STATUSES.CANCELLED;
  ticket.completedAt = new Date();
  await ticket.save();

  const queue = await Queue.findById(ticket.queue);
  if (queue) {
    await emitQueueSnapshot(queue);
  }

  return res.status(200).json({
    status: 'success',
    message: 'Ticket cancelled',
    ticket,
  });
});

/**
 * GET /api/queues/tickets/:ticketId
 * Return digital ticket details + scannable QR code data URL for the ticket owner (or staff/owner).
 */
export const getTicketDetails = asyncHandler(async (req, res) => {
  const { ticketId } = req.params;
  if (!mongoose.isValidObjectId(ticketId)) {
    res.status(400);
    throw new Error('Invalid ticket ID');
  }

  const ticket = await QueueTicket.findById(ticketId)
    .populate('business', 'businessName category')
    .populate('branch', 'branchName address city contactNumber location')
    .populate('queue', 'name averageServiceMinutes')
    .populate('service', 'serviceName durationMinutes');

  if (!ticket) {
    res.status(404);
    throw new Error('Ticket not found');
  }

  if (req.user.role === USER_ROLES.CUSTOMER) {
    if (!ticket.customer || ticket.customer.toString() !== req.user.id) {
      res.status(403);
      throw new Error('Access denied. You can only view your own tickets.');
    }
  } else {
    await verifyBusinessAndBranchAccess(ticket.business._id, ticket.branch._id, req.user, res);
  }

  let position = null;
  let estimatedWaitMinutes = ticket.estimatedWaitMinutes;
  if (ticket.status === TICKET_STATUSES.WAITING && ticket.queue) {
    const [ahead, avgMinutes] = await Promise.all([
      QueueTicket.countDocuments({
        queue: ticket.queue._id,
        status: TICKET_STATUSES.WAITING,
        sequenceNumber: { $lt: ticket.sequenceNumber },
      }),
      getEffectiveAvgServiceMinutes(ticket.queue),
    ]);
    position = ahead + 1;
    estimatedWaitMinutes = ahead * avgMinutes;
  }

  const qrPayload = JSON.stringify({
    ticketId: ticket._id.toString(),
    ticketNumber: ticket.ticketNumber,
    queueId: ticket.queue?._id?.toString(),
    business: ticket.business?.businessName,
    branch: ticket.branch?.branchName,
  });
  const qrCodeDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 220,
    margin: 1,
  });

  let travelEstimate = null;
  if (req.user.role === USER_ROLES.CUSTOMER && ticket.status === TICKET_STATUSES.WAITING) {
    const customerUser = await User.findById(req.user.id).select('address');
    travelEstimate = await buildArrivalEstimate({
      customerUser,
      branch: ticket.branch,
      queueWaitMinutes: estimatedWaitMinutes || 0,
      travelMode: req.query.travelMode || 'DRIVE',
    });
  }

  return res.status(200).json({
    status: 'success',
    ticket: {
      ...ticket.toJSON(),
      position,
      estimatedWaitMinutes,
      travelEstimate,
      qrCodeDataUrl,
    },
  });
});

/**
 * PATCH /api/queues/:queueId/settings
 * Update queue intelligence settings: pause/resume, capacity, priority, stale expiry.
 */
export const updateQueueSettings = asyncHandler(async (req, res) => {
  const { queueId } = req.params;
  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
  }

  const queue = await Queue.findById(queueId);
  if (!queue) {
    res.status(404);
    throw new Error('Queue not found');
  }

  await verifyBusinessAndBranchAccess(queue.business, queue.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageQueues',
  });

  if (req.body.isPaused !== undefined) queue.isPaused = Boolean(req.body.isPaused);
  if (req.body.priorityEnabled !== undefined) {
    queue.priorityEnabled = Boolean(req.body.priorityEnabled);
  }
  if (req.body.maxActiveTickets !== undefined) {
    const cap = Number(req.body.maxActiveTickets);
    if (!Number.isInteger(cap) || cap < 0) {
      res.status(400);
      throw new Error('maxActiveTickets must be a non-negative integer');
    }
    queue.maxActiveTickets = cap;
  }
  if (req.body.averageServiceMinutes !== undefined) {
    const avg = Number(req.body.averageServiceMinutes);
    if (!Number.isFinite(avg) || avg < 1 || avg > 240) {
      res.status(400);
      throw new Error('averageServiceMinutes must be between 1 and 240');
    }
    queue.averageServiceMinutes = avg;
  }
  if (req.body.staleExpiryMinutes !== undefined) {
    const exp = Number(req.body.staleExpiryMinutes);
    if (!Number.isFinite(exp) || exp < 15 || exp > 1440) {
      res.status(400);
      throw new Error('staleExpiryMinutes must be between 15 and 1440');
    }
    queue.staleExpiryMinutes = exp;
  }

  await queue.save();

  await recordAuditLog({
    actor: req.user.id,
    actorRole: req.user.role,
    action: 'QUEUE_SETTINGS_UPDATED',
    entityType: 'Queue',
    entityId: queue._id,
    business: queue.business,
    branch: queue.branch,
    metadata: {
      isPaused: queue.isPaused,
      maxActiveTickets: queue.maxActiveTickets,
      priorityEnabled: queue.priorityEnabled,
    },
  });

  await emitQueueSnapshot(queue);

  return res.status(200).json({
    status: 'success',
    message: 'Queue settings updated',
    queue,
  });
});

/**
 * POST /api/queues/:queueId/tickets/:ticketId/transfer
 * Transfer a WAITING ticket to another active queue within the same business.
 */
export const transferTicket = asyncHandler(async (req, res) => {
  const { queueId, ticketId } = req.params;
  const { targetQueueId } = req.body;

  if (
    !mongoose.isValidObjectId(queueId) ||
    !mongoose.isValidObjectId(ticketId) ||
    !mongoose.isValidObjectId(targetQueueId)
  ) {
    res.status(400);
    throw new Error('Invalid queueId, ticketId, or targetQueueId');
  }

  if (queueId === targetQueueId) {
    res.status(400);
    throw new Error('Target queue must be different from source queue');
  }

  const [sourceQueue, targetQueue, existingTicket] = await Promise.all([
    Queue.findById(queueId),
    Queue.findById(targetQueueId),
    QueueTicket.findOne({ _id: ticketId, queue: queueId }),
  ]);

  if (!sourceQueue || !targetQueue || !targetQueue.isActive) {
    res.status(404);
    throw new Error('Source or active target queue not found');
  }

  if (sourceQueue.business.toString() !== targetQueue.business.toString()) {
    res.status(403);
    throw new Error('Cannot transfer tickets across different businesses');
  }

  await verifyBusinessAndBranchAccess(sourceQueue.business, sourceQueue.branch, req.user, res, {
    requireApproved: true,
    requiredPermission: 'canManageQueues',
  });

  if (!existingTicket) {
    res.status(404);
    throw new Error('Ticket not found in source queue');
  }

  const transferableStatuses = [TICKET_STATUSES.WAITING, TICKET_STATUSES.CALLED];
  if (!transferableStatuses.includes(existingTicket.status)) {
    res.status(400);
    throw new Error(
      `Only WAITING or CALLED tickets can be transferred (current status: ${existingTicket.status})`
    );
  }

  // Validate target queue branch, paused state, and capacity BEFORE modifying source ticket
  const targetBranch = await Branch.findOne({
    _id: targetQueue.branch,
    business: targetQueue.business,
    isActive: true,
  }).select('_id branchName');
  if (!targetBranch) {
    res.status(400);
    throw new Error('Target queue branch is inactive or unavailable');
  }

  if (targetQueue.isPaused) {
    res.status(400);
    throw new Error('Cannot transfer to a paused queue');
  }

  if (targetQueue.maxActiveTickets > 0) {
    const targetWaiting = await QueueTicket.countDocuments({
      queue: targetQueue._id,
      status: TICKET_STATUSES.WAITING,
    });
    if (targetWaiting >= targetQueue.maxActiveTickets) {
      res.status(409);
      throw new Error('Target queue is currently at full capacity');
    }
  }

  // Atomically claim the source ticket so concurrent transfers cannot duplicate
  const claimedTicket = await QueueTicket.findOneAndUpdate(
    {
      _id: ticketId,
      queue: queueId,
      status: { $in: transferableStatuses },
    },
    {
      $set: {
        status: TICKET_STATUSES.CANCELLED,
        completedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!claimedTicket) {
    res.status(409);
    throw new Error('Ticket was already updated or transferred');
  }

  const { ticket: newTicket, position } = await issueTicketAtomic({
    queueId: targetQueue._id.toString(),
    customerId: claimedTicket.customer ? claimedTicket.customer.toString() : null,
    walkInName: claimedTicket.walkInName,
    serviceId: targetQueue.service || claimedTicket.service,
    priority: claimedTicket.priority || 0,
    transferredFromQueue: sourceQueue._id,
    res,
  });

  await Promise.all([
    recordAuditLog({
      actor: req.user.id,
      actorRole: req.user.role,
      action: 'QUEUE_TICKET_TRANSFERRED',
      entityType: 'QueueTicket',
      entityId: newTicket._id,
      business: sourceQueue.business,
      branch: targetQueue.branch,
      metadata: {
        fromQueue: sourceQueue._id.toString(),
        toQueue: targetQueue._id.toString(),
        fromBranch: sourceQueue.branch.toString(),
        toBranch: targetQueue.branch.toString(),
        oldTicketId: claimedTicket._id.toString(),
        oldTicketNumber: claimedTicket.ticketNumber,
        newTicketNumber: newTicket.ticketNumber,
        previousStatus: existingTicket.status,
      },
    }),
    ...(claimedTicket.customer
      ? [
          createNotification({
            recipient: claimedTicket.customer,
            type: NOTIFICATION_TYPES.QUEUE_TICKET_CREATED,
            title: `Ticket transferred: ${newTicket.ticketNumber}`,
            message: `Your ticket ${claimedTicket.ticketNumber} was transferred to ${targetQueue.name} (${targetBranch.branchName}). New position: #${position}.`,
            metadata: {
              ticketId: newTicket._id.toString(),
              queueId: targetQueue._id.toString(),
              fromQueueId: sourceQueue._id.toString(),
            },
            dedupeKey: `ticket-transfer:${newTicket._id}`,
          }),
        ]
      : []),
  ]);

  await emitQueueSnapshot(sourceQueue);

  return res.status(200).json({
    status: 'success',
    message: `Transferred to ${targetQueue.name} as ${newTicket.ticketNumber}`,
    ticket: {
      ...newTicket.toJSON(),
      position,
    },
  });
});

/**
 * GET /api/queues/:queueId/performance
 */
export const getQueuePerformance = asyncHandler(async (req, res) => {
  const { queueId } = req.params;
  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
  }

  const queue = await Queue.findById(queueId);
  if (!queue) {
    res.status(404);
    throw new Error('Queue not found');
  }

  await verifyBusinessAndBranchAccess(queue.business, queue.branch, req.user, res);

  const [tickets, effectiveAvgMinutes] = await Promise.all([
    QueueTicket.find({ queue: queueId }).select('status joinedAt calledAt completedAt'),
    getEffectiveAvgServiceMinutes(queue),
  ]);

  let waitingCount = 0;
  let completedCount = 0;
  let cancelledCount = 0;
  let noShowCount = 0;

  for (const t of tickets) {
    if (t.status === TICKET_STATUSES.WAITING) waitingCount += 1;
    else if (t.status === TICKET_STATUSES.COMPLETED) completedCount += 1;
    else if (t.status === TICKET_STATUSES.CANCELLED) cancelledCount += 1;
    else if (t.status === TICKET_STATUSES.NO_SHOW) noShowCount += 1;
  }

  return res.status(200).json({
    status: 'success',
    performance: {
      queueId: queue._id,
      totalTickets: tickets.length,
      waitingCount,
      completedCount,
      cancelledCount,
      noShowCount,
      effectiveAvgServiceMinutes: effectiveAvgMinutes,
      loadIndicator: computeQueueLoad(waitingCount, queue.maxActiveTickets),
      isPaused: queue.isPaused,
      maxActiveTickets: queue.maxActiveTickets,
      priorityEnabled: queue.priorityEnabled,
    },
  });
});
