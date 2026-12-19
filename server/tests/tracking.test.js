'use strict';
const request = require('supertest');
const app = require('../src/app');
const Tracking = require('../src/modules/tracking/tracking.model');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 25));
  }
};

/** Verified shelter needs 30 blankets, donor gives 30, admin approves -> one RESERVED bundle attributed to the donation. */
async function scenario() {
  const admin = await createUser('ADMIN');
  const donor = await createUser('DONOR', { name: 'Riya Kapoor' });
  const shelter = await createUser('SHELTER');
  const vol = await createUser('VOLUNTEER', { isAvailable: true, name: 'Aman Verma' });
  const vol2 = await createUser('VOLUNTEER', { isAvailable: true });
  const s = await request(app)
    .post('/api/shelters')
    .set(bearer(shelter.token))
    .send({ name: 'Night Shelter', address: 'Kashmere Gate, Delhi', location: { lat: 28.6, lng: 77.2 }, peopleServed: 60 })
    .expect(201);
  await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  await request(app).post('/api/needs').set(bearer(shelter.token)).send({ category: 'BLANKET', quantityNeeded: 30, urgency: 'HIGH' }).expect(201);
  const d = await request(app).post('/api/donations').set(bearer(donor.token)).send({ items: [{ category: 'BLANKET', quantity: 30, condition: 'NEW' }] }).expect(201);
  await request(app).post(`/api/donations/${d.body.data._id}/verify`).set(bearer(admin.token)).send({ acceptedItems: [{ category: 'BLANKET', quantity: 30 }] }).expect(200);
  const run = await request(app).post('/api/allocations/generate').set(bearer(admin.token)).send({ category: 'BLANKET' }).expect(201);
  const approved = await request(app).post(`/api/allocations/${run.body.data._id}/approve`).set(bearer(admin.token)).expect(200);
  return { admin, donor, shelter, vol, vol2, bundleId: String(approved.body.data.bundles[0].bundleId) };
}

const claim = (u, id) => request(app).post(`/api/bundles/${id}/claim`).set(bearer(u.token)).expect(200);
const startShare = (u) => request(app).post('/api/tracking/start').set(bearer(u.token));
const sendPos = (u, body) => request(app).post('/api/tracking/update').set(bearer(u.token)).send(body);
const stopShare = (u) => request(app).post('/api/tracking/stop').set(bearer(u.token));
const visible = async (u) => (await request(app).get('/api/tracking/visible').set(bearer(u.token)).expect(200)).body.data;
const viewOf = (u, id) => request(app).get(`/api/tracking/bundle/${id}`).set(bearer(u.token));
const POS = { lat: 28.61, lng: 77.21, accuracy: 12 };

async function deliver(t) {
  const qr = (await request(app).get(`/api/bundles/${t.bundleId}/qr`).set(bearer(t.admin.token)).expect(200)).body.data;
  await request(app).post('/api/bundles/verify-pickup').set(bearer(t.vol.token)).send({ qrPayload: qr.payload }).expect(200);
  const otp = (await request(app).get(`/api/bundles/${t.bundleId}/delivery-otp`).set(bearer(t.shelter.token)).expect(200)).body.data.otp;
  await request(app).post(`/api/bundles/${t.bundleId}/confirm-delivery`).set(bearer(t.vol.token)).send({ otp }).expect(200);
}

