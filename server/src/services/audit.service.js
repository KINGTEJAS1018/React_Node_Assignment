const { AuditEntry } = require('../models/auditEntry.model');
const { Request } = require('../models/request.model');
const { buildSort } = require('../utils/response');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function listAuditEntries({ page = 1, limit = 10, entityType, action, search, sortBy, sortOrder }) {
  const filter = {};
  if (entityType) filter.entityType = entityType;
  if (action) filter.action = action;
  if (search) filter.comment = { $regex: escapeRegex(search), $options: 'i' };

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    AuditEntry.find(filter)
      .populate('actorId', 'name role')
      .populate('onBehalfOfId', 'name')
      .sort(buildSort(['createdAt', 'action'], sortBy, sortOrder))
      .skip(skip)
      .limit(limit),
    AuditEntry.countDocuments(filter),
  ]);

  const mapped = items.map((a) => ({
    id: String(a._id),
    entityType: a.entityType,
    entityId: String(a.entityId),
    action: a.action,
    actorName: a.actorId?.name || 'System',
    actorRole: a.actorId?.role || null,
    onBehalfOfName: a.onBehalfOfId?.name || null,
    comment: a.comment,
    createdAt: a.createdAt,
  }));

  return { items: mapped, pagination: { page, limit, total } };
}

async function listAllRequests({
  page = 1,
  limit = 10,
  status,
  type,
  employeeId,
  startDate,
  endDate,
  search,
  sortBy,
  sortOrder,
}) {
  const filter = {};
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (employeeId) filter.ownerId = employeeId;
  if (startDate || endDate) {
    filter.createdAt = {};
    if (startDate) filter.createdAt.$gte = new Date(startDate);
    if (endDate) {
      const end = new Date(endDate);
      end.setUTCHours(23, 59, 59, 999);
      filter.createdAt.$lte = end;
    }
  }
  if (search) {
    filter.$or = [
      { reason: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Request.find(filter)
      .populate('ownerId', 'name email')
      .sort(buildSort(['createdAt', 'requestNumber', 'status', 'type'], sortBy, sortOrder))
      .skip(skip)
      .limit(limit),
    Request.countDocuments(filter),
  ]);

  return {
    items: items.map((doc) => ({
      id: String(doc._id),
      requestNumber: doc.requestNumber,
      ownerId: doc.ownerId?._id ? String(doc.ownerId._id) : String(doc.ownerId),
      ownerName: doc.ownerId?.name || null,
      type: doc.type,
      status: doc.status,
      days: doc.days,
      amount: doc.amount,
      category: doc.category,
      reason: doc.reason,
      createdAt: doc.createdAt,
    })),
    pagination: { page, limit, total },
  };
}

module.exports = { listAuditEntries, listAllRequests };
