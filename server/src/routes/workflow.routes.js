const express = require('express');
const workflowController = require('../controllers/workflow.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { validate } = require('../middleware/validate.middleware');
const {
  createWorkflowValidator,
  upsertWorkflowValidator,
} = require('../utils/validation');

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
 * /workflows/{id}:
 *   get:
 *     summary: Get workflow detail by ID or request type
 *     tags: [Workflows]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Workflow configuration
 */
router.get('/:id', authenticate, authorize('Admin'), workflowController.getWorkflow);

/**
 * @swagger
 * /workflows:
 *   post:
 *     summary: Create a workflow for a request type
 *     tags: [Workflows]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       201:
 *         description: Created workflow
 */
router.post(
  '/',
  authenticate,
  authorize('Admin'),
  validate(createWorkflowValidator),
  workflowController.createWorkflow
);

/**
 * @swagger
 * /workflows/{id}:
 *   put:
 *     summary: Update workflow configuration by ID or request type
 *     tags: [Workflows]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema: { type: string }
 *     responses:
 *       200:
 *         description: Updated workflow
 *       403:
 *         description: Forbidden
 */
router.put(
  '/:id',
  authenticate,
  authorize('Admin'),
  validate(upsertWorkflowValidator),
  workflowController.upsertWorkflow
);

module.exports = router;
