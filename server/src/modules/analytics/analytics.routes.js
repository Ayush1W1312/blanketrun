'use strict';
const express = require('express');
const { z } = require('zod');
const auth = require('../../shared/middleware/auth');
const requireRole = require('../../shared/middleware/requireRole');
const { validate } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const { ok } = require('../../shared/utils/response');
const service = require('./analytics.service');

const trendQuery = z.object({ days: z.coerce.number().int().min(7).max(90).default(30) });

const router = express.Router();
router.use(auth, requireRole('ADMIN'));
router.get('/overview', asyncHandler(async (req, res) => ok(res, await service.overview())));
router.get('/category-stock', asyncHandler(async (req, res) => ok(res, await service.categoryStock())));
router.get('/shelter-demand', asyncHandler(async (req, res) => ok(res, await service.shelterDemand())));
router.get('/distribution-trend', validate({ query: trendQuery }), asyncHandler(async (req, res) => ok(res, await service.distributionTrend(req.query))));

// Mounted at /api/public. No auth: aggregate totals only.
const publicRouter = express.Router();
publicRouter.get('/impact', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'public, max-age=30');
  ok(res, await service.publicImpact());
}));

module.exports = { router, publicRouter };
