'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');
const { sweepOfferWindows } = require('../src/modules/offers');
const { deriveCode } = require('../src/modules/offers/handover');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const DAY = 24 * 3600e3;
const HOME = { lat: 28.62, lng: 77.21 };
const waitFor = async (fn, ms = 3000) => {
  const end = Date.now() + ms;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error('condition not met in time');
    await new Promise((r) => setTimeout(r, 25));
  }
};

async function setup({ need = {}, donorName = 'Asha Kumari Verma' } = {}) {
  const admin = await createUser('ADMIN');
  const ngo = await createUser('SHELTER');
  const s = await request(app).post('/api/shelters').set(bearer(ngo.token))
    .send({ name: 'Warm Hands NGO', address: 'Kashmere Gate', location: { lat: 28.6675, lng: 77.2303 }, peopleServed: 80, city: 'Delhi' }).expect(201);
  await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const n = await request(app).post('/api/needs').set(bearer(ngo.token)).send({ category: 'BLANKET', quantityNeeded: 50, urgency: 'HIGH', ...need }).expect(201);
  const donor = await createUser('DONOR', { name: donorName });
  return { admin, ngo, donor, shelterId: s.body.data._id, needId: n.body.data._id };
}

async function acceptedOffer(ctx, extra = {}, donor = ctx.donor) {
  const body = { shelterId: ctx.shelterId, needRequestId: ctx.needId, quantity: 10, condition: 'GOOD', ...extra };
  if (!body.dropOff) Object.assign(body, { pickupArea: 'Connaught Place', pickupAddress: 'Flat 4, Block B, Connaught Place', pickupLocation: HOME, shareAddressConsent: true });
  const o = (await request(app).post('/api/offers').set(bearer(donor.token)).send(body).expect(201)).body.data;
  await request(app).post(`/api/offers/${o._id}/accept`).set(bearer(ctx.ngo.token)).send({}).expect(200);
  return o._id;
}

const get = (id, u) => request(app).get(`/api/offers/${id}`).set(bearer(u.token));
const post = (id, path, u, body = {}) => request(app).post(`/api/offers/${id}/${path}`).set(bearer(u.token)).send(body);
const need = async (ctx) => (await request(app).get('/api/needs').set(bearer(ctx.ngo.token)).expect(200)).body.data.find((x) => x._id === ctx.needId);

