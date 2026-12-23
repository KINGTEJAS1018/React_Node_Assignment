const { ManagerChangeRequest } = require('../models/managerChangeRequest.model');
const { User } = require('../models/user.model');
const { AuditEntry } = require('../models/auditEntry.model');
const { Notification } = require('../models/notification.model');
const { validateReportingLine } = require('./user.service');
const ApiError = require('../utils/ApiError');
const { buildSort } = require('../utils/response');

const SORT_FIELDS = ['createdAt', 'status'];

function mapManagerRequest(doc) {
  return {
    id: String(doc._id),
    employeeId: doc.employeeId?._id ? String(doc.employeeId._id) : String(doc.employeeId),
    employeeName: doc.employeeId?.name || null,
    employeeEmail: doc.employeeId?.email || null,
    requestedManagerId: doc.requestedManagerId?._id
      ? String(doc.requestedManagerId._id)
      : String(doc.requestedManagerId),
    requestedManagerName: doc.requestedManagerId?.name || null,
    reason: doc.reason,
    status: doc.status,
    reviewComment: doc.reviewComment,
    reviewedAt: doc.reviewedAt,
    createdAt: doc.createdAt,
  };
}

async function createManagerRequest(employeeId, { requestedManagerId, reason }) {
  if (String(employeeId) === String(requestedManagerId)) {
    throw new ApiError(400, 'INVALID_MANAGER', 'Cannot request yourself as manager');
  }

  const targetManager = await User.findById(requestedManagerId);
  if (!targetManager || !targetManager.isActive || targetManager.role !== 'Manager') {
    throw new ApiError(
      400,
      'INVALID_MANAGER',
      'Requested user must be an active user with the Manager role'
    );
  }

  const existingPending = await ManagerChangeRequest.findOne({
    employeeId,
    status: 'Pending',
  });
  if (existingPending) {
    throw new ApiError(
      409,
      'PENDING_MANAGER_REQUEST_EXISTS',
      'You already have a pending manager change request'
    );
  }

  const created = await ManagerChangeRequest.create({
    employeeId,
    requestedManagerId,
    reason,
    status: 'Pending',
  });

  await AuditEntry.create({
    entityType: 'ManagerChangeRequest',
    entityId: created._id,
    action: 'Raised',
    actorId: employeeId,
    comment: reason,
  });

  const populated = await ManagerChangeRequest.findById(created._id)
    .populate('employeeId', 'name email')
    .populate('requestedManagerId', 'name');

  return mapManagerRequest(populated);
}

async function getMyManagerRequests(employeeId, { page = 1, limit = 10, sortBy, sortOrder }) {
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    ManagerChangeRequest.find({ employeeId })
      .populate('employeeId', 'name email')
      .populate('requestedManagerId', 'name')
      .sort(buildSort(SORT_FIELDS, sortBy, sortOrder))
      .skip(skip)
      .limit(limit),
    ManagerChangeRequest.countDocuments({ employeeId }),
  ]);

  return {
    items: items.map(mapManagerRequest),
    pagination: { page, limit, total },
  };
}

async function listManagerRequests({ page = 1, limit = 10, status, sortBy, sortOrder }) {
  const filter = {};
  if (status) filter.status = status;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    ManagerChangeRequest.find(filter)
      .populate('employeeId', 'name email')
      .populate('requestedManagerId', 'name')
      .sort(buildSort(SORT_FIELDS, sortBy, sortOrder))
      .skip(skip)
      .limit(limit),
    ManagerChangeRequest.countDocuments(filter),
  ]);

  return {
    items: items.map(mapManagerRequest),
    pagination: { page, limit, total },
  };
}

async function decideManagerRequest(id, adminId, { decision, comment }) {
  const reqDoc = await ManagerChangeRequest.findById(id);
  if (!reqDoc) {
    throw new ApiError(404, 'MANAGER_REQUEST_NOT_FOUND', 'Manager change request not found');
  }

  if (reqDoc.status !== 'Pending') {
    throw new ApiError(409, 'ALREADY_DECIDED', 'This request has already been decided');
  }

  const employee = await User.findById(reqDoc.employeeId);
  const manager = await User.findById(reqDoc.requestedManagerId);
  if (!employee || !manager) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'Employee or requested manager not found');
  }

  if (decision === 'Approved') {
    await validateReportingLine(employee._id, manager._id);
    employee.managerId = manager._id;
    await employee.save();
  }

  reqDoc.status = decision;
  reqDoc.reviewedBy = adminId;
  reqDoc.reviewComment = comment || null;
  reqDoc.reviewedAt = new Date();
  await reqDoc.save();

  await AuditEntry.create({
    entityType: 'ManagerChangeRequest',
    entityId: reqDoc._id,
    action: decision,
    actorId: adminId,
    comment: comment || null,
  });

  await Notification.insertMany([
    {
      userId: employee._id,
      title: `Manager Request ${decision}`,
      message: `Your request to report to ${manager.name} was ${decision.toLowerCase()}.`,
      entityType: 'ManagerChangeRequest',
      entityId: reqDoc._id,
    },
    {
      userId: manager._id,
      title: `Team Reporting Update`,
      message: `${employee.name}'s request to report to you was ${decision.toLowerCase()}.`,
      entityType: 'ManagerChangeRequest',
      entityId: reqDoc._id,
    },
  ]);

  const populated = await ManagerChangeRequest.findById(reqDoc._id)
    .populate('employeeId', 'name email')
    .populate('requestedManagerId', 'name');

  return mapManagerRequest(populated);
}

module.exports = {
  createManagerRequest,
  getMyManagerRequests,
  listManagerRequests,
  decideManagerRequest,
};
