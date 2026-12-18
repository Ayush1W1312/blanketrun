'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, BUNDLE_STATUS } = require('../../shared/utils/constants');
const { statusHistorySchema, hideFields, intMin } = require('../../shared/utils/schemas');

const bundleSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true }, // e.g. BR-7K2Q
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: intMin(1),
    allocationRunId: { type: mongoose.Schema.Types.ObjectId, ref: 'AllocationRun', default: null, index: true },
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true, index: true },
    needRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'NeedRequest', default: null },
    volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    status: { type: String, enum: BUNDLE_STATUS, default: 'RESERVED', index: true },
    // Secrets: never returned by the API.
    qrNonce: { type: String, required: true, select: false },
    deliveryOtpHash: { type: String, default: null, select: false },
    deliveryOtpExpiresAt: { type: Date, default: null },
    otpAttempts: { type: Number, default: 0, min: 0 },
    otpLocked: { type: Boolean, default: false },
    pickedUpAt: { type: Date, default: null },
    confirmedAt: { type: Date, default: null },
    statusHistory: { type: [statusHistorySchema(BUNDLE_STATUS)], default: [] },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

bundleSchema.index({ status: 1, volunteerId: 1 });
bundleSchema.index({ status: 1, confirmedAt: -1 });
hideFields(bundleSchema, ['qrNonce', 'deliveryOtpHash']);

module.exports = mongoose.models.Bundle || mongoose.model('Bundle', bundleSchema);
