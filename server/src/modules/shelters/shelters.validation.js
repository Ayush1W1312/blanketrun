'use strict';
const { z } = require('zod');
const { URGENCIES, CATEGORIES, DONATION_AVAILABILITY, ORGANIZATION_TYPES } = require('../../shared/utils/constants');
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
    city: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(1000).optional(),
    donationAvailability: z.enum(DONATION_AVAILABILITY).optional(),
    availabilityNote: z.string().trim().max(200).optional(),
    organization: z
      .object({
        registrationNumber: z.string().trim().max(60).optional(),
        organizationType: z.enum(ORGANIZATION_TYPES).optional(),
        representativeName: z.string().trim().max(100).optional(),
        contactEmail: z.string().trim().email().max(254).optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

const rejectBody = z.object({ reason: z.string().trim().min(3).max(300) }).strict();

const updateBody = createBody.partial().strict().refine((b) => Object.keys(b).length > 0, { message: 'Provide at least one field' });

const listQuery = paginationQuery.extend({
  verified: z.enum(['true', 'false']).optional(),
});

module.exports = { createBody, updateBody, rejectBody, listQuery, latLng };
