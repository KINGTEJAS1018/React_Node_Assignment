const { Request } = require('../src/models/request.model');
const { User } = require('../src/models/user.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const { Notification } = require('../src/models/notification.model');
const { Delegation } = require('../src/models/delegation.model');
const { ManagerChangeRequest } = require('../src/models/managerChangeRequest.model');
const { Workflow } = require('../src/models/workflow.model');
const requestService = require('../src/services/request.service');
const lifecycle = require('../src/services/lifecycle.service');
const audit = require('../src/services/audit.service');
const escalation = require('../src/services/escalation.service');
const managerService = require('../src/services/managerRequest.service');
const delegationService = require('../src/services/delegation.service');
const userService = require('../src/services/user.service');
const workflowService = jest.requireActual('../src/services/workflow.service');
const workflowMock = require('../src/services/workflow.service');

jest.mock('../src/models/request.model', () => ({
  Request: { find: jest.fn(), findOne: jest.fn(), findById: jest.fn(), create: jest.fn(), countDocuments: jest.fn(), findOneAndUpdate: jest.fn() },
  REQUEST_STATUSES: [], LEAVE_TYPES: ['Casual', 'Annual', 'Sick'],
}));
jest.mock('../src/models/user.model', () => ({
  User: { find: jest.fn(), findById: jest.fn(), findOne: jest.fn(), findOneAndUpdate: jest.fn(), findByIdAndUpdate: jest.fn(), countDocuments: jest.fn() },
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
}));
jest.mock('../src/models/auditEntry.model', () => ({ AuditEntry: { find: jest.fn(), create: jest.fn(), countDocuments: jest.fn() } }));
jest.mock('../src/models/notification.model', () => ({ Notification: { create: jest.fn(), insertMany: jest.fn() } }));
jest.mock('../src/models/delegation.model', () => ({ Delegation: { find: jest.fn(), findOne: jest.fn(), findById: jest.fn(), create: jest.fn(), countDocuments: jest.fn() } }));
jest.mock('../src/models/managerChangeRequest.model', () => ({ ManagerChangeRequest: { find: jest.fn(), findOne: jest.fn(), findById: jest.fn(), create: jest.fn(), countDocuments: jest.fn() } }));
jest.mock('../src/models/workflow.model', () => ({ Workflow: { find: jest.fn(), findOne: jest.fn(), findById: jest.fn(), findOneAndUpdate: jest.fn() }, REQUEST_TYPES: ['Leave', 'Work From Home', 'Expense Claim'] }));
jest.mock('../src/services/workflow.service', () => ({ evaluateWorkflow: jest.fn(), getWorkflowByType: jest.fn(), listWorkflows: jest.fn(), upsertWorkflow: jest.fn(), updateWorkflowByIdOrType: jest.fn(), getWorkflowByIdOrType: jest.fn() }));

const oid = (id) => ({ _id: id, name: `Name ${id}` });
const selectQuery = (value) => ({ select: jest.fn().mockResolvedValue(value) });
const populateQuery = (value) => { const q = { populate: jest.fn() }; q.populate.mockReturnValueOnce(q).mockReturnValueOnce(Promise.resolve(value)); return q; };
const rejected = async (promise, statusCode, code) => {
  await expect(promise).rejects.toMatchObject({ statusCode, code });
};

beforeEach(() => jest.resetAllMocks());

describe('direct service edge coverage', () => {
  test('request approver matching covers direct, role, null and mismatch', () => {
    expect(requestService.isStepApprover(null, 'u', 'HR')).toBe(false);
    expect(requestService.isStepApprover({ approverId: oid('u') }, 'u', 'Manager')).toBe(true);
    expect(requestService.isStepApprover({ approverId: 'u' }, 'u', 'Manager')).toBe(true);
    expect(requestService.isStepApprover({ approverType: 'Role', approverRole: 'HR', approverId: 'other' }, 'u', 'HR')).toBe(true);
    expect(requestService.isStepApprover({ approverType: 'Role', approverRole: 'HR' }, 'u', 'Manager')).toBe(false);
  });

  test('resolves manager and role steps even if another role user already exists', async () => {
    User.findOne.mockResolvedValueOnce({ _id: 'hr1' }).mockResolvedValueOnce(null);
    const steps = await requestService.resolveApprovalSteps([
      { approverType: 'ReportingManager', approverRole: null, escalationTimeoutMinutes: 5 },
      { approverType: 'Role', approverRole: 'HR', escalationTimeoutMinutes: 6 },
      { approverType: 'Role', approverRole: 'Admin', escalationTimeoutMinutes: 7 },
    ], { managerId: 'mgr1' });
    expect(steps.map((s) => s.approverId)).toEqual(['mgr1', 'hr1', null]);
    expect(User.findOne).toHaveBeenNthCalledWith(1, { role: 'HR', isActive: true });
  });

  test('request detail access covers owner, acted user, role-step, delegate, HR and unrelated user', async () => {
    const base = { _id: 'r1', ownerId: oid('owner'), type: 'Leave', status: 'Pending', steps: [{ approverType: 'Role', approverRole: 'HR', approverId: 'someone', actedBy: 'actor' }], currentStepIndex: 0 };
    const getOne = (doc) => Request.findById.mockReturnValueOnce(populateQuery(doc));
    const audits = () => AuditEntry.find.mockReturnValue({ populate: jest.fn().mockReturnThis(), sort: jest.fn().mockResolvedValue([]) });
    for (const [userId, role] of [['owner', 'Employee'], ['actor', 'Employee'], ['hr-user', 'HR'], ['admin', 'Admin']]) {
      getOne(base); audits();
      Delegation.find.mockReturnValue(selectQuery([]));
      const result = await requestService.getRequestById('r1', userId, role);
      expect(result.request.id).toBe('r1');
      if (userId === 'hr-user') expect(result.permissions.canApprove).toBe(true);
    }
    getOne(base); audits();
    Delegation.find.mockReturnValue(selectQuery([{ delegatorId: 'someone' }]));
    const delegated = await requestService.getRequestById('r1', 'delegate', 'Manager');
    expect(delegated.permissions.canApprove).toBe(true);
    getOne(base);
    Delegation.find.mockReturnValue(selectQuery([]));
    await rejected(requestService.getRequestById('r1', 'stranger', 'Employee'), 403, 'FORBIDDEN');
    Request.findById.mockReturnValue(populateQuery(null));
    await rejected(requestService.getRequestById('missing', 'owner', 'Employee'), 404, 'REQUEST_NOT_FOUND');
  });

  test('request detail maps missing actor fields, current-step permissions and owner action flags', async () => {
    const req = { _id: 'r2', ownerId: 'owner', type: 'Leave', status: 'Approved', startDate: new Date(Date.now() + 86400000), steps: [], currentStepIndex: 0 };
    Request.findById.mockReturnValue(populateQuery(req));
    Delegation.find.mockReturnValue(selectQuery([]));
    AuditEntry.find.mockReturnValue({ populate: jest.fn().mockReturnThis(), sort: jest.fn().mockResolvedValue([{ _id: 'a', actorId: null, onBehalfOfId: null }]) });
    const result = await requestService.getRequestById('r2', 'owner', 'Employee');
    expect(result.auditTrail[0]).toMatchObject({ actorName: 'System', actorRole: null, onBehalfOfName: null });
    expect(result.permissions).toMatchObject({ canApprove: false, canReject: false, canSendBack: false, canWithdraw: false, canResubmit: false, canCancel: true });
  });

  test('request creation retries duplicate numbers and rethrows after three collisions', async () => {
    const employee = { _id: 'owner', managerId: 'manager' };
    User.findById.mockResolvedValue(employee);
    workflowMock.evaluateWorkflow.mockResolvedValue([{ approverType: 'ReportingManager', escalationTimeoutMinutes: 5 }]);
    const doc = { _id: 'created', requestNumber: 2001, ownerId: oid('owner'), type: 'Expense Claim', steps: [], reason: 'Reason', currentStepIndex: 0 };
    Request.findOne.mockReturnValue({ sort: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue({ requestNumber: 2000 }) }) });
    Request.create.mockRejectedValueOnce({ code: 11000 }).mockResolvedValueOnce(doc);
    AuditEntry.create.mockResolvedValue({});
    Request.findById.mockReturnValue(populateQuery(doc));
    const result = await requestService.createRequest('owner', { type: 'Expense Claim', reason: 'Reason', expenseDate: '2026-12-30', amount: 1, category: 'Food' });
    expect(Request.create).toHaveBeenCalledTimes(2);
    expect(Request.create.mock.calls.map(([d]) => d.requestNumber)).toEqual([2001, 2001]);
    expect(result.requestNumber).toBe(2001);

    Request.findOne.mockReturnValue({ sort: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue(null) }) });
    Request.create.mockRejectedValue({ code: 11000 });
    await expect(requestService.createRequest('owner', { type: 'Expense Claim', reason: 'Reason' })).rejects.toMatchObject({ code: 11000 });
    expect(Request.create).toHaveBeenCalledTimes(5);
  });

  test('date availability excludes the edited request and reports overlap, balance and missing user', async () => {
    Request.findOne.mockResolvedValueOnce(null);
    User.findById.mockResolvedValueOnce({ leaveBalance: 3 });
    Request.find.mockResolvedValueOnce([{ days: 2 }]);
    await expect(requestService.assertDatesAvailable('u', 'Leave', new Date(), new Date(), 1, 'exclude')).resolves.toBeUndefined();
    expect(Request.findOne).toHaveBeenCalledWith(expect.objectContaining({ _id: { $ne: 'exclude' } }));
    Request.findOne.mockResolvedValueOnce({});
    await rejected(requestService.assertDatesAvailable('u', 'Work From Home', new Date(), new Date(), 1), 409, 'OVERLAPPING_DATES');
    Request.findOne.mockResolvedValueOnce(null);
    User.findById.mockResolvedValueOnce({ leaveBalance: 1 });
    Request.find.mockResolvedValueOnce([{ days: 1 }]);
    await rejected(requestService.assertDatesAvailable('u', 'Leave', new Date(), new Date(), 1), 400, 'INSUFFICIENT_LEAVE_BALANCE');
    User.findById.mockResolvedValueOnce(null);
    await rejected(requestService.getLeaveBalanceSummary('missing'), 404, 'USER_NOT_FOUND');
  });

  test('audit filters, escaped search, sort whitelist and list request filters', async () => {
    AuditEntry.find.mockReturnValue({ populate: jest.fn().mockReturnThis(), sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ _id: 'a', entityId: 'r', actorId: null, onBehalfOfId: null }]) });
    AuditEntry.countDocuments.mockResolvedValue(1);
    const logs = await audit.listAuditEntries({ page: 2, limit: 4, entityType: 'Request', action: 'Approved', search: 'a+b[', sortBy: 'bad', sortOrder: 'up' });
    expect(logs.items[0]).toMatchObject({ actorName: 'System', actorRole: null, onBehalfOfName: null });
    expect(AuditEntry.find).toHaveBeenCalledWith({ entityType: 'Request', action: 'Approved', comment: { $regex: 'a\\+b\\[', $options: 'i' } });
    expect(AuditEntry.find.mock.results[0].value.sort).toHaveBeenCalledWith({ createdAt: -1 });
    Request.find.mockReturnValue({ populate: jest.fn().mockReturnThis(), sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ _id: 'r', ownerId: 'u' }]) });
    Request.countDocuments.mockResolvedValue(1);
    await audit.listAllRequests({ status: 'Pending', type: 'Leave', employeeId: 'u', startDate: '2026-01-02', endDate: '2026-01-03', search: 'trip', sortBy: 'status', sortOrder: 'asc' });
    expect(Request.find).toHaveBeenCalledWith(expect.objectContaining({ status: 'Pending', type: 'Leave', ownerId: 'u', createdAt: { $gte: expect.any(Date), $lte: expect.any(Date) }, $or: expect.any(Array) }));
    expect(Request.find.mock.results[0].value.sort).toHaveBeenCalledWith({ status: 1 });
  });

  test('escalation fallbacks, no-target/same-target skips, and notifications for both parties', async () => {
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue({ managerId: 'same' }) });
    expect(await escalation.findEscalationTarget('approver')).toBe('same');
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue({ _id: 'hr' }) });
    expect(await escalation.findEscalationTarget('approver')).toBe('hr');
    User.findOne.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
    expect(await escalation.findEscalationTarget(null)).toBeNull();
    const now = new Date('2026-12-23T12:00:00Z');
    Request.find.mockResolvedValue([
      { _id: 'same', ownerId: 'owner', requestNumber: 1, type: 'Leave', currentStepIndex: 0, stepStartedAt: new Date(now - 600000), steps: [{ approverId: 'same', escalationTimeoutMinutes: 1 }] },
      { _id: 'none', currentStepIndex: 0, stepStartedAt: new Date(now - 600000), steps: [{ approverId: null, escalationTimeoutMinutes: 1 }] },
      { _id: 'done', currentStepIndex: 0, stepStartedAt: new Date(now - 600000), steps: [{ escalated: true, escalationTimeoutMinutes: 1 }] },
      { _id: 'fresh', currentStepIndex: 0, stepStartedAt: now, steps: [{ approverId: 'p', escalationTimeoutMinutes: 5 }] },
      { _id: 'ok', ownerId: 'owner', requestNumber: 3, type: 'Leave', currentStepIndex: 0, stepStartedAt: new Date(now - 600000), steps: [{ approverId: 'p', escalationTimeoutMinutes: 1 }] },
    ]);
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue({ managerId: 'hr2' }) });
    Request.findOneAndUpdate.mockResolvedValueOnce(null).mockResolvedValueOnce({});
    AuditEntry.create.mockResolvedValue({}); Notification.insertMany.mockResolvedValue([]);
    expect(await escalation.processEscalations(now)).toBe(1);
    expect(Notification.insertMany.mock.calls[0][0]).toHaveLength(2);
    expect(Notification.insertMany.mock.calls[0][0].map((n) => n.userId)).toEqual(['hr2', 'owner']);
    expect(Request.findOneAndUpdate).toHaveBeenCalledTimes(2);
  });

  test('escalation scheduler logs rejected checks and returns unref timer', async () => {
    jest.useFakeTimers();
    const error = jest.spyOn(console, 'error').mockImplementation(() => {});
    Request.find.mockRejectedValue(new Error('scheduler-failure'));
    const timer = escalation.startEscalationScheduler(25);
    expect(timer).toBeDefined();
    jest.advanceTimersByTime(25);
    await Promise.resolve(); await Promise.resolve();
    expect(error).toHaveBeenCalledWith('Escalation check failed:', 'scheduler-failure');
    error.mockRestore();
    jest.useRealTimers();
  });

  test('delegation guards, cycle detection, revoke ownership and list candidates', async () => {
    await rejected(delegationService.createDelegation('u', { delegateId: 'u' }), 400, 'SELF_DELEGATION');
    User.findById.mockResolvedValueOnce(null);
    await rejected(delegationService.createDelegation('u', { delegateId: 'missing' }), 404, 'USER_NOT_FOUND');
    User.findById.mockResolvedValueOnce({ isActive: true });
    Delegation.find.mockReturnValue({ select: jest.fn().mockResolvedValue([{ delegateId: 'u' }]) });
    await rejected(delegationService.createDelegation('u', { delegateId: 'v', startDate: '2026-12-24', endDate: '2026-12-25' }), 400, 'CIRCULAR_DELEGATION');
    Delegation.findById.mockResolvedValueOnce(null);
    await rejected(delegationService.revokeDelegation('x', 'u'), 404, 'DELEGATION_NOT_FOUND');
    Delegation.findById.mockResolvedValueOnce({ delegatorId: 'other' });
    await rejected(delegationService.revokeDelegation('x', 'u'), 403, 'FORBIDDEN');
    User.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([{ _id: 'v', name: 'V', email: 'v@x', role: 'HR' }]) });
    expect(await userService.listDelegateCandidates('u')).toEqual([{ id: 'v', name: 'V', email: 'v@x', role: 'HR' }]);
  });

  test('manager-change request decisions and duplicate state return exact errors', async () => {
    await rejected(managerService.createManagerRequest('u', { requestedManagerId: 'u', reason: 'same' }), 400, 'INVALID_MANAGER');
    User.findById.mockResolvedValueOnce({ isActive: false, role: 'Manager' });
    await rejected(managerService.createManagerRequest('u', { requestedManagerId: 'm', reason: 'bad' }), 400, 'INVALID_MANAGER');
    User.findById.mockResolvedValueOnce({ isActive: true, role: 'Manager' });
    ManagerChangeRequest.findOne.mockResolvedValueOnce({});
    await rejected(managerService.createManagerRequest('u', { requestedManagerId: 'm', reason: 'duplicate' }), 409, 'PENDING_MANAGER_REQUEST_EXISTS');
    ManagerChangeRequest.findById.mockResolvedValueOnce(null);
    await rejected(managerService.decideManagerRequest('x', 'admin', { decision: 'Approved' }), 404, 'MANAGER_REQUEST_NOT_FOUND');
    ManagerChangeRequest.findById.mockResolvedValueOnce({ status: 'Approved' });
    await rejected(managerService.decideManagerRequest('x', 'admin', { decision: 'Rejected' }), 409, 'ALREADY_DECIDED');
    ManagerChangeRequest.findById.mockResolvedValueOnce({ status: 'Pending', employeeId: 'e', requestedManagerId: 'm' });
    User.findById.mockResolvedValueOnce(null).mockResolvedValueOnce({ _id: 'm' });
    await rejected(managerService.decideManagerRequest('x', 'admin', { decision: 'Approved' }), 404, 'USER_NOT_FOUND');
  });

  test('reporting line validation catches self, cycle, missing manager and valid chain', async () => {
    await rejected(userService.validateReportingLine('u', 'u'), 400, 'INVALID_REPORTING_LINE');
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue({ managerId: 'u' }) });
    await rejected(userService.validateReportingLine('u', 'm'), 400, 'INVALID_REPORTING_LINE');
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(null) });
    await rejected(userService.validateReportingLine('u', 'm'), 404, 'MANAGER_NOT_FOUND');
    User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue({ managerId: null }) });
    await expect(userService.validateReportingLine('u', 'm')).resolves.toBeUndefined();
    await expect(userService.validateReportingLine('u', null)).resolves.toBeUndefined();
  });

  test('workflow conditions and no-match/errors cover all operators', async () => {
    expect(workflowService.matchesCondition(null, {})).toBe(true);
    expect(workflowService.matchesCondition({ field: 'days', operator: 'gt', value: 3 }, { days: 4 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'days', operator: 'gte', value: 3 }, { days: 3 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'days', operator: 'lt', value: 3 }, { days: 2 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'days', operator: 'lte', value: 3 }, { days: 3 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'days', operator: 'blah', value: 3 }, { days: 2 })).toBe(false);
    expect(workflowService.matchesCondition({ field: 'days', operator: 'gt', value: 3 }, {})).toBe(false);
    Workflow.findOne.mockResolvedValueOnce(null);
    await rejected(workflowService.evaluateWorkflow('Leave', {}), 400, 'WORKFLOW_NOT_CONFIGURED');
    Workflow.findOne.mockResolvedValueOnce({ steps: [{ condition: { field: 'days', operator: 'gt', value: 5 } }] });
    await rejected(workflowService.evaluateWorkflow('Leave', { days: 1 }), 400, 'NO_MATCHING_STEPS');
  });
});

