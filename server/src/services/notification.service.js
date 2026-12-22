const { Notification } = require('../models/notification.model');
const ApiError = require('../utils/ApiError');

function mapNotification(doc) {
  return {
    id: String(doc._id),
    title: doc.title,
    message: doc.message,
    isRead: doc.isRead,
    entityType: doc.entityType,
    entityId: doc.entityId ? String(doc.entityId) : null,
    createdAt: doc.createdAt,
  };
}

async function listMyNotifications(userId, { limit = 20 } = {}) {
  const [items, unreadCount] = await Promise.all([
    Notification.find({ userId }).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return {
    items: items.map(mapNotification),
    unreadCount,
  };
}

async function markAsRead(id, userId) {
  const updated = await Notification.findOneAndUpdate(
    { _id: id, userId },
    { $set: { isRead: true } },
    { new: true }
  );
  if (!updated) {
    throw new ApiError(404, 'NOTIFICATION_NOT_FOUND', 'Notification not found');
  }
  return mapNotification(updated);
}

async function markAllAsRead(userId) {
  await Notification.updateMany({ userId, isRead: false }, { $set: { isRead: true } });
  return { message: 'All notifications marked as read' };
}

module.exports = { listMyNotifications, markAsRead, markAllAsRead };
