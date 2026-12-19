'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const { withTransaction } = require('../src/shared/utils/transaction');
const eventBus = require('../src/shared/events/eventBus');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

describe('Common API conventions', () => {
  test('health check uses the success envelope', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ success: true, data: { status: 'ok' } });
  });

  test('unknown route -> 404 error envelope', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, error: { code: 'ROUTE_NOT_FOUND', message: expect.any(String) } });
  });

  test('malformed JSON -> 400 INVALID_JSON, not 500', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });

  test('every module is built: no route answers 501 NOT_IMPLEMENTED', async () => {
    const { token } = await createUser('ADMIN');
    const urls = ['/api/allocations', '/api/bundles', '/api/notifications', '/api/analytics/overview', '/api/analytics/category-stock', '/api/analytics/shelter-demand', '/api/analytics/distribution-trend', '/api/public/impact'];
    for (const url of urls) {
      const res = await request(app).get(url).set('Authorization', `Bearer ${token}`);
      expect([url, res.status]).toEqual([url, 200]);
    }
  });

  test('security headers are set', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });
});

describe('Models and indexes', () => {
  test('all 20 models are registered', () => {
    expect(Object.keys(mongoose.models).sort()).toEqual(
      [
        'AllocationRun', 'Bundle', 'Dispute', 'Distribution', 'Donation', 'DonationAttribution', 'Inventory', 'InventoryLedger', 'Review', 'ShelterDocument',
        'NeedRequest', 'Notification', 'Offer', 'OfferMessage', 'OfferPhoto', 'Shelter', 'Tracking', 'User', 'VerificationLog', 'WeatherCache',
      ].sort(),
    );
  });

  test('key indexes exist', async () => {
    const names = async (model) => (await mongoose.model(model).collection.indexes()).map((i) => Object.keys(i.key).join(','));
    expect(await names('User')).toContain('email');
    expect(await names('Shelter')).toContain('location');
    expect(await names('Inventory')).toContain('category');
    expect(await names('Bundle')).toEqual(expect.arrayContaining(['code', 'status', 'volunteerId', 'shelterId']));
    expect(await names('Notification')).toContain('userId,read,createdAt');
  });

  test('inventory rejects negative values on save', async () => {
    const Inventory = mongoose.model('Inventory');
    await expect(Inventory.create({ category: 'BLANKET', available: -1 })).rejects.toThrow(/negative/);
  });

  test('inventory category is unique', async () => {
    const Inventory = mongoose.model('Inventory');
    await Inventory.create({ category: 'JACKET' });
    await expect(Inventory.create({ category: 'JACKET' })).rejects.toMatchObject({ code: 11000 });
  });

  test('ledger is append-only', async () => {
    const Ledger = mongoose.model('InventoryLedger');
    const entry = await Ledger.create({ category: 'BLANKET', type: 'DONATION_IN', quantity: 5, refType: 'Manual' });
    await expect(Ledger.updateOne({ _id: entry._id }, { quantity: 50 })).rejects.toThrow(/append-only/);
    await expect(Ledger.deleteOne({ _id: entry._id })).rejects.toThrow(/append-only/);
  });

  test('only one active need per shelter per category; closed needs do not block', async () => {
    const Need = mongoose.model('NeedRequest');
    const shelterId = new mongoose.Types.ObjectId();
    const base = { shelterId, category: 'BLANKET', quantityNeeded: 10, urgency: 'HIGH' };
    await Need.create({ ...base, status: 'FULFILLED' });
    await Need.create(base);
    await expect(Need.create(base)).rejects.toMatchObject({ code: 11000 });
    await Need.create({ ...base, category: 'JACKET' });
  });

  test('bundle secrets are never serialized', async () => {
    const Bundle = mongoose.model('Bundle');
    const b = await Bundle.create({
      code: 'BR-TEST', category: 'BLANKET', quantity: 3, shelterId: new mongoose.Types.ObjectId(),
      qrNonce: 'secret-nonce', deliveryOtpHash: 'secret-hash',
    });
    const json = JSON.stringify(b.toJSON());
    expect(json).not.toContain('secret-nonce');
    expect(json).not.toContain('secret-hash');
  });
});

describe('Transactions and events', () => {
  test('a failed transaction rolls back every write', async () => {
    const Inventory = mongoose.model('Inventory');
    await Inventory.create({ category: 'BLANKET', available: 10 });
    await expect(
      withTransaction(async (session) => {
        await Inventory.updateOne({ category: 'BLANKET' }, { $inc: { available: -4 } }, { session });
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    expect((await Inventory.findOne({ category: 'BLANKET' })).available).toBe(10);
  });

  test('concurrent writes to the same document: one commits, the other gets 409 (never 500)', async () => {
    const Inventory = mongoose.model('Inventory');
    await Inventory.create({ category: 'SWEATER', available: 10 });
    let release;
    const gate = new Promise((r) => { release = r; });
    const tx = (qty) =>
      withTransaction(async (session) => {
        const r = await Inventory.updateOne(
          { category: 'SWEATER', available: { $gte: qty } },
          { $inc: { available: -qty, reserved: qty } },
          { session },
        );
        await gate; // hold both transactions open so they overlap
        return r.modifiedCount;
      });
    const p1 = tx(8);
    const p2 = tx(8);
    setTimeout(release, 200);
    const results = await Promise.allSettled([p1, p2]);
    const fulfilled = results.filter((r) => r.status === 'fulfilled' && r.value === 1);
    const conflicts = results.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].reason).toMatchObject({ status: 409, code: 'CONCURRENT_MODIFICATION' });
    const inv = await Inventory.findOne({ category: 'SWEATER' });
    expect(inv.available).toBe(2);
    expect(inv.reserved).toBe(8);
  });

  test('event bus rejects unknown events and isolates listener errors', async () => {
    expect(() => eventBus.emit('made.up', {})).toThrow(/Unknown event/);
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const received = [];
    eventBus.on(eventBus.EVENTS.NEED_UPDATED, () => { throw new Error('listener bug'); });
    eventBus.on(eventBus.EVENTS.NEED_UPDATED, (p) => received.push(p));
    expect(() => eventBus.emit(eventBus.EVENTS.NEED_UPDATED, { needId: 'x' })).not.toThrow();
    await new Promise((r) => setImmediate(r));
    expect(received).toEqual([{ needId: 'x' }]);
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    eventBus._bus.removeAllListeners(eventBus.EVENTS.NEED_UPDATED);
  });

  test('factory can create admins (seed-only role)', async () => {
    const { user } = await createUser('ADMIN');
    expect(user.role).toBe('ADMIN');
  });
});
