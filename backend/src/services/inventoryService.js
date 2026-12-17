const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { createAuditLog } = require('./auditService');
const { checkAndEmitLowStockAlert } = require('./notificationService');
const { roundMoney } = require('../utils/formatters');

/**
 * Core FEFO allocation helper used by POS Checkout & Online Order fulfillment.
 * Never allocates expired batches or allows negative stock.
 */
async function deductStockFefo(
  tx,
  {
    productId,
    quantity,
    referenceType,
    referenceId,
    userId,
    reason,
    type = 'SALE',
    useReservedFirst = false,
  }
) {
  let remaining = Number(quantity);
  if (remaining <= 0) throw new AppError('Deduction quantity must be positive.', 400);

  const now = new Date();
  const batches = await tx.productBatch.findMany({
    where: {
      productId,
      status: 'ACTIVE',
      availableQty: { gt: 0 },
      OR: [{ expiryDate: null }, { expiryDate: { gt: now } }],
    },
    orderBy: [
      { expiryDate: { sort: 'asc', nulls: 'last' } },
      { createdAt: 'asc' },
    ],
  });

  const allocations = [];

  for (const batch of batches) {
    if (remaining <= 0) break;
    const avail = Number(batch.availableQty);
    const resv = Number(batch.reservedQty);
    const sellable = useReservedFirst ? avail : Math.max(0, avail - resv);
    if (sellable <= 0) continue;

    const take = Math.min(remaining, sellable);
    const nextAvail = Number((avail - take).toFixed(3));
    const nextResv = useReservedFirst ? Math.max(0, Number((resv - take).toFixed(3))) : resv;

    await tx.productBatch.update({
      where: { id: batch.id },
      data: {
        availableQty: nextAvail,
        reservedQty: nextResv,
        status: nextAvail <= 0 ? 'DEPLETED' : 'ACTIVE',
      },
    });

    await tx.inventoryTransaction.create({
      data: {
        productId,
        batchId: batch.id,
        type,
        quantityChange: -take,
        balanceAfter: nextAvail,
        unitCost: batch.costPrice,
        location: batch.location,
        referenceType,
        referenceId,
        reason: reason || `${type} deduction`,
        createdById: userId || null,
      },
    });

    allocations.push({
      batchId: batch.id,
      quantity: take,
      costPrice: Number(batch.costPrice),
    });

    remaining = Number((remaining - take).toFixed(3));
  }

  if (remaining > 0.0001) {
    const product = await tx.product.findUnique({ where: { id: productId }, select: { name: true } });
    throw new AppError(
      `Insufficient non-expired stock for "${product?.name || productId}". Short by ${remaining}.`,
      400
    );
  }

  await checkAndEmitLowStockAlert(productId, tx);
  return allocations;
}

async function restoreStockToBatch(
  tx,
  { productId, batchId, quantity, referenceType, referenceId, userId, reason, type = 'SALE_RETURN' }
) {
  const qty = Number(quantity);
  if (qty <= 0) return;

  let targetBatch = null;
  if (batchId) {
    targetBatch = await tx.productBatch.findUnique({ where: { id: batchId } });
  }
  if (!targetBatch) {
    targetBatch = await tx.productBatch.findFirst({
      where: { productId },
      orderBy: { createdAt: 'desc' },
    });
  }

  if (!targetBatch) {
    const product = await tx.product.findUnique({ where: { id: productId } });
    targetBatch = await tx.productBatch.create({
      data: {
        batchNumber: `RET-${Date.now()}`,
        productId,
        quantityReceived: qty,
        availableQty: qty,
        costPrice: product?.purchasePrice || 0,
        location: 'MAIN_STORE',
        status: 'ACTIVE',
      },
    });
  } else {
    const nextAvail = Number((Number(targetBatch.availableQty) + qty).toFixed(3));
    targetBatch = await tx.productBatch.update({
      where: { id: targetBatch.id },
      data: {
        availableQty: nextAvail,
        status: targetBatch.expiryDate && new Date(targetBatch.expiryDate) <= new Date() ? 'EXPIRED' : 'ACTIVE',
      },
    });
  }

  await tx.inventoryTransaction.create({
    data: {
      productId,
      batchId: targetBatch.id,
      type,
      quantityChange: qty,
      balanceAfter: targetBatch.availableQty,
      unitCost: targetBatch.costPrice,
      location: targetBatch.location,
      referenceType,
      referenceId,
      reason: reason || 'Returned stock restored',
      createdById: userId || null,
    },
  });
}