beforeEach(() => jest.resetAllMocks());

test('audit service also handles omitted filters and populated owner display data', async () => {
  AuditEntry.find.mockReturnValue({ populate: jest.fn().mockReturnThis(), sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ _id: 'a', entityId: 'r', actorId: { name: 'A', role: 'HR' }, onBehalfOfId: { name: 'B' } }]) });
  AuditEntry.countDocuments.mockResolvedValue(1);
  await audit.listAuditEntries({});
  expect(AuditEntry.find).toHaveBeenCalledWith({});
  Request.find.mockReturnValue({ populate: jest.fn().mockReturnThis(), sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ _id: 'r', ownerId: { _id: 'u', name: 'U' } }]) });
  Request.countDocuments.mockResolvedValue(1);
  const result = await audit.listAllRequests({});
  expect(result.items[0].ownerId).toBe('u');
  expect(result.items[0].ownerName).toBe('U');
  expect(Request.find).toHaveBeenCalledWith({});
});

test('delegation listing and creation map populated ids and inactive relationship checks', async () => {
  Delegation.find.mockReturnValue({ select: jest.fn().mockResolvedValue([{ delegatorId: 'd' }]) });
  expect(await delegationService.getActiveDelegatorIds('delegate')).toEqual(['d']);
  expect(await delegationService.isActiveDelegateFor('delegate', null)).toBe(false);
  Delegation.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ _id: 'match' });
  expect(await delegationService.isActiveDelegateFor('delegate', 'd')).toBe(false);
  expect(await delegationService.isActiveDelegateFor('delegate', 'd')).toBe(true);
  Delegation.find.mockReturnValue({ select: jest.fn().mockResolvedValueOnce([{ delegateId: 'next' }]).mockResolvedValueOnce([]) });

  User.findById.mockResolvedValueOnce({ isActive: true });
  Delegation.find.mockReturnValue({ select: jest.fn().mockResolvedValue([]) });
  Delegation.create.mockResolvedValueOnce({ _id: 'delegation' });
  const populated = { _id: 'delegation', delegatorId: oid('owner'), delegateId: { _id: 'delegate', name: 'D', email: 'd@x' } };
  Delegation.findById.mockReturnValueOnce(populateQuery(populated));
  const created = await delegationService.createDelegation('owner', { delegateId: 'delegate', startDate: '2026-12-24', endDate: '2026-12-25' });
  expect(created).toMatchObject({ delegatorId: 'owner', delegatorName: 'Name owner', delegateId: 'delegate', delegateName: 'D', delegateEmail: 'd@x' });
  expect(Delegation.create.mock.calls[0][0].startDate.toISOString()).toContain('2026-12-24');
  const listChain = { populate: jest.fn().mockReturnThis(), sort: jest.fn().mockReturnThis(), skip: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ _id: 'raw', delegatorId: 'owner', delegateId: 'delegate', isActive: true }]) };
  Delegation.find.mockReturnValue(listChain); Delegation.countDocuments.mockResolvedValue(1);
  const listed = await delegationService.listMyDelegations('delegate', {});
  expect(listed.items[0]).toMatchObject({ delegatorId: 'owner', delegatorName: null, delegateId: 'delegate', delegateName: null, delegateEmail: null });
});

