'use strict';
// NGO marks received items as handed out (photo optional). Email is not configured here,
// so the result must say NOT_CONFIGURED (never a fake "sent").
const request = require('supertest');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { createUser, bearer } = require('./helpers/factory');
const { completedOffer } = require('./helpers/completedOffer');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

// 1x1 PNG
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const get = (id, u) => request(app).get(`/api/offers/${id}`).set(bearer(u.token));
const photo = (id, u) => request(app).get(`/api/offers/${id}/distribution/photo`).set(bearer(u.token)).buffer(true).parse((res, cb) => {
  const chunks = [];
  res.on('data', (c) => chunks.push(c));
  res.on('end', () => cb(null, Buffer.concat(chunks)));
});

describe('mark distributed', () => {
  test('needs the check mark; only the NGO, only after receipt, only once; default photo when none; email result is honest', async () => {
    const { ngo, donor, vol, admin, id, post } = await completedOffer(app);
    const otherNgo = await createUser('SHELTER');

    await post(id, 'distribute', ngo, {}).expect(400); // no check mark
    await post(id, 'distribute', ngo, { distributed: false }).expect(400);
    await post(id, 'distribute', ngo, { distributed: true, extra: 1 }).expect(400);
    await post(id, 'distribute', ngo, { distributed: true, photo: 'data:image/gif;base64,AAAA' }).expect(400);
    await post(id, 'distribute', donor, { distributed: true }).expect(403);
    await post(id, 'distribute', vol, { distributed: true }).expect(403);
    await post(id, 'distribute', otherNgo, { distributed: true }).expect(404);
    await photo(id, donor).expect(404); // nothing distributed yet

    const res = await post(id, 'distribute', ngo, { distributed: true, note: 'Handed out at the night shelter' }).expect(200);
    expect(res.body.data.distribution).toMatchObject({ hasCustomPhoto: false, note: 'Handed out at the night shelter', email: { status: 'NOT_CONFIGURED', attempts: 1 } });
    await post(id, 'distribute', ngo, { distributed: true }).expect(409);

    // Donor sees it was handed out, but not the email internals; volunteers see nothing.
    const dv = (await get(id, donor).expect(200)).body.data;
    expect(dv.distribution).toMatchObject({ hasCustomPhoto: false });
    expect(dv.distribution.email).toBeUndefined();
    expect((await get(id, admin).expect(200)).body.data.distribution.email.status).toBe('NOT_CONFIGURED');

    // Default image served to donor and NGO; not to others.
    const img = await photo(id, donor).expect(200);
    expect(img.headers['content-type']).toMatch(/image\/png/);
    expect(img.body.subarray(1, 4).toString()).toBe('PNG');
    await photo(id, ngo).expect(200);
    await photo(id, otherNgo).expect(404);
    await request(app).get(`/api/offers/${id}/distribution/photo`).set(bearer(vol.token)).expect(403);

    // Retry stays honest while email is not configured.
    const again = (await post(id, 'distribution/email', ngo).expect(200)).body.data;
    expect(again.distribution.email).toMatchObject({ status: 'NOT_CONFIGURED', attempts: 2 });

    // In-app notification for the donor.
    const end = Date.now() + 3000;
    let found;
    while (!found && Date.now() < end) {
      found = (await request(app).get('/api/notifications').set(bearer(donor.token))).body.data.find((n) => n.type === 'offer.distributed');
      if (!found) await new Promise((r) => setTimeout(r, 25));
    }
    expect(found.message).toMatch(/handed out the 10 blankets/);
  });

  test('a custom photo is stored and served back', async () => {
    const { ngo, donor, id, post } = await completedOffer(app);
    const res = await post(id, 'distribute', ngo, { distributed: true, photo: PNG }).expect(200);
    expect(res.body.data.distribution.hasCustomPhoto).toBe(true);
    const img = await photo(id, donor).expect(200);
    expect(img.body.equals(Buffer.from(PNG.split(',')[1], 'base64'))).toBe(true);
  });

  test('not before receipt is confirmed; nothing received means nothing to distribute', async () => {
    const collected = await completedOffer(app, { confirm: false });
    const r = await collected.post(collected.id, 'distribute', collected.ngo, { distributed: true });
    expect(r.status).toBe(409);
    expect(r.body.error.message).toMatch(/Confirm receipt first/);

    const none = await completedOffer(app, { receivedQty: 0 });
    expect((await none.post(none.id, 'distribute', none.ngo, { distributed: true })).status).toBe(409);
  });
});
