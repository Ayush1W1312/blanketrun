'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const eventBus = require('../src/shared/events/eventBus');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');
const { snapshotListeners } = require('./helpers/events');

const removeTestListeners = snapshotListeners();

beforeAll(startDB);
afterEach(async () => {
  removeTestListeners();
  await clearDB();
});
afterAll(stopDB);

const shelterBody = { name: 'Hope Shelter', address: 'Ring Road, Delhi', location: { lat: 28.6, lng: 77.2 }, peopleServed: 80 };

async function shelterUser() {
  const u = await createUser('SHELTER');
  const res = await request(app).post('/api/shelters').set(bearer(u.token)).send(shelterBody).expect(201);
  return { ...u, shelter: res.body.data };
}

async function donate(token, items = [{ category: 'BLANKET', quantity: 60, condition: 'NEW' }, { category: 'JACKET', quantity: 10, condition: 'GOOD' }]) {
  const res = await request(app).post('/api/donations').set(bearer(token)).send({ items, pickupAddress: 'Lajpat Nagar' });
  expect(res.status).toBe(201);
  return res.body.data;
}

const stock = async (token) => {
  const res = await request(app).get('/api/inventory').set(bearer(token)).expect(200);
  return Object.fromEntries(res.body.data.map((r) => [r.category, r]));
};

describe('Shelters', () => {
  test('shelter user creates one profile (unverified) and it is linked to the user', async () => {
    const s = await shelterUser();
    expect(s.shelter.verified).toBe(false);
    expect(s.shelter.location.coordinates).toEqual([77.2, 28.6]);
    const me = await request(app).get('/api/auth/me').set(bearer(s.token));
    expect(me.body.data.shelterId).toBe(s.shelter._id);

    const again = await request(app).post('/api/shelters').set(bearer(s.token)).send(shelterBody);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('SHELTER_EXISTS');
  });

  test('non-admins only see verified shelters with limited fields; admin sees all and verifies', async () => {
    const s = await shelterUser();
    const donor = await createUser('DONOR');
    const admin = await createUser('ADMIN');

    let res = await request(app).get('/api/shelters').set(bearer(donor.token));
    expect(res.body.data).toHaveLength(0);

    res = await request(app).get('/api/shelters?verified=false').set(bearer(admin.token));
    expect(res.body.data).toHaveLength(1);

    await request(app).post(`/api/shelters/${s.shelter._id}/verify`).set(bearer(donor.token)).expect(403);
    res = await request(app).post(`/api/shelters/${s.shelter._id}/verify`).set(bearer(admin.token)).expect(200);
    expect(res.body.data.verified).toBe(true);

    res = await request(app).get('/api/shelters').set(bearer(donor.token));
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].adminUserId).toBeUndefined();
    expect(res.body.data[0].currentStock).toBeUndefined();
  });

  test('a shelter cannot read or edit another shelter', async () => {
    const a = await shelterUser();
    const b = await shelterUser();
    await request(app).get(`/api/shelters/${b.shelter._id}`).set(bearer(a.token)).expect(403);
    await request(app).patch(`/api/shelters/${b.shelter._id}`).set(bearer(a.token)).send({ peopleServed: 5 }).expect(403);
    const ok = await request(app).patch(`/api/shelters/${a.shelter._id}`).set(bearer(a.token)).send({ peopleServed: 120, currentStock: { BLANKET: 7 } });
    expect(ok.status).toBe(200);
    expect(ok.body.data.peopleServed).toBe(120);
    expect(ok.body.data.currentStock.BLANKET).toBe(7);
  });
});

