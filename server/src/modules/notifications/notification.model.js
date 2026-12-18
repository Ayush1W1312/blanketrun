'use strict';
const mongoose = require('mongoose');
const { hideFields } = require('../../shared/utils/schemas');

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, required: true, trim: true, maxlength: 50 }, // usually the event name
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    link: { type: String, trim: true, maxlength: 200 }, // client route, e.g. /donor/donations/:id
    read: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });
hideFields(notificationSchema);

module.exports = mongoose.models.Notification || mongoose.model('Notification', notificationSchema);
