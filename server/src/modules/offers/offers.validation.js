'use strict';
const { z } = require('zod');
const { CATEGORIES, CONDITIONS, OFFER_STATUS, DISPUTE_REASONS, DISPUTE_STATUS } = require('../../shared/utils/constants');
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

// Any distance the donor types, 1 to 500 km (decimals allowed, e.g. 7.5).
const radius = z.coerce.number({ error: 'Distance must be a number of km' }).min(1, 'Distance must be at least 1 km').max(500, 'Distance can be at most 500 km');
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

// ---- G2: hand-over
const slotBody = z
  .object({ from: z.coerce.date(), to: z.coerce.date() })
  .strict();
const collectorBody = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('VOLUNTEER'), volunteerId: objectId }).strict(),
  z.object({ kind: z.literal('STAFF'), name: z.string().trim().min(2).max(100), phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, 'Enter a valid phone number').optional() }).strict(),
]);
// Volunteer turns down an NGO pickup: a reason plus a short note the NGO reads.
const declineCollectionBody = z
  .object({
    reason: z.string().trim().min(3, 'Give a reason (at least 3 characters)').max(120),
    note: z.string().trim().min(3, 'Write a short note for the NGO (at least 3 characters)').max(300),
  })
  .strict();
// NGO: the received items were handed out. `distributed: true` is the check mark; the photo is optional.
const distributeBody = z
  .object({
    distributed: z.literal(true, { error: 'Tick the box to confirm the items were handed out' }),
    photo: photo.optional(),
    note: z.string().trim().min(3).max(300).optional(),
  })
  .strict();
const codeBody = z.object({ code: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code') }).strict();
const confirmBody = z
  .object({ receivedQty: z.number().int().min(0).max(10000), note: z.string().trim().min(3).max(300).optional() })
  .strict();
const decisionBody = z
  .object({
    action: z.enum(['EXTEND', 'CANCEL', 'GIVE_ELSEWHERE', 'FINAL_CHANCE', 'CHANGE_NGO']),
    reason: z.string().trim().min(3).max(300).optional(),
    // CHANGE_NGO only: the other NGO and its requirement for the same item
    shelterId: objectId.optional(),
    needRequestId: objectId.optional(),
  })
  .strict()
  .superRefine((b, ctx) => {
    if (b.action === 'CHANGE_NGO') {
      if (!b.shelterId) ctx.addIssue({ code: 'custom', path: ['shelterId'], message: 'Choose the NGO' });
      if (!b.needRequestId) ctx.addIssue({ code: 'custom', path: ['needRequestId'], message: 'Choose the requirement' });
    }
  });
const pickupFailedBody = z.object({ reason: z.string().trim().min(3, 'Say briefly what happened').max(300) }).strict();
const messageBody = z.object({ text: z.string().trim().min(1, 'Type a message').max(1000) }).strict();
const certificateParams = z.object({ no: z.string().regex(/^BR-[0-9A-F]{10}$/, 'Not a certificate number') });
const emptyBody = z.object({}).strict();

// ---- G3: trust
const reviewBody = z.object({ rating: z.number().int().min(1).max(5), comment: z.string().trim().max(500).optional() }).strict();
const replyBody = z.object({ text: z.string().trim().min(2).max(500) }).strict();
const reviewParams = z.object({ reviewId: objectId });
const reviewListQuery = paginationQuery.extend({ hidden: z.enum(['true', 'false']).optional() });
const disputeBody = z.object({ reason: z.enum(DISPUTE_REASONS), description: z.string().trim().min(10, 'Describe what went wrong (at least 10 characters)').max(1000) }).strict();
const disputeParams = z.object({ disputeId: objectId });
const disputeListQuery = paginationQuery.extend({ status: z.enum(DISPUTE_STATUS).optional() });
const resolveBody = z
  .object({ outcome: z.enum(['RESOLVED', 'DISMISSED']), note: z.string().trim().min(5, 'Explain the decision').max(500), correctedReceivedQty: z.number().int().min(0).max(10000).optional() })
  .strict();
const insightsQuery = z.object({ shelterId: objectId.optional() }).strict();

module.exports = {
  reviewBody, replyBody, reviewParams, reviewListQuery, disputeBody, disputeParams, disputeListQuery, resolveBody, insightsQuery, reasonBodyOnly: reasonBody,
  createBody, reasonBody, acceptBody, listQuery, photoParams, discoverQuery,
  slotBody, collectorBody, declineCollectionBody, distributeBody, codeBody, confirmBody, decisionBody, pickupFailedBody, messageBody, certificateParams, emptyBody,
};
