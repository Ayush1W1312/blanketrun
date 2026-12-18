'use strict';
// Public interface of the allocation module (owner: M3, Phase 3).
// Stale detection subscribes to need.updated / inventory.changed / bundle.* events.
require('./allocationRun.model');
require('./weatherCache.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');
const todo = require('../../shared/utils/notImplementedFn');

module.exports = {
  router: notImplementedRouter('allocation', 'Phase 3'),
  /** (category, { session }) => marks every DRAFT run of that category STALE */
  markRunsStale: todo('allocation.markRunsStale', 'M3'),
};
