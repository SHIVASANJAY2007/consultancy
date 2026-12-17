const { parse } = require('csv-parse/sync');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { createAuditLog } = require('./auditService');

function computeProductStock(batches = []) {
  const now = new Date();
  let availableStock = 0;
  let reservedStock = 0;
  let expiredStock = 0;

  for (const b of batches) {
    if (b.status === 'DISCARDED') continue;
    const avail = Number(b.availableQty || 0);
    const resv = Number(b.reservedQty || 0);
    if (b.expiryDate && new Date(b.expiryDate) <= now) {
      expiredStock += avail;
    } else if (b.status === 'ACTIVE') {
      availableStock += Math.max(0, avail - resv);
      reservedStock += resv;
    }
  }

  return {
    availableStock: Number(availableStock.toFixed(3)),
    reservedStock: Number(reservedStock.toFixed(3)),
    expiredStock: Number(expiredStock.toFixed(3)),
  };
}

async function generateUniqueSku(categoryId) {
  const category = await prisma.category.findUnique({ where: { id: Number(categoryId) } });
  const prefix = (category?.name || 'GEN')
    .replace(/[^a-zA-Z]/g, '')
    .slice(0, 3)
    .toUpperCase()
    .padEnd(3, 'X');

  const count = await prisma.product.count();
  let seq = count + 101;
  let sku = `SM-${prefix}-${String(seq).padStart(4, '0')}`;
  while (await prisma.product.findUnique({ where: { sku } })) {
    seq += 1;
    sku = `SM-${prefix}-${String(seq).padStart(4, '0')}`;
  }
  return sku;
}

async function listProducts(query = {}) {
  const { page, limit, skip, sortBy, sortOrder } = parsePagination(query, {
    sortBy: 'name',
    sortOrder: 'asc',
  });

  const where = {};
  if (query.search) {
    where.OR = [
      { name: { contains: query.search, mode: 'insensitive' } },
      { sku: { contains: query.search, mode: 'insensitive' } },
      { barcode: { contains: query.search, mode: 'insensitive' } },
      { position: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.categoryId) where.categoryId = Number(query.categoryId);
  if (query.brandId) where.brandId = Number(query.brandId);
  if (query.isActive !== undefined && query.isActive !== '') {
    where.isActive = query.isActive === 'true';
  }

  const allowedSort = ['name', 'sku', 'sellingPrice', 'purchasePrice', 'mrp', 'createdAt'];
  const orderField = allowedSort.includes(sortBy) ? sortBy : 'name';

  const [total, rows] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      skip,
      take: limit,
      orderBy: { [orderField]: sortOrder },
      include: {
        category: true,
        brand: true,
        unit: true,
        batches: {
          where: { availableQty: { gt: 0 } },
          orderBy: { expiryDate: 'asc' },
          include: { supplier: { select: { id: true, businessName: true } } },
        },
        supplierProducts: {
          include: { supplier: { select: { id: true, businessName: true, supplierCode: true } } },
        },
      },
    }),
  ]);

  const items = rows.map((p) => {
    const stock = computeProductStock(p.batches);
    const activeExpiries = p.batches
      .filter((b) => b.status === 'ACTIVE' && Number(b.availableQty) > 0 && b.expiryDate)
      .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
    const supMap = new Map();
    (p.supplierProducts || []).forEach((sp) => {
      if (sp.supplier) supMap.set(sp.supplier.id, sp.supplier);
    });
    (p.batches || []).forEach((b) => {
      if (b.supplier) supMap.set(b.supplier.id, b.supplier);
    });
    return {
      ...p,
      purchasePrice: Number(p.purchasePrice),
      sellingPrice: Number(p.sellingPrice),
      mrp: Number(p.mrp),
      taxRate: Number(p.taxRate),
      minStockLevel: Number(p.minStockLevel),
      ...stock,
      nearestExpiryDate: activeExpiries[0]?.expiryDate || null,
      suppliers: Array.from(supMap.values()),
      isLowStock: stock.availableStock <= Number(p.minStockLevel),
    };
  });

  return { items, meta: buildPaginationMeta(total, page, limit) };
}

