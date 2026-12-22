const express = require('express');
const requestController = require('../controllers/request.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createRequestSchema,
  commentActionSchema,
  versionBodySchema,
} = require('../utils/validation');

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
 * /requests/inbox:
 *   get:
 *     summary: List pending requests awaiting current approver (including delegated)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated inbox requests
 */
router.get('/inbox', authenticate, authorize('Manager', 'HR', 'Admin'), requestController.getInbox);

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

/**
 * @swagger
 * /requests/{id}/approve:
 *   post:
 *     summary: Approve the current workflow step
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Request approved or advanced to next step
 *       409:
 *         description: Concurrent modification conflict
 */
router.post('/:id/approve', authenticate, validate(versionBodySchema), requestController.approveRequest);

/**
 * @swagger
 * /requests/{id}/reject:
 *   post:
 *     summary: Reject the request with a mandatory comment
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Request rejected
 */
router.post('/:id/reject', authenticate, validate(commentActionSchema), requestController.rejectRequest);

/**
 * @swagger
 * /requests/{id}/send-back:
 *   post:
 *     summary: Send the request back to the owner with a mandatory comment
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Request sent back
 */
router.post('/:id/send-back', authenticate, validate(commentActionSchema), requestController.sendBackRequest);

/**
 * @swagger
 * /requests/{id}/resubmit:
 *   post:
 *     summary: Edit and resubmit a Sent Back request
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Request resubmitted
 */
router.post('/:id/resubmit', authenticate, validate(createRequestSchema), requestController.resubmitRequest);

/**
 * @swagger
 * /requests/{id}/cancel:
 *   post:
 *     summary: Cancel an approved leave before its start date
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Leave cancelled and balance restored
 */
router.post('/:id/cancel', authenticate, validate(versionBodySchema), requestController.cancelRequest);

module.exports = router;
