const express = require('express');
const dashboardController = require('../controllers/dashboard.controller');
const { authenticate } = require('../middleware/auth.middleware');

const router = express.Router();

/**
 * @swagger
 * /dashboard:
 *   get:
 *     summary: Get role-adapted dashboard summary and recent requests
 *     tags: [Dashboard]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Dashboard summary
 */
router.get('/', authenticate, dashboardController.getDashboard);

module.exports = router;
