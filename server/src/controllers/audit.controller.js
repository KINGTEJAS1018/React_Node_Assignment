const auditService = require('../services/audit.service');
const { sendPaginated } = require('../utils/response');

async function listAuditEntries(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await auditService.listAuditEntries({
      page,
      limit,
      entityType: req.query.entityType,
      action: req.query.action,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

async function listAllRequests(req, res, next) {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 10));
    const { items, pagination } = await auditService.listAllRequests({
      page,
      limit,
      status: req.query.status,
      type: req.query.type,
      employeeId: req.query.employeeId,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search,
      sortOrder: req.query.sortOrder,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listAuditEntries, listAllRequests };