async function getProductById(id) {
  const product = await prisma.product.findUnique({
    where: { id: Number(id) },
    include: {
      category: true,
      brand: true,
      unit: true,
      supplierProducts: {
        include: { supplier: { select: { id: true, businessName: true, supplierCode: true, phone: true } } },
      },
      batches: {
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
        include: { supplier: { select: { id: true, businessName: true } } },
      },
      inventoryTransactions: {
        take: 50,
        orderBy: { createdAt: 'desc' },
        include: {
          batch: { select: { batchNumber: true } },
          createdBy: { select: { fullName: true } },
        },
      },
    },
  });

  if (!product) throw new AppError('Product not found.', 404);

  const stock = computeProductStock(product.batches);
  return {
    ...product,
    purchasePrice: Number(product.purchasePrice),
    sellingPrice: Number(product.sellingPrice),
    mrp: Number(product.mrp),
    taxRate: Number(product.taxRate),
    minStockLevel: Number(product.minStockLevel),
    ...stock,
    isLowStock: stock.availableStock <= Number(product.minStockLevel),
  };
}

async function findByBarcodeOrSku(code) {
  const clean = String(code || '').trim();
  if (!clean) throw new AppError('Barcode or SKU is required.', 400);

  const product = await prisma.product.findFirst({
    where: {
      isActive: true,
      OR: [{ barcode: clean }, { sku: { equals: clean, mode: 'insensitive' } }],
    },
    include: {
      category: true,
      brand: true,
      unit: true,
      supplierProducts: {
        include: { supplier: { select: { id: true, businessName: true, supplierCode: true, phone: true } } },
      },
      batches: {
        where: { status: 'ACTIVE', availableQty: { gt: 0 } },
        orderBy: { expiryDate: 'asc' },
      },
    },
  });

  if (!product) throw new AppError(`No active product found for code "${clean}".`, 404);

  const stock = computeProductStock(product.batches);
  return {
    ...product,
    purchasePrice: Number(product.purchasePrice),
    sellingPrice: Number(product.sellingPrice),
    mrp: Number(product.mrp),
    taxRate: Number(product.taxRate),
    minStockLevel: Number(product.minStockLevel),
    ...stock,
  };
}

async function createProduct(data, userId, ipAddress) {
  if (data.barcode) {
    const dupBarcode = await prisma.product.findUnique({ where: { barcode: data.barcode } });
    if (dupBarcode) throw new AppError(`Barcode "${data.barcode}" is already registered to ${dupBarcode.name}.`, 409);
  }

  const sku = data.sku?.trim() || (await generateUniqueSku(data.categoryId));
  const dupSku = await prisma.product.findUnique({ where: { sku } });
  if (dupSku) throw new AppError(`SKU "${sku}" already exists.`, 409);

  if (Number(data.sellingPrice) > Number(data.mrp)) {
    throw new AppError('Selling price cannot exceed MRP.', 400);
  }

  const product = await prisma.$transaction(async (tx) => {
    const created = await tx.product.create({
      data: {
        name: data.name.trim(),
        sku,
        barcode: data.barcode || null,
        categoryId: data.categoryId,
        brandId: data.brandId || null,
        unitId: data.unitId,
        description: data.description || null,
        purchasePrice: data.purchasePrice,
        sellingPrice: data.sellingPrice,
        mrp: data.mrp,
        taxRate: data.taxRate ?? 0,
        hsnCode: data.hsnCode || null,
        position: data.position || null,
        minStockLevel: data.minStockLevel ?? 10,
        imageUrl: data.imageUrl || null,
        trackExpiry: data.trackExpiry ?? true,
        isActive: data.isActive ?? true,
      },
      include: { category: true, brand: true, unit: true },
    });

    if (data.supplierId) {
      await tx.supplierProduct.upsert({
        where: { supplierId_productId: { supplierId: Number(data.supplierId), productId: created.id } },
        update: {},
        create: {
          supplierId: Number(data.supplierId),
          productId: created.id,
          supplyPrice: data.purchasePrice,
          isPreferred: true,
        },
      });
    }

    const initQty = Number(data.initialStock || 0);
    if (initQty > 0) {
      const batchNo = data.batchNumber?.trim() || `B-${created.sku.slice(-4)}-01`;
      const batch = await tx.productBatch.create({
        data: {
          batchNumber: batchNo,
          productId: created.id,
          supplierId: data.supplierId ? Number(data.supplierId) : null,
          mfgDate: new Date(),
          expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
          quantityReceived: initQty,
          availableQty: initQty,
          reservedQty: 0,
          costPrice: data.purchasePrice,
          location: 'MAIN_STORE',
          status: 'ACTIVE',
        },
      });
      await tx.inventoryTransaction.create({
        data: {
          productId: created.id,
          batchId: batch.id,
          type: 'STOCK_IN',
          quantityChange: initQty,
          balanceAfter: initQty,
          unitCost: data.purchasePrice,
          location: 'MAIN_STORE',
          referenceType: 'OPENING_STOCK',
          reason: 'Initial stock on product creation',
          createdById: userId,
        },
      });
    }

    return created;
  });

  await createAuditLog({
    userId,
    action: 'CREATE',
    module: 'PRODUCTS',
    entityType: 'PRODUCT',
    entityId: product.id,
    summary: `Created product ${product.name} (${product.sku})`,
    ipAddress,
  });

  const initQty = Number(data.initialStock || 0);
  return {
    ...product,
    availableStock: initQty,
    reservedStock: 0,
    expiredStock: 0,
    nearestExpiryDate: data.expiryDate || null,
    isLowStock: initQty <= Number(product.minStockLevel),
  };
}

