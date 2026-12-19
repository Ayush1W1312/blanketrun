'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate, idParams } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./shelters.controller');
const v = require('./shelters.validation');

const router = express.Router();
router.use(auth);

router.post('/', requireRole('SHELTER'), validate({ body: v.createBody }), asyncHandler(controller.create));
router.get('/', validate({ query: v.listQuery }), asyncHandler(controller.list));
router.get('/:id', requireRole('ADMIN', 'SHELTER'), validate({ params: idParams }), asyncHandler(controller.get));
router.patch('/:id', requireRole('ADMIN', 'SHELTER'), validate({ params: idParams, body: v.updateBody }), asyncHandler(controller.update));
router.post('/:id/verify', requireRole('ADMIN'), validate({ params: idParams }), asyncHandler(controller.verify));
router.post('/:id/reject', requireRole('ADMIN'), validate({ params: idParams, body: v.rejectBody }), asyncHandler(controller.reject));

module.exports = router;
