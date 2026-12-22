const delegationService = require('../services/delegation.service');
const { sendSuccess, sendPaginated } = require('../utils/response');

async function createDelegation(req, res, next) {
  try {
    const created = await delegationService.createDelegation(req.user.id, req.body);
    return sendSuccess(res, created, 201);
  } catch (err) {
    return next(err);
  }
}

async function listMyDelegations(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await delegationService.listMyDelegations(
      req.user.id,
      { page, limit }
    );
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function revokeDelegation(req, res, next) {
  try {
    const updated = await delegationService.revokeDelegation(req.params.id, req.user.id);
    return sendSuccess(res, updated);
  } catch (err) {
    return next(err);
  }
}

module.exports = { createDelegation, listMyDelegations, revokeDelegation };
