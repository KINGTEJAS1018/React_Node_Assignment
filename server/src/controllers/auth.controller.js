const authService = require('../services/auth.service');
const { sendSuccess } = require('../utils/response');

async function register(req, res, next) {
  try {
    const result = await authService.register(req.body);
    return sendSuccess(res, result, 201);
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const result = await authService.login(req.body);
    return sendSuccess(res, result, 200);
  } catch (err) {
    return next(err);
  }
}

async function logout(_req, res) {
  return sendSuccess(res, { message: 'Logged out successfully' }, 200);
}

async function getMe(req, res, next) {
  try {
    const user = await authService.getMe(req.user.id);
    return sendSuccess(res, { user }, 200);
  } catch (err) {
    return next(err);
  }
}

async function checkEmail(req, res, next) {
  try {
    const available = await authService.checkEmailAvailable(req.query.email);
    return sendSuccess(res, { available }, 200);
  } catch (err) {
    return next(err);
  }
}

module.exports = { register, login, logout, getMe, checkEmail };
