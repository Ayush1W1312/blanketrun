'use strict';
const mongoose = require('mongoose');
const { URGENCIES } = require('../../shared/utils/constants');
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
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

shelterSchema.index({ location: '2dsphere' });
hideFields(shelterSchema);

module.exports = mongoose.models.Shelter || mongoose.model('Shelter', shelterSchema);
