import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export interface TableSpec {
  dbKey: string;
  table: string;
  pkCol?: string;
  cols: string[];
}

export const TABLE_ORDER: TableSpec[] = [
  {
    dbKey: 'settings',
    table: 'store_settings',
    cols: [
      'id', 'storeName', 'tagline', 'address', 'phone', 'email', 'gstin',
      'invoicePrefix', 'nextInvoiceNumber', 'operatingHours',
      'loyaltyPointsPer100', 'loyaltyPointValueInr', 'loyaltyMinRedeemPoints',
      'lowStockDefault', 'expiryAlertDays', 'deliveryFee', 'freeDeliveryThreshold',
      'permissions', 'roles', 'categories', 'brands', 'units', 'updatedAt',
    ],
  },
  {
    dbKey: 'users',
    table: 'users',
    cols: [
      'id', 'email', 'passwordHash', 'fullName', 'phone', 'roleId', 'isActive',
      'lastLoginAt', 'isDemo', 'createdAt',
      'employeeId', 'employeeCode', 'designation', 'department', 'salary', 'empStatus',
    ],
  },
  {
    dbKey: 'suppliers',
    table: 'suppliers',
    cols: [
      'id', 'supplierCode', 'businessName', 'contactPerson', 'phone', 'email',
      'address', 'city', 'state', 'gstin', 'paymentTermsDays', 'isActive', 'isDemo',
      'supplierProducts', 'payments',
    ],
  },
  {
    dbKey: 'products',
    table: 'products',
    cols: [
      'id', 'name', 'sku', 'barcode', 'categoryId', 'brandId', 'unitId', 'description',
      'purchasePrice', 'sellingPrice', 'mrp', 'taxRate', 'hsnCode', 'position', 'minStockLevel',
      'imageUrl', 'trackExpiry', 'isActive', 'isDemo', 'createdAt', 'inventoryTransactions',
    ],
  },
  {
    dbKey: 'purchaseOrders',
    table: 'purchase_orders',
    cols: [
      'id', 'poNumber', 'supplierId', 'status', 'trackingStatus', 'orderDate',
      'expectedDate', 'verifiedAt', 'verifiedById', 'notes', 'subtotal', 'taxAmount',
      'totalAmount', 'createdById', 'approvedById', 'approvedAt', 'items', 'goodsReceipts', 'isDemo',
    ],
  },
  {
    dbKey: 'batches',
    table: 'product_batches',
    cols: [
      'id', 'batchNumber', 'productId', 'supplierId', 'goodsReceiptId', 'mfgDate',
      'expiryDate', 'quantityReceived', 'availableQty', 'reservedQty', 'costPrice',
      'location', 'status', 'isDemo',
    ],
  },
  {
    dbKey: 'customers',
    table: 'customers',
    cols: [
      'id', 'customerCode', 'fullName', 'phone', 'email', 'passwordHash',
      'creditLimit', 'isActive', 'isDemo', 'createdAt',
      'addresses', 'loyaltyAccount', 'loyaltyTransactions', 'ledger',
    ],
  },
  {
    dbKey: 'sales',
    table: 'sales',
    cols: [
      'id', 'invoiceNumber', 'idempotencyKey', 'customerId', 'cashierId', 'channel',
      'status', 'subtotal', 'discountAmount', 'loyaltyDiscount', 'taxAmount',
      'totalAmount', 'paidAmount', 'creditAmount', 'notes', 'cancelledAt',
      'cancelReason', 'items', 'payments', 'returns', 'isDemo', 'createdAt',
    ],
  },
  {
    dbKey: 'pickingSessions',
    table: 'picking_sessions',
    cols: [
      'id', 'saleId', 'invoiceNumber', 'status', 'currentIndex', 'language',
      'items', 'transcript', 'startedById', 'startedAt', 'completedAt', 'updatedAt', 'isDemo',
    ],
  },
  {
    dbKey: 'onlineOrders',
    table: 'online_orders',
    cols: [
      'id', 'orderNumber', 'customerId', 'addressId', 'fulfillmentType',
      'paymentMethod', 'paymentStatus', 'status', 'subtotal', 'taxAmount',
      'deliveryFee', 'totalAmount', 'deliveryPersonName', 'deliveryPersonPhone',
      'notes', 'cancellationReason', 'saleId', 'items', 'isDemo', 'createdAt',
    ],
  },
  {
    dbKey: 'expenses',
    table: 'expenses',
    cols: ['id', 'category', 'description', 'amount', 'expenseDate', 'paymentMode', 'reference', 'createdById', 'isDemo'],
  },
  {
    dbKey: 'activityLogs',
    table: 'activity_logs',
    pkCol: 'uid',
    cols: [
      'uid', 'id', 'logType', 'category', 'severity', 'title', 'message',
      'entityType', 'entityId', 'isRead', 'isCompleted', 'subtasks',
      'userId', 'action', 'module', 'summary', 'metadata', 'isDemo', 'createdAt',
    ],
  },
];

