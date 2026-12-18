'use strict';
// Public interface of the donations module (owner: M1).
const router = require('./donations.routes');
const service = require('./donations.service');

module.exports = {
  router,
  /**
   * (category, { session }) => verified donations of that category, oldest
   * verifiedAt first: [{ donationId, donorId, acceptedQty }]. Used by
   * bundles.createReservedBundles for FIFO attribution.
   */
  listVerifiedForAttribution: service.listVerifiedForAttribution,
  /** (donationIds) => distinct donor ids (strings) */
  getDonorIds: service.getDonorIds,
};
