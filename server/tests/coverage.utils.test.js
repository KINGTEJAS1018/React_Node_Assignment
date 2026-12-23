const {
  registerValidator, loginValidator, upsertWorkflowValidator, createWorkflowValidator,
  createRequestValidator, updateUserValidator, createManagerRequestValidator,
  decideManagerRequestValidator, versionBodyValidator, commentActionValidator,
  requestActionValidator, createDelegationValidator,
} = require('../src/utils/validation');
const { sendSuccess, sendPaginated, parsePagination, buildSort } = require('../src/utils/response');
const ApiError = require('../src/utils/ApiError');
const { errorHandler, notFoundHandler } = require('../src/middleware/error.middleware');
const { validate } = require('../src/middleware/validate.middleware');
const { authenticate, authorize } = require('../src/middleware/auth.middleware');
const env = require('../src/config/env');
const jwt = require('jsonwebtoken');
const supertest = require('supertest');
const app = require('../src/app');

const res = () => ({ status: jest.fn().mockReturnThis(), json: jest.fn().mockReturnThis() });
const next = () => jest.fn();

describe('utility and middleware coverage', () => {
  test('response helpers handle metadata, empty pages and sort forms/caps', () => {
    const response = res();
    sendSuccess(response, { ok: true }, 201, { trace: 'id' });
    expect(response.status).toHaveBeenCalledWith(201);
    expect(response.json).toHaveBeenCalledWith({ success: true, data: { ok: true }, meta: { trace: 'id' } });
    sendPaginated(response, [], { page: 1, limit: 10, total: 0 });
    expect(response.json).toHaveBeenLastCalledWith({ success: true, data: [], pagination: { page: 1, limit: 10, total: 0, totalPages: 1 } });
    expect(parsePagination({ page: '-2', limit: '100' })).toEqual({ page: 1, limit: 50, sortBy: undefined, sortOrder: undefined });
    expect(parsePagination({ page: 'x', size: '-4' })).toEqual({ page: 1, limit: 1, sortBy: undefined, sortOrder: undefined });
    expect(parsePagination({ limit: '0' })).toEqual({ page: 1, limit: 10, sortBy: undefined, sortOrder: undefined });
    expect(parsePagination({ sort: ' :asc', sortBy: 'status' })).toEqual({ page: 1, limit: 10, sortBy: 'status', sortOrder: 'asc' });
    expect(parsePagination({ sort: '-createdAt' })).toMatchObject({ sortBy: 'createdAt', sortOrder: 'desc' });
    expect(parsePagination({ sort: 'createdAt:ASC', sortOrder: 'asc' })).toMatchObject({ sortBy: 'createdAt', sortOrder: 'desc' });
    expect(parsePagination({ sort: 'status', sortOrder: 'desc' })).toMatchObject({ sortBy: 'status', sortOrder: 'desc' });
    expect(parsePagination({ sort: '  ' })).toMatchObject({ sortBy: undefined, sortOrder: undefined });
    expect(buildSort(['createdAt', 'status'], 'nope', 'sideways')).toEqual({ createdAt: -1 });
    expect(buildSort(['createdAt', 'status'], 'status', 'asc')).toEqual({ status: 1 });
    expect(buildSort(['createdAt'], undefined, undefined, 'asc')).toEqual({ createdAt: 1 });
  });

  test('validators accept cleaned payloads and reject invalid fields', () => {
    expect(registerValidator({ name: ' Al ', email: ' A@B.com ', password: '123456' })).toMatchObject({ errors: [], data: { name: 'Al', email: 'a@b.com' } });
    expect(registerValidator({ name: 'x'.repeat(101), email: 'bad', password: 'x'.repeat(101) }).errors).toHaveLength(3);
    expect(loginValidator({ email: ' A@B.com ', password: 'ok' }).errors).toEqual([]);
    expect(loginValidator({ email: 3, password: '' }).errors).toHaveLength(2);
    const validStep = { order: 1, approverType: 'Role', approverRole: 'HR', escalationTimeoutMinutes: 10, condition: { field: 'days', operator: 'gte', value: 0 } };
    expect(upsertWorkflowValidator({ steps: [validStep] }).errors).toEqual([]);
    expect(createWorkflowValidator({ requestType: 'Leave', steps: [validStep] }).errors).toEqual([]);
    expect(upsertWorkflowValidator({ steps: [] }).errors).toHaveLength(1);
    expect(createWorkflowValidator({ requestType: 'Other', steps: [null, { order: 0, approverType: 'Wrong', approverRole: 'Wrong', escalationTimeoutMinutes: 0, condition: { field: 'bad', operator: 'bad', value: -1 } }] }).errors.length).toBeGreaterThanOrEqual(7);
    expect(upsertWorkflowValidator({ steps: [{ approverType: 'Role', approverRole: 'Nope', escalationTimeoutMinutes: 1 }, { approverType: 'ReportingManager', approverRole: 'Nope', escalationTimeoutMinutes: 1, condition: { field: 'amount', operator: 'gte', value: '3' } }, { approverType: 'ReportingManager', escalationTimeoutMinutes: 1, condition: { field: 'days', operator: 'gte', value: 1 } }] }).errors).toHaveLength(3);
    expect(createRequestValidator({ type: 'Leave', leaveType: 'Casual', startDate: '2026-12-25', endDate: '2026-12-26', reason: ' trip ', version: 0 }).errors).toEqual([]);
    expect(createRequestValidator({ type: 'Work From Home', startDate: 'bad', endDate: '2020-01-01', reason: 'ok', version: '1' }).errors.length).toBeGreaterThanOrEqual(3);
    expect(createRequestValidator({ type: 'Expense Claim', expenseDate: 'bad', category: 'x', amount: 0, reason: 'ok' }).errors).toHaveLength(4);
    expect(createRequestValidator({ type: 'Nope', reason: 'x' }).errors.length).toBeGreaterThanOrEqual(2);
    expect(updateUserValidator({ role: 'Admin', managerId: null, leaveBalance: 0 })).toMatchObject({ errors: [], data: { role: 'Admin', managerId: null, leaveBalance: 0 } });
    expect(updateUserValidator({ role: 'Nope', managerId: 7, leaveBalance: -1 }).errors).toHaveLength(3);
    expect(updateUserValidator({ role: 'Employee', managerId: 'm', leaveBalance: 2 }).errors).toEqual([]);
    expect(createManagerRequestValidator({ requestedManagerId: ' m ', reason: ' good ' })).toMatchObject({ errors: [], data: { requestedManagerId: 'm', reason: 'good' } });
    expect(createManagerRequestValidator({ requestedManagerId: [], reason: 'x'.repeat(501) }).errors).toHaveLength(2);
    expect(decideManagerRequestValidator({ decision: 'Rejected', comment: '  ' }).errors).toHaveLength(1);
    expect(decideManagerRequestValidator({ decision: 'Nope', comment: 'x'.repeat(501) }).errors).toHaveLength(2);
    expect(decideManagerRequestValidator({ decision: 'Approved', comment: 'x'.repeat(501) }).errors).toHaveLength(1);
    expect(decideManagerRequestValidator({ decision: 'Approved' }).errors).toHaveLength(0);
    expect(versionBodyValidator({}).errors).toEqual([]);
    expect(versionBodyValidator({ version: 1 }).data.version).toBe(1);
    expect(versionBodyValidator({ version: -1 }).errors).toHaveLength(1);
    expect(commentActionValidator({ comment: ' ok ', version: 0 })).toMatchObject({ errors: [], data: { comment: 'ok', version: 0 } });
    expect(commentActionValidator({ comment: '', version: '1' }).errors).toHaveLength(2);
    expect(commentActionValidator({ comment: 'x'.repeat(501) }).errors).toHaveLength(1);
    expect(requestActionValidator({ action: 'send_back', comment: ' Fix ', version: 2 }).data).toEqual({ action: 'send-back', comment: 'Fix', version: 2 });
    expect(requestActionValidator({ action: 'approve', comment: '', version: 1 }).errors).toEqual([]);
    expect(requestActionValidator({ action: 'reject', comment: '', version: -1 }).errors).toHaveLength(2);
    expect(requestActionValidator({ action: 'approve', comment: 'x'.repeat(501) }).errors).toHaveLength(1);
    expect(createDelegationValidator({ delegateId: ' u ', startDate: '2026-12-25', endDate: '2026-12-25' }).errors).toEqual([]);
    expect(createDelegationValidator({ delegateId: null, startDate: 'bad', endDate: 'bad' }).errors).toHaveLength(3);
    expect(createDelegationValidator({ delegateId: 'u', startDate: '2026-12-26', endDate: '2026-12-25' }).errors).toHaveLength(1);
  });

  test('error middleware formats all known error types and not-found forwarding', () => {
    const error = new ApiError(422, 'BAD_INPUT', 'nope', [{ field: 'x' }]);
    const apiRes = res();
    errorHandler(error, {}, apiRes, jest.fn());
    expect(apiRes.status).toHaveBeenCalledWith(422);
    expect(apiRes.json.mock.calls[0][0].error).toMatchObject({ code: 'BAD_INPUT', details: [{ field: 'x' }] });
    const errors = [
      [{ code: 11000 }, 409, 'DUPLICATE_KEY'],
      [{ type: 'entity.parse.failed' }, 400, 'INVALID_JSON'],
      [{ name: 'CastError', path: '_id' }, 400, 'INVALID_ID'],
      [{ name: 'ValidationError', errors: { name: { path: 'name', message: 'required' } } }, 400, 'VALIDATION_ERROR'],
      [new Error('unexpected'), 500, 'INTERNAL_ERROR'],
    ];
    for (const [err, status, code] of errors) {
      const response = res(); errorHandler(err, {}, response, jest.fn());
      expect(response.status).toHaveBeenCalledWith(status);
      expect(response.json.mock.calls[0][0].error.code).toBe(code);
    }
    const nextFn = jest.fn(); notFoundHandler({}, {}, nextFn);
    expect(nextFn.mock.calls[0][0]).toMatchObject({ statusCode: 404, code: 'NOT_FOUND' });
  });

  test('validation middleware normalizes non-object body and reports details', () => {
    const req = { body: ['nope'] }; const nextFn = jest.fn();
    validate((body) => ({ errors: [], data: body })) (req, {}, nextFn);
    expect(req.body).toEqual({}); expect(nextFn).toHaveBeenCalledWith();
    const denied = jest.fn();
    validate(() => ({ errors: [{ field: 'name' }], data: {} }))({ body: {} }, {}, denied);
    expect(denied.mock.calls[0][0]).toMatchObject({ statusCode: 400, code: 'VALIDATION_ERROR', details: [{ field: 'name' }] });
  });

  test('auth middleware rejects missing/invalid credentials and accepts a signed token', () => {
    const missing = jest.fn(); authenticate({ headers: {} }, {}, missing);
    expect(missing.mock.calls[0][0]).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
    const empty = jest.fn(); authenticate({ headers: { authorization: 'Bearer   ' } }, {}, empty);
    expect(empty.mock.calls[0][0]).toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
    const invalid = jest.fn(); authenticate({ headers: { authorization: 'Bearer junk' } }, {}, invalid);
    expect(invalid.mock.calls[0][0]).toMatchObject({ statusCode: 401, code: 'INVALID_TOKEN' });
    const req = { headers: { authorization: `Bearer ${jwt.sign({ sub: 'u', role: 'HR' }, env.jwtSecret)}` } }; const authenticated = jest.fn();
    authenticate(req, {}, authenticated); expect(req.user).toEqual({ id: 'u', role: 'HR' }); expect(authenticated).toHaveBeenCalledWith();
    const denied = jest.fn(); authorize('Admin')({}, {}, denied);
    expect(denied.mock.calls[0][0]).toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    const allowed = jest.fn(); authorize('HR')({ user: { role: 'HR' } }, {}, allowed); expect(allowed).toHaveBeenCalledWith();
  });
});

test('Express returns the JSON parser error contract for malformed bodies', async () => {
  const response = await supertest(app).post('/api/v1/auth/register').set('Content-Type', 'application/json').send('{\"broken\":');
  expect(response.status).toBe(400);
  expect(response.body.error.code).toBe('INVALID_JSON');
});
