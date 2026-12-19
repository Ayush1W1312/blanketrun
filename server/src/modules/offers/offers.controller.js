'use strict';
const { ok, created } = require('../../shared/utils/response');
const service = require('./offers.service');
const discovery = require('./discovery.service');

module.exports = {
  create: async (req, res) => created(res, await service.create(req.body, req.user)),
  list: async (req, res) => {
    const { items, meta } = await service.list(req.query, req.user);
    ok(res, items, meta);
  },
  get: async (req, res) => ok(res, await service.getById(req.params.id, req.user)),
  photo: async (req, res) => {
    const { mime, data } = await service.getPhoto(req.params.id, req.params.photoId, req.user);
    res.set('Cache-Control', 'private, max-age=3600').type(mime).send(data);
  },
  accept: async (req, res) => ok(res, await service.accept(req.params.id, req.body, req.user)),
  reject: async (req, res) => ok(res, await service.reject(req.params.id, req.body, req.user)),
  cancel: async (req, res) => ok(res, await service.cancel(req.params.id, req.body, req.user)),
  cities: async (req, res) => ok(res, await discovery.cities()),
  ngos: async (req, res) => {
    const { items, meta } = await discovery.ngos(req.query);
    ok(res, items, meta);
  },
  ngo: async (req, res) => {
    const origin = req.query.lat !== undefined && req.query.lng !== undefined ? { lat: Number(req.query.lat), lng: Number(req.query.lng) } : null;
    ok(res, await discovery.ngoProfile(req.params.id, origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng) ? origin : null));
  },
};
