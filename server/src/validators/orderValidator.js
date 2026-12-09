const { z } = require('zod');

const customerRegisterSchema = z.object({
  fullName: z.string().min(2).max(150),
  phone: z.string().min(10).max(20),
  email: z.string().email().optional().nullable().or(z.literal('')),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const customerLoginSchema = z.object({
  phoneOrEmail: z.string().min(3),
  password: z.string().min(1),
});

const addressSchema = z.object({
  label: z.string().max(40).default('Home'),
  line1: z.string().min(3).max(200),
  line2: z.string().max(200).optional().nullable(),
  city: z.string().min(2).max(100),
  state: z.string().max(100).default('Tamil Nadu'),
  pincode: z.string().min(6).max(10),
  isDefault: z.boolean().optional().default(true),
});

const placeOnlineOrderSchema = z.object({
  fulfillmentType: z.enum(['DELIVERY', 'PICKUP']),
  paymentMethod: z.enum(['COD', 'PAY_AT_STORE']),
  addressId: z.coerce.number().int().positive().optional().nullable(),
  newAddress: addressSchema.optional().nullable(),
  notes: z.string().max(300).optional().nullable(),
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        quantity: z.coerce.number().positive(),
      })
    )
    .min(1, 'Cart cannot be empty'),
});

const updateOrderStatusSchema = z.object({
  status: z.enum([
    'CONFIRMED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
  ]),
  deliveryPersonName: z.string().max(100).optional().nullable(),
  deliveryPersonPhone: z.string().max(20).optional().nullable(),
  cancellationReason: z.string().max(300).optional().nullable(),
  refundPayment: z.boolean().optional(),
});

module.exports = {
  customerRegisterSchema,
  customerLoginSchema,
  addressSchema,
  placeOnlineOrderSchema,
  updateOrderStatusSchema,
};
