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
}

module.exports = { registerSubscribers };
