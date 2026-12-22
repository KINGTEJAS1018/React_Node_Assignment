const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

function authenticate(req, _res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required'));
  }

  const token = header.slice(7).trim();
  if (!token) {
    return next(new ApiError(401, 'UNAUTHORIZED', 'Authentication token is required'));
  }

  try {
    const decoded = jwt.verify(token, env.jwtSecret);
    req.user = { id: decoded.sub, role: decoded.role };
    return next();
  } catch {
    return next(new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token'));
  }
}

function authorize(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new ApiError(403, 'FORBIDDEN', 'You do not have permission to perform this action'));
    }
    return next();
  };
}

module.exports = { authenticate, authorize };
