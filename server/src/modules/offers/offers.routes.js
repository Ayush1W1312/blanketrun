'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate, idParams } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const c = require('./offers.controller');
const v = require('./offers.validation');

// /api/offers
const router = express.Router();
router.use(auth);
const id = validate({ params: idParams });
router.post('/', requireRole('DONOR'), validate({ body: v.createBody }), asyncHandler(c.create));
router.get('/', requireRole('DONOR', 'SHELTER', 'ADMIN'), validate({ query: v.listQuery }), asyncHandler(c.list));
router.get('/:id', requireRole('DONOR', 'SHELTER', 'ADMIN'), id, asyncHandler(c.get));
router.get('/:id/photos/:photoId', requireRole('DONOR', 'SHELTER', 'ADMIN'), validate({ params: v.photoParams }), asyncHandler(c.photo));
router.post('/:id/accept', requireRole('SHELTER'), validate({ params: idParams, body: v.acceptBody }), asyncHandler(c.accept));
router.post('/:id/reject', requireRole('SHELTER'), validate({ params: idParams, body: v.reasonBody }), asyncHandler(c.reject));
router.post('/:id/cancel', requireRole('DONOR', 'SHELTER', 'ADMIN'), validate({ params: idParams, body: v.reasonBody }), asyncHandler(c.cancel));

// /api/discover
const discoverRouter = express.Router();
discoverRouter.use(auth);
discoverRouter.get('/cities', asyncHandler(c.cities));
discoverRouter.get('/ngos', validate({ query: v.discoverQuery }), asyncHandler(c.ngos));
discoverRouter.get('/ngos/:id', id, asyncHandler(c.ngo));

module.exports = { router, discoverRouter };
