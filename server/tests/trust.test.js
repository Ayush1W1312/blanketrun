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
const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n% test document\n').toString('base64')}`;
const FAKE_PDF = `data:application/pdf;base64,${Buffer.from('hello, not a pdf').toString('base64')}`;

async function ngo(admin, name = 'Warm Hands NGO') {
  const u = await createUser('SHELTER');
  const s = await request(app).post('/api/shelters').set(bearer(u.token))
    .send({ name, address: `${name} road`, location: { lat: 28.6675, lng: 77.2303 }, peopleServed: 80, city: 'Delhi' }).expect(201);
  await request(app).post(`/api/shelters/${s.body.data._id}/verify`).set(bearer(admin.token)).expect(200);
  const n = await request(app).post('/api/needs').set(bearer(u.token)).send({ category: 'BLANKET', quantityNeeded: 50, urgency: 'HIGH', dropOffAllowed: true }).expect(201);
  return { user: u, shelterId: s.body.data._id, needId: n.body.data._id };
}
async function offer(n, donor, quantity = 10) {
  const o = (await request(app).post('/api/offers').set(bearer(donor.token)).send({ shelterId: n.shelterId, needRequestId: n.needId, quantity, condition: 'GOOD', dropOff: true }).expect(201)).body.data;
  await request(app).post(`/api/offers/${o._id}/accept`).set(bearer(n.user.token)).send({}).expect(200);
  return o._id;
}
const complete = (n, id, receivedQty, note) => request(app).post(`/api/offers/${id}/confirm`).set(bearer(n.user.token)).send(note ? { receivedQty, note } : { receivedQty }).expect(200);
const post = (path, u, body = {}) => request(app).post(`/api/${path}`).set(bearer(u.token)).send(body);
const get = (path, u) => request(app).get(`/api/${path}`).set(bearer(u.token));
const need = async (n) => (await get('needs', n.user).expect(200)).body.data.find((x) => x._id === n.needId);
const stock = async (n) => (await get(`shelters/${n.shelterId}`, n.user).expect(200)).body.data.currentStock.BLANKET;

describe('reviews', () => {
  test('only after completion, once per offer; NGO replies once; admin can hide; profile and cards use visible reviews', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin);
    const d1 = await createUser('DONOR', { name: 'Asha Verma' });
    const d2 = await createUser('DONOR', { name: 'Bilal Khan' });
    const o1 = await offer(n, d1);
    expect((await post(`offers/${o1}/review`, d1, { rating: 5 })).status).toBe(409); // not completed yet
    await complete(n, o1, 10);
    await post(`offers/${o1}/review`, d2, { rating: 1 }).expect(404);
    await post(`offers/${o1}/review`, d1, { rating: 6 }).expect(400);
    await post(`offers/${o1}/review`, d1, { rating: 5, comment: 'Quick and kind pickup' }).expect(201);
    const again = await post(`offers/${o1}/review`, d1, { rating: 4 });
    expect(again.body.error.code).toBe('REVIEW_EXISTS');
    await post(`offers/${o1}/review/reply`, n.user, { text: 'Thank you!' }).expect(200);
    expect((await post(`offers/${o1}/review/reply`, n.user, { text: 'again' })).status).toBe(409);

    const o2 = await offer(n, d2);
    await complete(n, o2, 10);
    await post(`offers/${o2}/review`, d2, { rating: 2, comment: 'rude words here' }).expect(201);

    let profile = (await get(`discover/ngos/${n.shelterId}`, d1).expect(200)).body.data;
    expect(profile.reviews).toMatchObject({ count: 2, average: 3.5 });
    expect(profile.reviews.latest.map((r) => r.donor).sort()).toEqual(['Asha', 'Bilal']);
    expect(profile.reviews.latest.find((r) => r.donor === 'Asha')).toMatchObject({ rating: 5, reply: 'Thank you!' });
    expect((await get(`offers/${o1}`, d1)).body.data.review).toMatchObject({ rating: 5, reply: 'Thank you!' });

    const list = (await get('offers/reviews', admin).expect(200)).body.data;
    const bad = list.find((r) => r.rating === 2);
    await get('offers/reviews', n.user).expect(403);
    await post(`offers/reviews/${bad.id}/hide`, admin, {}).expect(400);
    await post(`offers/reviews/${bad.id}/hide`, admin, { reason: 'Abusive language' }).expect(200);
    profile = (await get(`discover/ngos/${n.shelterId}`, d1)).body.data;
    expect(profile.reviews).toMatchObject({ count: 1, average: 5 });
    const cards = (await get('discover/ngos?city=Delhi', d1)).body.data;
    expect(cards[0].rating).toEqual({ average: 5, count: 1 });
    await post(`offers/reviews/${bad.id}/unhide`, admin, {}).expect(200);
    expect((await get(`discover/ngos/${n.shelterId}`, d1)).body.data.reviews.count).toBe(2);
    await waitFor(async () => (await get('notifications', n.user)).body.data.some((x) => x.type === 'review.created'));
  });
});

