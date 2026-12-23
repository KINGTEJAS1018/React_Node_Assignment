const express = require('express');
const managerRequestController = require('../controllers/managerRequest.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createManagerRequestValidator,
  decideManagerRequestValidator,
} = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /manager-change-requests:
 *   post:
 *     summary: Raise a manager-change request
 *     tags: [ManagerRequests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Manager-change request created
 */
router.post(
  '/',
  authenticate,
  validate(createManagerRequestValidator),
  managerRequestController.createManagerRequest
);

/**
 * @swagger
 * /manager-change-requests:
 *   get:
 *     summary: List manager-change requests (Employee sees own; Admin sees all)
 *     tags: [ManagerRequests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated manager-change requests
 */
router.get('/', authenticate, managerRequestController.listManagerRequests);

/**
 * @swagger
 * /manager-change-requests/{id}/decision:
 *   post:
 *     summary: Approve or reject a manager-change request (Admin only)
 *     tags: [ManagerRequests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Decision recorded
 */
router.post(
  '/:id/decision',
  authenticate,
  authorize('Admin'),
  validate(decideManagerRequestValidator),
  managerRequestController.decideManagerRequest
);

module.exports = router;
