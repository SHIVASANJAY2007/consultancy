const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticateCustomer } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  customerRegisterSchema,
  customerLoginSchema,
  addressSchema,
  placeOnlineOrderSchema,
} = require('../validators/orderValidator');

const router = express.Router();

router.get('/catalog', orderController.getCatalog);
router.post('/register', validate(customerRegisterSchema), orderController.register);
router.post('/login', validate(customerLoginSchema), orderController.login);

router.get('/me', authenticateCustomer, orderController.profile);
router.post('/addresses', authenticateCustomer, validate(addressSchema), orderController.addAddress);
router.post('/orders', authenticateCustomer, validate(placeOnlineOrderSchema), orderController.placeOrder);
router.get('/orders', authenticateCustomer, orderController.myOrders);

module.exports = router;