describe('distributions (NGO-reported)', () => {
  test('cannot exceed stock on hand; reduces stock; listed and summarised as NGO-reported', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin);
    const other = await ngo(admin, 'Other NGO');
    const donor = await createUser('DONOR');
    const today = new Date().toISOString();
    let res = await post(`shelters/${n.shelterId}/distributions`, n.user, { category: 'BLANKET', quantity: 5, distributedOn: today });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({ code: 'INSUFFICIENT_STOCK', details: { onHand: 0 } });

    await complete(n, await offer(n, donor), 8, 'two torn');
    expect(await stock(n)).toBe(8);
    await post(`shelters/${n.shelterId}/distributions`, n.user, { category: 'BLANKET', quantity: 5, distributedOn: new Date(Date.now() + 86400e3).toISOString() }).expect(400);
    await post(`shelters/${n.shelterId}/distributions`, n.user, { category: 'BLANKET', quantity: 5, distributedOn: today, beneficiaries: 5, area: 'Yamuna Bazaar night camp' }).expect(201);
    expect(await stock(n)).toBe(3);
    await post(`shelters/${n.shelterId}/distributions`, other.user, { category: 'BLANKET', quantity: 1, distributedOn: today }).expect(403);
    await post(`shelters/${n.shelterId}/distributions`, admin, { category: 'BLANKET', quantity: 1, distributedOn: today }).expect(403);

    // Two reports racing for the last 3: never below zero.
    const race = await Promise.all([1, 2].map(() => post(`shelters/${n.shelterId}/distributions`, n.user, { category: 'BLANKET', quantity: 2, distributedOn: today })));
    expect(race.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(await stock(n)).toBe(1);

    const list = (await get(`shelters/${n.shelterId}/distributions`, n.user).expect(200)).body.data;
    expect(list).toHaveLength(2);
    expect(list[0].source).toBe('NGO_REPORTED');
    await get(`shelters/${n.shelterId}/distributions`, donor).expect(403);
    const profile = (await get(`discover/ngos/${n.shelterId}`, donor)).body.data;
    expect(profile.distributions).toMatchObject({ source: 'NGO_REPORTED', byCategory: [{ category: 'BLANKET', quantity: 7, records: 2, beneficiaries: 5 }] });
    expect(profile.distributions.latest[0].area).toBeDefined();
  });
});

