const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { createAuditLog } = require('./auditService');
const { roundMoney } = require('../utils/formatters');

async function computeSupplierSummary(supplierId) {
  const [receiptsAgg, paymentsAgg, returnsAgg, latestReceipt] = await Promise.all([
    prisma.goodsReceipt.aggregate({
      where: { supplierId },
      _sum: { totalAmount: true },
      _count: true,
    }),
    prisma.supplierPayment.aggregate({
      where: { supplierId },
      _sum: { amount: true },
    }),
    prisma.purchaseReturn.aggregate({
      where: { supplierId },
      _sum: { totalAmount: true },
    }),
    prisma.goodsReceipt.findFirst({
      where: { supplierId },
      orderBy: { receivedDate: 'desc' },
      select: { id: true, receiptNumber: true, receivedDate: true, totalAmount: true },
    }),
  ]);

  const totalPurchases = roundMoney(
    Number(receiptsAgg._sum.totalAmount || 0) - Number(returnsAgg._sum.totalAmount || 0)
  );
  const totalPayments = roundMoney(Number(paymentsAgg._sum.amount || 0));
  const outstandingAmount = roundMoney(Math.max(0, totalPurchases - totalPayments));

  return {
    totalPurchases,
    totalPayments,
    totalReturns: roundMoney(Number(returnsAgg._sum.totalAmount || 0)),
    outstandingAmount,
    receiptsCount: receiptsAgg._count,
    latestPurchase: latestReceipt,
  };
}

async function listSuppliers(query = {}) {
  const where = {};
  if (query.search) {
    where.OR = [
      { businessName: { contains: query.search, mode: 'insensitive' } },
      { supplierCode: { contains: query.search, mode: 'insensitive' } },
      { phone: { contains: query.search, mode: 'insensitive' } },
      { gstin: { contains: query.search, mode: 'insensitive' } },
    ];
  }
  if (query.activeOnly === 'true') where.isActive = true;

  const suppliers = await prisma.supplier.findMany({
    where,
    orderBy: { businessName: 'asc' },
    include: {
      goodsReceipts: { select: { totalAmount: true, receivedDate: true } },
      payments: { select: { amount: true } },
      purchaseReturns: { select: { totalAmount: true } },
      supplierProducts: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
              purchasePrice: true,
              minStockLevel: true,
              unit: { select: { shortCode: true } },
              category: { select: { name: true } },
            },
          },
        },
      },
      purchaseOrders: { select: { id: true, trackingStatus: true, status: true } },
      _count: { select: { purchaseOrders: true } },
    },
  });

  return suppliers.map((s) => {
    const purchases = s.goodsReceipts.reduce((acc, r) => acc + Number(r.totalAmount), 0);
    const returns = s.purchaseReturns.reduce((acc, r) => acc + Number(r.totalAmount), 0);
    const payments = s.payments.reduce((acc, p) => acc + Number(p.amount), 0);
    const netPurchases = roundMoney(purchases - returns);
    const outstanding = roundMoney(Math.max(0, netPurchases - payments));
    const latest = s.goodsReceipts.sort(
      (a, b) => new Date(b.receivedDate) - new Date(a.receivedDate)
    )[0];
    const suppliedProducts = (s.supplierProducts || []).map((sp) => ({
      productId: sp.product.id,
      name: sp.product.name,
      sku: sp.product.sku,
      categoryName: sp.product.category?.name || null,
      unitShortCode: sp.product.unit?.shortCode || '',
      supplyPrice: Number(sp.supplyPrice ?? sp.product.purchasePrice ?? 0),
      isPreferred: sp.isPreferred,
    }));
    const activeOrdersCount = (s.purchaseOrders || []).filter(
      (po) => po.status !== 'CANCELLED' && po.trackingStatus !== 'VERIFIED'
    ).length;

    return {
      id: s.id,
      supplierCode: s.supplierCode,
      businessName: s.businessName,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      city: s.city,
      state: s.state,
      gstin: s.gstin,
      paymentTermsDays: s.paymentTermsDays,
      isActive: s.isActive,
      poCount: s._count.purchaseOrders,
      activeOrdersCount,
      suppliedProductCount: suppliedProducts.length,
      suppliedProducts,
      totalPurchases: netPurchases,
      totalPayments: roundMoney(payments),
      outstandingAmount: outstanding,
      latestPurchaseDate: latest?.receivedDate || null,
    };
  });
}

