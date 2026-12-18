'use strict';
// Public interface of the inventory module (owner: M1, Phase 2).
// Every function writes a ledger entry and uses an atomic conditional update.
// Callers pass { session } when inside a transaction and emit events after commit.
require('./inventory.model');
require('./ledger.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');
const todo = require('../../shared/utils/notImplementedFn');

module.exports = {
  router: notImplementedRouter('inventory', 'Phase 2'),
  /** (category) => { category, available, reserved, distributed } */
  getStock: todo('inventory.getStock', 'M1'),
  /** (category, qty, { session, refType, refId, actorId, note }) => available -= qty, reserved += qty; throws 409 INSUFFICIENT_STOCK */
  reserveStock: todo('inventory.reserveStock', 'M1'),
  /** (category, qty, { session, refType, refId, actorId, note }) => reserved -= qty, available += qty */
  releaseStock: todo('inventory.releaseStock', 'M1'),
  /** (category, qty, { session, refType, refId, actorId, note }) => reserved -= qty, distributed += qty */
  distributeStock: todo('inventory.distributeStock', 'M1'),
};
