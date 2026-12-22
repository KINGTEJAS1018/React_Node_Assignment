const express = require('express');
const managerRequestController = require('../controllers/managerRequest.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createManagerRequestSchema,
  decideManagerRequestSchema,
} = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /manager-requests/my:
 *   get:
 *     summary: List current employee's manager-change requests
 *     tags: [ManagerRequests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated manager-change requests
 */
router.get('/my', authenticate, managerRequestController.getMyManagerRequests);

/**
 * @swagger
 * /manager-requests:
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
  validate(createManagerRequestSchema),
  managerRequestController.createManagerRequest
);

/**
 * @swagger
 * /manager-requests:
 *   get:
 *     summary: List all manager-change requests (Admin only)
 *     tags: [ManagerRequests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated manager-change requests
 */
router.get(
  '/',
  authenticate,
  authorize('Admin'),
  managerRequestController.listManagerRequests
);

/**
 * @swagger
 * /manager-requests/{id}/decide:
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
  '/:id/decide',
  authenticate,
  authorize('Admin'),
  validate(decideManagerRequestSchema),
  managerRequestController.decideManagerRequest
);

module.exports = router;
