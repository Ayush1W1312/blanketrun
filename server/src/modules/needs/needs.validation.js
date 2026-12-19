'use strict';
const { z } = require('zod');
const { CATEGORIES, CONDITIONS, URGENCIES, NEED_STATUS, REQUIREMENT_UNITS } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');
const { objectId } = require('../../shared/middleware/validate');

// Direct-offer settings shared by create and update.
const offerSettings = {
  acceptingOffers: z.boolean().optional(),
  acceptedConditions: z.array(z.enum(CONDITIONS)).min(1).max(CONDITIONS.length).refine((a) => new Set(a).size === a.length, 'No duplicates').optional(),
  deadline: z.coerce.date().nullable().optional(),
  unit: z.enum(REQUIREMENT_UNITS).optional(),
  minOfferQty: z.number().int().min(1).max(10000).optional(),
  maxPickupKm: z.number().min(1).max(500).nullable().optional(),
  dropOffAllowed: z.boolean().optional(),
};

const createBody = z
  .object({
    category: z.enum(CATEGORIES),
    quantityNeeded: z.number().int().min(1).max(10000),
    urgency: z.enum(URGENCIES),
    note: z.string().trim().max(500).optional(),
    source: z.enum(['FORM', 'MESSAGE']).optional(),
    rawMessage: z.string().trim().max(1000).optional(),
    ...offerSettings,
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
    ...offerSettings,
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
