const prisma = require('../config/db');

async function createNotification(
  { category, severity = 'INFO', title, message, entityType = null, entityId = null },
  tx = prisma
) {
  // Avoid spamming identical unread notification for the same entity
  if (entityType && entityId) {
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
        data: { title, message, severity },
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
