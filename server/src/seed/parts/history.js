'use strict';
// SEED DATA (Phase 5): completed deliveries from the last 30 days, so the
// distribution trend and public impact have history on a fresh demo database.
//
// Every past delivery is complete and consistent, exactly as the live flow
// would have left it: a verified donation, a FULFILLED need, a CONFIRMED bundle
// with its full status history, verification logs, FIFO attribution, ledger
// entries (DONATION_IN, RESERVE, DISTRIBUTE) and inventory.distributed.
// Donations are fully used, so they never affect today's allocation.
// Dates respect the worked example: Shelter A's last delivery is 10 days ago,
// Shelter B's 3 days ago, Shelter C has never received one.
const crypto = require('crypto');
const mongoose = require('mongoose');

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;

const DELIVERIES = [
  { shelter: 'A', daysAgo: 28, category: 'BLANKET', qty: 30 },
  { shelter: 'B', daysAgo: 26, category: 'BLANKET', qty: 20 },
  { shelter: 'A', daysAgo: 21, category: 'JACKET', qty: 12 },
  { shelter: 'B', daysAgo: 19, category: 'CAP_GLOVES', qty: 18 },
  { shelter: 'A', daysAgo: 14, category: 'BLANKET', qty: 25 },
  { shelter: 'B', daysAgo: 12, category: 'JACKET', qty: 10 },
  { shelter: 'A', daysAgo: 10, category: 'SWEATER', qty: 15 },
  { shelter: 'B', daysAgo: 7, category: 'BLANKET', qty: 15 },
  { shelter: 'B', daysAgo: 3, category: 'SWEATER', qty: 10 },
];

const code = () => `BR-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6).replace(/[01]/g, '7')}`;

/** Validates with the model, then inserts with explicit (past) timestamps. */
async function insertPast(modelName, docs) {
  const Model = mongoose.model(modelName);
  const rows = [];
  for (const d of docs) {
    const doc = new Model(d);
    await doc.validate();
    rows.push({ ...doc.toObject({ depopulate: true }), ...d.__times });
  }
  rows.forEach((r) => delete r.__times);
  await Model.collection.insertMany(rows);
}

module.exports = async function seedHistory({ admin, donors, volunteers, shelters }) {
  const byKey = Object.fromEntries(shelters.map((s) => [s.key, s]));
  const couriers = volunteers.filter((v) => v.isAvailable);
  const now = Date.now();
  const docs = { Donation: [], NeedRequest: [], Bundle: [], DonationAttribution: [], VerificationLog: [], InventoryLedger: [] };
  const distributed = {};
  const shelterStock = {};

  DELIVERIES.forEach((d, i) => {
    const s = byKey[d.shelter];
    const donor = donors[i % donors.length];
    const volunteer = couriers[i % couriers.length];
    const confirmedAt = new Date(now - d.daysAgo * DAY);
    const at = (hoursBefore) => new Date(confirmedAt.getTime() - hoursBefore * HOUR);
    const donationId = new mongoose.Types.ObjectId();
    const needId = new mongoose.Types.ObjectId();
    const bundleId = new mongoose.Types.ObjectId();
    const items = [{ category: d.category, quantity: d.qty, condition: 'GOOD' }];

    docs.Donation.push({
      _id: donationId,
      donorId: donor._id,
      items,
      pickupAddress: '[Seed] Drop-off at collection centre',
      status: 'VERIFIED',
      acceptedItems: [{ category: d.category, quantity: d.qty }],
      verifiedBy: admin._id,
      verifiedAt: at(30),
      statusHistory: [
        { status: 'PENDING', at: at(40), by: donor._id, note: 'Donation submitted' },
        { status: 'VERIFIED', at: at(30), by: admin._id, note: 'Items checked at the collection centre' },
      ],
      isSeed: true,
      __times: { createdAt: at(40), updatedAt: at(30) },
    });

    docs.NeedRequest.push({
      _id: needId,
      shelterId: s.shelter._id,
      category: d.category,
      quantityNeeded: d.qty,
      fulfilledQty: d.qty,
      urgency: 'HIGH',
      source: 'FORM',
      note: '[Seed] Past need',
      status: 'FULFILLED',
      statusHistory: [
        { status: 'OPEN', at: at(48), by: s.user._id, newQty: d.qty, urgency: 'HIGH', note: 'Need posted' },
        { status: 'FULFILLED', at: confirmedAt, by: volunteer._id, newQty: d.qty, note: `${d.qty} delivered` },
      ],
      isSeed: true,
      __times: { createdAt: at(48), updatedAt: confirmedAt },
    });

    docs.Bundle.push({
      _id: bundleId,
      code: code(),
      category: d.category,
      quantity: d.qty,
      shelterId: s.shelter._id,
      needRequestId: needId,
      volunteerId: volunteer._id,
      status: 'CONFIRMED',
      qrNonce: crypto.randomBytes(16).toString('hex'),
      pickedUpAt: at(3),
      confirmedAt,
      statusHistory: [
        { status: 'RESERVED', at: at(24), by: admin._id, note: 'Reserved by allocation' },
        { status: 'ASSIGNED', at: at(20), by: volunteer._id, note: 'Claimed by volunteer' },
        { status: 'PICKED_UP', at: at(3), by: volunteer._id, note: 'QR verified at pickup' },
        { status: 'CONFIRMED', at: confirmedAt, by: volunteer._id, note: 'Delivery code confirmed by shelter' },
      ],
      isSeed: true,
      __times: { createdAt: at(24), updatedAt: confirmedAt },
    });

    docs.DonationAttribution.push({ donationId, bundleId, category: d.category, quantity: d.qty, __times: { createdAt: at(24), updatedAt: at(24) } });
    docs.VerificationLog.push(
      { bundleId, type: 'PICKUP', actorId: volunteer._id, success: true, reason: 'OK', __times: { createdAt: at(3) } },
      { bundleId, type: 'DELIVERY', actorId: volunteer._id, success: true, reason: 'OK', __times: { createdAt: confirmedAt } },
    );
    docs.InventoryLedger.push(
      { category: d.category, type: 'DONATION_IN', quantity: d.qty, refType: 'Donation', refId: donationId, actorId: admin._id, note: `[Seed] Donation ${donationId}`, __times: { createdAt: at(30) } },
      { category: d.category, type: 'RESERVE', quantity: d.qty, refType: 'Bundle', refId: bundleId, actorId: admin._id, note: '[Seed] Past allocation', __times: { createdAt: at(24) } },
      { category: d.category, type: 'DISTRIBUTE', quantity: d.qty, refType: 'Bundle', refId: bundleId, actorId: volunteer._id, note: '[Seed] Past delivery', __times: { createdAt: confirmedAt } },
    );

    distributed[d.category] = (distributed[d.category] || 0) + d.qty;
    const sk = String(s.shelter._id);
    shelterStock[sk] = shelterStock[sk] || {};
    shelterStock[sk][d.category] = (shelterStock[sk][d.category] || 0) + d.qty;
  });

  for (const [model, rows] of Object.entries(docs)) await insertPast(model, rows);

  const Inventory = mongoose.model('Inventory');
  for (const [category, qty] of Object.entries(distributed)) {
    await Inventory.updateOne({ category }, { $inc: { distributed: qty } });
  }
  const Shelter = mongoose.model('Shelter');
  for (const [shelterId, stock] of Object.entries(shelterStock)) {
    await Shelter.updateOne({ _id: shelterId }, { $inc: Object.fromEntries(Object.entries(stock).map(([c, q]) => [`currentStock.${c}`, q])) });
  }
  return DELIVERIES.length;
};