describe('pickup hand-over', () => {
  test('schedule, volunteer collector, donor code (lock + reissue), collect, confirm fewer with a note, certificate', async () => {
    const ctx = await setup();
    const id = await acceptedOffer(ctx);
    const vol = await createUser('VOLUNTEER', { name: 'Ravi Volunteer', isAvailable: true });
    const otherVol = await createUser('VOLUNTEER', { isAvailable: true });

    // Slot after the window -> refused; inside -> PICKUP_SCHEDULED.
    let res = await post(id, 'schedule', ctx.ngo, { from: new Date(Date.now() + 5 * DAY), to: new Date(Date.now() + 5 * DAY + 3600e3) });
    expect(res.status).toBe(400);
    const from = new Date(Date.now() + DAY);
    res = await post(id, 'schedule', ctx.ngo, { from, to: new Date(from.getTime() + 2 * 3600e3) }).expect(200);
    expect(res.body.data.status).toBe('PICKUP_SCHEDULED');
    await post(id, 'schedule', ctx.donor, { from, to: new Date(from.getTime() + 3600e3) }).expect(403);

    // Collector options list available volunteers; assigning one starts the code.
    const opts = (await request(app).get('/api/offers/collectors').set(bearer(ctx.ngo.token)).expect(200)).body.data;
    expect(opts.map((o) => o.id)).toEqual(expect.arrayContaining([String(vol.user._id), String(otherVol.user._id)]));
    await post(id, 'collector', ctx.ngo, { kind: 'VOLUNTEER', volunteerId: String(ctx.donor.user._id) }).expect(400);
    res = await post(id, 'collector', ctx.ngo, { kind: 'VOLUNTEER', volunteerId: String(vol.user._id) }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'COLLECTOR_ASSIGNED', collector: { kind: 'VOLUNTEER', name: 'Ravi Volunteer' } });
    expect(res.body.data.handoverCode).toBeUndefined(); // the NGO never sees the code
    expect(res.body.data.awaitingCollectorReply).toBe(true);

    // Until the volunteer accepts: no code for the donor, area only for the volunteer, no collecting.
    expect((await get(id, ctx.donor).expect(200)).body.data.handoverCode).toBeUndefined();
    const before = (await get(id, vol).expect(200)).body.data;
    expect(before).toMatchObject({ pickupArea: 'Connaught Place', awaitingCollectorReply: true });
    expect(before.pickupAddress).toBeUndefined();
    expect((await post(id, 'collect', vol, { code: '123456' })).status).toBe(409);
    await post(id, 'collector/accept', otherVol).expect(404);
    res = await post(id, 'collector/accept', vol).expect(200);
    expect(res.body.data.awaitingCollectorReply).toBe(false);
    await post(id, 'collector/accept', vol).expect(409);

    const donorView = (await get(id, ctx.donor).expect(200)).body.data;
    expect(donorView.handoverCode).toMatch(/^\d{6}$/);
    const volView = (await get(id, vol).expect(200)).body.data;
    expect(volView).toMatchObject({ pickupAddress: 'Flat 4, Block B, Connaught Place', donor: { name: 'Asha' } });
    expect(volView.handoverCode).toBeUndefined();
    expect(volView.statusHistory).toBeUndefined();
    await get(id, otherVol).expect(404);
    const volList = (await request(app).get('/api/offers').set(bearer(vol.token)).expect(200)).body.data;
    expect(volList.map((o) => o._id)).toEqual([id]);
    expect((await request(app).get('/api/offers').set(bearer(otherVol.token)).expect(200)).body.data).toHaveLength(0);

    // Wrong code 4 times -> attempts left; 5th locks; then even the right code is refused.
    const wrong = donorView.handoverCode === '000000' ? '111111' : '000000';
    for (let i = 4; i >= 1; i -= 1) {
      res = await post(id, 'collect', vol, { code: wrong });
      expect(res.status).toBe(400);
      expect(res.body.error.details.attemptsLeft).toBe(i);
    }
    expect((await post(id, 'collect', vol, { code: wrong })).status).toBe(423);
    expect((await post(id, 'collect', vol, { code: donorView.handoverCode })).status).toBe(423);
    expect((await get(id, ctx.donor)).body.data.handoverCode).toBeUndefined();
    await post(id, 'collect', otherVol, { code: donorView.handoverCode }).expect(404);

    // Donor gets a new code; the old one no longer works.
    const fresh = (await post(id, 'code', ctx.donor).expect(200)).body.data.handoverCode;
    expect(fresh).toMatch(/^\d{6}$/);
    if (fresh !== donorView.handoverCode) expect((await post(id, 'collect', vol, { code: donorView.handoverCode })).status).toBe(400);
    res = await post(id, 'collect', vol, { code: fresh }).expect(200);
    expect(res.body.data.status).toBe('COLLECTED');
    expect((await get(id, vol)).body.data.pickupAddress).toBeUndefined(); // address hidden again after collection

    // NGO confirms 8 of 10: a note is required.
    res = await post(id, 'confirm', ctx.ngo, { receivedQty: 8 });
    expect(res.status).toBe(400);
    await post(id, 'confirm', ctx.ngo, { receivedQty: 11, note: 'more than offered' }).expect(400);
    res = await post(id, 'confirm', ctx.ngo, { receivedQty: 8, note: 'Two blankets were torn' }).expect(200);
    const done = res.body.data;
    expect(done).toMatchObject({ status: 'COMPLETED', receivedQty: 8, reservedQty: 0 });
    expect(done.certificateNo).toMatch(/^BR-[0-9A-F]{10}$/);
    expect(await need(ctx)).toMatchObject({ fulfilledQty: 8, reservedQty: 0, status: 'PARTIALLY_FULFILLED' });
    const shelter = (await request(app).get(`/api/shelters/${ctx.shelterId}`).set(bearer(ctx.ngo.token))).body.data;
    expect(shelter.currentStock.BLANKET).toBe(8);
    await post(id, 'confirm', ctx.ngo, { receivedQty: 8, note: 'again' }).expect(409);

    // Public certificate: no login, initials only.
    const cert = (await request(app).get(`/api/public/certificates/${done.certificateNo}`).expect(200)).body.data;
    expect(cert).toMatchObject({ donor: 'A. K. V.', quantity: 8, category: 'BLANKET', ngo: { name: 'Warm Hands NGO', verified: true } });
    expect(JSON.stringify(cert)).not.toMatch(/@|Asha|Connaught/);
    await request(app).get('/api/public/certificates/BR-0000000000').expect(404);
    await request(app).get('/api/public/certificates/nope').expect(400);

    // NGO record counts what was received.
    const profile = (await request(app).get(`/api/discover/ngos/${ctx.shelterId}`).set(bearer(ctx.donor.token))).body.data;
    expect(profile.record).toMatchObject({ directDonationsCompleted: 1, itemsReceivedDirect: 8 });

    const types = async (u) => (await request(app).get('/api/notifications').set(bearer(u.token))).body.data.map((x) => x.type);
    await waitFor(async () => {
      const t = await types(ctx.donor);
      return ['offer.scheduled', 'offer.collectorAssigned', 'offer.collectorAccepted', 'offer.collected', 'offer.completed'].every((x) => t.includes(x));
    });
    await waitFor(async () => (await types(vol)).includes('offer.collectorAssigned'));
  });

  test('NGO staff collector: the NGO enters the code; two submissions at once collect once', async () => {
    const ctx = await setup();
    const id = await acceptedOffer(ctx);
    await post(id, 'collector', ctx.ngo, { kind: 'STAFF', name: 'Mohan Singh', phone: '+91 98100 00000' }).expect(200);
    const view = (await get(id, ctx.donor)).body.data;
    expect(view.collector).toMatchObject({ kind: 'STAFF', name: 'Mohan Singh', phone: '+91 98100 00000' });
    const results = await Promise.all([post(id, 'collect', ctx.ngo, { code: view.handoverCode }), post(id, 'collect', ctx.ngo, { code: view.handoverCode })]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  test('drop-off: no collector; the NGO confirms receipt directly', async () => {
    const ctx = await setup({ need: { dropOffAllowed: true } });
    const id = await acceptedOffer(ctx, { dropOff: true });
    await post(id, 'collector', ctx.ngo, { kind: 'STAFF', name: 'Mohan' }).expect(400);
    const from = new Date(Date.now() + 3600e3);
    expect((await post(id, 'schedule', ctx.ngo, { from, to: new Date(from.getTime() + 3600e3) }).expect(200)).body.data.status).toBe('PICKUP_SCHEDULED');
    const res = await post(id, 'confirm', ctx.ngo, { receivedQty: 10 }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'COMPLETED', receivedQty: 10 });
    expect(await need(ctx)).toMatchObject({ fulfilledQty: 10, reservedQty: 0 });
  });

  test('nothing received: completed with 0, no certificate, requirement unchanged', async () => {
    const ctx = await setup({ need: { dropOffAllowed: true } });
    const id = await acceptedOffer(ctx, { dropOff: true });
    const res = await post(id, 'confirm', ctx.ngo, { receivedQty: 0, note: 'Donor never came' }).expect(200);
    expect(res.body.data.certificateNo).toBeUndefined();
    expect(await need(ctx)).toMatchObject({ fulfilledQty: 0, reservedQty: 0 });
  });
});

describe('collection window', () => {
  test('missed window -> donor decides; one extension; give elsewhere releases the reservation; nothing moves automatically', async () => {
    const ctx = await setup();
    const id = await acceptedOffer(ctx);
    await post(id, 'collector', ctx.ngo, { kind: 'STAFF', name: 'Mohan' }).expect(200);
    const code = (await get(id, ctx.donor)).body.data.handoverCode;

    expect(await sweepOfferWindows(new Date(Date.now() + DAY))).toEqual({ actionRequired: 0, expired: 0 });
    expect(await sweepOfferWindows(new Date(Date.now() + 3 * DAY + 60e3))).toEqual({ actionRequired: 1, expired: 0 });
    let o = (await get(id, ctx.donor)).body.data;
    expect(o.status).toBe('ACTION_REQUIRED');
    expect(o.handoverCode).toBeUndefined();
    expect((await post(id, 'collect', ctx.ngo, { code })).status).toBe(409);
    expect((await need(ctx)).reservedQty).toBe(10); // still held while the donor decides
    await post(id, 'decision', ctx.ngo, { action: 'EXTEND' }).expect(403);

    // Extend: back to where it was, +2 days from now.
    o = (await post(id, 'decision', ctx.donor, { action: 'EXTEND' }).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'COLLECTOR_ASSIGNED', extensionUsed: true });
    expect(new Date(o.windowEndsAt) - Date.now()).toBeGreaterThan(2 * DAY - 60e3);
    let res = await post(id, 'extend', ctx.ngo);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EXTENSION_USED');

    // Missed again: extend is no longer possible; the donor gives elsewhere.
    // The extension counts from the later of now and the old window end (here: +3 days +2 days).
    expect((await sweepOfferWindows(new Date(Date.now() + 5 * DAY + 60e3))).actionRequired).toBe(1);
    res = await post(id, 'decision', ctx.donor, { action: 'EXTEND' });
    expect(res.body.error.code).toBe('EXTENSION_USED');
    o = (await post(id, 'decision', ctx.donor, { action: 'GIVE_ELSEWHERE' }).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'CANCELLED', cancelReason: 'Donor will give these items to another NGO' });
    expect((await need(ctx)).reservedQty).toBe(0);
    // No new offer was created anywhere on the donor's behalf.
    expect(await mongoose.model('Offer').countDocuments()).toBe(1);
  });

  test('no decision within 3 days -> EXPIRED and the reservation is released; NGO may extend inside the window', async () => {
    const ctx = await setup();
    const a = await acceptedOffer(ctx);
    const donor2 = await createUser('DONOR');
    const b = await acceptedOffer(ctx, {}, donor2);
    const before = new Date((await get(b, ctx.ngo)).body.data.windowEndsAt);
    const ext = (await post(b, 'extend', ctx.ngo).expect(200)).body.data;
    expect(new Date(ext.windowEndsAt) - before).toBe(2 * DAY);

    expect(await sweepOfferWindows(new Date(Date.now() + 3 * DAY + 60e3))).toEqual({ actionRequired: 1, expired: 0 });
    expect(await sweepOfferWindows(new Date(Date.now() + 6 * DAY + 120e3))).toEqual({ actionRequired: 1, expired: 1 });
    expect((await get(a, ctx.donor)).body.data.status).toBe('EXPIRED');
    expect((await get(b, donor2)).body.data.status).toBe('ACTION_REQUIRED');
    expect((await need(ctx)).reservedQty).toBe(10); // only b's 10 still held
    await post(a, 'decision', ctx.donor, { action: 'CANCEL' }).expect(409);
  });
});