async function getInventoryOverview(query = {}) {
  const products = await prisma.product.findMany({
    where: query.categoryId ? { categoryId: Number(query.categoryId) } : {},
    include: {
      category: true,
      unit: true,
      batches: {
        where: { status: { not: 'DISCARDED' } },
        orderBy: { expiryDate: 'asc' },
      },
    },
    orderBy: { name: 'asc' },
  });

  const now = new Date();
  let totalCostValuation = 0;
  let totalRetailValuation = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;

  const items = products
    .map((p) => {
      let availableQty = 0;
      let reservedQty = 0;
      let expiredQty = 0;
      let costValue = 0;

      for (const b of p.batches) {
        const av = Number(b.availableQty);
        const rv = Number(b.reservedQty);
        if (b.expiryDate && new Date(b.expiryDate) <= now) {
          expiredQty += av;
        } else if (b.status === 'ACTIVE') {
          const free = Math.max(0, av - rv);
          availableQty += free;
          reservedQty += rv;
          costValue += av * Number(b.costPrice);
        }
      }

      const retailValue = availableQty * Number(p.sellingPrice);
      totalCostValuation += costValue;
      totalRetailValuation += retailValue;

      const isLowStock = availableQty <= Number(p.minStockLevel);
      if (availableQty === 0) outOfStockCount += 1;
      else if (isLowStock) lowStockCount += 1;

      return {
        id: p.id,
        name: p.name,
        sku: p.sku,
        barcode: p.barcode,
        categoryName: p.category?.name,
        unitCode: p.unit?.shortCode,
        position: p.position || null,
        minStockLevel: Number(p.minStockLevel),
        availableQty: Number(availableQty.toFixed(3)),
        reservedQty: Number(reservedQty.toFixed(3)),
        expiredQty: Number(expiredQty.toFixed(3)),
        costValuation: roundMoney(costValue),
        retailValuation: roundMoney(retailValue),
        isLowStock,
        batchesCount: p.batches.filter((b) => Number(b.availableQty) > 0).length,
      };
    })
    .filter((item) => {
      if (query.lowStockOnly === 'true' && !item.isLowStock) return false;
      if (query.search) {
        const q = query.search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.sku.toLowerCase().includes(q) ||
          (item.barcode || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

  return {
    summary: {
      totalProducts: products.length,
      lowStockCount,
      outOfStockCount,
      totalCostValuation: roundMoney(totalCostValuation),
      totalRetailValuation: roundMoney(totalRetailValuation),
    },
    items,
  };
}

async function listInventoryTransactions(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};
  if (query.productId) where.productId = Number(query.productId);
  if (query.type) where.type = query.type;
  if (query.location) where.location = query.location;

  const [total, items] = await Promise.all([
    prisma.inventoryTransaction.count({ where }),
    prisma.inventoryTransaction.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { id: true, name: true, sku: true, unit: { select: { shortCode: true } } } },
        batch: { select: { id: true, batchNumber: true, expiryDate: true } },
        createdBy: { select: { id: true, fullName: true } },
      },
    }),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
}

async function adjustStock(data, userId, ipAddress) {
  const result = await prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({ where: { id: data.productId } });
    if (!product) throw new AppError('Product not found.', 404);

    const isAddition =
      data.type === 'STOCK_IN' || (data.type === 'ADJUSTMENT' && data.direction === 'IN');

    if (isAddition) {
      let batch;
      if (data.batchId) {
        batch = await tx.productBatch.findUnique({ where: { id: data.batchId } });
        if (!batch || batch.productId !== product.id) {
          throw new AppError('Invalid batch selected for this product.', 400);
        }
        const nextAvail = Number((Number(batch.availableQty) + data.quantity).toFixed(3));
        batch = await tx.productBatch.update({
          where: { id: batch.id },
          data: {
            availableQty: nextAvail,
            quantityReceived: Number((Number(batch.quantityReceived) + data.quantity).toFixed(3)),
            status: 'ACTIVE',
          },
        });
      } else {
        const batchNumber =
          data.batchNumber?.trim() || `ADJ-${product.sku}-${Date.now().toString().slice(-6)}`;
        batch = await tx.productBatch.create({
          data: {
            batchNumber,
            productId: product.id,
            mfgDate: data.mfgDate ? new Date(data.mfgDate) : null,
            expiryDate: data.expiryDate ? new Date(data.expiryDate) : null,
            quantityReceived: data.quantity,
            availableQty: data.quantity,
            costPrice: data.unitCost ?? product.purchasePrice,
            location: data.location || 'MAIN_STORE',
            status: 'ACTIVE',
          },
        });
      }

      const txn = await tx.inventoryTransaction.create({
        data: {
          productId: product.id,
          batchId: batch.id,
          type: data.type,
          quantityChange: data.quantity,
          balanceAfter: batch.availableQty,
          unitCost: batch.costPrice,
          location: batch.location,
          referenceType: 'MANUAL_ADJUSTMENT',
          reason: data.reason,
          createdById: userId,
        },
      });

      await createAuditLog(
        {
          userId,
          action: 'STOCK_ADJUST',
          module: 'INVENTORY',
          entityType: 'PRODUCT',
          entityId: product.id,
          summary: `${data.type} +${data.quantity} for ${product.name} (${data.reason})`,
          ipAddress,
        },
        tx
      );

      return { batch, transaction: txn };
    }

    // Deduction: STOCK_OUT, DAMAGE, or ADJUSTMENT OUT
    if (data.batchId) {
      const batch = await tx.productBatch.findUnique({ where: { id: data.batchId } });
      if (!batch || batch.productId !== product.id) {
        throw new AppError('Batch not found for product.', 404);
      }
      const free = Number(batch.availableQty) - Number(batch.reservedQty);
      if (free < data.quantity) {
        throw new AppError(`Batch ${batch.batchNumber} only has ${free} unreserved units.`, 400);
      }
      const nextAvail = Number((Number(batch.availableQty) - data.quantity).toFixed(3));
      const updatedBatch = await tx.productBatch.update({
        where: { id: batch.id },
        data: {
          availableQty: nextAvail,
          status: nextAvail <= 0 ? 'DEPLETED' : batch.status,
        },
      });
      const txn = await tx.inventoryTransaction.create({
        data: {
          productId: product.id,
          batchId: batch.id,
          type: data.type,
          quantityChange: -data.quantity,
          balanceAfter: nextAvail,
          unitCost: batch.costPrice,
          location: batch.location,
          referenceType: 'MANUAL_ADJUSTMENT',
          reason: data.reason,
          createdById: userId,
        },
      });
      await checkAndEmitLowStockAlert(product.id, tx);
      await createAuditLog(
        {
          userId,
          action: 'STOCK_ADJUST',
          module: 'INVENTORY',
          entityType: 'PRODUCT',
          entityId: product.id,
          summary: `${data.type} -${data.quantity} for ${product.name} (${data.reason})`,
          ipAddress,
        },
        tx
      );
      return { batch: updatedBatch, transaction: txn };
    }

    const allocations = await deductStockFefo(tx, {
      productId: product.id,
      quantity: data.quantity,
      referenceType: 'MANUAL_ADJUSTMENT',
      referenceId: null,
      userId,
      reason: data.reason,
      type: data.type,
    });

    await createAuditLog(
      {
        userId,
        action: 'STOCK_ADJUST',
        module: 'INVENTORY',
        entityType: 'PRODUCT',
        entityId: product.id,
        summary: `${data.type} -${data.quantity} for ${product.name} (${data.reason})`,
        ipAddress,
      },
      tx
    );

    return { allocations };
  });

  return result;
}

