const delegationService = require('../services/delegation.service');
const { sendSuccess, sendPaginated, parsePagination } = require('../utils/response');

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
    const { page, limit, sortBy, sortOrder } = parsePagination(req.query);
    const { items, pagination } = await delegationService.listMyDelegations(
      req.user.id,
      { page, limit, sortBy, sortOrder }
    );
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function revokeDelegation(req, res, next) {
  try {
    await delegationService.revokeDelegation(req.params.id, req.user.id);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

module.exports = { createDelegation, listMyDelegations, revokeDelegation };