async function getSupplierDetails(id) {
  const supplierId = Number(id);
  const supplier = await prisma.supplier.findUnique({
    where: { id: supplierId },
    include: {
      supplierProducts: {
        include: {
          product: {
            include: {
              category: { select: { name: true } },
              unit: { select: { shortCode: true } },
              batches: { where: { status: 'ACTIVE', availableQty: { gt: 0 } } },
            },
          },
        },
      },
      purchaseOrders: {
        orderBy: { orderDate: 'desc' },
        take: 50,
        include: {
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true, unit: { select: { shortCode: true } } } },
            },
          },
        },
      },
      goodsReceipts: {
        orderBy: { receivedDate: 'desc' },
        take: 25,
        include: {
          items: { include: { product: { select: { id: true, name: true, sku: true } } } },
        },
      },
      payments: {
        orderBy: { paidAt: 'desc' },
        take: 50,
        include: { createdBy: { select: { fullName: true } } },
      },
      purchaseReturns: {
        orderBy: { returnedAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!supplier) throw new AppError('Supplier not found.', 404);

  const summary = await computeSupplierSummary(supplierId);

  // Build chronological ledger
  const ledger = [];
  for (const gr of supplier.goodsReceipts) {
    ledger.push({
      date: gr.receivedDate,
      type: 'PURCHASE_RECEIPT',
      reference: gr.receiptNumber,
      description: `Goods Received (${gr.supplierInvoiceNo || 'No Inv'})`,
      credit: Number(gr.totalAmount),
      debit: 0,
    });
  }
  for (const pay of supplier.payments) {
    ledger.push({
      date: pay.paidAt,
      type: 'PAYMENT',
      reference: pay.paymentNumber,
      description: `Paid via ${pay.method}${pay.reference ? ` (${pay.reference})` : ''}`,
      credit: 0,
      debit: Number(pay.amount),
    });
  }
  for (const ret of supplier.purchaseReturns) {
    ledger.push({
      date: ret.returnedAt,
      type: 'PURCHASE_RETURN',
      reference: ret.returnNumber,
      description: ret.reason || 'Purchase Return',
      credit: 0,
      debit: Number(ret.totalAmount),
    });
  }

  ledger.sort((a, b) => new Date(a.date) - new Date(b.date));
  let runningBalance = 0;
  const ledgerWithBalance = ledger.map((entry) => {
    runningBalance = roundMoney(runningBalance + entry.credit - entry.debit);
    return { ...entry, balanceAfter: runningBalance };
  });

  // Supplied products from explicit SupplierProduct mappings + goods receipt history
  const suppliedMap = new Map();
  for (const sp of supplier.supplierProducts || []) {
    const p = sp.product;
    const avail = (p.batches || []).reduce((sum, b) => sum + Number(b.availableQty || 0), 0);
    suppliedMap.set(p.id, {
      productId: p.id,
      name: p.name,
      sku: p.sku,
      categoryName: p.category?.name || null,
      unitShortCode: p.unit?.shortCode || '',
      availableStock: Number(avail.toFixed(3)),
      minStockLevel: Number(p.minStockLevel || 0),
      lastCost: Number(sp.supplyPrice ?? p.purchasePrice ?? 0),
      isPreferred: sp.isPreferred,
      mapped: true,
    });
  }
  for (const gr of supplier.goodsReceipts) {
    for (const item of gr.items) {
      if (!suppliedMap.has(item.productId)) {
        suppliedMap.set(item.productId, {
          productId: item.productId,
          name: item.product.name,
          sku: item.product.sku,
          lastCost: Number(item.unitCost),
          mapped: false,
        });
      }
    }
  }

  return {
    ...supplier,
    summary,
    suppliedProducts: Array.from(suppliedMap.values()),
    ledger: ledgerWithBalance.reverse(),
  };
}

async function createSupplier(data, userId, ipAddress) {
  const count = await prisma.supplier.count();
  const supplierCode = `SUP-${String(count + 101).padStart(4, '0')}`;

  const supplier = await prisma.supplier.create({
    data: {
      supplierCode,
      businessName: data.businessName.trim(),
      contactPerson: data.contactPerson || null,
      phone: data.phone.trim(),
      email: data.email || null,
      address: data.address || null,
      city: data.city || null,
      state: data.state || null,
      gstin: data.gstin || null,
      paymentTermsDays: data.paymentTermsDays ?? 30,
      isActive: data.isActive ?? true,
      ...(Array.isArray(data.productIds) && data.productIds.length > 0
        ? {
            supplierProducts: {
              create: data.productIds.map((pid) => ({ productId: Number(pid), isPreferred: true })),
            },
          }
        : {}),
    },
  });

  await createAuditLog({
    userId,
    action: 'CREATE',
    module: 'SUPPLIERS',
    entityType: 'SUPPLIER',
    entityId: supplier.id,
    summary: `Added supplier ${supplier.businessName} (${supplier.supplierCode})`,
    ipAddress,
  });

  return supplier;
}

