'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const { validate } = require('../../shared/middleware/validate');
const { authLimiter } = require('../../shared/middleware/rateLimit');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./auth.controller');
const v = require('./auth.validation');

const router = express.Router();

router.post('/register', authLimiter, validate({ body: v.registerBody }), asyncHandler(controller.register));
router.post('/login', authLimiter, validate({ body: v.loginBody }), asyncHandler(controller.login));
router.get('/me', auth, asyncHandler(controller.me));

module.exports = router;
