'use strict';
const mongoose = require('mongoose');
const { ROLES } = require('../../shared/utils/constants');
const { hideFields } = require('../../shared/utils/schemas');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: Object.values(ROLES), required: true, index: true },
    phone: { type: String, trim: true, maxlength: 20 },
    shelterId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shelter', default: null },
    isAvailable: { type: Boolean, default: false }, // volunteers only
    isActive: { type: Boolean, default: true },
    isSeed: { type: Boolean, default: false },
  },
  { timestamps: true },
);

hideFields(userSchema, ['passwordHash']);

module.exports = mongoose.models.User || mongoose.model('User', userSchema);
