'use strict';
const { z } = require('zod');

/** Sends { success: true, data, meta? }. */
function ok(res, data, meta, status = 200) {
  const body = { success: true, data };
  if (meta) body.meta = meta;
  return res.status(status).json(body);
}

function created(res, data, meta) {
  return ok(res, data, meta, 201);
}

/** Shared zod schema for ?page=&limit= (default 20, max 100). */
const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

/** Converts validated { page, limit } into skip/limit plus a meta builder. */
function paginate({ page = 1, limit = 20 } = {}) {
  return {
    page,
    limit,
    skip: (page - 1) * limit,
    meta: (total) => ({ page, limit, total, totalPages: Math.ceil(total / limit) }),
  };
}

module.exports = { ok, created, paginationQuery, paginate };
