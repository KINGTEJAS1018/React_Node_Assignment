const { Request } = require('../models/request.model');
const { User } = require('../models/user.model');
const { AuditEntry } = require('../models/auditEntry.model');
const workflowService = require('./workflow.service');
const delegationService = require('./delegation.service');
const ApiError = require('../utils/ApiError');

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

function computeDays(startDate, endDate) {
  const start = new Date(startDate);
  const end = new Date(endDate);
  start.setUTCHours(0, 0, 0, 0);
  end.setUTCHours(0, 0, 0, 0);
  return Math.floor((end - start) / 86400000) + 1;
}

async function getLeaveBalanceSummary(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }

  const pendingLeaves = await Request.find({
    ownerId: userId,
    type: 'Leave',
    status: { $in: ['Pending', 'Sent Back'] },
  });

  const pending = pendingLeaves.reduce((sum, r) => sum + (r.days || 0), 0);
  const total = user.leaveBalance ?? 0;

  return {
    total,
    pending,
    available: Math.max(0, total - pending),
  };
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

    const overlapping = await Request.findOne({
      ownerId: userId,
      type: { $in: ['Leave', 'Work From Home'] },
      status: { $in: ['Pending', 'Approved'] },
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
    });

    if (overlapping) {
      throw new ApiError(
        409,
        'OVERLAPPING_DATES',
        'You already have a Pending or Approved request for overlapping dates'
      );
    }

    if (payload.type === 'Leave') {
      const balance = await getLeaveBalanceSummary(userId);
      if (days > balance.available) {
        throw new ApiError(
          400,
          'INSUFFICIENT_LEAVE_BALANCE',
          `Insufficient leave balance. Available: ${balance.available} days, requested: ${days} days`
        );
      }
    }
  }

  const evaluatedSteps = await workflowService.evaluateWorkflow(payload.type, {
    days,
    amount: payload.amount ?? null,
  });

  const resolvedSteps = await Promise.all(
    evaluatedSteps.map(async (step, idx) => {
      let approverId = null;
      if (step.approverType === 'ReportingManager') {
        approverId = user.managerId;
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
      };
    })
  );

  const last = await Request.findOne().sort({ requestNumber: -1 }).select('requestNumber');
  const requestNumber = last ? last.requestNumber + 1 : 2001;

  const created = await Request.create({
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
    (s) => s.approverId && String(s.approverId._id || s.approverId) === String(userId)
  );
  if (!isOwner && !isApprover && !['HR', 'Admin'].includes(userRole)) {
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
  let isCurrentApprover = false;
  if (reqDoc.status === 'Pending' && currentStep) {
    if (currentStep.approverId && String(currentStep.approverId._id || currentStep.approverId) === String(userId)) {
      isCurrentApprover = true;
    } else if (!currentStep.approverId && currentStep.approverType === 'Role' && currentStep.approverRole === userRole) {
      isCurrentApprover = true;
    } else if (currentStep.approverId) {
      isCurrentApprover = await delegationService.isActiveDelegateFor(
        userId,
        currentStep.approverId._id || currentStep.approverId
      );
    }
  }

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
  { page = 1, limit = 10, type, search, sortOrder = 'asc' }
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
    .sort({ createdAt: sortOrder === 'desc' ? -1 : 1 });

  const matched = allPending.filter((reqDoc) => {
    const step = reqDoc.steps[reqDoc.currentStepIndex];
    if (!step) return false;
    if (step.approverId) {
      return approverIds.includes(String(step.approverId._id || step.approverId));
    }
    return step.approverType === 'Role' && step.approverRole === userRole;
  });

  const total = matched.length;
  const skip = (page - 1) * limit;
  const items = matched.slice(skip, skip + limit).map(mapRequest);

  return { items, pagination: { page, limit, total } };
}

async function withdrawRequest(requestId, userId) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) {
    throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  }

  if (String(reqDoc.ownerId) !== String(userId)) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the request owner can withdraw it');
  }

  if (!['Pending', 'Sent Back'].includes(reqDoc.status)) {
    throw new ApiError(
      400,
      'INVALID_STATUS_TRANSITION',
      `Cannot withdraw a request with status ${reqDoc.status}`
    );
  }

  reqDoc.status = 'Withdrawn';
  await reqDoc.save();

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: 'Withdrawn',
    actorId: userId,
  });

  const populated = await Request.findById(reqDoc._id)
    .populate('ownerId', 'name')
    .populate('steps.approverId', 'name');

  return mapRequest(populated);
}

module.exports = {
  createRequest,
  getMyRequests,
  getInboxRequests,
  getRequestById,
  withdrawRequest,
  getLeaveBalanceSummary,
  computeDays,
  mapRequest,
};
