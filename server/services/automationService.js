import Appointment, { APPOINTMENT_STATUSES } from '../models/Appointment.js';
import { NOTIFICATION_TYPES } from '../models/Notification.js';
import Queue from '../models/Queue.js';
import QueueTicket, { TICKET_STATUSES } from '../models/QueueTicket.js';
import { recordAuditLog } from './auditService.js';
import { createNotification } from './notificationService.js';

/**
 * Execute an async job step with bounded retries for transient errors.
 */
export const runWithRetry = async (fn, maxRetries = 3, delayMs = 200) => {
  let lastError;
  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      if (attempt < maxRetries) {
        await new Promise((r) => setTimeout(r, delayMs * attempt));
      }
    }
  }
  throw lastError;
};

/**
 * Run one idempotent automation cycle:
 * 1. Expire stale WAITING tickets past queue.staleExpiryMinutes
 * 2. Send appointment reminders for CONFIRMED appointments within the next 24h
 * 3. Send queue-soon reminders for WAITING tickets at position 1 or 2
 * 4. Flag overdue CONFIRMED appointments (endTime < now - 30 min)
 */
export const runAutomationCycle = async ({ businessId = null } = {}) => {
  const now = new Date();
  const summary = {
    expiredTickets: 0,
    appointmentReminders: 0,
    queueReminders: 0,
    overdueAppointments: 0,
    ranAt: now.toISOString(),
  };

  // 1. Stale waiting ticket auto-expiry
  const queueFilter = { isActive: true, ...(businessId ? { business: businessId } : {}) };
  const queues = await Queue.find(queueFilter).select(
    '_id name business branch staleExpiryMinutes'
  );

  for (const q of queues) {
    const expiryMin = q.staleExpiryMinutes || 180;
    const cutoff = new Date(now.getTime() - expiryMin * 60 * 1000);

    const staleTickets = await QueueTicket.find({
      queue: q._id,
      status: TICKET_STATUSES.WAITING,
      joinedAt: { $lt: cutoff },
    });

    for (const t of staleTickets) {
      const updated = await QueueTicket.findOneAndUpdate(
        { _id: t._id, status: TICKET_STATUSES.WAITING },
        { $set: { status: TICKET_STATUSES.CANCELLED, completedAt: now } },
        { new: true }
      );
      if (updated) {
        summary.expiredTickets += 1;
        if (updated.customer) {
          await createNotification({
            recipient: updated.customer,
            type: NOTIFICATION_TYPES.QUEUE_REMINDER,
            title: `Ticket ${updated.ticketNumber} expired`,
            message: `Your waiting ticket in ${q.name} expired after ${expiryMin} minutes.`,
            metadata: { queueId: q._id.toString(), ticketId: updated._id.toString() },
            dedupeKey: `ticket-expired:${updated._id}`,
          });
        }
      }
    }

    // 3. Queue-soon reminders for top 2 waiting customers
    const topWaiting = await QueueTicket.find({
      queue: q._id,
      status: TICKET_STATUSES.WAITING,
      customer: { $ne: null },
    })
      .sort({ priority: -1, sequenceNumber: 1 })
      .limit(2);

    for (let i = 0; i < topWaiting.length; i += 1) {
      const wt = topWaiting[i];
      const notif = await createNotification({
        recipient: wt.customer,
        type: NOTIFICATION_TYPES.QUEUE_REMINDER,
        title: `You are #${i + 1} in ${q.name}`,
        message: `Ticket ${wt.ticketNumber} is almost up. Please be ready.`,
        metadata: { queueId: q._id.toString(), ticketId: wt._id.toString(), position: i + 1 },
        dedupeKey: `queue-soon:${wt._id}`,
      });
      if (notif) summary.queueReminders += 1;
    }
  }

  // 2. Appointment reminders (within next 24h)
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const upcomingAppts = await Appointment.find({
    ...(businessId ? { business: businessId } : {}),
    status: APPOINTMENT_STATUSES.CONFIRMED,
    reminderSentAt: null,
    startTime: { $gte: now, $lte: in24h },
  })
    .populate('business', 'businessName')
    .populate('service', 'serviceName');

  for (const appt of upcomingAppts) {
    const locked = await Appointment.findOneAndUpdate(
      { _id: appt._id, reminderSentAt: null },
      { $set: { reminderSentAt: now } },
      { new: true }
    );
    if (locked) {
      await createNotification({
        recipient: appt.customer,
        type: NOTIFICATION_TYPES.APPOINTMENT_REMINDER,
        title: `Reminder: ${appt.service?.serviceName || 'Appointment'}`,
        message: `Upcoming appointment at ${appt.business?.businessName || 'Qentra'} on ${appt.startTime.toUTCString()}.`,
        metadata: { appointmentId: appt._id.toString() },
        dedupeKey: `appt-reminder:${appt._id}`,
      });
      summary.appointmentReminders += 1;
    }
  }

  // 4. Overdue appointment detection (ended > 30m ago and still CONFIRMED)
  const overdueCutoff = new Date(now.getTime() - 30 * 60 * 1000);
  const overdueAppts = await Appointment.find({
    ...(businessId ? { business: businessId } : {}),
    status: APPOINTMENT_STATUSES.CONFIRMED,
    isOverdue: { $ne: true },
    endTime: { $lt: overdueCutoff },
  });

  for (const appt of overdueAppts) {
    const marked = await Appointment.findOneAndUpdate(
      { _id: appt._id, isOverdue: { $ne: true } },
      { $set: { isOverdue: true } },
      { new: true }
    );
    if (marked) {
      summary.overdueAppointments += 1;
      await recordAuditLog({
        actor: appt.customer,
        actorRole: 'SYSTEM',
        action: 'APPOINTMENT_MARKED_OVERDUE',
        entityType: 'Appointment',
        entityId: appt._id,
        business: appt.business,
        branch: appt.branch,
        metadata: { endTime: appt.endTime },
      });
    }
  }

  return summary;
};

let schedulerTimer = null;

export const startAutomationScheduler = (intervalMs = 5 * 60 * 1000) => {
  if (schedulerTimer) return schedulerTimer;
  schedulerTimer = setInterval(() => {
    runWithRetry(() => runAutomationCycle(), 2, 500).catch((err) => {
      console.error(`Automation scheduler error: ${err.message}`);
    });
  }, intervalMs);
  schedulerTimer.unref();
  return schedulerTimer;
};
