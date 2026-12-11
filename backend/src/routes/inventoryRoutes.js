const express = require('express');
const inventoryController = require('../controllers/inventoryController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const {
  stockAdjustmentSchema,
  stockTransferSchema,
  stockReconciliationSchema,
} = require('../validators/inventoryValidator');

const router = express.Router();

router.use(authenticate);

router.get('/overview', authorize('inventory.view'), inventoryController.getOverview);
router.get('/transactions', authorize('inventory.view'), inventoryController.listTransactions);
router.get('/discrepancies', authorize('inventory.view'), inventoryController.discrepancyReport);
router.post('/adjust', authorize('inventory.adjust'), validate(stockAdjustmentSchema), inventoryController.adjustStock);
router.post('/transfer', authorize('inventory.adjust'), validate(stockTransferSchema), inventoryController.transferStock);
router.post('/reconcile', authorize('inventory.adjust'), validate(stockReconciliationSchema), inventoryController.reconcileStock);

module.exports = router;
