'use strict';
// Public interface of the allocation module (owner: M3).
// Stale detection subscribes to need.updated / inventory.changed / bundle.cancelled / bundle.confirmed.
require('./allocationRun.model');
require('./weatherCache.model');
const router = require('./allocation.routes');
const service = require('./allocation.service');

module.exports = {
  router,
  /** (category, { session, note }?) => marks every DRAFT run of that category STALE; returns count */
  markRunsStale: service.markRunsStale,
  /** () => subscribes stale detection to the event bus (idempotent). Called once by app.js */
  registerSubscribers: service.registerSubscribers,
};
