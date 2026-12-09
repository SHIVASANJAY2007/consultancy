const posService = require('../services/posService');
const prisma = require('../config/db');
const { sendSuccess } = require('../utils/apiResponse');
const { generateSaleInvoicePdf } = require('../utils/pdfGenerator');

async function checkout(req, res, next) {
  try {
    const sale = await posService.processPosCheckout(req.body, req.user, req.ip);
    return sendSuccess(res, sale, 'Sale completed successfully', 201);
  } catch (err) {
    return next(err);
  }
}

async function listSales(req, res, next) {
  try {
    const { items, meta } = await posService.listSales(req.query);
    return sendSuccess(res, items, 'Sales retrieved', 200, meta);
  } catch (err) {
    return next(err);
  }
}

async function getSale(req, res, next) {
  try {
    const sale = await posService.getSaleById(req.params.id);
    return sendSuccess(res, sale, 'Sale retrieved');
  } catch (err) {
    return next(err);
  }
}

async function cancelSale(req, res, next) {
  try {
    const sale = await posService.cancelSale(req.params.id, req.body.reason, req.user.id, req.ip);
    return sendSuccess(res, sale, 'Sale cancelled and stock restored');
  } catch (err) {
    return next(err);
  }
}

async function returnSale(req, res, next) {
  try {
    const data = await posService.processSaleReturn(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Return processed successfully', 201);
  } catch (err) {
    return next(err);
  }
}

async function downloadInvoicePdf(req, res, next) {
  try {
    const [sale, settings] = await Promise.all([
      posService.getSaleById(req.params.id),
      prisma.storeSettings.findUnique({ where: { id: 1 } }),
    ]);
    return generateSaleInvoicePdf(sale, settings, res);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  checkout,
  listSales,
  getSale,
  cancelSale,
  returnSale,
  downloadInvoicePdf,
};