async function transferStock(data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const sourceBatch = await tx.productBatch.findUnique({
      where: { id: data.batchId },
      include: { product: true },
    });
    if (!sourceBatch || sourceBatch.productId !== data.productId) {
      throw new AppError('Source batch not found.', 404);
    }
    if (sourceBatch.location === data.toLocation) {
      throw new AppError('Destination location must differ from source location.', 400);
    }
    const free = Number(sourceBatch.availableQty) - Number(sourceBatch.reservedQty);
    if (free < data.quantity) {
      throw new AppError(`Insufficient unreserved stock in ${sourceBatch.location}.`, 400);
    }

    const sourceAfter = Number((Number(sourceBatch.availableQty) - data.quantity).toFixed(3));
    await tx.productBatch.update({
      where: { id: sourceBatch.id },
      data: {
        availableQty: sourceAfter,
        status: sourceAfter <= 0 ? 'DEPLETED' : sourceBatch.status,
      },
    });

    await tx.inventoryTransaction.create({
      data: {
        productId: sourceBatch.productId,
        batchId: sourceBatch.id,
        type: 'TRANSFER_OUT',
        quantityChange: -data.quantity,
        balanceAfter: sourceAfter,
        unitCost: sourceBatch.costPrice,
        location: sourceBatch.location,
        referenceType: 'STOCK_TRANSFER',
        reason: data.reason || `Transferred to ${data.toLocation}`,
        createdById: userId,
      },
    });

    let destBatch = await tx.productBatch.findFirst({
      where: {
        productId: sourceBatch.productId,
        batchNumber: sourceBatch.batchNumber,
        location: data.toLocation,
      },
    });

    if (destBatch) {
      const destAfter = Number((Number(destBatch.availableQty) + data.quantity).toFixed(3));
      destBatch = await tx.productBatch.update({
        where: { id: destBatch.id },
        data: {
          availableQty: destAfter,
          quantityReceived: Number((Number(destBatch.quantityReceived) + data.quantity).toFixed(3)),
          status: 'ACTIVE',
        },
      });
    } else {
      destBatch = await tx.productBatch.create({
        data: {
          batchNumber: sourceBatch.batchNumber,
          productId: sourceBatch.productId,
          supplierId: sourceBatch.supplierId,
          mfgDate: sourceBatch.mfgDate,
          expiryDate: sourceBatch.expiryDate,
          quantityReceived: data.quantity,
          availableQty: data.quantity,
          costPrice: sourceBatch.costPrice,
          location: data.toLocation,
          status: 'ACTIVE',
        },
      });
    }

    await tx.inventoryTransaction.create({
      data: {
        productId: sourceBatch.productId,
        batchId: destBatch.id,
        type: 'TRANSFER_IN',
        quantityChange: data.quantity,
        balanceAfter: destBatch.availableQty,
        unitCost: destBatch.costPrice,
        location: data.toLocation,
        referenceType: 'STOCK_TRANSFER',
        reason: data.reason || `Transferred from ${sourceBatch.location}`,
        createdById: userId,
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'STOCK_ADJUST',
        module: 'INVENTORY',
        entityType: 'PRODUCT',
        entityId: sourceBatch.productId,
        summary: `Transferred ${data.quantity} of ${sourceBatch.product.name} (${sourceBatch.location} -> ${data.toLocation})`,
        ipAddress,
      },
      tx
    );

    return { sourceBatchId: sourceBatch.id, destBatchId: destBatch.id };
  });
}

