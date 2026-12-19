'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate } = require('../../shared/middleware/validate');
const { trackingLimiter } = require('../../shared/middleware/rateLimit');
const asyncHandler = require('../../shared/utils/asyncHandler');
const c = require('./tracking.controller');
const v = require('./tracking.validation');

const router = express.Router();
router.use(auth);

const anyRole = requireRole('ADMIN', 'VOLUNTEER', 'SHELTER', 'DONOR');

router.post('/start', requireRole('VOLUNTEER'), validate({ body: v.emptyBody }), asyncHandler(c.start));
router.post('/update', requireRole('VOLUNTEER'), trackingLimiter, validate({ body: v.updateBody }), asyncHandler(c.update));
router.post('/stop', requireRole('VOLUNTEER'), validate({ body: v.emptyBody }), asyncHandler(c.stop));
router.get('/my-location', requireRole('VOLUNTEER'), asyncHandler(c.myLocation));
router.get('/visible', anyRole, asyncHandler(c.visible));
router.get('/bundle/:bundleId', anyRole, validate({ params: v.bundleParams }), asyncHandler(c.bundle));
router.get('/stream', anyRole, c.stream);

module.exports = router;
