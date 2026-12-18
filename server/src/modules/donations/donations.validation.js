'use strict';
const { z } = require('zod');
const { CATEGORIES, CONDITIONS, DONATION_STATUS } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');

const item = z
  .object({
    category: z.enum(CATEGORIES),
    quantity: z.number().int().min(1).max(10000),
    condition: z.enum(CONDITIONS),
  })
  .strict();

const createBody = z
  .object({
    items: z.array(item).min(1, 'Add at least one item').max(20),
    pickupAddress: z.string().trim().max(300).optional(),
    pickupLocation: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict().optional(),
  })
  .strict();

const verifyBody = z
  .object({
    acceptedItems: z
      .array(z.object({ category: z.enum(CATEGORIES), quantity: z.number().int().min(0).max(10000) }).strict())
      .min(1)
      .refine((arr) => new Set(arr.map((i) => i.category)).size === arr.length, 'Each category may appear only once')
      .refine((arr) => arr.some((i) => i.quantity > 0), 'Accept at least one item, or reject the donation instead'),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const rejectBody = z.object({ reason: z.string().trim().min(3, 'Give a reason').max(500) }).strict();

const listQuery = paginationQuery.extend({ status: z.enum(DONATION_STATUS).optional() });

module.exports = { createBody, verifyBody, rejectBody, listQuery };
