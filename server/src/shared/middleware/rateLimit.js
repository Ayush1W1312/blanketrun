'use strict';
const { rateLimit } = require('express-rate-limit');
const codes = require('../utils/codes');

const isTest = process.env.NODE_ENV === 'test';

function limiter({ windowMs, max, message, keyGenerator }) {
  return rateLimit({
    windowMs,
    limit: max,
    ...(keyGenerator ? { keyGenerator } : {}),
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => isTest,
    handler: (req, res) =>
      res.status(429).json({ success: false, error: { code: codes.RATE_LIMITED, message } }),
  });
}

/** Login/register: 20 attempts per 15 minutes per IP. */
const authLimiter = limiter({ windowMs: 15 * 60 * 1000, max: 20, message: 'Too many attempts. Try again in a few minutes.' });

/** QR / OTP verification: 30 per 5 minutes per IP. */
const verifyLimiter = limiter({ windowMs: 5 * 60 * 1000, max: 30, message: 'Too many verification attempts. Slow down.' });

/** Whole API safety net: 600 requests per minute per IP. */
const apiLimiter = limiter({ windowMs: 60 * 1000, max: 600, message: 'Too many requests.' });

/** Live location updates: 60 per 5 minutes per volunteer (the app sends about one every 10-30 s). */
const trackingLimiter = limiter({ windowMs: 5 * 60 * 1000, max: 60, message: 'Location updates are too frequent.', keyGenerator: (req) => `user:${req.user.id}` });

module.exports = { authLimiter, verifyLimiter, apiLimiter, trackingLimiter };
