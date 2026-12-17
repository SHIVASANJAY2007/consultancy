const pickingService = require('../services/pickingService');
const { sendSuccess } = require('../utils/apiResponse');

async function listSessions(req, res, next) {
  try {
    const data = await pickingService.listPickingSessions(req.query);
    return sendSuccess(res, data, 'Picking sessions retrieved');
  } catch (err) {
    return next(err);
  }
}

async function getSession(req, res, next) {
  try {
    const data = await pickingService.getPickingSessionById(req.params.id);
    return sendSuccess(res, data, 'Picking session retrieved');
  } catch (err) {
    return next(err);
  }
}

async function getBySale(req, res, next) {
  try {
    const data = await pickingService.getPickingSessionBySaleId(req.params.saleId);
    return sendSuccess(res, data, 'Picking session retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createFromSale(req, res, next) {
  try {
    const data = await pickingService.createOrGetSessionForSale(req.params.saleId, req.user?.id);
    return sendSuccess(res, data, 'Picking session ready');
  } catch (err) {
    return next(err);
  }
}

async function updateItem(req, res, next) {
  try {
    const data = await pickingService.updatePickingItem(
      req.params.id,
      req.params.productId,
      req.body,
      req.user?.id,
      req.ip
    );
    return sendSuccess(res, data, 'Picking item updated');
  } catch (err) {
    return next(err);
  }
}

async function updateSession(req, res, next) {
  try {
    const data = await pickingService.updatePickingSessionState(req.params.id, req.body);
    return sendSuccess(res, data, 'Picking session updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listSessions,
  getSession,
  getBySale,
  createFromSale,
  updateItem,
  updateSession,
};
