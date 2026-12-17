const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { deductStockFefo, restoreStockToBatch } = require('./inventoryService');
const { getCustomerOutstandingCredit, determineLoyaltyTier } = require('./customerService');
const { createAuditLog } = require('./auditService');
const { createNotification } = require('./notificationService');
const { createOrGetSessionForSale } = require('./pickingService');
const { roundMoney } = require('../utils/formatters');

function calculateLineAndSaleTotals(lineSpecs, billDiscount = 0, loyaltyDiscount = 0) {
  let subtotal = 0;
  let taxAmount = 0;

  const computedLines = lineSpecs.map((spec) => {
    const gross = roundMoney(Number(spec.quantity) * Number(spec.unitPrice));
    const itemDiscount = roundMoney(Math.min(gross, Number(spec.discountAmount || 0)));
    const net = roundMoney(gross - itemDiscount);
    const lineTax = roundMoney((net * Number(spec.taxRate || 0)) / 100);
    const lineTotal = roundMoney(net + lineTax);

    subtotal = roundMoney(subtotal + net);
    taxAmount = roundMoney(taxAmount + lineTax);

    return {
      ...spec,
      discountAmount: itemDiscount,
      taxAmount: lineTax,
      totalAmount: lineTotal,
    };
  });

  const safeBillDiscount = roundMoney(Math.min(subtotal, Number(billDiscount || 0)));
  const beforeLoyalty = roundMoney(subtotal - safeBillDiscount + taxAmount);
  const safeLoyaltyDiscount = roundMoney(Math.min(beforeLoyalty, Number(loyaltyDiscount || 0)));
  const totalAmount = roundMoney(Math.max(0, beforeLoyalty - safeLoyaltyDiscount));

  return {
    lines: computedLines,
    subtotal,
    discountAmount: safeBillDiscount,
    loyaltyDiscount: safeLoyaltyDiscount,
    taxAmount,
    totalAmount,
  };
}

