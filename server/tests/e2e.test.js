'use strict';
/**
 * End to end, through the HTTP API only (no direct database writes except
 * creating the one admin account, which cannot self-register):
 * register -> shelter profile -> Hinglish need -> donate -> verify -> allocate
 * -> double claim -> QR pickup -> OTP delivery -> donor timeline -> notifications
 * -> analytics and public impact.
 */
const request = require('supertest');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterAll(async () => {
  await clearDB();
  await stopDB();
});

const api = (method, url, token, body) => {
  const r = request(app)[method](url);
  if (token) r.set(bearer(token));
  return body ? r.send(body) : r;
};

const register = async (role, name) => {
  const res = await api('post', '/api/auth/register', null, { name, email: `${name.toLowerCase().replace(/\s+/g, '.')}@example.org`, password: 'warm-winter-2026', role }).expect(201);
  return res.body.data.token;
};

const eventually = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('timed out');
    await new Promise((r) => setTimeout(r, 25));
  }
};

test('a donation travels from a donor to a shelter, verified at every step', async () => {
  const admin = (await createUser('ADMIN')).token;
  const donor = await register('DONOR', 'Asha Donor');
  const shelter = await register('SHELTER', 'Ravi Shelter');
  const vol1 = await register('VOLUNTEER', 'Neha Volunteer');
  const vol2 = await register('VOLUNTEER', 'Om Volunteer');
  for (const v of [vol1, vol2]) await api('patch', '/api/users/me/availability', v, { isAvailable: true }).expect(200);

  // Shelter sets up, gets verified, and posts its need as a Hinglish message.
  const s = (await api('post', '/api/shelters', shelter, { name: 'Ring Road Night Shelter', address: 'Ring Road, Delhi', location: { lat: 28.62, lng: 77.24 }, peopleServed: 40 }).expect(201)).body.data;
  await api('post', `/api/shelters/${s._id}/verify`, admin).expect(200);
  const parsed = (await api('post', '/api/needs/parse', shelter, { text: 'humein 25 kambal chahiye bahut urgent' }).expect(200)).body.data;
  expect(parsed.items[0]).toMatchObject({ category: 'BLANKET', quantityNeeded: 25, urgency: 'CRITICAL' });
  const need = (await api('post', '/api/needs', shelter, { category: parsed.items[0].category, quantityNeeded: parsed.items[0].quantityNeeded, urgency: parsed.items[0].urgency, source: 'MESSAGE', rawMessage: 'humein 25 kambal chahiye bahut urgent' }).expect(201)).body.data;

  // Donor gives 30; admin accepts 28 (2 torn).
  const donation = (await api('post', '/api/donations', donor, { items: [{ category: 'BLANKET', quantity: 30, condition: 'GOOD' }] }).expect(201)).body.data;
  await api('post', `/api/donations/${donation._id}/verify`, admin, { acceptedItems: [{ category: 'BLANKET', quantity: 28 }], note: '2 torn' }).expect(200);

  // Allocation: 25 of 28 go to the shelter (its whole need).
  const run = (await api('post', '/api/allocations/generate', admin, { category: 'BLANKET' }).expect(201)).body.data;
  expect(run.lines).toHaveLength(1);
  expect(run.lines[0]).toMatchObject({ unmet: 25, suggestedQty: 25 });
  const { bundles } = (await api('post', `/api/allocations/${run._id}/approve`, admin).expect(200)).body.data;
  const bundleId = bundles[0].bundleId;

  // Two volunteers race for it; exactly one wins.
  const claims = await Promise.all([vol1, vol2].map((v) => api('post', `/api/bundles/${bundleId}/claim`, v)));
  expect(claims.map((c) => c.status).sort()).toEqual([200, 409]);
  const winner = claims[0].status === 200 ? vol1 : vol2;
  const loser = winner === vol1 ? vol2 : vol1;

  // Pickup with the signed QR; the loser cannot use it, and it cannot be reused.
  const qr = (await api('get', `/api/bundles/${bundleId}/qr`, admin).expect(200)).body.data;
  expect((await api('post', '/api/bundles/verify-pickup', loser, { qrPayload: qr.payload })).body.error.code).toBe('WRONG_VOLUNTEER');
  await api('post', '/api/bundles/verify-pickup', winner, { qrPayload: qr.payload }).expect(200);
  expect((await api('post', '/api/bundles/verify-pickup', winner, { qrPayload: qr.payload })).body.error.code).toBe('QR_REUSED');

  // Shelter reads the code; volunteer confirms.
  const { otp } = (await api('get', `/api/bundles/${bundleId}/delivery-otp`, shelter).expect(200)).body.data;
  await api('post', `/api/bundles/${bundleId}/confirm-delivery`, winner, { otp }).expect(200);

  // Need fulfilled, stock moved, donor sees the full story.
  const needs = (await api('get', '/api/needs', shelter).expect(200)).body.data;
  expect(needs.find((n) => n._id === need._id)).toMatchObject({ status: 'FULFILLED', fulfilledQty: 25 });
  const blanket = (await api('get', '/api/inventory', admin).expect(200)).body.data.find((r) => r.category === 'BLANKET');
  expect(blanket).toMatchObject({ available: 3, reserved: 0, distributed: 25 });
  const tl = (await api('get', `/api/donations/${donation._id}/timeline`, donor).expect(200)).body.data;
  expect(tl.entries.map((e) => e.type)).toEqual(['PENDING', 'VERIFIED']);
  expect(tl.distribution.map((e) => e.type)).toEqual(['RESERVED', 'ASSIGNED', 'PICKED_UP', 'CONFIRMED']);
  expect(tl.distribution.at(-1)).toMatchObject({ shelterName: 'Ring Road Night Shelter', quantity: 25 });

  const notes = await eventually(async () => {
    const r = (await api('get', '/api/notifications', donor).expect(200)).body.data;
    return r.some((n) => n.type === 'bundle.confirmed') && r;
  });
  expect(notes.find((n) => n.type === 'bundle.confirmed').message).toContain('Ring Road Night Shelter confirmed receiving 25 blankets');

  // Dashboards reflect exactly what happened.
  const o = (await api('get', '/api/analytics/overview', admin).expect(200)).body.data;
  expect(o.delivered).toEqual({ items: 25, deliveries: 1, shelters: 1 });
  expect(o.needs.active).toBe(0);
  const impact = (await api('get', '/api/public/impact').expect(200)).body.data;
  expect(impact).toMatchObject({ itemsDistributed: 25, deliveriesConfirmed: 1, sheltersServed: 1, donors: 1, byCategory: { BLANKET: 25 } });
  expect(impact.trend.at(-1).quantity).toBe(25);
});
