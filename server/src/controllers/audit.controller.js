const auditService = require('../services/audit.service');
const { sendPaginated, parsePagination } = require('../utils/response');

async function listAuditEntries(req, res, next) {
  try {
    const { page, limit } = parsePagination(req.query);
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
    const { page, limit, sortOrder } = parsePagination(req.query);
    const { items, pagination } = await auditService.listAllRequests({
      page,
      limit,
      status: req.query.status,
      type: req.query.type,
      employeeId: req.query.employeeId,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      search: req.query.search,
      sortOrder,
    });
    return sendPaginated(res, items, pagination);
  } catch (err) {
    return next(err);
  }
}

module.exports = { listAuditEntries, listAllRequests };
