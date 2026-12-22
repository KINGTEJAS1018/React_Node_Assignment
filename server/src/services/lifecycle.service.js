const { Request } = require('../models/request.model');
const { User } = require('../models/user.model');
const { AuditEntry } = require('../models/auditEntry.model');
const { Notification } = require('../models/notification.model');
const delegationService = require('./delegation.service');
const workflowService = require('./workflow.service');
const requestService = require('./request.service');
const ApiError = require('../utils/ApiError');

async function resolveApproverAuthority(reqDoc, actorId, actorRole) {
  const step = reqDoc.steps[reqDoc.currentStepIndex];
  if (!step) return { permitted: false, onBehalfOfId: null };

  if (step.approverId && String(step.approverId) === String(actorId)) {
    return { permitted: true, onBehalfOfId: null };
  }

  if (!step.approverId && step.approverType === 'Role' && step.approverRole === actorRole) {
    return { permitted: true, onBehalfOfId: null };
  }

  if (step.approverId) {
    const delegated = await delegationService.isActiveDelegateFor(actorId, step.approverId);
    if (delegated) {
      return { permitted: true, onBehalfOfId: step.approverId };
    }
  }

  return { permitted: false, onBehalfOfId: null };
}

async function atomicUpdateRequest(reqDoc, expectedVersion, updateSet) {
  const versionToMatch = expectedVersion !== undefined ? expectedVersion : reqDoc.version;
  const updated = await Request.findOneAndUpdate(
    { _id: reqDoc._id, version: versionToMatch },
    { $set: updateSet, $inc: { version: 1 } },
    { new: true }
  )
    .populate('ownerId', 'name')
    .populate('steps.approverId', 'name');

  if (!updated) {
    throw new ApiError(
      409,
      'CONFLICT',
      'This request was updated by another user. Refreshing latest state.'
    );
  }
  return updated;
}

async function approveRequest(requestId, actorId, actorRole, expectedVersion) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  if (reqDoc.status !== 'Pending') {
    throw new ApiError(400, 'INVALID_STATUS_TRANSITION', `Cannot approve a ${reqDoc.status} request`);
  }

  const { permitted, onBehalfOfId } = await resolveApproverAuthority(reqDoc, actorId, actorRole);
  if (!permitted) {
    throw new ApiError(403, 'FORBIDDEN', 'You are not the assigned approver for this step');
  }

  const idx = reqDoc.currentStepIndex;
  const isFinalStep = idx + 1 >= reqDoc.steps.length;
  const nextStatus = isFinalStep ? 'Approved' : 'Pending';
  const nextStepIndex = isFinalStep ? idx : idx + 1;

  if (isFinalStep && reqDoc.type === 'Leave') {
    const deducted = await User.findOneAndUpdate(
      { _id: reqDoc.ownerId, leaveBalance: { $gte: reqDoc.days } },
      { $inc: { leaveBalance: -reqDoc.days } }
    );
    if (!deducted) {
      throw new ApiError(400, 'INSUFFICIENT_LEAVE_BALANCE', 'Insufficient leave balance at approval');
    }
  }

  let updated;
  try {
    updated = await atomicUpdateRequest(reqDoc, expectedVersion, {
      status: nextStatus,
      currentStepIndex: nextStepIndex,
      stepStartedAt: new Date(),
      [`steps.${idx}.status`]: 'Approved',
      [`steps.${idx}.actedBy`]: actorId,
      [`steps.${idx}.actedAt`]: new Date(),
      [`steps.${idx}.onBehalfOf`]: onBehalfOfId,
    });
  } catch (err) {
    if (isFinalStep && reqDoc.type === 'Leave') {
      await User.findByIdAndUpdate(reqDoc.ownerId, { $inc: { leaveBalance: reqDoc.days } });
    }
    throw err;
  }

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: 'Approved',
    actorId,
    onBehalfOfId,
  });

  if (isFinalStep) {
    await Notification.create({
      userId: reqDoc.ownerId,
      title: `Request #${reqDoc.requestNumber} Approved`,
      message: `Your ${reqDoc.type} request has been approved.`,
      entityType: 'Request',
      entityId: reqDoc._id,
    });
  }

  return requestService.mapRequest(updated);
}