async function processPosCheckout(payload, cashierUser, ipAddress) {
  if (payload.idempotencyKey) {
    const existingSale = await prisma.sale.findUnique({
      where: { idempotencyKey: payload.idempotencyKey },
    });
    if (existingSale) {
      throw new AppError(
        `Duplicate transaction prevented: invoice ${existingSale.invoiceNumber} already processed.`,
        409
      );
    }
  }

  return prisma.$transaction(async (tx) => {
    const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });

    // Validate customer & loyalty redemption
    let customer = null;
    let loyaltyDiscount = 0;
    const redeemPoints = Number(payload.redeemPoints || 0);

    if (payload.customerId) {
      customer = await tx.customer.findUnique({
        where: { id: payload.customerId },
        include: { loyaltyAccount: true },
      });
      if (!customer || !customer.isActive) {
        throw new AppError('Selected customer is inactive or not found.', 404);
      }
    }

    if (redeemPoints > 0) {
      if (!customer || !customer.loyaltyAccount) {
        throw new AppError('Loyalty redemption requires a registered customer with a loyalty account.', 400);
      }
      const minRedeem = settings?.loyaltyMinRedeemPoints ?? 50;
      if (redeemPoints < minRedeem) {
        throw new AppError(`Minimum ${minRedeem} points required for redemption.`, 400);
      }
      if (customer.loyaltyAccount.pointsBalance < redeemPoints) {
        throw new AppError(
          `Insufficient loyalty points. Available: ${customer.loyaltyAccount.pointsBalance}.`,
          400
        );
      }
      const pointValue = Number(settings?.loyaltyPointValueInr ?? 1);
      loyaltyDiscount = roundMoney(redeemPoints * pointValue);
    }

    // Load products & verify active status
    const productIds = [...new Set(payload.items.map((i) => i.productId))];
    const products = await tx.product.findMany({
      where: { id: { in: productIds } },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const lineSpecs = payload.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product || !product.isActive) {
        throw new AppError(`Product #${item.productId} is unavailable or inactive.`, 400);
      }
      return {
        productId: product.id,
        quantity: Number(item.quantity),
        unitPrice: Number(product.sellingPrice),
        taxRate: Number(product.taxRate),
        discountAmount: Number(item.discountAmount || 0),
      };
    });

    const billDiscount = Number(payload.discountAmount || 0);
    if (billDiscount > 0 && cashierUser.role !== 'SUPER_ADMIN' && !cashierUser.permissions.includes('pos.discount')) {
      throw new AppError('You are not authorized to apply bill-level discounts.', 403);
    }

    const totals = calculateLineAndSaleTotals(lineSpecs, billDiscount, loyaltyDiscount);

    // Validate payments sum vs totalAmount
    const creditAmount = roundMoney(
      payload.payments
        .filter((p) => p.method === 'CREDIT')
        .reduce((sum, p) => sum + Number(p.amount), 0)
    );
    const paidNonCredit = roundMoney(
      payload.payments
        .filter((p) => p.method !== 'CREDIT')
        .reduce((sum, p) => sum + Number(p.amount), 0)
    );
    const tenderedTotal = roundMoney(creditAmount + paidNonCredit);

    if (Math.abs(tenderedTotal - totals.totalAmount) > 0.05) {
      throw new AppError(
        `Payment total (Rs. ${tenderedTotal.toFixed(2)}) must match invoice total (Rs. ${totals.totalAmount.toFixed(2)}).`,
        400
      );
    }

    // Enforce customer credit limit
    let prevCreditBalance = 0;
    if (creditAmount > 0) {
      if (!customer) {
        throw new AppError('Credit payment requires selecting a registered customer.', 400);
      }
      const creditInfo = await getCustomerOutstandingCredit(customer.id, tx);
      prevCreditBalance = creditInfo.balance;
      const projected = roundMoney(prevCreditBalance + creditAmount);
      if (projected > Number(customer.creditLimit)) {
        throw new AppError(
          `Credit limit exceeded for ${customer.fullName}. Limit: Rs. ${Number(customer.creditLimit).toFixed(2)}, Projected balance: Rs. ${projected.toFixed(2)}.`,
          400
        );
      }
    }

    // Allocate & deduct invoice number atomically
    const prefix = settings?.invoicePrefix || 'SMS';
    const nextNum = settings?.nextInvoiceNumber || 1001;
    const invoiceNumber = `${prefix}-${new Date().getFullYear()}-${String(nextNum).padStart(5, '0')}`;

    if (settings) {
      await tx.storeSettings.update({
        where: { id: 1 },
        data: { nextInvoiceNumber: nextNum + 1 },
      });
    }

    // Create Sale shell first to link inventory referenceId
    const sale = await tx.sale.create({
      data: {
        invoiceNumber,
        idempotencyKey: payload.idempotencyKey || null,
        customerId: customer?.id || null,
        cashierId: cashierUser.id,
        channel: 'POS',
        status: 'COMPLETED',
        subtotal: totals.subtotal,
        discountAmount: totals.discountAmount,
        loyaltyDiscount: totals.loyaltyDiscount,
        taxAmount: totals.taxAmount,
        totalAmount: totals.totalAmount,
        paidAmount: paidNonCredit,
        creditAmount,
        notes: payload.notes || null,
      },
    });

    // Deduct stock via FEFO per line and create SaleItems (splitting per batch if needed so costPrice is exact)
    for (const line of totals.lines) {
      const allocations = await deductStockFefo(tx, {
        productId: line.productId,
        quantity: line.quantity,
        referenceType: 'SALE',
        referenceId: sale.id,
        userId: cashierUser.id,
        reason: `POS Sale ${invoiceNumber}`,
        type: 'SALE',
      });

      for (const alloc of allocations) {
        const proportion = alloc.quantity / line.quantity;
        const allocDiscount = roundMoney(line.discountAmount * proportion);
        const net = roundMoney(alloc.quantity * line.unitPrice - allocDiscount);
        const allocTax = roundMoney((net * line.taxRate) / 100);
        const allocTotal = roundMoney(net + allocTax);

        await tx.saleItem.create({
          data: {
            saleId: sale.id,
            productId: line.productId,
            batchId: alloc.batchId,
            quantity: alloc.quantity,
            unitPrice: line.unitPrice,
            costPrice: alloc.costPrice,
            discountAmount: allocDiscount,
            taxRate: line.taxRate,
            taxAmount: allocTax,
            totalAmount: allocTotal,
          },
        });
      }
    }

    // Create Payment records
    for (const p of payload.payments) {
      await tx.payment.create({
        data: {
          saleId: sale.id,
          method: p.method,
          amount: roundMoney(p.amount),
          reference: p.reference || null,
          status: p.method === 'CREDIT' ? 'PENDING' : 'PAID',
        },
      });
    }

    // Record Customer Credit Ledger entry if creditAmount > 0
    if (creditAmount > 0 && customer) {
      const newBalance = roundMoney(prevCreditBalance + creditAmount);
      const dueDate = payload.creditDueDate
        ? new Date(payload.creditDueDate)
        : new Date(Date.now() + 15 * 86400000);

      await tx.customerLedger.create({
        data: {
          customerId: customer.id,
          entryType: 'CREDIT_SALE',
          debit: creditAmount,
          credit: 0,
          balanceAfter: newBalance,
          dueDate,
          referenceType: 'SALE',
          referenceId: sale.id,
          notes: `Credit purchase on invoice ${invoiceNumber}`,
          createdById: cashierUser.id,
        },
      });
    }

    // Process Loyalty redemption & earning (with duplicate protection)
    if (customer?.loyaltyAccount) {
      let currentPoints = customer.loyaltyAccount.pointsBalance;
      let lifetimePoints = customer.loyaltyAccount.lifetimePoints;

      if (redeemPoints > 0) {
        currentPoints -= redeemPoints;
        await tx.loyaltyTransaction.create({
          data: {
            loyaltyAccountId: customer.loyaltyAccount.id,
            saleId: sale.id,
            type: 'REDEEM',
            points: -redeemPoints,
            rupeeValue: totals.loyaltyDiscount,
            description: `Redeemed on invoice ${invoiceNumber}`,
          },
        });
      }

      const pointsPer100 = settings?.loyaltyPointsPer100 ?? 2;
      const earnedPoints = Math.floor((totals.totalAmount / 100) * pointsPer100);
      if (earnedPoints > 0) {
        currentPoints += earnedPoints;
        lifetimePoints += earnedPoints;
        await tx.loyaltyTransaction.create({
          data: {
            loyaltyAccountId: customer.loyaltyAccount.id,
            saleId: sale.id,
            type: 'EARN',
            points: earnedPoints,
            rupeeValue: roundMoney(earnedPoints * Number(settings?.loyaltyPointValueInr ?? 1)),
            description: `Earned on invoice ${invoiceNumber}`,
          },
        });
      }

      const nextTier = determineLoyaltyTier(lifetimePoints, settings);
      await tx.loyaltyAccount.update({
        where: { id: customer.loyaltyAccount.id },
        data: {
          pointsBalance: currentPoints,
          lifetimePoints,
          tier: nextTier,
        },
      });
    }

    await createNotification(
      {
        category: 'BILL',
        severity: 'INFO',
        title: `Bill Generated: ${invoiceNumber}`,
        message: `Counter bill completed for ${customer?.fullName || 'Walk-in Customer'} — Rs. ${totals.totalAmount.toFixed(2)}.`,
        entityType: 'SALE',
        entityId: sale.id,
        metadata: {
          invoiceNumber,
          totalAmount: totals.totalAmount,
          channel: 'POS',
          customerName: customer?.fullName || 'Walk-in Customer',
        },
      },
      tx
    );

    await createAuditLog(
      {
        userId: cashierUser.id,
        action: 'CHECKOUT',
        module: 'POS',
        entityType: 'SALE',
        entityId: sale.id,
        summary: `Completed POS sale ${invoiceNumber} for Rs. ${totals.totalAmount.toFixed(2)}`,
        ipAddress,
      },
      tx
    );

    await createOrGetSessionForSale(sale.id, cashierUser.id, tx);

    return tx.sale.findUnique({
      where: { id: sale.id },
      include: {
        customer: true,
        cashier: { select: { id: true, fullName: true } },
        items: { include: { product: { include: { unit: true } }, batch: true } },
        payments: true,
        loyaltyTransactions: true,
        pickingSession: { select: { id: true } },
      },
    });
  });
}

