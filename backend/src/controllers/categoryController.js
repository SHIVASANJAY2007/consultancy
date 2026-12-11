const categoryService = require('../services/categoryService');
const { sendSuccess } = require('../utils/apiResponse');

async function listCategories(req, res, next) {
  try {
    const data = await categoryService.listCategories(req.query);
    return sendSuccess(res, data, 'Categories retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createCategory(req, res, next) {
  try {
    const data = await categoryService.createCategory(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Category created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateCategory(req, res, next) {
  try {
    const data = await categoryService.updateCategory(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Category updated');
  } catch (err) {
    return next(err);
  }
}

async function deleteCategory(req, res, next) {
  try {
    const data = await categoryService.deleteCategory(req.params.id, req.user.id, req.ip);
    return sendSuccess(res, data, 'Category deleted');
  } catch (err) {
    return next(err);
  }
}

async function listBrands(req, res, next) {
  try {
    const data = await categoryService.listBrands();
    return sendSuccess(res, data, 'Brands retrieved');
  } catch (err) {
    return next(err);
  }
}

async function createBrand(req, res, next) {
  try {
    const data = await categoryService.createBrand(req.body);
    return sendSuccess(res, data, 'Brand created', 201);
  } catch (err) {
    return next(err);
  }
}

async function listUnits(req, res, next) {
  try {
    const data = await categoryService.listUnits();
    return sendSuccess(res, data, 'Units retrieved');
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listBrands,
  createBrand,
  listUnits,
};
