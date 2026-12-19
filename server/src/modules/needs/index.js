'use strict';
// Public interface of the needs module (owner: M1).
const router = require('./needs.routes');
const service = require('./needs.service');

module.exports = {
  router,
  /** (category, { session }?) => active needs of verified shelters with shelter data (lean) */
  listActiveNeeds: service.listActiveNeeds,
  /** (needRequestId, quantity, { session, actorId }) => fulfilledQty += quantity, status updated */
  applyNeedFulfillment: service.applyNeedFulfillment,
  /** (text) => { items: [{ category, quantityNeeded, urgency, confidence }], urgency, confidence, unparsed } */
  parseNeedMessage: service.parseNeedMessage,
  /** () => active needs summed per shelter: [{ shelterId, needed, fulfilled, count }] */
  summarizeActiveByShelter: service.summarizeActiveByShelter,
};
