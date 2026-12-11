const express = require('express');
const { z } = require('zod');
const prisma = require('../config/db');
const { authenticate, authorize } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { sendSuccess } = require('../utils/apiResponse');
const { createAuditLog } = require('../services/auditService');

const expenseSchema = z.object({
  category: z.enum(['RENT', 'ELECTRICITY', 'SALARIES', 'TRANSPORT', 'MAINTENANCE', 'PACKAGING', 'OTHER']),
  description: z.string().min(3).max(250),
  amount: z.coerce.number().positive(),
  expenseDate: z.string().optional(),
  paymentMode: z.enum(['CASH', 'UPI', 'BANK_TRANSFER', 'CARD']).default('CASH'),
  reference: z.string().max(100).optional().nullable(),
});

const router = express.Router();
router.use(authenticate);

router.get('/', authorize('reports.financial', 'expenses.manage'), async (req, res, next) => {
  try {
    const items = await prisma.expense.findMany({
      orderBy: { expenseDate: 'desc' },
      take: 100,
      include: { createdBy: { select: { fullName: true } } },
    });
    return sendSuccess(res, items, 'Expenses retrieved');
  } catch (err) {
    return next(err);
  }
});

router.post('/', authorize('expenses.manage'), validate(expenseSchema), async (req, res, next) => {
  try {
    const expense = await prisma.expense.create({
      data: {
        category: req.body.category,
        description: req.body.description,
        amount: req.body.amount,
        expenseDate: req.body.expenseDate ? new Date(req.body.expenseDate) : new Date(),
        paymentMode: req.body.paymentMode,
        reference: req.body.reference || null,
        createdById: req.user.id,
      },
    });
    await createAuditLog({
      userId: req.user.id,
      action: 'CREATE',
      module: 'EXPENSES',
      entityType: 'EXPENSE',
      entityId: expense.id,
      summary: `Recorded ${expense.category} expense of Rs. ${req.body.amount}`,
      ipAddress: req.ip,
    });
    return sendSuccess(res, expense, 'Expense recorded', 201);
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
