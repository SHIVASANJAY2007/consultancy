const supplierService = require('../services/supplierService');
const { sendSuccess } = require('../utils/apiResponse');

async function listSuppliers(req, res, next) {
  try {
    const data = await supplierService.listSuppliers(req.query);
    return sendSuccess(res, data, 'Suppliers retrieved');
  } catch (err) {
    return next(err);
  }
}

async function getSupplier(req, res, next) {
  try {
    const data = await supplierService.getSupplierDetails(req.params.id);
    return sendSuccess(res, data, 'Supplier details retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createSupplier(req, res, next) {
  try {
    const data = await supplierService.createSupplier(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Supplier created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateSupplier(req, res, next) {
  try {
    const data = await supplierService.updateSupplier(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Supplier updated');
  } catch (err) {
    return next(err);
  }
}

async function recordPayment(req, res, next) {
  try {
    const data = await supplierService.recordSupplierPayment(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Supplier payment recorded', 201);
  } catch (err) {
    return next(err);
  }
}

async function addProduct(req, res, next) {
  try {
    const data = await supplierService.addSupplierProduct(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Product linked to supplier', 201);
  } catch (err) {
    return next(err);
  }
}

async function removeProduct(req, res, next) {
  try {
    const data = await supplierService.removeSupplierProduct(req.params.id, req.params.productId, req.user.id, req.ip);
    return sendSuccess(res, data, 'Product unlinked from supplier');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
  recordPayment,
  addProduct,
  removeProduct,
};
