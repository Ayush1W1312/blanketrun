'use strict';
const mongoose = require('mongoose');
const { CATEGORIES, LEDGER_TYPES, LEDGER_REF_TYPES } = require('../../shared/utils/constants');
const { hideFields } = require('../../shared/utils/schemas');

// Append-only audit trail: one entry per inventory movement. Never update or delete.
const ledgerSchema = new mongoose.Schema(
  {
    category: { type: String, enum: CATEGORIES, required: true, index: true },
    type: { type: String, enum: LEDGER_TYPES, required: true },
    // Signed for ADJUST (can be negative); positive for all other types.
    quantity: { type: Number, required: true, validate: Number.isInteger },
    refType: { type: String, enum: LEDGER_REF_TYPES, required: true },
    refId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    actorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

ledgerSchema.index({ createdAt: -1 });

// Append-only guard. The seed script and tests reset data by dropping the
// database, which does not go through these hooks.
for (const op of ['updateOne', 'updateMany', 'findOneAndUpdate', 'deleteOne', 'deleteMany', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne']) {
  ledgerSchema.pre(op, function blockMutation() {
    throw new Error('InventoryLedger is append-only');
  });
}

hideFields(ledgerSchema);

module.exports = mongoose.models.InventoryLedger || mongoose.model('InventoryLedger', ledgerSchema);
