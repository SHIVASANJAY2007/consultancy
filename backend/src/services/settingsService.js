const prisma = require('../config/db');
const { createAuditLog } = require('./auditService');

async function getSettings() {
  let settings = await prisma.storeSettings.findUnique({ where: { id: 1 } });
  if (!settings) {
    settings = await prisma.storeSettings.create({ data: { id: 1 } });
  }
  return settings;
}

async function updateSettings(data, userId, ipAddress) {
  const existing = await getSettings();
  const updated = await prisma.storeSettings.update({
    where: { id: existing.id },
    data: {
      storeName: data.storeName ?? existing.storeName,
      tagline: data.tagline ?? existing.tagline,
      logoUrl: data.logoUrl !== undefined ? data.logoUrl : existing.logoUrl,
      address: data.address ?? existing.address,
      phone: data.phone ?? existing.phone,
      email: data.email ?? existing.email,
      gstin: data.gstin ?? existing.gstin,
      invoicePrefix: data.invoicePrefix ?? existing.invoicePrefix,
      nextInvoiceNumber: data.nextInvoiceNumber ? Number(data.nextInvoiceNumber) : existing.nextInvoiceNumber,
      operatingHours: data.operatingHours ?? existing.operatingHours,
      defaultTaxRates: data.defaultTaxRates ?? existing.defaultTaxRates,
      loyaltyPointsPer100: data.loyaltyPointsPer100 !== undefined ? Number(data.loyaltyPointsPer100) : existing.loyaltyPointsPer100,
      loyaltyPointValueInr: data.loyaltyPointValueInr !== undefined ? Number(data.loyaltyPointValueInr) : existing.loyaltyPointValueInr,
      loyaltyMinRedeemPoints: data.loyaltyMinRedeemPoints !== undefined ? Number(data.loyaltyMinRedeemPoints) : existing.loyaltyMinRedeemPoints,
      silverTierPoints: data.silverTierPoints !== undefined ? Number(data.silverTierPoints) : existing.silverTierPoints,
      goldTierPoints: data.goldTierPoints !== undefined ? Number(data.goldTierPoints) : existing.goldTierPoints,
      platinumTierPoints: data.platinumTierPoints !== undefined ? Number(data.platinumTierPoints) : existing.platinumTierPoints,
      lowStockDefault: data.lowStockDefault !== undefined ? Number(data.lowStockDefault) : existing.lowStockDefault,
      expiryAlertDays: data.expiryAlertDays !== undefined ? Number(data.expiryAlertDays) : existing.expiryAlertDays,
      deliveryFee: data.deliveryFee !== undefined ? Number(data.deliveryFee) : existing.deliveryFee,
      freeDeliveryThreshold: data.freeDeliveryThreshold !== undefined ? Number(data.freeDeliveryThreshold) : existing.freeDeliveryThreshold,
      notificationPrefs: data.notificationPrefs ?? existing.notificationPrefs,
    },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'SETTINGS',
    entityType: 'STORE_SETTINGS',
    entityId: 1,
    summary: 'Updated store configuration settings',
    ipAddress,
  });

  return updated;
}

async function globalSearch(q) {
  const query = String(q || '').trim();
  if (!query) return { products: [], customers: [], suppliers: [], sales: [], purchaseOrders: [], onlineOrders: [] };

  const [products, customers, suppliers, sales, purchaseOrders, onlineOrders] = await Promise.all([
    prisma.product.findMany({
      where: {
        OR: [
          { name: { contains: query, mode: 'insensitive' } },
          { sku: { contains: query, mode: 'insensitive' } },
          { barcode: { contains: query, mode: 'insensitive' } },
        ],
      },
      take: 6,
      select: { id: true, name: true, sku: true, barcode: true, sellingPrice: true },
    }),
    prisma.customer.findMany({
      where: {
        OR: [
          { fullName: { contains: query, mode: 'insensitive' } },
          { phone: { contains: query, mode: 'insensitive' } },
          { customerCode: { contains: query, mode: 'insensitive' } },
        ],
      },
      take: 6,
      select: { id: true, fullName: true, phone: true, customerCode: true },
    }),
    prisma.supplier.findMany({
      where: {
        OR: [
          { businessName: { contains: query, mode: 'insensitive' } },
          { supplierCode: { contains: query, mode: 'insensitive' } },
        ],
      },
      take: 5,
      select: { id: true, businessName: true, supplierCode: true, phone: true },
    }),
    prisma.sale.findMany({
      where: { invoiceNumber: { contains: query, mode: 'insensitive' } },
      take: 5,
      select: { id: true, invoiceNumber: true, totalAmount: true, createdAt: true },
    }),
    prisma.purchaseOrder.findMany({
      where: { poNumber: { contains: query, mode: 'insensitive' } },
      take: 5,
      select: { id: true, poNumber: true, totalAmount: true, status: true },
    }),
    prisma.onlineOrder.findMany({
      where: { orderNumber: { contains: query, mode: 'insensitive' } },
      take: 5,
      select: { id: true, orderNumber: true, totalAmount: true, status: true },
    }),
  ]);

  return { products, customers, suppliers, sales, purchaseOrders, onlineOrders };
}

async function exportBackupJson() {
  const [settings, categories, brands, units, products, batches, suppliers, customers, sales, expenses] =
    await Promise.all([
      prisma.storeSettings.findUnique({ where: { id: 1 } }),
      prisma.category.findMany(),
      prisma.brand.findMany(),
      prisma.unit.findMany(),
      prisma.product.findMany(),
      prisma.productBatch.findMany(),
      prisma.supplier.findMany(),
      prisma.customer.findMany({ include: { addresses: true, loyaltyAccount: true } }),
      prisma.sale.findMany({ include: { items: true, payments: true } }),
      prisma.expense.findMany(),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    version: '1.0',
    data: { settings, categories, brands, units, products, batches, suppliers, customers, sales, expenses },
  };
}

async function restoreSettingsFromBackup(payload, userId, ipAddress) {
  if (!payload?.data?.settings) {
    return { restored: false, message: 'No settings object found in backup file.' };
  }
  const s = payload.data.settings;
  const updated = await updateSettings(s, userId, ipAddress);
  return { restored: true, settings: updated };
}

module.exports = {
  getSettings,
  updateSettings,
  globalSearch,
  exportBackupJson,
  restoreSettingsFromBackup,
};
