const express = require('express');
const expiryController = require('../controllers/expiryController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { discardBatchSchema } = require('../validators/inventoryValidator');

const router = express.Router();

router.use(authenticate);

router.get('/dashboard', authorize('inventory.view', 'expiry.manage'), expiryController.getDashboard);
router.get('/batches', authorize('inventory.view', 'expiry.manage'), expiryController.listBatches);
router.post('/batches/:id/dispose', authorize('expiry.manage'), validate(discardBatchSchema), expiryController.discardBatch);

module.exports = router;
