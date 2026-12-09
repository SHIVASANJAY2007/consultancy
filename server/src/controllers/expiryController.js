const expiryService = require('../services/expiryService');
const { sendSuccess } = require('../utils/apiResponse');

async function getDashboard(req, res, next) {
  try {
    const data = await expiryService.getExpiryDashboard();
    return sendSuccess(res, data, 'Expiry dashboard retrieved');
  } catch (err) {
    return next(err);
  }
}

async function listBatches(req, res, next) {
  try {
    const data = await expiryService.listBatches(req.query);
    return sendSuccess(res, data, 'Batches retrieved');
  } catch (err) {
    return next(err);
  }
}

async function discardBatch(req, res, next) {
  try {
    const data = await expiryService.discardOrReturnBatch(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Batch updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  listBatches,
  discardBatch,
};
