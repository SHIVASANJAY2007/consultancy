const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { createAuditLog } = require('./auditService');
const { createNotification } = require('./notificationService');
const { deductStockFefo } = require('./inventoryService');
const { roundMoney } = require('../utils/formatters');

async function listPurchaseOrders(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.trackingStatus) where.trackingStatus = query.trackingStatus;
  if (query.supplierId) where.supplierId = Number(query.supplierId);
  if (query.search) {
    where.OR = [
      { poNumber: { contains: query.search, mode: 'insensitive' } },
      { supplier: { businessName: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.purchaseOrder.count({ where }),
    prisma.purchaseOrder.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        supplier: { select: { id: true, businessName: true, supplierCode: true, phone: true } },
        createdBy: { select: { fullName: true } },
        approvedBy: { select: { fullName: true } },
        items: {
          include: { product: { select: { id: true, name: true, sku: true, unit: { select: { shortCode: true } } } } },
        },
        goodsReceipts: {
          select: { id: true, receiptNumber: true, receivedDate: true, totalAmount: true, supplierInvoiceNo: true },
        },
      },
    }),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
}

async function getPurchaseOrderById(id) {
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: Number(id) },
    include: {
      supplier: true,
      createdBy: { select: { fullName: true } },
      approvedBy: { select: { fullName: true } },
      items: {
        include: {
          product: { include: { unit: true } },
        },
      },
      goodsReceipts: {
        include: {
          items: { include: { product: true, batch: true } },
          receivedBy: { select: { fullName: true } },
        },
      },
    },
  });
  if (!po) throw new AppError('Purchase order not found.', 404);
  return po;
}

async function createPurchaseOrder(data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
    if (!supplier) throw new AppError('Supplier not found.', 404);

    let subtotal = 0;
    let taxAmount = 0;
    const itemRows = [];

    for (const item of data.items) {
      const product = await tx.product.findUnique({ where: { id: item.productId } });
      if (!product) throw new AppError(`Product #${item.productId} not found.`, 404);

      const rate = item.taxRate !== undefined ? Number(item.taxRate) : Number(product.taxRate);
      const lineSub = roundMoney(Number(item.orderedQty) * Number(item.unitCost));
      const lineTax = roundMoney((lineSub * rate) / 100);
      const lineTotal = roundMoney(lineSub + lineTax);

      subtotal = roundMoney(subtotal + lineSub);
      taxAmount = roundMoney(taxAmount + lineTax);

      itemRows.push({
        productId: product.id,
        orderedQty: item.orderedQty,
        receivedQty: 0,
        unitCost: item.unitCost,
        taxRate: rate,
        taxAmount: lineTax,
        totalAmount: lineTotal,
      });
    }

    const totalAmount = roundMoney(subtotal + taxAmount);
    const count = await tx.purchaseOrder.count();
    const poNumber = `PO-${new Date().getFullYear()}-${String(count + 1001).padStart(4, '0')}`;

    const po = await tx.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: supplier.id,
        status: data.trackingStatus && data.trackingStatus !== 'TO_ORDER' ? 'APPROVED' : 'DRAFT',
        trackingStatus: data.trackingStatus || 'TO_ORDER',
        expectedDate: data.expectedDate ? new Date(data.expectedDate) : null,
        subtotal,
        taxAmount,
        totalAmount,
        notes: data.notes || null,
        createdById: userId,
        items: { create: itemRows },
      },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'CREATE',
        module: 'PURCHASES',
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
        summary: `Created PO ${po.poNumber} for ${supplier.businessName} (Rs. ${totalAmount})`,
        ipAddress,
      },
      tx
    );

    return po;
  });
}

