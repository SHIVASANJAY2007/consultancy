const express = require('express');
const pickingController = require('../controllers/pickingController');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

router.get('/sessions', authorize('pos.access', 'sales.view', 'inventory.view'), pickingController.listSessions);
router.get('/sessions/:id', authorize('pos.access', 'sales.view', 'inventory.view'), pickingController.getSession);
router.get('/by-sale/:saleId', authorize('pos.access', 'sales.view', 'inventory.view'), pickingController.getBySale);
router.post('/sessions/from-sale/:saleId', authorize('pos.access', 'sales.view', 'inventory.view'), pickingController.createFromSale);
router.patch('/sessions/:id', authorize('pos.access', 'sales.view', 'inventory.view'), pickingController.updateSession);
router.patch('/sessions/:id/items/:productId', authorize('pos.access', 'sales.view', 'inventory.view'), pickingController.updateItem);

module.exports = router;
