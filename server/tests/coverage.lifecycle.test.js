const lifecycle = require('../src/services/lifecycle.service');
const { Request } = require('../src/models/request.model');
const { User } = require('../src/models/user.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const { Notification } = require('../src/models/notification.model');
const delegation = require('../src/services/delegation.service');
const workflow = require('../src/services/workflow.service');

jest.mock('../src/models/request.model', () => ({ Request: { findById: jest.fn(), findOneAndUpdate: jest.fn(), findOne: jest.fn(), find: jest.fn() } }));
jest.mock('../src/models/user.model', () => ({ User: { findById: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn(), findByIdAndUpdate: jest.fn() } }));
jest.mock('../src/models/auditEntry.model', () => ({ AuditEntry: { create: jest.fn() } }));
jest.mock('../src/models/notification.model', () => ({ Notification: { create: jest.fn() } }));
jest.mock('../src/services/delegation.service', () => ({ isActiveDelegateFor: jest.fn(), getActiveDelegatorIds: jest.fn() }));
jest.mock('../src/services/workflow.service', () => ({ evaluateWorkflow: jest.fn() }));

const populateResult = (result) => {
  const q = { populate: jest.fn() };
  q.populate.mockReturnValueOnce(q).mockReturnValueOnce(Promise.resolve(result));
  return q;
};
const doc = (changes = {}) => ({
  _id: 'request', requestNumber: 32, ownerId: 'owner', type: 'Expense Claim', status: 'Pending',
  version: 1, currentStepIndex: 0, steps: [{ approverType: 'ReportingManager', approverId: 'manager', status: 'Pending' }],
  ...changes,
});
const fails = async (promise, statusCode, code) => expect(promise).rejects.toMatchObject({ statusCode, code });

beforeEach(() => {
  jest.clearAllMocks();
  delegation.isActiveDelegateFor.mockResolvedValue(false);
  User.findByIdAndUpdate.mockResolvedValue({});
  AuditEntry.create.mockResolvedValue({});
  Notification.create.mockResolvedValue({});
});

test('approval authority covers missing step, direct manager, delegated manager and denied actor', async () => {
  expect(await lifecycle.resolveApproverAuthority({ steps: [], currentStepIndex: 0 }, 'm', 'Manager')).toEqual({ permitted: false, onBehalfOfId: null });
  const current = doc();
  expect(await lifecycle.resolveApproverAuthority(current, 'manager', 'Manager')).toEqual({ permitted: true, onBehalfOfId: null });
  delegation.isActiveDelegateFor.mockResolvedValueOnce(true);
  expect(await lifecycle.resolveApproverAuthority(current, 'delegate', 'Manager')).toEqual({ permitted: true, onBehalfOfId: 'manager' });
  delegation.isActiveDelegateFor.mockResolvedValueOnce(false);
  expect(await lifecycle.resolveApproverAuthority(current, 'other', 'Employee')).toEqual({ permitted: false, onBehalfOfId: null });
});

test('approval rejects missing, non-pending, own, unauthorized and underfunded requests', async () => {
  Request.findById.mockResolvedValueOnce(null);
  await fails(lifecycle.approveRequest('r', 'manager', 'Manager'), 404, 'REQUEST_NOT_FOUND');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Rejected' }));
  await fails(lifecycle.approveRequest('r', 'manager', 'Manager'), 409, 'INVALID_STATUS_TRANSITION');
  Request.findById.mockResolvedValueOnce(doc({ ownerId: 'owner' }));
  await fails(lifecycle.approveRequest('r', 'owner', 'Employee'), 403, 'FORBIDDEN');
  Request.findById.mockResolvedValueOnce(doc());
  await fails(lifecycle.approveRequest('r', 'other', 'Employee'), 403, 'FORBIDDEN');
  Request.findById.mockResolvedValueOnce(doc({ type: 'Leave', days: 3 }));
  User.findOneAndUpdate.mockResolvedValueOnce(null);
  await fails(lifecycle.approveRequest('r', 'manager', 'Manager'), 400, 'INSUFFICIENT_LEAVE_BALANCE');
});

test('role step approval carries comment and delegated attribution through atomic write and audit', async () => {
  const pending = doc({ steps: [{ approverType: 'Role', approverRole: 'HR', approverId: null, status: 'Pending' }] });
  Request.findById.mockResolvedValueOnce(pending);
  Request.findOneAndUpdate.mockReturnValueOnce(populateResult({ ...pending, status: 'Approved', steps: [{ ...pending.steps[0], status: 'Approved', comment: 'Checked' }] }));
  const result = await lifecycle.approveRequest('request', 'hr-user', 'HR', 'Checked', 1);
  expect(result.status).toBe('Approved');
  expect(Request.findOneAndUpdate).toHaveBeenCalledWith(expect.objectContaining({ version: 1 }), expect.objectContaining({ $set: expect.objectContaining({ 'steps.0.comment': 'Checked' }) }), { new: true });
  expect(AuditEntry.create).toHaveBeenCalledWith(expect.objectContaining({ actorId: 'hr-user', comment: 'Checked', onBehalfOfId: null }));
  expect(Notification.create).toHaveBeenCalledTimes(1);
});

test('reject/send-back reject stale status and persist valid decision comments', async () => {
  Request.findById.mockResolvedValueOnce(null);
  await fails(lifecycle.rejectOrSendBack('r', 'manager', 'Manager', 'Rejected'), 404, 'REQUEST_NOT_FOUND');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Approved' }));
  await fails(lifecycle.rejectOrSendBack('r', 'manager', 'Manager', 'Rejected'), 409, 'INVALID_STATUS_TRANSITION');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Approved' }));
  await fails(lifecycle.rejectOrSendBack('r', 'manager', 'Manager', 'Sent Back'), 409, 'INVALID_STATUS_TRANSITION');
  for (const [action, status] of [['Rejected', 'Rejected'], ['Sent Back', 'Sent Back']]) {
    const pending = doc();
    Request.findById.mockResolvedValueOnce(pending);
    Request.findOneAndUpdate.mockReturnValueOnce(populateResult({ ...pending, status }));
    const result = await lifecycle.rejectOrSendBack('r', 'manager', 'Manager', action, 'Please revise', 1);
    expect(result.status).toBe(status);
  }
  expect(Notification.create).toHaveBeenCalledTimes(2);
});

test('resubmit guards ownership, state, type and manager; supports expense and detects date conflict', async () => {
  Request.findById.mockResolvedValueOnce(null);
  await fails(lifecycle.resubmitRequest('r', 'owner', {}), 404, 'REQUEST_NOT_FOUND');
  Request.findById.mockResolvedValueOnce(doc({ ownerId: 'someone', status: 'Sent Back' }));
  await fails(lifecycle.resubmitRequest('r', 'owner', {}), 403, 'FORBIDDEN');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Pending' }));
  await fails(lifecycle.resubmitRequest('r', 'owner', {}), 409, 'INVALID_STATUS_TRANSITION');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Sent Back' }));
  await fails(lifecycle.resubmitRequest('r', 'owner', { type: 'Leave' }), 400, 'VALIDATION_ERROR');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Sent Back' }));
  User.findById.mockResolvedValueOnce({ managerId: null });
  await fails(lifecycle.resubmitRequest('r', 'owner', {}), 400, 'NO_REPORTING_MANAGER');
  const sentBackLeave = doc({ type: 'Leave', status: 'Sent Back', startDate: new Date('2026-12-28'), endDate: new Date('2026-12-29'), days: 2 });
  Request.findById.mockResolvedValueOnce(sentBackLeave);
  User.findById.mockResolvedValueOnce({ managerId: 'manager' });
  Request.findOne.mockResolvedValueOnce({ _id: 'overlap' });
  await fails(lifecycle.resubmitRequest('r', 'owner', { startDate: '2026-12-28', endDate: '2026-12-29' }), 409, 'OVERLAPPING_DATES');
  const sentBackExpense = doc({ status: 'Sent Back' });
  Request.findById.mockResolvedValueOnce(sentBackExpense);
  User.findById.mockResolvedValueOnce({ managerId: 'manager' });
  workflow.evaluateWorkflow.mockResolvedValueOnce([{ approverType: 'ReportingManager', approverRole: null, escalationTimeoutMinutes: 10 }]);
  Request.findOneAndUpdate.mockReturnValueOnce(populateResult({ ...sentBackExpense, status: 'Pending' }));
  const result = await lifecycle.resubmitRequest('r', 'owner', { expenseDate: '2026-12-24', category: 'Meals', amount: 10, reason: 'Corrected' });
  expect(result.status).toBe('Pending');
  expect(AuditEntry.create).toHaveBeenCalledWith(expect.objectContaining({ action: 'Resubmitted', comment: 'Corrected' }));
});

test('cancel guards and compensates leave balance when atomic cancellation conflicts', async () => {
  Request.findById.mockResolvedValueOnce(null);
  await fails(lifecycle.cancelApprovedLeave('r', 'owner'), 404, 'REQUEST_NOT_FOUND');
  Request.findById.mockResolvedValueOnce(doc({ ownerId: 'other', status: 'Approved', type: 'Leave' }));
  await fails(lifecycle.cancelApprovedLeave('r', 'owner'), 403, 'FORBIDDEN');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Pending', type: 'Leave' }));
  await fails(lifecycle.cancelApprovedLeave('r', 'owner'), 409, 'INVALID_STATUS_TRANSITION');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Approved', type: 'Leave', startDate: new Date(Date.now() - 1000) }));
  await fails(lifecycle.cancelApprovedLeave('r', 'owner'), 409, 'LEAVE_ALREADY_STARTED');
  const future = doc({ type: 'Leave', status: 'Approved', startDate: new Date(Date.now() + 86400000), days: 2 });
  Request.findById.mockResolvedValueOnce(future);
  Request.findOneAndUpdate.mockReturnValueOnce(populateResult(null));
  await fails(lifecycle.cancelApprovedLeave('r', 'owner', 1), 409, 'CONFLICT');
  expect(User.findByIdAndUpdate).toHaveBeenNthCalledWith(1, 'owner', { $inc: { leaveBalance: 2 } });
  expect(User.findByIdAndUpdate).toHaveBeenNthCalledWith(2, 'owner', { $inc: { leaveBalance: -2 } });
});

test('withdraw checks owner, status, missing document and atomic version conflicts', async () => {
  Request.findById.mockResolvedValueOnce(null);
  await fails(lifecycle.withdrawRequest('r', 'owner'), 404, 'REQUEST_NOT_FOUND');
  Request.findById.mockResolvedValueOnce(doc({ ownerId: 'other' }));
  await fails(lifecycle.withdrawRequest('r', 'owner'), 403, 'FORBIDDEN');
  Request.findById.mockResolvedValueOnce(doc({ status: 'Approved' }));
  await fails(lifecycle.withdrawRequest('r', 'owner'), 409, 'INVALID_STATUS_TRANSITION');
  const pending = doc({ version: 7 });
  Request.findById.mockResolvedValueOnce(pending);
  Request.findOneAndUpdate.mockReturnValueOnce(populateResult(null));
  await fails(lifecycle.withdrawRequest('r', 'owner', 6), 409, 'CONFLICT');
  expect(Request.findOneAndUpdate).toHaveBeenCalledWith({ _id: 'request', version: 6 }, expect.any(Object), { new: true });
  const sentBack = doc({ status: 'Sent Back' });
  Request.findById.mockResolvedValueOnce(sentBack);
  Request.findOneAndUpdate.mockReturnValueOnce(populateResult({ ...sentBack, status: 'Withdrawn' }));
  expect((await lifecycle.withdrawRequest('r', 'owner', 1)).status).toBe('Withdrawn');
  expect(AuditEntry.create).toHaveBeenCalledWith(expect.objectContaining({ action: 'Withdrawn', actorId: 'owner' }));
});
