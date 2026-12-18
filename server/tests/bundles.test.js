'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const tokens = require('../src/modules/bundles/tokens');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const QR_SECRET = process.env.QR_SECRET;

const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 25));
  }
};

/** One verified shelter needing 30 blankets, one donor gives 30, admin allocates -> one RESERVED bundle. */
async function scenario() {
  const admin = await createUser('ADMIN');
  const donor = await createUser('DONOR');
  const shelter = await createUser('SHELTER');
  const vol = await createUser('VOLUNTEER', { isAvailable: true });
  const vol2 = await createUser('VOLUNTEER', { isAvailable: true });

  const s = await request(app)
    .post('/api/shelters')
    .set(bearer(shelter.token))
    .send({ name: 'Night Shelter', address: 'Delhi', location: { lat: 28.6, lng: 77.2 }, peopleServed: 60 })
    .expect(201);
  await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const need = await request(app).post('/api/needs').set(bearer(shelter.token)).send({ category: 'BLANKET', quantityNeeded: 30, urgency: 'HIGH' }).expect(201);
  const d = await request(app).post('/api/donations').set(bearer(donor.token)).send({ items: [{ category: 'BLANKET', quantity: 30, condition: 'NEW' }] }).expect(201);
  await request(app).post(`/api/donations/${d.body.data._id}/verify`).set(bearer(admin.token)).send({ acceptedItems: [{ category: 'BLANKET', quantity: 30 }] }).expect(200);
  const run = await request(app).post('/api/allocations/generate').set(bearer(admin.token)).send({ category: 'BLANKET' }).expect(201);
  const approved = await request(app).post(`/api/allocations/${run.body.data._id}/approve`).set(bearer(admin.token)).expect(200);
  const bundleId = String(approved.body.data.bundles[0].bundleId);
  return { admin, donor, shelter, vol, vol2, shelterId: s.body.data._id, needId: need.body.data._id, donationId: d.body.data._id, bundleId };
}

const claim = (token, id) => request(app).post(`/api/bundles/${id}/claim`).set(bearer(token));
const qrOf = async (admin, id) => (await request(app).get(`/api/bundles/${id}/qr`).set(bearer(admin.token)).expect(200)).body.data;
const pickup = (token, qrPayload) => request(app).post('/api/bundles/verify-pickup').set(bearer(token)).send({ qrPayload });
const otpOf = async (shelter, id) => (await request(app).get(`/api/bundles/${id}/delivery-otp`).set(bearer(shelter.token)).expect(200)).body.data;
const confirm = (token, id, otp) => request(app).post(`/api/bundles/${id}/confirm-delivery`).set(bearer(token)).send({ otp });
const stock = async (admin) => (await request(app).get('/api/inventory').set(bearer(admin.token)).expect(200)).body.data.find((r) => r.category === 'BLANKET');

