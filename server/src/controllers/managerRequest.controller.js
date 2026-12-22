const managerRequestService = require('../services/managerRequest.service');
const { sendSuccess, sendPaginated } = require('../utils/response');

async function createManagerRequest(req, res, next) {
  try {
    const created = await managerRequestService.createManagerRequest(
      req.user.id,
      req.body
    );
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
}

async function getMyManagerRequests(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await managerRequestService.getMyManagerRequests(
      req.user.id,
      { page, limit }
    );
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function listManagerRequests(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await managerRequestService.listManagerRequests({
      page,
      limit,
      status: req.query.status,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function decideManagerRequest(req, res, next) {
  try {
    const decided = await managerRequestService.decideManagerRequest(
      req.params.id,
      req.user.id,
      req.body
    );
    return sendSuccess(res, decided);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createManagerRequest,
  getMyManagerRequests,
  listManagerRequests,
  decideManagerRequest,
};
