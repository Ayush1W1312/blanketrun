'use strict';
// Public interface of the inventory module (owner: M1).
// Every movement is an atomic conditional update plus a ledger entry in the
// caller's session. Callers emit `inventory.changed` (emitChanged) after commit.
const router = require('./inventory.routes');
const service = require('./inventory.service');

module.exports = {
  router,
  /** (category, { session }?) => { category, available, reserved, distributed } */
  getStock: service.getStock,
  /** () => stock rows for every category */
  listStock: service.listStock,
  /** (category, qty, { session, refId, actorId, note }) => available += qty; ledger DONATION_IN */
  receiveDonationStock: service.receiveDonationStock,
  /** (category, qty, { session, refType, refId, actorId, note }) => available -= qty, reserved += qty; 409 INSUFFICIENT_STOCK */
  reserveStock: service.reserveStock,
  /** (category, qty, opts) => reserved -= qty, available += qty */
  releaseStock: service.releaseStock,
  /** (category, qty, opts) => reserved -= qty, distributed += qty */
  distributeStock: service.distributeStock,
  /** (category, type, quantity, refType, refId) => emits inventory.changed. Call after commit. */
  emitInventoryChanged: service.emitChanged,
};
