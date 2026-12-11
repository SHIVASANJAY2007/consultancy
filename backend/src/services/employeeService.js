const bcrypt = require('bcryptjs');
const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { createAuditLog } = require('./auditService');

async function listEmployees() {
  const employees = await prisma.employee.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          isActive: true,
          lastLoginAt: true,
          role: { select: { id: true, name: true, displayName: true } },
          loginHistory: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
      },
    },
  });
  return employees;
}

async function createEmployee(data, actorId, ipAddress) {
  const email = data.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) throw new AppError('A user with this email already exists.', 409);

  const role = await prisma.role.findUnique({ where: { id: Number(data.roleId) } });
  if (!role) throw new AppError('Role not found.', 404);

  const passwordHash = await bcrypt.hash(data.password, 10);

  return prisma.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        email,
        passwordHash,
        fullName: data.fullName.trim(),
        phone: data.phone || null,
        roleId: role.id,
        isActive: true,
      },
    });

    const empCount = await tx.employee.count();
    const employee = await tx.employee.create({
      data: {
        employeeCode: `EMP-${String(empCount + 101).padStart(3, '0')}`,
        userId: user.id,
        designation: data.designation || role.displayName,
        department: data.department || 'Operations',
        salary: data.salary || null,
        address: data.address || null,
        emergencyContact: data.emergencyContact || null,
        status: 'ACTIVE',
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
            role: true,
          },
        },
      },
    });

    await createAuditLog(
      {
        userId: actorId,
        action: 'CREATE',
        module: 'EMPLOYEES',
        entityType: 'EMPLOYEE',
        entityId: employee.id,
        summary: `Registered employee ${user.fullName} as ${role.displayName}`,
        ipAddress,
      },
      tx
    );

    return employee;
  });
}

async function updateEmployee(id, data, actorId, ipAddress) {
  const empId = Number(id);
  const existing = await prisma.employee.findUnique({
    where: { id: empId },
    include: { user: true },
  });
  if (!existing) throw new AppError('Employee not found.', 404);

  return prisma.$transaction(async (tx) => {
    await tx.user.update({
      where: { id: existing.userId },
      data: {
        fullName: data.fullName ? data.fullName.trim() : existing.user.fullName,
        phone: data.phone !== undefined ? data.phone : existing.user.phone,
        roleId: data.roleId ? Number(data.roleId) : existing.user.roleId,
        isActive: data.isActive !== undefined ? data.isActive : existing.user.isActive,
      },
    });

    const updated = await tx.employee.update({
      where: { id: empId },
      data: {
        designation: data.designation ?? existing.designation,
        department: data.department ?? existing.department,
        salary: data.salary !== undefined ? data.salary : existing.salary,
        status: data.status ?? existing.status,
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            fullName: true,
            phone: true,
            isActive: true,
            role: true,
          },
        },
      },
    });

    await createAuditLog(
      {
        userId: actorId,
        action: 'UPDATE',
        module: 'EMPLOYEES',
        entityType: 'EMPLOYEE',
        entityId: empId,
        summary: `Updated employee ${updated.user.fullName}`,
        ipAddress,
      },
      tx
    );

    return updated;
  });
}

async function listRolesAndPermissions() {
  const [roles, permissions] = await Promise.all([
    prisma.role.findMany({
      include: { permissions: { include: { permission: true } } },
      orderBy: { id: 'asc' },
    }),
    prisma.permission.findMany({ orderBy: [{ module: 'asc' }, { code: 'asc' }] }),
  ]);

  return {
    roles: roles.map((r) => ({
      ...r,
      permissionCodes: r.permissions.map((rp) => rp.permission.code),
    })),
    permissions,
  };
}

async function updateRolePermissions(roleId, permissionCodes, actorId, ipAddress) {
  const role = await prisma.role.findUnique({ where: { id: Number(roleId) } });
  if (!role) throw new AppError('Role not found.', 404);
  if (role.name === 'SUPER_ADMIN') {
    throw new AppError('Super Admin permissions cannot be restricted.', 400);
  }

  const perms = await prisma.permission.findMany({
    where: { code: { in: permissionCodes } },
  });

  await prisma.$transaction([
    prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
    prisma.rolePermission.createMany({
      data: perms.map((p) => ({ roleId: role.id, permissionId: p.id })),
    }),
  ]);

  await createAuditLog({
    userId: actorId,
    action: 'UPDATE',
    module: 'PERMISSIONS',
    entityType: 'ROLE',
    entityId: role.id,
    summary: `Updated permissions for role ${role.displayName}`,
    ipAddress,
  });

  return listRolesAndPermissions();
}

async function listAuditLogs(query = {}) {
  const where = {};
  if (query.module) where.module = query.module;
  if (query.userId) where.userId = Number(query.userId);

  return prisma.auditLog.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take: 100,
    include: {
      user: { select: { id: true, fullName: true, email: true } },
    },
  });
}

module.exports = {
  listEmployees,
  createEmployee,
  updateEmployee,
  listRolesAndPermissions,
  updateRolePermissions,
  listAuditLogs,
};
