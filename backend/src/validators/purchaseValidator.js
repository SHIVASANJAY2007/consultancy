const { z } = require('zod');

const supplierSchema = z.object({
  businessName: z.string().min(2, 'Business name is required').max(150),
  contactPerson: z.string().max(100).optional().nullable(),
  phone: z.string().min(10, 'Valid phone number required').max(20),
  email: z.string().email().optional().nullable().or(z.literal('')),
  address: z.string().max(300).optional().nullable(),
  city: z.string().max(100).optional().nullable(),
  state: z.string().max(100).optional().nullable(),
  gstin: z.string().max(20).optional().nullable(),
  paymentTermsDays: z.coerce.number().int().min(0).max(365).default(30),
  isActive: z.boolean().optional().default(true),
  productIds: z.array(z.coerce.number().int().positive()).optional(),
});

const supplierProductSchema = z.object({
  productId: z.coerce.number().int().positive(),
  supplierSku: z.string().max(64).optional().nullable(),
  supplyPrice: z.coerce.number().min(0).optional().nullable(),
  isPreferred: z.boolean().optional().default(false),
});

const supplierPaymentSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  goodsReceiptId: z.coerce.number().int().positive().optional().nullable(),
  amount: z.coerce.number().positive('Payment amount must be > 0'),
  method: z.enum(['BANK_TRANSFER', 'UPI', 'CASH', 'CHEQUE']),
  reference: z.string().max(100).optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
});

const createPurchaseOrderSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  expectedDate: z.string().optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  trackingStatus: z.enum(['TO_ORDER', 'DELIVERY_IN_PROGRESS', 'RECEIVED', 'VERIFIED']).optional().default('TO_ORDER'),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        orderedQty: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
        taxRate: z.coerce.number().min(0).max(28).optional(),
      })
    )
    .min(1, 'At least one item is required'),
});

const updateTrackingStatusSchema = z.object({
  trackingStatus: z.enum(['TO_ORDER', 'DELIVERY_IN_PROGRESS', 'RECEIVED', 'VERIFIED']),
  receiveToStock: z.boolean().optional().default(false),
  notes: z.string().max(500).optional().nullable(),
});

const receiveGoodsSchema = z.object({
  supplierInvoiceNo: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  items: z
    .array(
      z.object({
        poItemId: z.coerce.number().int().positive(),
        quantityReceived: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0).optional(),
        batchNumber: z.string().max(64).optional(),
        mfgDate: z.string().optional().nullable(),
        expiryDate: z.string().optional().nullable(),
        location: z.enum(['MAIN_STORE', 'GODOWN', 'COLD_STORAGE']).default('MAIN_STORE'),
      })
    )
    .min(1, 'At least one received item is required'),
});

const purchaseReturnSchema = z.object({
  supplierId: z.coerce.number().int().positive(),
  goodsReceiptId: z.coerce.number().int().positive().optional().nullable(),
  reason: z.string().min(3).max(300),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
        unitCost: z.coerce.number().min(0),
      })
    )
    .min(1),
});

module.exports = {
  supplierSchema,
  supplierProductSchema,
  supplierPaymentSchema,
  createPurchaseOrderSchema,
  updateTrackingStatusSchema,
  receiveGoodsSchema,
  purchaseReturnSchema,
};
