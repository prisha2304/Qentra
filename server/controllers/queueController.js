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
import { USER_ROLES } from '../models/User.js';
import { recordAuditLog } from '../services/auditService.js';
import { createNotification } from '../services/notificationService.js';
import asyncHandler from '../utils/asyncHandler.js';
import { verifyBusinessAndBranchAccess } from '../utils/businessAuth.js';
import { getIO } from '../utils/socketRegistry.js';

const formatTicketNumber = (prefix, seq) =>
  `${prefix || 'Q'}-${String(seq).padStart(3, '0')}`;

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
    }).sort({ sequenceNumber: 1 }),
    getEffectiveAvgServiceMinutes(queue),
  ]);

  return waitingTickets.map((ticket, index) => ({
    ticket,
    position: index + 1,
    estimatedWaitMinutes: index * avgMinutes,
  }));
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
    const service = await Service.findOne({ _id: serviceId, business: businessId });
    if (!service) {
      res.status(404);
      throw new Error('Service not found for this business');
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
    queues: queues.map((q) => ({
      ...q.toJSON(),
      waitingCount: countMap.get(q._id.toString()) || 0,
    })),
  });
});

/**
 * GET /api/queues/available
 * Customers browse active queues for approved, active businesses & branches.
 */
export const getAvailableQueues = asyncHandler(async (req, res) => {
  const { businessId, branchId } = req.query;

  const approvedBusinesses = await Business.find({
    approvalStatus: APPROVAL_STATUSES.APPROVED,
    isActive: true,
  }).select('_id');
  const approvedIds = approvedBusinesses.map((b) => b._id);

  const filter = {
    business: businessId || { $in: approvedIds },
    isActive: true,
  };

  if (businessId && !approvedIds.some((id) => id.toString() === String(businessId))) {
    return res.status(200).json({ status: 'success', queues: [] });
  }
  if (branchId) {
    filter.branch = branchId;
  }

  const queues = await Queue.find(filter)
    .populate('business', 'businessName category')
    .populate('branch', 'branchName city address')
    .populate('service', 'serviceName durationMinutes price')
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
        estimatedWaitMinutes: waitingCount * (q.averageServiceMinutes || 15),
      };
    }),
  });
});

const issueTicketAtomic = async ({ queueId, customerId, walkInName, serviceId, res }) => {
  if (!mongoose.isValidObjectId(queueId)) {
    res.status(400);
    throw new Error('Invalid queue ID');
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
    { _id: queueId, isActive: true },
    { $inc: { nextSequence: 1 } },
    { new: true }
  );

  if (!queue) {
    res.status(404);
    throw new Error('Active queue not found');
  }

  const waitingAhead = await QueueTicket.countDocuments({
    queue: queue._id,
    status: TICKET_STATUSES.WAITING,
  });

  const ticketNumber = formatTicketNumber(queue.ticketPrefix, queue.nextSequence);
  const estimatedWaitMinutes = waitingAhead * (queue.averageServiceMinutes || 15);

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
    });
  } catch (err) {
    if (err.code === 11000) {
      res.status(409);
      throw new Error('Duplicate active ticket in this queue');
    }
    throw err;
  }

  const position = waitingAhead + 1;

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
  const { ticket, queue, position } = await issueTicketAtomic({
    queueId,
    customerId: req.user.id,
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
  const { walkInName, serviceId } = req.body;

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
  const tickets = await QueueTicket.find({ customer: req.user.id })
    .populate('business', 'businessName')
    .populate('branch', 'branchName city')
    .populate('queue', 'name averageServiceMinutes')
    .sort({ joinedAt: -1 })
    .limit(50);

  const enriched = await Promise.all(
    tickets.map(async (t) => {
      const obj = t.toJSON();
      if (t.status === TICKET_STATUSES.WAITING && t.queue) {
        const ahead = await QueueTicket.countDocuments({
          queue: t.queue._id,
          status: TICKET_STATUSES.WAITING,
          sequenceNumber: { $lt: t.sequenceNumber },
        });
        obj.position = ahead + 1;
        obj.estimatedWaitMinutes = ahead * (t.queue.averageServiceMinutes || 15);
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
    { sort: { sequenceNumber: 1 }, new: true }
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

  if (
    [TICKET_STATUSES.COMPLETED, TICKET_STATUSES.CANCELLED, TICKET_STATUSES.NO_SHOW].includes(
      ticket.status
    )
  ) {
    res.status(400);
    throw new Error(`Cannot change status from ${ticket.status}`);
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
    .populate('branch', 'branchName address city contactNumber')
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

  return res.status(200).json({
    status: 'success',
    ticket: {
      ...ticket.toJSON(),
      position,
      estimatedWaitMinutes,
      qrCodeDataUrl,
    },
  });
});
