'use strict';
const mongoose = require('mongoose');
const { DISPUTE_REASONS, DISPUTE_STATUS } = require('../../shared/utils/constants');

/** A problem raised by the donor or the NGO on one offer; an admin resolves it (optionally correcting the received quantity). */
const disputeSchema = new mongoose.Schema(
  {
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true },
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true },
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    raisedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    raisedByRole: { type: String, enum: ['DONOR', 'SHELTER'], required: true },
    reason: { type: String, enum: DISPUTE_REASONS, required: true },
    description: { type: String, trim: true, required: true, maxlength: 1000 },
    status: { type: String, enum: DISPUTE_STATUS, default: 'OPEN' },
    resolutionNote: { type: String, trim: true, maxlength: 500 },
    correction: { type: { fromQty: Number, toQty: Number, _id: false }, default: undefined },
    resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
disputeSchema.index({ offerId: 1 }, { unique: true, partialFilterExpression: { status: 'OPEN' }, name: 'one_open_dispute_per_offer' });
disputeSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.models.Dispute || mongoose.model('Dispute', disputeSchema);
