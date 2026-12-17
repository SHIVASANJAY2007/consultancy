const prisma = require('../config/db');
const AppError = require('../utils/AppError');
const { createAuditLog } = require('./auditService');

function formatPickingSession(session) {
  if (!session) return null;
  const items = (session.items || []).map((it) => ({
    id: it.id,
    productId: it.productId,
    productName: it.product?.name || it.productName,
    sku: it.product?.sku || it.sku,
    unitCode: it.product?.unit?.shortCode || it.unitCode || 'pcs',
    position: it.product ? (it.product.position || null) : (it.positionSnapshot || null),
    requiredQty: Number(it.requiredQty),
    collectedQty: Number(it.collectedQty),
    status: it.status,
    updatedAt: it.updatedAt,
  }));

  const totalCount = items.length;
  const collectedCount = items.filter((it) => it.status === 'COLLECTED').length;
  const partialCount = items.filter((it) => it.status === 'PARTIALLY_COLLECTED').length;
  const unavailableCount = items.filter((it) => it.status === 'UNAVAILABLE').length;
  const remainingCount = items.filter((it) => ['PENDING', 'PARTIALLY_COLLECTED'].includes(it.status)).length;
  const doneCount = collectedCount + unavailableCount;

  return {
    id: session.id,
    saleId: session.saleId,
    invoiceNumber: session.invoiceNumber,
    status: session.status,
    currentIndex: session.currentIndex,
    language: session.language,
    transcript: Array.isArray(session.transcript) ? session.transcript : [],
    startedById: session.startedById,
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    updatedAt: session.updatedAt,
    sale: session.sale || null,
    items,
    summary: {
      totalCount,
      collectedCount,
      partialCount,
      unavailableCount,
      remainingCount,
      doneCount,
      progressPct: totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 100,
    },
  };
}

const SESSION_INCLUDE = {
  sale: { select: { id: true, invoiceNumber: true, channel: true, totalAmount: true, createdAt: true } },
  items: {
    orderBy: { id: 'asc' },
    include: {
      product: {
        select: {
          id: true,
          name: true,
          sku: true,
          position: true,
          unit: { select: { shortCode: true } },
        },
      },
    },
  },
};

async function createOrGetSessionForSale(saleId, userId, txClient = prisma) {
  const numericSaleId = Number(saleId);
  const existing = await txClient.pickingSession.findUnique({
    where: { saleId: numericSaleId },
    include: SESSION_INCLUDE,
  });
  if (existing) {
    return formatPickingSession(existing);
  }

  const sale = await txClient.sale.findUnique({
    where: { id: numericSaleId },
    include: {
      items: {
        include: {
          product: {
            include: { unit: true },
          },
        },
      },
    },
  });
  if (!sale) throw new AppError('Invoice not found.', 404);
  if (sale.status === 'CANCELLED') {
    throw new AppError('Cannot create picking session for a cancelled invoice.', 400);
  }

  const aggregated = new Map();
  for (const si of sale.items) {
    const prev = aggregated.get(si.productId);
    if (prev) {
      prev.requiredQty = Number((prev.requiredQty + Number(si.quantity)).toFixed(3));
    } else {
      aggregated.set(si.productId, {
        productId: si.productId,
        productName: si.product?.name || `Product #${si.productId}`,
        sku: si.product?.sku || '',
        unitCode: si.product?.unit?.shortCode || 'pcs',
        positionSnapshot: si.product?.position || null,
        requiredQty: Number(si.quantity),
        collectedQty: 0,
        status: 'PENDING',
      });
    }
  }

  const created = await txClient.pickingSession.create({
    data: {
      saleId: sale.id,
      invoiceNumber: sale.invoiceNumber,
      status: 'IN_PROGRESS',
      currentIndex: 0,
      language: 'en',
      startedById: userId || null,
      items: {
        create: Array.from(aggregated.values()),
      },
    },
    include: SESSION_INCLUDE,
  });

  return formatPickingSession(created);
}

async function listPickingSessions(query = {}) {
  const where = {};
  if (query.status) where.status = query.status;
  const rows = await prisma.pickingSession.findMany({
    where,
    orderBy: { startedAt: 'desc' },
    take: 50,
    include: SESSION_INCLUDE,
  });
  return rows.map(formatPickingSession);
}

async function getPickingSessionById(id) {
  const row = await prisma.pickingSession.findUnique({
    where: { id: Number(id) },
    include: SESSION_INCLUDE,
  });
  if (!row) throw new AppError('Picking session not found.', 404);
  return formatPickingSession(row);
}

async function getPickingSessionBySaleId(saleId) {
  const row = await prisma.pickingSession.findUnique({
    where: { saleId: Number(saleId) },
    include: SESSION_INCLUDE,
  });
  if (!row) throw new AppError('Picking session not found for this invoice.', 404);
  return formatPickingSession(row);
}

