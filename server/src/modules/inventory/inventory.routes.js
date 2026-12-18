'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./inventory.controller');
const v = require('./inventory.validation');

const router = express.Router();
router.use(auth, requireRole('ADMIN'));

router.get('/', asyncHandler(controller.list));
router.get('/ledger', validate({ query: v.ledgerQuery }), asyncHandler(controller.ledger));
router.post('/adjust', validate({ body: v.adjustBody }), asyncHandler(controller.adjust));

module.exports = router;
