'use strict';
const { EventEmitter } = require('events');

/**
 * In-process event bus for cross-module communication.
 * Rule: emit transactional events only AFTER the transaction commits.
 * Subscribers must not throw; errors are caught and logged so one failing
 * listener cannot break the request that emitted the event.
 */
const EVENTS = Object.freeze({
  DONATION_VERIFIED: 'donation.verified', // { donationId, donorId, acceptedItems, actorId }
  NEED_UPDATED: 'need.updated', // { needId, shelterId, category, oldQty, newQty, urgency, actorId }
  INVENTORY_CHANGED: 'inventory.changed', // { category, type, quantity, refType, refId }
  ALLOCATION_APPROVED: 'allocation.approved', // { runId, category, bundles: [{ bundleId, shelterId, quantity }], donorIds, actorId }
  BUNDLE_CLAIMED: 'bundle.claimed', // { bundleId, volunteerId, shelterId, byAdmin }
  BUNDLE_PICKED_UP: 'bundle.pickedUp', // { bundleId, volunteerId, shelterId }
  BUNDLE_CONFIRMED: 'bundle.confirmed', // { bundleId, shelterId, category, quantity, donorIds }
  BUNDLE_CANCELLED: 'bundle.cancelled', // { bundleId, shelterId, volunteerId, category, quantity, reason }
  OFFER_CREATED: 'offer.created', // { offerId, donorId, shelterId, ngoUserId, category, quantity }
  OFFER_ACCEPTED: 'offer.accepted', // { offerId, donorId, shelterId, shelterName, category, quantity, reservedQty }
  OFFER_REJECTED: 'offer.rejected', // { offerId, donorId, shelterName, category, reason }
  OFFER_CANCELLED: 'offer.cancelled', // { offerId, donorId, ngoUserId, shelterName, category, by, reason }
});

const bus = new EventEmitter();
bus.setMaxListeners(50);

/** Subscribe with automatic error isolation (sync or async handlers). */
function on(event, handler) {
  if (!Object.values(EVENTS).includes(event)) throw new Error(`Unknown event: ${event}`);
  bus.on(event, (payload) => {
    Promise.resolve()
      .then(() => handler(payload))
      .catch((err) => {
        // eslint-disable-next-line no-console
        console.error(`[eventBus] listener for "${event}" failed:`, err);
      });
  });
}

function emit(event, payload) {
  if (!Object.values(EVENTS).includes(event)) throw new Error(`Unknown event: ${event}`);
  bus.emit(event, payload);
}

module.exports = { EVENTS, on, emit, _bus: bus };