test('inbox includes HR role steps and active delegates, applying approved sort fields and ascending defaults', async () => {
  const inboxDocs = [
    { _id: 'role', requestNumber: 1, ownerId: 'owner', type: 'Leave', status: 'Pending', currentStepIndex: 0, steps: [{ approverType: 'Role', approverRole: 'HR', approverId: 'unrelated' }] },
    { _id: 'delegated', requestNumber: 2, ownerId: 'owner', type: 'Expense Claim', status: 'Pending', currentStepIndex: 0, steps: [{ approverType: 'ReportingManager', approverId: 'delegate-for' }] },
    { _id: 'other', requestNumber: 3, ownerId: 'owner', type: 'Leave', status: 'Pending', currentStepIndex: 0, steps: [{ approverType: 'Role', approverRole: 'Admin', approverId: null }] },
  ];
  const inboxQuery = () => { const q = { populate: jest.fn(), sort: jest.fn() }; q.populate.mockReturnValue(q); q.sort.mockResolvedValue(inboxDocs); return q; };
  Delegation.find.mockReturnValue(selectQuery([{ delegatorId: 'delegate-for' }]));
  Request.find.mockReturnValueOnce(inboxQuery());
  const result = await requestService.getInboxRequests('hr-user', 'HR', { page: 1, limit: 10, sortBy: 'type', sortOrder: 'desc' });
  expect(result.items.map((item) => item.id)).toEqual(['role', 'delegated']);
  expect(Request.find.mock.results[0].value.sort).toHaveBeenCalledWith({ type: -1 });
  Delegation.find.mockReturnValue(selectQuery([]));
  Request.find.mockReturnValueOnce(inboxQuery());
  await requestService.getInboxRequests('hr-user', 'HR', { page: 1, limit: 10 });
  expect(Request.find.mock.results[1].value.sort).toHaveBeenCalledWith({ createdAt: 1 });
});