async function updateProduct(id, data, userId, ipAddress) {
  const productId = Number(id);
  const existing = await prisma.product.findUnique({ where: { id: productId } });
  if (!existing) throw new AppError('Product not found.', 404);

  if (data.barcode && data.barcode !== existing.barcode) {
    const dupBarcode = await prisma.product.findUnique({ where: { barcode: data.barcode } });
    if (dupBarcode) throw new AppError(`Barcode "${data.barcode}" already belongs to another product.`, 409);
  }

  const nextSelling = data.sellingPrice !== undefined ? Number(data.sellingPrice) : Number(existing.sellingPrice);
  const nextMrp = data.mrp !== undefined ? Number(data.mrp) : Number(existing.mrp);
  if (nextSelling > nextMrp) {
    throw new AppError('Selling price cannot exceed MRP.', 400);
  }

  const { stockQuantity, expiryDate, supplierId, initialStock, batchNumber, ...productFields } = data;
  const updated = await prisma.product.update({
    where: { id: productId },
    data: {
      ...productFields,
      name: productFields.name ? productFields.name.trim() : existing.name,
    },
    include: { category: true, brand: true, unit: true },
  });

  if (supplierId) {
    await prisma.supplierProduct.upsert({
      where: { supplierId_productId: { supplierId: Number(supplierId), productId } },
      update: {},
      create: {
        supplierId: Number(supplierId),
        productId,
        supplyPrice: updated.purchasePrice,
        isPreferred: true,
      },
    });
  }

  if (stockQuantity !== undefined || expiryDate !== undefined) {
    const now = new Date();
    const batches = await prisma.productBatch.findMany({
      where: {
        productId,
        status: 'ACTIVE',
        OR: [{ expiryDate: null }, { expiryDate: { gt: now } }],
      },
      orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
    });
    if (stockQuantity !== undefined) {
      const target = Math.max(0, Number(stockQuantity));
      const curr = batches.reduce((s, b) => s + Number(b.availableQty), 0);
      const diff = Number((target - curr).toFixed(3));
      if (diff > 0) {
        if (batches.length > 0) {
          await prisma.productBatch.update({
            where: { id: batches[0].id },
            data: {
              availableQty: Number((Number(batches[0].availableQty) + diff).toFixed(3)),
              quantityReceived: Number((Number(batches[0].quantityReceived) + diff).toFixed(3)),
              ...(expiryDate !== undefined ? { expiryDate: expiryDate ? new Date(expiryDate) : null } : {}),
            },
          });
        } else {
          await prisma.productBatch.create({
            data: {
              batchNumber: `B-${updated.sku.slice(-4)}-${Date.now().toString().slice(-3)}`,
              productId,
              supplierId: supplierId ? Number(supplierId) : null,
              mfgDate: now,
              expiryDate: expiryDate ? new Date(expiryDate) : null,
              quantityReceived: diff,
              availableQty: diff,
              costPrice: updated.purchasePrice,
              location: 'MAIN_STORE',
              status: 'ACTIVE',
            },
          });
        }
      } else if (diff < 0) {
        let rem = Math.abs(diff);
        for (const b of batches) {
          if (rem <= 0) break;
          const take = Math.min(rem, Number(b.availableQty));
          await prisma.productBatch.update({
            where: { id: b.id },
            data: { availableQty: Number((Number(b.availableQty) - take).toFixed(3)) },
          });
          rem = Number((rem - take).toFixed(3));
        }
      }
    } else if (expiryDate !== undefined && batches.length > 0) {
      await prisma.productBatch.update({
        where: { id: batches[0].id },
        data: { expiryDate: expiryDate ? new Date(expiryDate) : null },
      });
    }
  }

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'PRODUCTS',
    entityType: 'PRODUCT',
    entityId: updated.id,
    summary: `Updated product ${updated.name} (${updated.sku})`,
    ipAddress,
  });

  return updated;
}