async function reconcileStock(data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const product = await tx.product.findUnique({
      where: { id: data.productId },
      include: { batches: { where: { status: 'ACTIVE' }, orderBy: { expiryDate: 'asc' } } },
    });
    if (!product) throw new AppError('Product not found.', 404);

    let systemQty = 0;
    if (data.batchId) {
      const target = product.batches.find((b) => b.id === data.batchId);
      if (!target) throw new AppError('Active batch not found.', 404);
      systemQty = Number(target.availableQty);
    } else {
      systemQty = product.batches.reduce((sum, b) => sum + Number(b.availableQty), 0);
    }

    const variance = Number((data.physicalQty - systemQty).toFixed(3));
    if (variance === 0) {
      return { variance: 0, message: 'Stock matches physical count.' };
    }

    if (variance > 0) {
      const targetBatch = data.batchId
        ? product.batches.find((b) => b.id === data.batchId)
        : product.batches[0];

      if (targetBatch) {
        const nextAvail = Number((Number(targetBatch.availableQty) + variance).toFixed(3));
        await tx.productBatch.update({
          where: { id: targetBatch.id },
          data: { availableQty: nextAvail },
        });
        await tx.inventoryTransaction.create({
          data: {
            productId: product.id,
            batchId: targetBatch.id,
            type: 'ADJUSTMENT',
            quantityChange: variance,
            balanceAfter: nextAvail,
            unitCost: targetBatch.costPrice,
            location: targetBatch.location,
            referenceType: 'RECONCILIATION',
            reason: `Reconciliation surplus: ${data.reason}`,
            createdById: userId,
          },
        });
      } else {
        const created = await tx.productBatch.create({
          data: {
            batchNumber: `REC-${Date.now().toString().slice(-6)}`,
            productId: product.id,
            quantityReceived: variance,
            availableQty: variance,
            costPrice: product.purchasePrice,
            location: 'MAIN_STORE',
            status: 'ACTIVE',
          },
        });
        await tx.inventoryTransaction.create({
          data: {
            productId: product.id,
            batchId: created.id,
            type: 'ADJUSTMENT',
            quantityChange: variance,
            balanceAfter: variance,
            unitCost: created.costPrice,
            location: 'MAIN_STORE',
            referenceType: 'RECONCILIATION',
            reason: `Reconciliation surplus: ${data.reason}`,
            createdById: userId,
          },
        });
      }
    } else {
      await deductStockFefo(tx, {
        productId: product.id,
        quantity: Math.abs(variance),
        referenceType: 'RECONCILIATION',
        referenceId: null,
        userId,
        reason: `Reconciliation shortage: ${data.reason}`,
        type: 'ADJUSTMENT',
      });
    }

    await createAuditLog(
      {
        userId,
        action: 'STOCK_ADJUST',
        module: 'INVENTORY',
        entityType: 'PRODUCT',
        entityId: product.id,
        summary: `Stock reconciled for ${product.name}: system ${systemQty} vs physical ${data.physicalQty} (variance ${variance})`,
        ipAddress,
      },
      tx
    );

    return { systemQty, physicalQty: data.physicalQty, variance };
  });
}

async function getDiscrepancyReport() {
  return prisma.inventoryTransaction.findMany({
    where: {
      OR: [
        { type: { in: ['DAMAGE', 'EXPIRY_DISCARD', 'ADJUSTMENT'] } },
        { referenceType: 'RECONCILIATION' },
      ],
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      product: { select: { name: true, sku: true } },
      batch: { select: { batchNumber: true } },
      createdBy: { select: { fullName: true } },
    },
  });
}

module.exports = {
  deductStockFefo,
  restoreStockToBatch,
  getInventoryOverview,
  listInventoryTransactions,
  adjustStock,
  transferStock,
  reconcileStock,
  getDiscrepancyReport,
};
