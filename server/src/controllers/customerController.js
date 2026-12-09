const customerService = require('../services/customerService');
const { sendSuccess } = require('../utils/apiResponse');

async function listCustomers(req, res, next) {
  try {
    const { items, meta } = await customerService.listCustomers(req.query);
    return sendSuccess(res, items, 'Customers retrieved', 200, meta);
  } catch (err) {
    return next(err);
  }
}

async function getCustomer(req, res, next) {
  try {
    const data = await customerService.getCustomerDetails(req.params.id);
    return sendSuccess(res, data, 'Customer retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createCustomer(req, res, next) {
  try {
    const data = await customerService.createCustomer(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Customer created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateCustomer(req, res, next) {
  try {
    const data = await customerService.updateCustomer(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Customer updated');
  } catch (err) {
    return next(err);
  }
}

async function getCreditDashboard(req, res, next) {
  try {
    const data = await customerService.getCreditDashboard();
    return sendSuccess(res, data, 'Credit dashboard retrieved');
  } catch (err) {
    return next(err);
  }
}

async function recordCreditPayment(req, res, next) {
  try {
    const data = await customerService.recordCreditPayment(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Credit payment recorded', 201);
  } catch (err) {
    return next(err);
  }
}

async function getLoyaltyOverview(req, res, next) {
  try {
    const data = await customerService.getLoyaltyOverview();
    return sendSuccess(res, data, 'Loyalty overview retrieved');
  } catch (err) {
    return next(err);
  }
}

async function adjustLoyalty(req, res, next) {
  try {
    const data = await customerService.enrollOrAdjustLoyalty(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Loyalty points updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  getCreditDashboard,
  recordCreditPayment,
  getLoyaltyOverview,
  adjustLoyalty,
};
