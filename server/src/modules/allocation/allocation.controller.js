'use strict';
const service = require('./allocation.service');
const { ok, created } = require('../../shared/utils/response');

async function priority(req, res) {
  ok(res, await service.preview(req.query.category));
}

async function generate(req, res) {
  created(res, await service.generate(req.body.category, req.user.id));
}

async function list(req, res) {
  const { items, meta } = await service.list(req.query);
  ok(res, items, meta);
}

async function get(req, res) {
  ok(res, await service.getById(req.params.id));
}

async function updateLines(req, res) {
  ok(res, await service.updateLines(req.params.id, req.body, req.user.id));
}

async function approve(req, res) {
  ok(res, await service.approve(req.params.id, req.user.id));
}

async function discard(req, res) {
  ok(res, await service.discard(req.params.id, req.user.id));
}

module.exports = { priority, generate, list, get, updateLines, approve, discard };
