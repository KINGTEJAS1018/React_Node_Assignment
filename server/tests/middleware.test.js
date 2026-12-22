const { authorize } = require('../src/middleware/auth.middleware');
const { errorHandler } = require('../src/middleware/error.middleware');
const { sendPaginated } = require('../src/utils/response');

describe('Middleware & Response Utilities', () => {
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

  it('sendPaginated formats consistent pagination structure', () => {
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
  });
});
