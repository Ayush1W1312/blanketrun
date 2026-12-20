'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, CONDITIONS, OFFER_STATUS, OFFER_OPEN_STATUS, OFFER_ACTION_REASONS } = require('../../shared/utils/constants');
const { pointSchema, statusHistorySchema, hideFields, intMin } = require('../../shared/utils/schemas');

const historySchema = statusHistorySchema(OFFER_STATUS);
historySchema.add({ role: String });

/**
 * A donor's offer to give items straight to one shelter/NGO against one of its
 * requirements (GiveLoop flow). An offer is never stock: the requirement only
 * changes when the NGO accepts (reservedQty) and later confirms receipt.
 */
const offerSchema = new mongoose.Schema(
  {
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
    needRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'NeedRequest', required: true, index: true },
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: intMin(1),
    condition: { type: String, enum: CONDITIONS, required: true },
    description: { type: String, trim: true, maxlength: 1000 },
    photos: [{ type: mongoose.Schema.Types.ObjectId, ref: 'OfferPhoto' }],
    dropOff: { type: Boolean, default: false }, // donor brings the items to the NGO
    // Shown to the NGO before acceptance: area only.
    pickupArea: { type: String, trim: true, maxlength: 120 },
    // Exact details: shared with the NGO only after it accepts, with the donor's consent.
    pickupAddress: { type: String, trim: true, maxlength: 300 },
    pickupLocation: { type: pointSchema, default: undefined },
    shareAddressConsent: { type: Boolean, default: false },
    preferredSlots: { type: [{ from: Date, to: Date, _id: false }], default: [] },
    distanceKm: { type: Number, default: null },
    flags: {
      belowMinimum: { type: Boolean, default: false },
      outsideRadius: { type: Boolean, default: false },
    },
    status: { type: String, enum: OFFER_STATUS, default: 'PENDING', index: true },
    reservedQty: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    decisionReason: { type: String, trim: true, maxlength: 300 },
    cancelReason: { type: String, trim: true, maxlength: 300 },
    cancelledBy: { type: String, enum: ['DONOR', 'SHELTER', 'ADMIN'], default: undefined },
    acceptedAt: { type: Date, default: null },
    windowEndsAt: { type: Date, default: null }, // collection window (3 days from acceptance)
    extensionUsed: { type: Boolean, default: false }, // one extension of the window per offer
    pickupSlot: { type: { from: Date, to: Date, _id: false }, default: undefined }, // agreed by the NGO
    collector: {
      type: {
        kind: { type: String, enum: ['VOLUNTEER', 'STAFF'] },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // platform volunteer
        name: { type: String, trim: true, maxlength: 100 },
        phone: { type: String, trim: true, maxlength: 20 }, // NGO staff only, shown to the donor
        // A volunteer must accept the pickup before it is theirs (NGO staff: set when assigned).
        acceptedAt: { type: Date, default: null },
        _id: false,
      },
      default: undefined,
    },
    // Volunteers who turned this pickup down, with the reason and their note to the NGO.
    collectorDeclines: {
      type: [
        {
          volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
          name: { type: String, trim: true, maxlength: 100 },
          reason: { type: String, trim: true, maxlength: 120, required: true },
          note: { type: String, trim: true, maxlength: 300, required: true },
          at: { type: Date, default: Date.now },
          _id: false,
        },
      ],
      default: [],
    },
    // Hand-over code: derived from (offer id, codeIssuedAt) with a server secret, never stored.
    codeIssuedAt: { type: Date, default: null },
    codeAttempts: { type: Number, default: 0 },
    codeLocked: { type: Boolean, default: false },
    collectedAt: { type: Date, default: null },
    receivedQty: { type: Number, default: null, min: 0 },
    receivedNote: { type: String, trim: true, maxlength: 300 },
    completedAt: { type: Date, default: null },
    certificateNo: { type: String, default: undefined },
    // After receipt the NGO marks the items handed out to people, with a photo (or the default
    // BlanketRun image), and the donor gets a thank-you email with that photo.
    distribution: {
      type: {
        at: { type: Date, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
        note: { type: String, trim: true, maxlength: 300 },
        photoId: { type: mongoose.Schema.Types.ObjectId, ref: 'OfferPhoto', default: null }, // null: default image
        defaultPhoto: { type: String, maxlength: 200 }, // file name in images/ chosen when no photo was added
        email: {
          status: { type: String, enum: ['SENT', 'FAILED', 'NOT_CONFIGURED'] },
          at: Date,
          error: { type: String, maxlength: 300 },
          attempts: { type: Number, default: 0 },
          _id: false,
        },
        _id: false,
      },
      default: undefined,
    },
    // Window missed: the donor decides (never moved to another NGO automatically).
    resumeStatus: { type: String, enum: OFFER_STATUS, default: undefined },
    actionRequiredAt: { type: Date, default: null },
    decisionDueAt: { type: Date, default: null },
    actionReason: { type: String, enum: OFFER_ACTION_REASONS, default: undefined },
    // Pickup attempts the collector reported as unsuccessful. At MAX_FAILED_PICKUPS the donor decides.
    failedPickupAttempts: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    finalChanceUsed: { type: Boolean, default: false }, // "give one last chance": once per offer
    // Donor moved these items to another NGO: links between the old and the new offer.
    replacedByOfferId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', default: null },
    replacesOfferId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', default: null },
    // Audit trail of escalation events and decisions: who, what, why, when.
    auditLog: {
      type: [
        {
          action: { type: String, required: true }, // PICKUP_FAILED | FINAL_CHANCE | CHANGE_NGO | CANCEL | EXTEND | GIVE_ELSEWHERE
          by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
          role: String,
          reason: { type: String, trim: true, maxlength: 300 },
          attempt: Number,
          at: { type: Date, default: Date.now },
          _id: false,
        },
      ],
      default: [],
    },
    statusHistory: { type: [historySchema], default: [] },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// One unfinished offer per donor per requirement.
offerSchema.index(
  { donorId: 1, needRequestId: 1 },
  { unique: true, partialFilterExpression: { status: { $in: [...OFFER_OPEN_STATUS] } }, name: 'one_open_offer_per_requirement' },
);
offerSchema.index({ shelterId: 1, status: 1, createdAt: -1 });
offerSchema.index({ 'collector.userId': 1, status: 1 });
offerSchema.index({ status: 1, windowEndsAt: 1 });
offerSchema.index({ certificateNo: 1 }, { unique: true, partialFilterExpression: { certificateNo: { $type: 'string' } } });
hideFields(offerSchema);

module.exports = mongoose.models.Offer || mongoose.model('Offer', offerSchema);
