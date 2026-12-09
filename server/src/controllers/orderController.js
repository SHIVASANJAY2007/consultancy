const orderService = require('../services/orderService');
const { sendSuccess } = require('../utils/apiResponse');

async function getCatalog(req, res, next) {
  try {
    const data = await orderService.getStorefrontCatalog(req.query);
    return sendSuccess(res, data, 'Storefront catalog retrieved');
  } catch (err) {
    return next(err);
  }
}

async function register(req, res, next) {
  try {
    const data = await orderService.registerCustomer(req.body);
    return sendSuccess(res, data, 'Registered successfully', 201);
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const data = await orderService.loginCustomer(req.body);
    return sendSuccess(res, data, 'Signed in successfully');
  } catch (err) {
    return next(err);
  }
}

async function profile(req, res) {
  return sendSuccess(res, orderService.sanitizeCustomer(req.customer), 'Customer profile retrieved');
}

async function addAddress(req, res, next) {
  try {
    const data = await orderService.addCustomerAddress(req.customer.id, req.body);
    return sendSuccess(res, data, 'Address added', 201);
  } catch (err) {
    return next(err);
  }
}

async function placeOrder(req, res, next) {
  try {
    const data = await orderService.placeOnlineOrder(req.customer.id, req.body);
    return sendSuccess(res, data, 'Order placed successfully', 201);
  } catch (err) {
    return next(err);
  }
}

async function myOrders(req, res, next) {
  try {
    const data = await orderService.listCustomerOrders(req.customer.id);
    return sendSuccess(res, data, 'Orders retrieved');
  } catch (err) {
    return next(err);
  }
}

async function listAdminOrders(req, res, next) {
  try {
    const { items, meta } = await orderService.listAdminOnlineOrders(req.query);
    return sendSuccess(res, items, 'Online orders retrieved', 200, meta);
  } catch (err) {
    return next(err);
  }
}

async function updateStatus(req, res, next) {
  try {
    const data = await orderService.updateOrderStatus(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Order status updated');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCatalog,
  register,
  login,
  profile,
  addAddress,
  placeOrder,
  myOrders,
  listAdminOrders,
  updateStatus,
};
