'use strict';
const request = require('supertest');
const mongoose = require('mongoose');
const app = require('../src/app');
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

const JPEG = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200, 7)]).toString('base64')}`;
const FAKE_PNG = `data:image/png;base64,${Buffer.from('not really a png at all').toString('base64')}`;
const HOME = { lat: 28.62, lng: 77.21 }; // donor, ~5 km from the NGO

async function ngo(admin, { name = 'Warm Hands NGO', city = 'Delhi', lat = 28.6675, lng = 77.2303, verify = true, need = {} } = {}) {
  const u = await createUser('SHELTER');
  const s = await request(app)
    .post('/api/shelters')
    .set(bearer(u.token))
    .send({ name, address: `${name} road`, location: { lat, lng }, peopleServed: 80, city, description: 'Night shelter', organization: { registrationNumber: 'REG-1', organizationType: 'NGO' } })
    .expect(201);
  if (verify) await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const n = await request(app)
    .post('/api/needs')
    .set(bearer(u.token))
    .send({ category: 'JACKET', quantityNeeded: 100, urgency: 'HIGH', minOfferQty: 5, maxPickupKm: 20, acceptedConditions: ['NEW', 'GOOD'], ...need })
    .expect(201);
  return { user: u, shelterId: s.body.data._id, needId: n.body.data._id };
}

const offerBody = (n, extra = {}) => ({
  shelterId: n.shelterId,
  needRequestId: n.needId,
  quantity: 10,
  condition: 'GOOD',
  description: 'Adult jackets, size M-L',
  pickupArea: 'Connaught Place',
  pickupAddress: 'Flat 4, Block B, Connaught Place',
  pickupLocation: HOME,
  shareAddressConsent: true,
  ...extra,
});
const makeOffer = (donor, body) => request(app).post('/api/offers').set(bearer(donor.token)).send(body);

describe('NGO profile and verification', () => {
  test('profile fields, availability control and admin reject with reason', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin, { verify: false });
    let s = (await request(app).get(`/api/shelters/${n.shelterId}`).set(bearer(n.user.token)).expect(200)).body.data;
    expect(s).toMatchObject({ city: 'Delhi', donationAvailability: 'ACCEPTING', organization: { registrationNumber: 'REG-1', organizationType: 'NGO' } });

    s = (await request(app).post(`/api/shelters/${n.shelterId}/reject`).set(bearer(admin.token)).send({ reason: 'Registration certificate unreadable' }).expect(200)).body.data;
    expect(s).toMatchObject({ verified: false, verificationRejectedReason: 'Registration certificate unreadable' });
    await request(app).post(`/api/shelters/${n.shelterId}/reject`).set(bearer(n.user.token)).send({ reason: 'nope' }).expect(403);

    s = (await request(app).post(`/api/shelters/${n.shelterId}/verify`).set(bearer(admin.token)).expect(200)).body.data;
    expect(s.verified).toBe(true);
    expect(s.verificationScope).toMatch(/not an audit/);
    expect(s.verificationRejectedReason).toBeNull();

    s = (await request(app).patch(`/api/shelters/${n.shelterId}`).set(bearer(n.user.token)).send({ donationAvailability: 'PAUSED', availabilityNote: 'Store room full until Friday' }).expect(200)).body.data;
    expect(s.donationAvailability).toBe('PAUSED');
    await request(app).patch(`/api/shelters/${n.shelterId}`).set(bearer(n.user.token)).send({ donationAvailability: 'MAYBE' }).expect(400);
  });
});

describe('Donor discovery', () => {
  test('radius, city, verified only, matching ranks above distance, remaining excludes reserved quantity', async () => {
    const admin = await createUser('ADMIN');
    const donor = await createUser('DONOR');
    const near = await ngo(admin, { name: 'Near NGO', lat: 28.63, lng: 77.22, need: { category: 'BLANKET' } }); // ~1.4 km, needs blankets
    const mid = await ngo(admin, { name: 'Mid NGO', lat: 28.6675, lng: 77.2303 }); // ~5 km, needs jackets
    await ngo(admin, { name: 'Far NGO', city: 'Gurugram', lat: 28.4595, lng: 77.0266 }); // ~23 km
    await ngo(admin, { name: 'Unverified NGO', lat: 28.621, lng: 77.211, verify: false });

    let res = await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: 10 }).set(bearer(donor.token)).expect(200);
    expect(res.body.data.map((x) => x.name)).toEqual(['Near NGO', 'Mid NGO']); // same urgency -> nearest first
    expect(res.body.meta).toEqual({ total: 2, outsideScope: 1 });
    expect(res.body.data[0].distanceKm).toBeLessThan(2);

    res = await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: 10, category: 'JACKET', condition: 'GOOD' }).set(bearer(donor.token)).expect(200);
    expect(res.body.data[0].name).toBe('Mid NGO'); // the one that needs jackets ranks first
    expect(res.body.data[0].matchingRequirements).toBe(1);
    expect(res.body.data[1].matchingRequirements).toBe(0);

    res = await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: 50 }).set(bearer(donor.token)).expect(200);
    expect(res.body.data).toHaveLength(3);
    res = await request(app).get('/api/discover/ngos').query({ city: 'gurugram' }).set(bearer(donor.token)).expect(200);
    expect(res.body.data.map((x) => x.name)).toEqual(['Far NGO']);
    expect((await request(app).get('/api/discover/cities').set(bearer(donor.token)).expect(200)).body.data).toEqual(['Delhi', 'Gurugram']);
    await request(app).get('/api/discover/ngos').query({ lat: 28.6, radiusKm: 10 }).set(bearer(donor.token)).expect(400);
    // Any distance from 1 to 500 km works (decimals too); outside that, or not a number, is refused.
    res = await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: 7 }).set(bearer(donor.token)).expect(200);
    expect(res.body.data.map((x) => x.name)).toEqual(['Near NGO', 'Mid NGO']);
    res = await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: 1.5 }).set(bearer(donor.token)).expect(200);
    expect(res.body.data.map((x) => x.name)).toEqual(['Near NGO']);
    res = await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: 30 }).set(bearer(donor.token)).expect(200);
    expect(res.body.data).toHaveLength(3);
    for (const bad of [0, 0.5, 501, 'abc']) await request(app).get('/api/discover/ngos').query({ ...HOME, radiusKm: bad }).set(bearer(donor.token)).expect(400);

    // Accepting a 10-jacket offer leaves 90 for others.
    const o = await makeOffer(donor, offerBody(mid)).expect(201);
    await request(app).post(`/api/offers/${o.body.data._id}/accept`).set(bearer(mid.user.token)).send({}).expect(200);
    const profile = (await request(app).get(`/api/discover/ngos/${mid.shelterId}`).set(bearer(donor.token)).expect(200)).body.data;
    expect(profile.requirements[0]).toMatchObject({ category: 'JACKET', quantityNeeded: 100, onTheWay: 10, remaining: 90, openForOffers: true, minOfferQty: 5, maxPickupKm: 20 });
    expect(profile.record).toEqual({ directDonationsCompleted: 0, itemsReceivedDirect: 0, lastDeliveryAt: null });
    expect(profile.verificationScope).toMatch(/not an audit/);
    expect(JSON.stringify(profile)).not.toMatch(/adminUserId|email|phone/i);
    // Unverified NGO profile is not visible.
    const unverified = (await request(app).get('/api/discover/ngos').set(bearer(donor.token)).expect(200)).body.data.find((x) => x.name === 'Unverified NGO');
    expect(unverified).toBeUndefined();
  });
});

describe('Offers: create', () => {
  test('rules: availability, open requirement, condition, deadline, drop-off, consent, one open offer, photos', async () => {
    const admin = await createUser('ADMIN');
    const donor = await createUser('DONOR');
    const n = await ngo(admin);
    const code = async (body, status, c) => {
      const res = await makeOffer(donor, body);
      expect(res.status).toBe(status);
      if (c) expect(res.body.error.code).toBe(c);
      return res;
    };
    await code(offerBody(n, { condition: 'USABLE' }), 400, 'CONDITION_NOT_ACCEPTED');
    await code(offerBody(n, { dropOff: true }), 400, 'VALIDATION_ERROR');
    await code(offerBody(n, { shareAddressConsent: false }), 400, 'VALIDATION_ERROR');
    await code(offerBody(n, { photos: [FAKE_PNG] }), 400, 'PHOTO_INVALID');
    await code(offerBody(n, { photos: [JPEG, JPEG, JPEG, JPEG] }), 400, 'VALIDATION_ERROR');

    await request(app).patch(`/api/shelters/${n.shelterId}`).set(bearer(n.user.token)).send({ donationAvailability: 'NOT_ACCEPTING' }).expect(200);
    await code(offerBody(n), 409, 'NGO_NOT_ACCEPTING');
    await request(app).patch(`/api/shelters/${n.shelterId}`).set(bearer(n.user.token)).send({ donationAvailability: 'ACCEPTING' }).expect(200);

    await request(app).patch(`/api/needs/${n.needId}`).set(bearer(n.user.token)).send({ acceptingOffers: false }).expect(200);
    await code(offerBody(n), 409, 'REQUIREMENT_CLOSED');
    await request(app).patch(`/api/needs/${n.needId}`).set(bearer(n.user.token)).send({ acceptingOffers: true, deadline: new Date(Date.now() - 3600e3).toISOString() }).expect(200);
    await code(offerBody(n), 409, 'REQUIREMENT_CLOSED');
    await request(app).patch(`/api/needs/${n.needId}`).set(bearer(n.user.token)).send({ deadline: null }).expect(200);

    const ok = await code(offerBody(n, { quantity: 3, photos: [JPEG] }), 201);
    expect(ok.body.data).toMatchObject({ status: 'PENDING', category: 'JACKET', quantity: 3, photoCount: 1, flags: { belowMinimum: true, outsideRadius: false } });
    expect(ok.body.data.distanceKm).toBeGreaterThan(4);
    await code(offerBody(n), 409, 'OFFER_EXISTS');

    // Unverified NGO cannot receive offers.
    const hidden = await ngo(admin, { verify: false });
    await code(offerBody(hidden), 404, 'NOT_FOUND');
    // Only donors create offers.
    await request(app).post('/api/offers').set(bearer(n.user.token)).send(offerBody(n)).expect(403);
  });

  test('far pickup is flagged, drop-off allowed when the NGO says so', async () => {
    const admin = await createUser('ADMIN');
    const donor = await createUser('DONOR');
    const n = await ngo(admin, { need: { maxPickupKm: 2, dropOffAllowed: true } });
    const far = (await makeOffer(donor, offerBody(n)).expect(201)).body.data;
    expect(far.flags.outsideRadius).toBe(true);
    const donor2 = await createUser('DONOR');
    const drop = (await makeOffer(donor2, { shelterId: n.shelterId, needRequestId: n.needId, quantity: 20, condition: 'NEW', dropOff: true }).expect(201)).body.data;
    expect(drop).toMatchObject({ dropOff: true, distanceKm: null, flags: { outsideRadius: false } });
  });
});

describe('Offers: privacy, decisions and cancellation', () => {
  test('NGO sees area only before accepting, exact address after; donor first name only; photos only for the parties', async () => {
    const admin = await createUser('ADMIN');
    const donor = await createUser('DONOR', { name: 'Riya Kapoor' });
    const n = await ngo(admin);
    const other = await ngo(admin, { name: 'Other NGO' });
    const created = (await makeOffer(donor, offerBody(n, { photos: [JPEG] })).expect(201)).body.data;

    let seen = (await request(app).get(`/api/offers/${created._id}`).set(bearer(n.user.token)).expect(200)).body.data;
    expect(seen.pickupArea).toBe('Connaught Place');
    expect(seen.pickupAddress).toBeUndefined();
    expect(seen.pickupPoint).toBeNull();
    expect(seen.donor.name).toBe('Riya');
    expect(JSON.stringify(seen)).not.toMatch(/@|phone/);
    const list = (await request(app).get('/api/offers').set(bearer(n.user.token)).expect(200)).body.data;
    expect(list).toHaveLength(1);
    expect(list[0].pickupAddress).toBeUndefined();

    const photoId = seen.photos[0];
    const img = await request(app).get(`/api/offers/${created._id}/photos/${photoId}`).set(bearer(n.user.token)).expect(200);
    expect(img.headers['content-type']).toBe('image/jpeg');
    expect(img.body[0]).toBe(0xff);
    await request(app).get(`/api/offers/${created._id}/photos/${photoId}`).set(bearer(donor.token)).expect(200);
    await request(app).get(`/api/offers/${created._id}/photos/${photoId}`).set(bearer(other.user.token)).expect(404);
    await request(app).get(`/api/offers/${created._id}`).set(bearer(other.user.token)).expect(404);
    await request(app).get(`/api/offers/${created._id}`).set(bearer((await createUser('DONOR')).token)).expect(404);

    await request(app).post(`/api/offers/${created._id}/accept`).set(bearer(n.user.token)).send({}).expect(200);
    seen = (await request(app).get(`/api/offers/${created._id}`).set(bearer(n.user.token)).expect(200)).body.data;
    expect(seen.pickupAddress).toBe('Flat 4, Block B, Connaught Place');
    expect(seen.pickupPoint).toEqual(HOME);
  });

  test('accept reserves what the requirement can take, starts the 3-day window, feeds allocation; reject needs a reason', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin, { need: { quantityNeeded: 30 } });
    const d1 = await createUser('DONOR');
    const d2 = await createUser('DONOR');
    const d3 = await createUser('DONOR');
    const o1 = (await makeOffer(d1, offerBody(n, { quantity: 20 })).expect(201)).body.data;
    const o2 = (await makeOffer(d2, offerBody(n, { quantity: 20 })).expect(201)).body.data;
    const o3 = (await makeOffer(d3, offerBody(n, { quantity: 8 })).expect(201)).body.data;

    let a = (await request(app).post(`/api/offers/${o1._id}/accept`).set(bearer(n.user.token)).send({}).expect(200)).body.data;
    expect(a).toMatchObject({ status: 'ACCEPTED', reservedQty: 20 });
    const windowMs = new Date(a.windowEndsAt) - new Date(a.acceptedAt);
    expect(windowMs).toBe(3 * 24 * 3600e3);
    a = (await request(app).post(`/api/offers/${o2._id}/accept`).set(bearer(n.user.token)).send({}).expect(200)).body.data;
    expect(a.reservedQty).toBe(10); // only 10 left on the requirement
    const need = (await request(app).get('/api/needs').set(bearer(n.user.token)).expect(200)).body.data[0];
    expect(need).toMatchObject({ quantityNeeded: 30, fulfilledQty: 0, reservedQty: 30 });

    // Allocation counts reserved offers as already on the way: nothing left to allocate for jackets here.
    await request(app).post('/api/inventory/adjust').set(bearer(admin.token)).send({ category: 'JACKET', delta: 50, note: 'test stock' }).expect(200);
    const preview = (await request(app).get('/api/allocations/priority?category=JACKET').set(bearer(admin.token)).expect(200)).body.data;
    const line = preview.lines.find((l) => String(l.shelterId) === String(n.shelterId));
    expect(line ? line.unmet : 0).toBe(0);

    await request(app).post(`/api/offers/${o1._id}/accept`).set(bearer(n.user.token)).send({}).expect(409);
    let res = await request(app).post(`/api/offers/${o3._id}/reject`).set(bearer(n.user.token)).send({});
    expect(res.status).toBe(400);
    res = await request(app).post(`/api/offers/${o3._id}/reject`).set(bearer(n.user.token)).send({ reason: 'Requirement already covered' }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'REJECTED', decisionReason: 'Requirement already covered' });
    res = await request(app).post(`/api/offers/${o3._id}/reject`).set(bearer(n.user.token)).send({ reason: 'again' });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_OFFER_STATE');

    // Notifications: NGO heard about offers, donors about the decisions.
    const notes = async (u) => (await request(app).get('/api/notifications').set(bearer(u.token)).expect(200)).body.data.map((x) => x.type);
    await waitFor(async () => (await notes(n.user)).filter((t) => t === 'offer.created').length === 3);
    await waitFor(async () => (await notes(d1)).includes('offer.accepted'));
    await waitFor(async () => (await notes(d3)).includes('offer.rejected'));
  });

  test('cancel releases the reservation; NGO must reject (not cancel) pending offers; handed-over items cannot be cancelled', async () => {
    const admin = await createUser('ADMIN');
    const donor = await createUser('DONOR');
    const n = await ngo(admin);
    const o = (await makeOffer(donor, offerBody(n, { quantity: 15 })).expect(201)).body.data;
    let res = await request(app).post(`/api/offers/${o._id}/cancel`).set(bearer(n.user.token)).send({ reason: 'Changed plans' });
    expect(res.status).toBe(409);

    await request(app).post(`/api/offers/${o._id}/accept`).set(bearer(n.user.token)).send({}).expect(200);
    res = await request(app).post(`/api/offers/${o._id}/cancel`).set(bearer(donor.token)).send({ reason: 'Moving house, cannot hand over' }).expect(200);
    expect(res.body.data).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DONOR', reservedQty: 0 });
    const need = (await request(app).get('/api/needs').set(bearer(n.user.token)).expect(200)).body.data[0];
    expect(need.reservedQty).toBe(0);
    await waitFor(async () => (await request(app).get('/api/notifications').set(bearer(n.user.token))).body.data.some((x) => x.type === 'offer.cancelled'));

    // A new offer is allowed again after cancelling; an offer whose items were collected cannot be cancelled.
    const o2 = (await makeOffer(donor, offerBody(n)).expect(201)).body.data;
    await mongoose.model('Offer').updateOne({ _id: o2._id }, { $set: { status: 'COLLECTED' } });
    res = await request(app).post(`/api/offers/${o2._id}/cancel`).set(bearer(donor.token)).send({ reason: 'oops' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/correction/);
  });

  test('two NGO staff accepting at once never reserve more than the requirement allows', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin, { need: { quantityNeeded: 20 } });
    const offers = [];
    for (let i = 0; i < 4; i++) offers.push((await makeOffer(await createUser('DONOR'), offerBody(n, { quantity: 10 })).expect(201)).body.data);
    const results = await Promise.all(offers.map((o) => request(app).post(`/api/offers/${o._id}/accept`).set(bearer(n.user.token)).send({})));
    expect(results.every((r) => [200, 409].includes(r.status))).toBe(true);
    const need = (await request(app).get('/api/needs').set(bearer(n.user.token)).expect(200)).body.data[0];
    expect(need.reservedQty).toBeLessThanOrEqual(20);
    const accepted = (await request(app).get('/api/offers?status=ACCEPTED').set(bearer(n.user.token)).expect(200)).body.data;
    expect(accepted.reduce((s, o) => s + o.reservedQty, 0)).toBe(need.reservedQty);
  });
});

describe('needs saved before direct offers existed', () => {
  test('missing offer fields fall back to the defaults in discovery, offers and accept', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin);
    const fields = { acceptingOffers: '', acceptedConditions: '', deadline: '', unit: '', minOfferQty: '', maxPickupKm: '', dropOffAllowed: '', reservedQty: '' };
    await mongoose.connection.collection('needrequests').updateOne({ _id: new mongoose.Types.ObjectId(n.needId) }, { $unset: fields });
    await mongoose.connection.collection('shelters').updateOne({ _id: new mongoose.Types.ObjectId(n.shelterId) }, { $unset: { donationAvailability: '' } });

    const donor = await createUser('DONOR');
    const found = (await request(app).get('/api/discover/ngos?city=Delhi').set(bearer(donor.token)).expect(200)).body.data;
    expect(found[0].donationAvailability).toBe('ACCEPTING');
    expect(found[0].requirements[0]).toMatchObject({ openForOffers: true, acceptedConditions: ['NEW', 'GOOD', 'USABLE'], unit: 'pieces', remaining: 100 });

    const o = (await makeOffer(donor, offerBody(n, { condition: 'USABLE' })).expect(201)).body.data;
    const a = (await request(app).post(`/api/offers/${o._id}/accept`).set(bearer(n.user.token)).send({}).expect(200)).body.data;
    expect(a.reservedQty).toBe(10);
  });
});
