const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { parsePagination, buildPaginationMeta } = require('../utils/pagination');
const { createAuditLog } = require('./auditService');
const { roundMoney } = require('../utils/formatters');

async function getCustomerOutstandingCredit(customerId, tx = prisma) {
  const latest = await tx.customerLedger.findFirst({
    where: { customerId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { balanceAfter: true, dueDate: true },
  });
  return {
    balance: roundMoney(Number(latest?.balanceAfter || 0)),
    latestDueDate: latest?.dueDate || null,
  };
}

function determineLoyaltyTier(lifetimePoints, settings) {
  const silver = settings?.silverTierPoints || 500;
  const gold = settings?.goldTierPoints || 1500;
  const platinum = settings?.platinumTierPoints || 3500;

  if (lifetimePoints >= platinum) return 'PLATINUM';
  if (lifetimePoints >= gold) return 'GOLD';
  if (lifetimePoints >= silver) return 'SILVER';
  return 'BRONZE';
}

function classifyOverdueBucket(dueDate, now = new Date()) {
  if (!dueDate) return { daysOverdue: 0, agingBucket: 'CURRENT' };
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime()) || due >= now) {
    return { daysOverdue: 0, agingBucket: 'CURRENT' };
  }
  const daysOverdue = Math.max(1, Math.floor((now.getTime() - due.getTime()) / 86400000));
  if (daysOverdue <= 7) return { daysOverdue, agingBucket: '1-7D' };
  if (daysOverdue <= 30) return { daysOverdue, agingBucket: '8-30D' };
  return { daysOverdue, agingBucket: '30D+' };
}

async function listCustomers(query = {}) {
  const { page, limit, skip } = parsePagination(query, { sortBy: 'fullName', sortOrder: 'asc' });
  const where = {};
  if (query.search) {
    where.OR = [
      { fullName: { contains: query.search, mode: 'insensitive' } },
      { phone: { contains: query.search, mode: 'insensitive' } },
      { customerCode: { contains: query.search, mode: 'insensitive' } },
      { email: { contains: query.search, mode: 'insensitive' } },
    ];
  }

  const [total, rows] = await Promise.all([
    prisma.customer.count({ where }),
    prisma.customer.findMany({
      where,
      skip,
      take: limit,
      orderBy: { fullName: 'asc' },
      include: {
        loyaltyAccount: true,
        addresses: { where: { isDefault: true }, take: 1 },
        sales: {
          where: { status: { not: 'CANCELLED' } },
          select: { totalAmount: true },
        },
        ledgerEntries: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { balanceAfter: true, dueDate: true },
        },
      },
    }),
  ]);

  const items = rows
    .map((c) => {
      const totalSpending = roundMoney(c.sales.reduce((sum, s) => sum + Number(s.totalAmount), 0));
      const outstandingCredit = roundMoney(Number(c.ledgerEntries[0]?.balanceAfter || 0));
      return {
        id: c.id,
        customerCode: c.customerCode,
        fullName: c.fullName,
        phone: c.phone,
        email: c.email,
        creditLimit: Number(c.creditLimit),
        isActive: c.isActive,
        purchaseCount: c.sales.length,
        totalSpending,
        outstandingCredit,
        dueDate: c.ledgerEntries[0]?.dueDate || null,
        loyalty: c.loyaltyAccount,
        primaryAddress: c.addresses[0] || null,
        createdAt: c.createdAt,
      };
    })
    .filter((c) => {
      if (query.withCreditOnly === 'true') return c.outstandingCredit > 0;
      return true;
    });

  return { items, meta: buildPaginationMeta(total, page, limit) };
}

async function getCustomerDetails(id) {
  const customerId = Number(id);
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    include: {
      addresses: true,
      loyaltyAccount: {
        include: {
          transactions: { orderBy: { createdAt: 'desc' }, take: 50 },
        },
      },
      ledgerEntries: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 100,
        include: { createdBy: { select: { fullName: true } } },
      },
      sales: {
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { payments: true },
      },
      onlineOrders: {
        orderBy: { createdAt: 'desc' },
        take: 25,
      },
    },
  });

  if (!customer) throw new AppError('Customer not found.', 404);

  const validSales = customer.sales.filter((s) => s.status !== 'CANCELLED');
  const totalSpending = roundMoney(validSales.reduce((sum, s) => sum + Number(s.totalAmount), 0));
  const outstandingCredit = roundMoney(Number(customer.ledgerEntries[0]?.balanceAfter || 0));

  return {
    ...customer,
    creditLimit: Number(customer.creditLimit),
    purchaseCount: validSales.length,
    totalSpending,
    outstandingCredit,
  };
}

