const ApiError = require('../utils/ApiError');

/**
 * Pure Express request body validation middleware.
 * Accepts a validator function returning `{ errors, data }`.
 */
function validate(validator) {
  return (req, _res, next) => {
    const body =
      req.body && typeof req.body === 'object' && !Array.isArray(req.body)
        ? req.body
        : {};
    const { errors, data } = validator(body);
    if (errors.length > 0) {
      return next(new ApiError(400, 'VALIDATION_ERROR', 'Validation failed', errors));
    }
    req.body = data;
    return next();
  };
}

module.exports = { validate };
