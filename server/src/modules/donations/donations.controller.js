'use strict';
const service = require('./donations.service');
const { ok, created } = require('../../shared/utils/response');

async function create(req, res) {
  created(res, await service.create(req.body, req.user.id));
}

async function list(req, res) {
  const { items, meta } = await service.list(req.query, req.user);
  ok(res, items, meta);
}

async function timeline(req, res) {
  ok(res, await service.timeline(req.params.id, req.user));
}

async function verify(req, res) {
  ok(res, await service.verify(req.params.id, req.body, req.user.id));
}

async function reject(req, res) {
  ok(res, await service.reject(req.params.id, req.body, req.user.id));
}

module.exports = { create, list, timeline, verify, reject };
