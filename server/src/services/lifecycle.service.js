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

  if (requestService.isStepApprover(step, actorId, actorRole)) {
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

function assertNotOwner(reqDoc, actorId) {
  if (String(reqDoc.ownerId) === String(actorId)) {
    throw new ApiError(403, 'FORBIDDEN', 'You cannot act on your own request');
  }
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

async function approveRequest(requestId, actorId, actorRole, comment, expectedVersion) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  if (reqDoc.status !== 'Pending') {
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', `Cannot approve a ${reqDoc.status} request`);
  }

  assertNotOwner(reqDoc, actorId);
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
      ...(comment ? { [`steps.${idx}.comment`]: comment } : {}),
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
    comment,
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
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', `Cannot ${action} a ${reqDoc.status} request`);
  }

  assertNotOwner(reqDoc, actorId);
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
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Only Sent Back requests can be resubmitted');
  }

  if (payload.type && payload.type !== reqDoc.type) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'Request type cannot be changed on resubmit');
  }

  const user = await User.findById(ownerId);
  if (!user?.managerId) {
    throw new ApiError(
      400,
      'NO_REPORTING_MANAGER',
      'You must have a reporting manager assigned before resubmitting a request'
    );
  }

  let days = reqDoc.days;
  let startDate = reqDoc.startDate;
  let endDate = reqDoc.endDate;

  if (reqDoc.type === 'Leave' || reqDoc.type === 'Work From Home') {
    startDate = new Date(payload.startDate);
    endDate = new Date(payload.endDate);
    days = requestService.computeDays(startDate, endDate);
    await requestService.assertDatesAvailable(
      ownerId,
      reqDoc.type,
      startDate,
      endDate,
      days,
      reqDoc._id
    );
  }

  const evaluated = await workflowService.evaluateWorkflow(reqDoc.type, {
    days,
    amount: payload.amount ?? reqDoc.amount ?? null,
  });

  const resetSteps = await requestService.resolveApprovalSteps(evaluated, user);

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
    throw new ApiError(409, 'INVALID_STATUS_TRANSITION', 'Only approved leave requests can be cancelled');
  }
  if (new Date() >= new Date(reqDoc.startDate)) {
    throw new ApiError(409, 'LEAVE_ALREADY_STARTED', 'Cannot cancel leave on or after its start date');
  }

  await User.findByIdAndUpdate(ownerId, { $inc: { leaveBalance: reqDoc.days } });

  let updated;
  try {
    updated = await atomicUpdateRequest(reqDoc, expectedVersion, { status: 'Cancelled' });
  } catch (err) {
    await User.findByIdAndUpdate(ownerId, { $inc: { leaveBalance: -reqDoc.days } });
    throw err;
  }

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: 'Cancelled',
    actorId: ownerId,
  });

  return requestService.mapRequest(updated);
}

async function withdrawRequest(requestId, ownerId, expectedVersion) {
  const reqDoc = await Request.findById(requestId);
  if (!reqDoc) throw new ApiError(404, 'REQUEST_NOT_FOUND', 'Request not found');
  if (String(reqDoc.ownerId) !== String(ownerId)) {
    throw new ApiError(403, 'FORBIDDEN', 'Only the request owner can withdraw it');
  }
  if (!['Pending', 'Sent Back'].includes(reqDoc.status)) {
    throw new ApiError(
      409,
      'INVALID_STATUS_TRANSITION',
      `Cannot withdraw a request with status ${reqDoc.status}`
    );
  }

  const updated = await atomicUpdateRequest(reqDoc, expectedVersion, { status: 'Withdrawn' });

  await AuditEntry.create({
    entityType: 'Request',
    entityId: reqDoc._id,
    action: 'Withdrawn',
    actorId: ownerId,
  });

  return requestService.mapRequest(updated);
}

module.exports = {
  approveRequest,
  rejectOrSendBack,
  resubmitRequest,
  cancelApprovedLeave,
  withdrawRequest,
  resolveApproverAuthority,
};
