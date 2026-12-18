'use strict';
// Public interface of the bundles module (owner: M4, Phase 4).
require('./bundle.model');
require('./verificationLog.model');
require('./donationAttribution.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');
const todo = require('../../shared/utils/notImplementedFn');

module.exports = {
  router: notImplementedRouter('bundles', 'Phase 4'),
  /**
   * ({ run, lines: [{ shelterId, needRequestId, finalQty }], session, actorId })
   * => creates one RESERVED bundle per line with finalQty > 0 (unique code,
   * qrNonce) plus FIFO DonationAttribution rows. Called by allocation approve
   * inside its transaction. Returns { bundles: [{ bundleId, code, shelterId, quantity }], donorIds }.
   */
  createReservedBundles: todo('bundles.createReservedBundles', 'M4'),
  /** (category) => total quantity per shelterId in RESERVED/ASSIGNED/PICKED_UP bundles: { [shelterId]: qty } */
  getPendingQtyByShelter: todo('bundles.getPendingQtyByShelter', 'M4'),
  /** (donationId) => timeline entries for the donor transparency page */
  getDonationTimeline: todo('bundles.getDonationTimeline', 'M4'),
};
