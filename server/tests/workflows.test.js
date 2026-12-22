const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { Workflow } = require('../src/models/workflow.model');
const workflowService = require('../src/services/workflow.service');
const env = require('../src/config/env');

jest.mock('../src/models/workflow.model', () => ({
  REQUEST_TYPES: ['Leave', 'Work From Home', 'Expense Claim'],
  APPROVER_TYPES: ['ReportingManager', 'Role'],
  CONDITION_FIELDS: ['days', 'amount'],
  CONDITION_OPERATORS: ['gt', 'gte', 'lt', 'lte'],
  Workflow: {
    find: jest.fn(),
    findOne: jest.fn(),
    findById: jest.fn(),
    findOneAndUpdate: jest.fn(),
  },
}));

describe('Workflows API & Evaluation', () => {
  const adminToken = jwt.sign({ sub: '507f1f77bcf86cd799439011', role: 'Admin' }, env.jwtSecret);
  const empToken = jwt.sign({ sub: '507f1f77bcf86cd799439012', role: 'Employee' }, env.jwtSecret);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists workflows for Admin and blocks non-Admin', async () => {
    const empRes = await request(app)
      .get('/api/v1/workflows')
      .set('Authorization', `Bearer ${empToken}`);
    expect(empRes.status).toBe(403);

    Workflow.find.mockReturnValue({
      sort: jest.fn().mockResolvedValue([
        {
          _id: 'wf1',
          requestType: 'Leave',
          steps: [
            {
              order: 1,
              approverType: 'ReportingManager',
              approverRole: null,
              escalationTimeoutMinutes: 1440,
              condition: { field: null, operator: null, value: null },
            },
          ],
          updatedAt: new Date('2026-01-01T00:00:00.000Z'),
        },
      ]),
    });

    const res = await request(app)
      .get('/api/v1/workflows')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(3);
    expect(res.body.data[0].requestType).toBe('Leave');
  });

  it('upserts workflow with validation', async () => {
    const badRes = await request(app)
      .put('/api/v1/workflows/Leave')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ steps: [] });
    expect(badRes.status).toBe(400);

    Workflow.findOneAndUpdate.mockResolvedValue({
      _id: 'wf1',
      requestType: 'Leave',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 720,
          condition: { field: null, operator: null, value: null },
        },
        {
          order: 2,
          approverType: 'Role',
          approverRole: 'HR',
          escalationTimeoutMinutes: 720,
          condition: { field: 'days', operator: 'gt', value: 3 },
        },
      ],
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });

    const res = await request(app)
      .put('/api/v1/workflows/Leave')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        steps: [
          { approverType: 'ReportingManager', escalationTimeoutMinutes: 720 },
          {
            approverType: 'Role',
            approverRole: 'HR',
            escalationTimeoutMinutes: 720,
            condition: { field: 'days', operator: 'gt', value: 3 },
          },
        ],
      });

    expect(res.status).toBe(200);
    expect(res.body.data.steps).toHaveLength(2);
  });

  it('evaluates conditional steps at runtime', async () => {
    Workflow.findOne.mockResolvedValue({
      requestType: 'Leave',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 720,
          condition: { field: null, operator: null, value: null },
        },
        {
          order: 2,
          approverType: 'Role',
          approverRole: 'HR',
          escalationTimeoutMinutes: 720,
          condition: { field: 'days', operator: 'gt', value: 3 },
        },
      ],
    });

    const shortLeave = await workflowService.evaluateWorkflow('Leave', { days: 2 });
    expect(shortLeave).toHaveLength(1);

    const longLeave = await workflowService.evaluateWorkflow('Leave', { days: 5 });
    expect(longLeave).toHaveLength(2);
  });

  it('gets workflow by type and tests condition operators', async () => {
    Workflow.findOne.mockResolvedValueOnce(null);
    const getRes = await request(app)
      .get('/api/v1/workflows/Leave')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(getRes.status).toBe(200);
    expect(getRes.body.data.steps).toEqual([]);

    const badTypeRes = await request(app)
      .get('/api/v1/workflows/InvalidType')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(badTypeRes.status).toBe(400);

    expect(workflowService.matchesCondition({ field: 'amount', operator: 'gte', value: 100 }, { amount: 100 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'amount', operator: 'lt', value: 100 }, { amount: 50 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'amount', operator: 'lte', value: 100 }, { amount: 100 })).toBe(true);
    expect(workflowService.matchesCondition({ field: 'amount', operator: 'bad', value: 100 }, { amount: 100 })).toBe(false);

    Workflow.findOne.mockResolvedValueOnce(null);
    await expect(workflowService.evaluateWorkflow('Leave', { days: 1 })).rejects.toThrow(
      'No approval workflow is configured for Leave'
    );

    Workflow.findOne.mockResolvedValueOnce({
      requestType: 'Leave',
      steps: [{ order: 1, condition: { field: 'days', operator: 'gt', value: 10 } }],
    });
    await expect(workflowService.evaluateWorkflow('Leave', { days: 1 })).rejects.toThrow(
      'No workflow approval steps match this Leave request'
    );

    Workflow.findOneAndUpdate.mockResolvedValueOnce({
      _id: '507f1f77bcf86cd799439051',
      requestType: 'Work From Home',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 60,
          condition: { field: null, operator: null, value: null },
        },
      ],
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const postWf = await request(app)
      .post('/api/v1/workflows')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        requestType: 'Work From Home',
        steps: [{ approverType: 'ReportingManager', escalationTimeoutMinutes: 60 }],
      });
    expect(postWf.status).toBe(201);

    Workflow.findById.mockResolvedValueOnce({
      _id: '507f1f77bcf86cd799439051',
      requestType: 'Work From Home',
      steps: [],
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const byIdRes = await request(app)
      .get('/api/v1/workflows/507f1f77bcf86cd799439051')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(byIdRes.status).toBe(200);
    expect(byIdRes.body.data.requestType).toBe('Work From Home');

    Workflow.findById.mockResolvedValueOnce({
      _id: '507f1f77bcf86cd799439051',
      requestType: 'Work From Home',
    });
    Workflow.findOneAndUpdate.mockResolvedValueOnce({
      _id: '507f1f77bcf86cd799439051',
      requestType: 'Work From Home',
      steps: [
        {
          order: 1,
          approverType: 'ReportingManager',
          approverRole: null,
          escalationTimeoutMinutes: 120,
          condition: { field: null, operator: null, value: null },
        },
      ],
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    });
    const putByIdRes = await request(app)
      .put('/api/v1/workflows/507f1f77bcf86cd799439051')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        steps: [{ approverType: 'ReportingManager', escalationTimeoutMinutes: 120 }],
      });
    expect(putByIdRes.status).toBe(200);
  });
});
