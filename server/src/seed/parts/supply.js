'use strict';
// SEED DATA (Phase 2, M1): donations, inventory + ledger, shelter needs.
// Matches the allocation worked example: 100 verified blankets; needs A 80, B 30, C 80.
const mongoose = require('mongoose');
const inventory = require('../../modules/inventory');

const HOUR = 60 * 60 * 1000;

module.exports = async function seedSupply({ admin, donors, shelters }) {
  const Donation = mongoose.model('Donation');
  const NeedRequest = mongoose.model('NeedRequest');
  const now = Date.now();

  // Verified donations, oldest first (FIFO attribution uses verifiedAt).
  const verified = [
    { donor: donors[0], hoursAgo: 72, items: [{ category: 'BLANKET', quantity: 40, condition: 'NEW' }, { category: 'JACKET', quantity: 15, condition: 'GOOD' }] },
    { donor: donors[1], hoursAgo: 48, items: [{ category: 'BLANKET', quantity: 35, condition: 'GOOD' }, { category: 'CAP_GLOVES', quantity: 30, condition: 'NEW' }] },
    { donor: donors[2], hoursAgo: 24, items: [{ category: 'BLANKET', quantity: 25, condition: 'USABLE' }, { category: 'JACKET', quantity: 10, condition: 'NEW' }] },
  ];

  for (const v of verified) {
    const submittedAt = new Date(now - (v.hoursAgo + 3) * HOUR);
    const verifiedAt = new Date(now - v.hoursAgo * HOUR);
    const accepted = v.items.map(({ category, quantity }) => ({ category, quantity }));
    const donation = await Donation.create({
      donorId: v.donor._id,
      items: v.items,
      pickupAddress: '[Seed] Drop-off at collection centre',
      status: 'VERIFIED',
      acceptedItems: accepted,
      verifiedBy: admin._id,
      verifiedAt,
      statusHistory: [
        { status: 'PENDING', at: submittedAt, by: v.donor._id, note: 'Donation submitted' },
        { status: 'VERIFIED', at: verifiedAt, by: admin._id, note: 'Items checked at the collection centre' },
      ],
      isSeed: true,
    });
    for (const a of accepted) {
      await inventory.receiveDonationStock(a.category, a.quantity, { refId: donation._id, actorId: admin._id, note: `[Seed] Donation ${donation._id}` });
    }
  }

  // One pending donation for the admin verification queue.
  await Donation.create({
    donorId: donors[0]._id,
    items: [{ category: 'BLANKET', quantity: 20, condition: 'NEW' }, { category: 'SWEATER', quantity: 12, condition: 'GOOD' }],
    pickupAddress: '[Seed] Lajpat Nagar, Delhi',
    status: 'PENDING',
    statusHistory: [{ status: 'PENDING', at: new Date(now - 2 * HOUR), by: donors[0]._id, note: 'Donation submitted' }],
    isSeed: true,
  });

  // Open needs (worked example) + one jacket need.
  const byKey = Object.fromEntries(shelters.map((s) => [s.key, s]));
  const needs = [
    { key: 'A', category: 'BLANKET', quantityNeeded: 80, urgency: 'HIGH', note: '[Seed] Nights below 6°C this week' },
    { key: 'B', category: 'BLANKET', quantityNeeded: 30, urgency: 'MEDIUM', note: '[Seed]' },
    { key: 'C', category: 'BLANKET', quantityNeeded: 80, urgency: 'CRITICAL', note: '[Seed] Families with infants, no blankets left' },
    { key: 'C', category: 'JACKET', quantityNeeded: 20, urgency: 'HIGH', note: '[Seed]' },
  ];
  for (const n of needs) {
    const s = byKey[n.key];
    await NeedRequest.create({
      shelterId: s.shelter._id,
      category: n.category,
      quantityNeeded: n.quantityNeeded,
      urgency: n.urgency,
      note: n.note,
      source: 'FORM',
      status: 'OPEN',
      statusHistory: [{ status: 'OPEN', by: s.user._id, newQty: n.quantityNeeded, urgency: n.urgency, note: 'Need posted' }],
      isSeed: true,
    });
  }
};