async function rejectOrSendBack(requestId, actorId, actorRole, action, comment, expectedVersion) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  if (reqDoc.status !== 'Pending') {
    throw new ApiError(400, 'INVALID_STATUS_TRANSITION', `Cannot ${action} a ${reqDoc.status} request`);
  }

  const { permitted, onBehalfOfId } = await resolveApproverAuthority(reqDoc, actorId, actorRole);
  if (!permitted) {
    throw new ApiError(403, 'FORBIDDEN', 'You are not the assigned approver for this step');
  }

  const idx = reqDoc.currentStepIndex;
  const targetStatus = action === 'Rejected' ? 'Rejected' : 'Sent Back';

  const updated = await atomicUpdateRequest(reqDoc, expectedVersion, {
    status: targetStatus,
    [`steps.${idx}.status`]: targetStatus,
    [`steps.${idx}.actedBy`]: actorId,
    [`steps.${idx}.actedAt`]: new Date(),
    [`steps.${idx}.comment`]: comment,
    [`steps.${idx}.onBehalfOf`]: onBehalfOfId,
  });

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: targetStatus,
    actorId,
    onBehalfOfId,
    comment,
  });

  await Notification.create({
    userId: reqDoc.ownerId,
    title: `Request #${reqDoc.requestNumber} ${targetStatus}`,
    message: `Your ${reqDoc.type} request was ${targetStatus.toLowerCase()}.`,
    entityType: 'Request',
    entityId: reqDoc._id,
  });

  return requestService.mapRequest(updated);
}

async function resubmitRequest(requestId, ownerId, payload, expectedVersion) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  if (String(reqDoc.ownerId) !== String(ownerId)) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the request owner can resubmit it');
  }
  if (reqDoc.status !== 'Sent Back') {
    throw new ApiError(400, 'INVALID_STATUS_TRANSITION', 'Only Sent Back requests can be resubmitted');
  }

  const user = await User.findById(ownerId);
  let days = reqDoc.days;
  let startDate = reqDoc.startDate;
  let endDate = reqDoc.endDate;

  if (reqDoc.type === 'Leave' || reqDoc.type === 'Work From Home') {
    startDate = new Date(payload.startDate);
    endDate = new Date(payload.endDate);
    days = requestService.computeDays(startDate, endDate);
  }

  const evaluated = await workflowService.evaluateWorkflow(reqDoc.type, {
    days,
    amount: payload.amount ?? reqDoc.amount ?? null,
  });

  const resetSteps = await Promise.all(
    evaluated.map(async (step, idx) => {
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
        escalated: false,
      };
    })
  );

  const updated = await atomicUpdateRequest(reqDoc, expectedVersion, {
    status: 'Pending',
    leaveType: reqDoc.type === 'Leave' ? payload.leaveType || reqDoc.leaveType : null,
    startDate,
    endDate,
    days,
    expenseDate: reqDoc.type === 'Expense Claim' ? new Date(payload.expenseDate) : null,
    category: reqDoc.type === 'Expense Claim' ? payload.category : null,
    amount: reqDoc.type === 'Expense Claim' ? payload.amount : null,
    reason: payload.reason,
    steps: resetSteps,
    currentStepIndex: 0,
    stepStartedAt: new Date(),
  });

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: 'Resubmitted',
    actorId: ownerId,
    comment: payload.reason,
  });

  return requestService.mapRequest(updated);
}

async function cancelApprovedLeave(requestId, ownerId, expectedVersion) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  if (String(reqDoc.ownerId) !== String(ownerId)) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the request owner can cancel it');
  }
  if (reqDoc.type !== 'Leave' || reqDoc.status !== 'Approved') {
    throw new ApiError(400, 'INVALID_STATUS_TRANSITION', 'Only approved leave requests can be cancelled');
  }
  if (new Date() >= new Date(reqDoc.startDate)) {
    throw new ApiError(400, 'LEAVE_ALREADY_STARTED', 'Cannot cancel leave on or after its start date');
  }

  const updated = await atomicUpdateRequest(reqDoc, expectedVersion, {
    status: 'Cancelled',
  });

  await User.findByIdAndUpdate(ownerId, { $inc: { leaveBalance: reqDoc.days } });

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: 'Cancelled',
    actorId: ownerId,
  });

  return requestService.mapRequest(updated);
}

module.exports = {
  approveRequest,
  rejectOrSendBack,
  resubmitRequest,
  cancelApprovedLeave,
  resolveApproverAuthority,
};
