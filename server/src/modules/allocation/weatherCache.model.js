'use strict';
const mongoose = require('mongoose');
const { hideFields } = require('../../shared/utils/schemas');

// key = rounded "lat,lng" (2 decimals). Entries older than 1 hour are refetched.
const weatherCacheSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    minTemp3d: { type: Number, required: true },
    fetchedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false },
);

hideFields(weatherCacheSchema);

module.exports = mongoose.models.WeatherCache || mongoose.model('WeatherCache', weatherCacheSchema);