describe('verification documents', () => {
  test('owner uploads (bytes checked, max 6), admin downloads and reviews, accepted ones stay', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin);
    const other = await ngo(admin, 'Other NGO');
    const donor = await createUser('DONOR');
    const up = (u, body) => post(`shelters/${n.shelterId}/documents`, u, body);

    let res = await up(n.user, { kind: 'REGISTRATION', filename: 'reg.pdf', file: FAKE_PDF });
    expect(res.body.error.code).toBe('FILE_INVALID');
    await up(n.user, { kind: 'REGISTRATION', filename: '../etc/passwd', file: PDF }).expect(400);
    await up(other.user, { kind: 'REGISTRATION', filename: 'reg.pdf', file: PDF }).expect(403);
    const big = `data:application/pdf;base64,${Buffer.concat([Buffer.from('%PDF-'), Buffer.alloc(2 * 1024 * 1024 + 10)]).toString('base64')}`;
    expect((await up(n.user, { kind: 'OTHER', filename: 'big.pdf', file: big })).status).toBe(400);
    const doc = (await up(n.user, { kind: 'REGISTRATION', filename: 'registration certificate.pdf', file: PDF }).expect(201)).body.data;
    expect(doc).toMatchObject({ status: 'PENDING', mime: 'application/pdf' });
    expect(doc.data).toBeUndefined();

    const shelters = (await get('shelters', admin).expect(200)).body.data;
    expect(shelters.find((s) => s._id === n.shelterId).documents).toEqual({ total: 1, pending: 1, accepted: 0 });
    const file = await request(app).get(`/api/shelters/${n.shelterId}/documents/${doc._id}`).set(bearer(admin.token)).buffer(true).parse((r, cb) => { const c = []; r.on('data', (x) => c.push(x)); r.on('end', () => cb(null, Buffer.concat(c))); }).expect(200);
    expect(file.headers['content-type']).toMatch(/application\/pdf/);
    expect(file.body.subarray(0, 5).toString()).toBe('%PDF-');
    await get(`shelters/${n.shelterId}/documents`, donor).expect(403);
    await get(`shelters/${n.shelterId}/documents`, other.user).expect(403);

    await post(`shelters/${n.shelterId}/documents/${doc._id}/review`, admin, { status: 'REJECTED' }).expect(400);
    await post(`shelters/${n.shelterId}/documents/${doc._id}/review`, n.user, { status: 'ACCEPTED' }).expect(403);
    await post(`shelters/${n.shelterId}/documents/${doc._id}/review`, admin, { status: 'ACCEPTED' }).expect(200);
    expect((await request(app).delete(`/api/shelters/${n.shelterId}/documents/${doc._id}`).set(bearer(n.user.token))).status).toBe(409);
    for (let i = 0; i < 5; i += 1) await up(n.user, { kind: 'OTHER', filename: `f${i}.pdf`, file: PDF }).expect(201);
    expect((await up(n.user, { kind: 'OTHER', filename: 'f7.pdf', file: PDF })).body.error.code).toBe('LIMIT_REACHED');
    const pending = (await get(`shelters/${n.shelterId}/documents`, n.user)).body.data.find((d) => d.status === 'PENDING');
    await request(app).delete(`/api/shelters/${n.shelterId}/documents/${pending._id}`).set(bearer(n.user.token)).expect(200);
    await waitFor(async () => (await get('notifications', admin)).body.data.some((x) => x.type === 'document.uploaded'));
    await waitFor(async () => (await get('notifications', n.user)).body.data.some((x) => x.type === 'document.reviewed'));
  });
});

describe('disputes', () => {
  test('raised by a party once; admin correction updates requirement, stock and certificate; closing twice fails', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin);
    const donor = await createUser('DONOR', { name: 'Asha Verma' });
    const stranger = await createUser('DONOR');
    const pending = (await post('offers', donor, { shelterId: n.shelterId, needRequestId: n.needId, quantity: 3, condition: 'GOOD', dropOff: true }).expect(201)).body.data._id;
    expect((await post(`offers/${pending}/disputes`, donor, { reason: 'OTHER', description: 'They never replied to me' })).status).toBe(409);
    await post(`offers/${pending}/cancel`, donor, { reason: 'changed my mind' }).expect(200);

    const id = await offer(n, donor);
    const done = (await complete(n, id, 8, 'two torn')).body.data;
    expect(await stock(n)).toBe(8);
    await post(`offers/${id}/disputes`, stranger, { reason: 'OTHER', description: 'I am not part of this' }).expect(404);
    await post(`offers/${id}/disputes`, donor, { reason: 'QUANTITY_MISMATCH', description: 'short' }).expect(400);
    const d = (await post(`offers/${id}/disputes`, donor, { reason: 'QUANTITY_MISMATCH', description: 'I gave 10 good blankets, none were torn' }).expect(201)).body.data;
    expect((await post(`offers/${id}/disputes`, n.user, { reason: 'OTHER', description: 'Counter report from the NGO side' })).body.error.code).toBe('DISPUTE_EXISTS');

    const ngoList = (await get('offers/disputes', n.user).expect(200)).body.data;
    expect(ngoList[0]).toMatchObject({ id: d.id, donor: { name: 'Asha' }, status: 'OPEN', raisedByRole: 'DONOR' });
    expect((await get('offers/disputes', stranger)).body.data).toHaveLength(0);
    expect((await get(`offers/${id}`, n.user)).body.data.dispute).toMatchObject({ status: 'OPEN', reason: 'QUANTITY_MISMATCH' });
    await post(`offers/disputes/${d.id}/resolve`, n.user, { outcome: 'RESOLVED', note: 'self-resolve' }).expect(403);
    await post(`offers/disputes/${d.id}/resolve`, admin, { outcome: 'RESOLVED', note: 'too much', correctedReceivedQty: 11 }).expect(400);

    // Admin: actually 6 usable. Requirement 8 -> 6, stock 8 -> 6, certificate shows 6.
    const r = (await post(`offers/disputes/${d.id}/resolve`, admin, { outcome: 'RESOLVED', note: 'Photos show 4 damaged blankets', correctedReceivedQty: 6 }).expect(200)).body.data;
    expect(r).toMatchObject({ status: 'RESOLVED', correction: { fromQty: 8, toQty: 6 } });
    expect(await need(n)).toMatchObject({ fulfilledQty: 6 });
    expect(await stock(n)).toBe(6);
    expect((await request(app).get(`/api/public/certificates/${done.certificateNo}`).expect(200)).body.data.quantity).toBe(6);
    expect((await post(`offers/disputes/${d.id}/resolve`, admin, { outcome: 'DISMISSED', note: 'again please' })).status).toBe(409);

    // A second report, dismissed; then a correction to 0 removes the certificate.
    const d2 = (await post(`offers/${id}/disputes`, n.user, { reason: 'ITEMS_NOT_AS_DESCRIBED', description: 'On a recount, nothing was usable at all' }).expect(201)).body.data;
    await post(`offers/disputes/${d2.id}/resolve`, admin, { outcome: 'DISMISSED', note: 'No evidence', correctedReceivedQty: 0 }).expect(400);
    await post(`offers/disputes/${d2.id}/resolve`, admin, { outcome: 'RESOLVED', note: 'Confirmed by photos', correctedReceivedQty: 0 }).expect(200);
    expect(await need(n)).toMatchObject({ fulfilledQty: 0, status: 'OPEN' });
    await request(app).get(`/api/public/certificates/${done.certificateNo}`).expect(404);
    await waitFor(async () => (await get('notifications', admin)).body.data.some((x) => x.type === 'dispute.opened'));
    await waitFor(async () => (await get('notifications', donor)).body.data.some((x) => x.type === 'dispute.resolved'));
  });
});

