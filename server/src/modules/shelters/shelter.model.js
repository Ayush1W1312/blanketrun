'use strict';
const mongoose = require('mongoose');
const { URGENCIES, DONATION_AVAILABILITY, ORGANIZATION_TYPES } = require('../../shared/utils/constants');
const { pointSchema, stockByCategorySchema, hideFields, intMin } = require('../../shared/utils/schemas');

const shelterSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    adminUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    address: { type: String, required: true, trim: true, maxlength: 300 },
    location: { type: pointSchema, required: true },
    peopleServed: intMin(1),
    currentStock: { type: stockByCategorySchema, default: () => ({}) },
    urgency: { type: String, enum: URGENCIES, default: 'MEDIUM' },
    lastDeliveryAt: { type: Date, default: null },
    verified: { type: Boolean, default: false, index: true },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    // What the admin actually checked; shown next to the badge (not an audit of every distribution).
    verificationScope: { type: String, default: null },
    verificationRejectedReason: { type: String, default: null, maxlength: 300 },
    // Public NGO profile (direct donations)
    city: { type: String, trim: true, maxlength: 80, default: null, index: true },
    description: { type: String, trim: true, maxlength: 1000, default: null },
    donationAvailability: { type: String, enum: DONATION_AVAILABILITY, default: 'ACCEPTING' },
    availabilityNote: { type: String, trim: true, maxlength: 200, default: null },
    organization: {
      registrationNumber: { type: String, trim: true, maxlength: 60 },
      organizationType: { type: String, enum: ORGANIZATION_TYPES },
      representativeName: { type: String, trim: true, maxlength: 100 },
      contactEmail: { type: String, trim: true, lowercase: true, maxlength: 254 },
    },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

shelterSchema.index({ location: '2dsphere' });
hideFields(shelterSchema);

module.exports = mongoose.models.Shelter || mongoose.model('Shelter', shelterSchema);
