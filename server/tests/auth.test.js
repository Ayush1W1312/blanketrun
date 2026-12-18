'use strict';
const request = require('supertest');
const jwt = require('jsonwebtoken');
const mongoose = require('mongoose');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer, PASSWORD } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const valid = { name: 'Asha Donor', email: 'Asha@Example.com', password: 'supersecret1', role: 'DONOR' };

describe('POST /api/auth/register', () => {
  test('registers a donor, lowercases email, returns token and no password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(valid);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.email).toBe('asha@example.com');
    expect(res.body.data.user.role).toBe('DONOR');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    expect(JSON.stringify(res.body)).not.toContain('supersecret1');
  });

  test('stores a bcrypt hash (cost 10), never the plain password', async () => {
    await request(app).post('/api/auth/register').send(valid).expect(201);
    const user = await mongoose.model('User').findOne({ email: 'asha@example.com' }).select('+passwordHash').lean();
    expect(user.passwordHash).not.toBe(valid.password);
    expect(user.passwordHash).toMatch(/^\$2[aby]\$10\$/);
  });

  test.each(['SHELTER', 'VOLUNTEER'])('allows self-registration as %s', async (role) => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, role });
    expect(res.status).toBe(201);
    expect(res.body.data.user.role).toBe(role);
  });

  test('refuses ADMIN self-registration', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, role: 'ADMIN' });
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ success: false, error: { code: 'VALIDATION_ERROR' } });
  });

  test('rejects duplicate email (case-insensitive) with 409 EMAIL_TAKEN', async () => {
    await request(app).post('/api/auth/register').send(valid).expect(201);
    const res = await request(app).post('/api/auth/register').send({ ...valid, email: 'ASHA@example.com' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EMAIL_TAKEN');
  });

  test('rejects unknown fields (e.g. trying to set isActive or shelterId)', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, isActive: false });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('validates email format and password length', async () => {
    const res = await request(app).post('/api/auth/register').send({ ...valid, email: 'nope', password: 'short' });
    expect(res.status).toBe(400);
    const paths = res.body.error.details.map((d) => d.path);
    expect(paths).toEqual(expect.arrayContaining(['email', 'password']));
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(valid).expect(201);
  });

  test('logs in with correct credentials (email case-insensitive)', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ASHA@example.com', password: valid.password });
    expect(res.status).toBe(200);
    expect(res.body.data.token).toEqual(expect.any(String));
    expect(res.body.data.user.passwordHash).toBeUndefined();
  });

  test('wrong password and unknown email give the same 401 INVALID_CREDENTIALS', async () => {
    const a = await request(app).post('/api/auth/login').send({ email: valid.email, password: 'wrongpassword' });
    const b = await request(app).post('/api/auth/login').send({ email: 'ghost@example.com', password: 'wrongpassword' });
    for (const res of [a, b]) {
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    }
    expect(a.body.error.message).toBe(b.body.error.message);
  });

  test('disabled account cannot log in', async () => {
    await mongoose.model('User').updateOne({ email: 'asha@example.com' }, { isActive: false });
    const res = await request(app).post('/api/auth/login').send({ email: valid.email, password: valid.password });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('ACCOUNT_DISABLED');
  });
});

describe('GET /api/auth/me and JWT validation', () => {
  test('returns the current user for a valid token', async () => {
    const { user, token } = await createUser('VOLUNTEER');
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data._id).toBe(String(user._id));
    expect(res.body.data.passwordHash).toBeUndefined();
  });

  test('token from login works on /me', async () => {
    const { user } = await createUser('DONOR');
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: PASSWORD });
    const res = await request(app).get('/api/auth/me').set(bearer(login.body.data.token));
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(user.email);
  });

  test('missing token -> 401 UNAUTHORIZED', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  test('tampered token -> 401 TOKEN_INVALID', async () => {
    const { token } = await createUser('DONOR');
    const tampered = `${token.slice(0, -3)}abc`;
    const res = await request(app).get('/api/auth/me').set(bearer(tampered));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  test('token signed with another secret (e.g. the QR secret) -> 401', async () => {
    const { user } = await createUser('ADMIN');
    const forged = jwt.sign({ sub: String(user._id), role: 'ADMIN', typ: 'access' }, process.env.QR_SECRET);
    const res = await request(app).get('/api/auth/me').set(bearer(forged));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_INVALID');
  });

  test('expired token -> 401 TOKEN_EXPIRED', async () => {
    const { user } = await createUser('DONOR');
    const expired = jwt.sign({ sub: String(user._id), role: 'DONOR', typ: 'access' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set(bearer(expired));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('TOKEN_EXPIRED');
  });

  test('token for a deleted user -> 401', async () => {
    const { user, token } = await createUser('DONOR');
    await mongoose.model('User').deleteOne({ _id: user._id });
    const res = await request(app).get('/api/auth/me').set(bearer(token));
    expect(res.status).toBe(401);
  });

  test('role is read from the DB, not trusted from the token', async () => {
    const { user } = await createUser('DONOR');
    // Validly signed token that *claims* ADMIN for a DONOR account.
    const lying = jwt.sign({ sub: String(user._id), role: 'ADMIN', typ: 'access' }, process.env.JWT_SECRET);
    const res = await request(app).get('/api/users').set(bearer(lying));
    expect(res.status).toBe(403);
  });
});
