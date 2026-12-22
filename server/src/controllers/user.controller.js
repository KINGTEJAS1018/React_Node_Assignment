const userService = require('../services/user.service');
const { sendSuccess, sendPaginated } = require('../utils/response');

async function listUsers(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await userService.listUsers({
      page,
      limit,
      search: req.query.search,
      sortBy: req.query.sortBy,
      sortOrder: req.query.sortOrder,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function listManagers(_req, res, next) {
  try {
    const managers = await userService.listManagers();
    return sendSuccess(res, managers);
  } catch (err) {
    return next(err);
  }
}

async function listDelegates(req, res, next) {
  try {
    const users = await userService.listDelegateCandidates(req.user.id);
    return sendSuccess(res, users);
  } catch (err) {
    return next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await userService.updateUser(req.params.id, req.body);
    return sendSuccess(res, user);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listUsers, listManagers, listDelegates, updateUser };
