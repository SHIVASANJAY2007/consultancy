import type { SupabaseClient } from "jsr:@supabase/supabase-js@2";

export const TABLE_ORDER: Array<{ dbKey: string; table: string; cols: string[] }> = [
  {
    dbKey: 'settings',
    table: 'store_settings',
    cols: [
      'id', 'storeName', 'tagline', 'address', 'phone', 'email', 'gstin',
      'invoicePrefix', 'nextInvoiceNumber', 'operatingHours',
      'loyaltyPointsPer100', 'loyaltyPointValueInr', 'loyaltyMinRedeemPoints',
      'lowStockDefault', 'expiryAlertDays', 'deliveryFee', 'freeDeliveryThreshold', 'updatedAt',
    ],
  },
  { dbKey: 'permissions', table: 'permissions', cols: ['id', 'code', 'module', 'description'] },
  { dbKey: 'roles', table: 'roles', cols: ['id', 'name', 'displayName', 'description', 'isSystem', 'permissionCodes'] },
  {
    dbKey: 'users',
    table: 'users',
    cols: ['id', 'email', 'passwordHash', 'fullName', 'phone', 'roleId', 'isActive', 'lastLoginAt', 'isDemo', 'createdAt'],
  },
  {
    dbKey: 'employees',
    table: 'employees',
    cols: ['id', 'employeeCode', 'userId', 'designation', 'department', 'salary', 'status', 'isDemo'],
  },
  { dbKey: 'categories', table: 'categories', cols: ['id', 'name', 'slug', 'description', 'isActive', 'isDemo'] },
  { dbKey: 'brands', table: 'brands', cols: ['id', 'name', 'description', 'isActive', 'isDemo'] },
  { dbKey: 'units', table: 'units', cols: ['id', 'name', 'shortCode', 'allowDecimal', 'isDemo'] },
  {
    dbKey: 'suppliers',
    table: 'suppliers',
    cols: ['id', 'supplierCode', 'businessName', 'contactPerson', 'phone', 'email', 'address', 'city', 'state', 'gstin', 'paymentTermsDays', 'isActive', 'isDemo'],
  },
  {
    dbKey: 'products',
    table: 'products',
    cols: ['id', 'name', 'sku', 'barcode', 'categoryId', 'brandId', 'unitId', 'description', 'purchasePrice', 'sellingPrice', 'mrp', 'taxRate', 'hsnCode', 'minStockLevel', 'imageUrl', 'trackExpiry', 'isActive', 'isDemo', 'createdAt'],
  },
  { dbKey: 'supplierProducts', table: 'supplier_products', cols: ['id', 'supplierId', 'productId', 'supplyPrice', 'isPreferred'] },
  {
    dbKey: 'purchaseOrders',
    table: 'purchase_orders',
    cols: ['id', 'poNumber', 'supplierId', 'status', 'trackingStatus', 'orderDate', 'expectedDate', 'verifiedAt', 'verifiedById', 'notes', 'subtotal', 'taxAmount', 'totalAmount', 'createdById', 'approvedById', 'approvedAt', 'items', 'isDemo'],
  },
  {
    dbKey: 'goodsReceipts',
    table: 'goods_receipts',
    cols: ['id', 'receiptNumber', 'purchaseOrderId', 'supplierId', 'supplierInvoiceNo', 'receivedDate', 'subtotal', 'taxAmount', 'totalAmount', 'notes', 'receivedById', 'isDemo'],
  },
  {
    dbKey: 'supplierPayments',
    table: 'supplier_payments',
    cols: ['id', 'paymentNumber', 'supplierId', 'goodsReceiptId', 'amount', 'method', 'reference', 'notes', 'paidAt', 'createdById', 'isDemo'],
  },
  {
    dbKey: 'batches',
    table: 'product_batches',
    cols: ['id', 'batchNumber', 'productId', 'supplierId', 'goodsReceiptId', 'mfgDate', 'expiryDate', 'quantityReceived', 'availableQty', 'reservedQty', 'costPrice', 'location', 'status', 'isDemo'],
  },
  {
    dbKey: 'inventoryTransactions',
    table: 'inventory_transactions',
    cols: ['id', 'productId', 'batchId', 'type', 'quantityChange', 'balanceAfter', 'unitCost', 'location', 'referenceType', 'referenceId', 'reason', 'createdById', 'createdAt', 'isDemo'],
  },
  {
    dbKey: 'customers',
    table: 'customers',
    cols: ['id', 'customerCode', 'fullName', 'phone', 'email', 'passwordHash', 'creditLimit', 'isActive', 'isDemo', 'createdAt'],
  },
  {
    dbKey: 'addresses',
    table: 'customer_addresses',
    cols: ['id', 'customerId', 'label', 'line1', 'line2', 'city', 'state', 'pincode', 'isDefault', 'isDemo'],
  },
  {
    dbKey: 'loyaltyAccounts',
    table: 'loyalty_accounts',
    cols: ['id', 'customerId', 'membershipNo', 'tier', 'pointsBalance', 'lifetimePoints', 'isDemo'],
  },
  {
    dbKey: 'sales',
    table: 'sales',
    cols: ['id', 'invoiceNumber', 'idempotencyKey', 'customerId', 'cashierId', 'channel', 'status', 'subtotal', 'discountAmount', 'loyaltyDiscount', 'taxAmount', 'totalAmount', 'paidAmount', 'creditAmount', 'notes', 'cancelledAt', 'cancelReason', 'items', 'payments', 'returns', 'isDemo', 'createdAt'],
  },
  {
    dbKey: 'loyaltyTransactions',
    table: 'loyalty_transactions',
    cols: ['id', 'loyaltyAccountId', 'saleId', 'type', 'points', 'rupeeValue', 'description', 'createdAt', 'isDemo'],
  },
  {
    dbKey: 'customerLedger',
    table: 'customer_ledger',
    cols: ['id', 'customerId', 'entryType', 'debit', 'credit', 'balanceAfter', 'dueDate', 'paymentMethod', 'receiptNumber', 'referenceType', 'referenceId', 'notes', 'createdById', 'createdAt', 'isDemo'],
  },
  {
    dbKey: 'onlineOrders',
    table: 'online_orders',
    cols: ['id', 'orderNumber', 'customerId', 'addressId', 'fulfillmentType', 'paymentMethod', 'paymentStatus', 'status', 'subtotal', 'taxAmount', 'deliveryFee', 'totalAmount', 'deliveryPersonName', 'deliveryPersonPhone', 'notes', 'cancellationReason', 'saleId', 'items', 'isDemo', 'createdAt'],
  },
  {
    dbKey: 'expenses',
    table: 'expenses',
    cols: ['id', 'category', 'description', 'amount', 'expenseDate', 'paymentMode', 'reference', 'createdById', 'isDemo'],
  },
  {
    dbKey: 'notifications',
    table: 'notifications',
    cols: ['id', 'category', 'severity', 'title', 'message', 'entityType', 'entityId', 'isRead', 'isCompleted', 'subtasks', 'metadata', 'isDemo', 'createdAt'],
  },
  {
    dbKey: 'auditLogs',
    table: 'audit_logs',
    cols: ['id', 'userId', 'action', 'module', 'summary', 'metadata', 'isDemo', 'createdAt'],
  },
];

