'use strict';
// Failed pickup escalation: 3 unsuccessful attempts -> the donor decides (never auto-reassigned).
const request = require('supertest');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const DAY = 24 * 3600e3;
const HOME = { lat: 30.3165, lng: 78.0322 }; // Dehradun

async function ngoWithNeed(admin, { name, location, category = 'SWEATER', verify = true }) {
  const ngo = await createUser('SHELTER');
  const s = await request(app).post('/api/shelters').set(bearer(ngo.token))
    .send({ name, address: `${name}, Dehradun`, location, peopleServed: 60, city: 'Dehradun' }).expect(201);
  if (verify) await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const n = await request(app).post('/api/needs').set(bearer(ngo.token)).send({ category, quantityNeeded: 40, urgency: 'HIGH' }).expect(201);
  return { ngo, shelterId: s.body.data._id, needId: n.body.data._id };
}

const post = (id, path, u, body = {}) => request(app).post(`/api/offers/${id}/${path}`).set(bearer(u.token)).send(body);
const get = (id, u) => request(app).get(`/api/offers/${id}`).set(bearer(u.token));
const needOf = async (ngo, needId) => (await request(app).get('/api/needs').set(bearer(ngo.token)).expect(200)).body.data.find((x) => x._id === needId);

async function scheduleAndAssign(a, id, vol) {
  const from = new Date(Date.now() + DAY);
  await post(id, 'schedule', a.ngo, { from, to: new Date(from.getTime() + 2 * 3600e3) }).expect(200);
  await post(id, 'collector', a.ngo, { kind: 'VOLUNTEER', volunteerId: String(vol.user._id) }).expect(200);
  await post(id, 'collector/accept', vol).expect(200);
}

