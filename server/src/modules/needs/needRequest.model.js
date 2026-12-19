'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, CONDITIONS, URGENCIES, NEED_STATUS, NEED_SOURCE, REQUIREMENT_UNITS } = require('../../shared/utils/constants');
const { statusHistorySchema, hideFields, intMin } = require('../../shared/utils/schemas');

const needHistorySchema = statusHistorySchema(NEED_STATUS);
// Extra fields so quantity edits are recorded too (old -> new).
needHistorySchema.add({ oldQty: Number, newQty: Number, urgency: String });

const needRequestSchema = new mongoose.Schema(
  {
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
    category: { type: String, enum: CATEGORIES, required: true },
    quantityNeeded: intMin(1),
    urgency: { type: String, enum: URGENCIES, required: true },
    note: { type: String, trim: true, maxlength: 500 },
    source: { type: String, enum: NEED_SOURCE, default: 'FORM' },
    rawMessage: { type: String, maxlength: 1000 },
    status: { type: String, enum: NEED_STATUS, default: 'OPEN', index: true },
    fulfilledQty: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    // Direct donations (donor offers straight to this shelter/NGO)
    acceptingOffers: { type: Boolean, default: true },
    acceptedConditions: { type: [{ type: String, enum: CONDITIONS }], default: () => [...CONDITIONS] },
    deadline: { type: Date, default: null },
    unit: { type: String, enum: REQUIREMENT_UNITS, default: 'pieces' },
    minOfferQty: { type: Number, default: 1, min: 1, validate: Number.isInteger },
    maxPickupKm: { type: Number, default: null, min: 1 },
    dropOffAllowed: { type: Boolean, default: false },
    // Held for accepted direct offers that have not arrived yet (released on cancel, moved to fulfilledQty on receipt).
    reservedQty: { type: Number, default: 0, min: 0, validate: Number.isInteger },
    statusHistory: { type: [needHistorySchema], default: [] },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// At most one active (OPEN / PARTIALLY_FULFILLED) request per shelter per category.
needRequestSchema.index(
  { shelterId: 1, category: 1 },
  { unique: true, partialFilterExpression: { status: { $in: ['OPEN', 'PARTIALLY_FULFILLED'] } }, name: 'one_active_need_per_category' },
);
needRequestSchema.index({ category: 1, status: 1 });
hideFields(needRequestSchema);

module.exports = mongoose.models.NeedRequest || mongoose.model('NeedRequest', needRequestSchema);
