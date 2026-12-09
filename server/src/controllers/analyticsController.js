const analyticsService = require('../services/analyticsService');
const { sendSuccess } = require('../utils/apiResponse');

async function getDashboard(req, res, next) {
  try {
    const data = await analyticsService.getDashboardOverview();
    return sendSuccess(res, data, 'Dashboard overview retrieved');
  } catch (err) {
    return next(err);
  }
}

async function getReports(req, res, next) {
  try {
    const data = await analyticsService.getAnalyticsReport(req.query);
    return sendSuccess(res, data, 'Analytics report generated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  getReports,
};
