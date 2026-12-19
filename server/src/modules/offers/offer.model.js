'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, CONDITIONS, OFFER_STATUS, OFFER_OPEN_STATUS } = require('../../shared/utils/constants');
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
hideFields(offerSchema);

module.exports = mongoose.models.Offer || mongoose.model('Offer', offerSchema);
