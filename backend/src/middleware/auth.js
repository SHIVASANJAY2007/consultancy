const jwt = require('jsonwebtoken');
const prisma = require('../config/db');
const env = require('../config/env');
const AppError = require('../utils/AppError');

async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required. Please sign in.', 401);
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret);

    if (decoded.scope !== 'STAFF') {
      throw new AppError('Invalid staff access token.', 401);
    }

    const user = await prisma.user.findUnique({
      where: { id: decoded.sub },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
        employee: true,
      },
    });

    if (!user || !user.isActive) {
      throw new AppError('Account is inactive or no longer exists.', 401);
    }

    req.user = {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      role: user.role.name,
      roleDisplayName: user.role.displayName,
      permissions: user.role.permissions.map((rp) => rp.permission.code),
      employeeCode: user.employee?.employeeCode || null,
    };

    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Session expired. Please sign in again.', 401));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid authentication token.', 401));
    }
    next(err);
  }
}

async function authenticateCustomer(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Customer authentication required.', 401);
    }

    const token = authHeader.slice(7);
    const decoded = jwt.verify(token, env.jwtSecret);

    if (decoded.scope !== 'CUSTOMER') {
      throw new AppError('Invalid customer token.', 401);
    }

    const customer = await prisma.customer.findUnique({
      where: { id: decoded.sub },
      include: {
        addresses: true,
        loyaltyAccount: true,
      },
    });

    if (!customer || !customer.isActive) {
      throw new AppError('Customer account is inactive or not found.', 401);
    }

    req.customer = customer;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return next(new AppError('Session expired. Please sign in again.', 401));
    }
    if (err.name === 'JsonWebTokenError') {
      return next(new AppError('Invalid authentication token.', 401));
    }
    next(err);
  }
}

function authorize(...requiredPermissions) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    if (req.user.role === 'SUPER_ADMIN') {
      return next();
    }

    if (requiredPermissions.length === 0) {
      return next();
    }

    const hasPermission = requiredPermissions.some(
      (perm) => req.user.permissions.includes(perm) || req.user.role === perm
    );

    if (!hasPermission) {
      return next(
        new AppError('You do not have permission to perform this action.', 403)
      );
    }

    return next();
  };
}

module.exports = {
  authenticate,
  authenticateCustomer,
  authorize,
};