describe('Tracking: volunteer sharing controls', () => {
  test('sharing is off by default; start -> waiting -> live; stop removes coordinates', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);

    let me = (await request(app).get('/api/tracking/my-location').set(bearer(t.vol.token)).expect(200)).body.data;
    expect(me).toMatchObject({ sharing: false, state: 'OFF', location: null, activeDeliveries: 1 });
    let [v] = await visible(t.shelter);
    expect(v.volunteer).toMatchObject({ sharing: 'OFF', location: null });

    me = (await startShare(t.vol).expect(200)).body.data;
    expect(me).toMatchObject({ sharing: true, state: 'WAITING', location: null });

    const up = (await sendPos(t.vol, POS).expect(200)).body.data;
    expect(up).toMatchObject({ sharing: true, activeDeliveries: 1 });
    [v] = await visible(t.shelter);
    expect(v.volunteer.sharing).toBe('LIVE');
    expect(v.volunteer.location).toEqual(POS);
    expect(v.volunteer.lastUpdatedAt).toBeTruthy();
    expect(v.distanceKm.toShelter).toBeGreaterThan(1);
    expect(v.distanceKm.toShelter).toBeLessThan(2);
    expect(v.distanceKm.toPickup).not.toBeNull(); // ASSIGNED: still has to collect it
    expect(v.pickup.location).toEqual({ lat: expect.any(Number), lng: expect.any(Number) });

    me = (await stopShare(t.vol).expect(200)).body.data;
    expect(me).toMatchObject({ sharing: false, state: 'OFF', location: null });
    [v] = await visible(t.shelter);
    expect(v.volunteer).toMatchObject({ sharing: 'OFF', location: null, lastUpdatedAt: null });
    const row = await Tracking.findOne({ bundleId: t.bundleId }).lean();
    expect(row.location).toBeUndefined();
    expect(row.latitude).toBeNull();
  });

  test('start needs an active delivery; updates need sharing on; bad coordinates are rejected', async () => {
    const t = await scenario();
    let res = await startShare(t.vol);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NO_ACTIVE_DELIVERY');

    await claim(t.vol, t.bundleId);
    res = await sendPos(t.vol, POS);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('SHARING_NOT_STARTED');

    await startShare(t.vol).expect(200);
    await sendPos(t.vol, { lat: 120, lng: 77 }).expect(400);
    await sendPos(t.vol, { lat: '28.6', lng: 77 }).expect(400);
  });

  test('a volunteer cannot submit a location for another volunteer or bundle', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);

    // Extra fields are refused by the strict schema.
    await sendPos(t.vol2, { ...POS, volunteerId: t.vol.user._id, bundleId: t.bundleId }).expect(400);
    // vol2 carries nothing, so its update cannot attach to vol's bundle.
    const res = (await sendPos(t.vol2, { lat: 10, lng: 10 }).expect(200)).body.data;
    expect(res).toMatchObject({ sharing: false, reason: 'NO_ACTIVE_DELIVERY' });
    await request(app).post('/api/tracking/start').set(bearer(t.shelter.token)).expect(403);
    await request(app).post('/api/tracking/update').set(bearer(t.donor.token)).send(POS).expect(403);

    const [v] = await visible(t.admin);
    expect(v.volunteer.location).toEqual(POS);
    expect(await Tracking.countDocuments({ volunteerId: t.vol2.user._id })).toBe(0);
  });
});

describe('Tracking: who can see what', () => {
  test('no token -> 401; unrelated shelter, donor and volunteer see nothing', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);

    await request(app).get('/api/tracking/visible').expect(401);
    await request(app).get(`/api/tracking/bundle/${t.bundleId}`).expect(401);
    await request(app).get('/api/tracking/stream').expect(401);

    const otherShelter = await createUser('SHELTER');
    const otherDonor = await createUser('DONOR');
    await request(app).post('/api/donations').set(bearer(otherDonor.token)).send({ items: [{ category: 'BLANKET', quantity: 5, condition: 'NEW' }] }).expect(201);
    for (const u of [otherShelter, otherDonor, t.vol2]) {
      expect(await visible(u)).toEqual([]);
      await viewOf(u, t.bundleId).expect(404);
    }
    // Nothing on public routes.
    const pub = await request(app).get('/api/public/impact').expect(200);
    expect(JSON.stringify(pub.body)).not.toMatch(/28\.61|77\.21/);
  });

  test('donor sees only bundles with their items, first name only, no contact details', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);

    const views = await visible(t.donor);
    expect(views).toHaveLength(1);
    expect(views[0]).toMatchObject({ bundleId: t.bundleId, category: 'BLANKET', quantity: 30, status: 'ASSIGNED' });
    expect(views[0].volunteer.name).toBe('Aman');
    expect(views[0].shelter.address).toBeUndefined();
    expect(views[0].volunteer.location).toEqual(POS);
    const text = JSON.stringify(views);
    expect(text).not.toMatch(/phone|email/i);
    expect(text).not.toContain(t.vol.user.email);
    await viewOf(t.donor, t.bundleId).expect(200);
  });

  test('shelter sees the volunteer coming to it (full name, address); volunteer sees own task with pickup and shelter', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);

    const s = (await viewOf(t.shelter, t.bundleId).expect(200)).body.data;
    expect(s.volunteer.name).toBe('Aman Verma');
    expect(s.shelter).toMatchObject({ name: 'Night Shelter', address: 'Kashmere Gate, Delhi', location: { lat: 28.6, lng: 77.2 } });

    const mine = await visible(t.vol);
    expect(mine).toHaveLength(1);
    expect(mine[0].pickup.name).toBeTruthy();
    expect(mine[0].shelter.location).toEqual({ lat: 28.6, lng: 77.2 });
    expect(mine[0].volunteer.location).toEqual(POS);
  });

  test('admin sees every bundle in transit', async () => {
    const t = await scenario();
    expect(await visible(t.admin)).toEqual([]); // RESERVED, nobody carrying it yet
    await claim(t.vol, t.bundleId);
    const views = await visible(t.admin);
    expect(views).toHaveLength(1);
    expect(views[0].volunteer.sharing).toBe('OFF');
  });
});

