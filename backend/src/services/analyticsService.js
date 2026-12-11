const prisma = require('../config/db');
const { roundMoney } = require('../utils/formatters');
const { computeProductStock } = require('./productService');

function resolveDateRange(preset = 'last30', startDateStr, endDateStr) {
  const now = new Date();
  let start = new Date(now);
  let end = new Date(now);
  end.setHours(23, 59, 59, 999);

  switch (preset) {
    case 'today':
      start.setHours(0, 0, 0, 0);
      break;
    case 'yesterday':
      start.setDate(start.getDate() - 1);
      start.setHours(0, 0, 0, 0);
      end = new Date(start);
      end.setHours(23, 59, 59, 999);
      break;
    case 'last7':
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      break;
    case 'thisMonth':
      start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
      break;
    case 'prevMonth':
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
      end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      break;
    case 'thisYear':
      start = new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0);
      break;
    case 'custom':
      if (startDateStr) {
        start = new Date(startDateStr);
        start.setHours(0, 0, 0, 0);
      } else {
        start.setDate(start.getDate() - 29);
        start.setHours(0, 0, 0, 0);
      }
      if (endDateStr) {
        end = new Date(endDateStr);
        end.setHours(23, 59, 59, 999);
      }
      break;
    case 'last30':
    default:
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      break;
  }

  return { start, end };
}

