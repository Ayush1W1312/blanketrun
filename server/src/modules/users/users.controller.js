'use strict';
const service = require('./users.service');
const { ok } = require('../../shared/utils/response');

async function updateMe(req, res) {
  ok(res, await service.updateMe(req.user.id, req.body));
}

async function setAvailability(req, res) {
  ok(res, await service.setAvailability(req.user.id, req.body.isAvailable));
}

async function list(req, res) {
  const { items, meta } = await service.listUsers(req.query);
  ok(res, items, meta);
}

module.exports = { updateMe, setAvailability, list };
