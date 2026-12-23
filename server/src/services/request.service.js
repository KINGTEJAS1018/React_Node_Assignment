const { Request } = require('../models/request.model');
const { User } = require('../models/user.model');
const { AuditEntry } = require('../models/auditEntry.model');
const workflowService = require('./workflow.service');
const delegationService = require('./delegation.service');
const ApiError = require('../utils/ApiError');
const { buildSort } = require('../utils/response');

const MAX_NUMBER_ATTEMPTS = 3;

function mapRequest(doc) {
  return {
    id: String(doc._id),
    requestNumber: doc.requestNumber,
    version: doc.version ?? 0,
    ownerId: doc.ownerId?._id ? String(doc.ownerId._id) : String(doc.ownerId),
    ownerName: doc.ownerId?.name || null,
    type: doc.type,
    status: doc.status,
    leaveType: doc.leaveType,
    startDate: doc.startDate,
    endDate: doc.endDate,
    days: doc.days,
    expenseDate: doc.expenseDate,
    category: doc.category,
    amount: doc.amount,
    reason: doc.reason,
    currentStepIndex: doc.currentStepIndex,
    stepStartedAt: doc.stepStartedAt,
    steps: doc.steps.map((s) => ({
      order: s.order,
      approverType: s.approverType,
      approverRole: s.approverRole,
      approverId: s.approverId?._id ? String(s.approverId._id) : s.approverId ? String(s.approverId) : null,
      approverName: s.approverId?.name || null,
      escalationTimeoutMinutes: s.escalationTimeoutMinutes,
      status: s.status,
      actedAt: s.actedAt,
      comment: s.comment,
      escalated: Boolean(s.escalated),
    })),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function isStepApprover(step, userId, role) {
  if (!step) return false;
  if (step.approverId && String(step.approverId._id || step.approverId) === String(userId)) {
    return true;
  }
  return step.approverType === 'Role' && step.approverRole === role;
}

function computeDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  start.setUTCHours(0, 0, 0, 0);
  end.setUTCHours(0, 0, 0, 0);
  return Math.floor((end - start) / 86400000) + 1;
}

async function resolveApprovalSteps(evaluatedSteps, owner) {
  return Promise.all(
    evaluatedSteps.map(async (step, idx) => {
      let approverId = null;
      if (step.approverType === 'ReportingManager') {
        approverId = owner.managerId;
      } else if (step.approverRole) {
        const roleUser = await User.findOne({ role: step.approverRole, isActive: true });
        approverId = roleUser ? roleUser._id : null;
      }
      return {
        order: idx + 1,
        approverType: step.approverType,
        approverRole: step.approverRole,
        approverId,
        escalationTimeoutMinutes: step.escalationTimeoutMinutes,
        status: 'Pending',
        escalated: false,
      };
    })
  );
}

async function getLeaveBalanceSummary(userId, excludeRequestId = null) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const pendingLeaves = await Request.find({
    ownerId: userId,
    type: 'Leave',
    status: { $in: ['Pending', 'Sent Back'] },
    ...(excludeRequestId ? { _id: { $ne: excludeRequestId } } : {}),
  });

  const pending = pendingLeaves.reduce((sum, r) => sum + (r.days || 0), 0);
  const total = user.leaveBalance ?? 0;

  return {
    total,
    pending,
    available: Math.max(0, total - pending),
  };
}

async function assertDatesAvailable(userId, type, startDate, endDate, days, excludeRequestId = null) {
  const overlapping = await Request.findOne({
    ownerId: userId,
    type: { $in: ['Leave', 'Work From Home'] },
    status: { $in: ['Pending', 'Approved', 'Sent Back'] },
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
    ...(excludeRequestId ? { _id: { $ne: excludeRequestId } } : {}),
  });

  if (overlapping) {
    throw new ApiError(
      409,
      'OVERLAPPING_DATES',
      'You already have a Pending or Approved request for overlapping dates'
    );
  }

  if (type === 'Leave') {
    const balance = await getLeaveBalanceSummary(userId, excludeRequestId);
    if (days > balance.available) {
      throw new ApiError(
        400,
        'INSUFFICIENT_LEAVE_BALANCE',
        `Insufficient leave balance. Available: ${balance.available} days, requested: ${days} days`
      );
    }
  }
}

async function createRequest(userId, payload) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }
  if (!user.managerId) {
    throw new ApiError(
      400,
      'NO_REPORTING_MANAGER',
      'You must have a reporting manager assigned before raising a request'
    );
  }

  let days = null;
  let startDate = null;
  let endDate = null;

  if (payload.type === 'Leave' || payload.type === 'Work From Home') {
    startDate = new Date(payload.startDate);
    endDate = new Date(payload.endDate);
    days = computeDays(startDate, endDate);

    await assertDatesAvailable(userId, payload.type, startDate, endDate, days);
  }

  const evaluatedSteps = await workflowService.evaluateWorkflow(payload.type, {
    days,
    amount: payload.amount ?? null,
  });

  const resolvedSteps = await resolveApprovalSteps(evaluatedSteps, user);

  const buildDoc = (requestNumber) => ({
    requestNumber,
    ownerId: userId,
    type: payload.type,
    status: 'Pending',
    leaveType: payload.type === 'Leave' ? payload.leaveType : null,
    startDate,
    endDate,
    days,
    expenseDate: payload.type === 'Expense Claim' ? new Date(payload.expenseDate) : null,
    category: payload.type === 'Expense Claim' ? payload.category : null,
    amount: payload.type === 'Expense Claim' ? payload.amount : null,
    reason: payload.reason,
    steps: resolvedSteps,
    currentStepIndex: 0,
    stepStartedAt: new Date(),
  });

  let created;
  for (let attempt = 1; !created; attempt += 1) {
    const last = await Request.findOne().sort({ requestNumber: -1 }).select('requestNumber');
    try {
      created = await Request.create(buildDoc(last ? last.requestNumber + 1 : 2001));
    } catch (err) {
      if (err.code !== 11000 || attempt >= MAX_NUMBER_ATTEMPTS) throw err;
    }
  }

  await AuditEntry.create({
    entityType: 'Request',
    entityId: created._id,
    action: 'Raised',
    actorId: userId,
    comment: payload.reason,
  });

  const populated = await Request.findById(created._id)
    .populate('ownerId', 'name')
    .populate('steps.approverId', 'name');

  return mapRequest(populated);
}

