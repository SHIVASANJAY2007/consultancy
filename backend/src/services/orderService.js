const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { computeProductStock } = require('./productService');
const { deductStockFefo } = require('./inventoryService');
const { determineLoyaltyTier } = require('./customerService');
const { createNotification } = require('./notificationService');
const { createAuditLog } = require('./auditService');
const { createOrGetSessionForSale } = require('./pickingService');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { roundMoney } = require('../utils/formatters');

function issueCustomerToken(customer) {
  return jwt.sign(
    {
      sub: customer.id,
      scope: 'CUSTOMER',
    },
    env.jwtSecret,
    { expiresIn: '24h' }
  );
}

async function registerCustomer(data) {
  const phone = data.phone.trim();
  const email = data.email ? data.email.trim().toLowerCase() : null;
  const passwordHash = await bcrypt.hash(data.password, 10);

  const existing = await prisma.customer.findUnique({ where: { phone } });
  if (existing) {
    if (existing.passwordHash) {
      throw new AppError('An account with this phone number already exists. Please sign in.', 409);
    }
    // Existing POS customer setting up online password
    const updated = await prisma.customer.update({
      where: { id: existing.id },
      data: {
        fullName: data.fullName.trim(),
        email: email || existing.email,
        passwordHash,
      },
      include: { addresses: true, loyaltyAccount: true },
    });
    return { token: issueCustomerToken(updated), customer: sanitizeCustomer(updated) };
  }

  const created = await prisma.$transaction(async (tx) => {
    const count = await tx.customer.count();
    const customer = await tx.customer.create({
      data: {
        customerCode: `CUST-${String(count + 1001).padStart(4, '0')}`,
        fullName: data.fullName.trim(),
        phone,
        email,
        passwordHash,
      },
    });
    const lCount = await tx.loyaltyAccount.count();
    const loyaltyAccount = await tx.loyaltyAccount.create({
      data: {
        customerId: customer.id,
        membershipNo: `MEM-${String(lCount + 10001).padStart(5, '0')}`,
      },
    });
    return { ...customer, addresses: [], loyaltyAccount };
  });

  return { token: issueCustomerToken(created), customer: sanitizeCustomer(created) };
}

async function loginCustomer({ phoneOrEmail, password }) {
  const input = phoneOrEmail.trim();
  const customer = await prisma.customer.findFirst({
    where: {
      OR: [{ phone: input }, { email: input.toLowerCase() }],
    },
    include: { addresses: true, loyaltyAccount: true },
  });

  if (!customer || !customer.passwordHash) {
    throw new AppError('Invalid credentials or online account not registered.', 401);
  }
  if (!customer.isActive) {
    throw new AppError('Account is disabled.', 403);
  }

  const valid = await bcrypt.compare(password, customer.passwordHash);
  if (!valid) throw new AppError('Invalid credentials.', 401);

  return { token: issueCustomerToken(customer), customer: sanitizeCustomer(customer) };
}

function sanitizeCustomer(c) {
  if (!c) return null;
  const { passwordHash, ...rest } = c;
  return rest;
}

