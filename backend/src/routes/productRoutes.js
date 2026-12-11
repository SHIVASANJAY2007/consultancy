const express = require('express');
const productController = require('../controllers/productController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { createProductSchema, updateProductSchema, bulkPriceUpdateSchema } = require('../validators/catalogValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('products.view', 'pos.access'), productController.listProducts);
router.get('/generate-sku', authorize('products.write'), productController.generateSku);
router.get('/export/csv', authorize('products.view'), productController.exportCsv);
router.post('/import/csv', authorize('products.write'), productController.importCsv);
router.post('/bulk-price', authorize('products.write'), validate(bulkPriceUpdateSchema), productController.bulkUpdateProducts);
router.get('/lookup/:code', authorize('products.view', 'pos.access'), productController.findByBarcode);
router.get('/:id', authorize('products.view', 'pos.access'), productController.getProduct);
router.post('/', authorize('products.write'), validate(createProductSchema), productController.createProduct);
router.put('/:id', authorize('products.write'), validate(updateProductSchema), productController.updateProduct);
router.delete('/:id', authorize('products.write'), productController.deleteProduct);

module.exports = router;
