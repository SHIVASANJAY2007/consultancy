const express = require('express');
const categoryController = require('../controllers/categoryController');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { categorySchema, brandSchema } = require('../validators/catalogValidator');

const router = express.Router();

router.use(authenticate);

router.get('/', authorize('products.view'), categoryController.listCategories);
router.post('/', authorize('categories.write'), validate(categorySchema), categoryController.createCategory);
router.put('/:id', authorize('categories.write'), validate(categorySchema), categoryController.updateCategory);
router.delete('/:id', authorize('categories.write'), categoryController.deleteCategory);

router.get('/brands/all', authorize('products.view'), categoryController.listBrands);
router.post('/brands', authorize('categories.write'), validate(brandSchema), categoryController.createBrand);
router.get('/units/all', authorize('products.view'), categoryController.listUnits);

module.exports = router;
