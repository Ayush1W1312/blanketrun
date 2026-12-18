'use strict';
const { z } = require('zod');
const { URGENCIES, CATEGORIES } = require('../../shared/utils/constants');
const { paginationQuery } = require('../../shared/utils/response');

const latLng = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
  })
  .strict();

const stock = z
  .object(Object.fromEntries(CATEGORIES.map((c) => [c, z.number().int().min(0).max(100000).optional()])))
  .strict();

const createBody = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().min(3).max(300),
    location: latLng,
    peopleServed: z.number().int().min(1).max(100000),
    urgency: z.enum(URGENCIES).optional(),
    currentStock: stock.optional(),
  })
  .strict();

const updateBody = createBody.partial().strict().refine((b) => Object.keys(b).length > 0, { message: 'Provide at least one field' });

const listQuery = paginationQuery.extend({
  verified: z.enum(['true', 'false']).optional(),
});

module.exports = { createBody, updateBody, listQuery, latLng };
