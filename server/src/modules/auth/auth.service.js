'use strict';
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const users = require('../users');

const BCRYPT_COST = 10;
// Compared against when the email does not exist, so response time does not
// reveal which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('blanketrun-timing-dummy', BCRYPT_COST);

function hashPassword(plain) {
  return bcrypt.hash(plain, BCRYPT_COST);
}

function signAccessToken(user) {
  return jwt.sign({ sub: String(user._id), role: user.role, typ: 'access' }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN,
  });
}

async function register({ name, email, password, role, phone }) {
  if (await users.emailExists(email)) {
    throw new ApiError(409, codes.EMAIL_TAKEN, 'An account with this email already exists');
  }
  const passwordHash = await hashPassword(password);
  let user;
  try {
    user = await users.createUser({ name, email, passwordHash, role, phone });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, codes.EMAIL_TAKEN, 'An account with this email already exists');
    throw err;
  }
  return { token: signAccessToken(user), user: user.toJSON() };
}

async function login({ email, password }) {
  const user = await users.findByEmailWithPassword(email);
  const valid = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !valid) throw new ApiError(401, codes.INVALID_CREDENTIALS, 'Incorrect email or password');
  if (!user.isActive) throw new ApiError(403, codes.ACCOUNT_DISABLED, 'Account is disabled');
  return { token: signAccessToken(user), user: user.toJSON() };
}

async function me(userId) {
  return users.getUserById(userId);
}

module.exports = { hashPassword, signAccessToken, register, login, me };