export const UNPACKED_ARRAY_KEYS = [
  'permissions', 'roles', 'users', 'employees', 'categories', 'brands', 'units',
  'suppliers', 'supplierProducts', 'products', 'batches', 'inventoryTransactions',
  'customers', 'addresses', 'loyaltyAccounts', 'loyaltyTransactions',
  'purchaseOrders', 'goodsReceipts', 'supplierPayments',
  'sales', 'pickingSessions', 'customerLedger', 'onlineOrders', 'expenses', 'notifications', 'auditLogs',
];

function groupBy<T>(rows: T[], getKey: (row: T) => number): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const row of rows || []) {
    const key = getKey(row);
    if (!Number.isFinite(key)) continue;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

function packDbToConsolidated(rawDb: Record<string, any>): Record<string, any> {
  const empByUser = new Map<number, any>();
  for (const e of rawDb.employees || []) {
    empByUser.set(Number(e.userId), e);
  }

  const txByProduct = groupBy(rawDb.inventoryTransactions || [], (t: any) => Number(t.productId));
  const spBySupplier = groupBy(rawDb.supplierProducts || [], (sp: any) => Number(sp.supplierId));
  const pmBySupplier = groupBy(rawDb.supplierPayments || [], (pm: any) => Number(pm.supplierId));
  const grByPo = groupBy(rawDb.goodsReceipts || [], (gr: any) => Number(gr.purchaseOrderId));

  const addrByCustomer = groupBy(rawDb.addresses || [], (a: any) => Number(a.customerId));
  const ledgerByCustomer = groupBy(rawDb.customerLedger || [], (cl: any) => Number(cl.customerId));
  const loyaltyByCustomer = new Map<number, any>();
  const loyaltyAccToCustomer = new Map<number, number>();
  for (const la of rawDb.loyaltyAccounts || []) {
    loyaltyByCustomer.set(Number(la.customerId), la);
    loyaltyAccToCustomer.set(Number(la.id), Number(la.customerId));
  }
  const loyaltyTxByCustomer = groupBy(
    rawDb.loyaltyTransactions || [],
    (lt: any) => loyaltyAccToCustomer.get(Number(lt.loyaltyAccountId)) ?? NaN
  );

  const activityLogs = [
    ...(rawDb.notifications || []).map((n: any) => ({
      ...n,
      uid: `NOTIFICATION:${n.id}`,
      logType: 'NOTIFICATION',
    })),
    ...(rawDb.auditLogs || []).map((a: any) => ({
      ...a,
      uid: `AUDIT:${a.id}`,
      logType: 'AUDIT',
    })),
  ];

  return {
    settings: {
      ...(rawDb.settings || {}),
      id: 1,
      permissions: rawDb.permissions || [],
      roles: rawDb.roles || [],
      categories: rawDb.categories || [],
      brands: rawDb.brands || [],
      units: rawDb.units || [],
    },
    users: (rawDb.users || []).map((u: any) => {
      const emp = empByUser.get(Number(u.id));
      return {
        ...u,
        employeeId: emp ? emp.id : null,
        employeeCode: emp ? emp.employeeCode : null,
        designation: emp ? emp.designation : null,
        department: emp ? emp.department : null,
        salary: emp ? emp.salary : null,
        empStatus: emp ? emp.status : null,
      };
    }),
    suppliers: (rawDb.suppliers || []).map((s: any) => ({
      ...s,
      supplierProducts: spBySupplier.get(Number(s.id)) || [],
      payments: pmBySupplier.get(Number(s.id)) || [],
    })),
    products: (rawDb.products || []).map((p: any) => ({
      ...p,
      inventoryTransactions: txByProduct.get(Number(p.id)) || [],
    })),
    purchaseOrders: (rawDb.purchaseOrders || []).map((po: any) => ({
      ...po,
      goodsReceipts: grByPo.get(Number(po.id)) || [],
    })),
    batches: rawDb.batches || [],
    customers: (rawDb.customers || []).map((c: any) => ({
      ...c,
      addresses: addrByCustomer.get(Number(c.id)) || [],
      loyaltyAccount: loyaltyByCustomer.get(Number(c.id)) || null,
      loyaltyTransactions: loyaltyTxByCustomer.get(Number(c.id)) || [],
      ledger: ledgerByCustomer.get(Number(c.id)) || [],
    })),
    sales: rawDb.sales || [],
    pickingSessions: rawDb.pickingSessions || [],
    onlineOrders: rawDb.onlineOrders || [],
    expenses: rawDb.expenses || [],
    activityLogs,
  };
}

function pickCols(row: Record<string, unknown>, cols: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of cols) {
    if (row[c] !== undefined) out[c] = row[c];
  }
  return out;
}