async function getMyRequests(
  userId,
  { page = 1, limit = 10, status, type, search, sortBy = 'createdAt', sortOrder = 'desc' }
) {
  const filter = { ownerId: userId };
  if (status) filter.status = status;
  if (type) filter.type = type;
  if (search) {
    filter.$or = [
      { reason: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
  }

  const allowedSort = ['createdAt', 'requestNumber', 'status', 'type'];
  const sortField = allowedSort.includes(sortBy) ? sortBy : 'createdAt';
  const sortDir = sortOrder === 'asc' ? 1 : -1;

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Request.find(filter)
      .populate('ownerId', 'name')
      .populate('steps.approverId', 'name')
      .sort({ [sortField]: sortDir })
      .skip(skip)
      .limit(limit),
    Request.countDocuments(filter),
  ]);

  return {
    items: items.map(mapRequest),
    pagination: { page, limit, total },
  };
}

async function getRequestById(requestId, userId, userRole) {
  const reqDoc = await Request.findById(requestId)
    .populate('ownerId', 'name')
    .populate('steps.approverId', 'name');

  if (!reqDoc) {
    throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  }

  const isOwner = String(reqDoc.ownerId._id || reqDoc.ownerId) === String(userId);
  const isApprover = reqDoc.steps.some(
    (s) =>
      isStepApprover(s, userId, userRole) ||
      (s.actedBy && String(s.actedBy._id || s.actedBy) === String(userId))
  );
  const delegatorIds = await delegationService.getActiveDelegatorIds(userId);
  const isDelegate = reqDoc.steps.some(
    (s) => s.approverId && delegatorIds.includes(String(s.approverId._id || s.approverId))
  );
  if (!isOwner && !isApprover && !isDelegate && !['HR', 'Admin'].includes(userRole)) {
    throw new ApiError(403, 'FORBIDDEN', 'You do not have permission to view this request');
  }

  const auditLogs = await AuditEntry.find({
    entityType: 'Request',
    entityId: reqDoc._id,
  })
    .populate('actorId', 'name role')
    .populate('onBehalfOfId', 'name')
    .sort({ createdAt: 1 });

  const currentStep = reqDoc.steps[reqDoc.currentStepIndex];
  const isCurrentApprover =
    reqDoc.status === 'Pending' &&
    Boolean(currentStep) &&
    (isStepApprover(currentStep, userId, userRole) ||
      Boolean(
        currentStep.approverId &&
          delegatorIds.includes(String(currentStep.approverId._id || currentStep.approverId))
      ));

  return {
    request: mapRequest(reqDoc),
    auditTrail: auditLogs.map((a) => ({
      id: String(a._id),
      action: a.action,
      actorName: a.actorId?.name || 'System',
      actorRole: a.actorId?.role || null,
      onBehalfOfName: a.onBehalfOfId?.name || null,
      comment: a.comment,
      createdAt: a.createdAt,
    })),
    permissions: {
      canApprove: isCurrentApprover && reqDoc.status === 'Pending',
      canReject: isCurrentApprover && reqDoc.status === 'Pending',
      canSendBack: isCurrentApprover && reqDoc.status === 'Pending',
      canWithdraw: isOwner && ['Pending', 'Sent Back'].includes(reqDoc.status),
      canResubmit: isOwner && reqDoc.status === 'Sent Back',
      canCancel:
        isOwner &&
        reqDoc.type === 'Leave' &&
        reqDoc.status === 'Approved' &&
        new Date() < new Date(reqDoc.startDate),
    },
  };
}

async function getInboxRequests(
  userId,
  userRole,
  { page = 1, limit = 10, type, search, sortBy, sortOrder }
) {
  const delegatorIds = await delegationService.getActiveDelegatorIds(userId);
  const approverIds = [String(userId), ...delegatorIds];

  const filter = { status: 'Pending' };
  if (type) filter.type = type;
  if (search) {
    filter.$or = [
      { reason: { $regex: search, $options: 'i' } },
      { category: { $regex: search, $options: 'i' } },
    ];
  }

  const allPending = await Request.find(filter)
    .populate('ownerId', 'name')
    .populate('steps.approverId', 'name')
    .sort(buildSort(['createdAt', 'requestNumber', 'type'], sortBy, sortOrder, 'asc'));

  const matched = allPending.filter((reqDoc) => {
    const step = reqDoc.steps[reqDoc.currentStepIndex];
    if (!step) return false;
    return (
      isStepApprover(step, userId, userRole) ||
      Boolean(step.approverId && approverIds.includes(String(step.approverId._id || step.approverId)))
    );
  });

  const total = matched.length;
  const skip = (page - 1) * limit;
  const items = matched.slice(skip, skip + limit).map(mapRequest);

  return { items, pagination: { page, limit, total } };
}

module.exports = {
  createRequest,
  getMyRequests,
  getInboxRequests,
  getRequestById,
  getLeaveBalanceSummary,
  computeDays,
  isStepApprover,
  resolveApprovalSteps,
  assertDatesAvailable,
  mapRequest,
};