async function createCustomer(data, userId, ipAddress) {
  const existingPhone = await prisma.customer.findUnique({ where: { phone: data.phone.trim() } });
  if (existingPhone) throw new AppError('A customer with this phone number already exists.', 409);

  if (data.email) {
    const existingEmail = await prisma.customer.findUnique({ where: { email: data.email.trim().toLowerCase() } });
    if (existingEmail) throw new AppError('A customer with this email already exists.', 409);
  }

  return prisma.$transaction(async (tx) => {
    const count = await tx.customer.count();
    const customerCode = `CUST-${String(count + 1001).padStart(4, '0')}`;

    const customer = await tx.customer.create({
      data: {
        customerCode,
        fullName: data.fullName.trim(),
        phone: data.phone.trim(),
        email: data.email ? data.email.trim().toLowerCase() : null,
        creditLimit: data.creditLimit ?? 5000,
        isActive: data.isActive ?? true,
        addresses: data.address
          ? {
              create: {
                ...data.address,
                isDefault: true,
              },
            }
          : undefined,
      },
      include: { addresses: true },
    });

    let loyaltyAccount = null;
    if (data.enrollLoyalty !== false) {
      const loyaltyCount = await tx.loyaltyAccount.count();
      loyaltyAccount = await tx.loyaltyAccount.create({
        data: {
          customerId: customer.id,
          membershipNo: `MEM-${String(loyaltyCount + 10001).padStart(5, '0')}`,
          tier: 'BRONZE',
          pointsBalance: 0,
          lifetimePoints: 0,
        },
      });
    }

    await createAuditLog(
      {
        userId,
        action: 'CREATE',
        module: 'CUSTOMERS',
        entityType: 'CUSTOMER',
        entityId: customer.id,
        summary: `Registered customer ${customer.fullName} (${customer.phone})`,
        ipAddress,
      },
      tx
    );

    return { ...customer, loyaltyAccount, outstandingCredit: 0 };
  });
}

async function updateCustomer(id, data, userId, ipAddress) {
  const customerId = Number(id);
  const existing = await prisma.customer.findUnique({ where: { id: customerId } });
  if (!existing) throw new AppError('Customer not found.', 404);

  const updated = await prisma.customer.update({
    where: { id: customerId },
    data: {
      fullName: data.fullName ? data.fullName.trim() : existing.fullName,
      phone: data.phone ? data.phone.trim() : existing.phone,
      email: data.email !== undefined ? (data.email ? data.email.trim().toLowerCase() : null) : existing.email,
      creditLimit: data.creditLimit !== undefined ? data.creditLimit : existing.creditLimit,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
    },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'CUSTOMERS',
    entityType: 'CUSTOMER',
    entityId: customerId,
    summary: `Updated customer ${updated.fullName}`,
    ipAddress,
  });

  return updated;
}

async function recordCreditPayment(data, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({ where: { id: data.customerId } });
    if (!customer) throw new AppError('Customer not found.', 404);

    const { balance } = await getCustomerOutstandingCredit(customer.id, tx);
    if (balance <= 0) {
      throw new AppError('Customer has no outstanding credit balance.', 400);
    }

    const payAmount = roundMoney(Number(data.amount));
    if (payAmount > balance + 0.01) {
      throw new AppError(`Payment Rs. ${payAmount} exceeds outstanding balance Rs. ${balance}.`, 400);
    }

    const newBalance = roundMoney(Math.max(0, balance - payAmount));
    const ledgerCount = await tx.customerLedger.count();
    const receiptNumber = `CR-${String(ledgerCount + 1001).padStart(5, '0')}`;

    const entry = await tx.customerLedger.create({
      data: {
        customerId: customer.id,
        entryType: 'PAYMENT_RECEIVED',
        debit: 0,
        credit: payAmount,
        balanceAfter: newBalance,
        paymentMethod: data.paymentMethod,
        receiptNumber,
        referenceType: 'CREDIT_PAYMENT',
        notes: data.notes || `Credit payment received via ${data.paymentMethod}`,
        createdById: userId,
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'CREDIT_ENTRY',
        module: 'CREDIT',
        entityType: 'CUSTOMER_LEDGER',
        entityId: entry.id,
        summary: `Received Rs. ${payAmount} from ${customer.fullName} (Balance: Rs. ${balance} -> Rs. ${newBalance})`,
        ipAddress,
      },
      tx
    );

    return {
      entry,
      previousBalance: balance,
      paidAmount: payAmount,
      newBalance,
      customer: { id: customer.id, fullName: customer.fullName, phone: customer.phone },
    };
  });
}

