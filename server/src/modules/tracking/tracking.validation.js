'use strict';
const { z } = require('zod');
const { objectId } = require('../../shared/middleware/validate');

const emptyBody = z.object({}).strict();

const updateBody = z
  .object({
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).optional(),
  })
  .strict();

const bundleParams = z.object({ bundleId: objectId });

module.exports = { emptyBody, updateBody, bundleParams };
