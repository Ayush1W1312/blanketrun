'use strict';
const mongoose = require('mongoose');
const { hideFields } = require('../../shared/utils/schemas');

// Item photos for an offer. Stored in MongoDB (no paid object storage) and only
// served to the donor, the receiving NGO and admins.
const offerPhotoSchema = new mongoose.Schema(
  {
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true, index: true },
    mime: { type: String, enum: ['image/jpeg', 'image/png', 'image/webp'], required: true },
    data: { type: Buffer, required: true, select: false },
    bytes: { type: Number, required: true, max: 800 * 1024 },
  },
  { timestamps: true },
);
hideFields(offerPhotoSchema, ['data']);

module.exports = mongoose.models.OfferPhoto || mongoose.model('OfferPhoto', offerPhotoSchema);
