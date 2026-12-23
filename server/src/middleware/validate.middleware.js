const ApiError = require('../utils/ApiError');

function validate(schema) {
  return (req, _res, next) => {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
    const result = schema.safeParse(body);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      }));
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', details));
    }
    req.body = result.data;
    return next();
  };
}

module.exports = { validate };
