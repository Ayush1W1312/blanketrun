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

// G3: distributions (NGO-reported) and verification documents
const docParams = validate({ params: v.docParams });
router.get('/:id/distributions', requireRole('ADMIN', 'SHELTER'), validate({ params: idParams, query: v.listQuery }), asyncHandler(controller.distributions));
router.post('/:id/distributions', requireRole('SHELTER'), validate({ params: idParams, body: v.distributionBody }), asyncHandler(controller.addDistribution));
router.get('/:id/documents', requireRole('ADMIN', 'SHELTER'), validate({ params: idParams }), asyncHandler(controller.documents));
router.post('/:id/documents', requireRole('SHELTER'), validate({ params: idParams, body: v.documentBody }), asyncHandler(controller.uploadDocument));
router.get('/:id/documents/:docId', requireRole('ADMIN', 'SHELTER'), docParams, asyncHandler(controller.documentFile));
router.delete('/:id/documents/:docId', requireRole('SHELTER'), docParams, asyncHandler(controller.deleteDocument));
router.post('/:id/documents/:docId/review', requireRole('ADMIN'), validate({ params: v.docParams, body: v.documentReviewBody }), asyncHandler(controller.reviewDocument));

module.exports = router;
