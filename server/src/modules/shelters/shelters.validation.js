'use strict';
const { z } = require('zod');
const { URGENCIES, CATEGORIES, DONATION_AVAILABILITY, ORGANIZATION_TYPES, DOCUMENT_KINDS } = require('../../shared/utils/constants');
const { objectId } = require('../../shared/middleware/validate');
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

// G3: NGO records
const distributionBody = z
  .object({
    category: z.enum(CATEGORIES),
    quantity: z.number().int().min(1).max(10000),
    distributedOn: z.coerce.date(),
    beneficiaries: z.number().int().min(1).max(100000).optional(),
    area: z.string().trim().min(2).max(120).optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();
const documentBody = z
  .object({
    kind: z.enum(DOCUMENT_KINDS),
    filename: z.string().trim().min(1).max(120).regex(/^[^\\/:*?"<>|]+$/, 'Use a plain file name'),
    file: z.string().max(2_900_000).regex(/^data:(application\/pdf|image\/jpeg|image\/png);base64,[A-Za-z0-9+/=]+$/, 'Upload a PDF, JPEG or PNG'),
  })
  .strict();
const documentReviewBody = z.object({ status: z.enum(['ACCEPTED', 'REJECTED']), note: z.string().trim().max(300).optional() }).strict()
  .refine((b) => b.status !== 'REJECTED' || (b.note && b.note.length >= 3), { message: 'Say why the document was rejected', path: ['note'] });
const docParams = z.object({ id: objectId, docId: objectId });

module.exports = { createBody, updateBody, rejectBody, listQuery, latLng, distributionBody, documentBody, documentReviewBody, docParams };
