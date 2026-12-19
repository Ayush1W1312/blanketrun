'use strict';
// Public interface of the bundles module (owner: M4).
require('./bundle.model');
require('./verificationLog.model');
require('./donationAttribution.model');
const router = require('./bundles.routes');
const service = require('./bundles.service');

module.exports = {
  router,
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
  /** (donationId) => timeline entries for the donor transparency page, oldest first */
  getDonationTimeline: service.getDonationTimeline,
  /** () => counts per bundle status */
  countBundlesByStatus: service.countByStatus,
  /** () => confirmed { items, deliveries, shelters, byCategory } */
  deliveredTotals: service.deliveredTotals,
  /** ({ days, timezone, now }) => [{ date, quantity, deliveries }] zero-filled, oldest first */
  deliveryTrend: service.deliveryTrend,
  /** () => { [shelterId]: qty } on the way, all categories */
  pendingQtyByShelterAll: service.pendingQtyByShelterAll,
  /** ({ volunteerId } | { shelterId } | { donationIds } | { all: true }) => ASSIGNED/PICKED_UP bundles with shelter + volunteer name */
  listActiveDeliveries: service.listActiveDeliveries,
};
