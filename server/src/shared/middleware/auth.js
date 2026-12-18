'use strict';
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const env = require('../../config/env');
const ApiError = require('../utils/ApiError');
const codes = require('../utils/codes');

/**
 * Requires `Authorization: Bearer <jwt>`. Loads the user fresh from the DB so a
 * disabled account or changed role takes effect immediately.
 * Sets req.user = { id, role, name, email, shelterId, isAvailable }.
 */
async function auth(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw new ApiError(401, codes.UNAUTHORIZED, 'Authentication required');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new ApiError(401, codes.TOKEN_EXPIRED, 'Session expired, please log in again');
      }
      throw new ApiError(401, codes.TOKEN_INVALID, 'Invalid authentication token');
    }
    if (payload.typ !== 'access' || !mongoose.isValidObjectId(payload.sub)) {
      throw new ApiError(401, codes.TOKEN_INVALID, 'Invalid authentication token');
    }

    // Resolved at runtime via the model registry so shared code does not import module internals.
    const User = mongoose.model('User');
    const user = await User.findById(payload.sub).lean();
    if (!user) throw new ApiError(401, codes.TOKEN_INVALID, 'User no longer exists');
    if (!user.isActive) throw new ApiError(403, codes.ACCOUNT_DISABLED, 'Account is disabled');

    req.user = {
      id: String(user._id),
      role: user.role,
      name: user.name,
      email: user.email,
      shelterId: user.shelterId ? String(user.shelterId) : null,
      isAvailable: Boolean(user.isAvailable),
    };
    next();
  } catch (err) {
    next(err);
  }
}

module.exports = auth;
