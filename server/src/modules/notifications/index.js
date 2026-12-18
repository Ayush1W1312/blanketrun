'use strict';
// Public interface of the notifications module (owner: M4).
// It subscribes to eventBus events; other modules never write notifications directly.
require('./notification.model');
const router = require('./notifications.routes');
const { registerSubscribers } = require('./notifications.subscribers');

module.exports = {
  router,
  /** Called once at startup (app.js) to attach event subscribers. Idempotent. */
  registerSubscribers,
};