describe('Donations -> inventory + ledger', () => {
  test('donor submits; admin verifies a partial quantity; inventory and ledger match', async () => {
    const donor = await createUser('DONOR');
    const admin = await createUser('ADMIN');
    const events = [];
    eventBus.on(eventBus.EVENTS.DONATION_VERIFIED, (p) => events.push(['donation.verified', p]));
    eventBus.on(eventBus.EVENTS.INVENTORY_CHANGED, (p) => events.push(['inventory.changed', p]));

    const d = await donate(donor.token);
    expect(d.status).toBe('PENDING');

    const res = await request(app)
      .post(`/api/donations/${d._id}/verify`)
      .set(bearer(admin.token))
      .send({ acceptedItems: [{ category: 'BLANKET', quantity: 55 }, { category: 'JACKET', quantity: 10 }] });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('VERIFIED');
    expect(res.body.data.statusHistory.map((h) => h.status)).toEqual(['PENDING', 'VERIFIED']);

    const s = await stock(admin.token);
    expect(s.BLANKET).toMatchObject({ available: 55, reserved: 0, distributed: 0 });
    expect(s.JACKET.available).toBe(10);

    const ledger = await request(app).get('/api/inventory/ledger').set(bearer(admin.token));
    expect(ledger.body.data).toHaveLength(2);
    for (const e of ledger.body.data) {
      expect(e.type).toBe('DONATION_IN');
      expect(e.refType).toBe('Donation');
      expect(e.refId).toBe(d._id);
    }
    expect(ledger.body.data.map((e) => e.quantity).sort((a, b) => a - b)).toEqual([10, 55]);

    await new Promise((r) => setImmediate(r));
    expect(events.map((e) => e[0]).sort()).toEqual(['donation.verified', 'inventory.changed', 'inventory.changed']);
  });

  test('cannot accept more than offered or a category that was not offered', async () => {
    const donor = await createUser('DONOR');
    const admin = await createUser('ADMIN');
    const d = await donate(donor.token);
    let res = await request(app).post(`/api/donations/${d._id}/verify`).set(bearer(admin.token)).send({ acceptedItems: [{ category: 'BLANKET', quantity: 61 }] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ACCEPTED_EXCEEDS_OFFERED');
    res = await request(app).post(`/api/donations/${d._id}/verify`).set(bearer(admin.token)).send({ acceptedItems: [{ category: 'SWEATER', quantity: 1 }] });
    expect(res.body.error.code).toBe('ACCEPTED_EXCEEDS_OFFERED');
    expect((await stock(admin.token)).BLANKET.available).toBe(0);
  });

  test('verifying twice (even concurrently) adds stock only once', async () => {
    const donor = await createUser('DONOR');
    const admin = await createUser('ADMIN');
    const d = await donate(donor.token, [{ category: 'BLANKET', quantity: 30, condition: 'NEW' }]);
    const body = { acceptedItems: [{ category: 'BLANKET', quantity: 30 }] };
    const [a, b] = await Promise.all([
      request(app).post(`/api/donations/${d._id}/verify`).set(bearer(admin.token)).send(body),
      request(app).post(`/api/donations/${d._id}/verify`).set(bearer(admin.token)).send(body),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect((await stock(admin.token)).BLANKET.available).toBe(30);
    expect(await mongoose.model('InventoryLedger').countDocuments()).toBe(1);

    const third = await request(app).post(`/api/donations/${d._id}/reject`).set(bearer(admin.token)).send({ reason: 'too late' });
    expect(third.status).toBe(409);
    expect(third.body.error.code).toBe('DONATION_ALREADY_PROCESSED');
  });

  test('reject records the reason and does not touch inventory', async () => {
    const donor = await createUser('DONOR');
    const admin = await createUser('ADMIN');
    const d = await donate(donor.token);
    const res = await request(app).post(`/api/donations/${d._id}/reject`).set(bearer(admin.token)).send({ reason: 'Items were wet' });
    expect(res.body.data).toMatchObject({ status: 'REJECTED', rejectionReason: 'Items were wet' });
    expect((await stock(admin.token)).BLANKET.available).toBe(0);
  });

  test('donors see only their own donations and timelines', async () => {
    const d1 = await createUser('DONOR');
    const d2 = await createUser('DONOR');
    const mine = await donate(d1.token);
    await donate(d2.token);
    const list = await request(app).get('/api/donations').set(bearer(d1.token));
    expect(list.body.data).toHaveLength(1);
    await request(app).get(`/api/donations/${mine._id}/timeline`).set(bearer(d2.token)).expect(403);
    const tl = await request(app).get(`/api/donations/${mine._id}/timeline`).set(bearer(d1.token)).expect(200);
    expect(tl.body.data.entries[0]).toMatchObject({ type: 'PENDING', title: 'Donation submitted' });
    expect(tl.body.data).toMatchObject({ distributionAvailable: true, distribution: [] }); // not allocated yet
  });

  test('only donors can donate; validation rejects bad items', async () => {
    const vol = await createUser('VOLUNTEER');
    await request(app).post('/api/donations').set(bearer(vol.token)).send({ items: [{ category: 'BLANKET', quantity: 1, condition: 'NEW' }] }).expect(403);
    const donor = await createUser('DONOR');
    const bad = await request(app).post('/api/donations').set(bearer(donor.token)).send({ items: [{ category: 'TENT', quantity: 0, condition: 'NEW' }] });
    expect(bad.status).toBe(400);
  });
});

describe('Inventory adjust', () => {
  test('adjustments are logged and cannot make stock negative', async () => {
    const admin = await createUser('ADMIN');
    let res = await request(app).post('/api/inventory/adjust').set(bearer(admin.token)).send({ category: 'SWEATER', delta: 12, note: 'Found a box in storage' });
    expect(res.body.data.available).toBe(12);
    res = await request(app).post('/api/inventory/adjust').set(bearer(admin.token)).send({ category: 'SWEATER', delta: -20, note: 'Damaged' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    res = await request(app).post('/api/inventory/adjust').set(bearer(admin.token)).send({ category: 'SWEATER', delta: -2 });
    expect(res.status).toBe(400); // note is required
    await request(app).post('/api/inventory/adjust').set(bearer(admin.token)).send({ category: 'SWEATER', delta: -2, note: 'Damaged' }).expect(200);

    const ledger = await request(app).get('/api/inventory/ledger?type=ADJUST').set(bearer(admin.token));
    expect(ledger.body.data.map((e) => e.quantity)).toEqual([-2, 12]);
    expect((await stock(admin.token)).SWEATER.available).toBe(10);
  });

  test('inventory endpoints are admin only', async () => {
    const donor = await createUser('DONOR');
    await request(app).get('/api/inventory').set(bearer(donor.token)).expect(403);
  });
});

describe('Needs', () => {
  test('shelter posts a need, cannot post a second active one for the same category, updates it with history', async () => {
    const s = await shelterUser();
    const events = [];
    eventBus.on(eventBus.EVENTS.NEED_UPDATED, (p) => events.push(p));

    const res = await request(app).post('/api/needs').set(bearer(s.token)).send({ category: 'BLANKET', quantityNeeded: 40, urgency: 'HIGH' });
    expect(res.status).toBe(201);
    const need = res.body.data;

    const dup = await request(app).post('/api/needs').set(bearer(s.token)).send({ category: 'BLANKET', quantityNeeded: 5, urgency: 'LOW' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe('NEED_EXISTS');
    expect(dup.body.error.details.needId).toBe(need._id);

    const upd = await request(app).patch(`/api/needs/${need._id}`).set(bearer(s.token)).send({ quantityNeeded: 60, urgency: 'CRITICAL' });
    expect(upd.status).toBe(200);
    const last = upd.body.data.statusHistory.at(-1);
    expect(last).toMatchObject({ oldQty: 40, newQty: 60, urgency: 'CRITICAL' });

    await new Promise((r) => setImmediate(r));
    expect(events.map((e) => [e.oldQty, e.newQty])).toEqual([[0, 40], [40, 60]]);
  });

  test('cancelled need is closed; a new one can then be posted', async () => {
    const s = await shelterUser();
    const n = (await request(app).post('/api/needs').set(bearer(s.token)).send({ category: 'JACKET', quantityNeeded: 10, urgency: 'LOW' })).body.data;
    await request(app).patch(`/api/needs/${n._id}`).set(bearer(s.token)).send({ status: 'CANCELLED' }).expect(200);
    const again = await request(app).patch(`/api/needs/${n._id}`).set(bearer(s.token)).send({ quantityNeeded: 3 });
    expect(again.body.error.code).toBe('NEED_CLOSED');
    await request(app).post('/api/needs').set(bearer(s.token)).send({ category: 'JACKET', quantityNeeded: 8, urgency: 'LOW' }).expect(201);
  });

  test('a shelter cannot edit another shelter\'s need; admin lists all with shelter names', async () => {
    const a = await shelterUser();
    const b = await shelterUser();
    const n = (await request(app).post('/api/needs').set(bearer(a.token)).send({ category: 'BLANKET', quantityNeeded: 10, urgency: 'LOW' })).body.data;
    await request(app).patch(`/api/needs/${n._id}`).set(bearer(b.token)).send({ quantityNeeded: 1 }).expect(404);
    const admin = await createUser('ADMIN');
    const list = await request(app).get('/api/needs?status=ACTIVE').set(bearer(admin.token));
    expect(list.body.data[0].shelterId.name).toBe('Hope Shelter');
  });

  test('validation: quantity must be >= 1 and category valid; shelter profile required', async () => {
    const s = await shelterUser();
    await request(app).post('/api/needs').set(bearer(s.token)).send({ category: 'BLANKET', quantityNeeded: 0, urgency: 'LOW' }).expect(400);
    await request(app).post('/api/needs').set(bearer(s.token)).send({ category: 'TENT', quantityNeeded: 4, urgency: 'LOW' }).expect(400);
    const noProfile = await createUser('SHELTER');
    const r = await request(app).post('/api/needs').set(bearer(noProfile.token)).send({ category: 'BLANKET', quantityNeeded: 4, urgency: 'LOW' });
    expect(r.status).toBe(404);
  });

  test('POST /needs/parse returns a draft and saves nothing', async () => {
    const s = await shelterUser();
    const res = await request(app).post('/api/needs/parse').set(bearer(s.token)).send({ text: '40 kambal chahiye urgent' });
    expect(res.status).toBe(200);
    expect(res.body.data.items[0]).toMatchObject({ category: 'BLANKET', quantityNeeded: 40, urgency: 'HIGH' });
    expect(await mongoose.model('NeedRequest').countDocuments()).toBe(0);
  });

  test('integration: listActiveNeeds only includes verified shelters; applyNeedFulfillment updates status', async () => {
    const needs = require('../src/modules/needs');
    const verified = await shelterUser();
    const unverified = await shelterUser();
    const admin = await createUser('ADMIN');
    await request(app).post(`/api/shelters/${verified.shelter._id}/verify`).set(bearer(admin.token)).expect(200);
    const n = (await request(app).post('/api/needs').set(bearer(verified.token)).send({ category: 'BLANKET', quantityNeeded: 10, urgency: 'HIGH' })).body.data;
    await request(app).post('/api/needs').set(bearer(unverified.token)).send({ category: 'BLANKET', quantityNeeded: 10, urgency: 'HIGH' }).expect(201);

    const active = await needs.listActiveNeeds('BLANKET');
    expect(active).toHaveLength(1);
    expect(String(active[0].shelterId)).toBe(verified.shelter._id);
    expect(active[0].shelter.peopleServed).toBe(80);

    expect((await needs.applyNeedFulfillment(n._id, 4)).status).toBe('PARTIALLY_FULFILLED');
    expect((await needs.applyNeedFulfillment(n._id, 6)).status).toBe('FULFILLED');
    expect(await needs.listActiveNeeds('BLANKET')).toHaveLength(0);
  });
});
