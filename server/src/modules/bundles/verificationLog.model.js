'use strict';
const mongoose = require('mongoose');
const { VERIFICATION_TYPES } = require('../../shared/utils/constants');
const { hideFields } = require('../../shared/utils/schemas');

// Every pickup/delivery verification attempt, successful or not.
const verificationLogSchema = new mongoose.Schema(
  {
    bundleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bundle', default: null, index: true },
    type: { type: String, enum: VERIFICATION_TYPES, required: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    success: { type: Boolean, required: true },
    reason: { type: String, trim: true, maxlength: 200 }, // error code or "OK"
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

hideFields(verificationLogSchema);

module.exports = mongoose.models.VerificationLog || mongoose.model('VerificationLog', verificationLogSchema);
