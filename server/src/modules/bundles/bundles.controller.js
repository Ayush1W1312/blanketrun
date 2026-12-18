'use strict';
const service = require('./bundles.service');
const { ok } = require('../../shared/utils/response');

module.exports = {
  async list(req, res) {
    const { items, meta } = await service.list(req.query, req.user);
    ok(res, items, meta);
  },
  async get(req, res) {
    ok(res, await service.getById(req.params.id, req.user));
  },
  async claim(req, res) {
    ok(res, await service.claim(req.params.id, req.user));
  },
  async assign(req, res) {
    ok(res, await service.assign(req.params.id, req.body, req.user.id));
  },
  async unassign(req, res) {
    ok(res, await service.unassign(req.params.id, req.user.id));
  },
  async cancel(req, res) {
    ok(res, await service.cancel(req.params.id, req.body, req.user.id));
  },
  async qr(req, res) {
    ok(res, await service.getQr(req.params.id));
  },
  async verifyPickup(req, res) {
    ok(res, await service.verifyPickup(req.body, req.user));
  },
  async deliveryOtp(req, res) {
    ok(res, await service.getDeliveryOtp(req.params.id, req.user));
  },
  async confirmDelivery(req, res) {
    ok(res, await service.confirmDelivery(req.params.id, req.body, req.user));
  },
};
