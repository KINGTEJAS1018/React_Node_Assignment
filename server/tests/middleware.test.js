const { authorize } = require('../src/middleware/auth.middleware');
const { errorHandler } = require('../src/middleware/error.middleware');
const { sendPaginated, parsePagination } = require('../src/utils/response');
const { hashPassword, verifyPassword } = require('../src/utils/password');
const {
  loginValidator,
  createWorkflowValidator,
  createRequestValidator,
  updateUserValidator,
  createManagerRequestValidator,
  versionBodyValidator,
  requestActionValidator,
  createDelegationValidator,
} = require('../src/utils/validation');

describe('Middleware, Validation, Password & Response Utilities', () => {
  it('authorize allows permitted role and blocks unauthorized role', () => {
    const next = jest.fn();
    authorize('Admin', 'HR')({ user: { id: '1', role: 'Admin' } }, {}, next);
    expect(next).toHaveBeenCalledWith();

    const nextDenied = jest.fn();
    authorize('Admin')({ user: { id: '1', role: 'Employee' } }, {}, nextDenied);
    expect(nextDenied.mock.calls[0][0].statusCode).toBe(403);
  });

  it('errorHandler formats duplicate key, validation, and generic errors', () => {
    const makeRes = () => {
      const res = {};
      res.status = jest.fn().mockReturnValue(res);
      res.json = jest.fn().mockReturnValue(res);
      return res;
    };

    const res1 = makeRes();
    errorHandler({ code: 11000 }, {}, res1, jest.fn());
    expect(res1.status).toHaveBeenCalledWith(409);

    const res2 = makeRes();
    errorHandler({ name: 'ValidationError', errors: { name: { path: 'name', message: 'Required' } } }, {}, res2, jest.fn());
    expect(res2.status).toHaveBeenCalledWith(400);

    const res3 = makeRes();
    errorHandler(new Error('boom'), {}, res3, jest.fn());
    expect(res3.status).toHaveBeenCalledWith(500);
  });

  it('sendPaginated and parsePagination format consistent pagination', () => {
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn().mockReturnThis(),
    };
    sendPaginated(res, [{ id: '1' }], { page: 1, limit: 10, total: 25 });
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      success: true,
      data: [{ id: '1' }],
      pagination: { page: 1, limit: 10, total: 25, totalPages: 3 },
    });

    expect(parsePagination({ page: '2', size: '5', sort: 'createdAt:asc' })).toEqual({
      page: 2,
      limit: 5,
      sortBy: 'createdAt',
      sortOrder: 'asc',
    });
    expect(parsePagination({ sort: '-requestNumber' })).toEqual({
      page: 1,
      limit: 10,
      sortBy: 'requestNumber',
      sortOrder: 'desc',
    });
    expect(parsePagination({ sort: 'status' })).toEqual({
      page: 1,
      limit: 10,
      sortBy: 'status',
      sortOrder: 'asc',
    });
  });

  it('hashes and verifies passwords with bcryptjs', async () => {
    const hash = await hashPassword('Test@1234');
    expect(hash.startsWith('$2')).toBe(true);
    expect(await verifyPassword('Test@1234', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
    expect(await verifyPassword('Test@1234', 'invalid-hash')).toBe(false);
  });

  it('validates edge cases with Zod schemas', () => {
    expect(loginValidator.safeParse({ email: 'bad', password: '' }).success).toBe(false);
    expect(
      createWorkflowValidator.safeParse({
        requestType: 'Bad',
        steps: [{ order: 0, approverType: 'Bad', approverRole: 'Bad', escalationTimeoutMinutes: 0 }],
      }).success
    ).toBe(false);
    expect(createRequestValidator.safeParse({ type: 'Leave', reason: 'ok', version: -1 }).success).toBe(false);
    expect(updateUserValidator.safeParse({ role: 'Super', managerId: 123, leaveBalance: -1 }).success).toBe(false);
    expect(createManagerRequestValidator.safeParse({ requestedManagerId: '', reason: 'x' }).success).toBe(false);
    expect(versionBodyValidator.safeParse({ version: -1 }).success).toBe(false);
    expect(requestActionValidator.safeParse({ action: 'invalid', version: -1 }).success).toBe(false);
    expect(requestActionValidator.parse({ action: 'send_back', comment: 'Fix', version: 1 }).action).toBe('send-back');
    expect(createDelegationValidator.safeParse({ delegateId: '', startDate: '', endDate: '' }).success).toBe(false);
    expect(
      createDelegationValidator.safeParse({ delegateId: 'u1', startDate: '2026-12-25', endDate: '2026-12-20' }).success
    ).toBe(false);
  });
});
