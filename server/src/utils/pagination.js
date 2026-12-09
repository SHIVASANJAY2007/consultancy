function parsePagination(query = {}, defaults = {}) {
  const page = Math.max(1, parseInt(query.page, 10) || defaults.page || 1);
  const maxLimit = defaults.maxLimit || 200;
  const limit = Math.min(maxLimit, Math.max(1, parseInt(query.limit, 10) || defaults.limit || 20));
  const skip = (page - 1) * limit;
  const sortBy = query.sortBy || defaults.sortBy || 'createdAt';
  const sortOrder = query.sortOrder === 'asc' ? 'asc' : (defaults.sortOrder || 'desc');

  return { page, limit, skip, sortBy, sortOrder };
}

function buildPaginationMeta(total, page, limit) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

module.exports = {
  parsePagination,
  buildPaginationMeta,
};
