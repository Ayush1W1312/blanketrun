'use strict';
// The volunteer an NGO picks as collector accepts the pickup, or declines it with a reason and
// a short note to the NGO; an accepted pickup lets them share live location with the NGO and donor.
const request = require('supertest');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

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

const get = (id, u) => request(app).get(`/api/offers/${id}`).set(bearer(u.token));
const post = (id, path, u, body = {}) => request(app).post(`/api/offers/${id}/${path}`).set(bearer(u.token)).send(body);
const track = (path, u, body = {}) => request(app).post(`/api/tracking/${path}`).set(bearer(u.token)).send(body);
const visible = async (u) => (await request(app).get('/api/tracking/visible').set(bearer(u.token)).expect(200)).body.data;
const notes = async (u) => (await request(app).get('/api/notifications').set(bearer(u.token))).body.data;

/** Accepted offer with a pickup slot and a volunteer assigned (not yet answered). */
async function assigned() {
  const admin = await createUser('ADMIN');
  const ngo = await createUser('SHELTER');
  const s = await request(app).post('/api/shelters').set(bearer(ngo.token))
    .send({ name: 'Warm Hands NGO', address: 'Kashmere Gate', location: { lat: 28.6675, lng: 77.2303 }, peopleServed: 80, city: 'Delhi' }).expect(201);
  await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const n = await request(app).post('/api/needs').set(bearer(ngo.token)).send({ category: 'BLANKET', quantityNeeded: 50, urgency: 'HIGH' }).expect(201);
  const donor = await createUser('DONOR', { name: 'Asha Verma' });
  const vol = await createUser('VOLUNTEER', { name: 'Ravi Kumar', isAvailable: true });
  const otherVol = await createUser('VOLUNTEER', { isAvailable: true });
  const o = (await request(app).post('/api/offers').set(bearer(donor.token)).send({
    shelterId: s.body.data._id, needRequestId: n.body.data._id, quantity: 10, condition: 'GOOD',
    pickupArea: 'Connaught Place', pickupAddress: 'Flat 4, Block B, Connaught Place', pickupLocation: HOME, shareAddressConsent: true,
  }).expect(201)).body.data;
  await post(o._id, 'accept', ngo).expect(200);
  const from = new Date(Date.now() + DAY);
  await post(o._id, 'schedule', ngo, { from, to: new Date(from.getTime() + 2 * 3600e3) }).expect(200);
  await post(o._id, 'collector', ngo, { kind: 'VOLUNTEER', volunteerId: String(vol.user._id) }).expect(200);
  return { admin, ngo, donor, vol, otherVol, id: o._id };
}

describe('volunteer accepts or declines an NGO pickup', () => {
  test('decline needs a reason and a note; the NGO gets both, the donor does not; the offer goes back to the NGO', async () => {
    const { ngo, donor, vol, otherVol, admin, id } = await assigned();

    await post(id, 'collector/decline', vol, { reason: 'Unwell today' }).expect(400); // note required
    await post(id, 'collector/decline', vol, { reason: 'x', note: 'Sorry, cannot make it' }).expect(400);
    await post(id, 'collector/decline', vol, { reason: 'Unwell today', note: 'Sorry', extra: 1 }).expect(400); // strict body
    await post(id, 'collector/decline', otherVol, { reason: 'Unwell today', note: 'Sorry, cannot make it' }).expect(404);
    await post(id, 'collector/decline', donor, { reason: 'Unwell today', note: 'Sorry, cannot make it' }).expect(403);
    await post(id, 'pickup-failed', vol, { reason: 'Donor not at home' }).expect(409); // not accepted: decline instead

    const res = await post(id, 'collector/decline', vol, { reason: 'Unwell today', note: 'Fever since morning, please send someone else' }).expect(200);
    expect(res.body.data).toEqual({ _id: id, status: 'PICKUP_SCHEDULED', declined: true });

    const ngoView = (await get(id, ngo).expect(200)).body.data;
    expect(ngoView).toMatchObject({ status: 'PICKUP_SCHEDULED', failedPickupAttempts: 0, awaitingCollectorReply: false });
    expect(ngoView.collector).toBeUndefined();
    expect(ngoView.pickupSlot).toBeDefined(); // the slot is kept; only the collector changes
    expect(ngoView.lastCollectorDecline).toMatchObject({ name: 'Ravi', reason: 'Unwell today', note: 'Fever since morning, please send someone else' });
    expect(ngoView.collectorDeclines).toBeUndefined();
    expect((await get(id, admin).expect(200)).body.data.collectorDeclines).toHaveLength(1);

    const donorView = (await get(id, donor).expect(200)).body.data;
    expect(donorView.lastCollectorDecline).toBeUndefined();
    expect(JSON.stringify(donorView)).not.toMatch(/Fever/);
    await get(id, vol).expect(404); // no longer theirs
    await post(id, 'collector/accept', vol).expect(404);

    const ngoNote = await waitFor(async () => (await notes(ngo)).find((x) => x.type === 'offer.collectorDeclined'));
    expect(ngoNote.message).toMatch(/Unwell today/);
    expect(ngoNote.message).toMatch(/Fever since morning/);
    const donorNote = await waitFor(async () => (await notes(donor)).find((x) => x.type === 'offer.collectorDeclined'));
    expect(donorNote.message).not.toMatch(/Fever|Unwell/);

    // The NGO can pick another volunteer straight away.
    await post(id, 'collector', ngo, { kind: 'VOLUNTEER', volunteerId: String(otherVol.user._id) }).expect(200);
    await post(id, 'collector/accept', otherVol).expect(200);
  });

  test('after accepting, declining is refused (use pickup failed); the NGO hears about the accept', async () => {
    const { ngo, vol, id } = await assigned();
    await post(id, 'collector/accept', vol).expect(200);
    const r = await post(id, 'collector/decline', vol, { reason: 'Changed my mind', note: 'Sorry about this' });
    expect(r.status).toBe(409);
    await waitFor(async () => (await notes(ngo)).some((x) => x.type === 'offer.collectorAccepted'));
  });
});

