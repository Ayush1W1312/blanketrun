'use strict';
const service = require('./inventory.service');
const { ok } = require('../../shared/utils/response');

async function list(req, res) {
  ok(res, await service.listStock());
}

async function ledger(req, res) {
  const { items, meta } = await service.listLedger(req.query);
  ok(res, items, meta);
}

async function adjust(req, res) {
  ok(res, await service.adjust(req.body, req.user.id));
}

module.exports = { list, ledger, adjust };
