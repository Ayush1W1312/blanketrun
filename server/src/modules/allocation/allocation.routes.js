'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate, idParams } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const controller = require('./allocation.controller');
const v = require('./allocation.validation');

const router = express.Router();
router.use(auth, requireRole('ADMIN'));

router.get('/priority', validate({ query: v.categoryQuery }), asyncHandler(controller.priority));
router.post('/generate', validate({ body: v.generateBody }), asyncHandler(controller.generate));
router.get('/', validate({ query: v.listQuery }), asyncHandler(controller.list));
router.get('/:id', validate({ params: idParams }), asyncHandler(controller.get));
router.patch('/:id/lines', validate({ params: idParams, body: v.linesBody }), asyncHandler(controller.updateLines));
router.post('/:id/approve', validate({ params: idParams }), asyncHandler(controller.approve));
router.post('/:id/discard', validate({ params: idParams }), asyncHandler(controller.discard));

module.exports = router;
