const managerRequestService = require('../services/managerRequest.service');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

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

async function listManagerRequests(req, res, next) {
  try {
    const { page, limit, sortBy, sortOrder } = parsePagination(req.query);
    if (req.user.role === 'Admin') {
      const { items, pagination } = await managerRequestService.listManagerRequests({
        page,
        limit,
        status: req.query.status,
        sortBy,
        sortOrder,
      });
      return sendPaginated(res, items, pagination);
    }

    const { items, pagination } = await managerRequestService.getMyManagerRequests(
      req.user.id,
      { page, limit, sortBy, sortOrder }
    );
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
  listManagerRequests,
  decideManagerRequest,
};
