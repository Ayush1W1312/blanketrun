'use strict';
const mongoose = require('mongoose');
const { CATEGORIES } = require('../../shared/utils/constants');
const { hideFields } = require('../../shared/utils/schemas');

const nonNegInt = {
  type: Number,
  default: 0,
  min: [0, '{PATH} cannot be negative'],
  validate: { validator: Number.isInteger, message: '{PATH} must be an integer' },
};

// One document per category. Schema `min` guards saves; every update query must
// ALSO include a condition such as { available: { $gte: qty } } because
// validators do not run on atomic $inc updates.
const inventorySchema = new mongoose.Schema(
  {
    category: { type: String, enum: CATEGORIES, required: true, unique: true },
    available: nonNegInt,
    reserved: nonNegInt,
    distributed: nonNegInt,
  },
  { timestamps: true },
);

hideFields(inventorySchema);

module.exports = mongoose.models.Inventory || mongoose.model('Inventory', inventorySchema);
