const express = require('express');
const prisma = require('../config/db');
const { authenticate } = require('../middleware/auth');
const { sendSuccess } = require('../utils/apiResponse');
const { createNotification } = require('../services/notificationService');
const { computeProductStock } = require('../services/productService');

const router = express.Router();
router.use(authenticate);

router.get('/', async (req, res, next) => {
  try {
    const where = {};
    if (req.query.category) where.category = req.query.category;
    if (req.query.unreadOnly === 'true') where.isRead = false;

    const [items, unreadCount] = await Promise.all([
      prisma.notification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: 60,
      }),
      prisma.notification.count({ where: { isRead: false } }),
    ]);

    return sendSuccess(res, { items, unreadCount }, 'Notifications retrieved');
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/read', async (req, res, next) => {
  try {
    const isRead = req.body?.isRead !== undefined ? Boolean(req.body.isRead) : true;
    const updated = await prisma.notification.update({
      where: { id: Number(req.params.id) },
      data: { isRead },
    });
    return sendSuccess(res, updated, 'Notification read status updated');
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/complete', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({ where: { id: Number(req.params.id) } });
    if (!existing) return res.status(404).json({ success: false, message: 'Notification not found' });
    const nextCompleted = req.body?.isCompleted !== undefined ? Boolean(req.body.isCompleted) : !existing.isCompleted;
    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isCompleted: nextCompleted, isRead: true },
    });
    return sendSuccess(res, updated, 'Notification completion updated');
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/subtasks/:subtaskId', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({ where: { id: Number(req.params.id) } });
    if (!existing) return res.status(404).json({ success: false, message: 'Notification not found' });
    const list = Array.isArray(existing.subtasks) ? existing.subtasks : [];
    const nextList = list.map((st) =>
      String(st.id) === String(req.params.subtaskId)
        ? { ...st, done: req.body?.done !== undefined ? Boolean(req.body.done) : !st.done }
        : st
    );
    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { subtasks: nextList, isRead: true },
    });
    return sendSuccess(res, updated, 'Subtask updated');
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/subtasks', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({ where: { id: Number(req.params.id) } });
    if (!existing) return res.status(404).json({ success: false, message: 'Notification not found' });
    const text = String(req.body?.text || '').trim();
    if (!text) return res.status(400).json({ success: false, message: 'Subtask text is required' });
    const list = Array.isArray(existing.subtasks) ? existing.subtasks : [];
    const nextList = [...list, { id: `st-${Date.now()}`, text, done: false }];
    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { subtasks: nextList, isRead: true },
    });
    return sendSuccess(res, updated, 'Subtask added', 201);
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id/subtasks/:subtaskId', async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({ where: { id: Number(req.params.id) } });
    if (!existing) return res.status(404).json({ success: false, message: 'Notification not found' });
    const list = Array.isArray(existing.subtasks) ? existing.subtasks : [];
    const nextList = list.filter((st) => String(st.id) !== String(req.params.subtaskId));
    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { subtasks: nextList },
    });
    return sendSuccess(res, updated, 'Subtask deleted');
  } catch (err) {
    return next(err);
  }
});

router.post('/mark-all-read', async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { isRead: false },
      data: { isRead: true },
    });
    return sendSuccess(res, null, 'All notifications marked as read');
  } catch (err) {
    return next(err);
  }
});

router.post('/scan', async (req, res, next) => {
  try {
    const settings = await prisma.storeSettings.findUnique({ where: { id: 1 } });
    const expiryDays = settings?.expiryAlertDays || 30;
    const now = new Date();
    const expiryCutoff = new Date(now.getTime() + expiryDays * 86400000);

    const [products, nearExpiryBatches, overdueCredit] = await Promise.all([
      prisma.product.findMany({
        where: { isActive: true },
        include: { batches: { where: { status: 'ACTIVE' } } },
      }),
      prisma.productBatch.findMany({
        where: {
          status: 'ACTIVE',
          availableQty: { gt: 0 },
          expiryDate: { not: null, lte: expiryCutoff },
        },
        include: { product: { select: { name: true } } },
      }),
      prisma.customer.findMany({
        include: {
          ledgerEntries: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
        },
      }),
    ]);

    let generated = 0;

    for (const p of products) {
      const stock = computeProductStock(p.batches);
      if (stock.availableStock <= Number(p.minStockLevel)) {
        await createNotification({
          category: 'LOW_STOCK',
          severity: stock.availableStock === 0 ? 'CRITICAL' : 'WARNING',
          title: stock.availableStock === 0 ? `Out of stock: ${p.name}` : `Low stock: ${p.name}`,
          message: `${p.name} (${p.sku}) has ${stock.availableStock} left (Min: ${Number(p.minStockLevel)}).`,
          entityType: 'PRODUCT',
          entityId: p.id,
        });
        generated += 1;
      }
    }

    for (const b of nearExpiryBatches) {
      const isExpired = new Date(b.expiryDate) <= now;
      await createNotification({
        category: 'EXPIRY',
        severity: isExpired ? 'CRITICAL' : 'WARNING',
        title: isExpired ? `Expired Batch: ${b.product.name}` : `Expiring Soon: ${b.product.name}`,
        message: `Batch ${b.batchNumber} (${Number(b.availableQty)} units) ${isExpired ? 'expired' : 'expires'} on ${new Date(b.expiryDate).toLocaleDateString('en-IN')}.`,
        entityType: 'PRODUCT_BATCH',
        entityId: b.id,
      });
      generated += 1;
    }

    for (const c of overdueCredit) {
      const latest = c.ledgerEntries[0];
      if (latest && Number(latest.balanceAfter) > 0 && latest.dueDate && new Date(latest.dueDate) < now) {
        await createNotification({
          category: 'CUSTOMER_CREDIT',
          severity: 'WARNING',
          title: `Credit Due: ${c.fullName}`,
          message: `${c.fullName} has an overdue balance of Rs. ${Number(latest.balanceAfter).toFixed(2)}.`,
          entityType: 'CUSTOMER',
          entityId: c.id,
        });
        generated += 1;
      }
    }

    return sendSuccess(res, { scannedAlerts: generated }, 'Alert scan completed');
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
