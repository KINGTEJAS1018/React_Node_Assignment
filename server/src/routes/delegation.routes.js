const express = require('express');
const delegationController = require('../controllers/delegation.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { createDelegationSchema } = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /delegations:
 *   get:
 *     summary: List delegations involving current user
 *     tags: [Delegations]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated delegations
 */
router.get('/', authenticate, authorize('Manager', 'HR', 'Admin'), delegationController.listMyDelegations);

/**
 * @swagger
 * /delegations:
 *   post:
 *     summary: Delegate approval authority to another user for a date range
 *     tags: [Delegations]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Delegation created
 */
router.post(
  '/',
  authenticate,
  authorize('Manager', 'HR'),
  validate(createDelegationSchema),
  delegationController.createDelegation
);

/**
 * @swagger
 * /delegations/{id}/revoke:
 *   post:
 *     summary: Revoke an active delegation
 *     tags: [Delegations]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Delegation revoked
 */
router.post('/:id/revoke', authenticate, authorize('Manager', 'HR'), delegationController.revokeDelegation);

module.exports = router;