async function getStorefrontCatalog(query = {}) {
  const [settings, categories, products] = await Promise.all([
    prisma.storeSettings.findUnique({ where: { id: 1 } }),
    prisma.category.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
    prisma.product.findMany({
      where: {
        isActive: true,
        ...(query.categoryId ? { categoryId: Number(query.categoryId) } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { description: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        brand: { select: { id: true, name: true } },
        unit: { select: { id: true, name: true, shortCode: true, allowDecimal: true } },
        batches: {
          where: { status: 'ACTIVE', availableQty: { gt: 0 } },
          orderBy: { expiryDate: 'asc' },
        },
      },
    }),
  ]);

  const catalogProducts = products.map((p) => {
    const stock = computeProductStock(p.batches);
    return {
      id: p.id,
      name: p.name,
      sku: p.sku,
      categoryId: p.categoryId,
      category: p.category,
      brand: p.brand,
      unit: p.unit,
      description: p.description,
      sellingPrice: Number(p.sellingPrice),
      mrp: Number(p.mrp),
      taxRate: Number(p.taxRate),
      imageUrl: p.imageUrl,
      availableStock: stock.availableStock,
      inStock: stock.availableStock > 0,
    };
  });

  return {
    store: {
      storeName: settings?.storeName || 'Sri Murugan Stores (GROZIFY)',
      tagline: settings?.tagline || 'Fresh Groceries & Daily Provisions',
      address: settings?.address,
      phone: settings?.phone,
      operatingHours: settings?.operatingHours,
      deliveryFee: Number(settings?.deliveryFee ?? 30),
      freeDeliveryThreshold: Number(settings?.freeDeliveryThreshold ?? 500),
    },
    categories,
    products: catalogProducts,
  };
}

async function addCustomerAddress(customerId, data) {
  if (data.isDefault) {
    await prisma.customerAddress.updateMany({
      where: { customerId },
      data: { isDefault: false },
    });
  }
  return prisma.customerAddress.create({
    data: {
      customerId,
      ...data,
    },
  });
}

async function placeOnlineOrder(customerId, payload) {
  return prisma.$transaction(async (tx) => {
    const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });
    let addressId = payload.addressId || null;

    if (payload.fulfillmentType === 'DELIVERY') {
      if (!addressId && payload.newAddress) {
        const createdAddr = await tx.customerAddress.create({
          data: { customerId, ...payload.newAddress },
        });
        addressId = createdAddr.id;
      }
      if (!addressId) {
        throw new AppError('Delivery address is required for home delivery.', 400);
      }
      const addr = await tx.customerAddress.findFirst({ where: { id: addressId, customerId } });
      if (!addr) throw new AppError('Invalid delivery address.', 400);
    }

    let subtotal = 0;
    let taxAmount = 0;
    const orderItems = [];
    const now = new Date();

    for (const item of payload.items) {
      const product = await tx.product.findUnique({
        where: { id: item.productId },
        include: {
          batches: {
            where: {
              status: 'ACTIVE',
              availableQty: { gt: 0 },
              OR: [{ expiryDate: null }, { expiryDate: { gt: now } }],
            },
          },
        },
      });

      if (!product || !product.isActive) {
        throw new AppError(`Product #${item.productId} is unavailable.`, 400);
      }

      const stock = computeProductStock(product.batches);
      if (stock.availableStock < item.quantity) {
        throw new AppError(
          `Insufficient stock for "${product.name}". Available: ${stock.availableStock}.`,
          400
        );
      }

      const unitPrice = Number(product.sellingPrice);
      const taxRate = Number(product.taxRate);
      const lineSub = roundMoney(unitPrice * item.quantity);
      const lineTax = roundMoney((lineSub * taxRate) / 100);
      const lineTotal = roundMoney(lineSub + lineTax);

      subtotal = roundMoney(subtotal + lineSub);
      taxAmount = roundMoney(taxAmount + lineTax);

      orderItems.push({
        productId: product.id,
        quantity: item.quantity,
        unitPrice,
        taxRate,
        taxAmount: lineTax,
        totalAmount: lineTotal,
      });
    }

    const baseFee = Number(settings?.deliveryFee ?? 30);
    const threshold = Number(settings?.freeDeliveryThreshold ?? 500);
    const deliveryFee =
      payload.fulfillmentType === 'DELIVERY' && subtotal < threshold ? baseFee : 0;
    const totalAmount = roundMoney(subtotal + taxAmount + deliveryFee);

    const count = await tx.onlineOrder.count();
    const orderNumber = `ORD-${new Date().getFullYear()}-${String(count + 1001).padStart(4, '0')}`;

    const order = await tx.onlineOrder.create({
      data: {
        orderNumber,
        customerId,
        addressId,
        fulfillmentType: payload.fulfillmentType,
        paymentMethod: payload.paymentMethod,
        paymentStatus: 'PENDING',
        status: 'PENDING',
        subtotal,
        taxAmount,
        deliveryFee,
        totalAmount,
        notes: payload.notes || null,
        items: { create: orderItems },
      },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        address: true,
        items: { include: { product: { include: { unit: true } } } },
      },
    });

    await createNotification(
      {
        category: 'ONLINE_ORDER',
        severity: 'INFO',
        title: `New Online Order: ${orderNumber}`,
        message: `${order.customer.fullName} placed a ${order.fulfillmentType.toLowerCase()} order for Rs. ${totalAmount.toFixed(2)}.`,
        entityType: 'ONLINE_ORDER',
        entityId: order.id,
      },
      tx
    );

    return order;
  });
}

