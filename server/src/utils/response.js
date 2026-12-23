function sendSuccess(res, data, statusCode = 200, meta = null) {
  const payload = { success: true, data };
  if (meta) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

function sendPaginated(res, items, { page, limit, total }) {
  return res.status(200).json({
    success: true,
    data: items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  });
}

function parsePagination(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const rawSize = query.size !== undefined ? query.size : query.limit;
  const limit = Math.min(50, Math.max(1, Number(rawSize) || 10));

  let sortBy = query.sortBy;
  let sortOrder = query.sortOrder;

  if (typeof query.sort === 'string' && query.sort.trim()) {
    const raw = query.sort.trim();
    if (raw.includes(':')) {
      const [field, dir] = raw.split(':');
      sortBy = field || sortBy;
      sortOrder = dir === 'asc' ? 'asc' : 'desc';
    } else if (raw.startsWith('-')) {
      sortBy = raw.slice(1);
      sortOrder = 'desc';
    } else {
      sortBy = raw;
      sortOrder = sortOrder || 'asc';
    }
  }

  return { page, limit, sortBy, sortOrder };
}

function buildSort(allowed, sortBy, sortOrder, defaultOrder = 'desc') {
  const field = allowed.includes(sortBy) ? sortBy : allowed[0];
  const order = ['asc', 'desc'].includes(sortOrder) ? sortOrder : defaultOrder;
  return { [field]: order === 'asc' ? 1 : -1 };
}

module.exports = { sendSuccess, sendPaginated, parsePagination, buildSort };
