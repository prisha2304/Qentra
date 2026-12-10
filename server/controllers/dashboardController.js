import Appointment, {
  ACTIVE_APPOINTMENT_STATUSES,
} from '../models/Appointment.js';
import Branch from '../models/Branch.js';
import Business, { APPROVAL_STATUSES } from '../models/Business.js';
import Notification from '../models/Notification.js';
import Queue from '../models/Queue.js';
import QueueTicket, {
  ACTIVE_TICKET_STATUSES,
  TICKET_STATUSES,
} from '../models/QueueTicket.js';
import StaffMembership, { STAFF_STATUSES } from '../models/StaffMembership.js';
import User, { USER_ROLES } from '../models/User.js';
import { estimateTravel } from '../services/routingService.js';
import asyncHandler from '../utils/asyncHandler.js';

const getUtcDayBounds = () => {
  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0)
  );
  const end = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 59, 59, 999)
  );
  return { start, end };
};

/**
 * GET /api/dashboard/summary
 * Return role-specific operational summary for the authenticated user.
 */
export const getDashboardSummary = asyncHandler(async (req, res) => {
  const unreadNotifications = await Notification.countDocuments({
    recipient: req.user.id,
    isRead: false,
  });

  if (req.user.role === USER_ROLES.CUSTOMER) {
    const now = new Date();
    const travelMode = req.query.travelMode || 'DRIVE';
    const [activeTickets, upcomingAppointments, pastAppointmentsCount, customerUser] =
      await Promise.all([
        QueueTicket.find({
          customer: req.user.id,
          status: { $in: ACTIVE_TICKET_STATUSES },
        })
          .populate('business', 'businessName')
          .populate('branch', 'branchName city location')
          .populate('queue', 'name averageServiceMinutes')
          .sort({ joinedAt: -1 }),
        Appointment.find({
          customer: req.user.id,
          startTime: { $gte: now },
          status: { $in: ACTIVE_APPOINTMENT_STATUSES },
        })
          .populate('business', 'businessName')
          .populate('branch', 'branchName city')
          .populate('service', 'serviceName durationMinutes price')
          .sort({ startTime: 1 })
          .limit(5),
        Appointment.countDocuments({
          customer: req.user.id,
          $or: [
            { startTime: { $lt: now } },
            { status: { $nin: ACTIVE_APPOINTMENT_STATUSES } },
          ],
        }),
        User.findById(req.user.id).select('address'),
      ]);

    const waitingQueueIds = [
      ...new Set(
        activeTickets
          .filter((t) => t.status === TICKET_STATUSES.WAITING && t.queue)
          .map((t) => t.queue._id.toString())
      ),
    ];

    const allWaiting =
      waitingQueueIds.length > 0
        ? await QueueTicket.find({
            queue: { $in: waitingQueueIds },
            status: TICKET_STATUSES.WAITING,
          })
            .select('queue priority sequenceNumber')
            .sort({ priority: -1, sequenceNumber: 1 })
        : [];

    const posMap = new Map();
    const counters = new Map();
    for (const wt of allWaiting) {
      const qid = wt.queue.toString();
      const pos = (counters.get(qid) || 0) + 1;
      counters.set(qid, pos);
      posMap.set(wt._id.toString(), pos);
    }

    const enrichedTickets = await Promise.all(
      activeTickets.map(async (t) => {
        const obj = t.toJSON();
        if (t.status === TICKET_STATUSES.WAITING && t.queue) {
          const pos = posMap.get(t._id.toString()) || 1;
          const waitMins = (pos - 1) * (t.queue.averageServiceMinutes || 15);
          obj.position = pos;
          obj.estimatedWaitMinutes = waitMins;
          const travel = await estimateTravel({
            originLat: customerUser?.address?.latitude ?? null,
            originLng: customerUser?.address?.longitude ?? null,
            destLat: t.branch?.location?.latitude ?? null,
            destLng: t.branch?.location?.longitude ?? null,
            mode: travelMode,
          });
          obj.travelEstimate = {
            available: travel.available,
            mode: travel.mode,
            travelMinutes: travel.available ? travel.durationMinutes : null,
            distanceMeters: travel.distanceMeters,
            queueWaitMinutes: waitMins,
            totalEstimatedMinutes:
              travel.available && travel.durationMinutes !== null
                ? travel.durationMinutes + waitMins
                : null,
            reason: travel.reason || '',
            updatedAt: travel.updatedAt,
            disclaimer: 'Informational estimate only; actual travel and wait times may vary.',
          };
        }
        return obj;
      })
    );

    return res.status(200).json({
      status: 'success',
      role: req.user.role,
      unreadNotifications,
      stats: {
        activeTicketsCount: enrichedTickets.length,
        upcomingAppointmentsCount: upcomingAppointments.length,
        pastAppointmentsCount,
      },
      activeTickets: enrichedTickets,
      upcomingAppointments,
    });
  }

  if (req.user.role === USER_ROLES.BUSINESS_OWNER) {
    const { start, end } = getUtcDayBounds();
    const businesses = await Business.find({ owner: req.user.id }).select(
      'businessName approvalStatus'
    );
    const bizIds = businesses.map((b) => b._id);

    const [
      branchesCount,
      activeStaffCount,
      activeQueuesCount,
      waitingCustomersCount,
      todaysAppointments,
    ] = await Promise.all([
      Branch.countDocuments({ business: { $in: bizIds }, isActive: true }),
      StaffMembership.countDocuments({
        business: { $in: bizIds },
        status: STAFF_STATUSES.ACTIVE,
      }),
      Queue.countDocuments({ business: { $in: bizIds }, isActive: true }),
      QueueTicket.countDocuments({
        business: { $in: bizIds },
        status: TICKET_STATUSES.WAITING,
      }),
      Appointment.find({
        business: { $in: bizIds },
        startTime: { $gte: start, $lte: end },
      })
        .populate('branch', 'branchName')
        .populate('service', 'serviceName durationMinutes')
        .populate('customer', 'name email')
        .sort({ startTime: 1 })
        .limit(10),
    ]);

    return res.status(200).json({
      status: 'success',
      role: req.user.role,
      unreadNotifications,
      stats: {
        businessesCount: businesses.length,
        approvedBusinessesCount: businesses.filter(
          (b) => b.approvalStatus === APPROVAL_STATUSES.APPROVED
        ).length,
        branchesCount,
        activeStaffCount,
        activeQueuesCount,
        waitingCustomersCount,
        todaysAppointmentsCount: todaysAppointments.length,
      },
      todaysAppointments,
    });
  }

  if (req.user.role === USER_ROLES.BUSINESS_STAFF) {
    const { start, end } = getUtcDayBounds();
    const assignments = await StaffMembership.find({
      user: req.user.id,
      status: STAFF_STATUSES.ACTIVE,
    })
      .populate('business', 'businessName approvalStatus')
      .populate('assignedBranches', 'branchName city isActive');

    const branchIds = assignments.flatMap((a) =>
      a.assignedBranches.map((b) => b._id)
    );

    const [activeQueuesCount, waitingCustomersCount, todaysAppointments] =
      await Promise.all([
        Queue.countDocuments({ branch: { $in: branchIds }, isActive: true }),
        QueueTicket.countDocuments({
          branch: { $in: branchIds },
          status: TICKET_STATUSES.WAITING,
        }),
        Appointment.find({
          branch: { $in: branchIds },
          startTime: { $gte: start, $lte: end },
        })
          .populate('branch', 'branchName')
          .populate('service', 'serviceName durationMinutes')
          .populate('customer', 'name email')
          .sort({ startTime: 1 })
          .limit(10),
      ]);

    return res.status(200).json({
      status: 'success',
      role: req.user.role,
      unreadNotifications,
      assignments,
      stats: {
        assignedBranchesCount: branchIds.length,
        activeQueuesCount,
        waitingCustomersCount,
        todaysAppointmentsCount: todaysAppointments.length,
      },
      todaysAppointments,
    });
  }

  // PLATFORM_ADMIN
  const [totalUsers, totalBusinesses, pendingBusinesses, approvedBusinesses, activeQueues] =
    await Promise.all([
      User.countDocuments(),
      Business.countDocuments(),
      Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.PENDING }),
      Business.countDocuments({ approvalStatus: APPROVAL_STATUSES.APPROVED }),
      Queue.countDocuments({ isActive: true }),
    ]);

  return res.status(200).json({
    status: 'success',
    role: req.user.role,
    unreadNotifications,
    stats: {
      totalUsers,
      totalBusinesses,
      pendingBusinesses,
      approvedBusinesses,
      activeQueues,
    },
  });
});