test('manager request maps raw and populated documents, creates, lists and decides', async () => {
  const listChain = (items) => {
    const q = { populate: jest.fn(), sort: jest.fn(), skip: jest.fn(), limit: jest.fn() };
    q.populate.mockReturnValue(q); q.sort.mockReturnValue(q); q.skip.mockReturnValue(q); q.limit.mockResolvedValue(items);
    return q;
  };
  ManagerChangeRequest.find.mockReturnValueOnce(listChain([{ _id: 'm1', employeeId: 'e', requestedManagerId: 'm', reason: 'Reason' }])).mockReturnValueOnce(listChain([{ _id: 'm2', employeeId: oid('e'), requestedManagerId: oid('m'), reason: 'Reason' }]));
  ManagerChangeRequest.countDocuments.mockResolvedValue(1);
  const own = await managerService.getMyManagerRequests('e', {});
  expect(own.items[0]).toMatchObject({ employeeId: 'e', employeeName: null, requestedManagerId: 'm', requestedManagerName: null });
  await managerService.listManagerRequests({ status: 'Pending' });
  expect(ManagerChangeRequest.find).toHaveBeenNthCalledWith(2, { status: 'Pending' });
  User.findById.mockResolvedValueOnce({ isActive: true, role: 'Manager' });
  ManagerChangeRequest.findOne.mockResolvedValueOnce(null);
  ManagerChangeRequest.create.mockResolvedValueOnce({ _id: 'new' });
  AuditEntry.create.mockResolvedValue({});
  ManagerChangeRequest.findById.mockReturnValueOnce(populateQuery({ _id: 'new', employeeId: oid('e'), requestedManagerId: oid('m'), reason: 'Because', status: 'Pending' }));
  const created = await managerService.createManagerRequest('e', { requestedManagerId: 'm', reason: 'Because' });
  expect(created).toMatchObject({ employeeName: 'Name e', requestedManagerName: 'Name m', reason: 'Because' });
  const decisionDoc = { _id: 'change', employeeId: 'e', requestedManagerId: 'm', status: 'Pending', save: jest.fn().mockResolvedValue({}) };
  ManagerChangeRequest.findById.mockResolvedValueOnce(decisionDoc).mockReturnValueOnce(populateQuery({ _id: 'change', employeeId: oid('e'), requestedManagerId: oid('m'), status: 'Rejected', reviewComment: null }));
  User.findById.mockResolvedValueOnce({ _id: 'e', name: 'E' }).mockResolvedValueOnce({ _id: 'm', name: 'M' });
  Notification.insertMany.mockResolvedValue([]);
  const decided = await managerService.decideManagerRequest('change', 'admin', { decision: 'Rejected' });
  expect(decided.status).toBe('Rejected');
  expect(Notification.insertMany).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ userId: 'e' }), expect.objectContaining({ userId: 'm' })]));
});

