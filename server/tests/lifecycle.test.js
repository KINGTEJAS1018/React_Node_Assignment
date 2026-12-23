const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { Request } = require('../src/models/request.model');
const { User } = require('../src/models/user.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const { Notification } = require('../src/models/notification.model');
const delegationService = require('../src/services/delegation.service');
const workflowService = require('../src/services/workflow.service');
const env = require('../src/config/env');

jest.mock('../src/models/request.model', () => ({
  REQUEST_STATUSES: ['Pending', 'Sent Back', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'],
  LEAVE_TYPES: ['Casual', 'Annual', 'Sick'],
  Request: {
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
    find: jest.fn(),
    findOne: jest.fn(),
  },
}));

jest.mock('../src/models/user.model', () => ({
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
  User: {
    findById: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findByIdAndUpdate: jest.fn(),
  },
}));

jest.mock('../src/models/auditEntry.model', () => ({
  AuditEntry: { create: jest.fn(), find: jest.fn() },
}));

jest.mock('../src/models/notification.model', () => ({
  Notification: { create: jest.fn() },
}));

jest.mock('../src/services/delegation.service');
jest.mock('../src/services/workflow.service');

describe('Lifecycle, Inbox & Concurrency API', () => {
  const empId = '507f1f77bcf86cd799439012';
  const mgrId = '507f1f77bcf86cd799439099';
  const mgrToken = jwt.sign({ sub: mgrId, role: 'Manager' }, env.jwtSecret);
  const empToken = jwt.sign({ sub: empId, role: 'Employee' }, env.jwtSecret);

  beforeEach(() => {
    jest.clearAllMocks();
    delegationService.isActiveDelegateFor.mockResolvedValue(false);
    delegationService.getActiveDelegatorIds.mockResolvedValue([]);
    AuditEntry.create.mockResolvedValue({});
    Notification.create.mockResolvedValue({});
  });

  it('blocks reject/send-back without mandatory comment', async () => {
    const res = await request(app)
      .post('/api/v1/requests/r1/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'reject', comment: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('approves final leave step, deducts balance atomically, and handles 409 conflict', async () => {
    const pendingLeave = {
      _id: 'r1',
      requestNumber: 2041,
      version: 0,
      ownerId: empId,
      type: 'Leave',
      status: 'Pending',
      days: 3,
      currentStepIndex: 0,
      steps: [{ order: 1, approverType: 'ReportingManager', approverId: mgrId, status: 'Pending' }],
    };

    Request.findById.mockResolvedValueOnce(pendingLeave);
    User.findOneAndUpdate.mockResolvedValueOnce({ _id: empId, leaveBalance: 17 });
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...pendingLeave, status: 'Approved', version: 1 }),
      }),
    });

    const approveRes = await request(app)
      .post('/api/v1/requests/r1/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'approve', version: 0 });

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.data.status).toBe('Approved');
    expect(User.findOneAndUpdate).toHaveBeenCalledTimes(1);

    // Concurrent conflict on stale version
    Request.findById.mockResolvedValueOnce(pendingLeave);
    User.findOneAndUpdate.mockResolvedValueOnce({ _id: empId, leaveBalance: 14 });
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(null),
      }),
    });

    const conflictRes = await request(app)
      .post('/api/v1/requests/r1/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'approve', version: 0 });

    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('CONFLICT');
    // Compensating rollback called
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith(empId, { $inc: { leaveBalance: 3 } });
  });

  it('sends back request and allows owner to resubmit', async () => {
    const pendingReq = {
      _id: 'r2',
      requestNumber: 2042,
      version: 0,
      ownerId: empId,
      type: 'Expense Claim',
      status: 'Pending',
      currentStepIndex: 0,
      steps: [{ order: 1, approverType: 'ReportingManager', approverId: mgrId, status: 'Pending' }],
    };

    Request.findById.mockResolvedValueOnce(pendingReq);
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...pendingReq, status: 'Sent Back', version: 1 }),
      }),
    });

    const sbRes = await request(app)
      .post('/api/v1/requests/r2/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'send-back', comment: 'Attach receipt details', version: 0 });
    expect(sbRes.status).toBe(200);
    expect(sbRes.body.data.status).toBe('Sent Back');

    // Resubmit
    Request.findById.mockResolvedValueOnce({ ...pendingReq, status: 'Sent Back', version: 1 });
    User.findById.mockResolvedValueOnce({ _id: empId, managerId: mgrId });
    workflowService.evaluateWorkflow.mockResolvedValueOnce([
      { order: 1, approverType: 'ReportingManager', approverRole: null, escalationTimeoutMinutes: 720 },
    ]);
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...pendingReq, status: 'Pending', version: 2 }),
      }),
    });

    const resRes = await request(app)
      .put('/api/v1/requests/r2')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Expense Claim',
        expenseDate: '2026-12-14',
        category: 'Travel',
        amount: 1200,
        reason: 'Updated receipt',
      });
    expect(resRes.status).toBe(200);
    expect(resRes.body.data.status).toBe('Pending');
  });

  it('cancels approved leave before start date and restores balance', async () => {
    const futureDate = new Date(Date.now() + 7 * 86400000);
    const approvedLeave = {
      _id: 'r3',
      requestNumber: 2043,
      version: 1,
      ownerId: empId,
      type: 'Leave',
      status: 'Approved',
      days: 4,
      startDate: futureDate,
      steps: [],
    };

    Request.findById.mockResolvedValueOnce(approvedLeave);
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...approvedLeave, status: 'Cancelled', version: 2 }),
      }),
    });

    const cancelRes = await request(app)
      .post('/api/v1/requests/r3/cancel')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ version: 1 });

    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('Cancelled');
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith(empId, { $inc: { leaveBalance: 4 } });
  });

  it('lists inbox requests including delegated items', async () => {
    const delegatorId = '507f1f77bcf86cd799439088';
    delegationService.getActiveDelegatorIds.mockResolvedValueOnce([delegatorId]);
    Request.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue([
            {
              _id: 'r4',
              requestNumber: 2044,
              ownerId: { _id: empId, name: 'Alex' },
              type: 'Leave',
              status: 'Pending',
              currentStepIndex: 0,
              steps: [{ order: 1, approverType: 'ReportingManager', approverId: { _id: delegatorId, name: 'Other Mgr' }, status: 'Pending' }],
            },
          ]),
        }),
      }),
    });

    const inboxRes = await request(app)
      .get('/api/v1/requests/inbox?page=1&size=10')
      .set('Authorization', `Bearer ${mgrToken}`);

    expect(inboxRes.status).toBe(200);
    expect(inboxRes.body.data).toHaveLength(1);
    expect(inboxRes.body.data[0].requestNumber).toBe(2044);
  });

  it('advances multi-step approval, rejects with comment, and blocks unauthorized approver', async () => {
    const multiStep = {
      _id: 'r6',
      requestNumber: 2046,
      version: 0,
      ownerId: empId,
      type: 'Leave',
      status: 'Pending',
      days: 5,
      currentStepIndex: 0,
      steps: [
        { order: 1, approverType: 'ReportingManager', approverId: mgrId, status: 'Pending' },
        { order: 2, approverType: 'Role', approverRole: 'HR', approverId: null, status: 'Pending' },
      ],
    };

    Request.findById.mockResolvedValueOnce(multiStep);
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...multiStep, currentStepIndex: 1, version: 1 }),
      }),
    });

    const step1Res = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'approve', version: 0 });
    expect(step1Res.status).toBe(200);
    expect(step1Res.body.data.status).toBe('Pending');
    expect(step1Res.body.data.currentStepIndex).toBe(1);

    // Unauthorized user trying to approve
    Request.findById.mockResolvedValueOnce(multiStep);
    const unauthRes = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ action: 'approve', version: 0 });
    expect(unauthRes.status).toBe(403);

    // Reject with comment
    Request.findById.mockResolvedValueOnce(multiStep);
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...multiStep, status: 'Rejected', version: 1 }),
      }),
    });
    const rejRes = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'reject', comment: 'Not enough coverage', version: 0 });
    expect(rejRes.status).toBe(200);
    expect(rejRes.body.data.status).toBe('Rejected');

    // Cannot cancel after leave start date
    Request.findById.mockResolvedValueOnce({
      _id: 'r7',
      ownerId: empId,
      type: 'Leave',
      status: 'Approved',
      startDate: new Date(Date.now() - 86400000),
    });
    const lateCancel = await request(app)
      .post('/api/v1/requests/r7/cancel')
      .set('Authorization', `Bearer ${empToken}`)
      .send({});
    expect(lateCancel.status).toBe(409);
    expect(lateCancel.body.error.code).toBe('LEAVE_ALREADY_STARTED');

    // Delegate acting on behalf of approver
    const delToken = jwt.sign({ sub: 'del1', role: 'Employee' }, env.jwtSecret);
    Request.findById.mockResolvedValueOnce(multiStep);
    delegationService.isActiveDelegateFor.mockResolvedValueOnce(true);
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...multiStep, currentStepIndex: 1, version: 1 }),
      }),
    });
    const delApprove = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${delToken}`)
      .send({ action: 'approve', version: 0 });
    expect(delApprove.status).toBe(200);
    expect(AuditEntry.create).toHaveBeenCalledWith(
      expect.objectContaining({ actorId: 'del1', onBehalfOfId: mgrId })
    );

    // Role-based approver without specific approverId
    const hrToken = jwt.sign({ sub: 'hr1', role: 'HR' }, env.jwtSecret);
    Request.findById.mockResolvedValueOnce({
      ...multiStep,
      currentStepIndex: 1,
      type: 'Expense Claim',
    });
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...multiStep, status: 'Approved', version: 2 }),
      }),
    });
    const hrApprove = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${hrToken}`)
      .send({ action: 'approve', version: 0 });
    expect(hrApprove.status).toBe(200);

    // Approve on non-Pending request
    Request.findById.mockResolvedValueOnce({ ...multiStep, status: 'Approved' });
    const badApprove = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'approve' });
    expect(badApprove.status).toBe(409);

    // Insufficient leave balance at final approval
    Request.findById.mockResolvedValueOnce({
      ...multiStep,
      currentStepIndex: 0,
      steps: [{ order: 1, approverType: 'ReportingManager', approverId: mgrId, status: 'Pending' }],
    });
    User.findOneAndUpdate.mockResolvedValueOnce(null);
    const insRes = await request(app)
      .post('/api/v1/requests/r6/actions')
      .set('Authorization', `Bearer ${mgrToken}`)
      .send({ action: 'approve' });
    expect(insRes.status).toBe(400);
    expect(insRes.body.error.code).toBe('INSUFFICIENT_LEAVE_BALANCE');

    // Inbox with type, search, and sortOrder=desc
    Request.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue([]),
        }),
      }),
    });
    const filteredInbox = await request(app)
      .get('/api/v1/requests/inbox?type=Leave&search=trip&sortOrder=desc')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(filteredInbox.status).toBe(200);

    // Resubmit Leave
    Request.findById.mockResolvedValueOnce({
      _id: 'r8',
      ownerId: empId,
      type: 'Leave',
      status: 'Sent Back',
      version: 1,
    });
    User.findById.mockResolvedValueOnce({ _id: empId, managerId: mgrId });
    Request.findOne.mockResolvedValueOnce(null);
    User.findById.mockResolvedValueOnce({ _id: empId, leaveBalance: 10 });
    Request.find.mockResolvedValueOnce([]);
    workflowService.evaluateWorkflow.mockResolvedValueOnce([
      { order: 1, approverType: 'Role', approverRole: 'HR', escalationTimeoutMinutes: 720 },
    ]);
    User.findOne.mockResolvedValueOnce({ _id: 'hr1' });
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ _id: 'r8', ownerId: empId, type: 'Leave', status: 'Pending', steps: [] }),
      }),
    });
    const resubLeave = await request(app)
      .put('/api/v1/requests/r8')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Leave',
        leaveType: 'Casual',
        startDate: '2026-12-22',
        endDate: '2026-12-23',
        reason: 'Updated dates',
      });
    expect(resubLeave.status).toBe(200);
  });
});