export async function loadDbFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc('get_grozify_snapshot');
  if (error) throw new Error(`Failed loading Supabase DB snapshot: ${error.message}`);
  const db = (data || {}) as Record<string, any>;
  db.settings = db.settings || { id: 1 };
  for (const key of UNPACKED_ARRAY_KEYS) {
    db[key] = Array.isArray(db[key]) ? db[key] : [];
  }
  db.idempotencyKeys = (db.sales || [])
    .map((s: any) => s.idempotencyKey)
    .filter((k: any) => typeof k === 'string' && k.length > 0);
  return db;
}

export async function syncChangesToSupabase(
  supabase: SupabaseClient,
  beforeRawDb: Record<string, any>,
  afterRawDb: Record<string, any>,
  forceReplaceAll = false
) {
  const beforeDb = packDbToConsolidated(beforeRawDb);
  const afterDb = packDbToConsolidated(afterRawDb);

  // 1. Delete removed rows in reverse FK order
  if (forceReplaceAll) {
    for (const spec of [...TABLE_ORDER].reverse()) {
      if (spec.dbKey === 'settings') continue;
      const pk = spec.pkCol || 'id';
      const query = pk === 'uid'
        ? supabase.from(spec.table).delete().neq('uid', '')
        : supabase.from(spec.table).delete().gte(pk, 0);
      const { error } = await query;
      if (error) throw new Error(`Reset clear failed on ${spec.table}: ${error.message}`);
    }
  } else {
    for (const spec of [...TABLE_ORDER].reverse()) {
      if (spec.dbKey === 'settings') continue;
      const pk = spec.pkCol || 'id';
      const prevRows: any[] = beforeDb[spec.dbKey] || [];
      const nextRows: any[] = afterDb[spec.dbKey] || [];
      const nextKeys = new Set(nextRows.map((r) => (pk === 'uid' ? String(r[pk]) : Number(r[pk]))));
      const deletedKeys = prevRows
        .map((r) => (pk === 'uid' ? String(r[pk]) : Number(r[pk])))
        .filter((key) => !nextKeys.has(key));
      if (deletedKeys.length > 0) {
        const { error } = await supabase.from(spec.table).delete().in(pk, deletedKeys);
        if (error) throw new Error(`Delete failed on ${spec.table}: ${error.message}`);
      }
    }
  }

  // 2. Upsert changed/new rows in forward FK order
  for (const spec of TABLE_ORDER) {
    if (spec.dbKey === 'settings') {
      const prevClean = JSON.stringify(pickCols(beforeDb.settings || {}, spec.cols));
      const nextSettings = { ...(afterDb.settings || {}), id: 1, updatedAt: new Date().toISOString() };
      const nextClean = pickCols(nextSettings, spec.cols);
      if (forceReplaceAll || prevClean !== JSON.stringify(nextClean)) {
        const { error } = await supabase
          .from(spec.table)
          .upsert(nextClean, { onConflict: 'id' });
        if (error) throw new Error(`Upsert failed on ${spec.table}: ${error.message}`);
      }
      continue;
    }

    const pk = spec.pkCol || 'id';
    const prevMap = new Map<string | number, string>();
    if (!forceReplaceAll) {
      for (const r of beforeDb[spec.dbKey] || []) {
        const key = pk === 'uid' ? String(r[pk]) : Number(r[pk]);
        prevMap.set(key, JSON.stringify(pickCols(r, spec.cols)));
      }
    }

    const nextRows: any[] = afterDb[spec.dbKey] || [];
    const toUpsert: Record<string, unknown>[] = [];
    for (const r of nextRows) {
      const key = pk === 'uid' ? String(r[pk]) : Number(r[pk]);
      const clean = pickCols(r, spec.cols);
      const cleanJson = JSON.stringify(clean);
      if (forceReplaceAll || prevMap.get(key) !== cleanJson) {
        toUpsert.push(clean);
      }
    }

    if (toUpsert.length > 0) {
      for (let i = 0; i < toUpsert.length; i += 200) {
        const chunk = toUpsert.slice(i, i + 200);
        const { error } = await supabase.from(spec.table).upsert(chunk, { onConflict: pk });
        if (error) throw new Error(`Upsert failed on ${spec.table}: ${error.message}`);
      }
    }
  }
}
