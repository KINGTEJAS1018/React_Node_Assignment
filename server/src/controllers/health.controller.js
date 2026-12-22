const healthService = require('../services/health.service');
const { sendSuccess } = require('../utils/response');

function getHealth(_req, res) {
  const health = healthService.getHealthStatus();
  const statusCode = health.status === 'UP' ? 200 : 503;
  return sendSuccess(res, health, statusCode);
}

module.exports = { getHealth };
