'use strict';
// Public interface of the bundles module (owner: M4).
// Phase 3: the allocation contract (createReservedBundles, getPendingQtyByShelter).
// Phase 4: routes (claim, QR pickup, OTP delivery) and the donor timeline.
require('./bundle.model');
require('./verificationLog.model');
require('./donationAttribution.model');
const service = require('./bundles.service');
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
  createReservedBundles: service.createReservedBundles,
  /** (category, { session }?) => total quantity per shelterId in RESERVED/ASSIGNED/PICKED_UP bundles: { [shelterId]: qty } */
  getPendingQtyByShelter: service.getPendingQtyByShelter,
  /** (runId) => bundles created by that run, with shelter names */
  listBundlesByRun: service.listByRun,
  /** (donationId) => timeline entries for the donor transparency page */
  getDonationTimeline: todo('bundles.getDonationTimeline', 'M4'),
};
