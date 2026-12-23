const express = require('express');
const userController = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { updateUserValidator } = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /users/managers:
 *   get:
 *     summary: List active users with Manager role
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of managers
 */
router.get('/managers', authenticate, userController.listManagers);

/**
 * @swagger
 * /users/delegates:
 *   get:
 *     summary: List active users eligible as delegates (Manager/HR)
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of eligible delegates
 */
router.get('/delegates', authenticate, authorize('Manager', 'HR'), userController.listDelegates);

/**
 * @swagger
 * /users:
 *   get:
 *     summary: List users (Admin and HR, paginated)
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated users
 *       403:
 *         description: Forbidden
 */
router.get('/', authenticate, authorize('Admin', 'HR'), userController.listUsers);

/**
 * @swagger
 * /users/{id}:
 *   put:
 *     summary: Update user role, reporting manager, or leave balance (Admin only)
 *     tags: [Users]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Updated user
 *       403:
 *         description: Forbidden
 */
router.put(
  '/:id',
  authenticate,
  authorize('Admin'),
  validate(updateUserValidator),
  userController.updateUser
);

module.exports = router;
