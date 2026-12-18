'use strict';
const eventBus = require('../../src/shared/events/eventBus');

/**
 * Remembers the listeners the app registered at startup (notifications,
 * allocation stale detection) so a test can remove only the listeners it
 * added itself.
 */
function snapshotListeners() {
  const names = Object.values(eventBus.EVENTS);
  const baseline = new Map(names.map((n) => [n, new Set(eventBus._bus.listeners(n))]));
  return function removeTestListeners() {
    for (const n of names) {
      for (const l of eventBus._bus.listeners(n)) if (!baseline.get(n).has(l)) eventBus._bus.off(n, l);
    }
  };
}

module.exports = { snapshotListeners };
