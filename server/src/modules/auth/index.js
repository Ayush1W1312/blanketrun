'use strict';
// Public interface of the auth module (owner: M1).
const router = require('./auth.routes');
const service = require('./auth.service');

module.exports = {
  router,
  hashPassword: service.hashPassword,
  signAccessToken: service.signAccessToken,
};