function isoDateKey(d) {
  const dt = new Date(d);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function computeTrendPct(current, previous) {
  const curr = Number(current || 0);
  const prev = Number(previous || 0);
  if (prev <= 0) return curr > 0 ? 100 : 0;
  return Number((((curr - prev) / prev) * 100).toFixed(1));
}

async function getDashboardOverview() {
  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);
  const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
  const prevMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
  const in30Days = new Date(now.getTime() + 30 * 86400000);
  const fourteenDaysAgo = new Date(now);
  fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 13);
  fourteenDaysAgo.setHours(0, 0, 0, 0);

  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [
    todaySales,
    products,
    nearExpiryBatches,
    receiptsAgg,
    returnsAgg,
    supplierPayAgg,
    customersWithLedger,
    pendingOnlineOrders,
    recentSalesForCharts,
    sixMonthSales,
    paymentDistRows,
    thisMonthSalesAgg,
    prevMonthSalesAgg,
    thisMonthReceiptsAgg,
    prevMonthReceiptsAgg,
    thisMonthExpensesAgg,
    prevMonthExpensesAgg,
    latestSales,
    latestReceipts,
    latestOnlineOrders,
    latestCreditPayments,
    supplierCount,
    staffCount,
    storeSettings,
    purchaseOrdersAll,
  ] = await Promise.all([
    prisma.sale.findMany({
      where: { createdAt: { gte: todayStart }, status: { not: 'CANCELLED' } },
      include: { items: true },
    }),
    prisma.product.findMany({
      where: { isActive: true },
      include: {
        category: true,
        batches: { where: { status: { not: 'DISCARDED' } } },
      },
    }),
    prisma.productBatch.findMany({
      where: {
        status: 'ACTIVE',
        availableQty: { gt: 0 },
        expiryDate: { not: null, lte: in30Days },
      },
      include: { product: { select: { name: true, sku: true } } },
      orderBy: { expiryDate: 'asc' },
    }),
    prisma.goodsReceipt.aggregate({ _sum: { totalAmount: true } }),
    prisma.purchaseReturn.aggregate({ _sum: { totalAmount: true } }),
    prisma.supplierPayment.aggregate({ _sum: { amount: true } }),
    prisma.customer.findMany({
      include: {
        ledgerEntries: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
    }),
    prisma.onlineOrder.count({ where: { status: { in: ['PENDING', 'CONFIRMED', 'PREPARING'] } } }),
    prisma.sale.findMany({
      where: { createdAt: { gte: fourteenDaysAgo }, status: { not: 'CANCELLED' } },
      include: {
        items: {
          include: { product: { include: { category: true } } },
        },
      },
    }),
    prisma.sale.findMany({
      where: { createdAt: { gte: sixMonthsAgo }, status: { not: 'CANCELLED' } },
      select: { createdAt: true, totalAmount: true, subtotal: true },
    }),
    prisma.payment.findMany({
      where: { status: 'PAID', paidAt: { gte: fourteenDaysAgo } },
      select: { method: true, amount: true },
    }),
    prisma.sale.aggregate({
      where: { createdAt: { gte: thisMonthStart }, status: { not: 'CANCELLED' } },
      _sum: { totalAmount: true },
    }),
    prisma.sale.aggregate({
      where: { createdAt: { gte: prevMonthStart, lt: thisMonthStart }, status: { not: 'CANCELLED' } },
      _sum: { totalAmount: true },
    }),
    prisma.goodsReceipt.aggregate({
      where: { receivedDate: { gte: thisMonthStart } },
      _sum: { totalAmount: true },
    }),
    prisma.goodsReceipt.aggregate({
      where: { receivedDate: { gte: prevMonthStart, lt: thisMonthStart } },
      _sum: { totalAmount: true },
    }),
    prisma.expense.aggregate({
      where: { expenseDate: { gte: thisMonthStart } },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { expenseDate: { gte: prevMonthStart, lt: thisMonthStart } },
      _sum: { amount: true },
    }),
    prisma.sale.findMany({
      orderBy: { createdAt: 'desc' },
      take: 4,
      select: {
        id: true,
        invoiceNumber: true,
        totalAmount: true,
        status: true,
        createdAt: true,
        customer: { select: { fullName: true } },
      },
    }),
    prisma.goodsReceipt.findMany({
      orderBy: { receivedDate: 'desc' },
      take: 3,
      select: {
        id: true,
        receiptNumber: true,
        totalAmount: true,
        receivedDate: true,
        supplier: { select: { businessName: true } },
      },
    }),
    prisma.onlineOrder.findMany({
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: {
        id: true,
        orderNumber: true,
        totalAmount: true,
        status: true,
        createdAt: true,
        customer: { select: { fullName: true } },
      },
    }),
    prisma.customerLedger.findMany({
      where: { entryType: 'PAYMENT_RECEIVED' },
      orderBy: { createdAt: 'desc' },
      take: 3,
      select: {
        id: true,
        receiptNumber: true,
        credit: true,
        createdAt: true,
        customer: { select: { fullName: true } },
      },
    }),
    prisma.supplier.count({ where: { isActive: true } }),
    prisma.user.count({ where: { isActive: true } }),
    prisma.storeSettings.findUnique({ where: { id: 1 } }),
    prisma.purchaseOrder.findMany({
      where: { status: { not: 'CANCELLED' } },
      select: { trackingStatus: true },
    }),
  ]);

  // Today's KPIs
  let todaySalesTotal = 0;
  let todayGrossProfit = 0;
  for (const s of todaySales) {
    todaySalesTotal += Number(s.totalAmount);
    for (const item of s.items) {
      const revenueNet = Number(item.totalAmount) - Number(item.taxAmount);
      const cost = Number(item.costPrice) * Number(item.quantity);
      todayGrossProfit += revenueNet - cost;
    }
  }

  // Inventory KPIs
  let totalInventoryValue = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let inStockCount = 0;
  const lowStockItems = [];
  for (const p of products) {
    const stock = computeProductStock(p.batches);
    const val = p.batches
      .filter((b) => b.status === 'ACTIVE' && (!b.expiryDate || new Date(b.expiryDate) > now))
      .reduce((sum, b) => sum + Number(b.availableQty) * Number(b.costPrice), 0);
    totalInventoryValue += val;
    if (stock.availableStock <= 0) outOfStockCount += 1;
    else if (stock.availableStock <= Number(p.minStockLevel)) inStockCount += 0;
    else inStockCount += 1;
    if (stock.availableStock <= Number(p.minStockLevel)) {
      lowStockCount += 1;
      lowStockItems.push({
        id: p.id,
        name: p.name,
        sku: p.sku,
        availableStock: stock.availableStock,
        minStockLevel: Number(p.minStockLevel),
      });
    }
  }

  const supplierOrderPipeline = {
    TO_ORDER: purchaseOrdersAll.filter((po) => po.trackingStatus === 'TO_ORDER').length,
    DELIVERY_IN_PROGRESS: purchaseOrdersAll.filter((po) => po.trackingStatus === 'DELIVERY_IN_PROGRESS').length,
    RECEIVED: purchaseOrdersAll.filter((po) => po.trackingStatus === 'RECEIVED').length,
    VERIFIED: purchaseOrdersAll.filter((po) => po.trackingStatus === 'VERIFIED').length,
  };
  const expiredCount = nearExpiryBatches.filter((b) => new Date(b.expiryDate) <= now).length;

  const pendingSupplierPayments = roundMoney(
    Math.max(
      0,
      Number(receiptsAgg._sum.totalAmount || 0) -
        Number(returnsAgg._sum.totalAmount || 0) -
        Number(supplierPayAgg._sum.amount || 0)
    )
  );

  const outstandingCustomerCredit = roundMoney(
    customersWithLedger.reduce(
      (sum, c) => sum + Number(c.ledgerEntries[0]?.balanceAfter || 0),
      0
    )
  );

  // Daily trend (last 14 days)
  const dailyMap = new Map();
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = isoDateKey(d);
    dailyMap.set(key, {
      date: key,
      label: `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`,
      revenue: 0,
      grossProfit: 0,
      transactions: 0,
    });
  }

  const categoryMap = new Map();
  const productSalesMap = new Map();

  for (const s of recentSalesForCharts) {
    const key = isoDateKey(s.createdAt);
    const bucket = dailyMap.get(key);
    let saleProfit = 0;
    for (const item of s.items) {
      const netRev = Number(item.totalAmount) - Number(item.taxAmount);
      const cost = Number(item.costPrice) * Number(item.quantity);
      saleProfit += netRev - cost;

      const catName = item.product?.category?.name || 'Uncategorized';
      categoryMap.set(catName, roundMoney((categoryMap.get(catName) || 0) + Number(item.totalAmount)));

      const prevP = productSalesMap.get(item.productId) || {
        id: item.productId,
        name: item.product?.name || 'Product',
        sku: item.product?.sku || '',
        qty: 0,
        revenue: 0,
      };
      prevP.qty = Number((prevP.qty + Number(item.quantity)).toFixed(2));
      prevP.revenue = roundMoney(prevP.revenue + Number(item.totalAmount));
      productSalesMap.set(item.productId, prevP);
    }

    if (bucket) {
      bucket.revenue = roundMoney(bucket.revenue + Number(s.totalAmount));
      bucket.grossProfit = roundMoney(bucket.grossProfit + saleProfit);
      bucket.transactions += 1;
    }
  }

  // Weekly comparison (this 7 days vs previous 7 days)
  const dailyValues = Array.from(dailyMap.values());
  const weeklyComparison = [];
  for (let i = 0; i < 7; i += 1) {
    weeklyComparison.push({
      day: `Day ${i + 1}`,
      currentWeek: dailyValues[7 + i]?.revenue || 0,
      previousWeek: dailyValues[i]?.revenue || 0,
    });
  }

  // Monthly revenue (6 months)
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyMap = new Map();
  for (let i = 5; i >= 0; i -= 1) {
    const m = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, '0')}`;
    monthlyMap.set(key, { month: `${monthNames[m.getMonth()]} ${String(m.getFullYear()).slice(-2)}`, revenue: 0 });
  }
  for (const s of sixMonthSales) {
    const dt = new Date(s.createdAt);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    if (monthlyMap.has(key)) {
      monthlyMap.get(key).revenue = roundMoney(monthlyMap.get(key).revenue + Number(s.totalAmount));
    }
  }

  // Payment method distribution
  const payMap = new Map();
  for (const p of paymentDistRows) {
    payMap.set(p.method, roundMoney((payMap.get(p.method) || 0) + Number(p.amount)));
  }

  const thisMonthRevenue = roundMoney(Number(thisMonthSalesAgg._sum.totalAmount || 0));
  const prevMonthRevenue = roundMoney(Number(prevMonthSalesAgg._sum.totalAmount || 0));
  const thisMonthPurchases = roundMoney(Number(thisMonthReceiptsAgg._sum.totalAmount || 0));
  const prevMonthPurchases = roundMoney(Number(prevMonthReceiptsAgg._sum.totalAmount || 0));
  const thisMonthExpenses = roundMoney(Number(thisMonthExpensesAgg._sum.amount || 0));
  const prevMonthExpenses = roundMoney(Number(prevMonthExpensesAgg._sum.amount || 0));

  const recentActivity = [
    ...latestSales.map((s) => ({
      id: `sale-${s.id}`,
      type: 'SALE',
      title: `Invoice ${s.invoiceNumber}`,
      subtitle: s.customer?.fullName || 'Walk-in Customer',
      amount: Number(s.totalAmount),
      timestamp: s.createdAt,
      status: s.status,
      to: '/sales',
    })),
    ...latestReceipts.map((r) => ({
      id: `grn-${r.id}`,
      type: 'PURCHASE',
      title: `Goods Receipt ${r.receiptNumber}`,
      subtitle: r.supplier?.businessName || 'Supplier Delivery',
      amount: Number(r.totalAmount),
      timestamp: r.receivedDate,
      status: 'RECEIVED',
      to: '/purchases',
    })),
    ...latestOnlineOrders.map((o) => ({
      id: `order-${o.id}`,
      type: 'ORDER',
      title: `Online Order ${o.orderNumber}`,
      subtitle: o.customer?.fullName || 'Storefront Customer',
      amount: Number(o.totalAmount),
      timestamp: o.createdAt,
      status: o.status,
      to: '/online-orders',
    })),
    ...latestCreditPayments.map((c) => ({
      id: `credit-${c.id}`,
      type: 'COLLECTION',
      title: `Credit Payment ${c.receiptNumber || ''}`.trim(),
      subtitle: c.customer?.fullName || 'Customer Settlement',
      amount: Number(c.credit),
      timestamp: c.createdAt,
      status: 'PAID',
      to: '/credit',
    })),
  ]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 8);

  return {
    kpis: {
      todaySales: roundMoney(todaySalesTotal),
      todayTransactions: todaySales.length,
      todayGrossProfit: roundMoney(todayGrossProfit),
      totalProducts: products.length,
      totalInventoryValue: roundMoney(totalInventoryValue),
      lowStockCount,
      nearingExpiryCount: nearExpiryBatches.length,
      pendingSupplierPayments,
      outstandingCustomerCredit,
      pendingOnlineOrders,
    },
    financialSummary: {
      toReceive: outstandingCustomerCredit,
      toGive: pendingSupplierPayments,
      netBalance: roundMoney(outstandingCustomerCredit - pendingSupplierPayments),
      thisMonthRevenue,
      prevMonthRevenue,
      revenueTrendPct: computeTrendPct(thisMonthRevenue, prevMonthRevenue),
      thisMonthPurchases,
      prevMonthPurchases,
      purchasesTrendPct: computeTrendPct(thisMonthPurchases, prevMonthPurchases),
      thisMonthExpenses,
      prevMonthExpenses,
      expensesTrendPct: computeTrendPct(thisMonthExpenses, prevMonthExpenses),
      netMonthlyCashflow: roundMoney(thisMonthRevenue - thisMonthPurchases - thisMonthExpenses),
    },
    setupChecklist: {
      hasProducts: products.length > 0,
      hasSuppliers: supplierCount > 0,
      hasCustomers: customersWithLedger.length > 0,
      hasStaff: staffCount > 1,
      isStoreConfigured: Boolean(storeSettings?.storeName && storeSettings?.gstin),
    },
    recentActivity,
    stockSummary: {
      totalSkus: products.length,
      inStockCount,
      lowStockCount,
      outOfStockCount,
      expiringSoonCount: nearExpiryBatches.length - expiredCount,
      expiredCount,
    },
    supplierOrderPipeline,
    charts: {
      dailyTrend: dailyValues,
      weeklyComparison,
      monthlyRevenue: Array.from(monthlyMap.values()),
      categorySales: Array.from(categoryMap.entries())
        .map(([name, value]) => ({ name, value }))
        .sort((a, b) => b.value - a.value),
      topSellingProducts: Array.from(productSalesMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 8),
      paymentDistribution: Array.from(payMap.entries()).map(([method, amount]) => ({
        method,
        amount,
      })),
    },
    alerts: {
      lowStockItems: lowStockItems.slice(0, 6),
      nearExpiryBatches: nearExpiryBatches.slice(0, 6),
    },
  };
}

async function getAnalyticsReport(query = {}) {
  const { start, end } = resolveDateRange(query.preset, query.startDate, query.endDate);

  const [sales, expenses, goodsReceipts, allProducts, suppliers, customers] = await Promise.all([
    prisma.sale.findMany({
      where: { createdAt: { gte: start, lte: end }, status: { not: 'CANCELLED' } },
      include: {
        items: { include: { product: { include: { category: true } } } },
        payments: true,
        customer: { select: { id: true, fullName: true, phone: true } },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.expense.findMany({
      where: { expenseDate: { gte: start, lte: end } },
      orderBy: { expenseDate: 'desc' },
    }),
    prisma.goodsReceipt.findMany({
      where: { receivedDate: { gte: start, lte: end } },
      include: { supplier: { select: { businessName: true } } },
    }),
    prisma.product.findMany({
      include: {
        category: true,
        unit: true,
        batches: { where: { status: { not: 'DISCARDED' } } },
      },
    }),
    prisma.supplier.findMany({
      include: {
        goodsReceipts: { select: { totalAmount: true } },
        payments: { select: { amount: true } },
        purchaseReturns: { select: { totalAmount: true } },
      },
    }),
    prisma.customer.findMany({
      include: {
        sales: { where: { status: { not: 'CANCELLED' } }, select: { totalAmount: true } },
        ledgerEntries: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
    }),
  ]);

  let grossRevenue = 0;
  let netRevenueExclTax = 0;
  let totalTaxCollected = 0;
  let totalCogs = 0;

  const dailyBuckets = new Map();
  const productPerf = new Map();
  const categoryPerf = new Map();
  const paymentBreakdown = new Map();

  for (const s of sales) {
    grossRevenue = roundMoney(grossRevenue + Number(s.totalAmount));
    totalTaxCollected = roundMoney(totalTaxCollected + Number(s.taxAmount));

    let saleNet = 0;
    let saleCogs = 0;

    for (const item of s.items) {
      const lineNet = Number(item.totalAmount) - Number(item.taxAmount);
      const lineCost = Number(item.costPrice) * Number(item.quantity);
      const lineProfit = lineNet - lineCost;

      saleNet += lineNet;
      saleCogs += lineCost;

      const pEntry = productPerf.get(item.productId) || {
        productId: item.productId,
        name: item.product?.name || 'Product',
        sku: item.product?.sku || '',
        category: item.product?.category?.name || '-',
        quantitySold: 0,
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
      };
      pEntry.quantitySold = Number((pEntry.quantitySold + Number(item.quantity)).toFixed(2));
      pEntry.revenue = roundMoney(pEntry.revenue + Number(item.totalAmount));
      pEntry.cogs = roundMoney(pEntry.cogs + lineCost);
      pEntry.grossProfit = roundMoney(pEntry.grossProfit + lineProfit);
      productPerf.set(item.productId, pEntry);

      const catName = item.product?.category?.name || 'Uncategorized';
      const cEntry = categoryPerf.get(catName) || { category: catName, revenue: 0, grossProfit: 0, qty: 0 };
      cEntry.revenue = roundMoney(cEntry.revenue + Number(item.totalAmount));
      cEntry.grossProfit = roundMoney(cEntry.grossProfit + lineProfit);
      cEntry.qty = Number((cEntry.qty + Number(item.quantity)).toFixed(2));
      categoryPerf.set(catName, cEntry);
    }

    netRevenueExclTax = roundMoney(netRevenueExclTax + saleNet);
    totalCogs = roundMoney(totalCogs + saleCogs);

    const dayKey = isoDateKey(s.createdAt);
    const dBucket = dailyBuckets.get(dayKey) || { date: dayKey, revenue: 0, grossProfit: 0, transactions: 0 };
    dBucket.revenue = roundMoney(dBucket.revenue + Number(s.totalAmount));
    dBucket.grossProfit = roundMoney(dBucket.grossProfit + (saleNet - saleCogs));
    dBucket.transactions += 1;
    dailyBuckets.set(dayKey, dBucket);

    for (const p of s.payments) {
      if (p.status === 'PAID' || p.method === 'CREDIT') {
        paymentBreakdown.set(p.method, roundMoney((paymentBreakdown.get(p.method) || 0) + Number(p.amount)));
      }
    }
  }

  const totalExpenses = roundMoney(expenses.reduce((sum, e) => sum + Number(e.amount), 0));
  const grossProfit = roundMoney(netRevenueExclTax - totalCogs);
  const netProfit = roundMoney(grossProfit - totalExpenses);
  const totalPurchases = roundMoney(goodsReceipts.reduce((sum, g) => sum + Number(g.totalAmount), 0));

  const productList = Array.from(productPerf.values());
  const top10Products = [...productList].sort((a, b) => b.revenue - a.revenue).slice(0, 10);

  // Slow-moving: active products with lowest/zero sales in range that still have stock
  const soldQtyByProduct = new Map(productList.map((p) => [p.productId, p.quantitySold]));
  const slowMovingProducts = allProducts
    .map((p) => {
      const stock = computeProductStock(p.batches);
      return {
        productId: p.id,
        name: p.name,
        sku: p.sku,
        availableStock: stock.availableStock,
        quantitySold: soldQtyByProduct.get(p.id) || 0,
      };
    })
    .filter((p) => p.availableStock > 0)
    .sort((a, b) => a.quantitySold - b.quantitySold)
    .slice(0, 10);

  const inventoryValuation = allProducts.map((p) => {
    const stock = computeProductStock(p.batches);
    const costVal = p.batches
      .filter((b) => b.status === 'ACTIVE')
      .reduce((s, b) => s + Number(b.availableQty) * Number(b.costPrice), 0);
    return {
      productId: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category?.name,
      availableStock: stock.availableStock,
      minStockLevel: Number(p.minStockLevel),
      costValue: roundMoney(costVal),
      retailValue: roundMoney(stock.availableStock * Number(p.sellingPrice)),
    };
  });

  const supplierPaymentReport = suppliers.map((s) => {
    const totalPurchased = roundMoney(
      s.goodsReceipts.reduce((a, r) => a + Number(r.totalAmount), 0) -
        s.purchaseReturns.reduce((a, r) => a + Number(r.totalAmount), 0)
    );
    const totalPaid = roundMoney(s.payments.reduce((a, p) => a + Number(p.amount), 0));
    return {
      supplierId: s.id,
      businessName: s.businessName,
      totalPurchased,
      totalPaid,
      outstanding: roundMoney(Math.max(0, totalPurchased - totalPaid)),
    };
  });

  const customerReport = customers
    .map((c) => ({
      customerId: c.id,
      fullName: c.fullName,
      phone: c.phone,
      totalOrders: c.sales.length,
      totalSpending: roundMoney(c.sales.reduce((a, s) => a + Number(s.totalAmount), 0)),
      outstandingCredit: roundMoney(Number(c.ledgerEntries[0]?.balanceAfter || 0)),
    }))
    .sort((a, b) => b.totalSpending - a.totalSpending);

  return {
    period: { start, end },
    financialSummary: {
      grossRevenue,
      netRevenueExclTax,
      totalTaxCollected,
      cogs: roundMoney(totalCogs),
      grossProfit,
      totalExpenses,
      netProfit,
      totalPurchases,
      transactionCount: sales.length,
      averageBillValue: sales.length ? roundMoney(grossRevenue / sales.length) : 0,
    },
    trends: Array.from(dailyBuckets.values()),
    top10Products,
    slowMovingProducts,
    productSales: productList.sort((a, b) => b.revenue - a.revenue),
    categorySales: Array.from(categoryPerf.values()).sort((a, b) => b.revenue - a.revenue),
    paymentDistribution: Array.from(paymentBreakdown.entries()).map(([method, amount]) => ({ method, amount })),
    expenses,
    inventoryValuation,
    lowStockReport: inventoryValuation.filter((i) => i.availableStock <= i.minStockLevel),
    supplierPaymentReport,
    customerReport,
  };
}

module.exports = {
  computeTrendPct,
  getDashboardOverview,
  getAnalyticsReport,
};
