const { User } = require('../src/models/user.model');
const { Notification } = require('../src/models/notification.model');
const auth = require('../src/services/auth.service');
const health = require('../src/services/health.service');
const notifications = require('../src/services/notification.service');
const mongoose = require('mongoose');

jest.mock('../src/models/user.model', () => ({ User: { findOne: jest.fn(), findById: jest.fn(), create: jest.fn() } }));
jest.mock('../src/models/notification.model', () => ({ Notification: { find: jest.fn(), countDocuments: jest.fn(), findOneAndUpdate: jest.fn(), updateMany: jest.fn() } }));

beforeEach(() => jest.resetAllMocks());

const missing = async (promise, statusCode, code) => expect(promise).rejects.toMatchObject({ statusCode, code });

test('auth service handles registration, credentials, activation, profile and email checks', async () => {
  User.findOne.mockResolvedValueOnce(null);
  User.create.mockResolvedValueOnce({ _id: 'u', name: 'User', email: 'u@example.com', role: 'Employee', isActive: true });
  const registered = await auth.register({ name: 'User', email: 'u@example.com', password: 'secure-password' });
  expect(registered.user).toMatchObject({ id: 'u', managerId: null, leaveBalance: 0 });
  expect(typeof registered.token).toBe('string');
  User.findOne.mockResolvedValueOnce({ _id: 'existing' });
  await missing(auth.register({ name: 'User', email: 'u@example.com', password: 'secure-password' }), 409, 'EMAIL_EXISTS');
  User.findOne.mockReturnValueOnce({ select: jest.fn().mockResolvedValue(null) });
  await missing(auth.login({ email: 'none@example.com', password: 'secret' }), 401, 'INVALID_CREDENTIALS');
  User.findOne.mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ passwordHash: 'invalid' }) });
  await missing(auth.login({ email: 'u@example.com', password: 'secret' }), 401, 'INVALID_CREDENTIALS');
  const hash = registered.user && (await require('../src/utils/password').hashPassword('secret'));
  User.findOne.mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ _id: 'inactive', passwordHash: hash, isActive: false }) });
  await missing(auth.login({ email: 'inactive@example.com', password: 'secret' }), 403, 'ACCOUNT_INACTIVE');
  User.findOne.mockReturnValueOnce({ select: jest.fn().mockResolvedValue({ _id: 'active', name: 'Active', email: 'a@x', role: 'Manager', passwordHash: hash, isActive: true, managerId: 'm', leaveBalance: 4 }) });
  expect((await auth.login({ email: 'a@x', password: 'secret' })).user).toMatchObject({ id: 'active', managerId: 'm', leaveBalance: 4 });
  User.findById.mockResolvedValueOnce(null);
  await missing(auth.getMe('missing'), 404, 'USER_NOT_FOUND');
  User.findById.mockResolvedValueOnce({ _id: 'u', managerId: null });
  expect(await auth.getMe('u')).toMatchObject({ id: 'u', managerId: null });
  expect(await auth.checkEmailAvailable('')).toBe(false);
  User.findOne.mockResolvedValueOnce(null);
  expect(await auth.checkEmailAvailable(' A@X ')).toBe(true);
  expect(User.findOne).toHaveBeenLastCalledWith({ email: 'a@x' });
  User.findOne.mockResolvedValueOnce({ _id: 'taken' });
  expect(await auth.checkEmailAvailable('a@x')).toBe(false);
});

test('health service reports disconnected and connected database states', () => {
  const prior = mongoose.connection.readyState;
  mongoose.connection.readyState = 0;
  expect(health.getHealthStatus()).toMatchObject({ status: 'DOWN', server: 'UP', database: 'DOWN' });
  mongoose.connection.readyState = 1;
  expect(health.getHealthStatus()).toMatchObject({ status: 'UP', server: 'UP', database: 'UP' });
  mongoose.connection.readyState = prior;
});

test('notification service maps both entity ids, marks items and reports missing records', async () => {
  const query = { sort: jest.fn().mockReturnThis(), limit: jest.fn().mockResolvedValue([{ _id: 'n1', entityId: 'r1' }, { _id: 'n2', entityId: null }]) };
  Notification.find.mockReturnValue(query); Notification.countDocuments.mockResolvedValue(1);
  const list = await notifications.listMyNotifications('u');
  expect(list.items.map((n) => n.entityId)).toEqual(['r1', null]);
  expect(list.unreadCount).toBe(1);
  Notification.findOneAndUpdate.mockResolvedValueOnce(null);
  await missing(notifications.markAsRead('missing', 'u'), 404, 'NOTIFICATION_NOT_FOUND');
  Notification.findOneAndUpdate.mockResolvedValueOnce({ _id: 'n', entityId: 'r', isRead: true });
  expect(await notifications.markAsRead('n', 'u')).toMatchObject({ entityId: 'r', isRead: true });
  Notification.updateMany.mockResolvedValueOnce({ modifiedCount: 2 });
  expect(await notifications.markAllAsRead('u')).toEqual({ message: 'All notifications marked as read' });
  expect(Notification.updateMany).toHaveBeenCalledWith({ userId: 'u', isRead: false }, { $set: { isRead: true } });
});
