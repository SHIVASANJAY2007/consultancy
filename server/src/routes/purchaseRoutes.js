const express = require('express');
const purchaseController = require('../controllers/purchaseController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  createPurchaseOrderSchema,
  updateTrackingStatusSchema,
  receiveGoodsSchema,
  purchaseReturnSchema,
} = require('../validators/purchaseValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('purchases.view'), purchaseController.listOrders);
router.get('/:id', authorize('purchases.view'), purchaseController.getOrder);
router.get('/:id/pdf', authorize('purchases.view'), purchaseController.downloadPoPdf);
router.post('/', authorize('purchases.write'), validate(createPurchaseOrderSchema), purchaseController.createOrder);
router.patch('/:id/tracking', authorize('purchases.write'), validate(updateTrackingStatusSchema), purchaseController.updateTrackingStatus);
router.post('/:id/approve', authorize('purchases.approve'), purchaseController.approveOrder);
router.post('/:id/receive', authorize('purchases.write'), validate(receiveGoodsSchema), purchaseController.receiveGoods);
router.post('/:id/cancel', authorize('purchases.approve'), purchaseController.cancelOrder);
router.post('/returns', authorize('purchases.write'), validate(purchaseReturnSchema), purchaseController.createReturn);

module.exports = router;