async function bulkUpdateProducts(items, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const updatedProducts = [];

    for (const item of items) {
      const existing = await tx.product.findUnique({ where: { id: Number(item.productId) } });
      if (!existing) {
        throw new AppError(`Product #${item.productId} not found.`, 404);
      }

      const nextSelling =
        item.sellingPrice !== undefined ? Number(item.sellingPrice) : Number(existing.sellingPrice);
      const nextMrp = item.mrp !== undefined ? Number(item.mrp) : Number(existing.mrp);
      if (nextSelling > nextMrp) {
        throw new AppError(`Selling price cannot exceed MRP for ${existing.name}.`, 400);
      }

      const data = {};
      if (item.sellingPrice !== undefined) data.sellingPrice = nextSelling;
      if (item.mrp !== undefined) data.mrp = nextMrp;
      if (item.minStockLevel !== undefined) data.minStockLevel = Number(item.minStockLevel);

      if (Object.keys(data).length > 0) {
        const updated = await tx.product.update({
          where: { id: existing.id },
          data,
        });
        updatedProducts.push(updated);
      }
    }

    await createAuditLog(
      {
        userId,
        action: 'BULK_UPDATE',
        module: 'PRODUCTS',
        entityType: 'PRODUCT',
        entityId: null,
        summary: `Bulk updated pricing/thresholds for ${updatedProducts.length} product(s)`,
        ipAddress,
      },
      tx
    );

    return { updatedCount: updatedProducts.length };
  });
}

async function deleteOrArchiveProduct(id, userId, ipAddress) {
  const productId = Number(id);
  const product = await prisma.product.findUnique({
    where: { id: productId },
    include: {
      _count: {
        select: { saleItems: true, purchaseOrderItems: true, inventoryTransactions: true },
      },
    },
  });
  if (!product) throw new AppError('Product not found.', 404);

  const hasHistory =
    product._count.saleItems > 0 ||
    product._count.purchaseOrderItems > 0 ||
    product._count.inventoryTransactions > 0;

  if (hasHistory) {
    const archived = await prisma.product.update({
      where: { id: productId },
      data: { isActive: false },
    });
    await createAuditLog({
      userId,
      action: 'UPDATE',
      module: 'PRODUCTS',
      entityType: 'PRODUCT',
      entityId: productId,
      summary: `Archived product ${product.name} (has transaction history)`,
      ipAddress,
    });
    return { archived: true, deleted: false, product: archived };
  }

  await prisma.product.delete({ where: { id: productId } });
  await createAuditLog({
    userId,
    action: 'DELETE',
    module: 'PRODUCTS',
    entityType: 'PRODUCT',
    entityId: productId,
    summary: `Deleted product ${product.name}`,
    ipAddress,
  });
  return { archived: false, deleted: true };
}

