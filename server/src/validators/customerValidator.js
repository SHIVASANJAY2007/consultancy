const { z } = require('zod');

const customerSchema = z.object({
  fullName: z.string().min(2, 'Customer name is required').max(150),
  phone: z.string().min(10, 'Valid 10-digit phone number required').max(20),
  email: z.string().email().optional().nullable().or(z.literal('')),
  creditLimit: z.coerce.number().min(0).default(5000),
  enrollLoyalty: z.boolean().optional().default(true),
  address: z
    .object({
      label: z.string().default('Home'),
      line1: z.string().min(3),
      line2: z.string().optional().nullable(),
      city: z.string().min(2),
      state: z.string().default('Tamil Nadu'),
      pincode: z.string().min(6).max(10),
    })
    .optional()
    .nullable(),
  isActive: z.boolean().optional().default(true),
});

const creditPaymentSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  amount: z.coerce.number().positive('Payment amount must be greater than 0'),
  paymentMethod: z.enum(['CASH', 'UPI', 'CARD', 'BANK_TRANSFER']),
  notes: z.string().max(300).optional().nullable(),
});

const loyaltyAdjustSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  points: z.coerce.number().int().refine((v) => v !== 0, 'Points cannot be zero'),
  description: z.string().min(3).max(250),
});

module.exports = {
  customerSchema,
  creditPaymentSchema,
  loyaltyAdjustSchema,
};