async function approvePurchaseOrder(id, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: Number(id) },
      include: { supplier: true },
    });
    if (!po) throw new AppError('Purchase order not found.', 404);
    if (po.status !== 'DRAFT') {
      throw new AppError(`Cannot approve PO in status ${po.status}.`, 400);
    }

    const updated = await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: 'APPROVED',
        trackingStatus: po.trackingStatus === 'TO_ORDER' ? 'DELIVERY_IN_PROGRESS' : po.trackingStatus,
        approvedById: userId,
        approvedAt: new Date(),
      },
    });

    await createNotification(
      {
        category: 'PURCHASE_ORDER',
        severity: 'INFO',
        title: `PO Approved: ${po.poNumber}`,
        message: `Purchase order ${po.poNumber} for ${po.supplier.businessName} approved for receiving.`,
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
      },
      tx
    );

    await createAuditLog(
      {
        userId,
        action: 'PO_APPROVE',
        module: 'PURCHASES',
        entityType: 'PURCHASE_ORDER',
        entityId: po.id,
        summary: `Approved PO ${po.poNumber}`,
        ipAddress,
      },
      tx
    );

    return updated;
  });
}

async function receiveGoods(poId, data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const po = await tx.purchaseOrder.findUnique({
      where: { id: Number(poId) },
      include: {
        supplier: true,
        items: { include: { product: true } },
      },
    });

    if (!po) throw new AppError('Purchase order not found.', 404);
    if (!['APPROVED', 'PARTIAL'].includes(po.status)) {
      throw new AppError(`Goods cannot be received when PO status is ${po.status}. Approve PO first.`, 400);
    }

    const receiptCount = await tx.goodsReceipt.count();
    const receiptNumber = `GRN-${new Date().getFullYear()}-${String(receiptCount + 1001).padStart(4, '0')}`;

    let subtotal = 0;
    let taxAmount = 0;
    const grItemsData = [];

    for (const recv of data.items) {
      const poItem = po.items.find((i) => i.id === recv.poItemId);
      if (!poItem) throw new AppError(`PO item #${recv.poItemId} not found on this PO.`, 400);

      const remaining = Number((Number(poItem.orderedQty) - Number(poItem.receivedQty)).toFixed(3));
      if (recv.quantityReceived > remaining + 0.0001) {
        throw new AppError(
          `Cannot receive ${recv.quantityReceived} for ${poItem.product.name}; only ${remaining} remaining on PO.`,
          400
        );
      }

      const unitCost = recv.unitCost !== undefined ? Number(recv.unitCost) : Number(poItem.unitCost);
      const taxRate = Number(poItem.taxRate);
      const lineSub = roundMoney(Number(recv.quantityReceived) * unitCost);
      const lineTax = roundMoney((lineSub * taxRate) / 100);
      const lineTotal = roundMoney(lineSub + lineTax);

      subtotal = roundMoney(subtotal + lineSub);
      taxAmount = roundMoney(taxAmount + lineTax);

      // Create or update ProductBatch
      const batchNumber =
        recv.batchNumber?.trim() ||
        `B-${poItem.product.sku}-${new Date().toISOString().slice(2, 10).replace(/-/g, '')}-${receiptCount + 1}`;
      const location = recv.location || 'MAIN_STORE';

      let batch = await tx.productBatch.findFirst({
        where: {
          productId: poItem.productId,
          batchNumber,
          location,
        },
      });

      if (batch) {
        const nextAvail = Number((Number(batch.availableQty) + Number(recv.quantityReceived)).toFixed(3));
        batch = await tx.productBatch.update({
          where: { id: batch.id },
          data: {
            quantityReceived: Number((Number(batch.quantityReceived) + Number(recv.quantityReceived)).toFixed(3)),
            availableQty: nextAvail,
            costPrice: unitCost,
            mfgDate: recv.mfgDate ? new Date(recv.mfgDate) : batch.mfgDate,
            expiryDate: recv.expiryDate ? new Date(recv.expiryDate) : batch.expiryDate,
            status: 'ACTIVE',
          },
        });
      } else {
        batch = await tx.productBatch.create({
          data: {
            batchNumber,
            productId: poItem.productId,
            supplierId: po.supplierId,
            mfgDate: recv.mfgDate ? new Date(recv.mfgDate) : null,
            expiryDate: recv.expiryDate ? new Date(recv.expiryDate) : null,
            quantityReceived: recv.quantityReceived,
            availableQty: recv.quantityReceived,
            costPrice: unitCost,
            location,
            status: 'ACTIVE',
          },
        });
      }

      await tx.inventoryTransaction.create({
        data: {
          productId: poItem.productId,
          batchId: batch.id,
          type: 'PURCHASE_RECEIPT',
          quantityChange: recv.quantityReceived,
          balanceAfter: batch.availableQty,
          unitCost,
          location,
          referenceType: 'GOODS_RECEIPT',
          referenceId: po.id,
          reason: `Received via ${receiptNumber} (${po.poNumber})`,
          createdById: userId,
        },
      });

      await tx.purchaseOrderItem.update({
        where: { id: poItem.id },
        data: {
          receivedQty: Number((Number(poItem.receivedQty) + Number(recv.quantityReceived)).toFixed(3)),
        },
      });

      grItemsData.push({
        poItemId: poItem.id,
        productId: poItem.productId,
        batchId: batch.id,
        quantityReceived: recv.quantityReceived,
        unitCost,
        taxRate,
        totalAmount: lineTotal,
      });
    }

    const totalAmount = roundMoney(subtotal + taxAmount);

    const receipt = await tx.goodsReceipt.create({
      data: {
        receiptNumber,
        purchaseOrderId: po.id,
        supplierId: po.supplierId,
        supplierInvoiceNo: data.supplierInvoiceNo || null,
        subtotal,
        taxAmount,
        totalAmount,
        notes: data.notes || null,
        receivedById: userId,
        items: { create: grItemsData },
      },
      include: {
        items: { include: { product: true, batch: true } },
      },
    });

    // Link batches to goodsReceiptId
    for (const item of receipt.items) {
      if (item.batchId) {
        await tx.productBatch.update({
          where: { id: item.batchId },
          data: { goodsReceiptId: receipt.id },
        });
      }
    }

    // Re-evaluate PO status
    const refreshedItems = await tx.purchaseOrderItem.findMany({
      where: { purchaseOrderId: po.id },
    });
    const allReceived = refreshedItems.every(
      (i) => Number(i.receivedQty) >= Number(i.orderedQty) - 0.0001
    );
    await tx.purchaseOrder.update({
      where: { id: po.id },
      data: {
        status: allReceived ? 'RECEIVED' : 'PARTIAL',
        trackingStatus: allReceived ? (po.trackingStatus === 'VERIFIED' ? 'VERIFIED' : 'RECEIVED') : 'DELIVERY_IN_PROGRESS',
      },
    });

    await createNotification(
      {
        category: 'SUPPLIER_PAYMENT',
        severity: 'INFO',
        title: `Goods Received: ${receiptNumber}`,
        message: `Payable of Rs. ${totalAmount.toFixed(2)} created for ${po.supplier.businessName}.`,
        entityType: 'GOODS_RECEIPT',
        entityId: receipt.id,
      },
      tx
    );

    await createAuditLog(
      {
        userId,
        action: 'CREATE',
        module: 'PURCHASES',
        entityType: 'GOODS_RECEIPT',
        entityId: receipt.id,
        summary: `Received goods ${receiptNumber} against ${po.poNumber} (Total Rs. ${totalAmount})`,
        ipAddress,
      },
      tx
    );

    return receipt;
  });
}

