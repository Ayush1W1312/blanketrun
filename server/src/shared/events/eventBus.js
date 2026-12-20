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
  OFFER_SCHEDULED: 'offer.scheduled', // { offerId, donorId, shelterName, category, from, to, dropOff }
  OFFER_COLLECTOR_ASSIGNED: 'offer.collectorAssigned', // { offerId, donorId, shelterName, category, collectorName, volunteerId }
  OFFER_COLLECTOR_ACCEPTED: 'offer.collectorAccepted', // { offerId, donorId, ngoUserId, shelterName, category, collectorName, volunteerId }
  OFFER_COLLECTOR_DECLINED: 'offer.collectorDeclined', // { offerId, donorId, ngoUserId, shelterName, category, collectorName, volunteerId, reason, note }
  OFFER_COLLECTED: 'offer.collected', // { offerId, donorId, ngoUserId, shelterName, category }
  OFFER_DISTRIBUTED: 'offer.distributed', // { offerId, donorId, shelterName, category, quantity }
  OFFER_COMPLETED: 'offer.completed', // { offerId, donorId, shelterName, category, receivedQty, quantity, certificateNo }
  OFFER_EXTENDED: 'offer.extended', // { offerId, donorId, ngoUserId, by, windowEndsAt }
  OFFER_ACTION_REQUIRED: 'offer.actionRequired', // { offerId, donorId, ngoUserId, shelterName, category, decisionDueAt }
  OFFER_EXPIRED: 'offer.expired', // { offerId, donorId, ngoUserId, shelterName, category }
  REVIEW_CREATED: 'review.created', // { reviewId, offerId, ngoUserId, rating }
  DISPUTE_OPENED: 'dispute.opened', // { disputeId, offerId, role, otherUserId, reason }
  DISPUTE_RESOLVED: 'dispute.resolved', // { disputeId, offerId, donorId, ngoUserId, outcome, note }
  DOCUMENT_UPLOADED: 'document.uploaded', // { shelterId, shelterName, kind }
  DOCUMENT_REVIEWED: 'document.reviewed', // { shelterId, ngoUserId, kind, status, note }
  OFFER_MESSAGE: 'offer.message', // { offerId, fromUserId, recipients: [{ userId, link }], fromLabel }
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
