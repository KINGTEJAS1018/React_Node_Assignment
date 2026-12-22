const notificationService = require('../services/notification.service');
const { sendSuccess } = require('../utils/response');

async function listMyNotifications(req, res, next) {
  try {
    const data = await notificationService.listMyNotifications(req.user.id);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

async function markAsRead(req, res, next) {
  try {
    const updated = await notificationService.markAsRead(req.params.id, req.user.id);
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function markAllAsRead(req, res, next) {
  try {
    const result = await notificationService.markAllAsRead(req.user.id);
    return sendSuccess(res, result);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listMyNotifications, markAsRead, markAllAsRead };
