'use strict';
const mongoose = require('mongoose');
const { CATEGORIES } = require('../../shared/utils/constants');
const { hideFields, intMin } = require('../../shared/utils/schemas');

// Links verified donation quantities to bundles (FIFO) so donors can see
// where their items went. A donation can be split across many bundles.
const donationAttributionSchema = new mongoose.Schema(
  {
    donationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Donation', required: true, index: true },
    bundleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bundle', required: true, index: true },
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: intMin(1),
  },
  { timestamps: true },
);

donationAttributionSchema.index({ donationId: 1, category: 1 });
hideFields(donationAttributionSchema);

module.exports = mongoose.models.DonationAttribution || mongoose.model('DonationAttribution', donationAttributionSchema);
