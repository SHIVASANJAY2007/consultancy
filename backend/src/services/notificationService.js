const prisma = require('../config/db');

function defaultSubtasksFor(category) {
  if (category === 'LOW_STOCK') {
    return [
      { id: 'st-1', text: 'Verify physical shelf stock', done: false },
      { id: 'st-2', text: 'Place restock order with supplier', done: false },
    ];
  }
  if (category === 'EXPIRY') {
    return [
      { id: 'st-1', text: 'Inspect batch on shelf and isolate affected units', done: false },
      { id: 'st-2', text: 'Apply clearance discount or discard expired stock', done: false },
    ];
  }
  if (category === 'BILL') {
    return [
      { id: 'st-1', text: 'Confirm payment received & stock deducted', done: true },
      { id: 'st-2', text: 'Download or share customer GST bill PDF', done: false },
    ];
  }
  if (category === 'ONLINE_ORDER') {
    return [
      { id: 'st-1', text: 'Confirm ordered items & available stock', done: false },
      { id: 'st-2', text: 'Generate bill and dispatch order', done: false },
    ];
  }
  return [{ id: 'st-1', text: 'Review alert and take action', done: false }];
}

async function createNotification(
  { category, severity = 'INFO', title, message, entityType = null, entityId = null, subtasks = null, metadata = null },
  tx = prisma
) {
  // Avoid spamming identical unread notification for the same entity
  if (entityType && entityId && category !== 'BILL') {
    const existing = await tx.notification.findFirst({
      where: {
        category,
        entityType,
        entityId,
        isRead: false,
      },
    });
    if (existing) {
      return tx.notification.update({
        where: { id: existing.id },
        data: { title, message, severity, ...(metadata ? { metadata } : {}) },
      });
    }
  }

  return tx.notification.create({
    data: {
      category,
      severity,
      title,
      message,
      entityType,
      entityId,
      subtasks: subtasks || defaultSubtasksFor(category),
      metadata,
    },
  });
}

async function checkAndEmitLowStockAlert(productId, tx = prisma) {
  const product = await tx.product.findUnique({
    where: { id: productId },
    include: {
      batches: {
        where: {
          status: 'ACTIVE',
          availableQty: { gt: 0 },
          OR: [{ expiryDate: null }, { expiryDate: { gt: new Date() } }],
        },
      },
    },
  });

  if (!product) return null;

  const totalAvailable = product.batches.reduce(
    (sum, b) => sum + Math.max(0, Number(b.availableQty) - Number(b.reservedQty)),
    0
  );

  if (totalAvailable <= Number(product.minStockLevel)) {
    return createNotification(
      {
        category: 'LOW_STOCK',
        severity: totalAvailable === 0 ? 'CRITICAL' : 'WARNING',
        title: totalAvailable === 0 ? `Out of stock: ${product.name}` : `Low stock: ${product.name}`,
        message: `${product.name} (${product.sku}) has ${totalAvailable} remaining (min level: ${Number(product.minStockLevel)}).`,
        entityType: 'PRODUCT',
        entityId: product.id,
      },
      tx
    );
  }
  return null;
}

module.exports = {
  createNotification,
  checkAndEmitLowStockAlert,
};
