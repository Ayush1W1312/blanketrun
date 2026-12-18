'use strict';
const service = require('./auth.service');
const { ok, created } = require('../../shared/utils/response');

async function register(req, res) {
  created(res, await service.register(req.body));
}

async function login(req, res) {
  ok(res, await service.login(req.body));
}

async function me(req, res) {
  ok(res, await service.me(req.user.id));
}

module.exports = { register, login, me };
