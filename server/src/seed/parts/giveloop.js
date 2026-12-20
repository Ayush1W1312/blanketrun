'use strict';
// SEED DATA (GiveLoop demo): direct Donor -> verified NGO donations in Dehradun.
// Every record is sample data: [Seed] names, isSeed: true, @seed.blanketrun emails.
//
//   3 verified Dehradun NGOs with open requirements for jackets, sweaters and caps/gloves.
//   (No open Dehradun BLANKET need, so the Delhi allocation worked example stays exact.)
//   Donor 1 (Ayush Gusain), all states a demo needs:
//     - 2 completed donations with certificates (one OTP-verified pickup, one drop-off)
//     - 1 collector assigned: the donor sees a live 6-digit hand-over code, volunteer1 collects
//     - 1 waiting for the NGO to accept
//     - 1 pickup that failed 3 times: ACTION_REQUIRED, donor must decide (never auto-reassigned)
// Reserved quantities on requirements match the accepted offers, exactly as the live flow leaves them.
const crypto = require('crypto');
const mongoose = require('mongoose');

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const certNo = () => `BR-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

const NGOS = [
  { key: 'doon', name: '[Seed] Doon Winter Relief Trust', email: 'ngo.doon@seed.blanketrun', address: 'Near Clock Tower, Rajpur Road, Dehradun', lat: 30.3242, lng: 78.0418, people: 120 },
  { key: 'rajpur', name: '[Seed] Rajpur Road Seva Samiti', email: 'ngo.rajpur@seed.blanketrun', address: 'Jakhan, Rajpur Road, Dehradun', lat: 30.3567, lng: 78.0672, people: 90 },
  { key: 'rispana', name: '[Seed] Rispana Night Shelter', email: 'ngo.rispana@seed.blanketrun', address: 'Rispana Bridge, Haridwar Road, Dehradun', lat: 30.2966, lng: 78.0560, people: 70 },
];
// Donor 1's home in Dehradun (pickup point).
const HOME = { area: 'Paltan Bazaar, Dehradun', address: '[Seed] House 14, Paltan Bazaar, Dehradun 248001', lat: 30.3204, lng: 78.0383 };

function km(a, b) {
  const r = (d) => (d * Math.PI) / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return Math.round(2 * 6371 * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Validates with the model, then inserts with explicit (past) timestamps. */
async function insertWithTimes(modelName, docs) {
  const Model = mongoose.model(modelName);
  const rows = [];
  for (const d of docs) {
    const { __times, ...data } = d;
    const doc = new Model(data);
    await doc.validate();
    rows.push({ ...doc.toObject({ depopulate: true }), ...__times });
  }
  if (rows.length) await Model.collection.insertMany(rows);
}

module.exports = async function seedGiveLoop({ admin, donors, volunteers, mk }) {
  const User = mongoose.model('User');
  const Shelter = mongoose.model('Shelter');
  const now = Date.now();
  const donor = donors[0];
  const collector = volunteers[0];

  // ---- NGOs (verified, accepting) and their managers
  const ngo = {};
  for (const n of NGOS) {
    const user = await User.create(mk(`[Seed] ${n.name.replace('[Seed] ', '')} Manager`, n.email, 'SHELTER'));
    const shelter = await Shelter.create({
      name: n.name,
      adminUserId: user._id,
      address: n.address,
      location: { type: 'Point', coordinates: [n.lng, n.lat] },
      peopleServed: n.people,
      urgency: 'HIGH',
      verified: true,
      verifiedBy: admin._id,
      verifiedAt: new Date(now - 20 * DAY),
      verificationScope: 'A BlanketRun admin reviewed the registration details and the representative. This is not an audit of every distribution.',
      city: 'Dehradun',
      description: `[Seed] Sample NGO in Dehradun supporting about ${n.people} people through the winter.`,
      donationAvailability: 'ACCEPTING',
      organization: { registrationNumber: `SEED-UK-${n.key.toUpperCase()}`, organizationType: 'NGO', representativeName: `[Seed] ${n.key} representative` },
      isSeed: true,
    });
    user.shelterId = shelter._id;
    await user.save();
    ngo[n.key] = { ...n, user, shelter };
  }

  // ---- Requirements
  const needDocs = [];
  const need = (key, category, quantityNeeded, urgency, extra = {}) => {
    const doc = {
      _id: new mongoose.Types.ObjectId(),
      shelterId: ngo[key].shelter._id,
      category,
      quantityNeeded,
      urgency,
      note: `[Seed] ${extra.note || 'Winter requirement'}`,
      source: 'FORM',
      status: extra.status || 'OPEN',
      fulfilledQty: extra.fulfilledQty || 0,
      reservedQty: extra.reservedQty || 0,
      acceptingOffers: extra.status !== 'FULFILLED',
      dropOffAllowed: Boolean(extra.dropOffAllowed),
      maxPickupKm: 25,
      statusHistory: [{ status: 'OPEN', by: ngo[key].user._id, newQty: quantityNeeded, urgency, note: 'Need posted', at: new Date(now - 15 * DAY) }],
      isSeed: true,
      __times: { createdAt: new Date(now - 15 * DAY), updatedAt: new Date(now - DAY) },
    };
    if (doc.status !== 'OPEN') doc.statusHistory.push({ status: doc.status, by: ngo[key].user._id, newQty: quantityNeeded, note: `${doc.fulfilledQty} received`, at: new Date(now - 4 * DAY) });
    needDocs.push(doc);
    return doc;
  };
  const doonBlanket = need('doon', 'BLANKET', 25, 'HIGH', { status: 'FULFILLED', fulfilledQty: 25, note: 'Blankets for the night shelter (covered)' });
  const doonJacket = need('doon', 'JACKET', 40, 'HIGH', { reservedQty: 12, note: 'Adult jackets, all sizes' });
  const doonCaps = need('doon', 'CAP_GLOVES', 30, 'MEDIUM', { dropOffAllowed: true, note: 'Woollen caps and gloves' });
  const rajpurSweater = need('rajpur', 'SWEATER', 40, 'HIGH', { status: 'PARTIALLY_FULFILLED', fulfilledQty: 10, dropOffAllowed: true, note: 'Sweaters for children and elderly' });
  need('rajpur', 'JACKET', 25, 'MEDIUM', { note: 'Jackets for daily-wage workers' });
  const rispanaSweater = need('rispana', 'SWEATER', 35, 'CRITICAL', { reservedQty: 15, note: 'Families sleeping near the riverbank' });
  need('rispana', 'JACKET', 20, 'MEDIUM', { note: 'Jackets, any condition' });
  await insertWithTimes('NeedRequest', needDocs);

  // ---- Donor 1's offers
  const base = (n, needDoc, extra) => ({
    _id: new mongoose.Types.ObjectId(),
    donorId: donor._id,
    shelterId: n.shelter._id,
    needRequestId: needDoc._id,
    category: needDoc.category,
    condition: 'GOOD',
    dropOff: false,
    pickupArea: HOME.area,
    pickupAddress: HOME.address,
    pickupLocation: { type: 'Point', coordinates: [HOME.lng, HOME.lat] },
    shareAddressConsent: true,
    distanceKm: km(HOME, n),
    isSeed: true,
    ...extra,
  });
  const h = (status, at, by, role, note) => ({ status, at, by, role, note });
  const t = (days, hours = 0) => new Date(now - days * DAY - hours * HOUR);
  const offers = [];

  // 1) Completed, OTP-verified pickup by volunteer1: 25 blankets to Doon, 9 days ago.
  const c1 = t(9);
  offers.push(base(ngo.doon, doonBlanket, {
    quantity: 25,
    condition: 'NEW',
    description: '[Seed] 25 new double-bed blankets, packed in 5 bundles.',
    status: 'COMPLETED',
    acceptedAt: t(11),
    windowEndsAt: t(8),
    pickupSlot: { from: t(9, 4), to: t(9, 2) },
    collector: { kind: 'VOLUNTEER', userId: collector._id, name: collector.name, acceptedAt: t(9, 4) },
    collectedAt: t(9, 3),
    receivedQty: 25,
    completedAt: c1,
    certificateNo: certNo(),
    statusHistory: [
      h('PENDING', t(12), donor._id, 'DONOR', 'Offer submitted'),
      h('ACCEPTED', t(11), ngo.doon.user._id, 'SHELTER', 'Accepted. 25 reserved against the requirement.'),
      h('PICKUP_SCHEDULED', t(10), ngo.doon.user._id, 'SHELTER', 'Pickup slot set'),
      h('COLLECTOR_ASSIGNED', t(10), ngo.doon.user._id, 'SHELTER', 'Collector: volunteer Riya'),
      h('COLLECTED', t(9, 3), collector._id, 'VOLUNTEER', 'Collected from the donor (code verified)'),
      h('COMPLETED', c1, ngo.doon.user._id, 'SHELTER', '25 of 25 received'),
    ],
    __times: { createdAt: t(12), updatedAt: c1 },
  }));
  // 2) Completed drop-off: 12 sweaters to Rajpur, 10 received (2 were torn), 4 days ago.
  const c2 = t(4);
  offers.push(base(ngo.rajpur, rajpurSweater, {
    quantity: 12,
    description: '[Seed] Hand-knitted sweaters, mixed sizes.',
    dropOff: true,
    pickupArea: undefined,
    pickupAddress: undefined,
    pickupLocation: undefined,
    shareAddressConsent: false,
    distanceKm: null,
    status: 'COMPLETED',
    acceptedAt: t(6),
    windowEndsAt: t(3),
    pickupSlot: { from: t(4, 6), to: t(4, 4) },
    receivedQty: 10,
    receivedNote: 'Two sweaters were torn and could not be distributed',
    completedAt: c2,
    certificateNo: certNo(),
    statusHistory: [
      h('PENDING', t(7), donor._id, 'DONOR', 'Offer submitted'),
      h('ACCEPTED', t(6), ngo.rajpur.user._id, 'SHELTER', 'Accepted. 12 reserved against the requirement.'),
      h('PICKUP_SCHEDULED', t(5), ngo.rajpur.user._id, 'SHELTER', 'Drop-off slot set'),
      h('COMPLETED', c2, ngo.rajpur.user._id, 'SHELTER', '10 of 12 received: Two sweaters were torn and could not be distributed'),
    ],
    __times: { createdAt: t(7), updatedAt: c2 },
  }));
  // 3) Collector assigned right now: the donor sees a 6-digit code; volunteer1 has it under "NGO pickups".
  offers.push(base(ngo.doon, doonJacket, {
    quantity: 12,
    description: '[Seed] 12 winter jackets (adult M/L/XL).',
    status: 'COLLECTOR_ASSIGNED',
    reservedQty: 12,
    acceptedAt: t(1),
    windowEndsAt: new Date(now + 2 * DAY),
    pickupSlot: { from: new Date(now + 20 * HOUR), to: new Date(now + 22 * HOUR) },
    // volunteer1 already accepted, so the code is live and they can share their location.
    collector: { kind: 'VOLUNTEER', userId: collector._id, name: collector.name, acceptedAt: new Date(now - HOUR) },
    codeIssuedAt: new Date(now - HOUR),
    statusHistory: [
      h('PENDING', t(2), donor._id, 'DONOR', 'Offer submitted'),
      h('ACCEPTED', t(1), ngo.doon.user._id, 'SHELTER', 'Accepted. 12 reserved against the requirement.'),
      h('PICKUP_SCHEDULED', t(0, 2), ngo.doon.user._id, 'SHELTER', 'Pickup slot set'),
      h('COLLECTOR_ASSIGNED', t(0, 1), ngo.doon.user._id, 'SHELTER', 'Collector: volunteer Riya'),
      h('COLLECTOR_ASSIGNED', new Date(now - HOUR), collector._id, 'VOLUNTEER', 'Volunteer Riya accepted the pickup'),
    ],
    __times: { createdAt: t(2), updatedAt: t(0, 1) },
  }));
  // 4) Waiting for the NGO: 20 caps & gloves to Doon.
  offers.push(base(ngo.doon, doonCaps, {
    quantity: 20,
    condition: 'NEW',
    description: '[Seed] 10 woollen caps and 10 pairs of gloves, new with tags.',
    status: 'PENDING',
    preferredSlots: [{ from: new Date(now + DAY + 10 * HOUR), to: new Date(now + DAY + 13 * HOUR) }],
    statusHistory: [h('PENDING', t(0, 5), donor._id, 'DONOR', 'Offer submitted')],
    __times: { createdAt: t(0, 5), updatedAt: t(0, 5) },
  }));
  // 5) DEMO: pickup failed 3 times -> PICKUP_DELAYED / ACTION_REQUIRED. The donor decides.
  const attempts = [
    { at: t(3), role: 'VOLUNTEER', by: collector._id, reason: 'Donor not at home at the slot time' },
    { at: t(2), role: 'SHELTER', by: ngo.rispana.user._id, reason: 'Our vehicle was unavailable' },
    { at: t(0, 6), role: 'SHELTER', by: ngo.rispana.user._id, reason: 'Volunteer could not reach the address in time' },
  ];
  offers.push(base(ngo.rispana, rispanaSweater, {
    quantity: 15,
    description: '[Seed] 15 sweaters (DEMO: this pickup failed 3 times).',
    status: 'ACTION_REQUIRED',
    actionReason: 'FAILED_PICKUPS',
    resumeStatus: 'ACCEPTED',
    failedPickupAttempts: 3,
    reservedQty: 15,
    acceptedAt: t(5),
    windowEndsAt: new Date(now + DAY),
    actionRequiredAt: t(0, 6),
    decisionDueAt: new Date(now + 3 * DAY - 6 * HOUR),
    auditLog: attempts.map((a, i) => ({ action: 'PICKUP_FAILED', by: a.by, role: a.role, reason: a.reason, attempt: i + 1, at: a.at })),
    statusHistory: [
      h('PENDING', t(6), donor._id, 'DONOR', 'Offer submitted'),
      h('ACCEPTED', t(5), ngo.rispana.user._id, 'SHELTER', 'Accepted. 15 reserved against the requirement.'),
      ...attempts.map((a, i) => h(i === 2 ? 'ACTION_REQUIRED' : 'ACCEPTED', a.at, a.by, a.role, `Pickup attempt ${i + 1} unsuccessful: ${a.reason}${i === 2 ? '. Waiting for the donor to decide.' : '. The NGO will reschedule.'}`)),
    ],
    __times: { createdAt: t(6), updatedAt: t(0, 6) },
  }));
  await insertWithTimes('Offer', offers);

  // ---- What the completed donations changed: NGO stock, last delivery, a rating, notifications.
  await Shelter.updateOne({ _id: ngo.doon.shelter._id }, { $inc: { 'currentStock.BLANKET': 25 }, $set: { lastDeliveryAt: c1 } });
  await Shelter.updateOne({ _id: ngo.rajpur.shelter._id }, { $inc: { 'currentStock.SWEATER': 10 }, $set: { lastDeliveryAt: c2 } });
  await insertWithTimes('Review', [{ offerId: offers[0]._id, shelterId: ngo.doon.shelter._id, donorId: donor._id, rating: 5, comment: '[Seed] Volunteer was on time and polite.', __times: { createdAt: t(8), updatedAt: t(8) } }]);
  await insertWithTimes('Notification', [
    { userId: donor._id, type: 'offer.actionRequired', title: 'Urgent: pickup failed 3 times', message: '[Seed] Rispana Night Shelter could not collect your sweaters after 3 attempts. Choose another NGO, give one last chance, or cancel.', link: '/donor/offers', __times: { createdAt: t(0, 6) } },
    { userId: donor._id, type: 'offer.collectorAssigned', title: 'Collector assigned', message: '[Seed] Riya will collect your jackets for Doon Winter Relief Trust. Your hand-over code is on your dashboard.', link: '/donor', __times: { createdAt: t(0, 1) } },
    { userId: collector._id, type: 'offer.collectorAssigned', title: 'New NGO pickup', message: '[Seed] Doon Winter Relief Trust asked you to collect 12 jackets from a donor in Paltan Bazaar.', link: '/volunteer/pickups', __times: { createdAt: t(0, 1) } },
    { userId: ngo.doon.user._id, type: 'offer.created', title: 'New donation offer', message: '[Seed] A donor offered 20 caps & gloves against your requirement.', link: '/shelter/offers', __times: { createdAt: t(0, 5) } },
  ]);

  return Object.values(ngo).map((n) => ({ key: n.key, user: n.user, shelter: n.shelter }));
};
