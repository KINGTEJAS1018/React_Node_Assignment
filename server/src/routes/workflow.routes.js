const express = require('express');
const workflowController = require('../controllers/workflow.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const { upsertWorkflowSchema } = require('../utils/validation');

const router = express.Router();

/**
 * @swagger
 * /workflows:
 *   get:
 *     summary: List workflows for all request types
 *     tags: [Workflows]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: List of workflows
 */
router.get('/', authenticate, authorize('Admin'), workflowController.listWorkflows);

/**
 * @swagger
 * /workflows/{requestType}:
 *   get:
 *     summary: Get workflow configuration for a request type
 *     tags: [Workflows]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestType
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Workflow configuration
 */
router.get('/:requestType', authenticate, workflowController.getWorkflow);

/**
 * @swagger
 * /workflows/{requestType}:
 *   put:
 *     summary: Create or update workflow configuration for a request type
 *     tags: [Workflows]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: requestType
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Updated workflow
 *       403:
 *         description: Forbidden
 */
router.put(
  '/:requestType',
  authenticate,
  authorize('Admin'),
  validate(upsertWorkflowSchema),
  workflowController.upsertWorkflow
);

module.exports = router;
