const express = require('express');
const posController = require('../controllers/posController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { checkoutSchema, cancelSaleSchema, returnSaleSchema } = require('../validators/posValidator');

const router = express.Router();

router.use(authenticate);

router.post('/checkout', authorize('pos.access'), validate(checkoutSchema), posController.checkout);
router.get('/sales', authorize('sales.view', 'pos.access'), posController.listSales);
router.get('/sales/:id', authorize('sales.view', 'pos.access'), posController.getSale);
router.get('/sales/:id/pdf', authorize('sales.view', 'pos.access'), posController.downloadInvoicePdf);
router.post('/sales/:id/cancel', authorize('sales.cancel'), validate(cancelSaleSchema), posController.cancelSale);
router.post('/sales/:id/returns', authorize('sales.return'), validate(returnSaleSchema), posController.returnSale);

module.exports = router;
