'use strict';
const { z } = require('zod');
const { ROLES } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');
const { phone } = require('../../shared/middleware/validate');

const updateMeBody = z
  .object({
    name: z.string().trim().min(2).max(80).optional(),
    phone: phone.optional(),
  })
  .strict()
  .refine((b) => Object.keys(b).length > 0, { message: 'Provide at least one field to update' });

const availabilityBody = z.object({ isAvailable: z.boolean() }).strict();

const listQuery = paginationQuery.extend({ role: z.enum(Object.values(ROLES)).optional() });

module.exports = { updateMeBody, availabilityBody, listQuery };
