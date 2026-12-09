const purchaseService = require('../services/purchaseService');
const prisma = require('../config/db');
const { sendSuccess } = require('../utils/apiResponse');
const { generatePurchaseOrderPdf } = require('../utils/pdfGenerator');

async function listOrders(req, res, next) {
  try {
    const { items, meta } = await purchaseService.listPurchaseOrders(req.query);
    return sendSuccess(res, items, 'Purchase orders retrieved', 200, meta);
  } catch (err) {
    return next(err);
  }
}

async function getOrder(req, res, next) {
  try {
    const data = await purchaseService.getPurchaseOrderById(req.params.id);
    return sendSuccess(res, data, 'Purchase order retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createOrder(req, res, next) {
  try {
    const data = await purchaseService.createPurchaseOrder(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Purchase order created', 201);
  } catch (err) {
    return next(err);
  }
}

async function approveOrder(req, res, next) {
  try {
    const data = await purchaseService.approvePurchaseOrder(req.params.id, req.user.id, req.ip);
    return sendSuccess(res, data, 'Purchase order approved');
  } catch (err) {
    return next(err);
  }
}

async function receiveGoods(req, res, next) {
  try {
    const data = await purchaseService.receiveGoods(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Goods received and inventory updated', 201);
  } catch (err) {
    return next(err);
  }
}

async function cancelOrder(req, res, next) {
  try {
    const data = await purchaseService.cancelPurchaseOrder(req.params.id, req.user.id, req.ip);
    return sendSuccess(res, data, 'Purchase order cancelled');
  } catch (err) {
    return next(err);
  }
}

async function updateTrackingStatus(req, res, next) {
  try {
    const data = await purchaseService.updateTrackingStatus(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Order tracking status updated');
  } catch (err) {
    return next(err);
  }
}

async function createReturn(req, res, next) {
  try {
    const data = await purchaseService.createPurchaseReturn(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Purchase return recorded', 201);
  } catch (err) {
    return next(err);
  }
}

async function downloadPoPdf(req, res, next) {
  try {
    const [po, settings] = await Promise.all([
      purchaseService.getPurchaseOrderById(req.params.id),
      prisma.storeSettings.findUnique({ where: { id: 1 } }),
    ]);
    return generatePurchaseOrderPdf(po, settings, res);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listOrders,
  getOrder,
  createOrder,
  approveOrder,
  receiveGoods,
  cancelOrder,
  updateTrackingStatus,
  createReturn,
  downloadPoPdf,
};