async function listSales(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};

  if (query.status) where.status = query.status;
  if (query.channel) where.channel = query.channel;
  if (query.customerId) where.customerId = Number(query.customerId);

  if (query.search) {
    where.OR = [
      { invoiceNumber: { contains: query.search, mode: 'insensitive' } },
      { customer: { fullName: { contains: query.search, mode: 'insensitive' } } },
      { customer: { phone: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  if (query.paymentMethod) {
    where.payments = { some: { method: query.paymentMethod } };
  }

  if (query.startDate || query.endDate) {
    where.createdAt = {};
    if (query.startDate) where.createdAt.gte = new Date(query.startDate);
    if (query.endDate) {
      const end = new Date(query.endDate);
      end.setHours(23, 59, 59, 999);
      where.createdAt.lte = end;
    }
  }

  const [total, items] = await Promise.all([
    prisma.sale.count({ where }),
    prisma.sale.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        cashier: { select: { id: true, fullName: true } },
        payments: true,
        _count: { select: { items: true, returns: true } },
      },
    }),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
}

async function getSaleById(id) {
  const sale = await prisma.sale.findUnique({
    where: { id: Number(id) },
    include: {
      customer: { include: { loyaltyAccount: true } },
      cashier: { select: { id: true, fullName: true } },
      items: {
        include: {
          product: { include: { unit: true } },
          batch: { select: { batchNumber: true, expiryDate: true } },
        },
      },
      payments: true,
      returns: {
        include: {
          items: { include: { product: { select: { name: true, sku: true } } } },
          processedBy: { select: { fullName: true } },
        },
      },
      loyaltyTransactions: true,
    },
  });
  if (!sale) throw new AppError('Sale invoice not found.', 404);
  return sale;
}

async function cancelSale(id, reason, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: Number(id) },
      include: { items: true, returns: true, customer: { include: { loyaltyAccount: true } }, loyaltyTransactions: true },
    });
    if (!sale) throw new AppError('Sale not found.', 404);
    if (sale.status === 'CANCELLED') throw new AppError('Sale is already cancelled.', 400);
    if (sale.returns.length > 0) throw new AppError('Cannot cancel a sale that already has returns.', 400);

    // Restore stock to original batches
    for (const item of sale.items) {
      await restoreStockToBatch(tx, {
        productId: item.productId,
        batchId: item.batchId,
        quantity: item.quantity,
        referenceType: 'SALE_CANCEL',
        referenceId: sale.id,
        userId,
        reason: `Sale ${sale.invoiceNumber} cancelled: ${reason}`,
        type: 'SALE_RETURN',
      });
    }

    // Reverse credit ledger if credit sale
    if (Number(sale.creditAmount) > 0 && sale.customerId) {
      const { balance } = await getCustomerOutstandingCredit(sale.customerId, tx);
      const nextBalance = roundMoney(Math.max(0, balance - Number(sale.creditAmount)));
      await tx.customerLedger.create({
        data: {
          customerId: sale.customerId,
          entryType: 'RETURN_CREDIT',
          debit: 0,
          credit: sale.creditAmount,
          balanceAfter: nextBalance,
          referenceType: 'SALE_CANCEL',
          referenceId: sale.id,
          notes: `Cancelled invoice ${sale.invoiceNumber}: ${reason}`,
          createdById: userId,
        },
      });
    }

    // Mark payments refunded
    await tx.payment.updateMany({
      where: { saleId: sale.id },
      data: { status: 'REFUNDED' },
    });

    const updated = await tx.sale.update({
      where: { id: sale.id },
      data: {
        status: 'CANCELLED',
        cancelledAt: new Date(),
        cancelReason: reason,
      },
    });

    await createNotification(
      {
        category: 'BILL',
        severity: 'INFO',
        title: `Bill Generated: ${invoiceNumber}`,
        message: `Counter bill completed for ${customer?.fullName || 'Walk-in Customer'} — Rs. ${totals.totalAmount.toFixed(2)}.`,
        entityType: 'SALE',
        entityId: sale.id,
        metadata: {
          invoiceNumber,
          totalAmount: totals.totalAmount,
          channel: 'POS',
          customerName: customer?.fullName || 'Walk-in Customer',
        },
      },
      tx
    );

    await createAuditLog(
      {
        userId,
        action: 'CANCEL_SALE',
        module: 'SALES',
        entityType: 'SALE',
        entityId: sale.id,
        summary: `Cancelled invoice ${sale.invoiceNumber}: ${reason}`,
        ipAddress,
      },
      tx
    );

    return updated;
  });
}

