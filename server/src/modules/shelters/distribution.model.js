'use strict';
const mongoose = require('mongoose');
const { CATEGORIES } = require('../../shared/utils/constants');

/**
 * What a shelter/NGO says it handed out to people. NGO-REPORTED: BlanketRun did
 * not witness it. Recording one takes the items out of the shelter's stock on hand.
 */
const distributionSchema = new mongoose.Schema(
  {
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true },
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: { type: Number, required: true, min: 1, validate: Number.isInteger },
    distributedOn: { type: Date, required: true },
    beneficiaries: { type: Number, min: 1, default: null },
    area: { type: String, trim: true, maxlength: 120 },
    note: { type: String, trim: true, maxlength: 500 },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    source: { type: String, enum: ['NGO_REPORTED'], default: 'NGO_REPORTED' },
  },
  { timestamps: true },
);
distributionSchema.index({ shelterId: 1, distributedOn: -1 });

module.exports = mongoose.models.Distribution || mongoose.model('Distribution', distributionSchema);
