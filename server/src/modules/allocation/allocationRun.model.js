'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, ALLOCATION_STATUS, WEATHER_SOURCES } = require('../../shared/utils/constants');
const { statusHistorySchema, hideFields } = require('../../shared/utils/schemas');

const nonNegInt = { type: Number, required: true, min: 0, validate: Number.isInteger };

const lineSchema = new mongoose.Schema(
  {
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', required: true },
    needRequestId: { type: mongoose.Schema.Types.ObjectId, ref: 'NeedRequest', required: true },
    unmet: nonNegInt,
    scores: {
      S: { type: Number, required: true },
      P: { type: Number, required: true },
      U: { type: Number, required: true },
      T: { type: Number, required: true },
      weatherBoost: { type: Number, default: 0 },
    },
    priority: { type: Number, required: true },
    priorityLabel: { type: String, enum: ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] },
    rank: { type: Number },
    suggestedQty: nonNegInt,
    finalQty: nonNegInt,
    explanation: { type: String, required: true },
    minTempC: { type: Number, default: null },
  },
  { _id: false },
);

const allocationRunSchema = new mongoose.Schema(
  {
    category: { type: String, enum: CATEGORIES, required: true },
    stockAtRun: nonNegInt,
    status: { type: String, enum: ALLOCATION_STATUS, default: 'DRAFT' },
    weather: {
      applied: { type: Boolean, default: false },
      source: { type: String, enum: WEATHER_SOURCES, default: 'off' },
    },
    lines: { type: [lineSchema], default: [] },
    generatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    approvedAt: { type: Date, default: null },
    inputsHash: { type: String, required: true },
    statusHistory: { type: [statusHistorySchema(ALLOCATION_STATUS)], default: [] },
  },
  { timestamps: true },
);

allocationRunSchema.index({ category: 1, status: 1 });
allocationRunSchema.index({ createdAt: -1 });
hideFields(allocationRunSchema);

module.exports = mongoose.models.AllocationRun || mongoose.model('AllocationRun', allocationRunSchema);
