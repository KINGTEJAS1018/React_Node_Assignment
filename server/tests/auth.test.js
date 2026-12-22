const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const { User } = require('../src/models/user.model');
const { hashPassword } = require('../src/utils/password');
const env = require('../src/config/env');

jest.mock('../src/models/user.model', () => ({
  ROLES: ['Employee', 'Manager', 'HR', 'Admin'],
  User: {
    findOne: jest.fn(),
    create: jest.fn(),
    findById: jest.fn(),
  },
}));

describe('Auth API', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/auth/register', () => {
    it('registers a new Employee and ignores role/managerId in body', async () => {
      User.findOne.mockResolvedValue(null);
      User.create.mockImplementation(async (data) => ({
        _id: '507f1f77bcf86cd799439011',
        ...data,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      }));

      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Alice',
        email: 'Alice@Example.com',
        password: 'password123',
        role: 'Admin',
        managerId: '507f1f77bcf86cd799439099',
      });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeTruthy();
      expect(res.body.data.user).toEqual({
        id: '507f1f77bcf86cd799439011',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'Employee',
        managerId: null,
        leaveBalance: 0,
        isActive: true,
        createdAt: '2026-01-01T00:00:00.000Z',
      });
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(User.create).toHaveBeenCalledWith(
        expect.objectContaining({
          role: 'Employee',
          managerId: null,
        })
      );
    });

    it('returns 400 validation error for invalid input', async () => {
      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'A',
        email: 'not-an-email',
        password: '123',
      });

      expect(res.status).toBe(400);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(res.body.error.details)).toBe(true);
    });

    it('returns 409 when email already exists', async () => {
      User.findOne.mockResolvedValue({ _id: 'existing' });

      const res = await request(app).post('/api/v1/auth/register').send({
        name: 'Alice',
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(409);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('EMAIL_EXISTS');
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('logs in valid user and returns JWT + mapped user', async () => {
      const passwordHash = await hashPassword('password123');
      User.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: '507f1f77bcf86cd799439011',
          name: 'Alice',
          email: 'alice@example.com',
          passwordHash,
          role: 'Employee',
          managerId: null,
          isActive: true,
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
        }),
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.token).toBeTruthy();
      expect(res.body.data.user.passwordHash).toBeUndefined();
      expect(res.body.data.user.email).toBe('alice@example.com');
    });

    it('returns 401 on wrong password', async () => {
      const passwordHash = await hashPassword('password123');
      User.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: '507f1f77bcf86cd799439011',
          email: 'alice@example.com',
          passwordHash,
          isActive: true,
        }),
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'alice@example.com',
        password: 'wrongpassword',
      });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    });

    it('returns 403 when account is inactive', async () => {
      const passwordHash = await hashPassword('password123');
      User.findOne.mockReturnValue({
        select: jest.fn().mockResolvedValue({
          _id: '507f1f77bcf86cd799439011',
          email: 'alice@example.com',
          passwordHash,
          isActive: false,
        }),
      });

      const res = await request(app).post('/api/v1/auth/login').send({
        email: 'alice@example.com',
        password: 'password123',
      });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ACCOUNT_INACTIVE');
    });
  });

  describe('GET /api/v1/auth/me & POST /api/v1/auth/logout', () => {
    it('returns 401 when no token is provided', async () => {
      const res = await request(app).get('/api/v1/auth/me');

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    it('returns 401 when token is invalid', async () => {
      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', 'Bearer invalid.token.here');

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_TOKEN');
    });

    it('returns current user when token is valid', async () => {
      const token = jwt.sign({ sub: '507f1f77bcf86cd799439011', role: 'Employee' }, env.jwtSecret);
      User.findById.mockResolvedValue({
        _id: '507f1f77bcf86cd799439011',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'Employee',
        managerId: null,
        leaveBalance: 0,
        isActive: true,
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
      });

      const res = await request(app)
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user.email).toBe('alice@example.com');
    });

    it('logs out authenticated user with 204', async () => {
      const token = jwt.sign({ sub: '507f1f77bcf86cd799439011', role: 'Employee' }, env.jwtSecret);
      const res = await request(app)
        .post('/api/v1/auth/logout')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(204);
    });

    it('returns 403 when Employee calls Admin-only endpoint and 200 for Admin', async () => {
      const empToken = jwt.sign({ sub: '507f1f77bcf86cd799439011', role: 'Employee' }, env.jwtSecret);
      const empRes = await request(app)
        .get('/api/v1/auth/admin-check')
        .set('Authorization', `Bearer ${empToken}`);

      expect(empRes.status).toBe(403);
      expect(empRes.body.error.code).toBe('FORBIDDEN');

      const adminToken = jwt.sign({ sub: '507f1f77bcf86cd799439012', role: 'Admin' }, env.jwtSecret);
      const adminRes = await request(app)
        .get('/api/v1/auth/admin-check')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(adminRes.status).toBe(200);
      expect(adminRes.body.data.access).toBe('Admin');
    });

    it('checks email availability', async () => {
      User.findOne.mockResolvedValueOnce(null);
      const availRes = await request(app).get('/api/v1/auth/check-email?email=new@example.com');
      expect(availRes.status).toBe(200);
      expect(availRes.body.data.available).toBe(true);

      User.findOne.mockResolvedValueOnce({ _id: 'existing' });
      const takenRes = await request(app).get('/api/v1/auth/check-email?email=taken@example.com');
      expect(takenRes.status).toBe(200);
      expect(takenRes.body.data.available).toBe(false);
    });
  });
});
