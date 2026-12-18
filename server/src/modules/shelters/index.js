'use strict';
// Public interface of the shelters module (owner: M1, Phase 2).
// Signatures below are the agreed contract (docs/modules.md).
require('./shelter.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');
const todo = require('../../shared/utils/notImplementedFn');

module.exports = {
  router: notImplementedRouter('shelters', 'Phase 2'),
  /** (shelterId) => shelter doc | throws NOT_FOUND */
  getShelterById: todo('shelters.getShelterById', 'M1'),
  /** ({ verifiedOnly }) => lean shelters with location, peopleServed, lastDeliveryAt */
  listShelters: todo('shelters.listShelters', 'M1'),
  /** (shelterId, category, quantity, { session }) => adds to currentStock and sets lastDeliveryAt = now */
  recordShelterDelivery: todo('shelters.recordShelterDelivery', 'M1'),
};
