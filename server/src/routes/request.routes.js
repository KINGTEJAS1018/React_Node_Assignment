const express = require('express');
const requestController = require('../controllers/request.controller');
const auditController = require('../controllers/audit.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createRequestValidator,
  requestActionValidator,
  versionBodyValidator,
} = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /requests:
 *   get:
 *     summary: List current user's requests (paginated)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated requests
 */
router.get('/', authenticate, requestController.getMyRequests);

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
router.get('/inbox', authenticate, authorize('Manager', 'HR'), requestController.getInbox);

/**
 * @swagger
 * /requests/all:
 *   get:
 *     summary: List all organisation requests with filters (HR / Admin)
 *     tags: [Requests]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated organisation requests
 */
router.get('/all', authenticate, authorize('HR', 'Admin'), auditController.listAllRequests);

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
router.post(
  '/',
  authenticate,
  authorize('Employee', 'Manager', 'HR'),
  validate(createRequestValidator),
  requestController.createRequest
);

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
 * /requests/{id}/history:
 *   get:
 *     summary: Get immutable audit timeline for a request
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
 *         description: Request audit timeline
 */
router.get('/:id/history', authenticate, requestController.getRequestHistory);

/**
 * @swagger
 * /requests/{id}:
 *   put:
 *     summary: Edit and resubmit a Sent Back request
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
 *         description: Request resubmitted
 */
router.put('/:id', authenticate, validate(createRequestValidator), requestController.resubmitRequest);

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
router.post('/:id/withdraw', authenticate, validate(versionBodyValidator), requestController.withdrawRequest);

/**
 * @swagger
 * /requests/{id}/actions:
 *   post:
 *     summary: Approve, reject, or send back the current workflow step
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
 *         description: Action applied
 *       409:
 *         description: Concurrent modification conflict
 */
router.post('/:id/actions', authenticate, validate(requestActionValidator), requestController.performAction);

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
router.post('/:id/cancel', authenticate, validate(versionBodyValidator), requestController.cancelRequest);

module.exports = router;
