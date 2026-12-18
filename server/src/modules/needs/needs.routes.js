'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate, idParams } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./needs.controller');
const v = require('./needs.validation');

const router = express.Router();
router.use(auth);

router.post('/parse', requireRole('SHELTER'), validate({ body: v.parseBody }), asyncHandler(controller.parse));
router.post('/', requireRole('SHELTER'), validate({ body: v.createBody }), asyncHandler(controller.create));
router.patch('/:id', requireRole('SHELTER'), validate({ params: idParams, body: v.updateBody }), asyncHandler(controller.update));
router.get('/', requireRole('ADMIN', 'SHELTER'), validate({ query: v.listQuery }), asyncHandler(controller.list));

module.exports = router;
