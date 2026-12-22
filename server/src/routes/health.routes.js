const express = require('express');
const healthController = require('../controllers/health.controller');

const router = express.Router();

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Check server and database health
 *     tags: [Health]
 *     responses:
 *       200:
 *         description: Server and database are UP
 *       503:
 *         description: Database is DOWN
 */
router.get('/', healthController.getHealth);

module.exports = router;
