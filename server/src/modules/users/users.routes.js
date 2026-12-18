'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./users.controller');
const v = require('./users.validation');

const router = express.Router();

router.use(auth);
router.patch('/me', validate({ body: v.updateMeBody }), asyncHandler(controller.updateMe));
router.patch('/me/availability', requireRole('VOLUNTEER'), validate({ body: v.availabilityBody }), asyncHandler(controller.setAvailability));
router.get('/', requireRole('ADMIN'), validate({ query: v.listQuery }), asyncHandler(controller.list));

module.exports = router;
