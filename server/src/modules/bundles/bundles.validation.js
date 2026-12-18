'use strict';
const { z } = require('zod');
const { CATEGORIES, BUNDLE_STATUS } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');
const { objectId } = require('../../shared/middleware/validate');

// ?status=ASSIGNED,PICKED_UP
const statusList = z
  .string()
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(BUNDLE_STATUS)).min(1));

const listQuery = paginationQuery.extend({
  status: statusList.optional(),
  category: z.enum(CATEGORIES).optional(),
  open: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

const assignBody = z.object({ volunteerId: objectId }).strict();
const cancelBody = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(300) }).strict();
const pickupBody = z.object({ qrPayload: z.string().trim().min(10, 'Scan or paste the pickup code').max(2000) }).strict();
const confirmBody = z.object({ otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') }).strict();

module.exports = { listQuery, assignBody, cancelBody, pickupBody, confirmBody };
