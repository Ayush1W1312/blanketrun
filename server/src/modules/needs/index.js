'use strict';
// Public interface of the needs module (owner: M1, Phase 2).
require('./needRequest.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');
const todo = require('../../shared/utils/notImplementedFn');

module.exports = {
  router: notImplementedRouter('needs', 'Phase 2'),
  /** (category) => active needs (OPEN / PARTIALLY_FULFILLED) of verified shelters, lean */
  listActiveNeeds: todo('needs.listActiveNeeds', 'M1'),
  /** (needRequestId, quantity, { session, actorId }) => fulfilledQty += quantity, status updated */
  applyNeedFulfillment: todo('needs.applyNeedFulfillment', 'M1'),
  /** (text) => { items: [{ category, quantityNeeded, urgency }], confidence, unparsed } */
  parseNeedMessage: todo('needs.parseNeedMessage', 'M1'),
};
