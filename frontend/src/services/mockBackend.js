import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { buildInitialMockDb } from './mockSeedData.js';
import { PRODUCT_TA } from '../i18n/catalogTa.js';
import { APP_DEFAULTS, getCurrentYear } from '../config/constants.js';

const DB_STORAGE_KEY = 'grozify_standalone_db_v1';

const roundMoney = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;
const roundQty = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 1000) / 1000;
const slugify = (s) => String(s || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function toLocalDayKey(input) {
  const d = new Date(input);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function toLocalMonthKey(input) {
  return toLocalDayKey(input).slice(0, 7);
}

function nextId(arr) {
  return arr.reduce((m, item) => Math.max(m, Number(item.id) || 0), 0) + 1;
}

class HttpError extends Error {
  constructor(status, message, errors = null) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

let dbCache = null;
let saveHook = null;
let disableLocalStorage = false;

export function configureExternalDb({ hook = null, disableStorage = false } = {}) {
  saveHook = hook;
  disableLocalStorage = disableStorage;
}

export function setDbCache(db) {
  dbCache = db ? ensureDbMigrations(db) : null;
}

export function getDbCache() {
  return dbCache;
}

function defaultNotifSubtasks(category) {
  if (category === 'LOW_STOCK') {
    return [
      { id: 'st-1', text: 'Verify physical shelf stock count', done: false },
      { id: 'st-2', text: 'Place restock order with supplier', done: false },
    ];
  }
  if (category === 'EXPIRY') {
    return [
      { id: 'st-1', text: 'Inspect batch on shelf & separate affected units', done: false },
      { id: 'st-2', text: 'Apply clearance discount or discard expired stock', done: false },
    ];
  }
  if (category === 'BILL') {
    return [
      { id: 'st-1', text: 'Confirm payment collected & stock deducted', done: true },
      { id: 'st-2', text: 'Download or share customer GST bill PDF', done: false },
    ];
  }
  if (category === 'ONLINE_ORDER') {
    return [
      { id: 'st-1', text: 'Confirm ordered items & stock availability', done: false },
      { id: 'st-2', text: 'Generate bill & dispatch order', done: false },
    ];
  }
  return [{ id: 'st-1', text: 'Review alert and take action', done: false }];
}

function pushInboxNotification(db, payload) {
  db.notifications = db.notifications || [];
  if (payload.entityType && payload.entityId && payload.category !== 'BILL') {
    const existing = db.notifications.find(
      (n) => n.category === payload.category && n.entityType === payload.entityType && n.entityId === payload.entityId && !n.isCompleted
    );
    if (existing) {
      const changed = existing.title !== payload.title || existing.message !== payload.message;
      existing.title = payload.title;
      existing.message = payload.message;
      existing.severity = payload.severity || existing.severity;
      if (payload.metadata) existing.metadata = payload.metadata;
      if (changed) {
        existing.isRead = false;
        existing.createdAt = new Date().toISOString();
      }
      return existing;
    }
  }
  const item = {
    id: nextId(db.notifications),
    category: payload.category,
    severity: payload.severity || 'INFO',
    title: payload.title,
    message: payload.message,
    entityType: payload.entityType || null,
    entityId: payload.entityId || null,
    isRead: false,
    isCompleted: false,
    metadata: payload.metadata || null,
    subtasks: payload.subtasks || defaultNotifSubtasks(payload.category),
    createdAt: new Date().toISOString(),
    isDemo: false,
  };
  db.notifications.unshift(item);
  return item;
}

function syncProductInventoryAlerts(db, productId) {
  const prod = db.products.find((p) => p.id === productId && p.isActive);
  if (!prod) return;
  const ep = enrichProduct(db, prod);
  if (ep.isLowStock) {
    pushInboxNotification(db, {
      category: 'LOW_STOCK',
      severity: ep.availableStock === 0 ? 'CRITICAL' : 'WARNING',
      title: ep.availableStock === 0 ? `Out of stock: ${ep.name}` : `Low stock: ${ep.name}`,
      message: `${ep.name} (${ep.sku}) has ${ep.availableStock} ${ep.unit?.shortCode || ''} left (min: ${ep.minStockLevel}).`,
      entityType: 'PRODUCT',
      entityId: ep.id,
      metadata: { productId: ep.id, productName: ep.name, supplierId: ep.suppliers?.[0]?.id || null },
    });
  }
  const alertDays = Number(db.settings?.expiryAlertDays || 7);
  const now = Date.now();
  const batches = db.batches.filter(
    (b) => b.productId === prod.id && b.status === 'ACTIVE' && Number(b.availableQty) > 0 && b.expiryDate
  );
  batches.forEach((b) => {
    const daysLeft = Math.ceil((new Date(b.expiryDate).getTime() - now) / (1000 * 60 * 60 * 24));
    if (daysLeft <= alertDays) {
      const isExp = daysLeft <= 0;
      pushInboxNotification(db, {
        category: 'EXPIRY',
        severity: isExp ? 'CRITICAL' : 'WARNING',
        title: isExp ? `Expired Batch: ${ep.name}` : `Expiring in ${daysLeft}d: ${ep.name}`,
        message: `Batch ${b.batchNumber} (${b.availableQty} ${ep.unit?.shortCode || ''}) ${isExp ? 'expired' : 'expires'} on ${new Date(b.expiryDate).toLocaleDateString('en-IN')}.`,
        entityType: 'PRODUCT_BATCH',
        entityId: b.id,
        metadata: { batchId: b.id, productId: ep.id, productName: ep.name, expiryDate: b.expiryDate },
      });
    }
  });
}

function ensureDbMigrations(db) {
  if (!Array.isArray(db.supplierProducts)) {
    const map = new Map();
    let idSeq = 1;
    (db.batches || []).forEach((b) => {
      if (b.supplierId && b.productId) {
        const key = `${b.supplierId}:${b.productId}`;
        if (!map.has(key)) {
          map.set(key, {
            id: idSeq++,
            supplierId: b.supplierId,
            productId: b.productId,
            supplyPrice: Number(b.costPrice || 0),
            isPreferred: true,
          });
        }
      }
    });
    db.supplierProducts = Array.from(map.values());
  }
  (db.purchaseOrders || []).forEach((po) => {
    if (!po.trackingStatus) {
      po.trackingStatus =
        po.status === 'RECEIVED'
          ? 'VERIFIED'
          : po.status === 'APPROVED' || po.status === 'PARTIAL'
          ? 'DELIVERY_IN_PROGRESS'
          : 'TO_ORDER';
    }
  });
  (db.notifications || []).forEach((n) => {
    if (n.isCompleted === undefined) n.isCompleted = false;
    if (!Array.isArray(n.subtasks)) n.subtasks = defaultNotifSubtasks(n.category);
  });
  if (Array.isArray(db.notifications) && !db.notifications.some((n) => n.category === 'BILL') && db.sales?.length > 0) {
    const s0 = db.sales[0];
    const cust = s0.customerId ? db.customers?.find((c) => c.id === s0.customerId) : null;
    db.notifications.unshift({
      id: nextId(db.notifications),
      category: 'BILL',
      severity: 'INFO',
      title: `Bill Generated: ${s0.invoiceNumber}`,
      message: `Bill completed for ${cust?.fullName || 'Walk-in Customer'} — Total Rs. ${Number(s0.totalAmount).toFixed(2)}.`,
      entityType: 'SALE',
      entityId: s0.id,
      isRead: false,
      isCompleted: false,
      metadata: {
        invoiceNumber: s0.invoiceNumber,
        totalAmount: s0.totalAmount,
        channel: s0.channel || 'POS',
        customerName: cust?.fullName || 'Walk-in Customer',
      },
      subtasks: defaultNotifSubtasks('BILL'),
      createdAt: s0.createdAt || new Date().toISOString(),
      isDemo: true,
    });
  }
  // Ensure BILLING_MANAGER role and demo user exist
  if (Array.isArray(db.roles) && !db.roles.some((r) => r.name === 'BILLING_MANAGER')) {
    const nextRoleId = nextId(db.roles);
    db.roles.push({
      id: nextRoleId,
      name: 'BILLING_MANAGER',
      displayName: 'Billing Manager',
      description: 'Manages GST retail billing, POS counter, online order invoicing, customer accounts, returns, and sales registers.',
      isSystem: true,
      permissionCodes: [
        'dashboard.view', 'reports.view',
        'pos.access', 'pos.discount', 'sales.view', 'sales.cancel', 'sales.return',
        'products.view', 'inventory.view',
        'customers.view', 'customers.write', 'loyalty.manage', 'credit.manage',
        'orders.view', 'orders.manage',
      ],
    });
  }
  const bmRole = db.roles?.find((r) => r.name === 'BILLING_MANAGER');
  if (bmRole && Array.isArray(db.users) && !db.users.some((u) => u.email === 'billing@srimurugan.in')) {
    const bmUserId = nextId(db.users);
    db.users.push({
      id: bmUserId,
      email: 'billing@srimurugan.in',
      password: APP_DEFAULTS.demoStaffPassword,
      fullName: 'Karthikeyan M',
      phone: '9842200005',
      roleId: bmRole.id,
      isActive: true,
      lastLoginAt: new Date().toISOString(),
      isDemo: true,
    });
    if (Array.isArray(db.employees) && !db.employees.some((e) => e.employeeCode === 'EMP-005')) {
      db.employees.push({
        id: nextId(db.employees),
        employeeCode: 'EMP-005',
        userId: bmUserId,
        designation: 'Billing Manager',
        department: 'Billing',
        salary: 28000,
        status: 'ACTIVE',
        isDemo: true,
      });
    }
  }
  // Ensure existing products have rack & rackNo fallbacks while preserving position
  if (Array.isArray(db.products)) {
    const catNameById = new Map((db.categories || []).map((c) => [c.id, c.name]));
    const catRack = {
      'Dairy Products': 1,
      'Oil and Ghee': 2,
      Spices: 3,
      'Rice and Grains': 4,
      'Pulses & Lentils': 5,
      Snacks: 6,
      Beverages: 7,
      'Personal Care': 8,
      'Household Items': 9,
      'Cleaning Products': 10,
    };
    const catSeq = new Map();
    db.products.forEach((p) => {
      const cname = catNameById.get(p.categoryId) || '';
      const rNum = catRack[cname] || ((Number(p.categoryId || 1) % 10) || 1);
      const seq = (catSeq.get(rNum) || 0) + 1;
      catSeq.set(rNum, seq);
      if (!p.rack) p.rack = p.position || `Rack ${rNum}`;
      if (!p.rackNo) p.rackNo = `${rNum}${String(seq).padStart(2, '0')}`;
    });
  }
  // Ensure Employee Tracking & Quotation arrays exist
  const todayKey = new Date().toISOString().slice(0, 10);
  const monthKey = todayKey.slice(0, 7);
  if (!Array.isArray(db.employeeAttendance)) {
    db.employeeAttendance = (db.employees || []).map((emp, idx) => ({
      id: idx + 1,
      employeeId: emp.id,
      date: todayKey,
      status: 'PRESENT',
      checkIn: '08:45',
      checkOut: '20:30',
      hoursWorked: 11.75,
      notes: 'Store shift',
    }));
  }
  if (!Array.isArray(db.employeePayroll)) {
    db.employeePayroll = (db.employees || []).map((emp, idx) => ({
      id: idx + 1,
      employeeId: emp.id,
      month: monthKey,
      baseSalary: Number(emp.salary || 0),
      bonus: 0,
      deduction: 0,
      netPayable: Number(emp.salary || 0),
      status: 'PENDING',
      paidAt: null,
      paymentMethod: 'BANK_TRANSFER',
      notes: '',
    }));
  }
  if (!Array.isArray(db.employeeWorkLogs)) {
    db.employeeWorkLogs = [];
  }
  if (!Array.isArray(db.quotations)) {
    db.quotations = [];
  }
  return db;
}

function loadDb() {
  if (dbCache) return dbCache;
  if (!disableLocalStorage) {
    try {
      const raw = localStorage.getItem(DB_STORAGE_KEY);
      if (raw) {
        dbCache = ensureDbMigrations(JSON.parse(raw));
        return dbCache;
      }
    } catch {
      // fall through and re-seed
    }
  }
  dbCache = ensureDbMigrations(buildInitialMockDb());
  saveDb(dbCache);
  return dbCache;
}

function saveDb(db = dbCache, meta = {}) {
  dbCache = db;
  if (saveHook) {
    saveHook(db, meta);
  }
  if (disableLocalStorage) return;
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors in private browsing
  }
}

function addAudit(db, userId, action, moduleName, summary) {
  db.auditLogs.unshift({
    id: nextId(db.auditLogs),
    userId: userId || null,
    action,
    module: moduleName,
    summary,
    createdAt: new Date().toISOString(),
    isDemo: false,
  });
}

function buildStaffProfile(db, user) {
  const role = db.roles.find((r) => r.id === user.roleId) || db.roles[0];
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    phone: user.phone,
    role: role.name,
    roleDisplayName: role.displayName,
    permissions: [...role.permissionCodes],
    lastLoginAt: user.lastLoginAt,
  };
}

function getHeader(headers, name) {
  if (!headers) return null;
  const target = name.toLowerCase();
  if (typeof headers.get === 'function') {
    return headers.get(name) || headers.get(target);
  }
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) return v;
  }
  return null;
}

function decodeJwtPayload(token) {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(atob(b64));
  } catch {
    return null;
  }
}

function requireStaff(db, config, requiredPerm = null) {
  const auth = getHeader(config.headers, 'Authorization');
  if (!auth || !auth.startsWith('Bearer ')) {
    throw new HttpError(401, 'Authentication required. Please sign in.');
  }
  const token = auth.slice(7).trim();
  let userId = null;
  if (token.startsWith('staff-token-')) {
    userId = Number(token.replace('staff-token-', '').trim());
  } else {
    const payload = decodeJwtPayload(token);
    if (payload?.type === 'staff') userId = Number(payload.userId);
  }
  if (!userId) {
    throw new HttpError(401, 'Authentication required. Please sign in.');
  }
  const user = db.users.find((u) => u.id === userId && u.isActive);
  if (!user) {
    throw new HttpError(401, 'Session invalid or user inactive.');
  }
  const profile = buildStaffProfile(db, user);
  if (requiredPerm && profile.role !== 'SUPER_ADMIN') {
    const perms = Array.isArray(requiredPerm) ? requiredPerm : [requiredPerm];
    const ok = perms.some((p) => profile.permissions.includes(p));
    if (!ok) {
      throw new HttpError(403, 'You do not have permission to perform this action.');
    }
  }
  return { user, profile };
}

function requireCustomer(db, config) {
  const auth = getHeader(config.headers, 'Authorization');
  if (!auth || !auth.startsWith('Bearer ')) {
    throw new HttpError(401, 'Customer authentication required.');
  }
  const token = auth.slice(7).trim();
  let customerId = null;
  if (token.startsWith('customer-token-')) {
    customerId = Number(token.replace('customer-token-', '').trim());
  } else {
    const payload = decodeJwtPayload(token);
    if (payload?.type === 'customer') customerId = Number(payload.customerId);
  }
  if (!customerId) {
    throw new HttpError(401, 'Customer authentication required.');
  }
  const customer = db.customers.find((c) => c.id === customerId);
  if (!customer) {
    throw new HttpError(401, 'Customer session invalid.');
  }
  return customer;
}

function isBatchExpired(batch, refNow = new Date()) {
  if (!batch.expiryDate) return false;
  return new Date(batch.expiryDate) <= refNow;
}

function computeProductStocks(db, productId, refNow = new Date()) {
  const pBatches = db.batches.filter((b) => b.productId === productId && b.status === 'ACTIVE');
  let availableStock = 0;
  let reservedStock = 0;
  let expiredStock = 0;
  for (const b of pBatches) {
    reservedStock += Number(b.reservedQty || 0);
    if (isBatchExpired(b, refNow)) {
      expiredStock += Number(b.availableQty || 0);
    } else {
      availableStock += Number(b.availableQty || 0);
    }
  }
  return {
    availableStock: roundQty(availableStock),
    reservedStock: roundQty(reservedStock),
    expiredStock: roundQty(expiredStock),
  };
}

function enrichProduct(db, p) {
  const category = db.categories.find((c) => c.id === p.categoryId) || null;
  const brand = p.brandId ? db.brands.find((b) => b.id === p.brandId) || null : null;
  const unit = db.units.find((u) => u.id === p.unitId) || null;
  const { availableStock, reservedStock, expiredStock } = computeProductStocks(db, p.id);
  const now = new Date();
  const activeExpiries = db.batches
    .filter((b) => b.productId === p.id && b.status === 'ACTIVE' && Number(b.availableQty) > 0 && b.expiryDate && new Date(b.expiryDate) > now)
    .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate));
  const supMap = new Map();
  (db.supplierProducts || [])
    .filter((sp) => sp.productId === p.id)
    .forEach((sp) => {
      const sup = db.suppliers.find((s) => s.id === sp.supplierId);
      if (sup) supMap.set(sup.id, { id: sup.id, businessName: sup.businessName, supplierCode: sup.supplierCode });
    });
  db.batches
    .filter((b) => b.productId === p.id && b.supplierId)
    .forEach((b) => {
      const sup = db.suppliers.find((s) => s.id === b.supplierId);
      if (sup && !supMap.has(sup.id)) {
        supMap.set(sup.id, { id: sup.id, businessName: sup.businessName, supplierCode: sup.supplierCode });
      }
    });
  return {
    ...p,
    position: p.position || null,
    category,
    brand,
    unit,
    availableStock,
    reservedStock,
    expiredStock,
    nearestExpiryDate: activeExpiries[0]?.expiryDate || null,
    suppliers: Array.from(supMap.values()),
    isLowStock: availableStock <= Number(p.minStockLevel || 0),
    inStock: availableStock > 0,
  };
}

function enrichCustomer(db, cust) {
  const entries = db.customerLedger.filter((e) => e.customerId === cust.id);
  const outstandingCredit = entries.length ? roundMoney(entries[entries.length - 1].balanceAfter) : 0;
  const custSales = db.sales.filter((s) => s.customerId === cust.id && s.status !== 'CANCELLED');
  const totalSpending = roundMoney(custSales.reduce((acc, s) => acc + Number(s.totalAmount || 0), 0));
  const la = db.loyaltyAccounts.find((l) => l.customerId === cust.id) || null;
  const custAddresses = db.addresses.filter((a) => a.customerId === cust.id);

  return {
    id: cust.id,
    customerCode: cust.customerCode,
    fullName: cust.fullName,
    phone: cust.phone,
    email: cust.email,
    creditLimit: cust.creditLimit,
    outstandingCredit,
    purchaseCount: custSales.length,
    totalSpending,
    loyalty: la,
    loyaltyAccount: la,
    addresses: custAddresses,
  };
}

function buildSaleResponse(db, sale) {
  const customer = sale.customerId ? enrichCustomer(db, db.customers.find((c) => c.id === sale.customerId)) : null;
  const cashierUser = sale.cashierId ? db.users.find((u) => u.id === sale.cashierId) : null;
  const pickingSession = (db.pickingSessions || []).find((ps) => Number(ps.saleId) === Number(sale.id)) || null;
  return {
    ...sale,
    customer: customer ? { id: customer.id, fullName: customer.fullName, phone: customer.phone } : null,
    cashier: cashierUser ? { id: cashierUser.id, fullName: cashierUser.fullName } : { fullName: 'Staff' },
    pickingSessionId: pickingSession ? pickingSession.id : null,
    pickingSession: pickingSession ? buildPickingSessionResponse(db, pickingSession) : null,
    items: sale.items.map((it) => {
      const prod = db.products.find((p) => p.id === it.productId);
      const unit = prod ? db.units.find((u) => u.id === prod.unitId) : null;
      return {
        ...it,
        product: prod
          ? { id: prod.id, name: prod.name, nameTa: prod.nameTa || null, sku: prod.sku, position: prod.position || null, unit }
          : { name: 'Product' },
      };
    }),
  };
}

function buildPickingSessionResponse(db, session) {
  const sale = db.sales.find((s) => Number(s.id) === Number(session.saleId)) || null;
  const enrichedItems = (session.items || []).map((it) => {
    const prod = db.products.find((p) => Number(p.id) === Number(it.productId)) || null;
    const unit = prod ? db.units.find((u) => u.id === prod.unitId) : null;
    const livePosition = prod ? (prod.position || null) : (it.position || null);
    return {
      ...it,
      productName: prod?.name || it.productName,
      productNameTa: prod?.nameTa || PRODUCT_TA[prod?.name || it.productName] || it.productNameTa || null,
      sku: prod?.sku || it.sku,
      unitCode: unit?.shortCode || it.unitCode || 'pcs',
      position: livePosition,
    };
  });
  const totalCount = enrichedItems.length;
  const collectedCount = enrichedItems.filter((it) => it.status === 'COLLECTED').length;
  const partialCount = enrichedItems.filter((it) => it.status === 'PARTIALLY_COLLECTED').length;
  const unavailableCount = enrichedItems.filter((it) => it.status === 'UNAVAILABLE').length;
  const remainingCount = enrichedItems.filter((it) => ['PENDING', 'PARTIALLY_COLLECTED'].includes(it.status)).length;
  const doneCount = collectedCount + unavailableCount;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100;

  return {
    ...session,
    items: enrichedItems,
    transcript: Array.isArray(session.transcript) ? session.transcript : [],
    sale: sale
      ? {
          id: sale.id,
          invoiceNumber: sale.invoiceNumber,
          channel: sale.channel,
          totalAmount: sale.totalAmount,
          createdAt: sale.createdAt,
        }
      : null,
    summary: {
      totalCount,
      collectedCount,
      partialCount,
      unavailableCount,
      remainingCount,
      doneCount,
      progressPct,
    },
  };
}

function ensurePickingSessionForSale(db, sale, userId) {
  db.pickingSessions = db.pickingSessions || [];
  const existing = db.pickingSessions.find((ps) => Number(ps.saleId) === Number(sale.id));
  if (existing) {
    return existing;
  }

  const byProduct = new Map();
  (sale.items || []).forEach((it) => {
    const pid = Number(it.productId);
    const prod = db.products.find((p) => Number(p.id) === pid);
    const unit = prod ? db.units.find((u) => u.id === prod.unitId) : null;
    const prev = byProduct.get(pid);
    if (prev) {
      prev.requiredQty = roundQty(prev.requiredQty + Number(it.quantity || 0));
    } else {
      byProduct.set(pid, {
        id: byProduct.size + 1,
        productId: pid,
        productName: prod?.name || it.product?.name || `Product #${pid}`,
        productNameTa: prod?.nameTa || PRODUCT_TA[prod?.name] || null,
        sku: prod?.sku || '',
        unitCode: unit?.shortCode || 'pcs',
        position: prod?.position || null,
        requiredQty: roundQty(it.quantity || 0),
        collectedQty: 0,
        status: 'PENDING',
        updatedAt: new Date().toISOString(),
      });
    }
  });

  const nowIso = new Date().toISOString();
  const session = {
    id: nextId(db.pickingSessions),
    saleId: sale.id,
    invoiceNumber: sale.invoiceNumber,
    status: 'IN_PROGRESS',
    currentIndex: 0,
    language: 'en',
    items: Array.from(byProduct.values()),
    transcript: [],
    startedById: userId || null,
    startedAt: nowIso,
    completedAt: null,
    updatedAt: nowIso,
    isDemo: false,
  };
  db.pickingSessions.unshift(session);
  return session;
}

function recomputePickingSessionStatus(session) {
  const items = session.items || [];
  if (items.length === 0) {
    session.status = 'COMPLETED';
    session.completedAt = session.completedAt || new Date().toISOString();
    return;
  }
  const anyPending = items.some((it) => it.status === 'PENDING' || it.status === 'PARTIALLY_COLLECTED');
  const anyUnavailable = items.some((it) => it.status === 'UNAVAILABLE');
  if (anyPending) {
    session.status = 'IN_PROGRESS';
    session.completedAt = null;
  } else if (anyUnavailable) {
    session.status = 'COMPLETED_WITH_ISSUES';
    session.completedAt = session.completedAt || new Date().toISOString();
  } else {
    session.status = 'COMPLETED';
    session.completedAt = session.completedAt || new Date().toISOString();
  }
}

