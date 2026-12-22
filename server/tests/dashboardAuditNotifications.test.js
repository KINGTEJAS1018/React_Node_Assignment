const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { Request } = require('../src/models/request.model');
const { User } = require('../src/models/user.model');
const { AuditEntry } = require('../src/models/auditEntry.model');
const { Notification } = require('../src/models/notification.model');
const requestService = require('../src/services/request.service');
const delegationService = require('../src/services/delegation.service');
const env = require('../src/config/env');

jest.mock('../src/models/request.model', () => ({
  REQUEST_STATUSES: ['Pending', 'Sent Back', 'Approved', 'Rejected', 'Withdrawn', 'Cancelled'],
  LEAVE_TYPES: ['Casual', 'Annual', 'Sick'],
  Request: {
    find: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../src/models/user.model', () => ({
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
  User: {
    find: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../src/models/auditEntry.model', () => ({
  AuditEntry: {
    find: jest.fn(),
    countDocuments: jest.fn(),
  },
}));

jest.mock('../src/models/notification.model', () => ({
  Notification: {
    find: jest.fn(),
    countDocuments: jest.fn(),
    findOneAndUpdate: jest.fn(),
    updateMany: jest.fn(),
  },
}));

jest.mock('../src/services/request.service', () => ({
  getLeaveBalanceSummary: jest.fn(),
  getInboxRequests: jest.fn(),
  mapRequest: jest.fn((r) => r),
}));

jest.mock('../src/services/delegation.service', () => ({
  getActiveDelegatorIds: jest.fn(),
}));

describe('Dashboard, Audit & Notifications APIs', () => {
  const empToken = jwt.sign({ sub: 'u1', role: 'Employee' }, env.jwtSecret);
  const mgrToken = jwt.sign({ sub: 'u2', role: 'Manager' }, env.jwtSecret);
  const hrToken = jwt.sign({ sub: 'u3', role: 'HR' }, env.jwtSecret);

  beforeEach(() => {
    jest.clearAllMocks();
    requestService.getLeaveBalanceSummary.mockResolvedValue({ total: 20, pending: 2, available: 18 });
  });

  it('returns role-adapted dashboard for Employee, Manager, and HR', async () => {
    Request.find
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue([{ status: 'Pending' }, { status: 'Approved' }]) })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
        }),
      });

    const empRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empRes.status).toBe(200);
    expect(empRes.body.data.role).toBe('Employee');
    expect(empRes.body.data.countsByStatus.Pending).toBe(1);

    requestService.getInboxRequests.mockResolvedValueOnce({ items: [], pagination: { total: 3 } });
    User.find.mockReturnValueOnce({ select: jest.fn().mockResolvedValue([{ _id: 'u1' }]) });
    Request.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
      }),
    });
    delegationService.getActiveDelegatorIds.mockResolvedValueOnce([]);

    const mgrRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${mgrToken}`);
    expect(mgrRes.status).toBe(200);
    expect(mgrRes.body.data.pendingApprovalsCount).toBe(3);

    Request.find
      .mockReturnValueOnce({ select: jest.fn().mockResolvedValue([{ status: 'Approved' }]) })
      .mockReturnValueOnce({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({ limit: jest.fn().mockResolvedValue([]) }),
        }),
      });
    User.countDocuments.mockResolvedValueOnce(12);

    const hrRes = await request(app)
      .get('/api/v1/dashboard/summary')
      .set('Authorization', `Bearer ${hrToken}`);
    expect(hrRes.status).toBe(200);
    expect(hrRes.body.data.activeUsersCount).toBe(12);
  });

  it('lists audit entries and all requests for HR/Admin and blocks Employee', async () => {
    const forbidden = await request(app)
      .get('/api/v1/audit')
      .set('Authorization', `Bearer ${empToken}`);
    expect(forbidden.status).toBe(403);

    AuditEntry.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        populate: jest.fn().mockReturnValue({
          sort: jest.fn().mockReturnValue({
            skip: jest.fn().mockReturnValue({
              limit: jest.fn().mockResolvedValue([
                {
                  _id: 'a1',
                  entityType: 'Request',
                  entityId: 'r1',
                  action: 'Approved',
                  actorId: { name: 'Priya', role: 'Manager' },
                  createdAt: new Date(),
                },
              ]),
            }),
          }),
        }),
      }),
    });
    AuditEntry.countDocuments.mockResolvedValueOnce(1);

    const auditRes = await request(app)
      .get('/api/v1/audit?entityType=Request&action=Approved')
      .set('Authorization', `Bearer ${hrToken}`);
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.data).toHaveLength(1);

    Request.find.mockReturnValueOnce({
      populate: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          skip: jest.fn().mockReturnValue({
            limit: jest.fn().mockResolvedValue([
              { _id: 'r1', requestNumber: 2041, ownerId: { _id: 'u1', name: 'Alex' }, type: 'Leave', status: 'Pending', days: 2, reason: 'Trip', createdAt: new Date() },
            ]),
          }),
        }),
      }),
    });
    Request.countDocuments.mockResolvedValueOnce(1);

    const allReqsRes = await request(app)
      .get('/api/v1/requests/all?type=Leave&status=Pending&startDate=2026-12-01&endDate=2026-12-31&search=trip')
      .set('Authorization', `Bearer ${hrToken}`);
    expect(allReqsRes.status).toBe(200);
    expect(allReqsRes.body.data).toHaveLength(1);
  });

  it('lists notifications and marks single/all as read', async () => {
    Notification.find.mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockResolvedValue([
          { _id: 'n1', title: 'Approved', message: 'Your leave was approved', isRead: false, createdAt: new Date() },
        ]),
      }),
    });
    Notification.countDocuments.mockResolvedValueOnce(1);

    const listRes = await request(app)
      .get('/api/v1/notifications')
      .set('Authorization', `Bearer ${empToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.unreadCount).toBe(1);

    Notification.findOneAndUpdate.mockResolvedValueOnce({
      _id: 'n1',
      title: 'Approved',
      message: 'Your leave was approved',
      isRead: true,
      createdAt: new Date(),
    });

    const readRes = await request(app)
      .post('/api/v1/notifications/n1/read')
      .set('Authorization', `Bearer ${empToken}`);
    expect(readRes.status).toBe(200);
    expect(readRes.body.data.isRead).toBe(true);

    Notification.findOneAndUpdate.mockResolvedValueOnce(null);
    const notFoundRead = await request(app)
      .post('/api/v1/notifications/missing/read')
      .set('Authorization', `Bearer ${empToken}`);
    expect(notFoundRead.status).toBe(404);

    Notification.updateMany.mockResolvedValueOnce({});
    const readAllRes = await request(app)
      .post('/api/v1/notifications/read-all')
      .set('Authorization', `Bearer ${empToken}`);
    expect(readAllRes.status).toBe(200);
  });
});