async function updatePickingItem(sessionId, productId, payload, userId, ipAddress) {
  return prisma.$transaction(async (tx) => {
    const session = await tx.pickingSession.findUnique({
      where: { id: Number(sessionId) },
      include: SESSION_INCLUDE,
    });
    if (!session) throw new AppError('Picking session not found.', 404);

    const item = session.items.find((it) => it.productId === Number(productId));
    if (!item) throw new AppError('Product not found in picking session.', 404);

    const allowed = ['PENDING', 'PARTIALLY_COLLECTED', 'COLLECTED', 'UNAVAILABLE'];
    const nextStatus = payload.status || item.status;
    if (!allowed.includes(nextStatus)) {
      throw new AppError('Invalid picking item status.', 400);
    }

    let nextCollectedQty = Number(item.collectedQty);
    if (nextStatus === 'COLLECTED') {
      nextCollectedQty = Number(item.requiredQty);
    } else if (nextStatus === 'PENDING' || nextStatus === 'UNAVAILABLE') {
      nextCollectedQty = 0;
    } else if (nextStatus === 'PARTIALLY_COLLECTED') {
      const reqQty = Number(item.requiredQty);
      const val = payload.collectedQty !== undefined ? Number(payload.collectedQty) : Math.max(0, reqQty - 1);
      nextCollectedQty = Number(Math.max(0, Math.min(reqQty, val)).toFixed(3));
    }

    await tx.pickingSessionItem.update({
      where: { id: item.id },
      data: { status: nextStatus, collectedQty: nextCollectedQty },
    });

    const refreshedItems = await tx.pickingSessionItem.findMany({
      where: { pickingSessionId: session.id },
      orderBy: { id: 'asc' },
    });
    const anyPending = refreshedItems.some((it) => ['PENDING', 'PARTIALLY_COLLECTED'].includes(it.status));
    const anyUnavailable = refreshedItems.some((it) => it.status === 'UNAVAILABLE');
    const nextSessionStatus = anyPending
      ? 'IN_PROGRESS'
      : anyUnavailable
      ? 'COMPLETED_WITH_ISSUES'
      : 'COMPLETED';

    let nextTranscript = Array.isArray(session.transcript) ? session.transcript : [];
    if (Array.isArray(payload.transcriptEntries) && payload.transcriptEntries.length > 0) {
      nextTranscript = [...nextTranscript, ...payload.transcriptEntries].slice(-80);
    } else if (payload.transcriptEntry) {
      nextTranscript = [...nextTranscript, payload.transcriptEntry].slice(-80);
    }

    const updated = await tx.pickingSession.update({
      where: { id: session.id },
      data: {
        status: nextSessionStatus,
        completedAt: nextSessionStatus === 'IN_PROGRESS' ? null : (session.completedAt || new Date()),
        currentIndex:
          payload.currentIndex !== undefined
            ? Math.max(0, Math.min(refreshedItems.length - 1, Number(payload.currentIndex)))
            : session.currentIndex,
        language: ['en', 'ta', 'tanglish'].includes(payload.language) ? payload.language : session.language,
        transcript: nextTranscript,
      },
      include: SESSION_INCLUDE,
    });

    await createAuditLog(
      {
        userId,
        action: 'UPDATE',
        module: 'PICKING',
        entityType: 'PICKING_SESSION',
        entityId: session.id,
        summary: `Marked ${item.productName} as ${nextStatus} on ${session.invoiceNumber}`,
        ipAddress,
      },
      tx
    );

    return formatPickingSession(updated);
  });
}

async function updatePickingSessionState(sessionId, payload) {
  const session = await prisma.pickingSession.findUnique({
    where: { id: Number(sessionId) },
    include: { items: true },
  });
  if (!session) throw new AppError('Picking session not found.', 404);

  let nextTranscript = Array.isArray(session.transcript) ? session.transcript : [];
  if (Array.isArray(payload.transcript)) {
    nextTranscript = payload.transcript.slice(-80);
  } else if (Array.isArray(payload.transcriptEntries) && payload.transcriptEntries.length > 0) {
    nextTranscript = [...nextTranscript, ...payload.transcriptEntries].slice(-80);
  } else if (payload.transcriptEntry) {
    nextTranscript = [...nextTranscript, payload.transcriptEntry].slice(-80);
  }

  const updated = await prisma.pickingSession.update({
    where: { id: session.id },
    data: {
      currentIndex:
        payload.currentIndex !== undefined
          ? Math.max(0, Math.min(Math.max(0, session.items.length - 1), Number(payload.currentIndex)))
          : session.currentIndex,
      language: ['en', 'ta', 'tanglish'].includes(payload.language) ? payload.language : session.language,
      transcript: nextTranscript,
    },
    include: SESSION_INCLUDE,
  });
  return formatPickingSession(updated);
}

module.exports = {
  createOrGetSessionForSale,
  listPickingSessions,
  getPickingSessionById,
  getPickingSessionBySaleId,
  updatePickingItem,
  updatePickingSessionState,
};
