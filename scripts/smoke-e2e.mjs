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

console.table(results);
console.log(failures ? `${failures} check(s) FAILED` : 'All smoke checks passed');
process.exit(failures ? 1 : 0);