async function listCustomerOrders(customerId) {
  return prisma.onlineOrder.findMany({
    where: { customerId },
    orderBy: { createdAt: 'desc' },
    include: {
      address: true,
      items: { include: { product: { select: { id: true, name: true, imageUrl: true, unit: true } } } },
    },
  });
}

async function listAdminOnlineOrders(query = {}) {
  const { page, limit, skip } = parsePagination(query);
  const where = {};
  if (query.status) where.status = query.status;
  if (query.search) {
    where.OR = [
      { orderNumber: { contains: query.search, mode: 'insensitive' } },
      { customer: { fullName: { contains: query.search, mode: 'insensitive' } } },
      { customer: { phone: { contains: query.search, mode: 'insensitive' } } },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.onlineOrder.count({ where }),
    prisma.onlineOrder.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        address: true,
        items: { include: { product: { include: { unit: true } } } },
        sale: { select: { id: true, invoiceNumber: true } },
      },
    }),
  ]);

  return { items, meta: buildPaginationMeta(total, page, limit) };
}

async function reserveOrderStock(tx, order) {
  const now = new Date();
  for (const item of order.items) {
    let remaining = Number(item.quantity);
    const batches = await tx.productBatch.findMany({
      where: {
        productId: item.productId,
        status: 'ACTIVE',
        availableQty: { gt: 0 },
        OR: [{ expiryDate: null }, { expiryDate: { gt: now } }],
      },
      orderBy: [{ expiryDate: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }],
    });

    for (const b of batches) {
      if (remaining <= 0) break;
      const free = Math.max(0, Number(b.availableQty) - Number(b.reservedQty));
      if (free <= 0) continue;

      const reserve = Math.min(remaining, free);
      await tx.productBatch.update({
        where: { id: b.id },
        data: { reservedQty: Number((Number(b.reservedQty) + reserve).toFixed(3)) },
      });
      await tx.inventoryTransaction.create({
        data: {
          productId: item.productId,
          batchId: b.id,
          type: 'RESERVE',
          quantityChange: 0,
          balanceAfter: b.availableQty,
          location: b.location,
          referenceType: 'ONLINE_ORDER',
          referenceId: order.id,
          reason: `Reserved ${reserve} units for order ${order.orderNumber}`,
        },
      });
      remaining = Number((remaining - reserve).toFixed(3));
    }

    if (remaining > 0.0001) {
      throw new AppError(
        `Insufficient non-expired stock to confirm order ${order.orderNumber} (Product #${item.productId}).`,
        400
      );
    }
  }
}

async function releaseOrderStock(tx, order) {
  for (const item of order.items) {
    let toRelease = Number(item.quantity);
    const batches = await tx.productBatch.findMany({
      where: {
        productId: item.productId,
        reservedQty: { gt: 0 },
      },
      orderBy: { expiryDate: 'asc' },
    });

    for (const b of batches) {
      if (toRelease <= 0) break;
      const resv = Number(b.reservedQty);
      const rel = Math.min(toRelease, resv);
      await tx.productBatch.update({
        where: { id: b.id },
        data: { reservedQty: Number((resv - rel).toFixed(3)) },
      });
      await tx.inventoryTransaction.create({
        data: {
          productId: item.productId,
          batchId: b.id,
          type: 'RELEASE_RESERVE',
          quantityChange: 0,
          balanceAfter: b.availableQty,
          location: b.location,
          referenceType: 'ONLINE_ORDER',
          referenceId: order.id,
          reason: `Released ${rel} units from cancelled order ${order.orderNumber}`,
        },
      });
      toRelease = Number((toRelease - rel).toFixed(3));
    }
  }
}