async function importProductsCsv(csvText, userId, ipAddress) {
  if (!csvText || !csvText.trim()) {
    throw new AppError('CSV content is empty.', 400);
  }

  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });

  if (!records.length) {
    throw new AppError('No product rows found in CSV.', 400);
  }

  const [categories, brands, units] = await Promise.all([
    prisma.category.findMany(),
    prisma.brand.findMany(),
    prisma.unit.findMany(),
  ]);

  const catMap = new Map(categories.map((c) => [c.name.toLowerCase(), c]));
  const brandMap = new Map(brands.map((b) => [b.name.toLowerCase(), b]));
  const unitMap = new Map(units.map((u) => [u.name.toLowerCase(), u]));
  units.forEach((u) => unitMap.set(u.shortCode.toLowerCase(), u));

  const created = [];
  const errors = [];

  for (let i = 0; i < records.length; i += 1) {
    const row = records[i];
    const rowNum = i + 2;
    try {
      const name = row.name || row.Name;
      const catName = (row.category || row.Category || 'Rice and Grains').toLowerCase();
      const unitName = (row.unit || row.Unit || 'pcs').toLowerCase();
      const brandName = (row.brand || row.Brand || '').toLowerCase();

      if (!name) throw new Error('Missing product name');

      let category = catMap.get(catName);
      if (!category) {
        category = await prisma.category.create({
          data: {
            name: row.category || row.Category,
            slug: `${catName.replace(/[^a-z0-9]+/g, '-')}-${Date.now()}`,
          },
        });
        catMap.set(catName, category);
      }

      let brand = brandName ? brandMap.get(brandName) : null;
      if (brandName && !brand) {
        brand = await prisma.brand.create({ data: { name: row.brand || row.Brand } });
        brandMap.set(brandName, brand);
      }

      const unit = unitMap.get(unitName) || units[0];
      const purchasePrice = Number(row.purchasePrice || row.purchase_price || 0);
      const sellingPrice = Number(row.sellingPrice || row.selling_price || 0);
      const mrp = Number(row.mrp || row.MRP || sellingPrice);
      const taxRate = Number(row.taxRate || row.gst || 0);
      const minStockLevel = Number(row.minStockLevel || row.min_stock || 10);
      const barcode = row.barcode || row.Barcode || null;
      const positionRaw = row.position || row.Position || '';
      const position = String(positionRaw).trim() || null;

      if (sellingPrice <= 0 || sellingPrice > mrp) {
        throw new Error('Invalid sellingPrice/mrp');
      }

      const sku = row.sku || row.SKU || (await generateUniqueSku(category.id));

      const prod = await prisma.product.create({
        data: {
          name,
          sku,
          barcode: barcode || null,
          categoryId: category.id,
          brandId: brand?.id || null,
          unitId: unit.id,
          purchasePrice,
          sellingPrice,
          mrp,
          taxRate,
          position,
          minStockLevel,
        },
      });
      created.push(prod);
    } catch (err) {
      errors.push({ row: rowNum, name: row.name || '-', error: err.message });
    }
  }

  await createAuditLog({
    userId,
    action: 'CREATE',
    module: 'PRODUCTS',
    summary: `Imported ${created.length} products via CSV (${errors.length} failed)`,
    ipAddress,
  });

  return { importedCount: created.length, failedCount: errors.length, errors };
}

async function exportProductsCsv() {
  const products = await prisma.product.findMany({
    orderBy: { id: 'asc' },
    include: { category: true, brand: true, unit: true, batches: true },
  });

  const header = [
    'id',
    'sku',
    'barcode',
    'name',
    'category',
    'brand',
    'unit',
    'purchasePrice',
    'sellingPrice',
    'mrp',
    'taxRate',
    'position',
    'minStockLevel',
    'availableStock',
    'isActive',
  ].join(',');

  const lines = products.map((p) => {
    const stock = computeProductStock(p.batches);
    const vals = [
      p.id,
      p.sku,
      p.barcode || '',
      `"${String(p.name).replace(/"/g, '""')}"`,
      `"${p.category?.name || ''}"`,
      `"${p.brand?.name || ''}"`,
      p.unit?.shortCode || '',
      Number(p.purchasePrice),
      Number(p.sellingPrice),
      Number(p.mrp),
      Number(p.taxRate),
      `"${String(p.position || '').replace(/"/g, '""')}"`,
      Number(p.minStockLevel),
      stock.availableStock,
      p.isActive,
    ];
    return vals.join(',');
  });

  return [header, ...lines].join('\n');
}

module.exports = {
  computeProductStock,
  generateUniqueSku,
  listProducts,
  getProductById,
  findByBarcodeOrSku,
  createProduct,
  updateProduct,
  bulkUpdateProducts,
  deleteOrArchiveProduct,
  importProductsCsv,
  exportProductsCsv,
};
