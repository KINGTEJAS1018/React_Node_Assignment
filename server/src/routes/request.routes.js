const express = require('express');
const requestController = require('../controllers/request.controller');
const { authenticate } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { createRequestSchema } = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /requests/my:
 *   get:
 *     summary: List current user's requests (paginated)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated requests
 */
router.get('/my', authenticate, requestController.getMyRequests);

/**
 * @swagger
 * /requests/balance:
 *   get:
 *     summary: Get current user's leave balance summary
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave balance summary
 */
router.get('/balance', authenticate, requestController.getLeaveBalance);

/**
 * @swagger
 * /requests:
 *   post:
 *     summary: Raise a new Leave, Work From Home, or Expense Claim request
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Request created
 */
router.post('/', authenticate, validate(createRequestSchema), requestController.createRequest);

/**
 * @swagger
 * /requests/{id}:
 *   get:
 *     summary: Get request details and audit trail
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Request details
 */
router.get('/:id', authenticate, requestController.getRequestById);

/**
 * @swagger
 * /requests/{id}/withdraw:
 *   post:
 *     summary: Withdraw a Pending or Sent Back request
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Request withdrawn
 */
router.post('/:id/withdraw', authenticate, requestController.withdrawRequest);

module.exports = router;
