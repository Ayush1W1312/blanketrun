'use strict';
const { ok } = require('../../shared/utils/response');
const service = require('./tracking.service');
const stream = require('./tracking.stream');

module.exports = {
  start: async (req, res) => ok(res, await service.start(req.user)),
  update: async (req, res) => ok(res, await service.update(req.user, req.body)),
  stop: async (req, res) => ok(res, await service.stop(req.user)),
  myLocation: async (req, res) => ok(res, await service.myLocation(req.user)),
  visible: async (req, res) => ok(res, await service.viewsFor(req.user)),
  bundle: async (req, res) => ok(res, await service.viewForBundle(req.user, req.params.bundleId)),
  stream: (req, res) => stream.open(req, res),
};
