'use strict';
// Public interface of the analytics module (owner: M2, Phase 5). Read-only aggregations.
const notImplementedRouter = require('../../shared/middleware/notImplemented');

module.exports = {
  router: notImplementedRouter('analytics', 'Phase 5'),
  /** Mounted at /api/public: aggregate totals only, no personal data. */
  publicRouter: notImplementedRouter('public impact', 'Phase 5'),
};
