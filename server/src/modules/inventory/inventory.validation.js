'use strict';
const { z } = require('zod');
const { CATEGORIES, LEDGER_TYPES } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');

const ledgerQuery = paginationQuery.extend({
  category: z.enum(CATEGORIES).optional(),
  type: z.enum(LEDGER_TYPES).optional(),
});

const adjustBody = z
  .object({
    category: z.enum(CATEGORIES),
    delta: z.number().int().refine((n) => n !== 0, 'delta cannot be 0').refine((n) => Math.abs(n) <= 100000, 'delta too large'),
    note: z.string().trim().min(3, 'A note explaining the adjustment is required').max(500),
  })
  .strict();

module.exports = { ledgerQuery, adjustBody };