function buildOnlineOrderResponse(db, order) {
  const cust = db.customers.find((c) => c.id === order.customerId);
  const address = order.addressId ? db.addresses.find((a) => a.id === order.addressId) || null : null;
  const sale = order.saleId ? db.sales.find((s) => s.id === order.saleId) || null : null;
  return {
    ...order,
    customer: cust ? { id: cust.id, fullName: cust.fullName, phone: cust.phone } : null,
    address,
    sale: sale ? { id: sale.id, invoiceNumber: sale.invoiceNumber } : null,
    items: order.items.map((it) => {
      const prod = db.products.find((p) => p.id === it.productId);
      const unit = prod ? db.units.find((u) => u.id === prod.unitId) : null;
      return {
        ...it,
        product: prod ? { id: prod.id, name: prod.name, sku: prod.sku, unit } : { name: 'Product' },
      };
    }),
  };
}

function buildPoResponse(db, po) {
  const supplier = db.suppliers.find((s) => s.id === po.supplierId) || null;
  return {
    ...po,
    trackingStatus: po.trackingStatus || 'TO_ORDER',
    supplier,
    items: po.items.map((it) => {
      const prod = db.products.find((p) => p.id === it.productId) || null;
      const unit = prod ? db.units.find((u) => u.id === prod.unitId) || null : null;
      return {
        ...it,
        product: prod ? { id: prod.id, name: prod.name, sku: prod.sku, unit } : null,
      };
    }),
  };
}

function allocateFefoBatches(db, productId, qtyNeeded, userId, refType, refId, reason) {
  let remaining = roundQty(qtyNeeded);
  const now = new Date();
  const candidates = db.batches
    .filter((b) => b.productId === productId && b.status === 'ACTIVE' && Number(b.availableQty) > 0 && !isBatchExpired(b, now))
    .sort((a, b) => {
      if (!a.expiryDate && !b.expiryDate) return a.id - b.id;
      if (!a.expiryDate) return 1;
      if (!b.expiryDate) return -1;
      return new Date(a.expiryDate) - new Date(b.expiryDate);
    });

  const totalAvail = candidates.reduce((s, b) => s + Number(b.availableQty), 0);
  if (totalAvail + 1e-6 < remaining) {
    const prod = db.products.find((p) => p.id === productId);
    throw new HttpError(400, `Insufficient non-expired stock for ${prod?.name || 'product'}. Available: ${roundQty(totalAvail)}`);
  }

  let totalCost = 0;
  for (const batch of candidates) {
    if (remaining <= 0) break;
    const take = Math.min(remaining, Number(batch.availableQty));
    batch.availableQty = roundQty(Number(batch.availableQty) - take);
    remaining = roundQty(remaining - take);
    totalCost += take * Number(batch.costPrice);

    db.inventoryTransactions.unshift({
      id: nextId(db.inventoryTransactions),
      productId,
      batchId: batch.id,
      type: 'SALE_OUT',
      quantityChange: -take,
      balanceAfter: batch.availableQty,
      unitCost: batch.costPrice,
      location: batch.location,
      referenceType: refType,
      referenceId: refId,
      reason,
      createdById: userId,
      createdAt: new Date().toISOString(),
      isDemo: false,
    });
  }
  return roundMoney(totalCost / (qtyNeeded || 1));
}

function computeSupplierSummary(db, supplierId) {
  const grs = db.goodsReceipts.filter((g) => g.supplierId === supplierId);
  const pays = db.supplierPayments.filter((p) => p.supplierId === supplierId);
  const totalPurchases = roundMoney(grs.reduce((s, g) => s + Number(g.totalAmount || 0), 0));
  const totalPayments = roundMoney(pays.reduce((s, p) => s + Number(p.amount || 0), 0));
  const outstandingAmount = roundMoney(Math.max(0, totalPurchases - totalPayments));
  const latestGr = grs.sort((a, b) => new Date(b.receivedDate) - new Date(a.receivedDate))[0];
  return {
    totalPurchases,
    totalPayments,
    outstandingAmount,
    latestPurchaseDate: latestGr?.receivedDate || null,
  };
}

function updateCustomerLoyaltyTier(la) {
  if (la.lifetimePoints >= 3000) la.tier = 'PLATINUM';
  else if (la.lifetimePoints >= 1500) la.tier = 'GOLD';
  else if (la.lifetimePoints >= 500) la.tier = 'SILVER';
  else la.tier = 'BRONZE';
}

const JsPdfCtor = jsPDF?.jsPDF || jsPDF;

function buildSalePdfBlob(db, sale) {
  const fullSale = buildSaleResponse(db, sale);
  const doc = new JsPdfCtor();
  doc.setFontSize(15);
  doc.text(db.settings.storeName, 14, 16);
  doc.setFontSize(9);
  doc.text(db.settings.address, 14, 22);
  doc.text(`GSTIN: ${db.settings.gstin}  |  Phone: ${db.settings.phone}`, 14, 27);
  doc.setFontSize(11);
  doc.text(`Tax Invoice: ${fullSale.invoiceNumber}`, 14, 37);
  doc.setFontSize(9);
  doc.text(`Date: ${new Date(fullSale.createdAt).toLocaleString('en-IN')}`, 14, 43);
  doc.text(`Customer: ${fullSale.customer?.fullName || 'Walk-in Customer'}`, 14, 48);

  autoTable(doc, {
    startY: 54,
    head: [['Product', 'Qty', 'Rate (INR)', 'GST %', 'Tax (INR)', 'Total (INR)']],
    body: fullSale.items.map((it) => [
      it.product?.name || 'Item',
      String(it.quantity),
      Number(it.unitPrice).toFixed(2),
      `${it.taxRate}%`,
      Number(it.taxAmount).toFixed(2),
      Number(it.totalAmount).toFixed(2),
    ]),
    styles: { fontSize: 8 },
  });

  const finalY = doc.lastAutoTable?.finalY || 90;
  doc.setFontSize(10);
  doc.text(`Subtotal: INR ${Number(fullSale.subtotal).toFixed(2)}`, 140, finalY + 10);
  doc.text(`GST Tax: INR ${Number(fullSale.taxAmount).toFixed(2)}`, 140, finalY + 16);
  doc.setFontSize(11);
  doc.text(`Grand Total: INR ${Number(fullSale.totalAmount).toFixed(2)}`, 140, finalY + 23);
  return doc.output('blob');
}

function buildPoPdfBlob(db, po) {
  const fullPo = buildPoResponse(db, po);
  const doc = new JsPdfCtor();
  doc.setFontSize(15);
  doc.text(`${db.settings.storeName} — Purchase Order`, 14, 16);
  doc.setFontSize(9);
  doc.text(`PO Number: ${fullPo.poNumber}  |  Status: ${fullPo.status}`, 14, 24);
  doc.text(`Supplier: ${fullPo.supplier?.businessName || ''} (${fullPo.supplier?.phone || ''})`, 14, 30);
  doc.text(`Order Date: ${new Date(fullPo.orderDate).toLocaleDateString('en-IN')}`, 14, 36);

  autoTable(doc, {
    startY: 42,
    head: [['Product', 'SKU', 'Ordered', 'Received', 'Unit Cost', 'GST %', 'Total (INR)']],
    body: fullPo.items.map((it) => [
      it.product?.name || 'Item',
      it.product?.sku || '',
      String(it.orderedQty),
      String(it.receivedQty),
      Number(it.unitCost).toFixed(2),
      `${it.taxRate}%`,
      Number(it.totalAmount).toFixed(2),
    ]),
    styles: { fontSize: 8 },
  });

  const finalY = doc.lastAutoTable?.finalY || 90;
  doc.setFontSize(11);
  doc.text(`Total Amount: INR ${Number(fullPo.totalAmount).toFixed(2)}`, 140, finalY + 12);
  return doc.output('blob');
}

function computeCreditData(db) {
  const now = new Date();
  const debtors = [];
  let totalOutstanding = 0;
  let overdueAmount = 0;
  let overdueCount = 0;

  for (const cust of db.customers) {
    const entries = db.customerLedger.filter((e) => e.customerId === cust.id);
    if (!entries.length) continue;
    const latest = entries[entries.length - 1];
    const bal = roundMoney(latest.balanceAfter);
    if (bal <= 0) continue;

    // find earliest unsettled credit entry dueDate or latest credit entry dueDate
    const creditEntries = entries.filter((e) => e.entryType === 'CREDIT_SALE' && e.dueDate);
    const dueDate = creditEntries.length ? creditEntries[creditEntries.length - 1].dueDate : null;
    const daysOverdue = dueDate ? Math.max(0, Math.floor((now - new Date(dueDate)) / 86400000)) : 0;
    const isOverdue = Boolean(dueDate && daysOverdue > 0);
    let agingBucket = null;
    if (isOverdue) {
      if (daysOverdue <= 7) agingBucket = '1-7D';
      else if (daysOverdue <= 30) agingBucket = '8-30D';
      else agingBucket = '30D+';
      overdueCount += 1;
      overdueAmount = roundMoney(overdueAmount + bal);
    }
    totalOutstanding = roundMoney(totalOutstanding + bal);

    debtors.push({
      id: cust.id,
      fullName: cust.fullName,
      customerCode: cust.customerCode,
      phone: cust.phone,
      creditLimit: cust.creditLimit,
      outstandingBalance: bal,
      dueDate,
      isOverdue,
      daysOverdue,
      agingBucket,
    });
  }

  debtors.sort((a, b) => b.daysOverdue - a.daysOverdue || b.outstandingBalance - a.outstandingBalance);

  const recentEntries = [...db.customerLedger]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt) || b.id - a.id)
    .slice(0, 50)
    .map((e) => {
      const cust = db.customers.find((c) => c.id === e.customerId);
      return { ...e, customer: cust ? { id: cust.id, fullName: cust.fullName } : null };
    });

  return {
    summary: {
      totalOutstanding,
      overdueAmount,
      activeDebtorsCount: debtors.length,
      overdueCount,
    },
    debtors,
    recentEntries,
  };
}

function computeExpiryData(db) {
  const now = new Date();
  const expired = [];
  const within7Days = [];
  const within15Days = [];
  const within30Days = [];
  let activeExpiredStockValue = 0;

  for (const b of db.batches) {
    if (b.status !== 'ACTIVE' || Number(b.availableQty) <= 0 || !b.expiryDate) continue;
    const prod = db.products.find((p) => p.id === b.productId);
    const unit = prod ? db.units.find((u) => u.id === prod.unitId) : null;
    const supplier = b.supplierId ? db.suppliers.find((s) => s.id === b.supplierId) : null;
    const daysLeft = Math.ceil((new Date(b.expiryDate) - now) / 86400000);
    const costValue = roundMoney(Number(b.availableQty) * Number(b.costPrice || prod?.purchasePrice || 0));

    let recommendedDiscountPct = 0;
    if (daysLeft > 0 && daysLeft <= 7) recommendedDiscountPct = 30;
    else if (daysLeft > 7 && daysLeft <= 15) recommendedDiscountPct = 20;
    else if (daysLeft > 15 && daysLeft <= 30) recommendedDiscountPct = 10;

    const item = {
      ...b,
      daysLeft,
      costValue,
      recommendedDiscountPct,
      product: prod ? { id: prod.id, name: prod.name, sku: prod.sku, unit } : null,
      supplier: supplier ? { id: supplier.id, businessName: supplier.businessName } : null,
    };

    if (daysLeft <= 0) {
      expired.push(item);
      activeExpiredStockValue = roundMoney(activeExpiredStockValue + costValue);
    } else if (daysLeft <= 7) {
      within7Days.push(item);
    } else if (daysLeft <= 15) {
      within15Days.push(item);
    } else if (daysLeft <= 30) {
      within30Days.push(item);
    }
  }

  const wastageHistory = db.inventoryTransactions
    .filter((t) => ['WASTAGE', 'EXPIRY_DISPOSAL', 'DAMAGE'].includes(t.type))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .map((t) => {
      const prod = db.products.find((p) => p.id === t.productId);
      const batch = db.batches.find((b) => b.id === t.batchId);
      return {
        ...t,
        product: prod ? { id: prod.id, name: prod.name } : null,
        batch: batch ? { id: batch.id, batchNumber: batch.batchNumber } : null,
      };
    });

  const historicalWastageValue = roundMoney(
    wastageHistory.reduce((s, t) => s + Math.abs(Number(t.quantityChange)) * Number(t.unitCost || 0), 0)
  );

  return {
    summary: {
      expiredCount: expired.length,
      within7DaysCount: within7Days.length,
      within15DaysCount: within15Days.length,
      within30DaysCount: within30Days.length,
      activeExpiredStockValue,
      historicalWastageValue,
    },
    expired,
    within7Days,
    within15Days,
    within30Days,
    wastageHistory,
  };
}

function getDateWindow(preset, startStr, endStr) {
  const now = new Date();
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
  const endOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

  if (preset === 'today') return { start: startOfDay(now), end: endOfDay(now) };
  if (preset === 'yesterday') {
    const y = new Date(now.getTime() - 86400000);
    return { start: startOfDay(y), end: endOfDay(y) };
  }
  if (preset === 'last7') {
    return { start: startOfDay(new Date(now.getTime() - 6 * 86400000)), end: endOfDay(now) };
  }
  if (preset === 'thisMonth') {
    return { start: new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0), end: endOfDay(now) };
  }
  if (preset === 'prevMonth') {
    const s = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const e = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    return { start: s, end: e };
  }
  if (preset === 'thisYear') {
    return { start: new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0), end: endOfDay(now) };
  }
  if (preset === 'custom' && startStr && endStr) {
    return { start: startOfDay(new Date(startStr)), end: endOfDay(new Date(endStr)) };
  }
  return { start: startOfDay(new Date(now.getTime() - 29 * 86400000)), end: endOfDay(now) };
}

function computeDashboard(db) {
  const now = new Date();
  const todayStr = toLocalDayKey(now);
  const activeSales = db.sales.filter((s) => s.status !== 'CANCELLED');
  const todaySalesList = activeSales.filter((s) => toLocalDayKey(s.createdAt) === todayStr);

  const calcSaleCogs = (sale) =>
    sale.items.reduce((s, it) => s + Number(it.quantity) * Number(it.costPrice || 0), 0);

  const todaySales = roundMoney(todaySalesList.reduce((s, x) => s + Number(x.totalAmount), 0));
  const todayGrossProfit = roundMoney(
    todaySalesList.reduce((s, x) => s + (Number(x.subtotal) - Number(x.discountAmount || 0) - calcSaleCogs(x)), 0)
  );

  const creditData = computeCreditData(db);
  const supplierPayables = roundMoney(
    db.suppliers.reduce((s, sup) => s + computeSupplierSummary(db, sup.id).outstandingAmount, 0)
  );

  const enrichedProducts = db.products.filter((p) => p.isActive).map((p) => enrichProduct(db, p));
  const totalInventoryValue = roundMoney(
    enrichedProducts.reduce((s, p) => s + p.availableStock * Number(p.purchasePrice), 0)
  );
  const lowStockItems = enrichedProducts.filter((p) => p.isLowStock);
  const outOfStockCount = enrichedProducts.filter((p) => p.availableStock <= 0).length;
  const inStockCount = enrichedProducts.filter((p) => p.availableStock > Number(p.minStockLevel || 0)).length;

  const expiryData = computeExpiryData(db);
  const nearExpiryBatches = [...expiryData.expired, ...expiryData.within7Days, ...expiryData.within15Days, ...expiryData.within30Days].slice(0, 8);
  const pendingOnlineOrders = db.onlineOrders.filter((o) => !['DELIVERED', 'CANCELLED'].includes(o.status)).length;
  const activePos = db.purchaseOrders.filter((po) => po.status !== 'CANCELLED');
  const supplierOrderPipeline = {
    TO_ORDER: activePos.filter((po) => (po.trackingStatus || 'TO_ORDER') === 'TO_ORDER').length,
    DELIVERY_IN_PROGRESS: activePos.filter((po) => po.trackingStatus === 'DELIVERY_IN_PROGRESS').length,
    RECEIVED: activePos.filter((po) => po.trackingStatus === 'RECEIVED').length,
    VERIFIED: activePos.filter((po) => po.trackingStatus === 'VERIFIED').length,
  };

  // Monthly & Cashflow
  const thisMonthPrefix = toLocalMonthKey(now);
  const prevMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const prevMonthPrefix = toLocalMonthKey(prevMonthDate);

  const thisMonthSales = activeSales.filter((s) => toLocalMonthKey(s.createdAt) === thisMonthPrefix);
  const prevMonthSales = activeSales.filter((s) => toLocalMonthKey(s.createdAt) === prevMonthPrefix);
  const thisMonthRevenue = roundMoney(thisMonthSales.reduce((s, x) => s + Number(x.totalAmount), 0));
  const prevMonthRevenue = roundMoney(prevMonthSales.reduce((s, x) => s + Number(x.totalAmount), 0));

  const thisMonthPurchases = roundMoney(
    db.goodsReceipts
      .filter((g) => toLocalMonthKey(g.receivedDate) === thisMonthPrefix)
      .reduce((s, g) => s + Number(g.totalAmount), 0)
  );
  const thisMonthExpenses = roundMoney(
    db.expenses
      .filter((e) => toLocalMonthKey(e.expenseDate) === thisMonthPrefix)
      .reduce((s, e) => s + Number(e.amount), 0)
  );

  const pctTrend = (cur, prev) => {
    if (!prev) return cur > 0 ? 100 : 0;
    return Math.round(((cur - prev) / prev) * 100);
  };

  // 14-day dailyTrend
  const dailyTrend = [];
  for (let d = 13; d >= 0; d -= 1) {
    const dt = new Date(now.getTime() - d * 86400000);
    const key = toLocalDayKey(dt);
    const daySales = activeSales.filter((s) => toLocalDayKey(s.createdAt) === key);
    const rev = roundMoney(daySales.reduce((s, x) => s + Number(x.totalAmount), 0));
    const gp = roundMoney(
      daySales.reduce((s, x) => s + (Number(x.subtotal) - Number(x.discountAmount || 0) - calcSaleCogs(x)), 0)
    );
    dailyTrend.push({
      label: dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
      revenue: rev,
      grossProfit: gp,
    });
  }

  // Monthly Revenue (6 months)
  const monthlyRevenue = [];
  for (let m = 5; m >= 0; m -= 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() - m, 1);
    const prefix = toLocalMonthKey(dt);
    const rev = roundMoney(
      activeSales.filter((s) => toLocalMonthKey(s.createdAt) === prefix).reduce((s, x) => s + Number(x.totalAmount), 0)
    );
    monthlyRevenue.push({
      month: dt.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' }),
      revenue: rev,
    });
  }

  // Payment distribution (14 days)
  const cutoff14 = new Date(now.getTime() - 14 * 86400000);
  const payTotals = { CASH: 0, UPI: 0, CARD: 0, CREDIT: 0 };
  activeSales
    .filter((s) => new Date(s.createdAt) >= cutoff14)
    .forEach((s) => {
      (s.payments || []).forEach((p) => {
        payTotals[p.method] = roundMoney((payTotals[p.method] || 0) + Number(p.amount));
      });
    });
  const paymentDistribution = Object.entries(payTotals).map(([method, amount]) => ({ method, amount }));

  // Weekly comparison (7d vs prev 7d)
  const weeklyComparison = [];
  for (let d = 6; d >= 0; d -= 1) {
    const curDt = new Date(now.getTime() - d * 86400000);
    const prevDt = new Date(now.getTime() - (d + 7) * 86400000);
    const curKey = toLocalDayKey(curDt);
    const prevKey = toLocalDayKey(prevDt);
    weeklyComparison.push({
      day: curDt.toLocaleDateString('en-IN', { weekday: 'short' }),
      currentWeek: roundMoney(activeSales.filter((s) => toLocalDayKey(s.createdAt) === curKey).reduce((s, x) => s + Number(x.totalAmount), 0)),
      previousWeek: roundMoney(activeSales.filter((s) => toLocalDayKey(s.createdAt) === prevKey).reduce((s, x) => s + Number(x.totalAmount), 0)),
    });
  }

  // Category-wise sales & top products
  const catMap = new Map();
  const prodMap = new Map();
  activeSales.forEach((s) => {
    s.items.forEach((it) => {
      const prod = db.products.find((p) => p.id === it.productId);
      if (!prod) return;
      const cat = db.categories.find((c) => c.id === prod.categoryId);
      const catName = cat?.name || 'Other';
      catMap.set(catName, roundMoney((catMap.get(catName) || 0) + Number(it.totalAmount)));
      const curP = prodMap.get(prod.id) || { id: prod.id, name: prod.name, qty: 0, revenue: 0 };
      curP.qty = roundQty(curP.qty + Number(it.quantity));
      curP.revenue = roundMoney(curP.revenue + Number(it.totalAmount));
      prodMap.set(prod.id, curP);
    });
  });
  const categorySales = Array.from(catMap.entries())
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);
  const topSellingProducts = Array.from(prodMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 6);

  // Recent Activity
  const activity = [];
  activeSales.slice(0, 6).forEach((s) => {
    const cust = s.customerId ? db.customers.find((c) => c.id === s.customerId) : null;
    activity.push({
      id: `sale-${s.id}`,
      type: 'SALE',
      title: `Invoice ${s.invoiceNumber}`,
      subtitle: cust?.fullName || 'Walk-in Customer',
      timestamp: s.createdAt,
      amount: s.totalAmount,
      to: `/sales?search=${s.invoiceNumber}`,
    });
  });
  db.onlineOrders.slice(0, 4).forEach((o) => {
    const cust = db.customers.find((c) => c.id === o.customerId);
    activity.push({
      id: `order-${o.id}`,
      type: 'ORDER',
      title: `Online ${o.orderNumber} (${o.status})`,
      subtitle: cust?.fullName || 'Customer',
      timestamp: o.createdAt,
      amount: o.totalAmount,
      to: '/online-orders',
    });
  });
  db.goodsReceipts.slice(0, 4).forEach((g) => {
    const sup = db.suppliers.find((x) => x.id === g.supplierId);
    activity.push({
      id: `grn-${g.id}`,
      type: 'PURCHASE',
      title: `GRN ${g.receiptNumber}`,
      subtitle: sup?.businessName || 'Supplier',
      timestamp: g.receivedDate,
      amount: g.totalAmount,
      to: '/purchases',
    });
  });
  db.customerLedger
    .filter((e) => e.entryType === 'PAYMENT_RECEIVED')
    .slice(-4)
    .forEach((e) => {
      const cust = db.customers.find((c) => c.id === e.customerId);
      activity.push({
        id: `col-${e.id}`,
        type: 'COLLECTION',
        title: `Credit Payment ${e.receiptNumber || ''}`,
        subtitle: cust?.fullName || 'Customer',
        timestamp: e.createdAt,
        amount: e.credit,
        to: '/credit',
      });
    });

  activity.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

  return {
    kpis: {
      todaySales,
      todayGrossProfit,
      todayTransactions: todaySalesList.length,
      outstandingCustomerCredit: creditData.summary.totalOutstanding,
      pendingSupplierPayments: supplierPayables,
      totalInventoryValue,
      totalProducts: enrichedProducts.length,
      lowStockCount: lowStockItems.length,
      nearingExpiryCount: nearExpiryBatches.length,
      pendingOnlineOrders,
    },
    financialSummary: {
      toReceive: creditData.summary.totalOutstanding,
      toGive: supplierPayables,
      thisMonthRevenue,
      revenueTrendPct: pctTrend(thisMonthRevenue, prevMonthRevenue),
      thisMonthPurchases,
      purchasesTrendPct: 0,
      thisMonthExpenses,
      expensesTrendPct: 0,
      netMonthlyCashflow: roundMoney(thisMonthRevenue - thisMonthPurchases - thisMonthExpenses),
    },
    setupChecklist: {
      hasProducts: db.products.length > 0,
      hasSuppliers: db.suppliers.length > 0,
      hasCustomers: db.customers.length > 0,
      hasStaff: db.users.length > 0,
      isStoreConfigured: Boolean(db.settings.storeName && db.settings.gstin),
    },
    recentActivity: activity.slice(0, 8),
    stockSummary: {
      totalSkus: enrichedProducts.length,
      inStockCount,
      lowStockCount: lowStockItems.length,
      outOfStockCount,
      expiringSoonCount: expiryData.within7Days.length + expiryData.within15Days.length + expiryData.within30Days.length,
      expiredCount: expiryData.expired.length,
    },
    supplierOrderPipeline,
    charts: {
      dailyTrend,
      monthlyRevenue,
      paymentDistribution,
      weeklyComparison,
      categorySales,
      topSellingProducts,
    },
    alerts: {
      lowStockItems: lowStockItems.slice(0, 6).map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        availableStock: p.availableStock,
        minStockLevel: p.minStockLevel,
      })),
      nearExpiryBatches: nearExpiryBatches.slice(0, 6),
    },
  };
}

