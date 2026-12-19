'use strict';
const mongoose = require('mongoose');

/** A donor's rating of an NGO after a completed direct donation. One per offer. Admins can hide abusive ones. */
const reviewSchema = new mongoose.Schema(
  {
    offerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Offer', required: true, unique: true },
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true },
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    comment: { type: String, trim: true, maxlength: 500 },
    reply: { type: String, trim: true, maxlength: 500 },
    repliedAt: { type: Date, default: null },
    hidden: { type: Boolean, default: false },
    hiddenReason: { type: String, trim: true, maxlength: 300 },
    hiddenBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true },
);
reviewSchema.index({ shelterId: 1, hidden: 1, createdAt: -1 });

module.exports = mongoose.models.Review || mongoose.model('Review', reviewSchema);
