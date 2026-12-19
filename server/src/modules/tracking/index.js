'use strict';
// Public interface of the tracking module: live volunteer location while a bundle is in transit.
require('./tracking.model');
const router = require('./tracking.routes');
const { registerSubscribers } = require('./tracking.subscribers');

module.exports = {
  router,
  /** Called once at startup (app.js). Idempotent. */
  registerSubscribers,
};
