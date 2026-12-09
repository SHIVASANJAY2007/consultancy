const { Prisma } = require('@prisma/client');
const { sendError } = require('../utils/apiResponse');

function errorHandler(err, req, res, next) {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = Array.isArray(err.meta?.target) ? err.meta.target.join(', ') : 'record';
      return sendError(res, `Duplicate value violates unique constraint on ${target}.`, 409);
    }
    if (err.code === 'P2025') {
      return sendError(res, 'Requested record was not found.', 404);
    }
    if (err.code === 'P2003') {
      return sendError(res, 'Operation violates a related record constraint.', 400);
    }
  }

  if (err instanceof Prisma.PrismaClientInitializationError) {
    return sendError(
      res,
      'Database connection failed. Please ensure PostgreSQL is running and migrations are applied.',
      503
    );
  }

  if (err.isOperational) {
    return sendError(res, err.message, err.statusCode, err.errors);
  }

  console.error('[Unhandled Error]', err);
  return sendError(
    res,
    process.env.NODE_ENV === 'production' ? 'An unexpected server error occurred.' : err.message || 'Server error',
    500
  );
}

module.exports = errorHandler;