test('user service filters, sorts, updates optional fields and handles missing user', async () => {
  const listChain = (items) => {
    const q = { populate: jest.fn(), sort: jest.fn(), skip: jest.fn(), limit: jest.fn() };
    q.populate.mockReturnValue(q); q.sort.mockReturnValue(q); q.skip.mockReturnValue(q); q.limit.mockResolvedValue(items);
    return q;
  };
  User.find.mockReturnValueOnce(listChain([{ _id: 'u', managerId: oid('m'), leaveBalance: 0 }])).mockReturnValueOnce({ sort: jest.fn().mockResolvedValue([{ _id: 'm', name: 'Manager', email: 'm@x' }]) });
  User.countDocuments.mockResolvedValue(1);
  const listed = await userService.listUsers({ role: 'Employee', search: 'u', sortBy: 'name', sortOrder: 'asc' });
  expect(listed.items[0]).toMatchObject({ managerId: 'm', managerName: 'Name m', leaveBalance: 0 });
  expect(User.find).toHaveBeenNthCalledWith(1, { role: 'Employee', $or: [{ name: { $regex: 'u', $options: 'i' } }, { email: { $regex: 'u', $options: 'i' } }] });
  expect(await userService.listManagers()).toEqual([{ id: 'm', name: 'Manager', email: 'm@x' }]);
  const target = { _id: 'u', name: 'U', email: 'u@x', role: 'Employee', managerId: null, leaveBalance: 5, save: jest.fn().mockResolvedValue({}) };
  User.findById.mockResolvedValueOnce(target).mockReturnValueOnce({ populate: jest.fn().mockResolvedValue(target) });
  const updated = await userService.updateUser('u', { role: 'Manager', managerId: null, leaveBalance: 9 });
  expect(updated).toMatchObject({ role: 'Manager', managerId: null, managerName: null, leaveBalance: 9 });
  User.findById.mockResolvedValueOnce(null);
  await rejected(userService.updateUser('missing', {}), 404, 'USER_NOT_FOUND');
  User.find.mockReturnValueOnce(listChain([{ _id: 'raw', name: 'Raw', managerId: 'manager', role: 'HR', isActive: true }]));
  const defaulted = await userService.listUsers({ sortBy: 'unapproved' });
  expect(User.find).toHaveBeenLastCalledWith({});
  expect(defaulted.items[0]).toMatchObject({ managerId: 'manager', managerName: null, leaveBalance: 0 });
  const noChanges = { _id: 'n', name: 'N', role: 'Employee', leaveBalance: 1, save: jest.fn().mockResolvedValue({}) };
  User.findById.mockResolvedValueOnce(noChanges).mockReturnValueOnce({ populate: jest.fn().mockResolvedValue(noChanges) });
  expect(await userService.updateUser('n', {})).toMatchObject({ role: 'Employee', leaveBalance: 1 });
});

