'use strict';
const { z } = require('zod');
const { CATEGORIES, CONDITIONS, OFFER_STATUS } = require('../../shared/utils/constants');
const { objectId } = require('../../shared/middleware/validate');
const { paginationQuery } = require('../../shared/utils/response');

const latLng = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).strict();
// data URL of a JPEG/PNG/WebP, at most ~800 KB decoded (the app resizes before upload).
const photo = z.string().max(1_100_000).regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, 'Photo must be a JPEG, PNG or WebP image');

const createBody = z
  .object({
    shelterId: objectId,
    needRequestId: objectId,
    quantity: z.number().int().min(1).max(10000),
    condition: z.enum(CONDITIONS),
    description: z.string().trim().max(1000).optional(),
    photos: z.array(photo).max(3).optional(),
    dropOff: z.boolean().optional(),
    pickupArea: z.string().trim().min(2).max(120).optional(),
    pickupAddress: z.string().trim().min(5).max(300).optional(),
    pickupLocation: latLng.optional(),
    shareAddressConsent: z.boolean().optional(),
    preferredSlots: z
      .array(z.object({ from: z.coerce.date(), to: z.coerce.date() }).strict().refine((s) => s.to > s.from, 'Slot must end after it starts'))
      .max(3)
      .optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    if (!b.dropOff) {
      if (!b.pickupAddress) ctx.addIssue({ code: 'custom', path: ['pickupAddress'], message: 'Pickup address is required (or choose drop-off)' });
      if (!b.pickupLocation) ctx.addIssue({ code: 'custom', path: ['pickupLocation'], message: 'Pick the pickup point on the map' });
      if (!b.pickupArea) ctx.addIssue({ code: 'custom', path: ['pickupArea'], message: 'Area or locality is required' });
      if (b.shareAddressConsent !== true) ctx.addIssue({ code: 'custom', path: ['shareAddressConsent'], message: 'Allow sharing the address with the NGO after it accepts' });
    }
  });

const reasonBody = z.object({ reason: z.string().trim().min(3, 'Give a short reason').max(300) }).strict();
const acceptBody = z.object({ note: z.string().trim().max(300).optional() }).strict();

const statusList = z
  .string()
  .transform((s) => s.split(',').map((x) => x.trim()).filter(Boolean))
  .pipe(z.array(z.enum(OFFER_STATUS)).max(OFFER_STATUS.length));

const listQuery = paginationQuery.extend({ status: statusList.optional() });
const photoParams = z.object({ id: objectId, photoId: objectId });

const radius = z.coerce.number().refine((n) => [5, 10, 25, 50].includes(n), 'Radius must be 5, 10, 25 or 50 km');
const discoverQuery = z
  .object({
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radiusKm: radius.optional(),
    city: z.string().trim().min(2).max(80).optional(),
    category: z.enum(CATEGORIES).optional(),
    condition: z.enum(CONDITIONS).optional(),
  })
  .strict()
  .refine((q) => (q.lat === undefined) === (q.lng === undefined), 'Send both lat and lng');

module.exports = { createBody, reasonBody, acceptBody, listQuery, photoParams, discoverQuery };
