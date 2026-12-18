'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate, idParams } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./donations.controller');
const v = require('./donations.validation');

const router = express.Router();
router.use(auth);

router.post('/', requireRole('DONOR'), validate({ body: v.createBody }), asyncHandler(controller.create));
router.get('/', requireRole('DONOR', 'ADMIN'), validate({ query: v.listQuery }), asyncHandler(controller.list));
router.get('/:id/timeline', requireRole('DONOR', 'ADMIN'), validate({ params: idParams }), asyncHandler(controller.timeline));
router.post('/:id/verify', requireRole('ADMIN'), validate({ params: idParams, body: v.verifyBody }), asyncHandler(controller.verify));
router.post('/:id/reject', requireRole('ADMIN'), validate({ params: idParams, body: v.rejectBody }), asyncHandler(controller.reject));

module.exports = router;
