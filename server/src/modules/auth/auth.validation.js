'use strict';
const { z } = require('zod');
const { SELF_REGISTER_ROLES } = require('../../shared/utils/constants');
const { phone } = require('../../shared/middleware/validate');

const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email address'));

const registerBody = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
    email,
    // bcrypt only uses the first 72 bytes, so cap the length.
    password: z.string().min(8, 'Password must be at least 8 characters').max(72),
    role: z.enum(SELF_REGISTER_ROLES, { message: 'Role must be DONOR, SHELTER or VOLUNTEER' }),
    phone: phone.optional(),
  })
  .strict();

const loginBody = z
  .object({
    email,
    password: z.string().min(1, 'Password is required').max(72),
  })
  .strict();

module.exports = { registerBody, loginBody };