function computeAnalyticsReport(db, query) {
  const { start, end } = getDateWindow(query.get('preset') || 'last30', query.get('startDate'), query.get('endDate'));
  const salesInWindow = db.sales.filter(
    (s) => s.status !== 'CANCELLED' && new Date(s.createdAt) >= start && new Date(s.createdAt) <= end
  );
  const expensesInWindow = db.expenses.filter(
    (e) => new Date(e.expenseDate) >= start && new Date(e.expenseDate) <= end
  );

  let grossRevenue = 0;
  let totalTaxCollected = 0;
  let netRevenueExclTax = 0;
  let cogs = 0;
  const prodStats = new Map();
  const catStats = new Map();
  const dayMap = new Map();

  salesInWindow.forEach((s) => {
    grossRevenue = roundMoney(grossRevenue + Number(s.totalAmount));
    totalTaxCollected = roundMoney(totalTaxCollected + Number(s.taxAmount));
    const saleNet = roundMoney(Number(s.subtotal) - Number(s.discountAmount || 0) - Number(s.loyaltyDiscount || 0));
    netRevenueExclTax = roundMoney(netRevenueExclTax + saleNet);

    let saleCogs = 0;
    s.items.forEach((it) => {
      const prod = db.products.find((p) => p.id === it.productId);
      if (!prod) return;
      const cat = db.categories.find((c) => c.id === prod.categoryId);
      const itemCost = roundMoney(Number(it.quantity) * Number(it.costPrice || prod.purchasePrice));
      const itemRev = roundMoney(Number(it.totalAmount));
      const itemProfit = roundMoney(itemRev - Number(it.taxAmount || 0) - itemCost);
      saleCogs = roundMoney(saleCogs + itemCost);

      const ps = prodStats.get(prod.id) || {
        productId: prod.id,
        sku: prod.sku,
        name: prod.name,
        category: cat?.name || 'Other',
        quantitySold: 0,
        revenue: 0,
        cogs: 0,
        grossProfit: 0,
      };
      ps.quantitySold = roundQty(ps.quantitySold + Number(it.quantity));
      ps.revenue = roundMoney(ps.revenue + itemRev);
      ps.cogs = roundMoney(ps.cogs + itemCost);
      ps.grossProfit = roundMoney(ps.grossProfit + itemProfit);
      prodStats.set(prod.id, ps);

      const cs = catStats.get(ps.category) || { category: ps.category, revenue: 0, grossProfit: 0 };
      cs.revenue = roundMoney(cs.revenue + itemRev);
      cs.grossProfit = roundMoney(cs.grossProfit + itemProfit);
      catStats.set(ps.category, cs);
    });
    cogs = roundMoney(cogs + saleCogs);

    const dayKey = s.createdAt.slice(0, 10);
    const dm = dayMap.get(dayKey) || { date: dayKey, revenue: 0, grossProfit: 0 };
    dm.revenue = roundMoney(dm.revenue + Number(s.totalAmount));
    dm.grossProfit = roundMoney(dm.grossProfit + (saleNet - saleCogs));
    dayMap.set(dayKey, dm);
  });

  const grossProfit = roundMoney(netRevenueExclTax - cogs);
  const totalExpenses = roundMoney(expensesInWindow.reduce((s, e) => s + Number(e.amount), 0));
  const netProfit = roundMoney(grossProfit - totalExpenses);

  const enrichedProducts = db.products.filter((p) => p.isActive).map((p) => enrichProduct(db, p));
  const inventoryValuation = enrichedProducts.map((p) => ({
    productId: p.id,
    sku: p.sku,
    name: p.name,
    availableStock: p.availableStock,
    costValue: roundMoney(p.availableStock * Number(p.purchasePrice)),
    retailValue: roundMoney(p.availableStock * Number(p.sellingPrice)),
  }));
  const lowStockReport = enrichedProducts
    .filter((p) => p.isLowStock)
    .map((p) => ({
      productId: p.id,
      sku: p.sku,
      name: p.name,
      availableStock: p.availableStock,
      minStockLevel: p.minStockLevel,
    }));

  const slowMovingProducts = enrichedProducts
    .map((p) => ({
      productId: p.id,
      sku: p.sku,
      name: p.name,
      availableStock: p.availableStock,
      quantitySold: prodStats.get(p.id)?.quantitySold || 0,
    }))
    .sort((a, b) => a.quantitySold - b.quantitySold || b.availableStock - a.availableStock)
    .slice(0, 25);

  const supplierPaymentReport = db.suppliers.map((sup) => {
    const sum = computeSupplierSummary(db, sup.id);
    return {
      supplierId: sup.id,
      businessName: sup.businessName,
      totalPurchased: sum.totalPurchases,
      totalPaid: sum.totalPayments,
      outstanding: sum.outstandingAmount,
    };
  });

  const customerReport = db.customers.map((c) => {
    const ec = enrichCustomer(db, c);
    return {
      customerId: ec.id,
      fullName: ec.fullName,
      phone: ec.phone,
      totalOrders: ec.purchaseCount,
      totalSpending: ec.totalSpending,
      outstandingCredit: ec.outstandingCredit,
    };
  });

  return {
    financialSummary: {
      grossRevenue,
      transactionCount: salesInWindow.length,
      netRevenueExclTax,
      totalTaxCollected,
      cogs,
      grossProfit,
      totalExpenses,
      netProfit,
    },
    trends: Array.from(dayMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    categorySales: Array.from(catStats.values()).sort((a, b) => b.revenue - a.revenue),
    productSales: Array.from(prodStats.values()).sort((a, b) => b.revenue - a.revenue),
    slowMovingProducts,
    inventoryValuation,
    lowStockReport,
    supplierPaymentReport,
    customerReport,
    expenses: [...expensesInWindow].sort((a, b) => new Date(b.expenseDate) - new Date(a.expenseDate)),
  };
}

function normalizePath(config) {
  let raw = config.url || '';
  if (raw.startsWith('http://') || raw.startsWith('https://')) {
    try {
      const u = new URL(raw);
      raw = `${u.pathname}${u.search}`;
    } catch {
      // keep raw
    }
  }
  const [pathPart, searchPart] = raw.split('?');
  let cleanPath = pathPart || '/';
  if (cleanPath.startsWith('/api/')) cleanPath = cleanPath.slice(4);
  else if (cleanPath === '/api') cleanPath = '/';
  if (!cleanPath.startsWith('/')) cleanPath = `/${cleanPath}`;

  const query = new URLSearchParams(searchPart || '');
  if (config.params && typeof config.params === 'object') {
    for (const [k, v] of Object.entries(config.params)) {
      if (v !== undefined && v !== null) query.set(k, String(v));
    }
  }
  return { path: cleanPath, query };
}

function parseBody(config) {
  if (!config.data) return {};
  if (typeof config.data === 'string') {
    try {
      return JSON.parse(config.data);
    } catch {
      return {};
    }
  }
  return config.data;
}

function dispatchRequest(config) {
  const db = loadDb();
  const method = (config.method || 'GET').toUpperCase();
  const { path, query } = normalizePath(config);
  const body = parseBody(config);

  // ================= AUTH =================
  if (method === 'POST' && path === '/auth/login') {
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const isOwnerAlias = email === 'owner@srimurugan.in' || email === 'owner@yourstore.in';
    const user =
      db.users.find(
        (u) =>
          String(u.email || '').trim().toLowerCase() === email ||
          String(u.employeeCode || '').trim().toLowerCase() === email
      ) ||
      (isOwnerAlias
        ? db.users.find((u) => String(u.email || '').toLowerCase() === 'dharshan' || Number(u.roleId) === 1)
        : null);
    const storedPw = String(user?.password || '');
    const ok =
      user &&
      (password === storedPw ||
        (String(user.email || '').toLowerCase() === 'dharshan' && password === '0000') ||
        (isOwnerAlias && password === APP_DEFAULTS.demoStaffPassword));
    if (!ok) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    if (!user.isActive) {
      throw new HttpError(403, 'Staff account is deactivated.');
    }
    user.lastLoginAt = new Date().toISOString();
    addAudit(db, user.id, 'LOGIN', 'AUTH', `${user.fullName} signed in (Standalone Mode)`);
    saveDb(db);
    return { success: true, data: { token: `staff-token-${user.id}`, user: buildStaffProfile(db, user) } };
  }

  if (method === 'GET' && path === '/auth/me') {
    const { profile } = requireStaff(db, config);
    return { success: true, data: profile };
  }

  if (method === 'POST' && path === '/auth/logout') {
    return { success: true, message: 'Signed out' };
  }

  if (method === 'POST' && path === '/auth/change-password') {
    const { user } = requireStaff(db, config);
    if (user.password !== String(body.currentPassword || '')) {
      throw new HttpError(400, 'Current password is incorrect.');
    }
    if (String(body.newPassword || '').length < 6) {
      throw new HttpError(400, 'New password must be at least 6 characters.');
    }
    user.password = String(body.newPassword);
    addAudit(db, user.id, 'UPDATE', 'AUTH', 'Changed account password');
    saveDb(db);
    return { success: true, message: 'Password updated successfully' };
  }

  // ================= NOTIFICATIONS =================
  if (method === 'GET' && path === '/notifications') {
    requireStaff(db, config);
    const items = [...db.notifications].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const unreadCount = items.filter((n) => !n.isRead && !n.isCompleted).length;
    return { success: true, data: { items, unreadCount } };
  }

  const notifReadMatch = path.match(/^\/notifications\/(\d+)\/read$/);
  if (method === 'PATCH' && notifReadMatch) {
    requireStaff(db, config);
    const nid = Number(notifReadMatch[1]);
    const item = db.notifications.find((n) => n.id === nid);
    if (item) {
      item.isRead = body.isRead !== undefined ? Boolean(body.isRead) : true;
      saveDb(db);
    }
    return { success: true, data: item };
  }

  const notifCompleteMatch = path.match(/^\/notifications\/(\d+)\/complete$/);
  if (method === 'PATCH' && notifCompleteMatch) {
    requireStaff(db, config);
    const nid = Number(notifCompleteMatch[1]);
    const item = db.notifications.find((n) => n.id === nid);
    if (!item) throw new HttpError(404, 'Notification not found.');
    item.isCompleted = body.isCompleted !== undefined ? Boolean(body.isCompleted) : !item.isCompleted;
    item.isRead = true;
    saveDb(db);
    return { success: true, data: item };
  }

  const notifSubtaskToggleMatch = path.match(/^\/notifications\/(\d+)\/subtasks\/([^/]+)$/);
  if (method === 'PATCH' && notifSubtaskToggleMatch) {
    requireStaff(db, config);
    const nid = Number(notifSubtaskToggleMatch[1]);
    const subId = notifSubtaskToggleMatch[2];
    const item = db.notifications.find((n) => n.id === nid);
    if (!item) throw new HttpError(404, 'Notification not found.');
    item.subtasks = (item.subtasks || []).map((st) =>
      String(st.id) === String(subId)
        ? { ...st, done: body.done !== undefined ? Boolean(body.done) : !st.done }
        : st
    );
    item.isRead = true;
    saveDb(db);
    return { success: true, data: item };
  }

  if (method === 'DELETE' && notifSubtaskToggleMatch) {
    requireStaff(db, config);
    const nid = Number(notifSubtaskToggleMatch[1]);
    const subId = notifSubtaskToggleMatch[2];
    const item = db.notifications.find((n) => n.id === nid);
    if (!item) throw new HttpError(404, 'Notification not found.');
    item.subtasks = (item.subtasks || []).filter((st) => String(st.id) !== String(subId));
    saveDb(db);
    return { success: true, data: item };
  }

  const notifSubtaskAddMatch = path.match(/^\/notifications\/(\d+)\/subtasks$/);
  if (method === 'POST' && notifSubtaskAddMatch) {
    requireStaff(db, config);
    const nid = Number(notifSubtaskAddMatch[1]);
    const item = db.notifications.find((n) => n.id === nid);
    if (!item) throw new HttpError(404, 'Notification not found.');
    const text = String(body.text || '').trim();
    if (!text) throw new HttpError(400, 'Subtask description is required.');
    item.subtasks = [...(item.subtasks || []), { id: `st-${Date.now()}`, text, done: false }];
    item.isRead = true;
    saveDb(db);
    return { success: true, data: item };
  }

  if (method === 'POST' && path === '/notifications/mark-all-read') {
    requireStaff(db, config);
    db.notifications.forEach((n) => {
      n.isRead = true;
    });
    saveDb(db);
    return { success: true, message: 'All marked read' };
  }

  if (method === 'POST' && path === '/notifications/scan') {
    requireStaff(db, config);
    const lowProducts = db.products.filter((p) => p.isActive).map((p) => enrichProduct(db, p)).filter((p) => p.isLowStock);
    const exp = computeExpiryData(db);
    const cred = computeCreditData(db);

    lowProducts.slice(0, 8).forEach((p) => {
      pushInboxNotification(db, {
        category: 'LOW_STOCK',
        severity: p.availableStock === 0 ? 'CRITICAL' : 'WARNING',
        title: p.availableStock === 0 ? `Out of stock: ${p.name}` : `Low stock: ${p.name}`,
        message: `${p.name} (${p.sku}) has ${p.availableStock} ${p.unit?.shortCode || ''} left (min: ${p.minStockLevel}).`,
        entityType: 'PRODUCT',
        entityId: p.id,
        metadata: { productId: p.id, productName: p.name, supplierId: p.suppliers?.[0]?.id || null },
      });
    });

    [...exp.expired, ...exp.within7Days].slice(0, 6).forEach((b) => {
      const isExp = b.daysLeft <= 0;
      pushInboxNotification(db, {
        category: 'EXPIRY',
        severity: isExp ? 'CRITICAL' : 'WARNING',
        title: isExp ? `Expired Batch: ${b.product?.name}` : `Expiring in ${b.daysLeft}d: ${b.product?.name}`,
        message: `Batch ${b.batchNumber} (${b.availableQty} ${b.product?.unit?.shortCode || ''}) ${isExp ? 'expired' : 'expires'} on ${new Date(b.expiryDate).toLocaleDateString('en-IN')}.`,
        entityType: 'PRODUCT_BATCH',
        entityId: b.id,
        metadata: { batchId: b.id, productId: b.productId, productName: b.product?.name, expiryDate: b.expiryDate },
      });
    });

    pushInboxNotification(db, {
      category: 'SYSTEM_SCAN',
      severity: lowProducts.length > 0 || exp.summary.expiredCount > 0 ? 'WARNING' : 'INFO',
      title: 'Live Store Health Scan Completed',
      message: `${lowProducts.length} low-stock SKU(s), ${exp.summary.expiredCount} expired batch(es), ${cred.summary.overdueCount} overdue credit account(s).`,
    });
    saveDb(db);
    return { success: true, message: 'Scan completed' };
  }

  // ================= SETTINGS & GLOBAL SEARCH =================
  if (method === 'GET' && path === '/settings') {
    requireStaff(db, config);
    return { success: true, data: { ...db.settings } };
  }

  if (method === 'PUT' && path === '/settings') {
    const { user } = requireStaff(db, config, 'settings.manage');
    db.settings = {
      ...db.settings,
      ...body,
      nextInvoiceNumber: Number(body.nextInvoiceNumber ?? db.settings.nextInvoiceNumber),
      loyaltyPointsPer100: Number(body.loyaltyPointsPer100 ?? db.settings.loyaltyPointsPer100),
      loyaltyPointValueInr: Number(body.loyaltyPointValueInr ?? db.settings.loyaltyPointValueInr),
      loyaltyMinRedeemPoints: Number(body.loyaltyMinRedeemPoints ?? db.settings.loyaltyMinRedeemPoints),
      lowStockDefault: Number(body.lowStockDefault ?? db.settings.lowStockDefault),
      expiryAlertDays: Number(body.expiryAlertDays ?? db.settings.expiryAlertDays),
      deliveryFee: Number(body.deliveryFee ?? db.settings.deliveryFee),
      freeDeliveryThreshold: Number(body.freeDeliveryThreshold ?? db.settings.freeDeliveryThreshold),
    };
    addAudit(db, user.id, 'UPDATE', 'SETTINGS', 'Updated store settings');
    saveDb(db);
    return { success: true, data: { ...db.settings } };
  }

  if (method === 'GET' && path === '/settings/search') {
    requireStaff(db, config);
    const q = (query.get('q') || '').trim().toLowerCase();
    const products = db.products
      .filter((p) => p.isActive && (p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q)))
      .slice(0, 6)
      .map((p) => ({ id: p.id, name: p.name, sku: p.sku, sellingPrice: p.sellingPrice }));
    const customers = db.customers
      .filter((c) => c.fullName.toLowerCase().includes(q) || c.phone.includes(q) || c.customerCode.toLowerCase().includes(q))
      .slice(0, 6)
      .map((c) => ({ id: c.id, fullName: c.fullName, phone: c.phone }));
    const sales = db.sales
      .filter((s) => s.invoiceNumber.toLowerCase().includes(q))
      .slice(0, 6)
      .map((s) => ({ id: s.id, invoiceNumber: s.invoiceNumber, totalAmount: s.totalAmount }));
    return { success: true, data: { products, customers, sales } };
  }

  if (method === 'GET' && path === '/settings/backup') {
    requireStaff(db, config, 'settings.manage');
    const json = JSON.stringify({ exportedAt: new Date().toISOString(), mode: 'standalone', data: db }, null, 2);
    return new Blob([json], { type: 'application/json' });
  }

  if (method === 'POST' && path === '/settings/restore') {
    const { user } = requireStaff(db, config, 'settings.manage');
    if (body?.data?.settings && Array.isArray(body?.data?.products)) {
      dbCache = body.data;
      addAudit(dbCache, user.id, 'RESTORE', 'SETTINGS', 'Restored full standalone backup');
      saveDb(dbCache, { forceReplaceAll: true });
    } else if (body?.storeName) {
      db.settings = { ...db.settings, ...body };
      addAudit(db, user.id, 'RESTORE', 'SETTINGS', 'Restored store settings from JSON');
      saveDb(db);
    } else {
      throw new HttpError(400, 'Invalid backup payload.');
    }
    return { success: true, message: 'Restored successfully' };
  }

  if (method === 'POST' && path === '/settings/reset-demo') {
    const { user } = requireStaff(db, config, 'settings.manage');
    const fresh = buildInitialMockDb();
    addAudit(fresh, user.id, 'DEMO_RESET', 'SYSTEM', 'Demo dataset reset to clean initial state');
    saveDb(fresh, { forceReplaceAll: true });
    return { success: true, message: 'Demo dataset reset cleanly' };
  }

  // ================= ANALYTICS & EXPENSES =================
  if (method === 'GET' && path === '/analytics/dashboard') {
    requireStaff(db, config, 'dashboard.view');
    return { success: true, data: computeDashboard(db) };
  }

  if (method === 'GET' && path === '/analytics/reports') {
    requireStaff(db, config, 'reports.view');
    return { success: true, data: computeAnalyticsReport(db, query) };
  }

  if (method === 'POST' && path === '/expenses') {
    const { user } = requireStaff(db, config, 'expenses.manage');
    const exp = {
      id: nextId(db.expenses),
      category: body.category || 'OTHER',
      description: String(body.description || 'Store expense').trim(),
      amount: roundMoney(body.amount),
      paymentMode: body.paymentMode || 'CASH',
      expenseDate: new Date().toISOString(),
      createdById: user.id,
      isDemo: false,
    };
    db.expenses.unshift(exp);
    addAudit(db, user.id, 'CREATE', 'EXPENSES', `Recorded expense ${exp.category} INR ${exp.amount}`);
    saveDb(db);
    return { success: true, data: exp };
  }

  // ================= CATEGORIES, BRANDS, UNITS =================
  if (method === 'GET' && path === '/categories') {
    requireStaff(db, config);
    const enriched = db.categories.map((cat) => {
      const catProductIds = new Set(db.products.filter((p) => p.categoryId === cat.id).map((p) => p.id));
      let totalUnitsSold = 0;
      let totalSalesRevenue = 0;
      db.sales
        .filter((s) => s.status !== 'CANCELLED')
        .forEach((s) => {
          s.items.forEach((it) => {
            if (catProductIds.has(it.productId)) {
              totalUnitsSold = roundQty(totalUnitsSold + Number(it.quantity));
              totalSalesRevenue = roundMoney(totalSalesRevenue + Number(it.totalAmount));
            }
          });
        });
      return {
        ...cat,
        productCount: catProductIds.size,
        totalUnitsSold,
        totalSalesRevenue,
      };
    });
    return { success: true, data: enriched };
  }

  if (method === 'POST' && path === '/categories') {
    const { user } = requireStaff(db, config, 'categories.write');
    const name = String(body.name || '').trim();
    if (!name) throw new HttpError(400, 'Category name is required.');
    if (db.categories.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, 'Category already exists.');
    }
    const cat = {
      id: nextId(db.categories),
      name,
      slug: slugify(name),
      description: body.description || '',
      isActive: true,
      isDemo: false,
    };
    db.categories.push(cat);
    addAudit(db, user.id, 'CREATE', 'CATEGORIES', `Created category ${name}`);
    saveDb(db);
    return { success: true, data: cat };
  }

  const catMatch = path.match(/^\/categories\/(\d+)$/);
  if (method === 'PUT' && catMatch) {
    const { user } = requireStaff(db, config, 'categories.write');
    const cid = Number(catMatch[1]);
    const cat = db.categories.find((c) => c.id === cid);
    if (!cat) throw new HttpError(404, 'Category not found.');
    cat.name = String(body.name || cat.name).trim();
    cat.slug = slugify(cat.name);
    cat.description = body.description ?? cat.description;
    addAudit(db, user.id, 'UPDATE', 'CATEGORIES', `Updated category ${cat.name}`);
    saveDb(db);
    return { success: true, data: cat };
  }

  if (method === 'DELETE' && catMatch) {
    const { user } = requireStaff(db, config, 'categories.write');
    const cid = Number(catMatch[1]);
    if (db.products.some((p) => p.categoryId === cid)) {
      throw new HttpError(400, 'Cannot delete category with existing products.');
    }
    db.categories = db.categories.filter((c) => c.id !== cid);
    addAudit(db, user.id, 'DELETE', 'CATEGORIES', `Deleted category #${cid}`);
    saveDb(db);
    return { success: true, message: 'Category deleted' };
  }

  if (method === 'GET' && path === '/categories/brands/all') {
    requireStaff(db, config);
    const data = db.brands.map((b) => ({
      ...b,
      _count: { products: db.products.filter((p) => p.brandId === b.id).length },
    }));
    return { success: true, data };
  }

  if (method === 'POST' && path === '/categories/brands') {
    const { user } = requireStaff(db, config, 'categories.write');
    const name = String(body.name || '').trim();
    if (!name) throw new HttpError(400, 'Brand name is required.');
    if (db.brands.some((b) => b.name.toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, 'Brand already exists.');
    }
    const brand = { id: nextId(db.brands), name, isDemo: false };
    db.brands.push(brand);
    addAudit(db, user.id, 'CREATE', 'BRANDS', `Added brand ${name}`);
    saveDb(db);
    return { success: true, data: brand };
  }

  if (method === 'GET' && path === '/categories/units/all') {
    requireStaff(db, config);
    return { success: true, data: [...db.units] };
  }

  // ================= PRODUCTS =================
  if (method === 'GET' && path === '/products') {
    requireStaff(db, config, 'products.view');
    const search = (query.get('search') || '').trim().toLowerCase();
    const categoryId = query.get('categoryId');
    const brandId = query.get('brandId');
    const isActiveParam = query.get('isActive');
    const page = Math.max(1, Number(query.get('page') || 1));
    const limit = Math.max(1, Number(query.get('limit') || 20));

    let list = db.products.map((p) => enrichProduct(db, p));
    if (isActiveParam === 'true') list = list.filter((p) => p.isActive);
    if (categoryId) list = list.filter((p) => String(p.categoryId) === String(categoryId));
    if (brandId) list = list.filter((p) => String(p.brandId) === String(brandId));
    if (search) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          (PRODUCT_TA[p.name] || '').toLowerCase().includes(search) ||
          (p.nameTa || '').toLowerCase().includes(search) ||
          p.sku.toLowerCase().includes(search) ||
          (p.barcode || '').toLowerCase().includes(search) ||
          (p.position || '').toLowerCase().includes(search)
      );
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const paged = list.slice((page - 1) * limit, page * limit);
    return { success: true, data: paged, meta: { page, limit, total, totalPages } };
  }

  if (method === 'GET' && path === '/products/generate-sku') {
    requireStaff(db, config);
    const catId = Number(query.get('categoryId') || 1);
    const cat = db.categories.find((c) => c.id === catId);
    const prefix = (cat?.name || 'PRD').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'PRD';
    const seq = String(nextId(db.products) + 100).padStart(4, '0');
    return { success: true, data: { sku: `SM-${prefix}-${seq}` } };
  }

  const lookupMatch = path.match(/^\/products\/lookup\/(.+)$/);
  if (method === 'GET' && lookupMatch) {
    requireStaff(db, config);
    const code = decodeURIComponent(lookupMatch[1]).trim().toLowerCase();
    const prod = db.products.find(
      (p) => (p.barcode || '').toLowerCase() === code || p.sku.toLowerCase() === code
    );
    if (!prod) throw new HttpError(404, `Barcode or SKU "${code}" not found.`);
    return { success: true, data: enrichProduct(db, prod) };
  }

  if (method === 'GET' && path === '/products/export/csv') {
    requireStaff(db, config, 'products.view');
    const header = 'id,name,sku,barcode,category,brand,unit,purchasePrice,sellingPrice,mrp,taxRate,position,availableStock,minStockLevel';
    const rows = db.products.map((p) => {
      const ep = enrichProduct(db, p);
      return [
        ep.id,
        `"${ep.name.replace(/"/g, '""')}"`,
        ep.sku,
        ep.barcode || '',
        `"${ep.category?.name || ''}"`,
        `"${ep.brand?.name || ''}"`,
        ep.unit?.shortCode || 'pcs',
        ep.purchasePrice,
        ep.sellingPrice,
        ep.mrp,
        ep.taxRate,
        `"${String(ep.position || '').replace(/"/g, '""')}"`,
        ep.availableStock,
        ep.minStockLevel,
      ].join(',');
    });
    return new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
  }

  if (method === 'POST' && path === '/products/import/csv') {
    const { user } = requireStaff(db, config, 'products.write');
    const lines = String(body.csvText || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) throw new HttpError(400, 'CSV must contain a header row and at least one data row.');
    const headers = lines[0].split(',').map((h) => h.trim());
    let importedCount = 0;
    let failedCount = 0;

    for (let i = 1; i < lines.length; i += 1) {
      const cols = lines[i].split(',').map((c) => c.trim());
      if (cols.length < 2) {
        failedCount += 1;
        continue;
      }
      const row = {};
      headers.forEach((h, idx) => {
        row[h] = cols[idx] || '';
      });
      if (!row.name) {
        failedCount += 1;
        continue;
      }
      const cat = db.categories.find((c) => c.name.toLowerCase() === (row.category || '').toLowerCase()) || db.categories[0];
      const brand = db.brands.find((b) => b.name.toLowerCase() === (row.brand || '').toLowerCase()) || db.brands[0];
      const unit = db.units.find((u) => u.shortCode.toLowerCase() === (row.unit || '').toLowerCase()) || db.units[0];
      const pid = nextId(db.products);
      const prefix = cat.name.replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase();
      db.products.push({
        id: pid,
        name: row.name,
        sku: row.sku || `SM-${prefix}-${String(pid + 100).padStart(4, '0')}`,
        barcode: row.barcode || `89010580${String(1000 + pid)}`,
        categoryId: cat.id,
        brandId: brand?.id || null,
        unitId: unit.id,
        description: `${row.name} imported via CSV`,
        purchasePrice: Number(row.purchasePrice || 50),
        sellingPrice: Number(row.sellingPrice || 65),
        mrp: Number(row.mrp || 75),
        taxRate: Number(row.taxRate || 5),
        hsnCode: '2106',
        position: row.position ? String(row.position).trim() : null,
        minStockLevel: Number(row.minStockLevel || 10),
        trackExpiry: true,
        isActive: true,
        isDemo: false,
      });
      importedCount += 1;
    }
    addAudit(db, user.id, 'IMPORT', 'PRODUCTS', `Imported ${importedCount} products via CSV`);
    saveDb(db);
    return { success: true, data: { importedCount, failedCount } };
  }

  if (method === 'POST' && path === '/products/bulk-price') {
    const { user } = requireStaff(db, config, 'products.write');
    const items = Array.isArray(body.items) ? body.items : [];
    items.forEach((it) => {
      const p = db.products.find((x) => x.id === Number(it.productId));
      if (p) {
        if (it.sellingPrice !== undefined) p.sellingPrice = Number(it.sellingPrice);
        if (it.mrp !== undefined) p.mrp = Number(it.mrp);
        if (it.minStockLevel !== undefined) p.minStockLevel = Number(it.minStockLevel);
      }
    });
    addAudit(db, user.id, 'BULK_UPDATE', 'PRODUCTS', `Updated prices/min stock for ${items.length} products`);
    saveDb(db);
    return { success: true, message: `Updated ${items.length} products` };
  }

  const prodMatch = path.match(/^\/products\/(\d+)$/);
  if (method === 'GET' && prodMatch) {
    requireStaff(db, config, 'products.view');
    const pid = Number(prodMatch[1]);
    const prod = db.products.find((p) => p.id === pid);
    if (!prod) throw new HttpError(404, 'Product not found.');
    const enriched = enrichProduct(db, prod);
    const batches = db.batches
      .filter((b) => b.productId === pid)
      .sort((a, b) => new Date(a.expiryDate || '2999-01-01') - new Date(b.expiryDate || '2999-01-01'));
    const inventoryTransactions = db.inventoryTransactions
      .filter((t) => t.productId === pid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((t) => {
        const u = t.createdById ? db.users.find((x) => x.id === t.createdById) : null;
        return { ...t, createdBy: u ? { fullName: u.fullName } : { fullName: 'System' } };
      });
    return { success: true, data: { ...enriched, batches, inventoryTransactions } };
  }

  if (method === 'POST' && path === '/products') {
    const { user } = requireStaff(db, config, 'products.write');
    if (!body.name) throw new HttpError(400, 'Product name is required.');
    const cat = db.categories.find((c) => c.id === Number(body.categoryId));
    const catPrefix = (cat?.name || 'PRD').replace(/[^a-zA-Z]/g, '').slice(0, 3).toUpperCase() || 'PRD';
    const sku = String(body.sku || '').trim() || `SM-${catPrefix}-${String(nextId(db.products) + 100).padStart(4, '0')}`;
    if (db.products.some((p) => p.sku.toLowerCase() === sku.toLowerCase())) {
      throw new HttpError(409, `SKU ${sku} already exists.`);
    }
    const prod = {
      id: nextId(db.products),
      name: String(body.name).trim(),
      nameTa: body.nameTa ? String(body.nameTa).trim() : null,
      sku,
      barcode: body.barcode ? String(body.barcode).trim() : null,
      categoryId: Number(body.categoryId),
      brandId: body.brandId ? Number(body.brandId) : null,
      unitId: Number(body.unitId),
      description: body.description || '',
      purchasePrice: Number(body.purchasePrice || 0),
      sellingPrice: Number(body.sellingPrice || 0),
      mrp: Number(body.mrp || 0),
      taxRate: Number(body.taxRate || 0),
      hsnCode: body.hsnCode || '',
      position: body.position ? String(body.position).trim() : null,
      rack: body.rack ? String(body.rack).trim() : (body.position ? String(body.position).trim() : ''),
      rackNo: body.rackNo ? String(body.rackNo).trim() : '',
      minStockLevel: Number(body.minStockLevel || 10),
      imageUrl: body.imageUrl || null,
      trackExpiry: Boolean(body.trackExpiry ?? true),
      isActive: body.isActive ?? true,
      isDemo: false,
    };
    db.products.unshift(prod);

    const supId = body.supplierId ? Number(body.supplierId) : null;
    if (supId) {
      db.supplierProducts = db.supplierProducts || [];
      if (!db.supplierProducts.some((sp) => sp.supplierId === supId && sp.productId === prod.id)) {
        db.supplierProducts.push({
          id: nextId(db.supplierProducts),
          supplierId: supId,
          productId: prod.id,
          supplyPrice: prod.purchasePrice,
          isPreferred: true,
        });
      }
    }

    const initQty = roundQty(body.initialStock || 0);
    if (initQty > 0) {
      const batch = {
        id: nextId(db.batches),
        batchNumber: body.batchNumber ? String(body.batchNumber).trim() : `B-${prod.sku.slice(-4)}-01`,
        productId: prod.id,
        supplierId: supId,
        mfgDate: new Date().toISOString(),
        expiryDate: body.expiryDate ? new Date(body.expiryDate).toISOString() : null,
        quantityReceived: initQty,
        availableQty: initQty,
        reservedQty: 0,
        costPrice: prod.purchasePrice,
        location: 'MAIN_STORE',
        status: 'ACTIVE',
        isDemo: false,
      };
      db.batches.push(batch);
      db.inventoryTransactions.unshift({
        id: nextId(db.inventoryTransactions),
        productId: prod.id,
        batchId: batch.id,
        type: 'STOCK_IN',
        quantityChange: initQty,
        balanceAfter: initQty,
        unitCost: prod.purchasePrice,
        location: 'MAIN_STORE',
        referenceType: 'OPENING_STOCK',
        reason: 'Initial stock on product creation',
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }

    addAudit(db, user.id, 'CREATE', 'PRODUCTS', `Created product ${prod.name} (${prod.sku})`);
    syncProductInventoryAlerts(db, prod.id);
    saveDb(db);
    return { success: true, data: enrichProduct(db, prod) };
  }

  if (method === 'PUT' && prodMatch) {
    const { user } = requireStaff(db, config, 'products.write');
    const pid = Number(prodMatch[1]);
    const prod = db.products.find((p) => p.id === pid);
    if (!prod) throw new HttpError(404, 'Product not found.');
    Object.assign(prod, {
      name: body.name ?? prod.name,
      nameTa: body.nameTa !== undefined ? body.nameTa || null : prod.nameTa,
      sku: body.sku ?? prod.sku,
      barcode: body.barcode !== undefined ? body.barcode || null : prod.barcode,
      categoryId: body.categoryId ? Number(body.categoryId) : prod.categoryId,
      brandId: body.brandId !== undefined ? (body.brandId ? Number(body.brandId) : null) : prod.brandId,
      unitId: body.unitId ? Number(body.unitId) : prod.unitId,
      description: body.description ?? prod.description,
      purchasePrice: body.purchasePrice !== undefined ? Number(body.purchasePrice) : prod.purchasePrice,
      sellingPrice: body.sellingPrice !== undefined ? Number(body.sellingPrice) : prod.sellingPrice,
      mrp: body.mrp !== undefined ? Number(body.mrp) : prod.mrp,
      taxRate: body.taxRate !== undefined ? Number(body.taxRate) : prod.taxRate,
      hsnCode: body.hsnCode ?? prod.hsnCode,
      position: body.position !== undefined ? (body.position ? String(body.position).trim() : null) : prod.position,
      rack: body.rack !== undefined ? String(body.rack).trim() : (prod.rack || ''),
      rackNo: body.rackNo !== undefined ? String(body.rackNo).trim() : (prod.rackNo || ''),
      minStockLevel: body.minStockLevel !== undefined ? Number(body.minStockLevel) : prod.minStockLevel,
      imageUrl: body.imageUrl !== undefined ? body.imageUrl || null : prod.imageUrl,
      trackExpiry: body.trackExpiry ?? prod.trackExpiry,
      isActive: body.isActive ?? prod.isActive,
    });

    if (body.supplierId) {
      const supId = Number(body.supplierId);
      db.supplierProducts = db.supplierProducts || [];
      if (!db.supplierProducts.some((sp) => sp.supplierId === supId && sp.productId === pid)) {
        db.supplierProducts.push({
          id: nextId(db.supplierProducts),
          supplierId: supId,
          productId: pid,
          supplyPrice: prod.purchasePrice,
          isPreferred: true,
        });
      }
    }

    const now = new Date();
    const activeBatches = db.batches
      .filter((b) => b.productId === pid && b.status === 'ACTIVE' && !isBatchExpired(b, now))
      .sort((a, b) => new Date(a.expiryDate || '2999-01-01') - new Date(b.expiryDate || '2999-01-01'));

    if (body.stockQuantity !== undefined && body.stockQuantity !== '' && body.stockQuantity !== null) {
      const targetQty = Math.max(0, roundQty(body.stockQuantity));
      const currentQty = roundQty(activeBatches.reduce((s, b) => s + Number(b.availableQty || 0), 0));
      const diff = roundQty(targetQty - currentQty);
      if (Math.abs(diff) > 0.0001) {
        if (diff > 0) {
          if (activeBatches.length > 0) {
            const b = activeBatches[0];
            b.availableQty = roundQty(Number(b.availableQty) + diff);
            b.quantityReceived = roundQty(Number(b.quantityReceived || 0) + diff);
            if (body.expiryDate) b.expiryDate = new Date(body.expiryDate).toISOString();
          } else {
            const b = {
              id: nextId(db.batches),
              batchNumber: `B-${prod.sku.slice(-4)}-${Date.now().toString().slice(-3)}`,
              productId: pid,
              supplierId: body.supplierId ? Number(body.supplierId) : null,
              mfgDate: now.toISOString(),
              expiryDate: body.expiryDate ? new Date(body.expiryDate).toISOString() : null,
              quantityReceived: diff,
              availableQty: diff,
              reservedQty: 0,
              costPrice: prod.purchasePrice,
              location: 'MAIN_STORE',
              status: 'ACTIVE',
              isDemo: false,
            };
            db.batches.push(b);
            activeBatches.push(b);
          }
        } else {
          let toDeduct = Math.abs(diff);
          for (const b of activeBatches) {
            if (toDeduct <= 0) break;
            const take = Math.min(toDeduct, Number(b.availableQty));
            b.availableQty = roundQty(Number(b.availableQty) - take);
            toDeduct = roundQty(toDeduct - take);
          }
        }
        db.inventoryTransactions.unshift({
          id: nextId(db.inventoryTransactions),
          productId: pid,
          batchId: activeBatches[0]?.id || null,
          type: 'ADJUSTMENT',
          quantityChange: diff,
          balanceAfter: targetQty,
          unitCost: prod.purchasePrice,
          location: 'MAIN_STORE',
          referenceType: 'PRODUCT_EDIT',
          reason: 'Stock updated from Stock & Inventory',
          createdById: user.id,
          createdAt: now.toISOString(),
          isDemo: false,
        });
      }
    }

    if (body.expiryDate !== undefined && activeBatches.length > 0) {
      activeBatches[0].expiryDate = body.expiryDate ? new Date(body.expiryDate).toISOString() : null;
    }

    addAudit(db, user.id, 'UPDATE', 'PRODUCTS', `Updated product ${prod.name}`);
    syncProductInventoryAlerts(db, prod.id);
    saveDb(db);
    return { success: true, data: enrichProduct(db, prod) };
  }

  if (method === 'DELETE' && prodMatch) {
    const { user } = requireStaff(db, config, 'products.write');
    const pid = Number(prodMatch[1]);
    const prod = db.products.find((p) => p.id === pid);
    if (!prod) throw new HttpError(404, 'Product not found.');
    const hasSales = db.sales.some((s) => s.items.some((it) => it.productId === pid));
    if (hasSales) {
      prod.isActive = false;
      addAudit(db, user.id, 'ARCHIVE', 'PRODUCTS', `Archived product ${prod.name}`);
      saveDb(db);
      return { success: true, message: 'Product archived (existing sales history preserved).' };
    }
    db.products = db.products.filter((p) => p.id !== pid);
    db.batches = db.batches.filter((b) => b.productId !== pid);
    addAudit(db, user.id, 'DELETE', 'PRODUCTS', `Deleted product ${prod.name}`);
    saveDb(db);
    return { success: true, message: 'Product deleted permanently.' };
  }

  // ================= INVENTORY =================
  if (method === 'GET' && path === '/inventory/overview') {
    requireStaff(db, config, 'inventory.view');
    const search = (query.get('search') || '').trim().toLowerCase();
    const lowStockOnly = query.get('lowStockOnly') === 'true';

    let items = db.products
      .filter((p) => p.isActive)
      .map((p) => {
        const ep = enrichProduct(db, p);
        return {
          id: ep.id,
          name: ep.name,
          sku: ep.sku,
          categoryName: ep.category?.name || 'Uncategorized',
          unitCode: ep.unit?.shortCode || 'pcs',
          position: ep.position || null,
          availableQty: ep.availableStock,
          reservedQty: ep.reservedStock,
          expiredQty: ep.expiredStock,
          minStockLevel: ep.minStockLevel,
          isLowStock: ep.isLowStock,
          costValuation: roundMoney(ep.availableStock * Number(ep.purchasePrice)),
          retailValuation: roundMoney(ep.availableStock * Number(ep.sellingPrice)),
        };
      });

    const summary = {
      totalCostValuation: roundMoney(items.reduce((s, i) => s + i.costValuation, 0)),
      totalRetailValuation: roundMoney(items.reduce((s, i) => s + i.retailValuation, 0)),
      lowStockCount: items.filter((i) => i.isLowStock).length,
      outOfStockCount: items.filter((i) => i.availableQty === 0).length,
    };

    if (lowStockOnly) items = items.filter((i) => i.isLowStock);
    if (search) items = items.filter((i) => i.name.toLowerCase().includes(search) || i.sku.toLowerCase().includes(search));

    return { success: true, data: { summary, items } };
  }

  if (method === 'GET' && path === '/inventory/transactions') {
    requireStaff(db, config, 'inventory.view');
    const limit = Number(query.get('limit') || 50);
    const data = [...db.inventoryTransactions]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, limit)
      .map((t) => {
        const prod = db.products.find((p) => p.id === t.productId);
        return { ...t, product: prod ? { id: prod.id, name: prod.name, sku: prod.sku } : null };
      });
    return { success: true, data };
  }

  if (method === 'GET' && path === '/inventory/discrepancies') {
    requireStaff(db, config, 'inventory.view');
    const data = db.inventoryTransactions
      .filter((t) => ['DAMAGE', 'ADJUSTMENT', 'WASTAGE', 'EXPIRY_DISPOSAL'].includes(t.type))
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 50)
      .map((t) => {
        const prod = db.products.find((p) => p.id === t.productId);
        return { ...t, product: prod ? { id: prod.id, name: prod.name, sku: prod.sku } : null };
      });
    return { success: true, data };
  }

  if (method === 'POST' && path === '/inventory/adjust') {
    const { user } = requireStaff(db, config, 'inventory.adjust');
    const productId = Number(body.productId);
    const prod = db.products.find((p) => p.id === productId);
    if (!prod) throw new HttpError(404, 'Product not found.');
    const qty = roundQty(body.quantity);
    if (qty <= 0) throw new HttpError(400, 'Quantity must be positive.');
    const isIncrease = body.type === 'STOCK_IN' || (body.type === 'ADJUSTMENT' && body.direction === 'IN');

    if (isIncrease) {
      const batch = {
        id: nextId(db.batches),
        batchNumber: body.batchNumber || `ADJ-${Date.now().toString().slice(-6)}`,
        productId,
        supplierId: null,
        mfgDate: new Date().toISOString(),
        expiryDate: body.expiryDate ? new Date(body.expiryDate).toISOString() : null,
        quantityReceived: qty,
        availableQty: qty,
        reservedQty: 0,
        costPrice: prod.purchasePrice,
        location: body.location || 'MAIN_STORE',
        status: 'ACTIVE',
        isDemo: false,
      };
      db.batches.push(batch);
      db.inventoryTransactions.unshift({
        id: nextId(db.inventoryTransactions),
        productId,
        batchId: batch.id,
        type: body.type || 'STOCK_IN',
        quantityChange: qty,
        balanceAfter: qty,
        unitCost: prod.purchasePrice,
        location: batch.location,
        referenceType: 'MANUAL_ADJUST',
        reason: body.reason || 'Manual stock in',
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    } else {
      const batch = db.batches.find(
        (b) => b.productId === productId && b.status === 'ACTIVE' && Number(b.availableQty) >= qty
      ) || db.batches.find((b) => b.productId === productId && b.status === 'ACTIVE' && Number(b.availableQty) > 0);
      if (!batch || Number(batch.availableQty) < qty) {
        throw new HttpError(400, 'Insufficient batch quantity to deduct.');
      }
      batch.availableQty = roundQty(Number(batch.availableQty) - qty);
      db.inventoryTransactions.unshift({
        id: nextId(db.inventoryTransactions),
        productId,
        batchId: batch.id,
        type: body.type || 'ADJUSTMENT',
        quantityChange: -qty,
        balanceAfter: batch.availableQty,
        unitCost: batch.costPrice,
        location: batch.location,
        referenceType: 'MANUAL_ADJUST',
        reason: body.reason || 'Manual deduction',
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }
    addAudit(db, user.id, 'ADJUST', 'INVENTORY', `${body.type} ${qty} of ${prod.name}`);
    syncProductInventoryAlerts(db, prod.id);
    saveDb(db);
    return { success: true, message: 'Inventory adjusted' };
  }

  if (method === 'POST' && path === '/inventory/transfer') {
    const { user } = requireStaff(db, config, 'inventory.adjust');
    const batch = db.batches.find((b) => b.id === Number(body.batchId));
    if (!batch) throw new HttpError(404, 'Source batch not found.');
    const qty = roundQty(body.quantity);
    if (qty <= 0 || qty > Number(batch.availableQty)) {
      throw new HttpError(400, 'Invalid transfer quantity.');
    }
    batch.availableQty = roundQty(Number(batch.availableQty) - qty);
    const destBatch = {
      ...batch,
      id: nextId(db.batches),
      batchNumber: `${batch.batchNumber}-TR`,
      location: body.toLocation || 'MAIN_STORE',
      quantityReceived: qty,
      availableQty: qty,
      reservedQty: 0,
    };
    db.batches.push(destBatch);
    db.inventoryTransactions.unshift({
      id: nextId(db.inventoryTransactions),
      productId: batch.productId,
      batchId: batch.id,
      type: 'TRANSFER',
      quantityChange: -qty,
      balanceAfter: batch.availableQty,
      unitCost: batch.costPrice,
      location: `${batch.location} -> ${destBatch.location}`,
      referenceType: 'TRANSFER',
      reason: body.reason || 'Inter-location transfer',
      createdById: user.id,
      createdAt: new Date().toISOString(),
      isDemo: false,
    });
    addAudit(db, user.id, 'TRANSFER', 'INVENTORY', `Transferred ${qty} of batch ${batch.batchNumber} to ${destBatch.location}`);
    saveDb(db);
    return { success: true, data: destBatch };
  }

  if (method === 'POST' && path === '/inventory/reconcile') {
    const { user } = requireStaff(db, config, 'inventory.adjust');
    const pid = Number(body.productId);
    const prod = db.products.find((p) => p.id === pid);
    if (!prod) throw new HttpError(404, 'Product not found.');
    const physicalQty = roundQty(body.physicalQty);
    const current = computeProductStocks(db, pid).availableStock;
    const variance = roundQty(physicalQty - current);
    if (variance !== 0) {
      if (variance > 0) {
        const b = {
          id: nextId(db.batches),
          batchNumber: `REC-${Date.now().toString().slice(-5)}`,
          productId: pid,
          supplierId: null,
          mfgDate: new Date().toISOString(),
          expiryDate: null,
          quantityReceived: variance,
          availableQty: variance,
          reservedQty: 0,
          costPrice: prod.purchasePrice,
          location: 'MAIN_STORE',
          status: 'ACTIVE',
          isDemo: false,
        };
        db.batches.push(b);
      } else {
        let rem = Math.abs(variance);
        for (const b of db.batches.filter((x) => x.productId === pid && x.status === 'ACTIVE' && Number(x.availableQty) > 0)) {
          if (rem <= 0) break;
          const take = Math.min(rem, Number(b.availableQty));
          b.availableQty = roundQty(Number(b.availableQty) - take);
          rem = roundQty(rem - take);
        }
      }
      db.inventoryTransactions.unshift({
        id: nextId(db.inventoryTransactions),
        productId: pid,
        batchId: null,
        type: 'ADJUSTMENT',
        quantityChange: variance,
        balanceAfter: physicalQty,
        unitCost: prod.purchasePrice,
        location: 'MAIN_STORE',
        referenceType: 'RECONCILE',
        reason: body.reason || 'Physical shelf reconciliation',
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }
    addAudit(db, user.id, 'RECONCILE', 'INVENTORY', `Reconciled ${prod.name} (variance: ${variance})`);
    saveDb(db);
    return { success: true, data: { variance, physicalQty } };
  }

  // ================= EXPIRY =================
  if (method === 'GET' && path === '/expiry/dashboard') {
    requireStaff(db, config, 'inventory.view');
    return { success: true, data: computeExpiryData(db) };
  }

  if (method === 'GET' && path === '/expiry/batches') {
    requireStaff(db, config, 'inventory.view');
    const statusFilter = query.get('status');
    const data = db.batches
      .filter((b) => (!statusFilter || b.status === statusFilter) && Number(b.availableQty) > 0)
      .map((b) => {
        const prod = db.products.find((p) => p.id === b.productId);
        return { ...b, product: prod ? { id: prod.id, name: prod.name, sku: prod.sku } : null };
      });
    return { success: true, data };
  }

  const disposeMatch = path.match(/^\/expiry\/batches\/(\d+)\/dispose$/);
  if (method === 'POST' && disposeMatch) {
    const { user } = requireStaff(db, config, 'expiry.manage');
    const bid = Number(disposeMatch[1]);
    const batch = db.batches.find((b) => b.id === bid);
    if (!batch) throw new HttpError(404, 'Batch not found.');
    const qty = Number(batch.availableQty || 0);
    batch.availableQty = 0;
    batch.status = body.action === 'RETURN_TO_SUPPLIER' ? 'RETURNED' : 'DISPOSED';
    db.inventoryTransactions.unshift({
      id: nextId(db.inventoryTransactions),
      productId: batch.productId,
      batchId: batch.id,
      type: body.action === 'RETURN_TO_SUPPLIER' ? 'PURCHASE_RETURN' : 'EXPIRY_DISPOSAL',
      quantityChange: -qty,
      balanceAfter: 0,
      unitCost: batch.costPrice,
      location: batch.location,
      referenceType: body.action || 'DISCARD',
      reason: body.reason || 'Expired batch disposed',
      createdById: user.id,
      createdAt: new Date().toISOString(),
      isDemo: false,
    });
    addAudit(db, user.id, 'DISPOSE', 'EXPIRY', `Disposed batch ${batch.batchNumber} (${qty} units)`);
    saveDb(db);
    return { success: true, data: batch };
  }

  // ================= SUPPLIERS & PURCHASES =================
  function getSupplierProductsList(supId) {
    const map = new Map();
    (db.supplierProducts || [])
      .filter((sp) => sp.supplierId === supId)
      .forEach((sp) => {
        const prod = db.products.find((p) => p.id === sp.productId);
        if (!prod) return;
        const enriched = enrichProduct(db, prod);
        map.set(prod.id, {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          categoryName: enriched.category?.name || null,
          unitShortCode: enriched.unit?.shortCode || '',
          availableStock: enriched.availableStock,
          minStockLevel: Number(prod.minStockLevel || 0),
          supplyPrice: Number(sp.supplyPrice ?? prod.purchasePrice ?? 0),
          lastCost: Number(sp.supplyPrice ?? prod.purchasePrice ?? 0),
          isPreferred: Boolean(sp.isPreferred),
          mapped: true,
        });
      });
    (db.batches || [])
      .filter((b) => b.supplierId === supId)
      .forEach((b) => {
        if (map.has(b.productId)) return;
        const prod = db.products.find((p) => p.id === b.productId);
        if (!prod) return;
        const enriched = enrichProduct(db, prod);
        map.set(prod.id, {
          productId: prod.id,
          name: prod.name,
          sku: prod.sku,
          categoryName: enriched.category?.name || null,
          unitShortCode: enriched.unit?.shortCode || '',
          availableStock: enriched.availableStock,
          minStockLevel: Number(prod.minStockLevel || 0),
          supplyPrice: Number(b.costPrice ?? prod.purchasePrice ?? 0),
          lastCost: Number(b.costPrice ?? prod.purchasePrice ?? 0),
          isPreferred: false,
          mapped: false,
        });
      });
    return Array.from(map.values());
  }

  if (method === 'GET' && path === '/suppliers') {
    requireStaff(db, config, 'suppliers.view');
    const search = (query.get('search') || '').trim().toLowerCase();
    const activeOnly = query.get('activeOnly') === 'true';
    let list = db.suppliers
      .filter((s) => !activeOnly || s.isActive)
      .map((s) => {
        const suppliedProducts = getSupplierProductsList(s.id);
        const activeOrdersCount = db.purchaseOrders.filter(
          (po) => po.supplierId === s.id && po.status !== 'CANCELLED' && po.trackingStatus !== 'VERIFIED'
        ).length;
        return {
          ...s,
          ...computeSupplierSummary(db, s.id),
          suppliedProducts,
          suppliedProductCount: suppliedProducts.length,
          activeOrdersCount,
        };
      });
    if (search) {
      list = list.filter(
        (s) =>
          s.businessName.toLowerCase().includes(search) ||
          s.supplierCode.toLowerCase().includes(search) ||
          s.phone.includes(search) ||
          (s.gstin || '').toLowerCase().includes(search) ||
          s.suppliedProducts.some((sp) => sp.name.toLowerCase().includes(search))
      );
    }
    return { success: true, data: list };
  }

  const supMatch = path.match(/^\/suppliers\/(\d+)$/);
  if (method === 'GET' && supMatch) {
    requireStaff(db, config, 'suppliers.view');
    const sid = Number(supMatch[1]);
    const sup = db.suppliers.find((s) => s.id === sid);
    if (!sup) throw new HttpError(404, 'Supplier not found.');
    const summary = computeSupplierSummary(db, sid);
    const suppliedProducts = getSupplierProductsList(sid);
    const purchaseOrders = db.purchaseOrders
      .filter((po) => po.supplierId === sid)
      .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate))
      .map((po) => buildPoResponse(db, po));

    const events = [
      ...db.goodsReceipts
        .filter((g) => g.supplierId === sid)
        .map((g) => ({
          date: g.receivedDate,
          reference: g.receiptNumber,
          description: `Goods Received (${g.supplierInvoiceNo || 'GRN'})`,
          credit: Number(g.totalAmount),
          debit: 0,
        })),
      ...db.supplierPayments
        .filter((p) => p.supplierId === sid)
        .map((p) => ({
          date: p.paidAt,
          reference: p.paymentNumber,
          description: `Payment via ${p.method} ${p.reference ? `(${p.reference})` : ''}`,
          credit: 0,
          debit: Number(p.amount),
        })),
    ].sort((a, b) => new Date(a.date) - new Date(b.date));

    let running = 0;
    const ledger = events.map((ev) => {
      running = roundMoney(running + ev.credit - ev.debit);
      return { ...ev, balanceAfter: running };
    });

    return { success: true, data: { ...sup, summary, suppliedProducts, purchaseOrders, ledger: ledger.reverse() } };
  }

  if (method === 'POST' && path === '/suppliers') {
    const { user } = requireStaff(db, config, 'suppliers.write');
    const id = nextId(db.suppliers);
    const sup = {
      id,
      supplierCode: `SUP-${String(id + 100).padStart(4, '0')}`,
      businessName: String(body.businessName || '').trim(),
      contactPerson: body.contactPerson || '',
      phone: String(body.phone || '').trim(),
      email: body.email || '',
      address: body.address || '',
      city: body.city || '',
      state: body.state || 'Tamil Nadu',
      gstin: body.gstin || '',
      paymentTermsDays: Number(body.paymentTermsDays || 30),
      isActive: true,
      isDemo: false,
    };
    db.suppliers.push(sup);
    if (Array.isArray(body.productIds)) {
      db.supplierProducts = db.supplierProducts || [];
      body.productIds.forEach((pid) => {
        const prod = db.products.find((p) => p.id === Number(pid));
        if (prod) {
          db.supplierProducts.push({
            id: nextId(db.supplierProducts),
            supplierId: id,
            productId: prod.id,
            supplyPrice: prod.purchasePrice,
            isPreferred: true,
          });
        }
      });
    }
    addAudit(db, user.id, 'CREATE', 'SUPPLIERS', `Added supplier ${sup.businessName}`);
    saveDb(db);
    return { success: true, data: sup };
  }

  if (method === 'PUT' && supMatch) {
    const { user } = requireStaff(db, config, 'suppliers.write');
    const sid = Number(supMatch[1]);
    const sup = db.suppliers.find((s) => s.id === sid);
    if (!sup) throw new HttpError(404, 'Supplier not found.');
    Object.assign(sup, {
      businessName: body.businessName ?? sup.businessName,
      contactPerson: body.contactPerson ?? sup.contactPerson,
      phone: body.phone ?? sup.phone,
      email: body.email ?? sup.email,
      address: body.address ?? sup.address,
      city: body.city ?? sup.city,
      state: body.state ?? sup.state,
      gstin: body.gstin ?? sup.gstin,
      paymentTermsDays: Number(body.paymentTermsDays ?? sup.paymentTermsDays),
    });
    if (Array.isArray(body.productIds)) {
      const pids = body.productIds.map((x) => Number(x));
      db.supplierProducts = (db.supplierProducts || []).filter(
        (sp) => sp.supplierId !== sid || pids.includes(sp.productId)
      );
      pids.forEach((pid) => {
        if (!db.supplierProducts.some((sp) => sp.supplierId === sid && sp.productId === pid)) {
          const prod = db.products.find((p) => p.id === pid);
          if (prod) {
            db.supplierProducts.push({
              id: nextId(db.supplierProducts),
              supplierId: sid,
              productId: pid,
              supplyPrice: prod.purchasePrice,
              isPreferred: true,
            });
          }
        }
      });
    }
    addAudit(db, user.id, 'UPDATE', 'SUPPLIERS', `Updated supplier ${sup.businessName}`);
    saveDb(db);
    return { success: true, data: sup };
  }

  const supAddProdMatch = path.match(/^\/suppliers\/(\d+)\/products$/);
  if (method === 'POST' && supAddProdMatch) {
    const { user } = requireStaff(db, config, 'suppliers.write');
    const sid = Number(supAddProdMatch[1]);
    const pid = Number(body.productId);
    const sup = db.suppliers.find((s) => s.id === sid);
    const prod = db.products.find((p) => p.id === pid);
    if (!sup || !prod) throw new HttpError(404, 'Supplier or product not found.');
    db.supplierProducts = db.supplierProducts || [];
    let link = db.supplierProducts.find((sp) => sp.supplierId === sid && sp.productId === pid);
    if (link) {
      link.supplyPrice = body.supplyPrice !== undefined && body.supplyPrice !== null ? Number(body.supplyPrice) : link.supplyPrice;
      link.isPreferred = body.isPreferred ?? link.isPreferred;
    } else {
      link = {
        id: nextId(db.supplierProducts),
        supplierId: sid,
        productId: pid,
        supplyPrice: body.supplyPrice !== undefined && body.supplyPrice !== null ? Number(body.supplyPrice) : prod.purchasePrice,
        isPreferred: body.isPreferred ?? true,
      };
      db.supplierProducts.push(link);
    }
    addAudit(db, user.id, 'UPDATE', 'SUPPLIERS', `Linked ${prod.name} to ${sup.businessName}`);
    saveDb(db);
    return { success: true, data: link };
  }

  const supRemProdMatch = path.match(/^\/suppliers\/(\d+)\/products\/(\d+)$/);
  if (method === 'DELETE' && supRemProdMatch) {
    const { user } = requireStaff(db, config, 'suppliers.write');
    const sid = Number(supRemProdMatch[1]);
    const pid = Number(supRemProdMatch[2]);
    db.supplierProducts = (db.supplierProducts || []).filter(
      (sp) => !(sp.supplierId === sid && sp.productId === pid)
    );
    addAudit(db, user.id, 'DELETE', 'SUPPLIERS', `Unlinked product #${pid} from supplier #${sid}`);
    saveDb(db);
    return { success: true, data: { removed: true } };
  }

  if (method === 'POST' && path === '/suppliers/payments') {
    const { user } = requireStaff(db, config, 'suppliers.write');
    const pid = nextId(db.supplierPayments);
    const pay = {
      id: pid,
      paymentNumber: `SPAY-${String(pid + 1000).padStart(5, '0')}`,
      supplierId: Number(body.supplierId),
      goodsReceiptId: null,
      amount: roundMoney(body.amount),
      method: body.method || 'BANK_TRANSFER',
      reference: body.reference || null,
      notes: body.notes || null,
      paidAt: new Date().toISOString(),
      createdById: user.id,
      isDemo: false,
    };
    db.supplierPayments.push(pay);
    addAudit(db, user.id, 'PAYMENT', 'SUPPLIERS', `Paid INR ${pay.amount} to supplier #${pay.supplierId}`);
    saveDb(db);
    return { success: true, data: pay };
  }

  if (method === 'GET' && path === '/purchases') {
    requireStaff(db, config, 'purchases.view');
    const list = [...db.purchaseOrders]
      .sort((a, b) => new Date(b.orderDate) - new Date(a.orderDate))
      .map((po) => buildPoResponse(db, po));
    return { success: true, data: list };
  }

  if (method === 'POST' && path === '/purchases') {
    const { user } = requireStaff(db, config, 'purchases.write');
    const items = (body.items || []).map((it, idx) => {
      const qty = Number(it.orderedQty);
      const cost = Number(it.unitCost);
      const rate = Number(it.taxRate || 0);
      const sub = roundMoney(qty * cost);
      const tax = roundMoney((sub * rate) / 100);
      return {
        id: nextId(db.purchaseOrders) * 100 + idx + 1,
        productId: Number(it.productId),
        orderedQty: qty,
        receivedQty: 0,
        unitCost: cost,
        taxRate: rate,
        taxAmount: tax,
        totalAmount: roundMoney(sub + tax),
      };
    });
    const subtotal = roundMoney(items.reduce((s, it) => s + it.orderedQty * it.unitCost, 0));
    const taxAmount = roundMoney(items.reduce((s, it) => s + it.taxAmount, 0));
    const totalAmount = roundMoney(subtotal + taxAmount);
    const poId = nextId(db.purchaseOrders);
    const trackingStatus = body.trackingStatus || 'TO_ORDER';
    const po = {
      id: poId,
      poNumber: `PO-${getCurrentYear()}-${String(1000 + poId)}`,
      supplierId: Number(body.supplierId),
      status: trackingStatus !== 'TO_ORDER' ? 'APPROVED' : 'DRAFT',
      trackingStatus,
      orderDate: new Date().toISOString(),
      expectedDate: body.expectedDate || null,
      verifiedAt: trackingStatus === 'VERIFIED' ? new Date().toISOString() : null,
      verifiedById: trackingStatus === 'VERIFIED' ? user.id : null,
      notes: body.notes || null,
      subtotal,
      taxAmount,
      totalAmount,
      createdById: user.id,
      approvedById: trackingStatus !== 'TO_ORDER' ? user.id : null,
      approvedAt: trackingStatus !== 'TO_ORDER' ? new Date().toISOString() : null,
      items,
      isDemo: false,
    };
    db.purchaseOrders.unshift(po);
    addAudit(db, user.id, 'CREATE', 'PURCHASES', `Created PO ${po.poNumber} (${trackingStatus})`);
    saveDb(db);
    return { success: true, data: buildPoResponse(db, po) };
  }

  const poTrackingMatch = path.match(/^\/purchases\/(\d+)\/tracking$/);
  if (method === 'PATCH' && poTrackingMatch) {
    const { user } = requireStaff(db, config, 'purchases.write');
    const po = db.purchaseOrders.find((x) => x.id === Number(poTrackingMatch[1]));
    if (!po) throw new HttpError(404, 'Purchase order not found.');
    if (po.status === 'CANCELLED') throw new HttpError(400, 'Cancelled order cannot be moved.');
    const nextTracking = body.trackingStatus;
    if (!['TO_ORDER', 'DELIVERY_IN_PROGRESS', 'RECEIVED', 'VERIFIED'].includes(nextTracking)) {
      throw new HttpError(400, 'Invalid tracking status.');
    }

    if (body.receiveToStock && ['RECEIVED', 'VERIFIED'].includes(nextTracking)) {
      let grSub = 0;
      let grTax = 0;
      let receivedAny = false;
      po.items.forEach((poItem) => {
        const remaining = roundQty(Number(poItem.orderedQty) - Number(poItem.receivedQty));
        if (remaining <= 0) return;
        receivedAny = true;
        poItem.receivedQty = roundQty(Number(poItem.receivedQty) + remaining);
        const cost = Number(poItem.unitCost);
        const lineSub = roundMoney(remaining * cost);
        const lineTax = roundMoney((lineSub * Number(poItem.taxRate || 0)) / 100);
        grSub = roundMoney(grSub + lineSub);
        grTax = roundMoney(grTax + lineTax);
        const prod = db.products.find((p) => p.id === poItem.productId);
        const batch = {
          id: nextId(db.batches),
          batchNumber: `B-${prod?.sku?.slice(-4) || 'PO'}-${Date.now().toString().slice(-4)}`,
          productId: poItem.productId,
          supplierId: po.supplierId,
          mfgDate: new Date().toISOString(),
          expiryDate: null,
          quantityReceived: remaining,
          availableQty: remaining,
          reservedQty: 0,
          costPrice: cost,
          location: 'MAIN_STORE',
          status: 'ACTIVE',
          isDemo: false,
        };
        db.batches.push(batch);
        db.inventoryTransactions.unshift({
          id: nextId(db.inventoryTransactions),
          productId: poItem.productId,
          batchId: batch.id,
          type: 'STOCK_IN',
          quantityChange: remaining,
          balanceAfter: remaining,
          unitCost: cost,
          location: 'MAIN_STORE',
          referenceType: 'GOODS_RECEIPT',
          referenceId: po.id,
          reason: `Received via ${po.poNumber} (${nextTracking})`,
          createdById: user.id,
          createdAt: new Date().toISOString(),
          isDemo: false,
        });
      });
      if (receivedAny) {
        const grId = nextId(db.goodsReceipts);
        db.goodsReceipts.push({
          id: grId,
          receiptNumber: `GRN-${getCurrentYear()}-${String(1000 + grId)}`,
          purchaseOrderId: po.id,
          supplierId: po.supplierId,
          supplierInvoiceNo: null,
          receivedDate: new Date().toISOString(),
          subtotal: grSub,
          taxAmount: grTax,
          totalAmount: roundMoney(grSub + grTax),
          receivedById: user.id,
          isDemo: false,
        });
        po.status = 'RECEIVED';
      }
    }

    po.trackingStatus = nextTracking;
    if (nextTracking === 'TO_ORDER' && po.status !== 'RECEIVED') po.status = 'DRAFT';
    else if (nextTracking === 'DELIVERY_IN_PROGRESS' && po.status === 'DRAFT') {
      po.status = 'APPROVED';
      po.approvedById = user.id;
      po.approvedAt = new Date().toISOString();
    }
    if (nextTracking === 'VERIFIED') {
      po.verifiedAt = new Date().toISOString();
      po.verifiedById = user.id;
    }
    if (body.notes !== undefined) po.notes = body.notes;
    addAudit(db, user.id, 'UPDATE', 'PURCHASES', `Moved ${po.poNumber} to ${nextTracking}`);
    saveDb(db);
    return { success: true, data: buildPoResponse(db, po) };
  }

  const poApproveMatch = path.match(/^\/purchases\/(\d+)\/approve$/);
  if (method === 'POST' && poApproveMatch) {
    const { user } = requireStaff(db, config, 'purchases.approve');
    const po = db.purchaseOrders.find((x) => x.id === Number(poApproveMatch[1]));
    if (!po) throw new HttpError(404, 'Purchase order not found.');
    po.status = 'APPROVED';
    if (po.trackingStatus === 'TO_ORDER') po.trackingStatus = 'DELIVERY_IN_PROGRESS';
    po.approvedById = user.id;
    po.approvedAt = new Date().toISOString();
    addAudit(db, user.id, 'APPROVE', 'PURCHASES', `Approved PO ${po.poNumber}`);
    saveDb(db);
    return { success: true, data: buildPoResponse(db, po) };
  }

  const poCancelMatch = path.match(/^\/purchases\/(\d+)\/cancel$/);
  if (method === 'POST' && poCancelMatch) {
    const { user } = requireStaff(db, config, 'purchases.approve');
    const po = db.purchaseOrders.find((x) => x.id === Number(poCancelMatch[1]));
    if (!po) throw new HttpError(404, 'Purchase order not found.');
    po.status = 'CANCELLED';
    addAudit(db, user.id, 'CANCEL', 'PURCHASES', `Cancelled PO ${po.poNumber}`);
    saveDb(db);
    return { success: true, data: buildPoResponse(db, po) };
  }

  const poReceiveMatch = path.match(/^\/purchases\/(\d+)\/receive$/);
  if (method === 'POST' && poReceiveMatch) {
    const { user } = requireStaff(db, config, 'purchases.write');
    const po = db.purchaseOrders.find((x) => x.id === Number(poReceiveMatch[1]));
    if (!po) throw new HttpError(404, 'Purchase order not found.');
    let grSub = 0;
    let grTax = 0;

    (body.items || []).forEach((rec) => {
      const poItem = po.items.find((it) => it.id === Number(rec.poItemId));
      if (!poItem) return;
      const qty = roundQty(rec.quantityReceived);
      if (qty <= 0) return;
      poItem.receivedQty = roundQty(Number(poItem.receivedQty) + qty);
      const cost = Number(rec.unitCost || poItem.unitCost);
      const lineSub = roundMoney(qty * cost);
      const lineTax = roundMoney((lineSub * Number(poItem.taxRate || 0)) / 100);
      grSub = roundMoney(grSub + lineSub);
      grTax = roundMoney(grTax + lineTax);

      const batch = {
        id: nextId(db.batches),
        batchNumber: rec.batchNumber || `GRN-${Date.now().toString().slice(-5)}`,
        productId: poItem.productId,
        supplierId: po.supplierId,
        mfgDate: new Date().toISOString(),
        expiryDate: rec.expiryDate ? new Date(rec.expiryDate).toISOString() : null,
        quantityReceived: qty,
        availableQty: qty,
        reservedQty: 0,
        costPrice: cost,
        location: rec.location || 'MAIN_STORE',
        status: 'ACTIVE',
        isDemo: false,
      };
      db.batches.push(batch);
      db.inventoryTransactions.unshift({
        id: nextId(db.inventoryTransactions),
        productId: poItem.productId,
        batchId: batch.id,
        type: 'STOCK_IN',
        quantityChange: qty,
        balanceAfter: qty,
        unitCost: cost,
        location: batch.location,
        referenceType: 'GOODS_RECEIPT',
        referenceId: po.id,
        reason: `Received against ${po.poNumber}`,
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    });

    const allReceived = po.items.every((it) => Number(it.receivedQty) >= Number(it.orderedQty));
    po.status = allReceived ? 'RECEIVED' : 'PARTIAL';
    if (allReceived && po.trackingStatus !== 'VERIFIED') po.trackingStatus = 'RECEIVED';
    else if (!allReceived && po.trackingStatus === 'TO_ORDER') po.trackingStatus = 'DELIVERY_IN_PROGRESS';

    const grId = nextId(db.goodsReceipts);
    const gr = {
      id: grId,
      receiptNumber: `GRN-${getCurrentYear()}-${String(1000 + grId)}`,
      purchaseOrderId: po.id,
      supplierId: po.supplierId,
      supplierInvoiceNo: body.supplierInvoiceNo || null,
      receivedDate: new Date().toISOString(),
      subtotal: grSub,
      taxAmount: grTax,
      totalAmount: roundMoney(grSub + grTax),
      receivedById: user.id,
      isDemo: false,
    };
    db.goodsReceipts.push(gr);
    addAudit(db, user.id, 'RECEIVE', 'PURCHASES', `Posted ${gr.receiptNumber} for ${po.poNumber}`);
    saveDb(db);
    return { success: true, data: buildPoResponse(db, po) };
  }

  const poPdfMatch = path.match(/^\/purchases\/(\d+)\/pdf$/);
  if (method === 'GET' && poPdfMatch) {
    requireStaff(db, config, 'purchases.view');
    const po = db.purchaseOrders.find((x) => x.id === Number(poPdfMatch[1]));
    if (!po) throw new HttpError(404, 'Purchase order not found.');
    return buildPoPdfBlob(db, po);
  }

  // ================= CUSTOMERS, CREDIT, LOYALTY =================
  if (method === 'GET' && path === '/customers/credit/dashboard') {
    requireStaff(db, config, 'customers.view');
    return { success: true, data: computeCreditData(db) };
  }

  if (method === 'POST' && path === '/customers/credit/payments') {
    const { user } = requireStaff(db, config, 'credit.manage');
    const cid = Number(body.customerId);
    const cust = db.customers.find((c) => c.id === cid);
    if (!cust) throw new HttpError(404, 'Customer not found.');
    const entries = db.customerLedger.filter((e) => e.customerId === cid);
    const previousBalance = entries.length ? roundMoney(entries[entries.length - 1].balanceAfter) : 0;
    const paidAmount = roundMoney(body.amount);
    if (paidAmount <= 0 || paidAmount > previousBalance + 0.01) {
      throw new HttpError(400, 'Payment amount must be greater than 0 and not exceed outstanding balance.');
    }
    const newBalance = roundMoney(Math.max(0, previousBalance - paidAmount));
    const entryId = nextId(db.customerLedger);
    const entry = {
      id: entryId,
      customerId: cid,
      entryType: 'PAYMENT_RECEIVED',
      debit: 0,
      credit: paidAmount,
      balanceAfter: newBalance,
      paymentMethod: body.paymentMethod || 'CASH',
      receiptNumber: `CR-${String(entryId + 1000).padStart(5, '0')}`,
      notes: body.notes || 'Credit settlement',
      createdById: user.id,
      createdAt: new Date().toISOString(),
      isDemo: false,
    };
    db.customerLedger.push(entry);
    addAudit(db, user.id, 'COLLECTION', 'CREDIT', `Collected INR ${paidAmount} from ${cust.fullName}`);
    saveDb(db);
    return {
      success: true,
      data: {
        entry,
        customer: { id: cust.id, fullName: cust.fullName },
        previousBalance,
        paidAmount,
        newBalance,
      },
    };
  }

  if (method === 'GET' && path === '/customers/loyalty/overview') {
    requireStaff(db, config, 'customers.view');
    const tierBreakdown = { BRONZE: 0, SILVER: 0, GOLD: 0, PLATINUM: 0 };
    let totalActivePoints = 0;
    const accounts = db.loyaltyAccounts.map((la) => {
      tierBreakdown[la.tier] = (tierBreakdown[la.tier] || 0) + 1;
      totalActivePoints += Number(la.pointsBalance || 0);
      const cust = db.customers.find((c) => c.id === la.customerId);
      return { ...la, customer: cust ? { id: cust.id, fullName: cust.fullName, phone: cust.phone } : null };
    });
    const recentTransactions = [...db.loyaltyTransactions]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 40)
      .map((t) => {
        const la = db.loyaltyAccounts.find((a) => a.id === t.loyaltyAccountId);
        const cust = la ? db.customers.find((c) => c.id === la.customerId) : null;
        return {
          ...t,
          loyaltyAccount: cust ? { customer: { fullName: cust.fullName } } : null,
        };
      });

    return {
      success: true,
      data: {
        config: {
          pointsPer100: db.settings.loyaltyPointsPer100,
          pointValueInr: db.settings.loyaltyPointValueInr,
          minRedeemPoints: db.settings.loyaltyMinRedeemPoints,
        },
        summary: {
          totalMembers: accounts.length,
          totalActivePoints,
          tierBreakdown,
        },
        accounts,
        recentTransactions,
      },
    };
  }

  if (method === 'POST' && path === '/customers/loyalty/adjust') {
    const { user } = requireStaff(db, config, 'loyalty.manage');
    const cid = Number(body.customerId);
    const la = db.loyaltyAccounts.find((a) => a.customerId === cid);
    if (!la) throw new HttpError(404, 'Loyalty account not found.');
    const pts = Number(body.points);
    if (la.pointsBalance + pts < 0) throw new HttpError(400, 'Resulting points balance cannot be negative.');
    la.pointsBalance += pts;
    if (pts > 0) la.lifetimePoints += pts;
    updateCustomerLoyaltyTier(la);
    db.loyaltyTransactions.unshift({
      id: nextId(db.loyaltyTransactions),
      loyaltyAccountId: la.id,
      saleId: null,
      type: pts >= 0 ? 'BONUS' : 'REDEEM',
      points: pts,
      rupeeValue: Math.abs(pts) * Number(db.settings.loyaltyPointValueInr || 1),
      description: body.description || 'Manual adjustment',
      createdAt: new Date().toISOString(),
      isDemo: false,
    });
    addAudit(db, user.id, 'ADJUST', 'LOYALTY', `Adjusted ${pts} pts for customer #${cid}`);
    saveDb(db);
    return { success: true, data: la };
  }

  if (method === 'GET' && path === '/customers') {
    requireStaff(db, config, 'customers.view');
    const search = (query.get('search') || '').trim().toLowerCase();
    const page = Math.max(1, Number(query.get('page') || 1));
    const limit = Math.max(1, Number(query.get('limit') || 20));
    let list = db.customers.map((c) => enrichCustomer(db, c));
    if (search) {
      list = list.filter(
        (c) =>
          c.fullName.toLowerCase().includes(search) ||
          c.phone.includes(search) ||
          c.customerCode.toLowerCase().includes(search) ||
          (c.email || '').toLowerCase().includes(search)
      );
    }
    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      success: true,
      data: list.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total, totalPages },
    };
  }

  const custMatch = path.match(/^\/customers\/(\d+)$/);
  if (method === 'GET' && custMatch) {
    requireStaff(db, config, 'customers.view');
    const cid = Number(custMatch[1]);
    const cust = db.customers.find((c) => c.id === cid);
    if (!cust) throw new HttpError(404, 'Customer not found.');
    const enriched = enrichCustomer(db, cust);
    const sales = db.sales
      .filter((s) => s.customerId === cid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    const ledgerEntries = db.customerLedger
      .filter((e) => e.customerId === cid)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return { success: true, data: { ...enriched, sales, ledgerEntries } };
  }

  if (method === 'POST' && path === '/customers') {
    const { user } = requireStaff(db, config, 'customers.write');
    const phone = String(body.phone || '').trim();
    if (!body.fullName || !phone) throw new HttpError(400, 'Customer name and phone are required.');
    if (db.customers.some((c) => c.phone === phone)) {
      throw new HttpError(409, 'Customer with this phone number already exists.');
    }
    const cid = nextId(db.customers);
    const cust = {
      id: cid,
      customerCode: `CUST-${String(cid + 1000).padStart(4, '0')}`,
      fullName: String(body.fullName).trim(),
      phone,
      email: body.email || '',
      password: body.password || APP_DEFAULTS.demoCustomerPassword,
      creditLimit: Number(body.creditLimit ?? 5000),
      isDemo: false,
    };
    db.customers.unshift(cust);
    if (body.enrollLoyalty !== false) {
      db.loyaltyAccounts.push({
        id: nextId(db.loyaltyAccounts),
        customerId: cid,
        membershipNo: `MEM-${String(cid + 10000).padStart(5, '0')}`,
        tier: 'BRONZE',
        pointsBalance: 0,
        lifetimePoints: 0,
        isDemo: false,
      });
    }
    addAudit(db, user.id, 'CREATE', 'CUSTOMERS', `Registered customer ${cust.fullName}`);
    saveDb(db);
    return { success: true, data: enrichCustomer(db, cust) };
  }

  if (method === 'PUT' && custMatch) {
    const { user } = requireStaff(db, config, 'customers.write');
    const cid = Number(custMatch[1]);
    const cust = db.customers.find((c) => c.id === cid);
    if (!cust) throw new HttpError(404, 'Customer not found.');
    Object.assign(cust, {
      fullName: body.fullName ?? cust.fullName,
      phone: body.phone ?? cust.phone,
      email: body.email ?? cust.email,
      creditLimit: Number(body.creditLimit ?? cust.creditLimit),
    });
    addAudit(db, user.id, 'UPDATE', 'CUSTOMERS', `Updated customer ${cust.fullName}`);
    saveDb(db);
    return { success: true, data: enrichCustomer(db, cust) };
  }

  // ================= POS & SALES =================
  if (method === 'POST' && path === '/pos/checkout') {
    const { user } = requireStaff(db, config, 'pos.access');
    if (body.idempotencyKey && db.idempotencyKeys.includes(body.idempotencyKey)) {
      const existing = db.sales[0];
      if (existing) return { success: true, data: buildSaleResponse(db, existing) };
    }
    const itemsInput = Array.isArray(body.items) ? body.items : [];
    if (!itemsInput.length) throw new HttpError(400, 'Cart cannot be empty.');

    const customerId = body.customerId ? Number(body.customerId) : null;
    const cust = customerId ? db.customers.find((c) => c.id === customerId) : null;
    const enrichedCust = cust ? enrichCustomer(db, cust) : null;

    const paymentsInput = Array.isArray(body.payments) ? body.payments : [];
    const creditPortion = roundMoney(
      paymentsInput.filter((p) => p.method === 'CREDIT').reduce((s, p) => s + Number(p.amount), 0)
    );
    if (creditPortion > 0) {
      if (!enrichedCust) throw new HttpError(400, 'Registered customer required for Credit billing.');
      if (enrichedCust.outstandingCredit + creditPortion > Number(enrichedCust.creditLimit)) {
        throw new HttpError(400, `Credit limit exceeded. Available: INR ${roundMoney(enrichedCust.creditLimit - enrichedCust.outstandingCredit)}`);
      }
    }

    const saleId = nextId(db.sales);
    const invNum = `${db.settings.invoicePrefix || APP_DEFAULTS.invoicePrefix}-${getCurrentYear()}-${String(db.settings.nextInvoiceNumber).padStart(5, '0')}`;
    db.settings.nextInvoiceNumber = Number(db.settings.nextInvoiceNumber) + 1;
    const inclusiveOfTax = Boolean(body.inclusiveOfTax);

    let subtotal = 0;
    let taxAmount = 0;
    const saleItems = itemsInput.map((it, idx) => {
      const prod = db.products.find((p) => p.id === Number(it.productId));
      if (!prod) throw new HttpError(404, 'Product in cart not found.');
      const qty = roundQty(it.quantity);
      const avgCost = allocateFefoBatches(db, prod.id, qty, user.id, 'SALE', saleId, `POS bill ${invNum}`);
      const unitPrice = it.unitPrice !== undefined && Number(it.unitPrice) > 0 ? roundMoney(Number(it.unitPrice)) : Number(prod.sellingPrice);
      const taxRate = it.taxRate !== undefined ? Number(it.taxRate) : Number(prod.taxRate || 0);
      const gross = roundMoney(qty * unitPrice);
      const disc = Math.min(gross, Number(it.discountAmount || 0));
      const discountedGross = roundMoney(gross - disc);
      let net = discountedGross;
      let tax = 0;
      if (inclusiveOfTax && taxRate > 0) {
        net = roundMoney(discountedGross / (1 + taxRate / 100));
        tax = roundMoney(discountedGross - net);
      } else {
        tax = roundMoney((net * taxRate) / 100);
      }
      subtotal = roundMoney(subtotal + net);
      taxAmount = roundMoney(taxAmount + tax);
      return {
        id: saleId * 100 + idx + 1,
        productId: prod.id,
        quantity: qty,
        unitPrice,
        costPrice: avgCost,
        discountAmount: disc,
        taxRate,
        taxAmount: tax,
        totalAmount: roundMoney(net + tax),
      };
    });

    const billDisc = Math.min(subtotal, Math.max(0, Number(body.discountAmount || 0)));
    const freightCharges = Math.max(0, roundMoney(Number(body.freightCharges || 0)));
    const roundOff = roundMoney(Number(body.roundOff || 0));
    const redeemPts = Number(body.redeemPoints || 0);
    let loyaltyDiscount = 0;
    const la = customerId ? db.loyaltyAccounts.find((a) => a.customerId === customerId) : null;
    if (redeemPts > 0 && la) {
      if (redeemPts > la.pointsBalance) throw new HttpError(400, 'Insufficient loyalty points.');
      loyaltyDiscount = roundMoney(redeemPts * Number(db.settings.loyaltyPointValueInr || 1));
      la.pointsBalance -= redeemPts;
      db.loyaltyTransactions.unshift({
        id: nextId(db.loyaltyTransactions),
        loyaltyAccountId: la.id,
        saleId,
        type: 'REDEEM',
        points: -redeemPts,
        rupeeValue: loyaltyDiscount,
        description: `Redeemed on ${invNum}`,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }

    const totalAmount = roundMoney(Math.max(0, subtotal - billDisc + taxAmount + freightCharges - loyaltyDiscount + roundOff));
    const paidAmount = roundMoney(Math.max(0, totalAmount - creditPortion));

    const sale = {
      id: saleId,
      idempotencyKey: body.idempotencyKey ? String(body.idempotencyKey) : null,
      invoiceNumber: invNum,
      customerId,
      cashierId: user.id,
      channel: 'POS',
      status: 'COMPLETED',
      subtotal,
      discountAmount: billDisc,
      loyaltyDiscount,
      freightCharges,
      roundOff,
      inclusiveOfTax,
      taxAmount,
      totalAmount,
      paidAmount,
      creditAmount: creditPortion,
      notes: body.notes ? String(body.notes) : null,
      createdAt: body.billDate ? new Date(body.billDate).toISOString() : new Date().toISOString(),
      items: saleItems,
      payments: paymentsInput.map((p, i) => ({
        id: saleId * 10 + i + 1,
        method: p.method,
        amount: roundMoney(p.amount),
        status: p.method === 'CREDIT' ? 'PENDING' : 'PAID',
        paidAt: new Date().toISOString(),
        reference: p.reference || null,
      })),
      isDemo: false,
    };
    db.sales.unshift(sale);

    if (creditPortion > 0 && cust) {
      const custEntries = db.customerLedger.filter((e) => e.customerId === cust.id);
      const prevBal = custEntries.length ? custEntries[custEntries.length - 1].balanceAfter : 0;
      db.customerLedger.push({
        id: nextId(db.customerLedger),
        customerId: cust.id,
        entryType: 'CREDIT_SALE',
        debit: creditPortion,
        credit: 0,
        balanceAfter: roundMoney(prevBal + creditPortion),
        dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
        referenceType: 'SALE',
        referenceId: saleId,
        notes: `Credit purchase on ${invNum}`,
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }

    if (la && paidAmount > 0) {
      const earned = Math.floor((paidAmount / 100) * Number(db.settings.loyaltyPointsPer100 || 2));
      if (earned > 0) {
        la.pointsBalance += earned;
        la.lifetimePoints += earned;
        updateCustomerLoyaltyTier(la);
        db.loyaltyTransactions.unshift({
          id: nextId(db.loyaltyTransactions),
          loyaltyAccountId: la.id,
          saleId,
          type: 'EARN',
          points: earned,
          rupeeValue: earned * Number(db.settings.loyaltyPointValueInr || 1),
          description: `Earned on ${invNum}`,
          createdAt: new Date().toISOString(),
          isDemo: false,
        });
      }
    }

    if (body.idempotencyKey) db.idempotencyKeys.push(body.idempotencyKey);
    const billCust = customerId ? db.customers.find((c) => c.id === customerId) : null;
    pushInboxNotification(db, {
      category: 'BILL',
      severity: 'INFO',
      title: `Bill Generated: ${invNum}`,
      message: `Counter bill completed for ${billCust?.fullName || 'Walk-in Customer'} — Total Rs. ${totalAmount.toFixed(2)}. Stock automatically deducted.`,
      entityType: 'SALE',
      entityId: saleId,
      metadata: {
        invoiceNumber: invNum,
        totalAmount,
        channel: 'POS',
        customerName: billCust?.fullName || 'Walk-in Customer',
      },
    });
    saleItems.forEach((si) => {
      const prod = db.products.find((p) => p.id === si.productId);
      if (!prod) return;
      const ep = enrichProduct(db, prod);
      if (ep.isLowStock) {
        pushInboxNotification(db, {
          category: 'LOW_STOCK',
          severity: ep.availableStock === 0 ? 'CRITICAL' : 'WARNING',
          title: ep.availableStock === 0 ? `Out of stock: ${ep.name}` : `Low stock: ${ep.name}`,
          message: `${ep.name} (${ep.sku}) dropped to ${ep.availableStock} ${ep.unit?.shortCode || ''} after billing (min: ${ep.minStockLevel}).`,
          entityType: 'PRODUCT',
          entityId: ep.id,
          metadata: { productId: ep.id, productName: ep.name, supplierId: ep.suppliers?.[0]?.id || null },
        });
      }
    });
    addAudit(db, user.id, 'SALE', 'POS', `Generated invoice ${invNum} for INR ${totalAmount}`);
    ensurePickingSessionForSale(db, sale, user.id);
    saveDb(db);
    return { success: true, data: buildSaleResponse(db, sale) };
  }

  if (method === 'GET' && path === '/pos/sales') {
    requireStaff(db, config, 'sales.view');
    const search = (query.get('search') || '').trim().toLowerCase();
    const paymentMethod = query.get('paymentMethod');
    const channel = query.get('channel');
    const startDate = query.get('startDate');
    const endDate = query.get('endDate');
    const page = Math.max(1, Number(query.get('page') || 1));
    const limit = Math.max(1, Number(query.get('limit') || 20));

    let list = [...db.sales]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((s) => buildSaleResponse(db, s));

    if (channel) {
      list = list.filter((s) => s.channel === channel);
    }

    if (search) {
      list = list.filter(
        (s) =>
          s.invoiceNumber.toLowerCase().includes(search) ||
          (s.customer?.fullName || '').toLowerCase().includes(search)
      );
    }
    if (paymentMethod) {
      list = list.filter((s) => (s.payments || []).some((p) => p.method === paymentMethod));
    }
    if (startDate) {
      const st = new Date(startDate);
      list = list.filter((s) => new Date(s.createdAt) >= st);
    }
    if (endDate) {
      const en = new Date(`${endDate}T23:59:59`);
      list = list.filter((s) => new Date(s.createdAt) <= en);
    }

    const total = list.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      success: true,
      data: list.slice((page - 1) * limit, page * limit),
      meta: { page, limit, total, totalPages },
    };
  }

  const salePdfMatch = path.match(/^\/pos\/sales\/(\d+)\/pdf$/);
  if (method === 'GET' && salePdfMatch) {
    requireStaff(db, config, 'sales.view');
    const sale = db.sales.find((s) => s.id === Number(salePdfMatch[1]));
    if (!sale) throw new HttpError(404, 'Invoice not found.');
    return buildSalePdfBlob(db, sale);
  }

  const saleReturnMatch = path.match(/^\/pos\/sales\/(\d+)\/returns$/);
  if (method === 'POST' && saleReturnMatch) {
    const { user } = requireStaff(db, config, 'sales.return');
    const sale = db.sales.find((s) => s.id === Number(saleReturnMatch[1]));
    if (!sale) throw new HttpError(404, 'Sale not found.');
    let refundTotal = 0;

    (body.items || []).forEach((ret) => {
      const si = sale.items.find((it) => it.id === Number(ret.saleItemId));
      if (!si) return;
      const qty = Math.min(Number(si.quantity), roundQty(ret.quantity));
      if (qty <= 0) return;
      const ratio = qty / Number(si.quantity);
      refundTotal = roundMoney(refundTotal + Number(si.totalAmount) * ratio);
      if (ret.restockable) {
        const batch = db.batches.find((b) => b.productId === si.productId && b.status === 'ACTIVE');
        if (batch) {
          batch.availableQty = roundQty(Number(batch.availableQty) + qty);
          db.inventoryTransactions.unshift({
            id: nextId(db.inventoryTransactions),
            productId: si.productId,
            batchId: batch.id,
            type: 'SALE_RETURN',
            quantityChange: qty,
            balanceAfter: batch.availableQty,
            unitCost: batch.costPrice,
            location: batch.location,
            referenceType: 'SALE_RETURN',
            referenceId: sale.id,
            reason: body.reason || `Return on ${sale.invoiceNumber}`,
            createdById: user.id,
            createdAt: new Date().toISOString(),
            isDemo: false,
          });
        }
      }
    });

    if (body.refundMethod === 'CREDIT_NOTE' && sale.customerId && refundTotal > 0) {
      const custEntries = db.customerLedger.filter((e) => e.customerId === sale.customerId);
      const prevBal = custEntries.length ? custEntries[custEntries.length - 1].balanceAfter : 0;
      db.customerLedger.push({
        id: nextId(db.customerLedger),
        customerId: sale.customerId,
        entryType: 'PAYMENT_RECEIVED',
        debit: 0,
        credit: Math.min(prevBal, refundTotal),
        balanceAfter: roundMoney(Math.max(0, prevBal - refundTotal)),
        paymentMethod: 'CREDIT_NOTE',
        receiptNumber: `CN-${Date.now().toString().slice(-5)}`,
        notes: `Return credit for ${sale.invoiceNumber}`,
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }

    sale.status = 'RETURNED';
    addAudit(db, user.id, 'RETURN', 'SALES', `Processed return on ${sale.invoiceNumber} (INR ${refundTotal})`);
    saveDb(db);
    return { success: true, data: buildSaleResponse(db, sale) };
  }

  const saleCancelMatch = path.match(/^\/pos\/sales\/(\d+)\/cancel$/);
  if (method === 'POST' && saleCancelMatch) {
    const { user } = requireStaff(db, config, 'sales.cancel');
    const sale = db.sales.find((s) => s.id === Number(saleCancelMatch[1]));
    if (!sale) throw new HttpError(404, 'Sale not found.');
    if (sale.status === 'CANCELLED') throw new HttpError(400, 'Sale already cancelled.');

    sale.items.forEach((si) => {
      const batch = db.batches.find((b) => b.productId === si.productId && b.status === 'ACTIVE');
      if (batch) {
        batch.availableQty = roundQty(Number(batch.availableQty) + Number(si.quantity));
        db.inventoryTransactions.unshift({
          id: nextId(db.inventoryTransactions),
          productId: si.productId,
          batchId: batch.id,
          type: 'SALE_RETURN',
          quantityChange: Number(si.quantity),
          balanceAfter: batch.availableQty,
          unitCost: batch.costPrice,
          location: batch.location,
          referenceType: 'SALE_CANCEL',
          referenceId: sale.id,
          reason: body.reason || `Cancelled ${sale.invoiceNumber}`,
          createdById: user.id,
          createdAt: new Date().toISOString(),
          isDemo: false,
        });
      }
    });

    if (sale.creditAmount > 0 && sale.customerId) {
      const custEntries = db.customerLedger.filter((e) => e.customerId === sale.customerId);
      const prevBal = custEntries.length ? custEntries[custEntries.length - 1].balanceAfter : 0;
      db.customerLedger.push({
        id: nextId(db.customerLedger),
        customerId: sale.customerId,
        entryType: 'ADJUSTMENT',
        debit: 0,
        credit: sale.creditAmount,
        balanceAfter: roundMoney(Math.max(0, prevBal - sale.creditAmount)),
        notes: `Reversed credit for cancelled ${sale.invoiceNumber}`,
        createdById: user.id,
        createdAt: new Date().toISOString(),
        isDemo: false,
      });
    }

    sale.status = 'CANCELLED';
    addAudit(db, user.id, 'CANCEL', 'SALES', `Cancelled invoice ${sale.invoiceNumber}: ${body.reason}`);
    saveDb(db);
    return { success: true, data: buildSaleResponse(db, sale) };
  }

  const saleDetailMatch = path.match(/^\/pos\/sales\/(\d+)$/);
  if (method === 'GET' && saleDetailMatch) {
    requireStaff(db, config, 'sales.view');
    const sale = db.sales.find((s) => s.id === Number(saleDetailMatch[1]));
    if (!sale) throw new HttpError(404, 'Invoice not found.');
    return { success: true, data: buildSaleResponse(db, sale) };
  }

  // ================= ONLINE ORDERS & STOREFRONT =================
  if (method === 'GET' && path === '/online-orders') {
    requireStaff(db, config, 'orders.view');
    const st = query.get('status');
    let list = [...db.onlineOrders]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((o) => buildOnlineOrderResponse(db, o));
    if (st) list = list.filter((o) => o.status === st);
    return { success: true, data: list };
  }

  const orderStatusMatch = path.match(/^\/online-orders\/(\d+)\/status$/);
  if (method === 'PATCH' && orderStatusMatch) {
    const { user } = requireStaff(db, config, 'orders.manage');
    const order = db.onlineOrders.find((o) => o.id === Number(orderStatusMatch[1]));
    if (!order) throw new HttpError(404, 'Order not found.');
    const nextStatus = body.status;

    if (nextStatus === 'CONFIRMED' && order.status === 'PENDING') {
      order.items.forEach((it) => {
        const batch = db.batches.find((b) => b.productId === it.productId && b.status === 'ACTIVE' && Number(b.availableQty) >= Number(it.quantity));
        if (!batch) throw new HttpError(400, 'Insufficient stock to reserve order item.');
        batch.availableQty = roundQty(Number(batch.availableQty) - Number(it.quantity));
        batch.reservedQty = roundQty(Number(batch.reservedQty || 0) + Number(it.quantity));
      });
    } else if (nextStatus === 'DELIVERED' && order.status !== 'DELIVERED') {
      // Convert to Sale invoice if not already linked
      const saleId = nextId(db.sales);
      const invNum = `${db.settings.invoicePrefix || APP_DEFAULTS.invoicePrefix}-${getCurrentYear()}-${String(db.settings.nextInvoiceNumber).padStart(5, '0')}`;
      db.settings.nextInvoiceNumber += 1;
      const wasReserved = ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(order.status);
      order.items.forEach((it) => {
        const batch = wasReserved
          ? db.batches.find((b) => b.productId === it.productId && Number(b.reservedQty || 0) >= Number(it.quantity))
          : null;
        if (batch) {
          batch.reservedQty = roundQty(Number(batch.reservedQty) - Number(it.quantity));
        } else {
          allocateFefoBatches(db, it.productId, it.quantity, user.id, 'ONLINE_ORDER', order.id, `Online order ${order.orderNumber}`);
        }
      });
      const sale = {
        id: saleId,
        invoiceNumber: invNum,
        customerId: order.customerId,
        cashierId: user.id,
        channel: 'ONLINE',
        status: 'COMPLETED',
        subtotal: order.subtotal,
        discountAmount: 0,
        loyaltyDiscount: 0,
        taxAmount: order.taxAmount,
        totalAmount: order.totalAmount,
        paidAmount: order.totalAmount,
        creditAmount: 0,
        createdAt: new Date().toISOString(),
        items: order.items.map((it, idx) => ({
          id: saleId * 100 + idx + 1,
          productId: it.productId,
          quantity: it.quantity,
          unitPrice: it.unitPrice,
          costPrice: db.products.find((p) => p.id === it.productId)?.purchasePrice || 0,
          discountAmount: 0,
          taxRate: it.taxRate,
          taxAmount: it.taxAmount,
          totalAmount: it.totalAmount,
        })),
        payments: [{ id: saleId * 10 + 1, method: order.paymentMethod, amount: order.totalAmount, status: 'PAID', paidAt: new Date().toISOString() }],
        isDemo: false,
      };
      db.sales.unshift(sale);
      order.saleId = saleId;
      order.paymentStatus = 'PAID';
      ensurePickingSessionForSale(db, sale, user.id);
      const ordCust = db.customers.find((c) => c.id === order.customerId);
      pushInboxNotification(db, {
        category: 'BILL',
        severity: 'INFO',
        title: `Online Order Billed: ${invNum}`,
        message: `Online order ${order.orderNumber} for ${ordCust?.fullName || 'Customer'} billed (Rs. ${Number(order.totalAmount).toFixed(2)}). Stock deducted.`,
        entityType: 'SALE',
        entityId: saleId,
        metadata: {
          invoiceNumber: invNum,
          orderNumber: order.orderNumber,
          totalAmount: order.totalAmount,
          channel: 'ONLINE',
          customerName: ordCust?.fullName || 'Customer',
        },
      });
    } else if (nextStatus === 'CANCELLED' && ['CONFIRMED', 'PREPARING', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY'].includes(order.status)) {
      order.items.forEach((it) => {
        const batch = db.batches.find((b) => b.productId === it.productId && Number(b.reservedQty || 0) > 0);
        if (batch) {
          const release = Math.min(Number(it.quantity), Number(batch.reservedQty));
          batch.reservedQty = roundQty(Number(batch.reservedQty) - release);
          batch.availableQty = roundQty(Number(batch.availableQty) + release);
        }
      });
    }

    if (body.deliveryPersonName !== undefined) order.deliveryPersonName = body.deliveryPersonName;
    if (body.deliveryPersonPhone !== undefined) order.deliveryPersonPhone = body.deliveryPersonPhone;
    order.status = nextStatus;
    addAudit(db, user.id, 'STATUS_CHANGE', 'ONLINE_ORDERS', `Order ${order.orderNumber} -> ${nextStatus}`);
    saveDb(db);
    return {
      success: true,
      data: {
        ...buildOnlineOrderResponse(db, order),
        ...(savedAddress ? { savedAddress } : {}),
      },
    };
  }

  // Storefront Public / Customer
  if (method === 'GET' && path === '/storefront/catalog') {
    const products = db.products.filter((p) => p.isActive).map((p) => enrichProduct(db, p));
    return {
      success: true,
      data: {
        store: { ...db.settings },
        categories: [...db.categories],
        products,
      },
    };
  }

  if (method === 'POST' && path === '/storefront/login') {
    const key = String(body.phoneOrEmail || '').trim().toLowerCase();
    const pass = String(body.password || '');
    const cust = db.customers.find(
      (c) => c.phone === key || (c.email || '').toLowerCase() === key
    );
    if (!cust || (cust.password || APP_DEFAULTS.demoCustomerPassword) !== pass) {
      throw new HttpError(401, 'Invalid phone/email or password.');
    }
    return {
      success: true,
      data: { token: `customer-token-${cust.id}`, customer: enrichCustomer(db, cust) },
    };
  }

  if (method === 'POST' && path === '/storefront/register') {
    const phone = String(body.phone || '').trim();
    if (!body.fullName || !phone || !body.password) {
      throw new HttpError(400, 'Full name, phone, and password are required.');
    }
    if (db.customers.some((c) => c.phone === phone)) {
      throw new HttpError(409, 'Phone number already registered.');
    }
    const cid = nextId(db.customers);
    const cust = {
      id: cid,
      customerCode: `CUST-${String(cid + 1000).padStart(4, '0')}`,
      fullName: String(body.fullName).trim(),
      phone,
      email: body.email || '',
      password: String(body.password),
      creditLimit: 5000,
      isDemo: false,
    };
    db.customers.push(cust);
    db.loyaltyAccounts.push({
      id: nextId(db.loyaltyAccounts),
      customerId: cid,
      membershipNo: `MEM-${String(cid + 10000).padStart(5, '0')}`,
      tier: 'BRONZE',
      pointsBalance: 0,
      lifetimePoints: 0,
      isDemo: false,
    });
    saveDb(db);
    return {
      success: true,
      data: { token: `customer-token-${cust.id}`, customer: enrichCustomer(db, cust) },
    };
  }

  if (method === 'GET' && path === '/storefront/me') {
    const cust = requireCustomer(db, config);
    return { success: true, data: enrichCustomer(db, cust) };
  }

  if (method === 'POST' && path === '/storefront/addresses') {
    const cust = requireCustomer(db, config);
    if (!body.line1 || !body.pincode) {
      throw new HttpError(400, 'Address line and pincode are required.');
    }
    const addr = {
      id: nextId(db.addresses),
      customerId: cust.id,
      label: body.label || 'Home',
      line1: String(body.line1).trim(),
      city: body.city || APP_DEFAULTS.defaultCity,
      state: body.state || APP_DEFAULTS.defaultState,
      pincode: String(body.pincode).trim(),
      isDefault: Boolean(body.isDefault ?? true),
      isDemo: false,
    };
    if (addr.isDefault) {
      db.addresses.forEach((a) => {
        if (a.customerId === cust.id) a.isDefault = false;
      });
    }
    db.addresses.push(addr);
    saveDb(db);
    return { success: true, data: addr };
  }

  if (method === 'GET' && path === '/storefront/orders') {
    const cust = requireCustomer(db, config);
    const orders = db.onlineOrders
      .filter((o) => o.customerId === cust.id)
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map((o) => buildOnlineOrderResponse(db, o));
    return { success: true, data: orders };
  }

  if (method === 'POST' && path === '/storefront/orders') {
    const cust = requireCustomer(db, config);
    let addressId = body.addressId ? Number(body.addressId) : null;
    let savedAddress = null;
    if (body.fulfillmentType === 'DELIVERY' && !addressId && body.newAddress?.line1) {
      savedAddress = {
        id: nextId(db.addresses),
        customerId: cust.id,
        label: body.newAddress.label || 'Home',
        line1: String(body.newAddress.line1).trim(),
        city: body.newAddress.city || APP_DEFAULTS.defaultCity,
        state: body.newAddress.state || APP_DEFAULTS.defaultState,
        pincode: body.newAddress.pincode || '641002',
        isDefault: true,
        isDemo: false,
      };
      db.addresses.push(savedAddress);
      addressId = savedAddress.id;
    }

    const orderId = nextId(db.onlineOrders);
    let subtotal = 0;
    let taxAmount = 0;
    const items = (body.items || []).map((it, idx) => {
      const prod = db.products.find((p) => p.id === Number(it.productId) && p.isActive !== false);
      if (!prod) throw new HttpError(404, 'Product unavailable.');
      const qty = Number(it.quantity);
      const enriched = enrichProduct(db, prod);
      if (qty <= 0 || enriched.availableStock < qty) {
        throw new HttpError(400, `Insufficient stock for ${prod.name}. Available: ${enriched.availableStock}.`);
      }
      const sub = roundMoney(qty * Number(prod.sellingPrice));
      const tax = roundMoney((sub * Number(prod.taxRate || 0)) / 100);
      subtotal = roundMoney(subtotal + sub);
      taxAmount = roundMoney(taxAmount + tax);
      return {
        id: orderId * 100 + idx + 1,
        productId: prod.id,
        quantity: qty,
        unitPrice: prod.sellingPrice,
        taxRate: prod.taxRate,
        taxAmount: tax,
        totalAmount: roundMoney(sub + tax),
      };
    });
    if (!items.length) throw new HttpError(400, 'Cart is empty.');

    const freeThreshold = Number(db.settings.freeDeliveryThreshold || 500);
    const deliveryFee =
      body.fulfillmentType === 'DELIVERY' && subtotal < freeThreshold
        ? Number(db.settings.deliveryFee || 30)
        : 0;
    const order = {
      id: orderId,
      orderNumber: `ORD-${getCurrentYear()}-${String(1000 + orderId)}`,
      customerId: cust.id,
      addressId,
      fulfillmentType: body.fulfillmentType || 'DELIVERY',
      paymentMethod: body.paymentMethod || 'COD',
      paymentStatus: 'PENDING',
      status: 'PENDING',
      subtotal,
      taxAmount,
      deliveryFee,
      totalAmount: roundMoney(subtotal + taxAmount + deliveryFee),
      deliveryPersonName: null,
      deliveryPersonPhone: null,
      saleId: null,
      createdAt: new Date().toISOString(),
      items,
      isDemo: false,
    };
    db.onlineOrders.unshift(order);
    pushInboxNotification(db, {
      category: 'ONLINE_ORDER',
      severity: 'INFO',
      title: `New Online Order: ${order.orderNumber}`,
      message: `${cust.fullName} placed a ${order.fulfillmentType.toLowerCase()} order (${formatMoney(order.totalAmount)}).`,
      entityType: 'ONLINE_ORDER',
      entityId: order.id,
      metadata: { orderId: order.id, orderNumber: order.orderNumber },
    });
    saveDb(db);
    return {
      success: true,
      data: {
        ...buildOnlineOrderResponse(db, order),
        ...(savedAddress ? { savedAddress } : {}),
      },
    };
  }

  // ================= SMS PRODUCT PICKING =================
  if (method === 'GET' && path === '/picking/sessions') {
    requireStaff(db, config, ['pos.access', 'sales.view', 'inventory.view']);
    db.pickingSessions = db.pickingSessions || [];
    const statusFilter = query.get('status');
    let list = [...db.pickingSessions]
      .sort((a, b) => new Date(b.startedAt || 0) - new Date(a.startedAt || 0))
      .map((ps) => buildPickingSessionResponse(db, ps));
    if (statusFilter) list = list.filter((ps) => ps.status === statusFilter);
    return { success: true, data: list };
  }

  const pickBySaleMatch = path.match(/^\/picking\/by-sale\/(\d+)$/);
  if (method === 'GET' && pickBySaleMatch) {
    requireStaff(db, config, ['pos.access', 'sales.view', 'inventory.view']);
    db.pickingSessions = db.pickingSessions || [];
    const saleId = Number(pickBySaleMatch[1]);
    const session = db.pickingSessions.find((ps) => Number(ps.saleId) === saleId);
    if (!session) throw new HttpError(404, 'Picking session not found for this invoice.');
    return { success: true, data: buildPickingSessionResponse(db, session) };
  }

  const pickFromSaleMatch = path.match(/^\/picking\/sessions\/from-sale\/(\d+)$/);
  if (method === 'POST' && pickFromSaleMatch) {
    const { user } = requireStaff(db, config, ['pos.access', 'sales.view', 'inventory.view']);
    const saleId = Number(pickFromSaleMatch[1]);
    const sale = db.sales.find((s) => Number(s.id) === saleId);
    if (!sale) throw new HttpError(404, 'Invoice not found.');
    if (sale.status === 'CANCELLED') throw new HttpError(400, 'Cannot start picking for a cancelled invoice.');
    const existed = (db.pickingSessions || []).some((ps) => Number(ps.saleId) === saleId);
    const session = ensurePickingSessionForSale(db, sale, user.id);
    if (!existed) {
      addAudit(db, user.id, 'CREATE', 'PICKING', `Started SMS picking session for ${sale.invoiceNumber}`);
      saveDb(db);
    }
    return { success: true, data: buildPickingSessionResponse(db, session) };
  }

  const pickItemMatch = path.match(/^\/picking\/sessions\/(\d+)\/items\/(\d+)$/);
  if (method === 'PATCH' && pickItemMatch) {
    const { user } = requireStaff(db, config, ['pos.access', 'sales.view', 'inventory.view']);
    db.pickingSessions = db.pickingSessions || [];
    const sessionId = Number(pickItemMatch[1]);
    const productId = Number(pickItemMatch[2]);
    const session = db.pickingSessions.find((ps) => Number(ps.id) === sessionId);
    if (!session) throw new HttpError(404, 'Picking session not found.');
    const item = (session.items || []).find((it) => Number(it.productId) === productId);
    if (!item) throw new HttpError(404, 'Product not found in picking session.');

    const allowedStatuses = ['PENDING', 'PARTIALLY_COLLECTED', 'COLLECTED', 'UNAVAILABLE'];
    if (body.status && !allowedStatuses.includes(body.status)) {
      throw new HttpError(400, 'Invalid picking item status.');
    }

    const nextStatus = body.status || item.status;
    let nextCollectedQty = Number(item.collectedQty || 0);
    if (nextStatus === 'COLLECTED') {
      nextCollectedQty = Number(item.requiredQty);
    } else if (nextStatus === 'PENDING' || nextStatus === 'UNAVAILABLE') {
      nextCollectedQty = 0;
    } else if (nextStatus === 'PARTIALLY_COLLECTED') {
      const reqQty = Number(item.requiredQty);
      const val = body.collectedQty !== undefined ? roundQty(body.collectedQty) : roundQty(Math.max(0, reqQty - 1));
      if (val <= 0 || val >= reqQty) {
        nextCollectedQty = val >= reqQty ? reqQty : Math.max(0, val);
      } else {
        nextCollectedQty = val;
      }
    }

    item.status = nextStatus;
    item.collectedQty = nextCollectedQty;
    item.updatedAt = new Date().toISOString();

    if (body.currentIndex !== undefined && Number.isFinite(Number(body.currentIndex))) {
      session.currentIndex = Math.max(0, Math.min(session.items.length - 1, Number(body.currentIndex)));
    }
    if (body.language && ['en', 'ta', 'tanglish'].includes(body.language)) {
      session.language = body.language;
    }
    if (Array.isArray(body.transcriptEntries) && body.transcriptEntries.length > 0) {
      session.transcript = [...(session.transcript || []), ...body.transcriptEntries].slice(-80);
    } else if (body.transcriptEntry && typeof body.transcriptEntry === 'object') {
      session.transcript = [...(session.transcript || []), body.transcriptEntry].slice(-80);
    }

    recomputePickingSessionStatus(session);
    session.updatedAt = new Date().toISOString();
    addAudit(
      db,
      user.id,
      'UPDATE',
      'PICKING',
      `Marked ${item.productName} as ${item.status} on ${session.invoiceNumber}`
    );
    saveDb(db);
    return { success: true, data: buildPickingSessionResponse(db, session) };
  }

  const pickSessionMatch = path.match(/^\/picking\/sessions\/(\d+)$/);
  if (method === 'GET' && pickSessionMatch) {
    requireStaff(db, config, ['pos.access', 'sales.view', 'inventory.view']);
    db.pickingSessions = db.pickingSessions || [];
    const session = db.pickingSessions.find((ps) => Number(ps.id) === Number(pickSessionMatch[1]));
    if (!session) throw new HttpError(404, 'Picking session not found.');
    return { success: true, data: buildPickingSessionResponse(db, session) };
  }

  if (method === 'PATCH' && pickSessionMatch) {
    requireStaff(db, config, ['pos.access', 'sales.view', 'inventory.view']);
    db.pickingSessions = db.pickingSessions || [];
    const session = db.pickingSessions.find((ps) => Number(ps.id) === Number(pickSessionMatch[1]));
    if (!session) throw new HttpError(404, 'Picking session not found.');
    if (body.currentIndex !== undefined && Number.isFinite(Number(body.currentIndex))) {
      session.currentIndex = Math.max(0, Math.min((session.items || []).length - 1, Number(body.currentIndex)));
    }
    if (body.language && ['en', 'ta', 'tanglish'].includes(body.language)) {
      session.language = body.language;
    }
    if (Array.isArray(body.transcript)) {
      session.transcript = body.transcript.slice(-80);
    } else if (Array.isArray(body.transcriptEntries) && body.transcriptEntries.length > 0) {
      session.transcript = [...(session.transcript || []), ...body.transcriptEntries].slice(-80);
    } else if (body.transcriptEntry && typeof body.transcriptEntry === 'object') {
      session.transcript = [...(session.transcript || []), body.transcriptEntry].slice(-80);
    }
    session.updatedAt = new Date().toISOString();
    saveDb(db);
    return { success: true, data: buildPickingSessionResponse(db, session) };
  }

  // ================= QUOTATIONS (BULK / WHOLESALE) =================
  const buildQuotationResponse = (q) => {
    const cust = q.customerId ? db.customers.find((c) => c.id === q.customerId) : null;
    const creator = q.createdById ? db.users.find((u) => u.id === q.createdById) : null;
    const sale = q.saleId ? db.sales.find((s) => s.id === q.saleId) : null;
    return {
      ...q,
      customer: cust ? { id: cust.id, fullName: cust.fullName, phone: cust.phone } : null,
      createdBy: creator ? { id: creator.id, fullName: creator.fullName } : null,
      sale: sale ? { id: sale.id, invoiceNumber: sale.invoiceNumber } : null,
      items: (q.items || []).map((it) => {
        const prod = db.products.find((p) => p.id === it.productId);
        const unit = prod ? db.units.find((u) => u.id === prod.unitId) : null;
        return {
          ...it,
          product: prod
            ? { id: prod.id, name: prod.name, nameTa: prod.nameTa || null, sku: prod.sku, mrp: prod.mrp, hsnCode: prod.hsnCode || '', unit }
            : { name: 'Product' },
        };
      }),
    };
  };

  if (method === 'GET' && path === '/quotations') {
    requireStaff(db, config, 'pos.access');
    const search = (query.get('search') || '').trim().toLowerCase();
    const status = query.get('status');
    let list = [...(db.quotations || [])]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .map(buildQuotationResponse);
    if (status) list = list.filter((q) => q.status === status);
    if (search) {
      list = list.filter(
        (q) =>
          q.quotationNumber.toLowerCase().includes(search) ||
          (q.customer?.fullName || 'walk-in').toLowerCase().includes(search)
      );
    }
    return { success: true, data: list };
  }

  if (method === 'POST' && path === '/quotations') {
    const { user } = requireStaff(db, config, 'pos.access');
    const itemsIn = Array.isArray(body.items) ? body.items : [];
    if (!itemsIn.length) throw new HttpError(400, 'Add at least one item to the quotation.');

    db.quotations = db.quotations || [];
    const qId = nextId(db.quotations);
    const quotationNumber = `QT-${getCurrentYear()}-${String(qId).padStart(4, '0')}`;
    let subtotal = 0;
    let taxAmount = 0;
    const items = itemsIn.map((it, idx) => {
      const prod = db.products.find((p) => p.id === Number(it.productId));
      if (!prod) throw new HttpError(404, 'Product not found.');
      const qty = roundQty(it.quantity);
      if (!(qty > 0)) throw new HttpError(400, `Invalid quantity for ${prod.name}`);
      const unitPrice = it.unitPrice !== undefined && Number(it.unitPrice) > 0 ? roundMoney(Number(it.unitPrice)) : Number(prod.sellingPrice);
      const discPct = Math.min(100, Math.max(0, Number(it.discountPct || 0)));
      const taxRate = it.taxRate !== undefined ? Number(it.taxRate) : Number(prod.taxRate || 0);
      const gross = roundMoney(qty * unitPrice);
      const afterDisc = roundMoney(gross * (1 - discPct / 100));
      const tax = roundMoney((afterDisc * taxRate) / 100);
      subtotal = roundMoney(subtotal + afterDisc);
      taxAmount = roundMoney(taxAmount + tax);
      return {
        id: qId * 100 + idx + 1,
        productId: prod.id,
        quantity: qty,
        unitPrice,
        discountPct: discPct,
        taxRate,
        taxAmount: tax,
        totalAmount: roundMoney(afterDisc + tax),
      };
    });

    const discountAmount = Math.min(subtotal, Math.max(0, roundMoney(Number(body.discountAmount || 0))));
    const freightCharges = Math.max(0, roundMoney(Number(body.freightCharges || 0)));
    const totalAmount = roundMoney(Math.max(0, subtotal - discountAmount + taxAmount + freightCharges));

    const quotation = {
      id: qId,
      quotationNumber,
      customerId: body.customerId ? Number(body.customerId) : null,
      createdById: user.id,
      status: body.status || 'SENT',
      validUntil: body.validUntil || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
      subtotal,
      discountAmount,
      freightCharges,
      taxAmount,
      totalAmount,
      notes: body.notes ? String(body.notes).trim() : null,
      saleId: null,
      createdAt: new Date().toISOString(),
      items,
      isDemo: false,
    };
    db.quotations.unshift(quotation);
    addAudit(db, user.id, 'CREATE', 'QUOTATIONS', `Created bulk quotation ${quotationNumber} (INR ${totalAmount})`);
    saveDb(db);
    return { success: true, data: buildQuotationResponse(quotation) };
  }

  const quoteStatusMatch = path.match(/^\/quotations\/(\d+)\/status$/);
  if (method === 'PATCH' && quoteStatusMatch) {
    const { user } = requireStaff(db, config, 'pos.access');
    const q = (db.quotations || []).find((x) => x.id === Number(quoteStatusMatch[1]));
    if (!q) throw new HttpError(404, 'Quotation not found.');
    if (q.status === 'CONVERTED') throw new HttpError(400, 'Converted quotation cannot be modified.');
    q.status = body.status || q.status;
    addAudit(db, user.id, 'UPDATE', 'QUOTATIONS', `Quotation ${q.quotationNumber} -> ${q.status}`);
    saveDb(db);
    return { success: true, data: buildQuotationResponse(q) };
  }

  const quoteConvertMatch = path.match(/^\/quotations\/(\d+)\/convert$/);
  if (method === 'POST' && quoteConvertMatch) {
    const { user } = requireStaff(db, config, 'pos.access');
    const q = (db.quotations || []).find((x) => x.id === Number(quoteConvertMatch[1]));
    if (!q) throw new HttpError(404, 'Quotation not found.');
    if (q.status === 'CONVERTED' && q.saleId) {
      const existingSale = db.sales.find((s) => s.id === q.saleId);
      if (existingSale) return { success: true, data: { quotation: buildQuotationResponse(q), sale: buildSaleResponse(db, existingSale) } };
    }

    for (const it of q.items) {
      const prod = db.products.find((p) => p.id === it.productId);
      if (!prod) throw new HttpError(404, 'Product unavailable.');
      const avail = computeProductStocks(db, prod.id).availableStock;
      if (avail + 1e-6 < Number(it.quantity)) {
        throw new HttpError(400, `Insufficient stock for ${prod.name}. Required: ${it.quantity}, Available: ${avail}.`);
      }
    }

    const saleId = nextId(db.sales);
    const invNum = `${db.settings.invoicePrefix || APP_DEFAULTS.invoicePrefix}-${getCurrentYear()}-${String(db.settings.nextInvoiceNumber).padStart(5, '0')}`;
    db.settings.nextInvoiceNumber = Number(db.settings.nextInvoiceNumber) + 1;

    const saleItems = q.items.map((it, idx) => {
      const avgCost = allocateFefoBatches(db, it.productId, Number(it.quantity), user.id, 'SALE', saleId, `Bulk Quote ${q.quotationNumber}`);
      syncProductInventoryAlerts(db, it.productId);
      const gross = roundMoney(Number(it.quantity) * Number(it.unitPrice));
      const discAmt = roundMoney((gross * Number(it.discountPct || 0)) / 100);
      return {
        id: saleId * 100 + idx + 1,
        productId: it.productId,
        quantity: Number(it.quantity),
        unitPrice: Number(it.unitPrice),
        costPrice: avgCost,
        discountAmount: discAmt,
        taxRate: Number(it.taxRate || 0),
        taxAmount: Number(it.taxAmount || 0),
        totalAmount: Number(it.totalAmount || 0),
      };
    });

    const payMethod = body.paymentMethod || 'CASH';
    const isCredit = payMethod === 'CREDIT';
    const sale = {
      id: saleId,
      invoiceNumber: invNum,
      customerId: q.customerId || null,
      cashierId: user.id,
      channel: 'POS',
      status: 'COMPLETED',
      subtotal: q.subtotal,
      discountAmount: q.discountAmount || 0,
      loyaltyDiscount: 0,
      freightCharges: q.freightCharges || 0,
      roundOff: 0,
      taxAmount: q.taxAmount,
      totalAmount: q.totalAmount,
      paidAmount: isCredit ? 0 : q.totalAmount,
      creditAmount: isCredit ? q.totalAmount : 0,
      notes: `Converted from Bulk Quotation ${q.quotationNumber}${q.notes ? ` | ${q.notes}` : ''}`,
      createdAt: new Date().toISOString(),
      items: saleItems,
      payments: [
        {
          id: saleId * 10 + 1,
          method: payMethod,
          amount: q.totalAmount,
          status: isCredit ? 'PENDING' : 'PAID',
          paidAt: new Date().toISOString(),
        },
      ],
      isDemo: false,
    };
    db.sales.unshift(sale);
    q.status = 'CONVERTED';
    q.saleId = saleId;

    pushInboxNotification(db, {
      category: 'BILL',
      severity: 'INFO',
      title: `Bulk Quote Billed: ${invNum}`,
      message: `Quotation ${q.quotationNumber} converted to invoice ${invNum} (Rs. ${Number(q.totalAmount).toFixed(2)}).`,
      entityType: 'SALE',
      entityId: saleId,
      metadata: { invoiceNumber: invNum, quotationNumber: q.quotationNumber, totalAmount: q.totalAmount },
    });
    ensurePickingSessionForSale(db, sale, user.id);
    addAudit(db, user.id, 'CONVERT', 'QUOTATIONS', `Converted ${q.quotationNumber} -> ${invNum}`);
    saveDb(db);
    return { success: true, data: { quotation: buildQuotationResponse(q), sale: buildSaleResponse(db, sale) } };
  }

  const quotePdfMatch = path.match(/^\/quotations\/(\d+)\/pdf$/);
  if (method === 'GET' && quotePdfMatch) {
    requireStaff(db, config, 'pos.access');
    const q = (db.quotations || []).find((x) => x.id === Number(quotePdfMatch[1]));
    if (!q) throw new HttpError(404, 'Quotation not found.');
    const fullQ = buildQuotationResponse(q);
    const custAddrObj = fullQ.customer?.id
      ? db.addresses.find((a) => a.customerId === fullQ.customer.id)
      : null;
    const custAddr = custAddrObj
      ? `${custAddrObj.line1 || ''}, ${custAddrObj.city || ''}, ${custAddrObj.state || ''} ${custAddrObj.pincode || ''}`.trim()
      : `${db.settings.address || '116/106, UDUMALAI ROAD, DHARAPURAM'}`;

    const doc = new JsPdfCtor({ unit: 'mm', format: 'a4' });
    const pageW = 210;
    const margin = 12;
    const boxW = pageW - margin * 2;
    const cx = pageW / 2;

    doc.setDrawColor(160, 160, 160);
    doc.setLineWidth(0.35);
    doc.rect(margin, 12, boxW, 28);
    doc.setFontSize(17);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(20, 33, 61);
    doc.text(String(db.settings.storeName || 'Sri Murugan Stores'), cx, 21, { align: 'center' });
    doc.setFont(undefined, 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(50, 50, 50);
    doc.text(String(db.settings.address || '116/106, UDUMALAI ROAD, DHARAPURAM'), cx, 27, { align: 'center' });
    doc.text(
      `Phone: ${db.settings.phone || '+91 98422 54321'}        GSTIN: ${db.settings.gstin || '33AABCS1429B1Z5'}        Email: ${db.settings.email || 'contact@srimuruganstores.in'}`,
      cx,
      34,
      { align: 'center' }
    );

    const metaY = 40;
    const metaH = 34;
    doc.rect(margin, metaY, boxW / 2, metaH);
    doc.rect(margin + boxW / 2, metaY, boxW / 2, metaH);

    doc.setFontSize(8.5);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(60, 60, 60);
    doc.text('QUOTATION TO', margin + 3, metaY + 6);
    doc.setFontSize(10);
    doc.setTextColor(20, 33, 61);
    doc.text(String(fullQ.customer?.fullName || 'Walk-in / Bulk Buyer'), margin + 3, metaY + 12);
    doc.setFont(undefined, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(60, 60, 60);
    const addrWrapped = doc.splitTextToSize(custAddr, boxW / 2 - 8);
    doc.text(addrWrapped.slice(0, 2), margin + 3, metaY + 17);
    doc.text(`Phone: ${fullQ.customer?.phone || '-'}`, margin + 3, metaY + 26);
    doc.text(`Place of Supply: ${APP_DEFAULTS.defaultState}`, margin + 3, metaY + 31);

    const rightMid = margin + boxW * 0.62;
    const rightEnd = margin + boxW - 14;
    doc.setFont(undefined, 'bold');
    doc.setFontSize(8.5);
    doc.text('Quotation No', rightMid, metaY + 13, { align: 'center' });
    doc.text('Quotation Date', rightEnd, metaY + 13, { align: 'center' });
    doc.setFont(undefined, 'normal');
    doc.text(String(fullQ.quotationNumber), rightMid, metaY + 19, { align: 'center' });
    doc.text(new Date(fullQ.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' }), rightEnd, metaY + 19, { align: 'center' });
    doc.setFont(undefined, 'bold');
    doc.text(`Valid Until: ${fullQ.validUntil || '-'}`, margin + boxW * 0.75, metaY + 28, { align: 'center' });

    const totalQty = fullQ.items.reduce((s, it) => s + Number(it.quantity || 0), 0);
    const tableBody = fullQ.items.map((it, idx) => {
      const unitCode = it.product?.unit?.shortCode ? ` ${it.product.unit.shortCode.toUpperCase()}` : '';
      const perUnitTax = Number(it.quantity) > 0 ? Number(it.taxAmount || 0) / Number(it.quantity) : 0;
      return [
        String(idx + 1),
        it.product?.name || 'Item',
        `${Number(it.quantity)}${unitCode}`,
        `Rs. ${Number(it.unitPrice).toFixed(2)}`,
        `Rs. ${perUnitTax.toFixed(2)} (${Number(it.taxRate || 0)}%)`,
        `Rs. ${Number(it.totalAmount).toFixed(2)}`,
      ];
    });

    while (tableBody.length < 10) {
      tableBody.push(['', '', '', '', '', '']);
    }
    if (Number(fullQ.discountAmount || 0) > 0) {
      tableBody.push(['', '', '', 'Discount', '', `Rs. ${Number(fullQ.discountAmount).toFixed(2)}`]);
    }
    if (Number(fullQ.freightCharges || 0) > 0) {
      tableBody.push(['', '', '', 'Freight Charges', '', `Rs. ${Number(fullQ.freightCharges).toFixed(2)}`]);
    }

    autoTable(doc, {
      startY: metaY + metaH,
      margin: { left: margin, right: margin },
      theme: 'grid',
      head: [['Sr. No.', 'Items', 'Quantity', 'Price / Unit', 'Tax / Unit', 'Amount']],
      body: [
        ...tableBody,
        [
          '',
          { content: 'Total', styles: { halign: 'right', fontStyle: 'bold', fillColor: [255, 176, 32], textColor: [20, 33, 61] } },
          { content: String(totalQty), styles: { fontStyle: 'bold', fillColor: [255, 176, 32], textColor: [20, 33, 61] } },
          { content: '', styles: { fillColor: [255, 176, 32] } },
          { content: `Rs. ${Number(fullQ.taxAmount || 0).toFixed(2)}`, styles: { fontStyle: 'bold', fillColor: [255, 176, 32], textColor: [20, 33, 61] } },
          { content: `Rs. ${Number(fullQ.totalAmount || 0).toFixed(2)}`, styles: { halign: 'right', fontStyle: 'bold', fillColor: [255, 176, 32], textColor: [20, 33, 61] } },
        ],
      ],
      styles: { fontSize: 8.5, cellPadding: 2.2, lineColor: [180, 180, 180], lineWidth: 0.25 },
      headStyles: { fillColor: [20, 33, 61], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        0: { cellWidth: 14, halign: 'center' },
        1: { cellWidth: 66 },
        2: { cellWidth: 24 },
        3: { cellWidth: 28 },
        4: { cellWidth: 28 },
        5: { cellWidth: 26, halign: 'right' },
      },
    });

    const footY = Math.min(248, (doc.lastAutoTable?.finalY || 190) + 6);
    const footH = 34;
    const colW = boxW / 3;
    doc.rect(margin, footY, colW, footH);
    doc.rect(margin + colW, footY, colW, footH);
    doc.rect(margin + colW * 2, footY, colW, footH);

    doc.setFontSize(8.5);
    doc.setFont(undefined, 'bold');
    doc.setTextColor(20, 33, 61);
    doc.text('Notes', margin + 3, footY + 6);
    doc.setFont(undefined, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(60, 60, 60);
    doc.text(doc.splitTextToSize(fullQ.notes || `Bulk quotation valid until ${fullQ.validUntil}.`, colW - 6).slice(0, 4), margin + 3, footY + 11);

    doc.setFont(undefined, 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(20, 33, 61);
    doc.text('Terms & Conditions', margin + colW + 3, footY + 6);
    doc.setFont(undefined, 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(60, 60, 60);
    doc.text('1. Customer will pay the applicable GST', margin + colW + 3, footY + 11);
    doc.text('2. Delivery / freight charges extra as quoted', margin + colW + 3, footY + 16);
    doc.text(`3. Prices valid until ${fullQ.validUntil}`, margin + colW + 3, footY + 21);

    doc.setFont(undefined, 'normal');
    doc.setFontSize(8);
    doc.setTextColor(20, 33, 61);
    doc.text('Authorised Signatory For', margin + colW * 2.5, footY + 24, { align: 'center' });
    doc.setFont(undefined, 'bold');
    doc.text(String(db.settings.storeName || 'Sri Murugan Stores'), margin + colW * 2.5, footY + 29, { align: 'center' });

    return doc.output('blob');
  }

  // ================= EMPLOYEES, ROLES & AUDIT =================
  if (method === 'GET' && path === '/employees') {
    requireStaff(db, config, 'employees.view');
    const data = db.employees.map((e) => {
      const user = db.users.find((u) => u.id === e.userId);
      const role = user ? db.roles.find((r) => r.id === user.roleId) : null;
      return {
        ...e,
        user: user ? { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, isActive: user.isActive, lastLoginAt: user.lastLoginAt, role } : null,
      };
    });
    return { success: true, data };
  }

  if (method === 'GET' && path === '/employees/roles/all') {
    requireStaff(db, config, 'employees.view');
    return { success: true, data: { roles: [...db.roles], permissions: [...db.permissions] } };
  }

  if (method === 'GET' && path === '/employees/tracking') {
    requireStaff(db, config, 'employees.view');
    const dateKey = query.get('date') || new Date().toISOString().slice(0, 10);
    const monthKey = query.get('month') || dateKey.slice(0, 7);

    const rows = (db.employees || []).map((emp) => {
      const user = db.users.find((u) => u.id === emp.userId);
      const role = user ? db.roles.find((r) => r.id === user.roleId) : null;
      const dayAttendance =
        (db.employeeAttendance || []).find((a) => a.employeeId === emp.id && a.date === dateKey) || null;
      const monthAttendances = (db.employeeAttendance || []).filter(
        (a) => a.employeeId === emp.id && String(a.date || '').startsWith(monthKey)
      );
      const presentDays = monthAttendances.filter((a) => a.status === 'PRESENT').length;
      const halfDays = monthAttendances.filter((a) => a.status === 'HALF_DAY').length;
      const absentDays = monthAttendances.filter((a) => a.status === 'ABSENT').length;
      const leaveDays = monthAttendances.filter((a) => a.status === 'LEAVE').length;
      const totalHours = roundQty(monthAttendances.reduce((s, a) => s + Number(a.hoursWorked || 0), 0));

      const baseSalary = Number(emp.salary || 0);
      const savedPay = (db.employeePayroll || []).find(
        (p) => p.employeeId === emp.id && p.month === monthKey
      );
      const bonus = Number(savedPay?.bonus || 0);
      const deduction = Number(savedPay?.deduction || 0);
      const netPayable = roundMoney(Math.max(0, baseSalary + bonus - deduction));

      const daySales = (db.sales || []).filter(
        (s) =>
          s.cashierId === emp.userId &&
          s.status !== 'CANCELLED' &&
          toLocalDayKey(s.createdAt) === dateKey
      );
      const billsCount = daySales.length;
      const salesTotal = roundMoney(daySales.reduce((s, x) => s + Number(x.totalAmount || 0), 0));
      const stockMovesCount = (db.inventoryTransactions || []).filter(
        (t) => t.createdById === emp.userId && toLocalDayKey(t.createdAt) === dateKey
      ).length;
      const auditActionsCount = (db.auditLogs || []).filter(
        (l) => l.userId === emp.userId && toLocalDayKey(l.createdAt) === dateKey
      ).length;
      const workLogs = (db.employeeWorkLogs || []).filter(
        (w) => w.employeeId === emp.id && w.date === dateKey
      );

      return {
        ...emp,
        user: user
          ? { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone, isActive: user.isActive, lastLoginAt: user.lastLoginAt, role }
          : null,
        attendance: dayAttendance,
        monthlySummary: { presentDays, halfDays, absentDays, leaveDays, totalHours },
        payroll: {
          month: monthKey,
          baseSalary,
          bonus,
          deduction,
          netPayable,
          status: savedPay?.status || 'PENDING',
          paidAt: savedPay?.paidAt || null,
          paymentMethod: savedPay?.paymentMethod || 'BANK_TRANSFER',
          notes: savedPay?.notes || '',
        },
        workDone: {
          billsCount,
          salesTotal,
          stockMovesCount,
          auditActionsCount,
          workLogs,
        },
      };
    });

    return { success: true, data: { date: dateKey, month: monthKey, employees: rows } };
  }

  if (method === 'POST' && path === '/employees/attendance') {
    const { user: actor } = requireStaff(db, config, 'employees.manage');
    const empId = Number(body.employeeId);
    const dateKey = String(body.date || new Date().toISOString().slice(0, 10));
    const status = body.status || 'PRESENT';
    const checkIn = status === 'ABSENT' || status === 'LEAVE' ? '' : (body.checkIn || '09:00');
    const checkOut = status === 'ABSENT' || status === 'LEAVE' ? '' : (body.checkOut || '21:00');

    let hoursWorked = 0;
    if (checkIn && checkOut) {
      const [h1, m1] = checkIn.split(':').map(Number);
      const [h2, m2] = checkOut.split(':').map(Number);
      const diff = (h2 * 60 + m2 - (h1 * 60 + m1)) / 60;
      hoursWorked = diff > 0 ? roundQty(diff) : 0;
    }
    if (status === 'HALF_DAY' && hoursWorked > 6) hoursWorked = 4.5;

    db.employeeAttendance = db.employeeAttendance || [];
    let rec = db.employeeAttendance.find((a) => a.employeeId === empId && a.date === dateKey);
    if (rec) {
      Object.assign(rec, { status, checkIn, checkOut, hoursWorked, notes: body.notes ?? rec.notes });
    } else {
      rec = {
        id: nextId(db.employeeAttendance),
        employeeId: empId,
        date: dateKey,
        status,
        checkIn,
        checkOut,
        hoursWorked,
        notes: body.notes || '',
      };
      db.employeeAttendance.unshift(rec);
    }
    const emp = db.employees.find((e) => e.id === empId);
    const u = emp ? db.users.find((x) => x.id === emp.userId) : null;
    addAudit(db, actor.id, 'UPDATE', 'ATTENDANCE', `Marked ${u?.fullName || empId} ${status} on ${dateKey}`);
    saveDb(db);
    return { success: true, data: rec };
  }

  if (method === 'POST' && path === '/employees/payroll/pay') {
    const { user: actor } = requireStaff(db, config, 'employees.manage');
    const empId = Number(body.employeeId);
    const emp = db.employees.find((e) => e.id === empId);
    if (!emp) throw new HttpError(404, 'Employee not found.');
    const monthKey = String(body.month || new Date().toISOString().slice(0, 7));
    const baseSalary = body.baseSalary !== undefined ? Number(body.baseSalary) : Number(emp.salary || 0);
    if (body.baseSalary !== undefined) emp.salary = baseSalary;
    const bonus = Number(body.bonus || 0);
    const deduction = Number(body.deduction || 0);
    const netPayable = roundMoney(Math.max(0, baseSalary + bonus - deduction));
    const nextStatus = body.status || 'PAID';

    db.employeePayroll = db.employeePayroll || [];
    let rec = db.employeePayroll.find((p) => p.employeeId === empId && p.month === monthKey);
    const wasPaid = rec?.status === 'PAID';
    if (rec) {
      Object.assign(rec, {
        baseSalary,
        bonus,
        deduction,
        netPayable,
        status: nextStatus,
        paymentMethod: body.paymentMethod || rec.paymentMethod || 'BANK_TRANSFER',
        notes: body.notes ?? rec.notes,
        paidAt: nextStatus === 'PAID' ? new Date().toISOString() : null,
      });
    } else {
      rec = {
        id: nextId(db.employeePayroll),
        employeeId: empId,
        month: monthKey,
        baseSalary,
        bonus,
        deduction,
        netPayable,
        status: nextStatus,
        paymentMethod: body.paymentMethod || 'BANK_TRANSFER',
        notes: body.notes || '',
        paidAt: nextStatus === 'PAID' ? new Date().toISOString() : null,
      };
      db.employeePayroll.unshift(rec);
    }

    const u = db.users.find((x) => x.id === emp.userId);
    if (nextStatus === 'PAID' && !wasPaid && netPayable > 0) {
      db.expenses = db.expenses || [];
      db.expenses.unshift({
        id: nextId(db.expenses),
        category: 'SALARY',
        description: `Salary for ${u?.fullName || emp.employeeCode} (${monthKey})`,
        amount: netPayable,
        expenseDate: new Date().toISOString(),
        paymentMode: rec.paymentMethod,
        reference: `PAY-${emp.employeeCode}-${monthKey}`,
        createdById: actor.id,
        isDemo: false,
      });
    }
    addAudit(db, actor.id, 'PAYROLL', 'EMPLOYEES', `${nextStatus === 'PAID' ? 'Paid' : 'Updated'} salary (${monthKey}) for ${u?.fullName || empId}: INR ${netPayable}`);
    saveDb(db);
    return { success: true, data: rec };
  }

  if (method === 'POST' && path === '/employees/work-logs') {
    const { user: actor } = requireStaff(db, config, 'employees.manage');
    const empId = Number(body.employeeId);
    if (!body.taskTitle?.trim()) throw new HttpError(400, 'Task title is required.');
    db.employeeWorkLogs = db.employeeWorkLogs || [];
    const entry = {
      id: nextId(db.employeeWorkLogs),
      employeeId: empId,
      date: String(body.date || new Date().toISOString().slice(0, 10)),
      taskTitle: String(body.taskTitle).trim(),
      category: body.category || 'OTHER',
      status: body.status || 'DONE',
      notes: body.notes ? String(body.notes).trim() : '',
      createdAt: new Date().toISOString(),
    };
    db.employeeWorkLogs.unshift(entry);
    const emp = db.employees.find((e) => e.id === empId);
    const u = emp ? db.users.find((x) => x.id === emp.userId) : null;
    addAudit(db, actor.id, 'WORK_LOG', 'EMPLOYEES', `Logged task for ${u?.fullName || empId}: ${entry.taskTitle}`);
    saveDb(db);
    return { success: true, data: entry };
  }

  if (method === 'GET' && path === '/employees/audit-logs') {
    requireStaff(db, config, 'employees.view');
    const logs = [...db.auditLogs]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 100)
      .map((l) => {
        const u = l.userId ? db.users.find((x) => x.id === l.userId) : null;
        return { ...l, user: u ? { fullName: u.fullName } : { fullName: 'System' } };
      });
    return { success: true, data: logs };
  }

  if (method === 'POST' && path === '/employees') {
    const { user: actor } = requireStaff(db, config, 'employees.manage');
    const email = String(body.email || '').trim().toLowerCase();
    if (!body.fullName || !email) throw new HttpError(400, 'Full name and email are required.');
    if (db.users.some((u) => u.email.toLowerCase() === email)) {
      throw new HttpError(409, 'Email is already registered.');
    }
    const uid = nextId(db.users);
    const eid = nextId(db.employees);
    const newUser = {
      id: uid,
      email,
      password: body.password || APP_DEFAULTS.demoStaffPassword,
      fullName: String(body.fullName).trim(),
      phone: body.phone || '',
      roleId: Number(body.roleId),
      isActive: true,
      lastLoginAt: null,
      isDemo: false,
    };
    const newEmp = {
      id: eid,
      employeeCode: `EMP-${String(eid).padStart(3, '0')}`,
      userId: uid,
      designation: body.designation || 'Staff',
      department: body.department || 'Operations',
      salary: body.salary ? Number(body.salary) : 0,
      status: 'ACTIVE',
      isDemo: false,
    };
    db.users.push(newUser);
    db.employees.push(newEmp);
    addAudit(db, actor.id, 'CREATE', 'EMPLOYEES', `Created staff account ${newUser.fullName}`);
    saveDb(db);
    return { success: true, data: newEmp };
  }

  const empMatch = path.match(/^\/employees\/(\d+)$/);
  if (method === 'PUT' && empMatch) {
    const { user: actor } = requireStaff(db, config, 'employees.manage');
    const emp = db.employees.find((e) => e.id === Number(empMatch[1]));
    if (!emp) throw new HttpError(404, 'Employee not found.');
    const u = db.users.find((x) => x.id === emp.userId);
    if (u && body.isActive !== undefined) u.isActive = Boolean(body.isActive);
    if (body.status) emp.status = body.status;
    if (body.salary !== undefined) emp.salary = Number(body.salary);
    if (body.designation) emp.designation = body.designation;
    if (body.department) emp.department = body.department;
    addAudit(db, actor.id, 'UPDATE', 'EMPLOYEES', `Updated status for ${u?.fullName}`);
    saveDb(db);
    return { success: true, data: emp };
  }

  const rolePermMatch = path.match(/^\/employees\/roles\/(\d+)\/permissions$/);
  if (method === 'PUT' && rolePermMatch) {
    const { user: actor } = requireStaff(db, config, 'settings.manage');
    const role = db.roles.find((r) => r.id === Number(rolePermMatch[1]));
    if (!role) throw new HttpError(404, 'Role not found.');
    if (role.name === 'SUPER_ADMIN') throw new HttpError(400, 'Super Admin permissions cannot be restricted.');
    role.permissionCodes = Array.isArray(body.permissionCodes) ? [...body.permissionCodes] : role.permissionCodes;
    addAudit(db, actor.id, 'UPDATE', 'ROLES', `Updated permissions for ${role.displayName}`);
    saveDb(db);
    return { success: true, data: { roles: [...db.roles], permissions: [...db.permissions] } };
  }

  throw new HttpError(404, `Standalone API route not found: ${method} ${path}`);
}

export async function mockApiAdapter(config) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        const result = dispatchRequest(config);
        resolve({
          data: result,
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        });
      } catch (err) {
        if (err instanceof HttpError) {
          const axiosErr = new Error(err.message);
          axiosErr.config = config;
          axiosErr.isAxiosError = true;
          axiosErr.response = {
            status: err.status,
            statusText: err.message,
            headers: {},
            config,
            data: {
              success: false,
              message: err.message,
              ...(err.errors ? { errors: err.errors } : {}),
            },
          };
          reject(axiosErr);
          return;
        }
        const fatalErr = new Error(err?.message || 'Standalone client adapter error');
        fatalErr.config = config;
        fatalErr.response = {
          status: 500,
          statusText: 'Internal Client Error',
          data: { success: false, message: err?.message || 'Standalone client adapter error' },
          config,
        };
        reject(fatalErr);
      }
    }, 30);
  });
}

export { dispatchRequest, HttpError, normalizePath, parseBody, buildPickingSessionResponse };
