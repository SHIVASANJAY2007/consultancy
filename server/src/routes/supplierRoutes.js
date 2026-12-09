const express = require('express');
const supplierController = require('../controllers/supplierController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { supplierSchema, supplierPaymentSchema, supplierProductSchema } = require('../validators/purchaseValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('suppliers.view'), supplierController.listSuppliers);
router.get('/:id', authorize('suppliers.view'), supplierController.getSupplier);
router.post('/', authorize('suppliers.write'), validate(supplierSchema), supplierController.createSupplier);
router.put('/:id', authorize('suppliers.write'), validate(supplierSchema), supplierController.updateSupplier);
router.post('/:id/products', authorize('suppliers.write'), validate(supplierProductSchema), supplierController.addProduct);
router.delete('/:id/products/:productId', authorize('suppliers.write'), supplierController.removeProduct);
router.post('/payments', authorize('suppliers.write'), validate(supplierPaymentSchema), supplierController.recordPayment);

module.exports = router;
