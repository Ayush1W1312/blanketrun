'use strict';
const mongoose = require('mongoose');
const { pointSchema, hideFields } = require('../../shared/utils/schemas');

/**
 * Latest shared location of one volunteer for one bundle they are carrying.
 * Only the newest position is kept (no GPS history). Rows are deleted when the
 * bundle is confirmed or cancelled, coordinates are removed when sharing stops,
 * and anything untouched for 24 hours expires automatically (TTL index).
 */
const trackingSchema = new mongoose.Schema(
  {
    volunteerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // A bundle id, or an offer id for an NGO pickup (direct offer).
    bundleId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    sharingEnabled: { type: Boolean, default: false },
    location: { type: pointSchema, default: undefined },
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    accuracy: { type: Number, min: 0, default: null }, // metres, as reported by the device
    lastUpdatedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

trackingSchema.index({ volunteerId: 1, bundleId: 1 }, { unique: true });
trackingSchema.index({ location: '2dsphere' });
trackingSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });
hideFields(trackingSchema);

module.exports = mongoose.models.Tracking || mongoose.model('Tracking', trackingSchema);
