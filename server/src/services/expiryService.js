const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { createAuditLog } = require('./auditService');
const { roundMoney } = require('../utils/formatters');

async function getExpiryDashboard() {
  const now = new Date();
  const in7 = new Date(now.getTime() + 7 * 86400000);
  const in15 = new Date(now.getTime() + 15 * 86400000);
  const in30 = new Date(now.getTime() + 30 * 86400000);

  const batches = await prisma.productBatch.findMany({
    where: {
      expiryDate: { not: null },
      availableQty: { gt: 0 },
      status: { not: 'DISCARDED' },
    },
    orderBy: { expiryDate: 'asc' },
    include: {
      product: {
        select: { id: true, name: true, sku: true, sellingPrice: true, unit: { select: { shortCode: true } } },
      },
      supplier: { select: { id: true, businessName: true } },
    },
  });

  const expired = [];
  const within7Days = [];
  const within15Days = [];
  const within30Days = [];
  const healthy = [];
  let expiredValue = 0;

  for (const b of batches) {
    const exp = new Date(b.expiryDate);
    const daysLeft = Math.ceil((exp.getTime() - now.getTime()) / 86400000);
    const qty = Number(b.availableQty);
    const costVal = roundMoney(qty * Number(b.costPrice));
    const retailVal = roundMoney(qty * Number(b.product.sellingPrice));

    let recommendedDiscountPct = 0;
    if (daysLeft > 0 && daysLeft <= 7) recommendedDiscountPct = 30;
    else if (daysLeft > 7 && daysLeft <= 15) recommendedDiscountPct = 20;
    else if (daysLeft > 15 && daysLeft <= 30) recommendedDiscountPct = 10;

    const item = {
      ...b,
      availableQty: qty,
      quantityReceived: Number(b.quantityReceived),
      costPrice: Number(b.costPrice),
      daysLeft,
      costValue: costVal,
      retailValue: retailVal,
      recommendedDiscountPct,
    };

    if (exp <= now) {
      expired.push(item);
      expiredValue += costVal;
    } else if (exp <= in7) {
      within7Days.push(item);
    } else if (exp <= in15) {
      within15Days.push(item);
    } else if (exp <= in30) {
      within30Days.push(item);
    } else {
      healthy.push(item);
    }
  }

  // Also calculate historical discarded wastage value
  const discardedTxns = await prisma.inventoryTransaction.findMany({
    where: { type: 'EXPIRY_DISCARD' },
    include: { product: { select: { name: true, sku: true } }, batch: { select: { batchNumber: true } } },
    orderBy: { createdAt: 'desc' },
    take: 50,
  });

  const historicalWastageValue = discardedTxns.reduce(
    (sum, t) => sum + Math.abs(Number(t.quantityChange)) * Number(t.unitCost || 0),
    0
  );

  return {
    summary: {
      expiredCount: expired.length,
      within7DaysCount: within7Days.length,
      within15DaysCount: within15Days.length,
      within30DaysCount: within30Days.length,
      activeExpiredStockValue: roundMoney(expiredValue),
      historicalWastageValue: roundMoney(historicalWastageValue),
    },
    expired,
    within7Days,
    within15Days,
    within30Days,
    healthy,
    wastageHistory: discardedTxns,
  };
}

async function listBatches(query = {}) {
  const where = {};
  if (query.productId) where.productId = Number(query.productId);
  if (query.status) where.status = query.status;

  return prisma.productBatch.findMany({
    where,
    orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
    include: {
      product: { select: { id: true, name: true, sku: true, unit: { select: { shortCode: true } } } },
      supplier: { select: { id: true, businessName: true } },
    },
  });
}

async function discardOrReturnBatch(batchId, { action, quantity, reason }, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const batch = await tx.productBatch.findUnique({
      where: { id: Number(batchId) },
      include: { product: true },
    });
    if (!batch) throw new AppError('Batch not found.', 404);

    const avail = Number(batch.availableQty);
    if (avail <= 0) throw new AppError('Batch has no remaining stock.', 400);

    const qty = quantity ? Math.min(Number(quantity), avail) : avail;
    const nextAvail = Number((avail - qty).toFixed(3));
    const txnType = action === 'RETURN_TO_SUPPLIER' ? 'PURCHASE_RETURN' : 'EXPIRY_DISCARD';

    const updated = await tx.productBatch.update({
      where: { id: batch.id },
      data: {
        availableQty: nextAvail,
        status: nextAvail <= 0 ? (action === 'DISCARD' ? 'DISCARDED' : 'DEPLETED') : batch.status,
      },
    });

    await tx.inventoryTransaction.create({
      data: {
        productId: batch.productId,
        batchId: batch.id,
        type: txnType,
        quantityChange: -qty,
        balanceAfter: nextAvail,
        unitCost: batch.costPrice,
        location: batch.location,
        referenceType: 'EXPIRY_ACTION',
        referenceId: batch.id,
        reason,
        createdById: userId,
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'STOCK_ADJUST',
        module: 'EXPIRY',
        entityType: 'PRODUCT_BATCH',
        entityId: batch.id,
        summary: `${action} ${qty} units of ${batch.product.name} (Batch ${batch.batchNumber}): ${reason}`,
        ipAddress,
      },
      tx
    );

    return updated;
  });
}

module.exports = {
  getExpiryDashboard,
  listBatches,
  discardOrReturnBatch,
};
