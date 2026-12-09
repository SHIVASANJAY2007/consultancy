const { z } = require('zod');

const checkoutSchema = z.object({
  idempotencyKey: z.string().min(4).max(100).optional().nullable(),
  customerId: z.coerce.number().int().positive().optional().nullable(),
  discountAmount: z.coerce.number().min(0).default(0),
  redeemPoints: z.coerce.number().int().min(0).default(0),
  creditDueDate: z.string().optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive('Quantity must be > 0'),
        discountAmount: z.coerce.number().min(0).default(0),
      })
    )
    .min(1, 'Cart cannot be empty'),
  payments: z
    .array(
      z.object({
        method: z.enum(['CASH', 'UPI', 'CARD', 'CREDIT']),
        amount: z.coerce.number().positive(),
        reference: z.string().max(100).optional().nullable(),
      })
    )
    .min(1, 'At least one payment method is required'),
});

const cancelSaleSchema = z.object({
  reason: z.string().min(3, 'Cancellation reason is required').max(300),
});

const returnSaleSchema = z.object({
  refundMethod: z.enum(['CASH', 'UPI', 'CREDIT_NOTE', 'ORIGINAL_MODE']),
  reason: z.string().min(3, 'Return reason is required').max(300),
  items: z
    .array(
      z.object({
        saleItemId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
        restockable: z.boolean().default(true),
      })
    )
    .min(1, 'Select at least one item to return'),
});

module.exports = {
  checkoutSchema,
  cancelSaleSchema,
  returnSaleSchema,
};
