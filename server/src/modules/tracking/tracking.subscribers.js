'use strict';
const eventBus = require('../../shared/events/eventBus');
const service = require('./tracking.service');
const stream = require('./tracking.stream');

const { EVENTS } = eventBus;
let registered = false;

/** Ends visibility the moment a delivery is confirmed or cancelled; refreshes viewers on claim/pickup. */
function registerSubscribers() {
  if (registered) return;
  registered = true;
  const end = async ({ bundleId }) => {
    await service.endForBundle(bundleId);
    stream.refreshAll();
  };
  eventBus.on(EVENTS.BUNDLE_CONFIRMED, end);
  eventBus.on(EVENTS.BUNDLE_CANCELLED, end);
  eventBus.on(EVENTS.BUNDLE_CLAIMED, () => stream.refreshAll());
  eventBus.on(EVENTS.BUNDLE_PICKED_UP, () => stream.refreshAll());
  // NGO pickups (direct offers): rows are keyed by the offer id.
  const endOffer = async ({ offerId }) => {
    await service.endForBundle(offerId);
    stream.refreshAll();
  };
  [EVENTS.OFFER_COMPLETED, EVENTS.OFFER_CANCELLED, EVENTS.OFFER_COLLECTOR_DECLINED, EVENTS.OFFER_ACTION_REQUIRED, EVENTS.OFFER_EXPIRED].forEach((e) => eventBus.on(e, endOffer));
  [EVENTS.OFFER_COLLECTOR_ACCEPTED, EVENTS.OFFER_COLLECTOR_ASSIGNED, EVENTS.OFFER_COLLECTED].forEach((e) => eventBus.on(e, () => stream.refreshAll()));
}

module.exports = { registerSubscribers };
