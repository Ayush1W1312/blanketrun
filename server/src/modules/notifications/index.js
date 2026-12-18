'use strict';
// Public interface of the notifications module (owner: M4, Phase 4).
// It subscribes to eventBus events; other modules never write notifications directly.
require('./notification.model');
const notImplementedRouter = require('../../shared/middleware/notImplemented');

module.exports = {
  router: notImplementedRouter('notifications', 'Phase 4'),
  /** Called once at startup to attach event subscribers. No subscribers until Phase 4. */
  registerSubscribers: () => {},
};