describe('messages', () => {
  test('donor, NGO and assigned collector can talk; others cannot; closed offers are read-only', async () => {
    const ctx = await setup();
    const id = await acceptedOffer(ctx);
    const vol = await createUser('VOLUNTEER', { name: 'Ravi Kumar', isAvailable: true });
    const stranger = await createUser('DONOR');

    await post(id, 'messages', ctx.donor, { text: 'I am home after 5 pm' }).expect(201);
    await post(id, 'messages', ctx.ngo, { text: 'Thanks, we will come at 6' }).expect(201);
    await post(id, 'messages', vol, { text: 'hi' }).expect(404); // not assigned yet
    await post(id, 'messages', stranger, { text: 'hi' }).expect(404);
    await post(id, 'messages', ctx.donor, { text: '' }).expect(400);

    await post(id, 'collector', ctx.ngo, { kind: 'VOLUNTEER', volunteerId: String(vol.user._id) }).expect(200);
    await post(id, 'messages', vol, { text: 'On my way' }).expect(201);

    const ngoView = (await request(app).get(`/api/offers/${id}/messages`).set(bearer(ctx.ngo.token)).expect(200)).body.data;
    expect(ngoView.map((m) => [m.from, m.text])).toEqual([
      ['Asha', 'I am home after 5 pm'],
      ['You', 'Thanks, we will come at 6'],
      ['Ravi (collector)', 'On my way'],
    ]);
    const donorView = (await request(app).get(`/api/offers/${id}/messages`).set(bearer(ctx.donor.token)).expect(200)).body.data;
    expect(donorView.map((m) => m.from)).toEqual(['You', 'Warm Hands NGO', 'Ravi (collector)']);
    await request(app).get(`/api/offers/${id}/messages`).set(bearer(ctx.admin.token)).expect(200);
    await post(id, 'messages', ctx.admin, { text: 'x' }).expect(403);

    await post(id, 'cancel', ctx.donor, { reason: 'Plans changed' }).expect(200);
    const res = await post(id, 'messages', ctx.donor, { text: 'sorry' });
    expect(res.status).toBe(409);

    const types = async (u) => (await request(app).get('/api/notifications').set(bearer(u.token))).body.data.map((x) => x.type);
    await waitFor(async () => (await types(ctx.ngo)).includes('offer.message'));
    await waitFor(async () => (await types(ctx.donor)).includes('offer.message'));
  });
});

test('hand-over code depends on the issue time', () => {
  const id = new mongoose.Types.ObjectId();
  const t = new Date();
  expect(deriveCode(id, t)).toBe(deriveCode(id, new Date(t)));
  expect(deriveCode(id, t)).toMatch(/^\d{6}$/);
});
