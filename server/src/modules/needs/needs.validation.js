'use strict';
const { z } = require('zod');
const { CATEGORIES, URGENCIES, NEED_STATUS } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');
const { objectId } = require('../../shared/middleware/validate');

const createBody = z
  .object({
    category: z.enum(CATEGORIES),
    quantityNeeded: z.number().int().min(1).max(10000),
    urgency: z.enum(URGENCIES),
    note: z.string().trim().max(500).optional(),
    source: z.enum(['FORM', 'MESSAGE']).optional(),
    rawMessage: z.string().trim().max(1000).optional(),
  })
  .strict();

const updateBody = z
  .object({
    quantityNeeded: z.number().int().min(1).max(10000).optional(),
    urgency: z.enum(URGENCIES).optional(),
    note: z.string().trim().max(500).optional(),
    status: z.literal('CANCELLED').optional(),
    source: z.enum(['FORM', 'MESSAGE']).optional(),
    rawMessage: z.string().trim().max(1000).optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Provide at least one field' });

const listQuery = paginationQuery.extend({
  status: z.enum([...NEED_STATUS, 'ACTIVE']).optional(),
  category: z.enum(CATEGORIES).optional(),
  shelterId: objectId.optional(),
});

const parseBody = z.object({ text: z.string().trim().min(2, 'Type a message').max(1000) }).strict();

module.exports = { createBody, updateBody, listQuery, parseBody };
