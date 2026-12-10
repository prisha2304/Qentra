import Notification, { NOTIFICATION_TYPES } from '../models/Notification.js';
import User from '../models/User.js';
import { getIO } from '../utils/socketRegistry.js';

const getPreferenceKey = (type) => {
  if (
    [
      NOTIFICATION_TYPES.QUEUE_TICKET_CREATED,
      NOTIFICATION_TYPES.QUEUE_POSITION_CHANGED,
      NOTIFICATION_TYPES.CUSTOMER_CALLED,
    ].includes(type)
  ) {
    return 'queueUpdates';
  }
  if (
    [
      NOTIFICATION_TYPES.APPOINTMENT_BOOKED,
      NOTIFICATION_TYPES.APPOINTMENT_RESCHEDULED,
      NOTIFICATION_TYPES.APPOINTMENT_CANCELLED,
      NOTIFICATION_TYPES.APPOINTMENT_STATUS_CHANGED,
    ].includes(type)
  ) {
    return 'appointmentUpdates';
  }
  if (type === NOTIFICATION_TYPES.STAFF_INVITATION_RECEIVED) {
    return 'staffInvitations';
  }
  return null;
};

/**
 * Create an in-app notification (respecting user preferences) and emit in real time.
 */
export const createNotification = async ({
  recipient,
  type,
  title,
  message,
  metadata = {},
  dedupeKey = null,
}) => {
  if (!recipient) return null;

  const prefKey = getPreferenceKey(type);
  if (prefKey) {
    const user = await User.findById(recipient).select('notificationPreferences');
    if (user?.notificationPreferences && user.notificationPreferences[prefKey] === false) {
      return null;
    }
  }

  let notification;
  try {
    notification = await Notification.create({
      recipient,
      type,
      title,
      message,
      metadata,
      dedupeKey,
    });
  } catch (err) {
    if (err.code === 11000 && dedupeKey) {
      return null;
    }
    throw err;
  }

  const io = getIO();
  if (io) {
    io.to(`user:${recipient.toString()}`).emit('notification:new', {
      id: notification._id,
      type: notification.type,
      title: notification.title,
      message: notification.message,
      metadata: notification.metadata,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    });
  }

  return notification;
};
