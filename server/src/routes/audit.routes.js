const express = require('express');
const auditController = require('../controllers/audit.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * @swagger
 * /audit:
 *   get:
 *     summary: List system-wide audit entries (HR / Admin)
 *     tags: [Audit]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated audit entries
 */
router.get('/', authenticate, authorize('HR', 'Admin'), auditController.listAuditEntries);

/**
 * @swagger
 * /audit/requests:
 *   get:
 *     summary: List all organisation requests with filters (HR / Admin)
 *     tags: [Audit]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Paginated organisation requests
 */
router.get('/requests', authenticate, authorize('HR', 'Admin'), auditController.listAllRequests);

module.exports = router;
