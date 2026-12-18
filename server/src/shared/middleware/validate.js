'use strict';
const mongoose = require('mongoose');
const { z } = require('zod');
const ApiError = require('../utils/ApiError');
const codes = require('../utils/codes');

function formatIssues(issues) {
  return issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
}

/**
 * Validates and replaces req.body / req.query / req.params with parsed values.
 * Body schemas should be `.strict()` so unknown fields are rejected.
 * Usage: validate({ body: schema, query: schema, params: schema })
 */
function validate(schemas) {
  return (req, res, next) => {
    for (const part of ['params', 'query', 'body']) {
      const schema = schemas[part];
      if (!schema) continue;
      const result = schema.safeParse(req[part] ?? {});
      if (!result.success) {
        return next(new ApiError(400, codes.VALIDATION_ERROR, `Invalid request ${part}`, formatIssues(result.error.issues)));
      }
      req[part] = result.data;
    }
    return next();
  };
}

/** zod schema for a MongoDB ObjectId string. */
const objectId = z.string().refine((v) => mongoose.isValidObjectId(v) && /^[a-f\d]{24}$/i.test(v), {
  message: 'Invalid id',
});

/** Phone number (optional fields use phone.optional()). */
const phone = z.string().trim().regex(/^[+\d][\d\s-]{6,18}$/, 'Invalid phone number');

/** Common params schema for routes with :id. */
const idParams = z.object({ id: objectId });

module.exports = { validate, objectId, idParams, phone };