describe('NGO insights', () => {
  test('numbers come from offers, reviews, NGO-reported distributions and disputes', async () => {
    const admin = await createUser('ADMIN');
    const n = await ngo(admin);
    const donors = await Promise.all([1, 2, 3].map(() => createUser('DONOR')));
    const a = await offer(n, donors[0]);
    await complete(n, a, 10);
    const b = await offer(n, donors[1], 6);
    await complete(n, b, 4, 'two missing');
    const c = (await post('offers', donors[2], { shelterId: n.shelterId, needRequestId: n.needId, quantity: 3, condition: 'GOOD', dropOff: true }).expect(201)).body.data._id;
    await post(`offers/${c}/reject`, n.user, { reason: 'Covered already' }).expect(200);
    await post(`offers/${a}/review`, donors[0], { rating: 4 }).expect(201);
    await post(`shelters/${n.shelterId}/distributions`, n.user, { category: 'BLANKET', quantity: 9, distributedOn: new Date().toISOString() }).expect(201);
    await post(`offers/${b}/disputes`, donors[1], { reason: 'QUANTITY_MISMATCH', description: 'I gave six, not four' }).expect(201);

    const ins = (await get('offers/insights', n.user).expect(200)).body.data;
    expect(ins.offers).toMatchObject({ total: 3, acceptedEver: 2, acceptanceRate: 67, completed: 2 });
    expect(ins.offers.byStatus).toMatchObject({ COMPLETED: 2, REJECTED: 1 });
    expect(ins.offers.medianHoursToAccept).toBeGreaterThanOrEqual(0);
    expect(ins.items).toEqual({ offered: 16, received: 14, receivedRate: 88 });
    expect(ins.byCategory).toEqual([{ category: 'BLANKET', offers: 2, offered: 16, received: 14 }]);
    expect(ins.daily).toHaveLength(30);
    expect(ins.daily.at(-1).quantity).toBe(14);
    expect(ins.rating).toMatchObject({ average: 4, count: 1 });
    expect(ins.distributions).toMatchObject({ source: 'NGO_REPORTED', byCategory: [{ category: 'BLANKET', quantity: 9 }] });
    expect(ins.disputes).toEqual({ open: 1, total: 1 });

    await get('offers/insights', admin).expect(400);
    expect((await get(`offers/insights?shelterId=${n.shelterId}`, admin).expect(200)).body.data.items.received).toBe(14);
    await get('offers/insights', donors[0]).expect(403);
  });
});

test('G3 models are registered', () => {
  for (const m of ['Review', 'Dispute', 'Distribution', 'ShelterDocument']) expect(mongoose.modelNames()).toContain(m);
});