describe('Bundles: visibility and claiming', () => {
  test('role-based lists: volunteer sees open tasks, shelter sees its own, donor is refused', async () => {
    const t = await scenario();
    let res = await request(app).get('/api/bundles?open=true').set(bearer(t.vol.token)).expect(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].shelterId.name).toBe('Night Shelter');
    res = await request(app).get('/api/bundles').set(bearer(t.vol.token)).expect(200);
    expect(res.body.data).toHaveLength(0); // nothing claimed yet
    res = await request(app).get('/api/bundles').set(bearer(t.shelter.token)).expect(200);
    expect(res.body.data).toHaveLength(1);
    await request(app).get('/api/bundles').set(bearer(t.donor.token)).expect(403);
    expect(JSON.stringify(res.body)).not.toMatch(/qrNonce|deliveryOtpHash/);

    const other = await createUser('SHELTER');
    await request(app).get(`/api/bundles/${t.bundleId}`).set(bearer(other.token)).expect(404);
  });

  test('unavailable volunteer cannot claim (403 VOLUNTEER_UNAVAILABLE)', async () => {
    const t = await scenario();
    const off = await createUser('VOLUNTEER', { isAvailable: false });
    const res = await claim(off.token, t.bundleId);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('VOLUNTEER_UNAVAILABLE');
  });

  test('double claim: 6 volunteers at once, exactly one gets it', async () => {
    const t = await scenario();
    const vols = [t.vol, t.vol2];
    for (let i = 0; i < 4; i += 1) vols.push(await createUser('VOLUNTEER', { isAvailable: true }));
    const results = await Promise.all(vols.map((v) => claim(v.token, t.bundleId)));
    const winners = results.filter((r) => r.status === 200);
    expect(winners).toHaveLength(1);
    results.filter((r) => r.status !== 200).forEach((r) => {
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('ALREADY_CLAIMED');
    });
    const b = await mongoose.model('Bundle').findById(t.bundleId).lean();
    expect(b.status).toBe('ASSIGNED');
    expect(String(b.volunteerId)).toBe(String(winners[0].body.data.volunteerId));
  });

  test('admin assign / unassign; cannot assign an unavailable volunteer', async () => {
    const t = await scenario();
    const off = await createUser('VOLUNTEER', { isAvailable: false });
    let res = await request(app).post(`/api/bundles/${t.bundleId}/assign`).set(bearer(t.admin.token)).send({ volunteerId: String(off.user._id) });
    expect(res.body.error.code).toBe('VOLUNTEER_UNAVAILABLE');
    res = await request(app).post(`/api/bundles/${t.bundleId}/assign`).set(bearer(t.admin.token)).send({ volunteerId: String(t.vol.user._id) }).expect(200);
    expect(res.body.data.status).toBe('ASSIGNED');
    res = await request(app).post(`/api/bundles/${t.bundleId}/unassign`).set(bearer(t.admin.token)).expect(200);
    expect(res.body.data).toMatchObject({ status: 'RESERVED', volunteerId: null });
    res = await request(app).post(`/api/bundles/${t.bundleId}/unassign`).set(bearer(t.admin.token));
    expect(res.body.error.code).toBe('INVALID_BUNDLE_STATE');
  });

  test('cancel releases stock, removes donor attribution, and the need becomes allocatable again', async () => {
    const t = await scenario();
    expect(await stock(t.admin)).toMatchObject({ available: 0, reserved: 30 });
    const res = await request(app).post(`/api/bundles/${t.bundleId}/cancel`).set(bearer(t.admin.token)).send({ reason: 'Road closed' }).expect(200);
    expect(res.body.data.status).toBe('CANCELLED');
    expect(await stock(t.admin)).toMatchObject({ available: 30, reserved: 0 });
    expect(await mongoose.model('DonationAttribution').countDocuments()).toBe(0);
    const again = await request(app).post(`/api/bundles/${t.bundleId}/cancel`).set(bearer(t.admin.token)).send({ reason: 'again' });
    expect(again.body.error.code).toBe('INVALID_BUNDLE_STATE');
    const prev = await request(app).get('/api/allocations/priority?category=BLANKET').set(bearer(t.admin.token)).expect(200);
    expect(prev.body.data.lines[0].unmet).toBe(30);
  });
});

