'use strict';
// Thank-you email with SendGrid configured. fetch is mocked: nothing leaves the machine.
process.env.SENDGRID_API_KEY = 'SG.test-key-not-real';
process.env.EMAIL_FROM = 'sender@example.org';
process.env.EMAIL_FROM_NAME = 'BlanketRun';
// Default photos: a folder with two known images, plus a file that is not an image.
const fs = require('fs');
const os = require('os');
const path = require('path');
const PHOTOS = fs.mkdtempSync(path.join(os.tmpdir(), 'br-photos-'));
const JPG_BYTES = Buffer.from('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==', 'base64');
fs.writeFileSync(path.join(PHOTOS, 'drive one.jpeg'), JPG_BYTES);
fs.writeFileSync(path.join(PHOTOS, 'drive two.jpg'), JPG_BYTES);
fs.writeFileSync(path.join(PHOTOS, 'notes.txt'), 'not a photo');
process.env.DEFAULT_PHOTOS_DIR = PHOTOS;

const request = require('supertest');
const app = require('../src/app');
const { startDB, clearDB, stopDB } = require('./helpers/db');
const { completedOffer } = require('./helpers/completedOffer');

beforeAll(startDB);
afterEach(clearDB);
afterAll(stopDB);

const realFetch = global.fetch;
let calls;
function mockSendGrid(status = 202, body = '') {
  calls = [];
  global.fetch = jest.fn(async (url, opts) => {
    if (String(url).startsWith('https://api.sendgrid.com/')) {
      calls.push({ url, opts, body: JSON.parse(opts.body) });
      return new Response(body, { status, headers: body ? { 'Content-Type': 'application/json' } : {} });
    }
    return realFetch(url, opts);
  });
}
afterEach(() => {
  global.fetch = realFetch;
});

describe('thank-you email via SendGrid', () => {
  test('sent to the donor with a default photo from the folder inline, the full name and the heartfelt message; no certificate link', async () => {
    mockSendGrid(202);
    const { ngo, id, post } = await completedOffer(app, { receivedQty: 8, donorEmail: 'asha.donor@example.org' });
    const res = await post(id, 'distribute', ngo, { distributed: true, note: 'Given out at Kashmere Gate' }).expect(200);
    expect(res.body.data.distribution.email).toMatchObject({ status: 'SENT', attempts: 1 });

    expect(calls).toHaveLength(1);
    const { opts, body } = calls[0];
    expect(opts.headers.Authorization).toBe('Bearer SG.test-key-not-real');
    expect(body.personalizations[0].to).toEqual([{ email: 'asha.donor@example.org' }]);
    expect(body.from).toEqual({ email: 'sender@example.org', name: 'BlanketRun' });
    expect(body.subject).toMatch(/Thank you for your donation, Asha Verma!/);
    const html = body.content.find((c) => c.type === 'text/html').value;
    const text = body.content.find((c) => c.type === 'text/plain').value;
    for (const part of [html, text]) {
      expect(part).toMatch(/never wasted/);
      expect(part).toMatch(/8 blankets/);
      expect(part).toMatch(/Given out at Kashmere Gate/);
      expect(part).toMatch(/Thank you for your donation, Asha Verma!/);
      expect(part).toMatch(/did not add a photo of this handover, so this is a sample picture/); // honest about the default image
      expect(part).not.toMatch(/certificate/i);
      expect(part).not.toMatch(/ones in this photo/); // the default picture shows no people
    }
    expect(html).toMatch(/src="cid:distribution"/);
    expect(body.attachments[0]).toMatchObject({ type: 'image/jpeg', filename: 'blanketrun-distribution.jpg', disposition: 'inline', content_id: 'distribution' });
    expect(Buffer.from(body.attachments[0].content, 'base64').equals(JPG_BYTES)).toBe(true);

    // The donor's in-app view shows the same default photo that was emailed.
    const img = await request(app).get(`/api/offers/${id}/distribution/photo`).set({ Authorization: `Bearer ${ngo.token}` }).buffer(true).parse((r, cb) => { const c = []; r.on('data', (x) => c.push(x)); r.on('end', () => cb(null, Buffer.concat(c))); });
    expect(img.headers['content-type']).toMatch(/image\/jpeg/);

    await post(id, 'distribution/email', ngo).expect(409); // already sent
  });

  test('a SendGrid refusal is stored and shown; retry sends it', async () => {
    mockSendGrid(403, JSON.stringify({ errors: [{ message: 'The from address does not match a verified Sender Identity' }] }));
    const { ngo, id, post } = await completedOffer(app);
    const res = await post(id, 'distribute', ngo, { distributed: true }).expect(200);
    expect(res.body.data.distribution.email).toMatchObject({ status: 'FAILED', attempts: 1 });
    expect(res.body.data.distribution.email.error).toMatch(/403.*verified Sender Identity/);

    mockSendGrid(202);
    const again = (await post(id, 'distribution/email', ngo).expect(200)).body.data;
    expect(again.distribution.email).toMatchObject({ status: 'SENT', attempts: 2, error: null });
  });

  test('a custom photo goes into the email instead of the default', async () => {
    mockSendGrid(202);
    const { ngo, id, post } = await completedOffer(app);
    const jpg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';
    await post(id, 'distribute', ngo, { distributed: true, photo: jpg }).expect(200);
    const { body } = calls[0];
    expect(body.attachments[0]).toMatchObject({ type: 'image/jpeg', filename: 'blanketrun-distribution.jpg' });
    const html = body.content.find((c) => c.type === 'text/html').value;
    expect(html).toMatch(/Photo shared by Warm Hands NGO/);
    expect(html).toMatch(/people just like the ones in this photo/);
  });
});
