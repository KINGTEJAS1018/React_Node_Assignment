const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const healthService = require('../src/services/health.service');

describe('Health API', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('returns 200 UP when database is connected', async () => {
    jest.spyOn(healthService, 'getHealthStatus').mockReturnValue({
      status: 'UP',
      server: 'UP',
      database: 'UP',
      timestamp: '2026-01-01T00:00:00.000Z',
    });

    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('UP');
    expect(res.body.data.database).toBe('UP');
  });

  it('returns 503 DOWN when database is disconnected', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(mongoose.connection.readyState).toBe(0);
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('DOWN');
    expect(res.body.data.database).toBe('DOWN');
  });

  it('returns 404 consistent error on unknown route', async () => {
    const res = await request(app).get('/api/v1/unknown-route');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