describe('Pickup with signed QR', () => {
  test('QR only for admins; payload is a short-lived signed token, not the nonce', async () => {
    const t = await scenario();
    await request(app).get(`/api/bundles/${t.bundleId}/qr`).set(bearer(t.vol.token)).expect(403);
    const qr = await qrOf(t.admin, t.bundleId);
    expect(qr.qrDataUrl).toMatch(/^data:image\/png;base64,/);
    const decoded = jwt.verify(qr.payload, QR_SECRET);
    expect(decoded).toMatchObject({ bid: t.bundleId, purpose: 'PICKUP' });
    expect(decoded.exp - decoded.iat).toBe(24 * 3600);
  });

  test('every bad code is refused with its own reason and logged', async () => {
    const t = await scenario();
    const qr = await qrOf(t.admin, t.bundleId);

    // Not claimed yet.
    let res = await pickup(t.vol.token, qr.payload);
    expect(res.body.error.code).toBe('INVALID_BUNDLE_STATE');
    await claim(t.vol.token, t.bundleId).expect(200);

    const nonce = (await mongoose.model('Bundle').findById(t.bundleId).select('+qrNonce').lean()).qrNonce;
    const cases = [
      ['not a token at all', 'QR_INVALID', 400],
      [`${qr.payload.slice(0, -3)}abc`, 'QR_INVALID', 400], // tampered signature
      [jwt.sign({ bid: t.bundleId, nonce, purpose: 'PICKUP' }, 'some-other-secret-0123456789abcdefgh'), 'QR_INVALID', 400],
      [jwt.sign({ bid: t.bundleId, nonce, purpose: 'PICKUP', exp: Math.floor(Date.now() / 1000) - 10 }, QR_SECRET), 'QR_EXPIRED', 400],
      [jwt.sign({ bid: t.bundleId, nonce, purpose: 'DELIVERY' }, QR_SECRET, { expiresIn: 60 }), 'QR_WRONG_PURPOSE', 400],
      [jwt.sign({ bid: t.bundleId, nonce: 'guessed', purpose: 'PICKUP' }, QR_SECRET, { expiresIn: 60 }), 'QR_REUSED', 409],
    ];
    for (const [payload, code, status] of cases) {
      res = await pickup(t.vol.token, payload);
      expect([res.status, res.body.error.code]).toEqual([status, code]);
    }
    res = await pickup(t.vol2.token, qr.payload);
    expect([res.status, res.body.error.code]).toEqual([403, 'WRONG_VOLUNTEER']);

    res = await pickup(t.vol.token, qr.payload);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('PICKED_UP');

    // The same printed code can never be used again (nonce rotated).
    res = await pickup(t.vol.token, qr.payload);
    expect([res.status, res.body.error.code]).toEqual([409, 'QR_REUSED']);

    const logs = await mongoose.model('VerificationLog').find({ type: 'PICKUP' }).lean();
    expect(logs).toHaveLength(cases.length + 4);
    expect(logs.filter((l) => l.success)).toHaveLength(1);
    expect(logs.map((l) => l.reason)).toEqual(expect.arrayContaining(['QR_EXPIRED', 'QR_WRONG_PURPOSE', 'WRONG_VOLUNTEER', 'QR_REUSED', 'OK']));

    const admView = await request(app).get(`/api/bundles/${t.bundleId}`).set(bearer(t.admin.token)).expect(200);
    // Codes with a bad signature cannot be tied to a bundle (3); everything else is on the bundle's log.
    expect(admView.body.data.verificationLogs.length).toBe(cases.length + 4 - 3);
  });

  test('two scans of the same code at once: only one pickup succeeds', async () => {
    const t = await scenario();
    await claim(t.vol.token, t.bundleId).expect(200);
    const qr = await qrOf(t.admin, t.bundleId);
    const results = await Promise.all(Array.from({ length: 4 }, () => pickup(t.vol.token, qr.payload)));
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    results.filter((r) => r.status !== 200).forEach((r) => expect(r.body.error.code).toBe('QR_REUSED'));
  });
});

