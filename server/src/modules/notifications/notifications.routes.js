'use strict';
const express = require('express');
const { z } = require('zod');
const auth = require('../../shared/middleware/auth');
const { validate, idParams } = require('../../shared/middleware/validate');
const asyncHandler = require('../../shared/utils/asyncHandler');
const { ok } = require('../../shared/utils/response');
const { paginationQuery } = require('../../shared/utils/response');
const service = require('./notifications.service');

const listQuery = paginationQuery.extend({
  unread: z
    .enum(['true', 'false'])
    .transform((v) => v === 'true')
    .optional(),
});

const router = express.Router();
router.use(auth);

router.get(
  '/',
  validate({ query: listQuery }),
  asyncHandler(async (req, res) => {
    const { items, meta } = await service.list(req.query, req.user.id);
    ok(res, items, meta);
  }),
);
router.get('/unread-count', asyncHandler(async (req, res) => ok(res, await service.unreadCount(req.user.id))));
router.patch('/read-all', asyncHandler(async (req, res) => ok(res, await service.markAllRead(req.user.id))));
router.patch('/:id/read', validate({ params: idParams }), asyncHandler(async (req, res) => ok(res, await service.markRead(req.params.id, req.user.id))));

module.exports = router;
