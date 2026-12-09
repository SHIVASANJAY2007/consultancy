const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { slugify } = require('../utils/formatters');
const { createAuditLog } = require('./auditService');

async function listCategories(query = {}) {
  const where = {};
  if (query.activeOnly === 'true') where.isActive = true;
  if (query.search) {
    where.name = { contains: query.search, mode: 'insensitive' };
  }

  const categories = await prisma.category.findMany({
    where,
    orderBy: { name: 'asc' },
    include: {
      _count: { select: { products: true } },
    },
  });

  // Also fetch category-wise sales revenue aggregate
  const saleItems = await prisma.saleItem.findMany({
    where: { sale: { status: { not: 'CANCELLED' } } },
    select: {
      totalAmount: true,
      quantity: true,
      product: { select: { categoryId: true } },
    },
  });

  const salesByCat = {};
  for (const item of saleItems) {
    const cid = item.product.categoryId;
    if (!salesByCat[cid]) salesByCat[cid] = { revenue: 0, unitsSold: 0 };
    salesByCat[cid].revenue += Number(item.totalAmount);
    salesByCat[cid].unitsSold += Number(item.quantity);
  }

  return categories.map((c) => ({
    ...c,
    productCount: c._count.products,
    totalSalesRevenue: Number((salesByCat[c.id]?.revenue || 0).toFixed(2)),
    totalUnitsSold: Number((salesByCat[c.id]?.unitsSold || 0).toFixed(2)),
  }));
}

async function createCategory(data, userId, ipAddress) {
  const slug = slugify(data.name);
  const existing = await prisma.category.findFirst({
    where: { OR: [{ name: { equals: data.name.trim(), mode: 'insensitive' } }, { slug }] },
  });
  if (existing) {
    throw new AppError('A category with this name already exists.', 409);
  }

  const category = await prisma.category.create({
    data: {
      name: data.name.trim(),
      slug,
      description: data.description || null,
      isActive: data.isActive ?? true,
    },
  });

  await createAuditLog({
    userId,
    action: 'CREATE',
    module: 'CATEGORIES',
    entityType: 'CATEGORY',
    entityId: category.id,
    summary: `Created category ${category.name}`,
    ipAddress,
  });

  return category;
}

async function updateCategory(id, data, userId, ipAddress) {
  const existing = await prisma.category.findUnique({ where: { id: Number(id) } });
  if (!existing) throw new AppError('Category not found.', 404);

  const updated = await prisma.category.update({
    where: { id: Number(id) },
    data: {
      name: data.name ? data.name.trim() : existing.name,
      slug: data.name ? slugify(data.name) : existing.slug,
      description: data.description !== undefined ? data.description : existing.description,
      isActive: data.isActive !== undefined ? data.isActive : existing.isActive,
    },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'CATEGORIES',
    entityType: 'CATEGORY',
    entityId: updated.id,
    summary: `Updated category ${updated.name}`,
    ipAddress,
  });

  return updated;
}

async function deleteCategory(id, userId, ipAddress) {
  const catId = Number(id);
  const category = await prisma.category.findUnique({
    where: { id: catId },
    include: { _count: { select: { products: true } } },
  });
  if (!category) throw new AppError('Category not found.', 404);
  if (category._count.products > 0) {
    throw new AppError(
      `Cannot delete category "${category.name}" because ${category._count.products} products belong to it.`,
      400
    );
  }

  await prisma.category.delete({ where: { id: catId } });

  await createAuditLog({
    userId,
    action: 'DELETE',
    module: 'CATEGORIES',
    entityType: 'CATEGORY',
    entityId: catId,
    summary: `Deleted category ${category.name}`,
    ipAddress,
  });

  return { deleted: true };
}

async function listBrands() {
  return prisma.brand.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { products: true } } },
  });
}

async function createBrand(data) {
  const existing = await prisma.brand.findFirst({
    where: { name: { equals: data.name.trim(), mode: 'insensitive' } },
  });
  if (existing) throw new AppError('Brand already exists.', 409);

  return prisma.brand.create({
    data: {
      name: data.name.trim(),
      description: data.description || null,
      isActive: data.isActive ?? true,
    },
  });
}

async function listUnits() {
  return prisma.unit.findMany({ orderBy: { name: 'asc' } });
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listBrands,
  createBrand,
  listUnits,
};
