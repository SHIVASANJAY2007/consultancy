const inventoryService = require('../services/inventoryService');
const { sendSuccess } = require('../utils/apiResponse');

async function getOverview(req, res, next) {
  try {
    const data = await inventoryService.getInventoryOverview(req.query);
    return sendSuccess(res, data, 'Inventory overview retrieved');
  } catch (err) {
    return next(err);
  }
}

async function listTransactions(req, res, next) {
  try {
    const { items, meta } = await inventoryService.listInventoryTransactions(req.query);
    return sendSuccess(res, items, 'Inventory transactions retrieved', 200, meta);
  } catch (err) {
    return next(err);
  }
}

async function adjustStock(req, res, next) {
  try {
    const data = await inventoryService.adjustStock(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Stock adjusted successfully');
  } catch (err) {
    return next(err);
  }
}

async function transferStock(req, res, next) {
  try {
    const data = await inventoryService.transferStock(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Stock transferred successfully');
  } catch (err) {
    return next(err);
  }
}

async function reconcileStock(req, res, next) {
  try {
    const data = await inventoryService.reconcileStock(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Stock reconciled successfully');
  } catch (err) {
    return next(err);
  }
}

async function discrepancyReport(req, res, next) {
  try {
    const data = await inventoryService.getDiscrepancyReport();
    return sendSuccess(res, data, 'Discrepancy report retrieved');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOverview,
  listTransactions,
  adjustStock,
  transferStock,
  reconcileStock,
  discrepancyReport,
};
