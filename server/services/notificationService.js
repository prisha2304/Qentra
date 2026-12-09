import Notification from '../models/Notification.js';
import { getIO } from '../utils/socketRegistry.js';

/**
 * Create an in-app notification and emit it in real time if Socket.IO is active.
 * Designed so external providers (email/SMS) can be plugged in here later.
 */
export const createNotification = async ({
  recipient,
  type,
  title,
  message,
  metadata = {},
}) => {
  if (!recipient) return null;

  const notification = await Notification.create({
    recipient,
    type,
    title,
    message,
    metadata,
  });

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