test('workflow CRUD maps absent workflow, identifier errors and valid upserts', async () => {
  Workflow.find.mockReturnValue({ sort: jest.fn().mockResolvedValue([{ _id: 'w', requestType: 'Leave', steps: [{ order: 1, approverType: 'Role', condition: { field: 'days', operator: 'gte', value: 3 } }] }]) });
  const workflows = await workflowService.listWorkflows();
  expect(workflows).toHaveLength(3);
  expect(workflows[0].steps[0].condition).toEqual({ field: 'days', operator: 'gte', value: 3 });
  expect(workflows[1]).toMatchObject({ id: null, steps: [], updatedAt: null });
  await rejected(workflowService.getWorkflowByType('bad'), 400, 'INVALID_REQUEST_TYPE');
  Workflow.findOne.mockResolvedValueOnce(null).mockResolvedValueOnce({ _id: 'w', requestType: 'Leave', steps: [{ order: 1, approverType: 'ReportingManager', condition: null }] });
  expect(await workflowService.getWorkflowByType('Leave')).toMatchObject({ id: null, steps: [] });
  expect((await workflowService.getWorkflowByType('Leave')).steps[0].condition).toBeNull();
  await rejected(workflowService.getWorkflowByIdOrType('not-an-id'), 400, 'INVALID_REQUEST_TYPE');
  Workflow.findById.mockResolvedValueOnce(null);
  await rejected(workflowService.getWorkflowByIdOrType('507f1f77bcf86cd799439011'), 404, 'WORKFLOW_NOT_FOUND');
  await rejected(workflowService.updateWorkflowByIdOrType('bad', [], 'admin'), 400, 'INVALID_REQUEST_TYPE');
  Workflow.findById.mockResolvedValueOnce(null);
  await rejected(workflowService.updateWorkflowByIdOrType('507f1f77bcf86cd799439011', [], 'admin'), 404, 'WORKFLOW_NOT_FOUND');
  Workflow.findOneAndUpdate.mockResolvedValueOnce({ _id: 'w', requestType: 'Leave', steps: [{ order: 1, approverType: 'ReportingManager', condition: { field: null } }] });
  const result = await workflowService.upsertWorkflow('Leave', [{ approverType: 'ReportingManager', condition: null }], 'admin');
  expect(result.steps[0].condition).toBeNull();
  expect(Workflow.findOneAndUpdate).toHaveBeenCalledWith({ requestType: 'Leave' }, expect.objectContaining({ updatedBy: 'admin' }), { new: true, upsert: true, runValidators: true });
});