describe('live location on an NGO pickup', () => {
  test('sharing starts only after accepting; the NGO and the donor follow the volunteer; collection keeps it live; completion ends it', async () => {
    const { ngo, donor, vol, otherVol, admin, id } = await assigned();

    // Assigned but not accepted: nothing in progress yet.
    expect((await track('start', vol)).status).toBe(409);
    expect(await visible(ngo)).toHaveLength(0);

    await post(id, 'collector/accept', vol).expect(200);
    const started = (await track('start', vol).expect(200)).body.data;
    expect(started).toMatchObject({ sharing: true, activeDeliveries: 1 });
    await track('update', vol, { lat: 28.64, lng: 77.22, accuracy: 15 }).expect(200);

    const [ngoSees] = await visible(ngo);
    expect(ngoSees).toMatchObject({ bundleId: id, kind: 'OFFER', status: 'ASSIGNED', volunteer: { sharing: 'LIVE', location: { lat: 28.64, lng: 77.22 } } });
    expect(ngoSees.pickup.location).toEqual(HOME);
    const [donorSees] = await visible(donor);
    expect(donorSees).toMatchObject({ bundleId: id, kind: 'OFFER', volunteer: { name: 'Ravi', sharing: 'LIVE' } });
    expect(donorSees.shelter.address).toBeUndefined();
    expect((await visible(admin)).map((v) => v.bundleId)).toContain(id);
    expect(await visible(otherVol)).toHaveLength(0);

    // Collected: still on the way to the NGO; the donor's point is no longer shown.
    const code = (await get(id, donor).expect(200)).body.data.handoverCode;
    await post(id, 'collect', vol, { code }).expect(200);
    const [afterCollect] = await visible(ngo);
    expect(afterCollect).toMatchObject({ status: 'PICKED_UP', volunteer: { sharing: 'LIVE' } });
    expect(afterCollect.pickup.location).toBeNull();

    // NGO confirms receipt: tracking ends and sharing stops by itself.
    await post(id, 'confirm', ngo, { receivedQty: 10 }).expect(200);
    await waitFor(async () => (await visible(ngo)).length === 0);
    const upd = (await track('update', vol, { lat: 28.65, lng: 77.23 }).expect(200)).body.data;
    expect(upd).toMatchObject({ sharing: false, activeDeliveries: 0 });
  });

  test('declining an unaccepted pickup leaves nothing to share', async () => {
    const { ngo, vol, id } = await assigned();
    await post(id, 'collector/decline', vol, { reason: 'Too far for me', note: 'I do not have a vehicle today' }).expect(200);
    expect((await track('start', vol)).status).toBe(409);
    expect(await visible(ngo)).toHaveLength(0);
  });
});
