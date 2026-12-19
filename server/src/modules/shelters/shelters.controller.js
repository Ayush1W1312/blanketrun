'use strict';
const service = require('./shelters.service');
const { ok, created } = require('../../shared/utils/response');

async function create(req, res) {
  created(res, await service.create(req.body, req.user));
}

async function list(req, res) {
  const { items, meta } = await service.list(req.query, req.user);
  ok(res, items, meta);
}

async function get(req, res) {
  ok(res, await service.getForUser(req.params.id, req.user));
}

async function update(req, res) {
  ok(res, await service.update(req.params.id, req.body, req.user));
}

async function verify(req, res) {
  ok(res, await service.verify(req.params.id, req.user.id));
}

async function reject(req, res) {
  ok(res, await service.reject(req.params.id, req.body, req.user.id));
}

module.exports = { create, list, get, update, verify, reject };
