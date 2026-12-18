'use strict';
const express = require('express');
const ApiError = require('../utils/ApiError');
const codes = require('../utils/codes');

/**
 * Router placeholder for a module that is not built yet. It returns an honest
 * 501 error (never a fake success). Replace it with the real router in the
 * module's index.js when the module is implemented.
 */
function notImplementedRouter(moduleName, phase) {
  const router = express.Router();
  router.use((req, res, next) =>
    next(new ApiError(501, codes.NOT_IMPLEMENTED, `The ${moduleName} module is not implemented yet (planned for ${phase}).`)),
  );
  return router;
}

module.exports = notImplementedRouter;