describe('failed pickup escalation', () => {
  test('3 failures -> donor decides; last chance once; change NGO opens a new pending offer and releases the reservation', async () => {
    const admin = await createUser('ADMIN');
    const a = await ngoWithNeed(admin, { name: 'Doon Seva NGO', location: { lat: 30.3242, lng: 78.0418 } });
    const b = await ngoWithNeed(admin, { name: 'Rajpur Warmth Trust', location: { lat: 30.3456, lng: 78.0605 } });
    const far = await ngoWithNeed(admin, { name: 'Unverified Shelter', location: { lat: 30.30, lng: 78.05 }, verify: false });
    const donor = await createUser('DONOR', { name: 'Ayush Gusain' });
    const vol = await createUser('VOLUNTEER', { name: 'Riya Volunteer', isAvailable: true });

    const offer = (await request(app).post('/api/offers').set(bearer(donor.token)).send({
      shelterId: a.shelterId, needRequestId: a.needId, quantity: 15, condition: 'GOOD',
      pickupArea: 'Paltan Bazaar', pickupAddress: 'House 12, Paltan Bazaar, Dehradun', pickupLocation: HOME, shareAddressConsent: true,
    }).expect(201)).body.data;
    const id = offer._id;
    await post(id, 'accept', a.ngo).expect(200);
    expect((await needOf(a.ngo, a.needId)).reservedQty).toBe(15);

    // Attempt 1 by the volunteer: back to ACCEPTED, collector and code cleared, NGO reschedules.
    await scheduleAndAssign(a, id, vol);
    await post(id, 'pickup-failed', donor, { reason: 'x' }).expect(403);
    let o = (await post(id, 'pickup-failed', vol, { reason: 'Donor not at home' }).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'ACCEPTED', failedPickupAttempts: 1, released: true });
    o = (await get(id, donor).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'ACCEPTED', failedPickupAttempts: 1 });
    expect(o.collector).toBeUndefined();
    expect(o.handoverCode).toBeUndefined();
    await post(id, 'pickup-failed', a.ngo, { reason: 'again' }).expect(409); // nothing scheduled now

    // Attempts 2 and 3 by the NGO -> ACTION_REQUIRED (FAILED_PICKUPS), reservation still held.
    await scheduleAndAssign(a, id, vol);
    await post(id, 'pickup-failed', a.ngo, { reason: 'Vehicle broke down' }).expect(200);
    await scheduleAndAssign(a, id, vol);
    o = (await post(id, 'pickup-failed', a.ngo, { reason: 'Address not reachable' }).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'ACTION_REQUIRED', actionReason: 'FAILED_PICKUPS', failedPickupAttempts: 3 });
    expect((await needOf(a.ngo, a.needId)).reservedQty).toBe(15);
    await post(id, 'decision', donor, { action: 'EXTEND' }).expect(409); // extension is for missed windows only

    // Alternatives: verified NGOs needing the same item, excluding the current one.
    const alts = (await request(app).get(`/api/offers/${id}/alternatives`).set(bearer(donor.token)).expect(200)).body.data;
    expect(alts.map((x) => x.id)).toEqual([b.shelterId]);
    expect(alts[0].requirement.id).toBe(b.needId);
    expect(far.shelterId).not.toBe(alts[0].id);

    // One last chance: once only. A further failure comes straight back to the donor.
    o = (await post(id, 'decision', donor, { action: 'FINAL_CHANCE', reason: 'Please try once more on Sunday' }).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'ACCEPTED', finalChanceUsed: true });
    await scheduleAndAssign(a, id, vol);
    await post(id, 'pickup-failed', vol, { reason: 'Donor unreachable on phone' }).expect(200);
    o = (await get(id, donor).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'ACTION_REQUIRED', failedPickupAttempts: 4 });
    await post(id, 'decision', donor, { action: 'FINAL_CHANCE' }).expect(409);

    // Change NGO: needs a target; refuses the same NGO; then moves the items.
    await post(id, 'decision', donor, { action: 'CHANGE_NGO' }).expect(400);
    await post(id, 'decision', donor, { action: 'CHANGE_NGO', shelterId: a.shelterId, needRequestId: a.needId }).expect(400);
    const moved = (await post(id, 'decision', donor, { action: 'CHANGE_NGO', shelterId: b.shelterId, needRequestId: b.needId, reason: 'Closer NGO can collect today' }).expect(200)).body.data;
    expect(moved).toMatchObject({ status: 'PENDING', quantity: 15, replacedOfferId: id, replacesOfferId: id });
    expect(moved.shelterId._id).toBe(b.shelterId);

    const old = (await get(id, donor).expect(200)).body.data;
    expect(old).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DONOR', replacedByOfferId: moved._id });
    expect((await needOf(a.ngo, a.needId)).reservedQty).toBe(0);
    expect((await needOf(b.ngo, b.needId)).reservedQty).toBe(0); // B must accept first

    // Audit trail: every report and decision with actor role, reason and time.
    const actions = old.auditLog.map((e) => [e.action, e.role]);
    expect(actions).toEqual([
      ['PICKUP_FAILED', 'VOLUNTEER'], ['PICKUP_FAILED', 'SHELTER'], ['PICKUP_FAILED', 'SHELTER'],
      ['FINAL_CHANCE', 'DONOR'], ['PICKUP_FAILED', 'VOLUNTEER'], ['CHANGE_NGO', 'DONOR'],
    ]);
    expect(old.auditLog.every((e) => e.at && e.reason)).toBe(true);
    // The old NGO cannot see the new offer.
    await get(moved._id, a.ngo).expect(404);
  });

  test('cancel after failed pickups releases the reservation and is audited', async () => {
    const admin = await createUser('ADMIN');
    const a = await ngoWithNeed(admin, { name: 'Doon Seva NGO', location: { lat: 30.3242, lng: 78.0418 } });
    const donor = await createUser('DONOR');
    const vol = await createUser('VOLUNTEER', { isAvailable: true });
    const id = (await request(app).post('/api/offers').set(bearer(donor.token)).send({
      shelterId: a.shelterId, needRequestId: a.needId, quantity: 5, condition: 'NEW',
      pickupArea: 'Clock Tower', pickupAddress: 'Shop 3, Clock Tower, Dehradun', pickupLocation: HOME, shareAddressConsent: true,
    }).expect(201)).body.data._id;
    await post(id, 'accept', a.ngo).expect(200);
    for (let i = 0; i < 3; i += 1) {
      await scheduleAndAssign(a, id, vol);
      await post(id, 'pickup-failed', a.ngo, { reason: `Attempt ${i + 1} missed` }).expect(200);
    }
    // The decision is the donor's: the NGO cannot cancel it away.
    const blocked = await post(id, 'cancel', a.ngo, { reason: 'Too much trouble' }).expect(409);
    expect(blocked.body.error.code).toBe('INVALID_OFFER_STATE');
    const o = (await post(id, 'decision', donor, { action: 'CANCEL', reason: 'Gave them to a neighbour instead' }).expect(200)).body.data;
    expect(o).toMatchObject({ status: 'CANCELLED', cancelReason: 'Gave them to a neighbour instead' });
    expect(o.auditLog.at(-1)).toMatchObject({ action: 'CANCEL', role: 'DONOR' });
    expect(o.auditLog.filter((e) => e.action === 'CANCEL')).toHaveLength(1);
    expect((await needOf(a.ngo, a.needId)).reservedQty).toBe(0);
  });
});