function pickCols(row: Record<string, unknown>, cols: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const c of cols) {
    if (row[c] !== undefined) out[c] = row[c];
  }
  return out;
}

export async function loadDbFromSupabase(supabase: SupabaseClient) {
  const { data, error } = await supabase.rpc('get_smartmart_snapshot');
  if (error) throw new Error(`Failed loading Supabase DB snapshot: ${error.message}`);
  const db = data as Record<string, any>;
  for (const spec of TABLE_ORDER) {
    if (spec.dbKey === 'settings') {
      db.settings = db.settings || { id: 1 };
    } else {
      db[spec.dbKey] = Array.isArray(db[spec.dbKey]) ? db[spec.dbKey] : [];
    }
  }
  db.idempotencyKeys = (db.sales || [])
    .map((s: any) => s.idempotencyKey)
    .filter((k: any) => typeof k === 'string' && k.length > 0);
  return db;
}

export async function syncChangesToSupabase(
  supabase: SupabaseClient,
  beforeDb: Record<string, any>,
  afterDb: Record<string, any>,
  forceReplaceAll = false
) {
  // 1. Delete removed rows in reverse FK order
  if (forceReplaceAll) {
    for (const spec of [...TABLE_ORDER].reverse()) {
      if (spec.dbKey === 'settings') continue;
      const { error } = await supabase.from(spec.table).delete().gte('id', 0);
      if (error) throw new Error(`Reset clear failed on ${spec.table}: ${error.message}`);
    }
  } else {
    for (const spec of [...TABLE_ORDER].reverse()) {
      if (spec.dbKey === 'settings') continue;
      const prevRows: any[] = beforeDb[spec.dbKey] || [];
      const nextRows: any[] = afterDb[spec.dbKey] || [];
      const nextIds = new Set(nextRows.map((r) => Number(r.id)));
      const deletedIds = prevRows.map((r) => Number(r.id)).filter((id) => !nextIds.has(id));
      if (deletedIds.length > 0) {
        const { error } = await supabase.from(spec.table).delete().in('id', deletedIds);
        if (error) throw new Error(`Delete failed on ${spec.table}: ${error.message}`);
      }
    }
  }

  // 2. Upsert changed/new rows in forward FK order
  for (const spec of TABLE_ORDER) {
    if (spec.dbKey === 'settings') {
      const prevJson = JSON.stringify(beforeDb.settings || {});
      const nextSettings = { ...(afterDb.settings || {}), id: 1, updatedAt: new Date().toISOString() };
      if (forceReplaceAll || prevJson !== JSON.stringify(afterDb.settings || {})) {
        const { error } = await supabase
          .from(spec.table)
          .upsert(pickCols(nextSettings, spec.cols), { onConflict: 'id' });
        if (error) throw new Error(`Upsert failed on ${spec.table}: ${error.message}`);
      }
      continue;
    }

    const prevMap = new Map<number, string>();
    if (!forceReplaceAll) {
      for (const r of beforeDb[spec.dbKey] || []) {
        prevMap.set(Number(r.id), JSON.stringify(pickCols(r, spec.cols)));
      }
    }

    const nextRows: any[] = afterDb[spec.dbKey] || [];
    const toUpsert: Record<string, unknown>[] = [];
    for (const r of nextRows) {
      const clean = pickCols(r, spec.cols);
      const cleanJson = JSON.stringify(clean);
      if (forceReplaceAll || prevMap.get(Number(r.id)) !== cleanJson) {
        toUpsert.push(clean);
      }
    }

    if (toUpsert.length > 0) {
      // Chunk into 200 rows per batch
      for (let i = 0; i < toUpsert.length; i += 200) {
        const chunk = toUpsert.slice(i, i + 200);
        const { error } = await supabase.from(spec.table).upsert(chunk, { onConflict: 'id' });
        if (error) throw new Error(`Upsert failed on ${spec.table}: ${error.message}`);
      }
    }
  }
}