async function getCreditDashboard() {
  const customers = await prisma.customer.findMany({
    include: {
      ledgerEntries: {
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 1,
      },
    },
    orderBy: { fullName: 'asc' },
  });

  const now = new Date();
  let totalOutstanding = 0;
  let overdueAmount = 0;
  let overdueCount = 0;
  const debtors = [];

  for (const c of customers) {
    const latest = c.ledgerEntries[0];
    const balance = roundMoney(Number(latest?.balanceAfter || 0));
    if (balance > 0) {
      totalOutstanding = roundMoney(totalOutstanding + balance);
      const { daysOverdue, agingBucket } = classifyOverdueBucket(latest?.dueDate, now);
      const isOverdue = daysOverdue > 0;
      if (isOverdue) {
        overdueCount += 1;
        overdueAmount = roundMoney(overdueAmount + balance);
      }
      debtors.push({
        id: c.id,
        customerCode: c.customerCode,
        fullName: c.fullName,
        phone: c.phone,
        creditLimit: Number(c.creditLimit),
        outstandingBalance: balance,
        dueDate: latest?.dueDate || null,
        isOverdue,
        daysOverdue,
        agingBucket,
        lastActivityAt: latest?.createdAt || c.createdAt,
      });
    }
  }

  const recentEntries = await prisma.customerLedger.findMany({
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: 40,
    include: {
      customer: { select: { id: true, fullName: true, phone: true } },
      createdBy: { select: { fullName: true } },
    },
  });

  return {
    summary: {
      totalOutstanding,
      overdueAmount,
      activeDebtorsCount: debtors.length,
      overdueCount,
    },
    debtors: debtors.sort((a, b) => b.daysOverdue - a.daysOverdue || b.outstandingBalance - a.outstandingBalance),
    recentEntries,
  };
}

async function getLoyaltyOverview() {
  const [settings, accounts, recentTransactions] = await Promise.all([
    prisma.storeSettings.findUnique({ where: { id: 1 } }),
    prisma.loyaltyAccount.findMany({
      include: { customer: { select: { id: true, fullName: true, phone: true, customerCode: true } } },
      orderBy: { pointsBalance: 'desc' },
    }),
    prisma.loyaltyTransaction.findMany({
      orderBy: { createdAt: 'desc' },
      take: 40,
      include: {
        loyaltyAccount: {
          include: { customer: { select: { fullName: true, phone: true } } },
        },
        sale: { select: { invoiceNumber: true } },
      },
    }),
  ]);

  return {
    config: {
      pointsPer100: settings?.loyaltyPointsPer100 ?? 2,
      pointValueInr: Number(settings?.loyaltyPointValueInr ?? 1),
      minRedeemPoints: settings?.loyaltyMinRedeemPoints ?? 50,
      silverTierPoints: settings?.silverTierPoints ?? 500,
      goldTierPoints: settings?.goldTierPoints ?? 1500,
      platinumTierPoints: settings?.platinumTierPoints ?? 3500,
    },
    summary: {
      totalMembers: accounts.length,
      totalActivePoints: accounts.reduce((sum, a) => sum + a.pointsBalance, 0),
      tierBreakdown: {
        BRONZE: accounts.filter((a) => a.tier === 'BRONZE').length,
        SILVER: accounts.filter((a) => a.tier === 'SILVER').length,
        GOLD: accounts.filter((a) => a.tier === 'GOLD').length,
        PLATINUM: accounts.filter((a) => a.tier === 'PLATINUM').length,
      },
    },
    accounts,
    recentTransactions,
  };
}

async function enrollOrAdjustLoyalty({ customerId, points, description }, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id: customerId },
      include: { loyaltyAccount: true },
    });
    if (!customer) throw new AppError('Customer not found.', 404);

    const settings = await tx.storeSettings.findUnique({ where: { id: 1 } });
    let account = customer.loyaltyAccount;
    if (!account) {
      const count = await tx.loyaltyAccount.count();
      account = await tx.loyaltyAccount.create({
        data: {
          customerId: customer.id,
          membershipNo: `MEM-${String(count + 10001).padStart(5, '0')}`,
        },
      });
    }

    const nextBalance = account.pointsBalance + points;
    if (nextBalance < 0) {
      throw new AppError('Loyalty points balance cannot go negative.', 400);
    }

    const nextLifetime = points > 0 ? account.lifetimePoints + points : account.lifetimePoints;
    const nextTier = determineLoyaltyTier(nextLifetime, settings);

    const updated = await tx.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        pointsBalance: nextBalance,
        lifetimePoints: nextLifetime,
        tier: nextTier,
      },
    });

    await tx.loyaltyTransaction.create({
      data: {
        loyaltyAccountId: account.id,
        type: 'ADJUSTMENT',
        points,
        rupeeValue: roundMoney(Math.abs(points) * Number(settings?.loyaltyPointValueInr || 1)),
        description,
      },
    });

    await createAuditLog(
      {
        userId,
        action: 'UPDATE',
        module: 'LOYALTY',
        entityType: 'LOYALTY_ACCOUNT',
        entityId: account.id,
        summary: `Adjusted ${points} points for ${customer.fullName}: ${description}`,
        ipAddress,
      },
      tx
    );

    return updated;
  });
}

module.exports = {
  getCustomerOutstandingCredit,
  determineLoyaltyTier,
  classifyOverdueBucket,
  listCustomers,
  getCustomerDetails,
  createCustomer,
  updateCustomer,
  recordCreditPayment,
  getCreditDashboard,
  getLoyaltyOverview,
  enrollOrAdjustLoyalty,
};