async function updateSupplier(id, data, userId, ipAddress) {
  const supplierId = Number(id);
  const existing = await prisma.supplier.findUnique({ where: { id: supplierId } });
  if (!existing) throw new AppError('Supplier not found.', 404);

  const updated = await prisma.supplier.update({
    where: { id: supplierId },
    data: {
      businessName: data.businessName ? data.businessName.trim() : existing.businessName,
      contactPerson: data.contactPerson !== undefined ? data.contactPerson : existing.contactPerson,
      phone: data.phone ? data.phone.trim() : existing.phone,
      email: data.email !== undefined ? data.email || null : existing.email,
      address: data.address !== undefined ? data.address : existing.address,
      city: data.city !== undefined ? data.city : existing.city,
      state: data.state !== undefined ? data.state : existing.state,
      gstin: data.gstin !== undefined ? data.gstin : existing.gstin,
      paymentTermsDays: data.paymentTermsDays ?? existing.paymentTermsDays,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
    },
  });

  if (Array.isArray(data.productIds)) {
    const pids = data.productIds.map((x) => Number(x));
    await prisma.supplierProduct.deleteMany({
      where: { supplierId, productId: { notIn: pids } },
    });
    for (const pid of pids) {
      await prisma.supplierProduct.upsert({
        where: { supplierId_productId: { supplierId, productId: pid } },
        update: {},
        create: { supplierId, productId: pid, isPreferred: true },
      });
    }
  }

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'SUPPLIERS',
    entityType: 'SUPPLIER',
    entityId: supplierId,
    summary: `Updated supplier ${updated.businessName}`,
    ipAddress,
  });

  return updated;
}

async function recordSupplierPayment(data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
    if (!supplier) throw new AppError('Supplier not found.', 404);

    const count = await tx.supplierPayment.count();
    const paymentNumber = `SPAY-${String(count + 1001).padStart(5, '0')}`;

    const payment = await tx.supplierPayment.create({
      data: {
        paymentNumber,
        supplierId: data.supplierId,
        goodsReceiptId: data.goodsReceiptId || null,
        amount: data.amount,
        method: data.method,
        reference: data.reference || null,
        notes: data.notes || null,
        createdById: userId,
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'CREATE',
        module: 'SUPPLIERS',
        entityType: 'SUPPLIER_PAYMENT',
        entityId: payment.id,
        summary: `Paid ${data.amount} to ${supplier.businessName} via ${data.method}`,
        ipAddress,
      },
      tx
    );

    return payment;
  });
}

async function addSupplierProduct(supplierId, data, userId, ipAddress) {
  const sid = Number(supplierId);
  const pid = Number(data.productId);
  const [supplier, product] = await Promise.all([
    prisma.supplier.findUnique({ where: { id: sid } }),
    prisma.product.findUnique({ where: { id: pid } }),
  ]);
  if (!supplier) throw new AppError('Supplier not found.', 404);
  if (!product) throw new AppError('Product not found.', 404);

  const link = await prisma.supplierProduct.upsert({
    where: { supplierId_productId: { supplierId: sid, productId: pid } },
    update: {
      supplierSku: data.supplierSku ?? undefined,
      supplyPrice: data.supplyPrice ?? undefined,
      isPreferred: data.isPreferred ?? undefined,
    },
    create: {
      supplierId: sid,
      productId: pid,
      supplierSku: data.supplierSku || null,
      supplyPrice: data.supplyPrice ?? product.purchasePrice,
      isPreferred: data.isPreferred ?? true,
    },
    include: { product: { select: { id: true, name: true, sku: true } } },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'SUPPLIERS',
    entityType: 'SUPPLIER_PRODUCT',
    entityId: link.id,
    summary: `Linked product ${product.name} to supplier ${supplier.businessName}`,
    ipAddress,
  });

  return link;
}

async function removeSupplierProduct(supplierId, productId, userId, ipAddress) {
  const sid = Number(supplierId);
  const pid = Number(productId);
  await prisma.supplierProduct.deleteMany({ where: { supplierId: sid, productId: pid } });

  await createAuditLog({
    userId,
    action: 'DELETE',
    module: 'SUPPLIERS',
    entityType: 'SUPPLIER_PRODUCT',
    entityId: pid,
    summary: `Removed product #${pid} from supplier #${sid}`,
    ipAddress,
  });

  return { removed: true };
}

module.exports = {
  listSuppliers,
  getSupplierDetails,
  createSupplier,
  updateSupplier,
  recordSupplierPayment,
  computeSupplierSummary,
  addSupplierProduct,
  removeSupplierProduct,
};
