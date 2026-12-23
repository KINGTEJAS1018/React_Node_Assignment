const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { User } = require('../src/models/user.model');
const { Request } = require('../src/models/request.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const workflowService = require('../src/services/workflow.service');
const delegationService = require('../src/services/delegation.service');
const env = require('../src/config/env');

jest.mock('../src/models/user.model', () => ({
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
  User: {
    findById: jest.fn(),
    findOne: jest.fn(),
  },
}));

jest.mock('../src/models/request.model', () => ({
  REQUEST_STATUSES: ['Pending', 'Sent Back', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'],
  LEAVE_TYPES: ['Casual', 'Annual', 'Sick'],
  Request: {
    find: jest.fn(),
    findOne: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    countDocuments: jest.fn(),
    findOneAndUpdate: jest.fn(),
  },
}));

jest.mock('../src/models/auditEntry.model', () => ({
  AuditEntry: {
    create: jest.fn(),
    find: jest.fn(),
  },
}));

jest.mock('../src/services/workflow.service');
jest.mock('../src/services/delegation.service');

describe('Requests API', () => {
  const empId = '507f1f77bcf86cd799439012';
  const mgrId = '507f1f77bcf86cd799439099';
  const empToken = jwt.sign({ sub: empId, role: 'Employee' }, env.jwtSecret);

  beforeEach(() => {
    jest.clearAllMocks();
    delegationService.isActiveDelegateFor.mockResolvedValue(false);
    delegationService.getActiveDelegatorIds.mockResolvedValue([]);
  });

  it('rejects request if employee has no reporting manager', async () => {
    User.findById.mockResolvedValue({ _id: empId, managerId: null, leaveBalance: 10 });

    const res = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Leave',
        leaveType: 'Casual',
        startDate: '2026-12-25',
        endDate: '2026-12-26',
        reason: 'Family event',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NO_REPORTING_MANAGER');
  });

  it('rejects overlapping dates', async () => {
    User.findById.mockResolvedValue({ _id: empId, managerId: mgrId, leaveBalance: 10 });
    Request.findOne.mockResolvedValue({ _id: 'existing-overlap' });

    const res = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Work From Home',
        startDate: '2026-12-25',
        endDate: '2026-12-25',
        reason: 'Home maintenance',
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('OVERLAPPING_DATES');
  });

  it('rejects leave beyond available balance', async () => {
    User.findById.mockResolvedValue({ _id: empId, managerId: mgrId, leaveBalance: 2 });
    Request.findOne.mockResolvedValue(null);
    Request.find.mockResolvedValue([]);

    const res = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Leave',
        leaveType: 'Annual',
        startDate: '2026-12-25',
        endDate: '2026-12-28',
        reason: 'Year end trip',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INSUFFICIENT_LEAVE_BALANCE');
  });

  it('creates an Expense Claim request and withdraws it', async () => {
    User.findById.mockResolvedValue({ _id: empId, managerId: mgrId, leaveBalance: 10 });
    workflowService.evaluateWorkflow.mockResolvedValue([
      {
        order: 1,
        approverType: 'ReportingManager',
        approverRole: null,
        escalationTimeoutMinutes: 720,
      },
    ]);
    Request.findOne.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        select: jest.fn().mockResolvedValue({ requestNumber: 2040 }),
      }),
    });
    const createdDoc = {
      _id: '507f1f77bcf86cd799439055',
      requestNumber: 2041,
      ownerId: { _id: empId, name: 'Alex' },
      type: 'Expense Claim',
      status: 'Pending',
      expenseDate: new Date('2026-12-14'),
      category: 'Travel',
      amount: 5400,
      reason: 'Hotel stay',
      currentStepIndex: 0,
      stepStartedAt: new Date(),
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          approverId: { _id: mgrId, name: 'Priya' },
          escalationTimeoutMinutes: 720,
          status: 'Pending',
        },
      ],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    Request.create.mockResolvedValue(createdDoc);
    AuditEntry.create.mockResolvedValue({});
    Request.findById.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(createdDoc),
      }),
    });

    const createRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Expense Claim',
        expenseDate: '2026-12-14',
        category: 'Travel',
        amount: 5400,
        reason: 'Hotel stay',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.requestNumber).toBe(2041);

    Request.findById.mockResolvedValueOnce({
      _id: createdDoc._id,
      ownerId: empId,
      status: 'Pending',
      version: 0,
    });
    Request.findOneAndUpdate.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...createdDoc, status: 'Withdrawn' }),
      }),
    });

    const withdrawRes = await request(app)
      .post(`/api/v1/requests/${createdDoc._id}/withdraw`)
      .set('Authorization', `Bearer ${empToken}`);

    expect(withdrawRes.status).toBe(200);
    expect(withdrawRes.body.data.status).toBe('Withdrawn');
  });

  it('lists paginated my requests and returns leave balance summary', async () => {
    Request.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            skip: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    });
    Request.countDocuments.mockResolvedValue(0);

    const listRes = await request(app)
      .get('/api/v1/requests?page=1&size=5')
      .set('Authorization', `Bearer ${empToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.pagination.total).toBe(0);

    User.findById.mockResolvedValue({ _id: empId, leaveBalance: 20 });
    Request.find.mockResolvedValueOnce([{ days: 4 }]);
    const balRes = await request(app)
      .get('/api/v1/leave-balance')
      .set('Authorization', `Bearer ${empToken}`);
    expect(balRes.status).toBe(200);
    expect(balRes.body.data).toEqual({ total: 20, pending: 4, available: 16 });
  });

  it('gets request details and audit trail', async () => {
    const reqDoc = {
      _id: '507f1f77bcf86cd799439055',
      requestNumber: 2041,
      ownerId: { _id: empId, name: 'Alex' },
      type: 'Leave',
      status: 'Pending',
      reason: 'Vacation',
      steps: [],
    };
    Request.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(reqDoc),
      }),
    });
    AuditEntry.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue([
            { _id: 'a1', action: 'Raised', actorId: { name: 'Alex', role: 'Employee' }, comment: 'Vacation', createdAt: new Date() },
          ]),
        }),
      }),
    });

    const res = await request(app)
      .get('/api/v1/requests/507f1f77bcf86cd799439055')
      .set('Authorization', `Bearer ${empToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data.auditTrail).toHaveLength(1);

    Request.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({ ...reqDoc, ownerId: { _id: mgrId } }),
      }),
    });
    const forbiddenRes = await request(app)
      .get('/api/v1/requests/507f1f77bcf86cd799439055')
      .set('Authorization', `Bearer ${empToken}`);
    expect(forbiddenRes.status).toBe(403);

    Request.findById.mockResolvedValueOnce({
      _id: '507f1f77bcf86cd799439055',
      ownerId: empId,
      status: 'Approved',
    });
    const badWithdraw = await request(app)
      .post('/api/v1/requests/507f1f77bcf86cd799439055/withdraw')
      .set('Authorization', `Bearer ${empToken}`);
    expect(badWithdraw.status).toBe(409);

    const invalidCreate = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Leave',
        startDate: '2026-12-28',
        endDate: '2026-12-25',
        reason: 'Invalid dates',
      });
    expect(invalidCreate.status).toBe(400);

    const invalidExpense = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Expense Claim',
        amount: -10,
        reason: 'Bad expense',
      });
    expect(invalidExpense.status).toBe(400);

    Request.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            skip: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    });
    Request.countDocuments.mockResolvedValueOnce(0);
    const filteredList = await request(app)
      .get('/api/v1/requests?status=Pending&type=Leave&search=trip&sort=requestNumber:asc')
      .set('Authorization', `Bearer ${empToken}`);
    expect(filteredList.status).toBe(200);

    User.findById.mockResolvedValue({ _id: empId, managerId: mgrId, leaveBalance: 10 });
    User.findOne.mockResolvedValueOnce({ _id: 'hr1', name: 'HR User' });
    Request.findOne
      .mockResolvedValueOnce(null)
      .mockReturnValueOnce({ sort: jest.fn().mockReturnValue({ select: jest.fn().mockResolvedValue(null) }) });
    Request.find.mockResolvedValueOnce([]);
    workflowService.evaluateWorkflow.mockResolvedValueOnce([
      { order: 1, approverType: 'Role', approverRole: 'HR', escalationTimeoutMinutes: 720 },
    ]);
    const leaveDoc = {
      _id: '507f1f77bcf86cd799439056',
      requestNumber: 2001,
      ownerId: { _id: empId, name: 'Alex' },
      type: 'Leave',
      status: 'Pending',
      leaveType: 'Casual',
      days: 2,
      reason: 'Trip',
      steps: [{ order: 1, approverType: 'Role', approverRole: 'HR', approverId: { _id: 'hr1', name: 'HR User' }, escalationTimeoutMinutes: 720, status: 'Pending' }],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    Request.create.mockResolvedValueOnce(leaveDoc);
    Request.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue(leaveDoc),
      }),
    });

    const leaveRes = await request(app)
      .post('/api/v1/requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({
        type: 'Leave',
        leaveType: 'Casual',
        startDate: '2026-12-20',
        endDate: '2026-12-21',
        reason: 'Trip',
      });
    expect(leaveRes.status).toBe(201);
    expect(leaveRes.body.data.requestNumber).toBe(2001);

    const mgrToken = jwt.sign({ sub: mgrId, role: 'Manager' }, env.jwtSecret);
    Request.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: 'r9',
          requestNumber: 2049,
          ownerId: { _id: empId, name: 'Alex' },
          type: 'Leave',
          status: 'Pending',
          currentStepIndex: 0,
          steps: [{ order: 1, approverType: 'ReportingManager', approverId: { _id: mgrId, name: 'Priya' }, status: 'Pending' }],
        }),
      }),
    });
    AuditEntry.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue([]),
        }),
      }),
    });
    const detailRes = await request(app)
      .get('/api/v1/requests/r9')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.data.permissions.canApprove).toBe(true);
  });

  it('gets request audit history via /history endpoint', async () => {
    Request.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: 'r9',
          requestNumber: 2049,
          ownerId: { _id: empId, name: 'Alex' },
          type: 'Leave',
          status: 'Pending',
          currentStepIndex: 0,
          steps: [{ order: 1, approverType: 'ReportingManager', approverId: { _id: mgrId, name: 'Priya' }, status: 'Pending' }],
        }),
      }),
    });
    AuditEntry.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockResolvedValue([{ _id: 'h1', action: 'Raised', actorId: { name: 'Alex' }, createdAt: new Date() }]),
        }),
      }),
    });
    const historyRes = await request(app)
      .get('/api/v1/requests/r9/history')
      .set('Authorization', `Bearer ${empToken}`);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data).toHaveLength(1);
  });
});
