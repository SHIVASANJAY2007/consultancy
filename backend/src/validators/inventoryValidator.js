const { z } = require('zod');

const stockAdjustmentSchema = z.object({
  productId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  type: z.enum(['STOCK_IN', 'STOCK_OUT', 'ADJUSTMENT', 'DAMAGE']),
  quantity: z.coerce.number().positive('Quantity must be greater than 0'),
  direction: z.enum(['IN', 'OUT']).optional(), // used for ADJUSTMENT
  location: z.enum(['MAIN_STORE', 'GODOWN', 'COLD_STORAGE']).default('MAIN_STORE'),
  batchNumber: z.string().max(64).optional(),
  mfgDate: z.string().optional().nullable(),
  expiryDate: z.string().optional().nullable(),
  unitCost: z.coerce.number().min(0).optional(),
  reason: z.string().min(3, 'Reason is required for inventory changes').max(300),
});

const stockTransferSchema = z.object({
  productId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().positive(),
  toLocation: z.enum(['MAIN_STORE', 'GODOWN', 'COLD_STORAGE']),
  reason: z.string().max(300).optional(),
});

const stockReconciliationSchema = z.object({
  productId: z.coerce.number().int().positive(),
  batchId: z.coerce.number().int().positive().optional().nullable(),
  physicalQty: z.coerce.number().min(0),
  reason: z.string().min(3).max(300),
});

const discardBatchSchema = z.object({
  action: z.enum(['DISCARD', 'RETURN_TO_SUPPLIER']).default('DISCARD'),
  quantity: z.coerce.number().positive().optional(),
  reason: z.string().min(3).max(300),
});

module.exports = {
  stockAdjustmentSchema,
  stockTransferSchema,
  stockReconciliationSchema,
  discardBatchSchema,
};
