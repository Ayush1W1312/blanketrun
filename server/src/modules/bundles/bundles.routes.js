'use strict';
const express = require('express');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate, idParams } = require('../../shared/middleware/validate');
const { verifyLimiter } = require('../../shared/middleware/rateLimit');
const asyncHandler = require('../../shared/utils/asyncHandler');
const c = require('./bundles.controller');
const v = require('./bundles.validation');

const router = express.Router();
router.use(auth);

const id = validate({ params: idParams });

router.get('/', requireRole('ADMIN', 'VOLUNTEER', 'SHELTER'), validate({ query: v.listQuery }), asyncHandler(c.list));
router.post('/verify-pickup', requireRole('VOLUNTEER'), verifyLimiter, validate({ body: v.pickupBody }), asyncHandler(c.verifyPickup));
router.get('/:id', requireRole('ADMIN', 'VOLUNTEER', 'SHELTER'), id, asyncHandler(c.get));
router.post('/:id/claim', requireRole('VOLUNTEER'), id, asyncHandler(c.claim));
router.post('/:id/assign', requireRole('ADMIN'), validate({ params: idParams, body: v.assignBody }), asyncHandler(c.assign));
router.post('/:id/unassign', requireRole('ADMIN'), id, asyncHandler(c.unassign));
router.post('/:id/cancel', requireRole('ADMIN'), validate({ params: idParams, body: v.cancelBody }), asyncHandler(c.cancel));
router.get('/:id/qr', requireRole('ADMIN'), id, asyncHandler(c.qr));
router.get('/:id/delivery-otp', requireRole('SHELTER'), id, asyncHandler(c.deliveryOtp));
router.post('/:id/confirm-delivery', requireRole('VOLUNTEER'), verifyLimiter, validate({ params: idParams, body: v.confirmBody }), asyncHandler(c.confirmDelivery));

module.exports = router;
