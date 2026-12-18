'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const engine = require('../src/modules/allocation/engine');
const weather = require('../src/modules/allocation/weather.service');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const DAY = 24 * 60 * 60 * 1000;
const NOW = new Date('2026-12-20T10:00:00Z');

// ---------------------------------------------------------------------------
// Engine (pure functions)
// ---------------------------------------------------------------------------
const worked = () => [
  { shelterId: 'A', needRequestId: 'nA', shelterName: 'Shelter A', peopleServed: 100, quantityNeeded: 80, fulfilledQty: 0, urgency: 'HIGH', lastDeliveryAt: new Date(NOW - 10 * DAY) },
  { shelterId: 'B', needRequestId: 'nB', shelterName: 'Shelter B', peopleServed: 150, quantityNeeded: 30, fulfilledQty: 0, urgency: 'MEDIUM', lastDeliveryAt: new Date(NOW - 3 * DAY) },
  { shelterId: 'C', needRequestId: 'nC', shelterName: 'Shelter C', peopleServed: 80, quantityNeeded: 80, fulfilledQty: 0, urgency: 'CRITICAL', lastDeliveryAt: null },
];

describe('Allocation engine', () => {
  test('worked example from docs/allocation.md: A=43, B=6, C=51', () => {
    const lines = engine.computeAllocation({ stock: 100, candidates: worked(), now: NOW });
    const by = Object.fromEntries(lines.map((l) => [l.shelterId, l]));

    expect(lines.map((l) => l.shelterId)).toEqual(['C', 'A', 'B']);
    expect(by.A.scores).toEqual({ S: 80, P: 100, U: 75, T: 71.43, weatherBoost: 0 });
    expect(by.B.scores).toEqual({ S: 20, P: 37.5, U: 50, T: 21.43, weatherBoost: 0 });
    expect(by.C.scores).toEqual({ S: 100, P: 100, U: 100, T: 100, weatherBoost: 0 });
    expect([by.A.priority, by.B.priority, by.C.priority]).toEqual([83.7, 31.5, 100]);
    expect([by.A.priorityLabel, by.B.priorityLabel, by.C.priorityLabel]).toEqual(['CRITICAL', 'LOW', 'CRITICAL']);
    expect([by.A.exactShare, by.B.exactShare, by.C.exactShare]).toEqual([42.811, 6.042, 51.148]);
    expect([by.A.suggestedQty, by.B.suggestedQty, by.C.suggestedQty]).toEqual([43, 6, 51]);
    expect(by.C.explanation).toBe('Shelter C ranked #1 (priority 100, CRITICAL): 80 of 80 people uncovered (0% coverage), critical urgency, no delivery yet.');
    expect(by.A.explanation).toContain('last delivery 10 days ago');
  });

  test('same inputs give the same output (deterministic)', () => {
    const a = engine.computeAllocation({ stock: 100, candidates: worked(), now: NOW });
    const b = engine.computeAllocation({ stock: 100, candidates: worked().reverse(), now: NOW });
    expect(a).toEqual(b);
  });

  test('stock above total need: everyone gets exactly their unmet need', () => {
    const lines = engine.computeAllocation({ stock: 1000, candidates: worked(), now: NOW });
    expect(lines.map((l) => l.suggestedQty)).toEqual([80, 80, 30]);
  });

  test('a capped shelter frees stock for the others', () => {
    // 180 units: C's share (92.1) exceeds its unmet 80, so C is capped and the
    // rest is split again; then A's share (87.6) caps at 80, and B gets the remaining 20.
    const lines = engine.computeAllocation({ stock: 180, candidates: worked(), now: NOW });
    const by = Object.fromEntries(lines.map((l) => [l.shelterId, l.suggestedQty]));
    expect(by).toEqual({ A: 80, B: 20, C: 80 });
  });

  test('pending bundles reduce unmet need; shelters with nothing unmet are skipped', () => {
    const c = worked();
    c[0].pending = 80; // A fully covered by bundles on the way
    c[1].pending = 10;
    const lines = engine.computeAllocation({ stock: 100, candidates: c, now: NOW });
    expect(lines.map((l) => l.shelterId)).toEqual(['C', 'B']);
    expect(lines.find((l) => l.shelterId === 'B').unmet).toBe(20);
    expect(lines.find((l) => l.shelterId === 'B').explanation).toContain('10 already on the way');
  });

  test('zero stock or no candidates allocate nothing', () => {
    expect(engine.computeAllocation({ stock: 0, candidates: worked(), now: NOW }).every((l) => l.suggestedQty === 0)).toBe(true);
    expect(engine.computeAllocation({ stock: 50, candidates: [], now: NOW })).toEqual([]);
  });

  test('weather boost thresholds and urgency cap at 100', () => {
    expect([engine.weatherBoostFor(4), engine.weatherBoostFor(5), engine.weatherBoostFor(9), engine.weatherBoostFor(10), engine.weatherBoostFor(11), engine.weatherBoostFor(null)]).toEqual([15, 15, 8, 8, 0, 0]);
    const c = worked();
    c.forEach((x) => (x.minTempC = 3));
    const by = Object.fromEntries(engine.computeAllocation({ stock: 100, candidates: c, now: NOW }).map((l) => [l.shelterId, l]));
    expect(by.A.scores.U).toBe(90);
    expect(by.C.scores.U).toBe(100);
    expect(by.A.explanation).toContain('cold-wave forecast (min 3 °C, +15)');
  });

  test('invariants hold on 500 random cases: total = min(stock, Σunmet), each line ≤ unmet, none negative', () => {
    let seed = 42;
    const rnd = (n) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    const urg = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
    for (let k = 0; k < 500; k += 1) {
      const n = 1 + rnd(8);
      const candidates = Array.from({ length: n }, (_, i) => ({
        shelterId: `s${i}`,
        needRequestId: `n${i}`,
        shelterName: `S${i}`,
        peopleServed: 1 + rnd(400),
        quantityNeeded: 1 + rnd(300),
        fulfilledQty: rnd(50),
        pending: rnd(40),
        urgency: urg[rnd(4)],
        lastDeliveryAt: rnd(3) === 0 ? null : new Date(NOW - rnd(30) * DAY),
        minTempC: rnd(2) ? rnd(20) - 5 : null,
      }));
      const stock = rnd(600);
      const lines = engine.computeAllocation({ stock, candidates, now: NOW });
      const total = lines.reduce((s, l) => s + l.suggestedQty, 0);
      expect(total).toBe(Math.min(stock, lines.reduce((s, l) => s + l.unmet, 0)));
      for (const l of lines) {
        expect(Number.isInteger(l.suggestedQty)).toBe(true);
        expect(l.suggestedQty).toBeGreaterThanOrEqual(0);
        expect(l.suggestedQty).toBeLessThanOrEqual(l.unmet);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Weather
// ---------------------------------------------------------------------------
describe('Weather (Open-Meteo, cached)', () => {
  const points = [{ id: 'x', lat: 28.61, lng: 77.21 }];
  const okFetch = jest.fn(async () => ({ ok: true, json: async () => ({ daily: { temperature_2m_min: [7.2, 4.1, 6] } }) }));

  test('WEATHER_MODE=off never calls the API', async () => {
    const fetchImpl = jest.fn();
    const r = await weather.getMinTemps(points, { mode: 'off', fetchImpl });
    expect(r).toMatchObject({ source: 'off', minTemps: { x: null } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('live mode takes the 3-day minimum and caches it for an hour', async () => {
    okFetch.mockClear();
    const r1 = await weather.getMinTemps(points, { mode: 'live', fetchImpl: okFetch });
    expect(r1).toMatchObject({ source: 'open-meteo', minTemps: { x: 4.1 } });
    expect(okFetch.mock.calls[0][0]).toContain('daily=temperature_2m_min&forecast_days=3');
    const r2 = await weather.getMinTemps(points, { mode: 'live', fetchImpl: okFetch });
    expect(r2.minTemps.x).toBe(4.1);
    expect(okFetch).toHaveBeenCalledTimes(1);
    // Older than an hour: refetched.
    await weather.getMinTemps(points, { mode: 'live', fetchImpl: okFetch, now: Date.now() + 61 * 60 * 1000 });
    expect(okFetch).toHaveBeenCalledTimes(2);
  });

  test('API failure never blocks: boost unknown, source "unavailable"', async () => {
    const bad = jest.fn(async () => ({ ok: false, status: 503 }));
    const r = await weather.getMinTemps(points, { mode: 'live', fetchImpl: bad });
    expect(r).toMatchObject({ source: 'unavailable', minTemps: { x: null } });
    const thrown = jest.fn(async () => {
      throw new Error('network down');
    });
    expect((await weather.getMinTemps(points, { mode: 'live', fetchImpl: thrown })).source).toBe('unavailable');
  });
});

// ---------------------------------------------------------------------------
// API: generate / edit / approve / discard, stale detection, concurrency
// ---------------------------------------------------------------------------
async function setupWorkedExample() {
  const admin = await createUser('ADMIN');
  const donor = await createUser('DONOR');
  const Shelter = mongoose.model('Shelter');
  const defs = [
    { key: 'A', people: 80 + 20, need: 80, urgency: 'HIGH', days: 10 },
    { key: 'B', people: 150, need: 30, urgency: 'MEDIUM', days: 3 },
    { key: 'C', people: 80, need: 80, urgency: 'CRITICAL', days: null },
  ];
  const shelters = {};
  for (const d of defs) {
    const u = await createUser('SHELTER');
    const s = await request(app)
      .post('/api/shelters')
      .set(bearer(u.token))
      .send({ name: `Shelter ${d.key}`, address: 'Delhi', location: { lat: 28.6, lng: 77.2 }, peopleServed: d.people })
      .expect(201);
    await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
    await Shelter.updateOne({ _id: s.body.data._id }, { lastDeliveryAt: d.days === null ? null : new Date(Date.now() - d.days * DAY) });
    const n = await request(app).post('/api/needs').set(bearer(u.token)).send({ category: 'BLANKET', quantityNeeded: d.need, urgency: d.urgency }).expect(201);
    shelters[d.key] = { ...u, shelterId: s.body.data._id, needId: n.body.data._id };
  }
  // 100 blankets from three donations (FIFO order: 40, 35, 25).
  const donationIds = [];
  for (const q of [40, 35, 25]) {
    const d = await request(app).post('/api/donations').set(bearer(donor.token)).send({ items: [{ category: 'BLANKET', quantity: q, condition: 'NEW' }] }).expect(201);
    await request(app)
      .post(`/api/donations/${d.body.data._id}/verify`)
      .set(bearer(admin.token))
      .send({ acceptedItems: [{ category: 'BLANKET', quantity: q }] })
      .expect(200);
    donationIds.push(d.body.data._id);
  }
  return { admin, donor, shelters, donationIds };
}

const stockOf = async (token, category = 'BLANKET') => {
  const res = await request(app).get('/api/inventory').set(bearer(token)).expect(200);
  return res.body.data.find((r) => r.category === category);
};

const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    if (await fn()) return;
    if (Date.now() > end) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 25));
  }
};

const generate = (token) => request(app).post('/api/allocations/generate').set(bearer(token)).send({ category: 'BLANKET' });

describe('Allocation API', () => {
  test('admin only', async () => {
    for (const role of ['DONOR', 'SHELTER', 'VOLUNTEER']) {
      const u = await createUser(role);
      await request(app).get('/api/allocations').set(bearer(u.token)).expect(403);
      await request(app).post('/api/allocations/generate').set(bearer(u.token)).send({ category: 'BLANKET' }).expect(403);
    }
    await request(app).get('/api/allocations').expect(401);
  });

  test('priority preview and generate reproduce the worked example', async () => {
    const { admin, shelters } = await setupWorkedExample();
    const prev = await request(app).get('/api/allocations/priority?category=BLANKET').set(bearer(admin.token)).expect(200);
    expect(prev.body.data.lines.map((l) => l.shelterName)).toEqual(['Shelter C', 'Shelter A', 'Shelter B']);
    expect(prev.body.data.weather.source).toBe('off');

    const res = await generate(admin.token);
    expect(res.status).toBe(201);
    const run = res.body.data;
    expect(run.status).toBe('DRAFT');
    expect(run.stockAtRun).toBe(100);
    const qty = Object.fromEntries(run.lines.map((l) => [l.shelterId.name, l.finalQty]));
    expect(qty).toEqual({ 'Shelter A': 43, 'Shelter B': 6, 'Shelter C': 51 });
    expect(run.lines[0].shelterId._id).toBe(shelters.C.shelterId);

    // Nothing reserved until approval.
    expect(await stockOf(admin.token)).toMatchObject({ available: 100, reserved: 0 });
  });

  test('generate with no stock or no need → 409 NOTHING_TO_ALLOCATE', async () => {
    const admin = await createUser('ADMIN');
    let res = await generate(admin.token);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('NOTHING_TO_ALLOCATE');
    await request(app).post('/api/inventory/adjust').set(bearer(admin.token)).send({ category: 'BLANKET', delta: 10, note: 'found in store' }).expect(200);
    res = await generate(admin.token);
    expect(res.body.error.code).toBe('NOTHING_TO_ALLOCATE');
  });

  test('edit lines: limits checked, then approve reserves stock and creates bundles with FIFO attribution', async () => {
    const { admin, shelters, donationIds } = await setupWorkedExample();
    const run = (await generate(admin.token)).body.data;

    let res = await request(app).patch(`/api/allocations/${run._id}/lines`).set(bearer(admin.token)).send({ lines: [{ shelterId: shelters.B.shelterId, finalQty: 31 }] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('QTY_EXCEEDS_UNMET');

    res = await request(app).patch(`/api/allocations/${run._id}/lines`).set(bearer(admin.token)).send({ lines: [{ shelterId: shelters.B.shelterId, finalQty: 30 }] });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('QTY_EXCEEDS_STOCK'); // 43 + 30 + 51 = 124 > 100

    res = await request(app)
      .patch(`/api/allocations/${run._id}/lines`)
      .set(bearer(admin.token))
      .send({ lines: [{ shelterId: shelters.B.shelterId, finalQty: 10 }, { shelterId: shelters.A.shelterId, finalQty: 39 }] });
    expect(res.status).toBe(200);

    res = await request(app).post(`/api/allocations/${run._id}/approve`).set(bearer(admin.token));
    expect(res.status).toBe(200);
    expect(res.body.data.run.status).toBe('APPROVED');
    const bundles = res.body.data.bundles;
    expect(bundles).toHaveLength(3);
    expect(bundles.reduce((s, b) => s + b.quantity, 0)).toBe(100);
    bundles.forEach((b) => expect(b.code).toMatch(/^BR-[2-9A-HJ-NP-Z]{6}$/));
    expect(res.body.data.run.bundles).toHaveLength(3);
    expect(JSON.stringify(res.body)).not.toMatch(/qrNonce/);

    expect(await stockOf(admin.token)).toMatchObject({ available: 0, reserved: 100 });
    const ledger = await request(app).get('/api/inventory/ledger?type=RESERVE').set(bearer(admin.token)).expect(200);
    expect(ledger.body.data).toHaveLength(1);
    expect(ledger.body.data[0]).toMatchObject({ quantity: 100, refType: 'AllocationRun' });

    // FIFO: the oldest donation is used up first, every unit attributed exactly once.
    const attrs = await mongoose.model('DonationAttribution').find().lean();
    const perDonation = Object.fromEntries(donationIds.map((id) => [id, 0]));
    attrs.forEach((a) => (perDonation[String(a.donationId)] += a.quantity));
    expect(donationIds.map((id) => perDonation[id])).toEqual([40, 35, 25]);

    // Bundles are now "pending" for those shelters: unmet need drops.
    const prev = await request(app).get('/api/allocations/priority?category=BLANKET').set(bearer(admin.token)).expect(200);
    const unmet = Object.fromEntries(prev.body.data.lines.map((l) => [l.shelterName, l.unmet]));
    expect(unmet).toEqual({ 'Shelter A': 41, 'Shelter B': 20, 'Shelter C': 29 });

    // Already approved: approve, edit and discard are refused.
    res = await request(app).post(`/api/allocations/${run._id}/approve`).set(bearer(admin.token));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('ALREADY_PROCESSED');
    res = await request(app).post(`/api/allocations/${run._id}/discard`).set(bearer(admin.token));
    expect(res.body.error.code).toBe('ALREADY_PROCESSED');
  });

  test('a need change marks the draft STALE and approval is refused', async () => {
    const { admin, shelters } = await setupWorkedExample();
    const run = (await generate(admin.token)).body.data;
    await request(app).patch(`/api/needs/${shelters.B.needId}`).set(bearer(shelters.B.token)).send({ quantityNeeded: 5 }).expect(200);

    const Run = mongoose.model('AllocationRun');
    await waitFor(async () => (await Run.findById(run._id).lean()).status === 'STALE');
    const res = await request(app).post(`/api/allocations/${run._id}/approve`).set(bearer(admin.token));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STALE_ALLOCATION');
    expect(await stockOf(admin.token)).toMatchObject({ available: 100, reserved: 0 });

    // A stale run can be discarded; a new draft reflects the new need.
    await request(app).post(`/api/allocations/${run._id}/discard`).set(bearer(admin.token)).expect(200);
    const fresh = (await generate(admin.token)).body.data;
    expect(fresh.lines.find((l) => l.shelterId.name === 'Shelter B').unmet).toBe(5);
  });

  test('generating a new draft makes the older draft STALE', async () => {
    const { admin } = await setupWorkedExample();
    const first = (await generate(admin.token)).body.data;
    const second = (await generate(admin.token)).body.data;
    const list = await request(app).get('/api/allocations?category=BLANKET').set(bearer(admin.token)).expect(200);
    const status = Object.fromEntries(list.body.data.map((r) => [r._id, r.status]));
    expect(status[first._id]).toBe('STALE');
    expect(status[second._id]).toBe('DRAFT');
    expect(list.body.data[0]).toMatchObject({ totalQty: 100, shelters: 3 });
  });

  test('approval re-checks live need inside the transaction even before the stale event lands', async () => {
    const { admin, shelters } = await setupWorkedExample();
    const run = (await generate(admin.token)).body.data;
    // Change the need directly in the DB (no event): only the in-transaction check can catch it.
    await mongoose.model('NeedRequest').updateOne({ _id: shelters.C.needId }, { quantityNeeded: 10 });
    const res = await request(app).post(`/api/allocations/${run._id}/approve`).set(bearer(admin.token));
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('STALE_ALLOCATION');
    expect(await stockOf(admin.token)).toMatchObject({ available: 100, reserved: 0 });
    expect(await mongoose.model('Bundle').countDocuments()).toBe(0);
    expect((await mongoose.model('AllocationRun').findById(run._id).lean()).status).toBe('STALE');
  });

  test('double approve (5 concurrent clicks): exactly one wins, stock reserved once', async () => {
    const { admin } = await setupWorkedExample();
    const run = (await generate(admin.token)).body.data;
    const results = await Promise.all(Array.from({ length: 5 }, () => request(app).post(`/api/allocations/${run._id}/approve`).set(bearer(admin.token))));
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 200)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(4);
    results.filter((r) => r.status === 409).forEach((r) => expect(['ALREADY_PROCESSED', 'CONCURRENT_MODIFICATION']).toContain(r.body.error.code));
    expect(await stockOf(admin.token)).toMatchObject({ available: 0, reserved: 100 });
    expect(await mongoose.model('Bundle').countDocuments()).toBe(3);
  });

  test('two different drafts racing for the same stock: one wins, stock never goes negative', async () => {
    const { admin } = await setupWorkedExample();
    const Run = mongoose.model('AllocationRun');
    const run1 = (await generate(admin.token)).body.data;
    // Clone a second DRAFT directly (generate would mark the first STALE).
    const doc = await Run.findById(run1._id).lean();
    delete doc._id;
    const run2 = await Run.create({ ...doc, status: 'DRAFT' });

    const [r1, r2] = await Promise.all([
      request(app).post(`/api/allocations/${run1._id}/approve`).set(bearer(admin.token)),
      request(app).post(`/api/allocations/${run2._id}/approve`).set(bearer(admin.token)),
    ]);
    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
    const loser = r1.status === 409 ? r1 : r2;
    expect(['INSUFFICIENT_STOCK', 'STALE_ALLOCATION', 'CONCURRENT_MODIFICATION', 'ALREADY_PROCESSED']).toContain(loser.body.error.code);
    expect(await stockOf(admin.token)).toMatchObject({ available: 0, reserved: 100 });
    expect(await mongoose.model('Bundle').countDocuments()).toBe(3);
    expect(await Run.countDocuments({ status: 'APPROVED' })).toBe(1);
  });

  test('approve with every quantity 0 is refused; discard works', async () => {
    const { admin, shelters } = await setupWorkedExample();
    const run = (await generate(admin.token)).body.data;
    await request(app)
      .patch(`/api/allocations/${run._id}/lines`)
      .set(bearer(admin.token))
      .send({ lines: Object.values(shelters).map((s) => ({ shelterId: s.shelterId, finalQty: 0 })) })
      .expect(200);
    const res = await request(app).post(`/api/allocations/${run._id}/approve`).set(bearer(admin.token));
    expect(res.status).toBe(400);
    const d = await request(app).post(`/api/allocations/${run._id}/discard`).set(bearer(admin.token)).expect(200);
    expect(d.body.data.status).toBe('DISCARDED');
  });
});