async function processSaleReturn(saleId, payload, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const sale = await tx.sale.findUnique({
      where: { id: Number(saleId) },
      include: {
        items: true,
        returns: { include: { items: true } },
      },
    });
    if (!sale) throw new AppError('Sale not found.', 404);
    if (sale.status === 'CANCELLED') throw new AppError('Cannot return items from a cancelled sale.', 400);

    // Compute previously returned qty per saleItemId
    const returnedQtyMap = new Map();
    for (const r of sale.returns) {
      for (const ri of r.items) {
        returnedQtyMap.set(ri.saleItemId, (returnedQtyMap.get(ri.saleItemId) || 0) + Number(ri.quantity));
      }
    }

    let totalRefund = 0;
    const returnItemsData = [];

    for (const reqItem of payload.items) {
      const saleItem = sale.items.find((i) => i.id === reqItem.saleItemId);
      if (!saleItem) throw new AppError(`Sale item #${reqItem.saleItemId} does not belong to this invoice.`, 400);

      const alreadyReturned = returnedQtyMap.get(saleItem.id) || 0;
      const maxReturnable = Number((Number(saleItem.quantity) - alreadyReturned).toFixed(3));
      if (reqItem.quantity > maxReturnable + 0.0001) {
        throw new AppError(`Cannot return ${reqItem.quantity}; only ${maxReturnable} remaining to return.`, 400);
      }

      const perUnitWithTax = Number(saleItem.totalAmount) / Number(saleItem.quantity);
      const refundAmount = roundMoney(perUnitWithTax * reqItem.quantity);
      totalRefund = roundMoney(totalRefund + refundAmount);

      if (reqItem.restockable) {
        await restoreStockToBatch(tx, {
          productId: saleItem.productId,
          batchId: saleItem.batchId,
          quantity: reqItem.quantity,
          referenceType: 'SALE_RETURN',
          referenceId: sale.id,
          userId,
          reason: `Return on ${sale.invoiceNumber}: ${payload.reason}`,
          type: 'SALE_RETURN',
        });
      }

      returnItemsData.push({
        saleItemId: saleItem.id,
        productId: saleItem.productId,
        quantity: reqItem.quantity,
        refundAmount,
        restockable: reqItem.restockable,
      });
    }

    const retCount = await tx.saleReturn.count();
    const returnNumber = `SRET-${new Date().getFullYear()}-${String(retCount + 1001).padStart(4, '0')}`;

    const saleReturn = await tx.saleReturn.create({
      data: {
        returnNumber,
        saleId: sale.id,
        totalRefund,
        refundMethod: payload.refundMethod,
        reason: payload.reason,
        processedById: userId,
        items: { create: returnItemsData },
      },
      include: { items: { include: { product: true } } },
    });

    // If customer has credit or refundMethod is CREDIT_NOTE, credit customer ledger
    if (payload.refundMethod === 'CREDIT_NOTE' && sale.customerId) {
      const { balance } = await getCustomerOutstandingCredit(sale.customerId, tx);
      const nextBalance = roundMoney(Math.max(0, balance - totalRefund));
      await tx.customerLedger.create({
        data: {
          customerId: sale.customerId,
          entryType: 'RETURN_CREDIT',
          debit: 0,
          credit: totalRefund,
          balanceAfter: nextBalance,
          referenceType: 'SALE_RETURN',
          referenceId: saleReturn.id,
          notes: `Return credit ${returnNumber} on ${sale.invoiceNumber}`,
          createdById: userId,
        },
      });
    }

    // Check if fully returned
    let allReturned = true;
    for (const si of sale.items) {
      const prev = returnedQtyMap.get(si.id) || 0;
      const nowAdded = returnItemsData
        .filter((r) => r.saleItemId === si.id)
        .reduce((s, r) => s + Number(r.quantity), 0);
      if (prev + nowAdded < Number(si.quantity) - 0.0001) {
        allReturned = false;
        break;
      }
    }

    await tx.sale.update({
      where: { id: sale.id },
      data: { status: allReturned ? 'RETURNED' : 'PARTIAL_RETURN' },
    });

    await createNotification(
      {
        category: 'BILL',
        severity: 'INFO',
        title: `Bill Generated: ${invoiceNumber}`,
        message: `Counter bill completed for ${customer?.fullName || 'Walk-in Customer'} — Rs. ${totals.totalAmount.toFixed(2)}.`,
        entityType: 'SALE',
        entityId: sale.id,
        metadata: {
          invoiceNumber,
          totalAmount: totals.totalAmount,
          channel: 'POS',
          customerName: customer?.fullName || 'Walk-in Customer',
        },
      },
      tx
    );

    await createAuditLog(
      {
        userId,
        action: 'REFUND',
        module: 'SALES',
        entityType: 'SALE_RETURN',
        entityId: saleReturn.id,
        summary: `Processed return ${returnNumber} for ${sale.invoiceNumber} (Refund Rs. ${totalRefund})`,
        ipAddress,
      },
      tx
    );

    return saleReturn;
  });
}

module.exports = {
  calculateLineAndSaleTotals,
  processPosCheckout,
  listSales,
  getSaleById,
  cancelSale,
  processSaleReturn,
};
