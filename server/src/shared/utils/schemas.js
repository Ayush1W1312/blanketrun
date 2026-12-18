'use strict';
// Reusable Mongoose sub-schemas and helpers shared by every module's models.
const mongoose = require('mongoose');
const { CATEGORIES } = require('./constants');

/** Appended on every status change: [{ status, at, by, note }]. */
function statusHistorySchema(statusEnum) {
  return new mongoose.Schema(
    {
      status: { type: String, enum: statusEnum, required: true },
      at: { type: Date, default: Date.now },
      by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      note: { type: String, trim: true, maxlength: 500 },
    },
    { _id: false },
  );
}

/** GeoJSON point. Coordinates are [lng, lat]. */
const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point', required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (v) => Array.isArray(v) && v.length === 2 && v[0] >= -180 && v[0] <= 180 && v[1] >= -90 && v[1] <= 90,
        message: 'coordinates must be [lng, lat]',
      },
    },
  },
  { _id: false },
);

/** { BLANKET, JACKET, SWEATER, CAP_GLOVES } with non-negative integer counts. */
const stockByCategorySchema = new mongoose.Schema(
  Object.fromEntries(
    CATEGORIES.map((c) => [c, { type: Number, default: 0, min: 0, validate: Number.isInteger }]),
  ),
  { _id: false },
);

/** Removes internal/secret fields whenever a document is serialized to JSON. */
function hideFields(schema, fields = []) {
  schema.set('toJSON', {
    virtuals: false,
    versionKey: false,
    transform: (doc, ret) => {
      for (const f of fields) delete ret[f];
      return ret;
    },
  });
}

const intMin = (min) => ({
  type: Number,
  required: true,
  min,
  validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
});

module.exports = { statusHistorySchema, pointSchema, stockByCategorySchema, hideFields, intMin };
