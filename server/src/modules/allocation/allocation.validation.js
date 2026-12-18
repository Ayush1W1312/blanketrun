'use strict';
const { z } = require('zod');
const { CATEGORIES, ALLOCATION_STATUS } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');
const { objectId } = require('../../shared/middleware/validate');

const categoryQuery = z.object({ category: z.enum(CATEGORIES) });
const generateBody = z.object({ category: z.enum(CATEGORIES) }).strict();

const listQuery = paginationQuery.extend({
  category: z.enum(CATEGORIES).optional(),
  status: z.enum(ALLOCATION_STATUS).optional(),
});

const linesBody = z
  .object({
    lines: z
      .array(z.object({ shelterId: objectId, finalQty: z.number().int().min(0).max(100000) }).strict())
      .min(1, 'Provide at least one line'),
  })
  .strict()
  .refine((b) => new Set(b.lines.map((l) => l.shelterId)).size === b.lines.length, { message: 'Each shelter can appear only once' });

module.exports = { categoryQuery, generateBody, listQuery, linesBody };
