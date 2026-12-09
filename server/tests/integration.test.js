import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../src/app';
import prisma from '../src/config/db';

const describeWithDb = process.env.SKIP_DB_TESTS === 'true' ? describe.skip : describe;

describeWithDb('SmartMart End-to-End Cross-Module Integration', () => {
  let ownerToken;
  let cashierToken;
  let createdCategoryId;
  let createdSupplierId;
  let createdProductId;
  let createdCustomerId;
  let createdSaleId;

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('authenticates owner & cashier and enforces RBAC permissions', async () => {
    const ownerRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@srimurugan.in', password: 'Password@123' });
    expect(ownerRes.status).toBe(200);
    ownerToken = ownerRes.body.data.token;

    const cashierRes = await request(app)
      .post('/api/auth/login')
      .send({ email: 'cashier@srimurugan.in', password: 'Password@123' });
    expect(cashierRes.status).toBe(200);
    cashierToken = cashierRes.body.data.token;

    // Cashier cannot modify settings
    const forbiddenRes = await request(app)
      .put('/api/settings')
      .set('Authorization', `Bearer ${cashierToken}`)
      .send({ storeName: 'Unauthorized' });
    expect(forbiddenRes.status).toBe(403);
  });

  it('executes full lifecycle: Create product -> PO -> Approve -> Receive -> POS Checkout -> Duplicate block -> Return -> Analytics', async () => {
    const suffix = Date.now().toString().slice(-6);
    const unitsRes = await request(app)
      .get('/api/categories/units/all')
      .set('Authorization', `Bearer ${ownerToken}`);
    const unitId = unitsRes.body.data[0].id;

    const catRes = await request(app)
      .get('/api/categories')
      .set('Authorization', `Bearer ${ownerToken}`);
    createdCategoryId = catRes.body.data[0].id;

    // 1. Create product
    const prodRes = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        name: `Integration Test Rice ${suffix}`,
        sku: `SM-TEST-${suffix}`,
        barcode: `89999${suffix}`,
        categoryId: createdCategoryId,
        unitId,
        purchasePrice: 80,
        sellingPrice: 100,
        mrp: 120,
        taxRate: 5,
        minStockLevel: 5,
      });
    expect(prodRes.status).toBe(201);
    createdProductId = prodRes.body.data.id;
    expect(prodRes.body.data.availableStock).toBe(0);

    // 2. Create supplier & PO (stock must remain 0 until received)
    const supRes = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        businessName: `Integration Mill ${suffix}`,
        phone: `99900${suffix.slice(-5)}`,
        paymentTermsDays: 15,
      });
    expect(supRes.status).toBe(201);
    createdSupplierId = supRes.body.data.id;

    const poRes = await request(app)
      .post('/api/purchases')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        supplierId: createdSupplierId,
        items: [{ productId: createdProductId, orderedQty: 20, unitCost: 80, taxRate: 5 }],
      });
    expect(poRes.status).toBe(201);
    const poId = poRes.body.data.id;
    const poItemId = poRes.body.data.items[0].id;

    // 3. Approve & Receive Goods
    const appRes = await request(app)
      .post(`/api/purchases/${poId}/approve`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(appRes.status).toBe(200);

    const recRes = await request(app)
      .post(`/api/purchases/${poId}/receive`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        supplierInvoiceNo: `SUP-INV-${suffix}`,
        items: [
          {
            poItemId,
            quantityReceived: 20,
            batchNumber: `B-INT-${suffix}`,
            expiryDate: new Date(Date.now() + 60 * 86400000).toISOString(),
          },
        ],
      });
    expect(recRes.status).toBe(201);

    // Verify stock is now 20
    const prodCheck1 = await request(app)
      .get(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(prodCheck1.body.data.availableStock).toBe(20);

    // 4. Create customer with loyalty & credit
    const custRes = await request(app)
      .post('/api/customers')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        fullName: `Integration Customer ${suffix}`,
        phone: `98888${suffix.slice(-5)}`,
        creditLimit: 2000,
        enrollLoyalty: true,
      });
    expect(custRes.status).toBe(201);
    createdCustomerId = custRes.body.data.id;

    // 5. POS Split Checkout (Cash + Credit) with idempotency key
    // 4 units @ 100 + 5% GST = 420
    const idempKey = `INT-KEY-${suffix}`;
    const posRes = await request(app)
      .post('/api/pos/checkout')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        idempotencyKey: idempKey,
        customerId: createdCustomerId,
        items: [{ productId: createdProductId, quantity: 4, discountAmount: 0 }],
        payments: [
          { method: 'CASH', amount: 220 },
          { method: 'CREDIT', amount: 200 },
        ],
      });
    expect(posRes.status).toBe(201);
    createdSaleId = posRes.body.data.id;
    expect(Number(posRes.body.data.totalAmount)).toBe(420);

    // 6. Duplicate transaction prevention
    const dupRes = await request(app)
      .post('/api/pos/checkout')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        idempotencyKey: idempKey,
        customerId: createdCustomerId,
        items: [{ productId: createdProductId, quantity: 1 }],
        payments: [{ method: 'CASH', amount: 105 }],
      });
    expect(dupRes.status).toBe(409);

    // Verify stock decreased to 16 & customer credit balance is 200 & loyalty points earned
    const [prodCheck2, custDetail] = await Promise.all([
      request(app).get(`/api/products/${createdProductId}`).set('Authorization', `Bearer ${ownerToken}`),
      request(app).get(`/api/customers/${createdCustomerId}`).set('Authorization', `Bearer ${ownerToken}`),
    ]);
    expect(prodCheck2.body.data.availableStock).toBe(16);
    expect(custDetail.body.data.outstandingCredit).toBe(200);
    expect(custDetail.body.data.loyaltyAccount.pointsBalance).toBeGreaterThan(0);

    // 7. Return 1 restockable unit -> stock becomes 17
    const saleItemId = posRes.body.data.items[0].id;
    const retRes = await request(app)
      .post(`/api/pos/sales/${createdSaleId}/returns`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        refundMethod: 'CREDIT_NOTE',
        reason: 'Integration return check',
        items: [{ saleItemId, quantity: 1, restockable: true }],
      });
    expect(retRes.status).toBe(201);

    const prodCheck3 = await request(app)
      .get(`/api/products/${createdProductId}`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(prodCheck3.body.data.availableStock).toBe(17);

    // 8. Dashboard & Analytics reflect live data
    const dashRes = await request(app)
      .get('/api/analytics/dashboard')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.kpis.todaySales).toBeGreaterThan(0);
  });
});
