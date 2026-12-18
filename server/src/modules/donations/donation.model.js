'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, CONDITIONS, DONATION_STATUS } = require('../../shared/utils/constants');
const { statusHistorySchema, pointSchema, hideFields, intMin } = require('../../shared/utils/schemas');

const offeredItemSchema = new mongoose.Schema(
  {
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: intMin(1),
    condition: { type: String, enum: CONDITIONS, required: true },
  },
  { _id: false },
);

const acceptedItemSchema = new mongoose.Schema(
  {
    category: { type: String, enum: CATEGORIES, required: true },
    quantity: intMin(0),
  },
  { _id: false },
);

const donationSchema = new mongoose.Schema(
  {
    donorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    items: {
      type: [offeredItemSchema],
      validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'At least one item is required' },
    },
    pickupAddress: { type: String, trim: true, maxlength: 300 },
    pickupLocation: { type: pointSchema, default: undefined },
    status: { type: String, enum: DONATION_STATUS, default: 'PENDING', index: true },
    acceptedItems: { type: [acceptedItemSchema], default: [] },
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    verifiedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    verifiedAt: { type: Date, default: null },
    statusHistory: { type: [statusHistorySchema(DONATION_STATUS)], default: [] },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

// FIFO attribution scans verified donations oldest-first.
donationSchema.index({ status: 1, verifiedAt: 1 });
hideFields(donationSchema);

module.exports = mongoose.models.Donation || mongoose.model('Donation', donationSchema);
