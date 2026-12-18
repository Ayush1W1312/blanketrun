'use strict';
const request = require('supertest');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

describe('Role-based access control', () => {
  test('GET /api/users is ADMIN only', async () => {
    const roles = ['DONOR', 'SHELTER', 'VOLUNTEER'];
    for (const role of roles) {
      const { token } = await createUser(role);
      const res = await request(app).get('/api/users').set(bearer(token));
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }
    const { token } = await createUser('ADMIN');
    const res = await request(app).get('/api/users').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(4);
  });

  test('GET /api/users supports role filter and pagination meta', async () => {
    const { token } = await createUser('ADMIN');
    await createUser('VOLUNTEER');
    await createUser('VOLUNTEER');
    await createUser('DONOR');
    const res = await request(app).get('/api/users?role=VOLUNTEER&page=1&limit=1').set(bearer(token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].role).toBe('VOLUNTEER');
    expect(res.body.meta).toEqual({ page: 1, limit: 1, total: 2, totalPages: 2 });
    expect(res.body.data[0].passwordHash).toBeUndefined();
  });

  test('pagination limit above 100 is rejected', async () => {
    const { token } = await createUser('ADMIN');
    const res = await request(app).get('/api/users?limit=500').set(bearer(token));
    expect(res.status).toBe(400);
  });

  test('PATCH /api/users/me/availability is VOLUNTEER only', async () => {
    const donor = await createUser('DONOR');
    const denied = await request(app).patch('/api/users/me/availability').set(bearer(donor.token)).send({ isAvailable: true });
    expect(denied.status).toBe(403);

    const vol = await createUser('VOLUNTEER');
    const res = await request(app).patch('/api/users/me/availability').set(bearer(vol.token)).send({ isAvailable: true });
    expect(res.status).toBe(200);
    expect(res.body.data.isAvailable).toBe(true);
  });

  test('PATCH /api/users/me updates own profile but cannot change role', async () => {
    const { token } = await createUser('DONOR');
    const ok = await request(app).patch('/api/users/me').set(bearer(token)).send({ name: 'New Name', phone: '+91 98765 43210' });
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe('New Name');

    const escalate = await request(app).patch('/api/users/me').set(bearer(token)).send({ role: 'ADMIN' });
    expect(escalate.status).toBe(400);
    expect(escalate.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('protected routes reject anonymous requests', async () => {
    for (const [method, url] of [
      ['get', '/api/auth/me'],
      ['get', '/api/users'],
      ['patch', '/api/users/me'],
    ]) {
      const res = await request(app)[method](url);
      expect(res.status).toBe(401);
    }
  });
});
