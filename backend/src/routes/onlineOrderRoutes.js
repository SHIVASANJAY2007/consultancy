const express = require('express');
const orderController = require('../controllers/orderController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { updateOrderStatusSchema } = require('../validators/orderValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('orders.view'), orderController.listAdminOrders);
router.patch('/:id/status', authorize('orders.manage'), validate(updateOrderStatusSchema), orderController.updateStatus);

module.exports = router;
