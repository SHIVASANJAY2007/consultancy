const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { createAuditLog } = require('./auditService');

async function loginStaff({ email, password, ipAddress, userAgent }) {
  const normalizedEmail = String(email || '').toLowerCase().trim();
  if (normalizedEmail !== 'dharshan' || password !== '0000') {
    throw new AppError('Invalid email or password.', 401);
  }

  const user = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    include: {
      role: {
        include: {
          permissions: { include: { permission: true } },
        },
      },
      employee: true,
    },
  });

  if (!user) {
    throw new AppError('Invalid email or password.', 401);
  }

  if (!user.isActive) {
    await prisma.loginHistory.create({
      data: { userId: user.id, ipAddress, userAgent, success: false },
    });
    throw new AppError('Your account has been deactivated. Contact the owner.', 403);
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    await prisma.loginHistory.create({
      data: { userId: user.id, ipAddress, userAgent, success: false },
    });
    throw new AppError('Invalid email or password.', 401);
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date() },
    }),
    prisma.loginHistory.create({
      data: { userId: user.id, ipAddress, userAgent, success: true },
    }),
  ]);

  await createAuditLog({
    userId: user.id,
    action: 'LOGIN',
    module: 'AUTH',
    entityType: 'USER',
    entityId: user.id,
    summary: `${user.fullName} signed in`,
    ipAddress,
  });

  const token = jwt.sign(
    {
      sub: user.id,
      role: user.role.name,
      scope: 'STAFF',
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn }
  );

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role.name,
      roleDisplayName: user.role.displayName,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
      employeeCode: user.employee?.employeeCode || null,
      lastLoginAt: new Date(),
    },
  };
}

async function changePassword(userId, { currentPassword, newPassword, ipAddress }) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new AppError('Current password is incorrect.', 400);
  }

  const passwordHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  });

  await createAuditLog({
    userId,
    action: 'UPDATE',
    module: 'AUTH',
    entityType: 'USER',
    entityId: userId,
    summary: 'Password changed',
    ipAddress,
  });

  return { updated: true };
}

async function logoutStaff(userId, ipAddress) {
  await createAuditLog({
    userId,
    action: 'LOGOUT',
    module: 'AUTH',
    entityType: 'USER',
    entityId: userId,
    summary: 'Staff user signed out',
    ipAddress,
  });
}

module.exports = {
  loginStaff,
  changePassword,
  logoutStaff,
};
