'use strict';
const ApiError = require('../utils/ApiError');
const codes = require('../utils/codes');

/** Use after `auth`. Example: router.post('/', auth, requireRole('ADMIN'), handler) */
function requireRole(...roles) {
  const allowed = roles.flat();
  return (req, res, next) => {
    if (!req.user) return next(new ApiError(401, codes.UNAUTHORIZED, 'Authentication required'));
    if (!allowed.includes(req.user.role)) {
      return next(new ApiError(403, codes.FORBIDDEN, 'You do not have permission to perform this action'));
    }
    return next();
  };
}

module.exports = requireRole;