async function cancelPurchaseOrder(id, userId, ipAddress) {
  const po = await prisma.purchaseOrder.findUnique({ where: { id: Number(id) } });
  if (!po) throw new AppError('Purchase order not found.', 404);
  if (['PARTIAL', 'RECEIVED'].includes(po.status)) {
    throw new AppError('Cannot cancel a purchase order that has already received goods.', 400);
  }

  const updated = await prisma.purchaseOrder.update({
    where: { id: po.id },
    data: { status: 'CANCELLED' },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'PURCHASES',
    entityType: 'PURCHASE_ORDER',
    entityId: po.id,
    summary: `Cancelled PO ${po.poNumber}`,
    ipAddress,
  });

  return updated;
}

async function createPurchaseReturn(data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const supplier = await tx.supplier.findUnique({ where: { id: data.supplierId } });
    if (!supplier) throw new AppError('Supplier not found.', 404);

    let totalAmount = 0;
    const itemRows = [];

    for (const item of data.items) {
      const lineTotal = roundMoney(Number(item.quantity) * Number(item.unitCost));
      totalAmount = roundMoney(totalAmount + lineTotal);

      await deductStockFefo(tx, {
        productId: item.productId,
        quantity: item.quantity,
        referenceType: 'PURCHASE_RETURN',
        referenceId: supplier.id,
        userId,
        reason: `Purchase return to ${supplier.businessName}: ${data.reason}`,
        type: 'PURCHASE_RETURN',
      });

      itemRows.push({
        productId: item.productId,
        quantity: item.quantity,
        unitCost: item.unitCost,
        totalAmount: lineTotal,
      });
    }

    const count = await tx.purchaseReturn.count();
    const returnNumber = `PRET-${String(count + 1001).padStart(4, '0')}`;

    const ret = await tx.purchaseReturn.create({
      data: {
        returnNumber,
        supplierId: supplier.id,
        goodsReceiptId: data.goodsReceiptId || null,
        totalAmount,
        reason: data.reason,
        items: { create: itemRows },
      },
      include: { items: { include: { product: true } } },
    });

    await createAuditLog(
      {
        userId,
        action: 'CREATE',
        module: 'PURCHASES',
        entityType: 'PURCHASE_RETURN',
        entityId: ret.id,
        summary: `Purchase return ${returnNumber} to ${supplier.businessName} (Rs. ${totalAmount})`,
        ipAddress,
      },
      tx
    );

    return ret;
  });
}

