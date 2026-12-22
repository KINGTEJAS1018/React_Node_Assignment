const jwt = require('jsonwebtoken');
const { User } = require('../models/user.model');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { hashPassword, verifyPassword } = require('../utils/password');

function mapUser(user) {
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    managerId: user.managerId ? String(user.managerId) : null,
    leaveBalance: user.leaveBalance ?? 0,
    isActive: user.isActive,
    createdAt: user.createdAt,
  };
}

function signToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

async function register({ name, email, password }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new ApiError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
  }

  const passwordHash = await hashPassword(password);
  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'Employee',
    managerId: null,
  });

  const token = signToken(user);
  return { token, user: mapUser(user) };
}

async function login({ email, password }) {
  const user = await User.findOne({ email }).select('+passwordHash');
  if (!user) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const isMatch = await verifyPassword(password, user.passwordHash);
  if (!isMatch) {
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.isActive) {
    throw new ApiError(403, 'ACCOUNT_INACTIVE', 'Account is deactivated');
  }

  const token = signToken(user);
  return { token, user: mapUser(user) };
}

async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
  }
  return mapUser(user);
}

async function checkEmailAvailable(email) {
  if (!email) return false;
  const existing = await User.findOne({ email: String(email).trim().toLowerCase() });
  return !existing;
}

module.exports = { register, login, getMe, checkEmailAvailable, mapUser };
