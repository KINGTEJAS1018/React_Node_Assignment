const requestService = require('../services/request.service');
const lifecycleService = require('../services/lifecycle.service');
const { sendSuccess, sendPaginated } = require('../utils/response');

async function createRequest(req, res, next) {
  try {
    const created = await requestService.createRequest(req.user.id, req.body);
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
}

async function getMyRequests(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await requestService.getMyRequests(req.user.id, {
      page,
      limit,
      status: req.query.status,
      type: req.query.type,
      search: req.query.search,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function getLeaveBalance(req, res, next) {
  try {
    const summary = await requestService.getLeaveBalanceSummary(req.user.id);
    return sendSuccess(res, summary);
  } catch (err) {
    return next(err);
  }
}

async function getRequestById(req, res, next) {
  try {
    const data = await requestService.getRequestById(
      req.params.id,
      req.user.id,
      req.user.role
    );
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

async function withdrawRequest(req, res, next) {
  try {
    const updated = await requestService.withdrawRequest(req.params.id, req.user.id);
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function getInbox(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await requestService.getInboxRequests(
      req.user.id,
      req.user.role,
      {
        page,
        limit,
        type: req.query.type,
        search: req.query.search,
        sortOrder: req.query.sortOrder,
      }
    );
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function approveRequest(req, res, next) {
  try {
    const updated = await lifecycleService.approveRequest(
      req.params.id,
      req.user.id,
      req.user.role,
      req.body?.version
    );
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function rejectRequest(req, res, next) {
  try {
    const updated = await lifecycleService.rejectOrSendBack(
      req.params.id,
      req.user.id,
      req.user.role,
      'Rejected',
      req.body.comment,
      req.body.version
    );
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function sendBackRequest(req, res, next) {
  try {
    const updated = await lifecycleService.rejectOrSendBack(
      req.params.id,
      req.user.id,
      req.user.role,
      'Sent Back',
      req.body.comment,
      req.body.version
    );
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function resubmitRequest(req, res, next) {
  try {
    const updated = await lifecycleService.resubmitRequest(
      req.params.id,
      req.user.id,
      req.body,
      req.body.version
    );
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

async function cancelRequest(req, res, next) {
  try {
    const updated = await lifecycleService.cancelApprovedLeave(
      req.params.id,
      req.user.id,
      req.body?.version
    );
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createRequest,
  getMyRequests,
  getInbox,
  getLeaveBalance,
  getRequestById,
  withdrawRequest,
  approveRequest,
  rejectRequest,
  sendBackRequest,
  resubmitRequest,
  cancelRequest,
};
