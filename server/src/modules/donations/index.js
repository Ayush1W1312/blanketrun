'use strict';
// Public interface of the donations module (owner: M1, Phase 2).
require('./donation.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');
const todo = require('../../shared/utils/notImplementedFn');

module.exports = {
  router: notImplementedRouter('donations', 'Phase 2'),
  /**
   * (category, { session }) => verified donations of that category, oldest
   * verifiedAt first: [{ donationId, donorId, acceptedQty }]. Used by
   * bundles.createReservedBundles for FIFO attribution.
   */
  listVerifiedForAttribution: todo('donations.listVerifiedForAttribution', 'M1'),
};
