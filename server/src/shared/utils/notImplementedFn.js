'use strict';
const ApiError = require('./ApiError');
const codes = require('./codes');

/**
 * Placeholder for an integration function whose signature is agreed (see
 * docs/modules.md) but whose owner has not implemented it yet. Calling it
 * fails loudly with 501 instead of pretending to succeed.
 */
module.exports = function notImplementedFn(name, owner) {
  return async () => {
    throw new ApiError(501, codes.NOT_IMPLEMENTED, `${name} is not implemented yet (owner: ${owner}).`);
  };
};
