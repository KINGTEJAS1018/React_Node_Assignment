const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { User } = require('../src/models/user.model');
const { ManagerChangeRequest } = require('../src/models/managerChangeRequest.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const { Notification } = require('../src/models/notification.model');
const env = require('../src/config/env');

jest.mock('../src/models/user.model', () => ({
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
  User: {
    find: jest.fn(),
    findById: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../src/models/managerChangeRequest.model', () => ({
  ManagerChangeRequest: {
    findOne: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
    create: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../src/models/auditEntry.model', () => ({
  AuditEntry: {
    create: jest.fn(),
  },
}));

jest.mock('../src/models/notification.model', () => ({
  Notification: {
    insertMany: jest.fn(),
  },
}));

describe('Users & Manager Change Requests API', () => {
  const adminId = '507f1f77bcf86cd799439011';
  const empId = '507f1f77bcf86cd799439012';
  const mgrId = '507f1f77bcf86cd799439099';
  const adminToken = jwt.sign({ sub: adminId, role: 'Admin' }, env.jwtSecret);
  const empToken = jwt.sign({ sub: empId, role: 'Employee' }, env.jwtSecret);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('prevents non-Admin from updating users', async () => {
    const res = await request(app)
      .put(`/api/v1/users/${empId}`)
      .set('Authorization', `Bearer ${empToken}`)
      .send({ role: 'Admin' });
    expect(res.status).toBe(403);
  });

  it('rejects self-reporting and circular reporting lines', async () => {
    User.findById.mockResolvedValueOnce({ _id: empId, save: jest.fn() });

    const selfRes = await request(app)
      .put(`/api/v1/users/${empId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ managerId: empId });
    expect(selfRes.status).toBe(400);
    expect(selfRes.body.error.code).toBe('INVALID_REPORTING_LINE');

    User.findById
      .mockResolvedValueOnce({ _id: empId, save: jest.fn() })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ _id: mgrId, managerId: empId }) });

    const loopRes = await request(app)
      .put(`/api/v1/users/${empId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ managerId: mgrId });
    expect(loopRes.status).toBe(400);
    expect(loopRes.body.error.code).toBe('INVALID_REPORTING_LINE');
  });

  it('allows Employee to raise a manager change request and Admin to approve it', async () => {
    User.findById.mockResolvedValue({ _id: mgrId, name: 'Priya', role: 'Manager', isActive: true });
    ManagerChangeRequest.findOne.mockResolvedValue(null);
    ManagerChangeRequest.create.mockResolvedValue({ _id: 'mcr1' });
    AuditEntry.create.mockResolvedValue({});
    ManagerChangeRequest.findById.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockResolvedValue({
          _id: 'mcr1',
          employeeId: { _id: empId, name: 'Alex', email: 'alex@example.com' },
          requestedManagerId: { _id: mgrId, name: 'Priya' },
          reason: 'Team transfer',
          status: 'Pending',
          createdAt: new Date(),
        }),
      }),
    });

    const createRes = await request(app)
      .post('/api/v1/manager-change-requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ requestedManagerId: mgrId, reason: 'Team transfer' });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.status).toBe('Pending');

    const saveReq = jest.fn().mockResolvedValue({});
    const saveEmp = jest.fn().mockResolvedValue({});
    ManagerChangeRequest.findById
      .mockResolvedValueOnce({
        _id: 'mcr1',
        employeeId: empId,
        requestedManagerId: mgrId,
        status: 'Pending',
        save: saveReq,
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue({
            _id: 'mcr1',
            employeeId: { _id: empId, name: 'Alex', email: 'alex@example.com' },
            requestedManagerId: { _id: mgrId, name: 'Priya' },
            reason: 'Team transfer',
            status: 'Approved',
            createdAt: new Date(),
          }),
        }),
      });

    User.findById
      .mockResolvedValueOnce({ _id: empId, name: 'Alex', save: saveEmp })
      .mockResolvedValueOnce({ _id: mgrId, name: 'Priya' })
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ _id: mgrId, managerId: null }) });
    Notification.insertMany.mockResolvedValue([]);

    const decideRes = await request(app)
      .post('/api/v1/manager-change-requests/mcr1/decision')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'Approved', comment: 'Approved transfer' });

    expect(decideRes.status).toBe(200);
    expect(decideRes.body.data.status).toBe('Approved');
    expect(Notification.insertMany).toHaveBeenCalledTimes(1);
  });

  it('requires comment when rejecting manager change request', async () => {
    const res = await request(app)
      .post('/api/v1/manager-change-requests/mcr1/decision')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'Rejected' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('lists users, managers, and updates user role/balance', async () => {
    User.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              { _id: empId, name: 'Alex', email: 'alex@example.com', role: 'Employee', leaveBalance: 20, isActive: true },
            ]),
          }),
        }),
      }),
    });
    User.countDocuments.mockResolvedValueOnce(1);

    const listRes = await request(app)
      .get('/api/v1/users?page=1&size=10&search=alex')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    User.find.mockReturnValueOnce({
      sort: jest.fn().mockResolvedValue([{ _id: mgrId, name: 'Priya', email: 'priya@example.com' }]),
    });
    const mgrRes = await request(app)
      .get('/api/v1/users/managers')
      .set('Authorization', `Bearer ${empToken}`);
    expect(mgrRes.status).toBe(200);
    expect(mgrRes.body.data).toHaveLength(1);

    const saveFn = jest.fn().mockResolvedValue({});
    User.findById
      .mockResolvedValueOnce({ _id: empId, role: 'Employee', leaveBalance: 0, save: saveFn })
      .mockReturnValueOnce({
        populate: jest.fn().mockResolvedValue({
          _id: empId,
          name: 'Alex',
          email: 'alex@example.com',
          role: 'Manager',
          leaveBalance: 20,
          isActive: true,
        }),
      });
    const patchRes = await request(app)
      .put(`/api/v1/users/${empId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'Manager', leaveBalance: 20 });
    expect(patchRes.status).toBe(200);
    expect(patchRes.body.data.role).toBe('Manager');
  });

  it('lists manager change requests for employee and admin', async () => {
    const chain = {
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            skip: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([]),
            }),
          }),
        }),
      }),
    };
    ManagerChangeRequest.find.mockReturnValue(chain);
    ManagerChangeRequest.countDocuments.mockResolvedValue(0);

    const myRes = await request(app)
      .get('/api/v1/manager-change-requests')
      .set('Authorization', `Bearer ${empToken}`);
    expect(myRes.status).toBe(200);

    const adminRes = await request(app)
      .get('/api/v1/manager-change-requests?status=Pending')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminRes.status).toBe(200);
  });

  it('rejects duplicate pending manager request and handles rejection decision', async () => {
    User.findById.mockResolvedValueOnce({ _id: mgrId, name: 'Priya', role: 'Manager', isActive: true });
    ManagerChangeRequest.findOne.mockResolvedValueOnce({ _id: 'existing-pending' });

    const dupRes = await request(app)
      .post('/api/v1/manager-change-requests')
      .set('Authorization', `Bearer ${empToken}`)
      .send({ requestedManagerId: mgrId, reason: 'Another request' });
    expect(dupRes.status).toBe(409);

    const saveReq = jest.fn().mockResolvedValue({});
    ManagerChangeRequest.findById
      .mockResolvedValueOnce({
        _id: 'mcr2',
        employeeId: empId,
        requestedManagerId: mgrId,
        status: 'Pending',
        save: saveReq,
      })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          populate: jest.fn().mockResolvedValue({
            _id: 'mcr2',
            employeeId: { _id: empId, name: 'Alex', email: 'alex@example.com' },
            requestedManagerId: { _id: mgrId, name: 'Priya' },
            reason: 'Team transfer',
            status: 'Rejected',
            reviewComment: 'Not approved',
            createdAt: new Date(),
          }),
        }),
      });
    User.findById
      .mockResolvedValueOnce({ _id: empId, name: 'Alex' })
      .mockResolvedValueOnce({ _id: mgrId, name: 'Priya' });
    Notification.insertMany.mockResolvedValueOnce([]);

    const rejectRes = await request(app)
      .post('/api/v1/manager-change-requests/mcr2/decision')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ decision: 'Rejected', comment: 'Not approved' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.data.status).toBe('Rejected');
  });
});
