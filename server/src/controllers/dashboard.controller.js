const dashboardService = require('../services/dashboard.service');
const { sendSuccess } = require('../utils/response');

async function getDashboard(req, res, next) {
  try {
    const data = await dashboardService.getDashboardData(req.user.id, req.user.role);
    return sendSuccess(res, data);
  } catch (err) {
    return next(err);
  }
}

module.exports = { getDashboard };
