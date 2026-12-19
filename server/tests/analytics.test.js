'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const { seedDatabase } = require('../src/seed/seed');
const { signAccessToken } = require('../src/modules/auth');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const get = (url, token) => request(app).get(url).set(bearer(token)).expect(200).then((r) => r.body.data);

describe('Seed data is internally consistent', () => {
  test('ledger sums equal inventory; worked example still holds; history is complete', async () => {
    const { admin } = await seedDatabase();
    const token = signAccessToken(admin);

    // Inventory buckets must equal what the append-only ledger says.
    const ledger = await mongoose.model('InventoryLedger').find().lean();
    const stock = await get('/api/inventory', token);
    for (const row of stock) {
      const entries = ledger.filter((e) => e.category === row.category);
      const sum = (t) => entries.filter((e) => e.type === t).reduce((s, e) => s + e.quantity, 0);
      const received = sum('DONATION_IN') + sum('ADJUST');
      const reserved = sum('RESERVE') - sum('RELEASE') - sum('DISTRIBUTE');
      expect([row.category, row.available + row.reserved + row.distributed]).toEqual([row.category, received]);
      expect([row.category, row.reserved]).toEqual([row.category, reserved]);
      expect([row.category, row.distributed]).toEqual([row.category, sum('DISTRIBUTE')]);
    }

    // History must not disturb today's demo: the worked example (A=43, B=6, C=51).
    const preview = await get('/api/allocations/priority?category=BLANKET', token);
    expect(preview.stock.available).toBe(100);
    const qty = Object.fromEntries(preview.lines.map((l) => [l.shelterName.replace(/^\[Seed\] Shelter (\w).*/, '$1'), l.suggestedQty]));
    expect(qty).toEqual({ A: 43, B: 6, C: 51 });

    // Every confirmed seed bundle is fully attributed to donations.
    const bundles = await mongoose.model('Bundle').find({ status: 'CONFIRMED' }).lean();
    expect(bundles).toHaveLength(9);
    const attrs = await mongoose.model('DonationAttribution').find().lean();
    for (const b of bundles) {
      expect(attrs.filter((a) => String(a.bundleId) === String(b._id)).reduce((s, a) => s + a.quantity, 0)).toBe(b.quantity);
    }
  });
});

describe('GiveLoop seed data', () => {
  test('reservations match accepted offers; demo states exist; seeding twice is idempotent', async () => {
    await seedDatabase();
    const first = await mongoose.model('Offer').countDocuments();
    await seedDatabase();
    const Offer = mongoose.model('Offer');
    expect(await Offer.countDocuments()).toBe(first);
    const offers = await Offer.find({ isSeed: true }).lean();
    const needs = await mongoose.model('NeedRequest').find({ reservedQty: { $gt: 0 } }).lean();
    for (const n of needs) {
      const held = offers.filter((o) => String(o.needRequestId) === String(n._id)).reduce((s, o) => s + (o.reservedQty || 0), 0);
      expect([String(n._id), n.reservedQty]).toEqual([String(n._id), held]);
    }
    const failed = offers.find((o) => o.actionReason === 'FAILED_PICKUPS');
    expect(failed).toMatchObject({ status: 'ACTION_REQUIRED', failedPickupAttempts: 3 });
    expect(failed.auditLog).toHaveLength(3);
    const certs = offers.filter((o) => o.certificateNo);
    expect(certs).toHaveLength(2);
    const donor = await mongoose.model('User').findById(certs[0].donorId).lean();
    expect(donor.name).toBe('[Seed] Ayush Gusain');
    const res = await request(app).get(`/api/public/certificates/${certs[0].certificateNo}`).expect(200);
    expect(res.body.data).toMatchObject({ donor: 'A. G.', sample: true });
    await request(app).get(`/api/public/certificates/${certs[0].certificateNo}/qr.svg`).expect(200).expect('Content-Type', /svg/);
  });
});

describe('Analytics', () => {
  test('admin only; public impact needs no login and exposes no personal data', async () => {
    const donor = await createUser('DONOR');
    await request(app).get('/api/analytics/overview').set(bearer(donor.token)).expect(403);
    await request(app).get('/api/analytics/overview').expect(401);

    const { admin } = await seedDatabase();
    const res = await request(app).get('/api/public/impact').expect(200);
    const body = JSON.stringify(res.body);
    expect(body).not.toMatch(/@|Seed|Shelter|passwordHash|_id/);
    expect(res.body.data).toMatchObject({ itemsDistributed: 155, deliveriesConfirmed: 9, sheltersServed: 2, donors: 3 });
    expect(res.headers['cache-control']).toContain('max-age=30');
    expect(admin).toBeTruthy();
  });

  test('overview, stock, demand and trend are computed from the seeded data', async () => {
    const { admin } = await seedDatabase();
    const token = signAccessToken(admin);

    const o = await get('/api/analytics/overview', token);
    expect(o.donations).toEqual({ PENDING: 1, VERIFIED: 12, REJECTED: 0 });
    // Delhi worked example (3 verified + 1 pending) plus the 3 verified Dehradun GiveLoop NGOs.
    expect(o.shelters).toEqual({ verified: 6, pending: 1 });
    // Delhi: 4 needs / 210 units; Dehradun: 6 open requirements / 180 units still to receive.
    expect(o.needs).toEqual({ active: 10, unitsOutstanding: 390, sheltersWithNeeds: 6 });
    expect(o.delivered).toEqual({ items: 155, deliveries: 9, shelters: 2 });
    expect(o.bundles).toMatchObject({ CONFIRMED: 9, onTheWay: 0 });
    expect(o.stock).toEqual({ available: 155, reserved: 0, distributed: 155 });
    expect(o.volunteers).toEqual({ volunteers: 4, availableVolunteers: 3 });

    const stock = await get('/api/analytics/category-stock', token);
    expect(stock.find((r) => r.category === 'BLANKET')).toMatchObject({ available: 100, distributed: 90 });

    const trend = await get('/api/analytics/distribution-trend', token);
    expect(trend).toHaveLength(30);
    expect(trend.reduce((s, d) => s + d.quantity, 0)).toBe(155);
    expect(trend.filter((d) => d.quantity > 0)).toHaveLength(9);
    expect(trend[29].date).toBe(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()));
    await request(app).get('/api/analytics/distribution-trend?days=500').set(bearer(token)).expect(400);

    const demand = await get('/api/analytics/shelter-demand', token);
    expect(demand.map((d) => [d.name.replace(/^\[Seed\] Shelter (\w).*/, '$1').replace(/^\[Seed\] (\w+).*/, '$1'), d.needed, d.fulfilled, d.onTheWay, d.stillNeeded])).toEqual([
      ['C', 100, 0, 0, 100],
      ['A', 80, 0, 0, 80],
      ['Doon', 70, 0, 0, 70],
      ['Rajpur', 65, 10, 0, 55],
      ['Rispana', 55, 0, 0, 55],
      ['B', 30, 0, 0, 30],
    ]);
  });
});
