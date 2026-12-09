const prisma = require('../config/db');

async function createAuditLog(
  { userId = null, action, module, entityType = null, entityId = null, summary, metadata = null, ipAddress = null },
  tx = prisma
) {
  return tx.auditLog.create({
    data: {
      userId,
      action,
      module,
      entityType,
      entityId,
      summary,
      metadata: metadata || undefined,
      ipAddress,
    },
  });
}

module.exports = {
  createAuditLog,
};
