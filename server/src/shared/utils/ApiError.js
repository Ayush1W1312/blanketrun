'use strict';

class ApiError extends Error {
  /**
   * @param {number} status HTTP status
   * @param {string} code machine-readable code from codes.js
   * @param {string} message human-readable message
   * @param {*} [details] optional extra info (never secrets)
   */
  constructor(status, code, message, details) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

module.exports = ApiError;
