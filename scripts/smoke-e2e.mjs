// End-to-end smoke check against a running stack (API + seeded database).
// Usage: node scripts/smoke-e2e.mjs [apiBase]   (default http://localhost:5000)
// Reads SEED_DEFAULT_PASSWORD from server/.env (never printed). Run `npm run seed` first:
// it uses donor2 + Rajpur Road Seva Samiti so donor1's demo states stay untouched.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const API = (process.argv[2] || 'http://localhost:5000').replace(/\/$/, '');
const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const envText = readFileSync(path.join(root, 'server', '.env'), 'utf8');
const PASSWORD = /^SEED_DEFAULT_PASSWORD=(.*)$/m.exec(envText)?.[1]?.trim();
if (!PASSWORD) throw new Error('SEED_DEFAULT_PASSWORD missing in server/.env');

let failures = 0;
const results = [];
const check = (name, ok, detail = '') => {
  results.push({ step: name, result: ok ? 'PASS' : 'FAIL', detail });
  if (!ok) failures += 1;
};

async function call(method, url, { token, body } = {}) {
  const res = await fetch(`${API}${url}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, json, text };
}
const login = async (email) => {
  const r = await call('POST', '/api/auth/login', { body: { email, password: PASSWORD } });
  return r.status === 200 ? r.json.data.token : null;
};

// 1. Health and database
for (const p of ['/health', '/api/health']) {
  const r = await call('GET', p);
  check(`GET ${p}`, r.status === 200 && r.json?.data?.db === 'connected', `${r.status} db=${r.json?.data?.db}`);
}
const unknown = await call('GET', '/api/does-not-exist');
check('Unknown route -> 404 JSON envelope', unknown.status === 404 && unknown.json?.success === false, `${unknown.status} ${unknown.json?.error?.code}`);
const cors = await fetch(`${API}/api/health`, { headers: { Origin: 'http://localhost:5173' } });
check('CORS allows the web app origin', cors.headers.get('access-control-allow-origin') === 'http://localhost:5173');

// 2. Seeded accounts authenticate (emails are case-insensitive)
const tokens = {};
for (const email of ['donor1@seed.blanketrun', 'donor2@seed.blanketrun', 'shelterA@seed.blanketrun', 'ngo.rajpur@seed.blanketrun', 'volunteer1@seed.blanketrun', 'volunteer2@seed.blanketrun', 'admin@seed.blanketrun']) {
  tokens[email.toLowerCase()] = await login(email);
  check(`Login ${email}`, Boolean(tokens[email.toLowerCase()]));
}
const bad = await call('POST', '/api/auth/login', { body: { email: 'donor1@seed.blanketrun', password: 'wrong-password' } });
check('Wrong password -> 401', bad.status === 401, String(bad.status));
const donor = tokens['donor2@seed.blanketrun'];
const ngo = tokens['ngo.rajpur@seed.blanketrun'];
const vol = tokens['volunteer2@seed.blanketrun'];

// 3. Full lifecycle
const HOME = { lat: 30.3165, lng: 78.0322 };
const found = await call('GET', `/api/discover/ngos?lat=${HOME.lat}&lng=${HOME.lng}&radiusKm=10&category=JACKET&condition=GOOD`, { token: donor });
const rajpur = found.json?.data?.find((n) => n.name.includes('Rajpur'));
const req = rajpur?.requirements.find((r) => r.category === 'JACKET' && r.openForOffers);
check('Discover: Rajpur NGO needs jackets within 10 km', Boolean(req), `${found.json?.data?.length} NGOs; first=${found.json?.data?.[0]?.name}`);

const created = await call('POST', '/api/offers', {
  token: donor,
  body: { shelterId: rajpur.id, needRequestId: req.id, quantity: 6, condition: 'GOOD', description: 'Smoke test jackets', pickupArea: 'Paltan Bazaar', pickupAddress: 'Smoke test, Paltan Bazaar, Dehradun', pickupLocation: HOME, shareAddressConsent: true },
});
const id = created.json?.data?._id;
check('1. Donor offers items', created.status === 201 && created.json.data.status === 'PENDING', `${created.status} ${created.json?.error?.message || ''}`);

const acc = await call('POST', `/api/offers/${id}/accept`, { token: ngo, body: {} });
check('2. NGO accepts (quantity reserved)', acc.status === 200 && acc.json.data.reservedQty === 6, `${acc.status} reserved=${acc.json?.data?.reservedQty}`);

const from = new Date(Date.now() + 3600e3);
const sch = await call('POST', `/api/offers/${id}/schedule`, { token: ngo, body: { from, to: new Date(from.getTime() + 2 * 3600e3) } });
const vols = await call('GET', '/api/offers/collectors', { token: ngo });
const v2 = vols.json?.data?.find((v) => v.name.includes('Arjun'));
const asg = await call('POST', `/api/offers/${id}/collector`, { token: ngo, body: { kind: 'VOLUNTEER', volunteerId: v2?.id } });
check('3. NGO schedules pickup & assigns volunteer', sch.status === 200 && asg.status === 200 && asg.json.data.status === 'COLLECTOR_ASSIGNED', `${sch.status}/${asg.status}`);
check('   NGO never sees the code', asg.json?.data?.handoverCode === undefined);
const volAcc = await call('POST', `/api/offers/${id}/collector/accept`, { token: vol, body: {} });
check('   Volunteer accepts the pickup', volAcc.status === 200 && volAcc.json.data.awaitingCollectorReply === false, `${volAcc.status} ${volAcc.json?.error?.message || ''}`);

const dview = await call('GET', `/api/offers/${id}`, { token: donor });
const code = dview.json?.data?.handoverCode;
check('4. Donor views 6-digit OTP', /^\d{6}$/.test(code || ''));

const wrong = await call('POST', `/api/offers/${id}/collect`, { token: vol, body: { code: code === '000000' ? '111111' : '000000' } });
check('   Wrong OTP rejected', wrong.status === 400 && wrong.json?.error?.code === 'OTP_INVALID', String(wrong.status));
const col = await call('POST', `/api/offers/${id}/collect`, { token: vol, body: { code } });
check('5. Volunteer submits OTP', col.status === 200 && col.json.data.status === 'COLLECTED', `${col.status} ${col.json?.error?.message || ''}`);

const conf = await call('POST', `/api/offers/${id}/confirm`, { token: ngo, body: { receivedQty: 5, note: 'One jacket had a broken zip' } });
const certNo = conf.json?.data?.certificateNo;
check('6. NGO confirms received quantity', conf.status === 200 && conf.json.data.status === 'COMPLETED' && conf.json.data.receivedQty === 5, `${conf.status}`);

const cert = await call('GET', `/api/public/certificates/${certNo}`);
const qr = await fetch(`${API}/api/public/certificates/${certNo}/qr.svg`);
const rev = await call('POST', `/api/offers/${id}/review`, { token: donor, body: { rating: 5, comment: 'Smoke test: smooth hand-over' } });
check('7. Certificate (public, QR) & rating work', cert.status === 200 && cert.json.data.quantity === 5 && cert.json.data.handover === 'CODE_VERIFIED' && qr.status === 200 && rev.status === 201, `cert=${cert.status} qr=${qr.status} review=${rev.status}`);

// 4. Failed-pickup escalation (read-only on donor1's demo offer)
const d1 = tokens['donor1@seed.blanketrun'];
const mine = await call('GET', '/api/offers?status=ACTION_REQUIRED', { token: d1 });
const demo = mine.json?.data?.find((o) => o.actionReason === 'FAILED_PICKUPS');
check('Demo offer: 3 failed pickups, action required', demo?.failedPickupAttempts === 3 && demo?.auditLog?.length === 3);
const alts = demo ? await call('GET', `/api/offers/${demo._id}/alternatives`, { token: d1 }) : { json: {} };
check('Change NGO alternatives offered', (alts.json?.data || []).length > 0, (alts.json?.data || []).map((a) => a.name).join(', '));
const certs = await call('GET', '/api/offers?status=COMPLETED', { token: d1 });
check('Ayush Gusain has 2 certificates', (certs.json?.data || []).filter((o) => o.certificateNo).length === 2);

// 5. Portal audit: NGO, volunteer, admin, auth rules (donor3 + Rispana, so donor1's demo states stay intact)
const d3 = await login('donor3@seed.blanketrun');
const risp = await login('ngo.rispana@seed.blanketrun');
const admin = tokens['admin@seed.blanketrun'];
const v1 = tokens['volunteer1@seed.blanketrun'];
const needsOf = async (t) => (await call('GET', '/api/needs?limit=50', { token: t })).json?.data || [];

// NGO: create, edit, close a requirement
const newNeed = await call('POST', '/api/needs', { token: risp, body: { category: 'CAP_GLOVES', quantityNeeded: 15, urgency: 'MEDIUM', note: 'Smoke audit' } });
const nid = newNeed.json?.data?._id;
const edited = await call('PATCH', `/api/needs/${nid}`, { token: risp, body: { quantityNeeded: 18 } });
const closed = await call('PATCH', `/api/needs/${nid}`, { token: risp, body: { status: 'CANCELLED' } });
check('NGO creates, edits and closes a requirement', newNeed.status === 201 && edited.json?.data?.quantityNeeded === 18 && closed.json?.data?.status === 'CANCELLED', `${newNeed.status}/${edited.status}/${closed.status}`);

// NGO: availability toggle blocks new offers
const rispShelterId = (await call('GET', '/api/auth/me', { token: risp })).json?.data?.shelterId;
const jacketNeed = (await needsOf(risp)).find((n) => n.category === 'JACKET' && ['OPEN', 'PARTIALLY_FULFILLED'].includes(n.status));
const paused = await call('PATCH', `/api/shelters/${rispShelterId}`, { token: risp, body: { donationAvailability: 'PAUSED', availabilityNote: 'Store room full' } });
const blocked = await call('POST', '/api/offers', { token: d3, body: { shelterId: rispShelterId, needRequestId: jacketNeed?._id, quantity: 4, condition: 'GOOD', dropOff: false, pickupArea: 'Paltan Bazaar', pickupAddress: 'Audit lane, Dehradun', pickupLocation: HOME, shareAddressConsent: true } });
await call('PATCH', `/api/shelters/${rispShelterId}`, { token: risp, body: { donationAvailability: 'ACCEPTING' } });
check('Availability toggle: paused NGO refuses offers (409)', paused.status === 200 && blocked.status === 409 && blocked.json?.error?.code === 'NGO_NOT_ACCEPTING', `${paused.status}/${blocked.status}`);

// Offer, reject needs a reason
const o1 = await call('POST', '/api/offers', { token: d3, body: { shelterId: rispShelterId, needRequestId: jacketNeed?._id, quantity: 4, condition: 'GOOD', pickupArea: 'Paltan Bazaar', pickupAddress: 'Audit lane, Dehradun', pickupLocation: HOME, shareAddressConsent: true } });
const noReason = await call('POST', `/api/offers/${o1.json?.data?._id}/reject`, { token: risp, body: {} });
const rej = await call('POST', `/api/offers/${o1.json?.data?._id}/reject`, { token: risp, body: { reason: 'Requirement already covered' } });
check('NGO reject requires a reason; donor sees it', noReason.status === 400 && rej.status === 200 && rej.json?.data?.decisionReason === 'Requirement already covered', `${noReason.status}/${rej.status}`);

// Reserved vs remaining: only confirmed receipt reduces what is still needed
const before = (await needsOf(risp)).find((n) => n._id === jacketNeed._id);
const o2 = (await call('POST', '/api/offers', { token: d3, body: { shelterId: rispShelterId, needRequestId: jacketNeed._id, quantity: 5, condition: 'GOOD', pickupArea: 'Paltan Bazaar', pickupAddress: 'Audit lane 2, Dehradun', pickupLocation: HOME, shareAddressConsent: true } })).json?.data;
const pendingView = (await call('GET', `/api/offers/${o2._id}`, { token: risp })).json?.data;
const shownName = (pendingView?.donor?.name || '').replace(/^\[Seed\]\s*/, '');
check('NGO privacy: exact address and full donor name hidden before acceptance', pendingView && pendingView.pickupAddress === undefined && shownName && !shownName.includes(' '), pendingView?.donor?.name);
await call('POST', `/api/offers/${o2._id}/accept`, { token: risp, body: {} });
const afterAccept = (await needsOf(risp)).find((n) => n._id === jacketNeed._id);
check('Accept reserves, fulfilled unchanged', afterAccept.reservedQty === before.reservedQty + 5 && afterAccept.fulfilledQty === before.fulfilledQty, `reserved ${before.reservedQty}->${afterAccept.reservedQty}, fulfilled ${before.fulfilledQty}->${afterAccept.fulfilledQty}`);
const from2 = new Date(Date.now() + 2 * 3600e3);
await call('POST', `/api/offers/${o2._id}/schedule`, { token: risp, body: { from: from2, to: new Date(from2.getTime() + 3600e3) } });
const v1id = (await call('GET', '/api/auth/me', { token: v1 })).json?.data?._id;
await call('POST', `/api/offers/${o2._id}/collector`, { token: risp, body: { kind: 'VOLUNTEER', volunteerId: v1id } });
await call('POST', `/api/offers/${o2._id}/collector/accept`, { token: v1, body: {} });
const volSees = (await call('GET', `/api/offers/${o2._id}`, { token: v1 })).json?.data;
const otherVol = await call('GET', `/api/offers/${o2._id}`, { token: vol });
check('Volunteer sees address only while assigned; other volunteers get 404', Boolean(volSees?.pickupAddress) && volSees.handoverCode === undefined && otherVol.status === 404, `other=${otherVol.status}`);
const code2 = (await call('GET', `/api/offers/${o2._id}`, { token: d3 })).json?.data?.handoverCode;
await call('POST', `/api/offers/${o2._id}/collect`, { token: v1, body: { code: code2 } });
const volAfter = (await call('GET', `/api/offers/${o2._id}`, { token: v1 })).json?.data;
check('Address hidden from volunteer again after collection', volAfter && volAfter.pickupAddress === undefined, volAfter?.status);
const tooMany = await call('POST', `/api/offers/${o2._id}/confirm`, { token: risp, body: { receivedQty: 9 } });
const noNote = await call('POST', `/api/offers/${o2._id}/confirm`, { token: risp, body: { receivedQty: 3 } });
await call('POST', `/api/offers/${o2._id}/confirm`, { token: risp, body: { receivedQty: 5 } });
const afterConfirm = (await needsOf(risp)).find((n) => n._id === jacketNeed._id);
check('Confirm: cannot exceed offered; fewer needs a note', tooMany.status === 400 && noNote.status === 400, `${tooMany.status}/${noNote.status}`);
check('Confirmed receipt moves reserved -> fulfilled', afterConfirm.reservedQty === before.reservedQty && afterConfirm.fulfilledQty === before.fulfilledQty + 5, `reserved ${afterConfirm.reservedQty}, fulfilled ${afterConfirm.fulfilledQty}`);

// Admin: verification queue, audit visibility, disputes
const shelterList = (await call('GET', '/api/shelters?limit=50', { token: admin })).json?.data || [];
const unverified = shelterList.find((x) => !x.verified);
check('Admin sees unverified NGOs for review', Boolean(unverified), unverified?.name);
const adminOffers = (await call('GET', '/api/offers?status=ACTION_REQUIRED', { token: admin })).json?.data || [];
check('Admin sees escalated offers with the audit log', adminOffers.some((o) => o.auditLog?.length >= 3));
const disp = await call('GET', '/api/offers/disputes', { token: admin });
check('Admin dispute list loads', disp.status === 200);
const forbidden = await call('GET', '/api/offers/disputes?status=OPEN', { token: v1 });
check('RBAC: volunteer cannot open admin lists (403)', forbidden.status === 403, String(forbidden.status));

// Auth: register (role-aware) and duplicate email
const stamp = Date.now();
const reg = await call('POST', '/api/auth/register', { body: { name: 'Audit Volunteer', email: `audit.${stamp}@example.test`, password: 'Audit-pass-123', role: 'VOLUNTEER' } });
const dup = await call('POST', '/api/auth/register', { body: { name: 'Audit Volunteer', email: `audit.${stamp}@example.test`, password: 'Audit-pass-123', role: 'VOLUNTEER' } });
const noAuth = await call('GET', '/api/offers');
check('Register works; duplicate email 409; no token 401', reg.status === 201 && reg.json?.data?.user?.role === 'VOLUNTEER' && dup.status === 409 && noAuth.status === 401, `${reg.status}/${dup.status}/${noAuth.status}`);

console.table(results);
console.log(failures ? `${failures} check(s) FAILED` : 'All smoke checks passed');
process.exit(failures ? 1 : 0);
