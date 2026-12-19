'use strict';
// Public interface of the shelters module (owner: M1).
const router = require('./shelters.routes');
const service = require('./shelters.service');

module.exports = {
  router,
  /** (shelterId) => shelter doc | throws 404 */
  getShelterById: service.getById,
  /** ({ verifiedOnly, ids }) => lean shelters with location, peopleServed, lastDeliveryAt */
  listShelters: service.listShelters,
  /** (shelterId, category, quantity, { session }) => currentStock += qty, lastDeliveryAt = now */
  recordShelterDelivery: service.recordShelterDelivery,
  /** () => { verified, pending } */
  countByVerified: service.countByVerified,
};
