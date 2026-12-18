'use strict';
const mongoose = require('mongoose');
const { hashPassword, signAccessToken } = require('../../src/modules/auth');

const PASSWORD = 'Passw0rd!test';

/** Creates a user directly in the DB (any role, incl. ADMIN) and returns { user, token }. */
async function createUser(role, overrides = {}) {
  const User = mongoose.model('User');
  const n = new mongoose.Types.ObjectId().toString().slice(-6);
  const user = await User.create({
    name: `Test ${role}`,
    email: `${role.toLowerCase()}-${n}@test.local`,
    passwordHash: await hashPassword(PASSWORD),
    role,
    ...overrides,
  });
  return { user, token: signAccessToken(user) };
}

const bearer = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, bearer, PASSWORD };
