'use strict';
// A direct offer taken all the way to COMPLETED (NGO staff collector), for distribution tests.
const request = require('supertest');
const { createUser, bearer } = require('./factory');

const HOME = { lat: 28.62, lng: 77.21 };
const DAY = 24 * 3600e3;

async function completedOffer(app, { receivedQty = 10, donorEmail, confirm = true } = {}) {
  const admin = await createUser('ADMIN');
  const ngo = await createUser('SHELTER');
  const s = await request(app).post('/api/shelters').set(bearer(ngo.token))
    .send({ name: 'Warm Hands NGO', address: 'Kashmere Gate', location: { lat: 28.6675, lng: 77.2303 }, peopleServed: 80, city: 'Delhi' }).expect(201);
  await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const n = await request(app).post('/api/needs').set(bearer(ngo.token)).send({ category: 'BLANKET', quantityNeeded: 50, urgency: 'HIGH' }).expect(201);
  const donor = await createUser('DONOR', { name: 'Asha Verma', ...(donorEmail ? { email: donorEmail } : {}) });
  const vol = await createUser('VOLUNTEER', { isAvailable: true });
  const post = (id, p, u, body = {}) => request(app).post(`/api/offers/${id}/${p}`).set(bearer(u.token)).send(body);
  const o = (await request(app).post('/api/offers').set(bearer(donor.token)).send({
    shelterId: s.body.data._id, needRequestId: n.body.data._id, quantity: 10, condition: 'GOOD',
    pickupArea: 'Connaught Place', pickupAddress: 'Flat 4, Block B', pickupLocation: HOME, shareAddressConsent: true,
  }).expect(201)).body.data;
  await post(o._id, 'accept', ngo).expect(200);
  const from = new Date(Date.now() + DAY);
  await post(o._id, 'schedule', ngo, { from, to: new Date(from.getTime() + 3600e3) }).expect(200);
  await post(o._id, 'collector', ngo, { kind: 'STAFF', name: 'Mohan' }).expect(200);
  const code = (await request(app).get(`/api/offers/${o._id}`).set(bearer(donor.token))).body.data.handoverCode;
  await post(o._id, 'collect', ngo, { code }).expect(200);
  if (confirm) await post(o._id, 'confirm', ngo, receivedQty < 10 ? { receivedQty, note: 'Some were damaged' } : { receivedQty }).expect(200);
  return { admin, ngo, donor, vol, id: o._id, post };
}

module.exports = { completedOffer };