describe('Delivery with OTP', () => {
  async function pickedUp() {
    const t = await scenario();
    await claim(t.vol.token, t.bundleId).expect(200);
    await pickup(t.vol.token, (await qrOf(t.admin, t.bundleId)).payload).expect(200);
    return t;
  }

  test('shelter sees a stable 6-digit code; only the owner shelter, only after pickup', async () => {
    const t = await pickedUp();
    const a = await otpOf(t.shelter, t.bundleId);
    const b = await otpOf(t.shelter, t.bundleId);
    expect(a.otp).toMatch(/^\d{6}$/);
    expect(b.otp).toBe(a.otp);
    const other = await createUser('SHELTER');
    await request(app).get(`/api/bundles/${t.bundleId}/delivery-otp`).set(bearer(other.token)).expect(404);
    await request(app).get(`/api/bundles/${t.bundleId}/delivery-otp`).set(bearer(t.vol.token)).expect(403);
    const stored = await mongoose.model('Bundle').findById(t.bundleId).select('+deliveryOtpHash').lean();
    expect(stored.deliveryOtpHash).not.toContain(a.otp);
  });

  test('5 wrong codes lock the delivery; a fresh code from the shelter unlocks it', async () => {
    const t = await pickedUp();
    const { otp } = await otpOf(t.shelter, t.bundleId);
    const wrong = otp === '000000' ? '111111' : '000000';
    for (let i = 4; i >= 1; i -= 1) {
      const res = await confirm(t.vol.token, t.bundleId, wrong);
      expect([res.status, res.body.error.code, res.body.error.details.attemptsLeft]).toEqual([400, 'OTP_INVALID', i]);
    }
    let res = await confirm(t.vol.token, t.bundleId, wrong);
    expect([res.status, res.body.error.code]).toEqual([423, 'OTP_LOCKED']);
    res = await confirm(t.vol.token, t.bundleId, otp); // even the right code is refused while locked
    expect(res.body.error.code).toBe('OTP_LOCKED');

    const fresh = await otpOf(t.shelter, t.bundleId);
    expect(fresh.attemptsLeft).toBe(5);
    res = await confirm(t.vol.token, t.bundleId, fresh.otp);
    expect(res.status).toBe(200);
  });

  test('expired code is refused', async () => {
    const t = await pickedUp();
    const { otp } = await otpOf(t.shelter, t.bundleId);
    await mongoose.model('Bundle').updateOne({ _id: t.bundleId }, { deliveryOtpExpiresAt: new Date(Date.now() - 1000) });
    const res = await confirm(t.vol.token, t.bundleId, otp);
    expect(res.body.error.code).toBe('OTP_EXPIRED');
  });

  test('correct code: CONFIRMED in one transaction — stock distributed, need fulfilled, shelter stock, donor timeline, notifications', async () => {
    const t = await pickedUp();
    const { otp } = await otpOf(t.shelter, t.bundleId);

    let res = await confirm(t.vol2.token, t.bundleId, otp);
    expect(res.body.error.code).toBe('WRONG_VOLUNTEER');

    res = await confirm(t.vol.token, t.bundleId, otp);
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CONFIRMED');

    expect(await stock(t.admin)).toMatchObject({ available: 0, reserved: 0, distributed: 30 });
    const need = await mongoose.model('NeedRequest').findById(t.needId).lean();
    expect(need).toMatchObject({ fulfilledQty: 30, status: 'FULFILLED' });
    const shelter = await mongoose.model('Shelter').findById(t.shelterId).lean();
    expect(shelter.currentStock.BLANKET).toBe(30);
    expect(shelter.lastDeliveryAt).not.toBeNull();

    res = await confirm(t.vol.token, t.bundleId, otp);
    expect(res.body.error.code).toBe('INVALID_BUNDLE_STATE');

    const tl = await request(app).get(`/api/donations/${t.donationId}/timeline`).set(bearer(t.donor.token)).expect(200);
    expect(tl.body.data.distributionAvailable).toBe(true);
    expect(tl.body.data.distribution.map((e) => e.type)).toEqual(['RESERVED', 'ASSIGNED', 'PICKED_UP', 'CONFIRMED']);
    expect(tl.body.data.distribution[3].description).toBe('Night Shelter confirmed 30 blankets with its one-time code.');

    // Notifications are written by subscribers after commit.
    const donorNotes = await waitFor(async () => {
      const r = await request(app).get('/api/notifications').set(bearer(t.donor.token)).expect(200);
      return r.body.data.some((n) => n.type === 'bundle.confirmed') && r.body.data;
    });
    expect(donorNotes.map((n) => n.type)).toEqual(expect.arrayContaining(['donation.verified', 'allocation.approved', 'bundle.confirmed']));
    const shelterNotes = await waitFor(async () => {
      const r = await request(app).get('/api/notifications').set(bearer(t.shelter.token)).expect(200);
      return r.body.data.length >= 3 && r.body.data;
    });
    expect(shelterNotes.map((n) => n.type)).toEqual(expect.arrayContaining(['allocation.approved', 'bundle.claimed', 'bundle.pickedUp']));
  });
});

describe('Notifications API', () => {
  test('own notifications only; unread count; mark one and all read', async () => {
    const t = await scenario();
    await waitFor(async () => (await request(app).get('/api/notifications/unread-count').set(bearer(t.donor.token))).body.data.count >= 2);
    let res = await request(app).get('/api/notifications?unread=true').set(bearer(t.donor.token)).expect(200);
    const first = res.body.data[0];
    await request(app).patch(`/api/notifications/${first._id}/read`).set(bearer(t.shelter.token)).expect(404); // not theirs
    await request(app).patch(`/api/notifications/${first._id}/read`).set(bearer(t.donor.token)).expect(200);
    res = await request(app).get('/api/notifications/unread-count').set(bearer(t.donor.token)).expect(200);
    const before = res.body.data.count;
    res = await request(app).patch('/api/notifications/read-all').set(bearer(t.donor.token)).expect(200);
    expect(res.body.data.updated).toBe(before);
    res = await request(app).get('/api/notifications/unread-count').set(bearer(t.donor.token)).expect(200);
    expect(res.body.data.count).toBe(0);
    await request(app).get('/api/notifications').expect(401);
  });
});

describe('OTP derivation', () => {
  test('same bundle and expiry give the same code; different expiry gives a different one', () => {
    const id = new mongoose.Types.ObjectId();
    const exp = new Date(Date.now() + 60000);
    expect(tokens.deriveOtp(id, exp)).toBe(tokens.deriveOtp(id, new Date(exp)));
    const codes = new Set(Array.from({ length: 50 }, (_, i) => tokens.deriveOtp(id, new Date(exp.getTime() + i))));
    expect(codes.size).toBeGreaterThan(45);
  });
});
