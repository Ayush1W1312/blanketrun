'use strict';
// Public interface of the analytics module (owner: M2). Read-only aggregations.
const { router, publicRouter } = require('./analytics.routes');

module.exports = {
  router,
  /** Mounted at /api/public: aggregate totals only, no personal data. */
  publicRouter,
};
