'use strict';
const mongoose = require('mongoose');

/** In-app messages on one offer between the donor, the NGO and the assigned volunteer. No phone numbers needed. */
const offerMessageSchema = new mongoose.Schema(
  {
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    role: { type: String, enum: ['DONOR', 'SHELTER', 'VOLUNTEER', 'ADMIN'], required: true },
    text: { type: String, trim: true, required: true, maxlength: 1000 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
offerMessageSchema.index({ offerId: 1, createdAt: 1 });

module.exports = mongoose.models.OfferMessage || mongoose.model('OfferMessage', offerMessageSchema);
