import mongoose from 'mongoose';
import Notification from '../models/Notification.js';
import asyncHandler from '../utils/asyncHandler.js';

/**
 * GET /api/notifications
 */
export const getMyNotifications = asyncHandler(async (req, res) => {
  const { unreadOnly, limit = '30' } = req.query;
  const parsedLimit = Math.min(Math.max(Number(limit) || 30, 1), 100);

  const filter = { recipient: req.user.id };
  if (unreadOnly === 'true') {
    filter.isRead = false;
  }

  const [notifications, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(parsedLimit),
    Notification.countDocuments({ recipient: req.user.id, isRead: false }),
  ]);

  return res.status(200).json({
    status: 'success',
    unreadCount,
    notifications: notifications.map((n) => ({
      id: n._id,
      type: n.type,
      title: n.title,
      message: n.message,
      metadata: n.metadata,
      isRead: n.isRead,
      readAt: n.readAt,
      createdAt: n.createdAt,
    })),
  });
});

/**
 * PATCH /api/notifications/:notificationId/read
 */
export const markNotificationRead = asyncHandler(async (req, res) => {
  const { notificationId } = req.params;
  if (!mongoose.isValidObjectId(notificationId)) {
    res.status(400);
    throw new Error('Invalid notification ID');
  }

  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: req.user.id },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) {
    res.status(404);
    throw new Error('Notification not found');
  }

  return res.status(200).json({
    status: 'success',
    notification: {
      id: notification._id,
      isRead: notification.isRead,
      readAt: notification.readAt,
    },
  });
});

/**
 * PATCH /api/notifications/read-all
 */
export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany(
    { recipient: req.user.id, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  return res.status(200).json({
    status: 'success',
    message: 'All notifications marked as read',
  });
});
