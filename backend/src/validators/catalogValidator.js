const { z } = require('zod');

const categorySchema = z.object({
  name: z.string().min(2, 'Category name is required').max(100),
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
});

const brandSchema = z.object({
  name: z.string().min(1, 'Brand name is required').max(100),
  description: z.string().max(500).optional().nullable(),
  isActive: z.boolean().optional(),
});

const productBaseSchema = z.object({
  name: z.string().min(2, 'Product name is required').max(150),
  sku: z.string().min(2).max(50).optional(),
  barcode: z.string().max(64).optional().nullable().transform((v) => (v && v.trim() !== '' ? v.trim() : null)),
  categoryId: z.coerce.number().int().positive('Category is required'),
  brandId: z.coerce.number().int().positive().optional().nullable(),
  unitId: z.coerce.number().int().positive('Unit is required'),
  description: z.string().max(1000).optional().nullable(),
  purchasePrice: z.coerce.number().min(0, 'Purchase price must be >= 0'),
  sellingPrice: z.coerce.number().positive('Selling price must be > 0'),
  mrp: z.coerce.number().positive('MRP must be > 0'),
  taxRate: z.coerce.number().min(0).max(28).default(0),
  hsnCode: z.string().max(20).optional().nullable(),
  position: z.string().max(150).optional().nullable().transform((v) => (v && v.trim() !== '' ? v.trim() : null)),
  minStockLevel: z.coerce.number().min(0).default(10),
  imageUrl: z.string().max(500).optional().nullable(),
  trackExpiry: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
  initialStock: z.coerce.number().min(0).optional().default(0),
  stockQuantity: z.coerce.number().min(0).optional(),
  expiryDate: z.string().optional().nullable(),
  batchNumber: z.string().max(64).optional().nullable(),
  supplierId: z.coerce.number().int().positive().optional().nullable(),
});

const createProductSchema = productBaseSchema.refine(
  (data) => data.sellingPrice <= data.mrp,
  { message: 'Selling price cannot exceed MRP', path: ['sellingPrice'] }
);

const updateProductSchema = productBaseSchema.partial();

const bulkPriceUpdateSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.coerce.number().int().positive(),
        sellingPrice: z.coerce.number().positive().optional(),
        mrp: z.coerce.number().positive().optional(),
        minStockLevel: z.coerce.number().min(0).optional(),
      })
    )
    .min(1, 'Select at least one product to update')
    .max(100),
});

module.exports = {
  categorySchema,
  brandSchema,
  createProductSchema,
  updateProductSchema,
  bulkPriceUpdateSchema,
};