async function updateTrackingStatus(poId, data, userId, ipAddress) {
  const po = await prisma.purchaseOrder.findUnique({
    where: { id: Number(poId) },
    include: { supplier: true, items: { include: { product: true } } },
  });
  if (!po) throw new AppError('Purchase order not found.', 404);
  if (po.status === 'CANCELLED') {
    throw new AppError('Cannot update tracking status on a cancelled order.', 400);
  }

  const nextTracking = data.trackingStatus;

  // Optionally post remaining unreceived items into inventory stock
  if (data.receiveToStock && ['RECEIVED', 'VERIFIED'].includes(nextTracking)) {
    const remainingItems = po.items
      .filter((it) => Number(it.orderedQty) - Number(it.receivedQty) > 0)
      .map((it) => ({
        poItemId: it.id,
        quantityReceived: Number(it.orderedQty) - Number(it.receivedQty),
        unitCost: Number(it.unitCost),
        batchNumber: `B-${it.product?.sku?.slice(-4) || 'PO'}-${Date.now().toString().slice(-4)}`,
        location: 'MAIN_STORE',
      }));

    if (po.status === 'DRAFT') {
      await approvePurchaseOrder(po.id, userId, ipAddress);
    }
    if (remainingItems.length > 0) {
      await receiveGoods(po.id, { items: remainingItems, notes: data.notes || `Stock received on ${nextTracking}` }, userId, ipAddress);
    }
  }

  const nextStatus =
    nextTracking === 'TO_ORDER'
      ? po.status === 'RECEIVED' ? 'RECEIVED' : 'DRAFT'
      : nextTracking === 'DELIVERY_IN_PROGRESS'
      ? po.status === 'RECEIVED' ? 'RECEIVED' : 'APPROVED'
      : po.status;

  const updated = await prisma.purchaseOrder.update({
    where: { id: po.id },
    data: {
      trackingStatus: nextTracking,
      status: nextStatus,
      notes: data.notes !== undefined ? data.notes : po.notes,
      verifiedAt: nextTracking === 'VERIFIED' ? new Date() : po.verifiedAt,
      verifiedById: nextTracking === 'VERIFIED' ? userId : po.verifiedById,
    },
    include: {
      supplier: true,
      items: { include: { product: { include: { unit: true } } } },
    },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'PURCHASES',
    entityType: 'PURCHASE_ORDER',
    entityId: po.id,
    summary: `Moved ${po.poNumber} to ${nextTracking}`,
    ipAddress,
  });

  return updated;
}

module.exports = {
  listPurchaseOrders,
  getPurchaseOrderById,
  createPurchaseOrder,
  approvePurchaseOrder,
  receiveGoods,
  cancelPurchaseOrder,
  createPurchaseReturn,
  updateTrackingStatus,
};