describe('Tracking: visibility ends and staleness', () => {
  test('confirmed delivery removes the live location for everyone', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);
    await deliver(t);

    for (const u of [t.donor, t.shelter, t.vol, t.admin]) expect(await visible(u)).toEqual([]);
    await viewOf(t.donor, t.bundleId).expect(404);
    await waitFor(async () => (await Tracking.countDocuments({ bundleId: t.bundleId })) === 0);
    // Next update from the phone ends sharing by itself.
    const res = (await sendPos(t.vol, POS).expect(200)).body.data;
    expect(res).toMatchObject({ sharing: false, reason: 'NO_ACTIVE_DELIVERY' });
  });

  test('cancelled bundle and unassigned volunteer stop exposing location', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);

    // Unassign: the old volunteer's row must never show, even if reassigned.
    await request(app).post(`/api/bundles/${t.bundleId}/unassign`).set(bearer(t.admin.token)).expect(200);
    expect(await visible(t.shelter)).toEqual([]);
    await request(app).post(`/api/bundles/${t.bundleId}/assign`).set(bearer(t.admin.token)).send({ volunteerId: String(t.vol2.user._id) }).expect(200);
    const [v] = await visible(t.shelter);
    expect(v.volunteer).toMatchObject({ sharing: 'OFF', location: null });

    await request(app).post(`/api/bundles/${t.bundleId}/cancel`).set(bearer(t.admin.token)).send({ reason: 'Road closed' }).expect(200);
    expect(await visible(t.shelter)).toEqual([]);
    expect(await visible(t.donor)).toEqual([]);
    await waitFor(async () => (await Tracking.countDocuments({ bundleId: t.bundleId })) === 0);
  });

  test('an old position is reported as STALE with its time, never as LIVE', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);
    await sendPos(t.vol, POS).expect(200);
    const old = new Date(Date.now() - 10 * 60 * 1000);
    await Tracking.updateMany({ bundleId: t.bundleId }, { $set: { lastUpdatedAt: old } });

    const [v] = await visible(t.shelter);
    expect(v.volunteer.sharing).toBe('STALE');
    expect(new Date(v.volunteer.lastUpdatedAt).getTime()).toBe(old.getTime());
    expect(v.staleAfterSeconds).toBe(90);
    const me = (await request(app).get('/api/tracking/my-location').set(bearer(t.vol.token)).expect(200)).body.data;
    expect(me.state).toBe('STALE');
  });

  test('delivery works the same when the volunteer never shares location', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await deliver(t);
    const b = (await request(app).get(`/api/bundles/${t.bundleId}`).set(bearer(t.admin.token)).expect(200)).body.data;
    expect(b.status).toBe('CONFIRMED');
    expect(await Tracking.countDocuments({})).toBe(0);
  });
});

describe('Tracking: live stream (SSE)', () => {
  test('authorised viewer gets a snapshot on connect and another after the volunteer moves', async () => {
    const t = await scenario();
    await claim(t.vol, t.bundleId);
    await startShare(t.vol).expect(200);

    const server = app.listen(0);
    const { port } = server.address();
    const ctrl = new AbortController();
    try {
      const res = await fetch(`http://127.0.0.1:${port}/api/tracking/stream`, { headers: { Authorization: `Bearer ${t.shelter.token}` }, signal: ctrl.signal });
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/text\/event-stream/);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const nextSnapshot = async () => {
        for (;;) {
          const idx = buf.indexOf('\n\n');
          if (idx !== -1) {
            const block = buf.slice(0, idx);
            buf = buf.slice(idx + 2);
            if (block.startsWith('event: snapshot')) return JSON.parse(block.split('\ndata: ')[1]);
            continue;
          }
          const { value, done } = await reader.read();
          if (done) throw new Error('stream ended');
          buf += decoder.decode(value, { stream: true });
        }
      };
      const first = await nextSnapshot();
      expect(first.views).toHaveLength(1);
      expect(first.views[0].volunteer.sharing).toBe('WAITING');

      await sendPos(t.vol, POS).expect(200);
      const second = await nextSnapshot();
      expect(second.views[0].volunteer).toMatchObject({ sharing: 'LIVE', location: POS });
    } finally {
      ctrl.abort();
      await new Promise((r) => server.close(r));
    }
  });
});