async function updateOrderStatus(orderId, payload, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const order = await tx.onlineOrder.findUnique({
      where: { id: Number(orderId) },
      include: {
        customer: { include: { loyaltyAccount: true } },
        items: { include: { product: true } },
      },
    });
    if (!order) throw new AppError('Online order not found.', 404);
    if (order.status === 'CANCELLED') {
      throw new AppError('Cancelled orders cannot be updated.', 400);
    }
    if (order.status === 'DELIVERED' && payload.status !== 'CANCELLED') {
      throw new AppError('Delivered orders cannot move to another status.', 400);
    }

    const reservedStatuses = ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'];

    // Reserve stock upon first confirmation
    if (order.status === 'PENDING' && payload.status === 'CONFIRMED') {
      await reserveOrderStock(tx, order);
    }

    // Handle cancellation
    if (payload.status === 'CANCELLED') {
      if (reservedStatuses.includes(order.status)) {
        await releaseOrderStock(tx, order);
      }
      const updated = await tx.onlineOrder.update({
        where: { id: order.id },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancellationReason: payload.cancellationReason || 'Cancelled by store',
          paymentStatus:
            order.paymentStatus === 'PAID' || payload.refundPayment ? 'REFUNDED' : order.paymentStatus,
        },
      });
      await createAuditLog(
        {
          userId,
          action: 'UPDATE',
          module: 'ONLINE_ORDERS',
          entityType: 'ONLINE_ORDER',
          entityId: order.id,
          summary: `Cancelled online order ${order.orderNumber}`,
          ipAddress,
        },
        tx
      );
      return updated;
    }

    // Handle delivery completion -> deduct stock & create Sale record
    let linkedSaleId = order.saleId;
    if (payload.status === 'DELIVERED' && !order.saleId) {
      // Ensure stock was reserved if jumping directly from PENDING
      const useReserved = reservedStatuses.includes(order.status);
      const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });
      const prefix = settings?.invoicePrefix || 'SMS';
      const nextNum = settings?.nextInvoiceNumber || 1001;
      const invoiceNumber = `${prefix}-${new Date().getFullYear()}-${String(nextNum).padStart(5, '0')}`;
      if (settings) {
        await tx.storeSettings.update({ where: { id: 1 }, data: { nextInvoiceNumber: nextNum + 1 } });
      }

      const sale = await tx.sale.create({
        data: {
          invoiceNumber,
          customerId: order.customerId,
          cashierId: userId,
          channel: 'ONLINE',
          status: 'COMPLETED',
          subtotal: order.subtotal,
          discountAmount: 0,
          loyaltyDiscount: 0,
          taxAmount: order.taxAmount,
          totalAmount: order.totalAmount,
          paidAmount: order.totalAmount,
          creditAmount: 0,
          notes: `Online Order ${order.orderNumber} (${order.fulfillmentType})`,
        },
      });

      for (const item of order.items) {
        const allocations = await deductStockFefo(tx, {
          productId: item.productId,
          quantity: Number(item.quantity),
          referenceType: 'ONLINE_ORDER',
          referenceId: order.id,
          userId,
          reason: `Fulfilled Online Order ${order.orderNumber}`,
          type: 'SALE',
          useReservedFirst: useReserved,
        });

        for (const alloc of allocations) {
          const proportion = alloc.quantity / Number(item.quantity);
          const allocTax = roundMoney(Number(item.taxAmount) * proportion);
          const net = roundMoney(alloc.quantity * Number(item.unitPrice));
          await tx.saleItem.create({
            data: {
              saleId: sale.id,
              productId: item.productId,
              batchId: alloc.batchId,
              quantity: alloc.quantity,
              unitPrice: item.unitPrice,
              costPrice: alloc.costPrice,
              discountAmount: 0,
              taxRate: item.taxRate,
              taxAmount: allocTax,
              totalAmount: roundMoney(net + allocTax),
            },
          });
        }
      }

      await tx.payment.create({
        data: {
          saleId: sale.id,
          method: order.paymentMethod,
          amount: order.totalAmount,
          status: 'PAID',
        },
      });

      if (order.customer?.loyaltyAccount) {
        const ptsPer100 = settings?.loyaltyPointsPer100 ?? 2;
        const earned = Math.floor((Number(order.totalAmount) / 100) * ptsPer100);
        if (earned > 0) {
          const newBal = order.customer.loyaltyAccount.pointsBalance + earned;
          const newLife = order.customer.loyaltyAccount.lifetimePoints + earned;
          await tx.loyaltyAccount.update({
            where: { id: order.customer.loyaltyAccount.id },
            data: {
              pointsBalance: newBal,
              lifetimePoints: newLife,
              tier: determineLoyaltyTier(newLife, settings),
            },
          });
          await tx.loyaltyTransaction.create({
            data: {
              loyaltyAccountId: order.customer.loyaltyAccount.id,
              saleId: sale.id,
              type: 'EARN',
              points: earned,
              rupeeValue: roundMoney(earned * Number(settings?.loyaltyPointValueInr ?? 1)),
              description: `Earned on Online Order ${order.orderNumber}`,
            },
          });
        }
      }

      linkedSaleId = sale.id;
      await createOrGetSessionForSale(sale.id, userId, tx);

      await createNotification(
        {
          category: 'BILL',
          severity: 'INFO',
          title: `Online Order Billed: ${invoiceNumber}`,
          message: `Online order ${order.orderNumber} for ${order.customer?.fullName || 'Customer'} billed (Rs. ${Number(order.totalAmount).toFixed(2)}).`,
          entityType: 'SALE',
          entityId: sale.id,
          metadata: {
            invoiceNumber,
            orderNumber: order.orderNumber,
            totalAmount: Number(order.totalAmount),
            channel: 'ONLINE',
            customerName: order.customer?.fullName || 'Customer',
          },
        },
        tx
      );
    }

    const updated = await tx.onlineOrder.update({
      where: { id: order.id },
      data: {
        status: payload.status,
        deliveryPersonName: payload.deliveryPersonName ?? order.deliveryPersonName,
        deliveryPersonPhone: payload.deliveryPersonPhone ?? order.deliveryPersonPhone,
        confirmedAt: payload.status === 'CONFIRMED' ? new Date() : order.confirmedAt,
        deliveredAt: payload.status === 'DELIVERED' ? new Date() : order.deliveredAt,
        paymentStatus: payload.status === 'DELIVERED' ? 'PAID' : order.paymentStatus,
        saleId: linkedSaleId,
      },
      include: {
        customer: { select: { id: true, fullName: true, phone: true } },
        address: true,
        items: { include: { product: { include: { unit: true } } } },
        sale: { select: { id: true, invoiceNumber: true } },
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'UPDATE',
        module: 'ONLINE_ORDERS',
        entityType: 'ONLINE_ORDER',
        entityId: order.id,
        summary: `Updated order ${order.orderNumber} to ${payload.status}`,
        ipAddress,
      },
      tx
    );

    return updated;
  });
}

module.exports = {
  registerCustomer,
  loginCustomer,
  sanitizeCustomer,
  getStorefrontCatalog,
  addCustomerAddress,
  placeOnlineOrder,
  listCustomerOrders,
  listAdminOnlineOrders,
  updateOrderStatus,
};
