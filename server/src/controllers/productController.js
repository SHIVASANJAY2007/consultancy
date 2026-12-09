const productService = require('../services/productService');
const { sendSuccess } = require('../utils/apiResponse');

async function listProducts(req, res, next) {
  try {
    const { items, meta } = await productService.listProducts(req.query);
    return sendSuccess(res, items, 'Products retrieved', 200, meta);
  } catch (err) {
    return next(err);
  }
}

async function getProduct(req, res, next) {
  try {
    const data = await productService.getProductById(req.params.id);
    return sendSuccess(res, data, 'Product retrieved');
  } catch (err) {
    return next(err);
  }
}

async function findByBarcode(req, res, next) {
  try {
    const data = await productService.findByBarcodeOrSku(req.params.code);
    return sendSuccess(res, data, 'Product found');
  } catch (err) {
    return next(err);
  }
}

async function generateSku(req, res, next) {
  try {
    const sku = await productService.generateUniqueSku(req.query.categoryId || 1);
    return sendSuccess(res, { sku }, 'SKU generated');
  } catch (err) {
    return next(err);
  }
}

async function createProduct(req, res, next) {
  try {
    const data = await productService.createProduct(req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Product created', 201);
  } catch (err) {
    return next(err);
  }
}

async function updateProduct(req, res, next) {
  try {
    const data = await productService.updateProduct(req.params.id, req.body, req.user.id, req.ip);
    return sendSuccess(res, data, 'Product updated');
  } catch (err) {
    return next(err);
  }
}

async function bulkUpdateProducts(req, res, next) {
  try {
    const data = await productService.bulkUpdateProducts(req.body.items, req.user.id, req.ip);
    return sendSuccess(res, data, `Updated ${data.updatedCount} product(s)`);
  } catch (err) {
    return next(err);
  }
}

async function deleteProduct(req, res, next) {
  try {
    const result = await productService.deleteOrArchiveProduct(req.params.id, req.user.id, req.ip);
    return sendSuccess(res, result, result.archived ? 'Product archived safely' : 'Product deleted');
  } catch (err) {
    return next(err);
  }
}

async function importCsv(req, res, next) {
  try {
    const result = await productService.importProductsCsv(req.body.csvText, req.user.id, req.ip);
    return sendSuccess(res, result, 'CSV import completed');
  } catch (err) {
    return next(err);
  }
}

async function exportCsv(req, res, next) {
  try {
    const csv = await productService.exportProductsCsv();
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="smartmart-products.csv"');
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  listProducts,
  getProduct,
  findByBarcode,
  generateSku,
  createProduct,
  updateProduct,
  bulkUpdateProducts,
  deleteProduct,
  importCsv,
  exportCsv,
};
