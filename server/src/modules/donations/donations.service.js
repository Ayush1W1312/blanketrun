'use strict';
const Donation = require('./donation.model');
const inventory = require('../inventory');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { paginate } = require('../../shared/utils/response');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');

async function create(body, donorId) {
  const doc = {
    donorId,
    items: body.items,
    pickupAddress: body.pickupAddress,
    status: 'PENDING',
    statusHistory: [{ status: 'PENDING', by: donorId, note: 'Donation submitted' }],
  };
  if (body.pickupLocation) doc.pickupLocation = { type: 'Point', coordinates: [body.pickupLocation.lng, body.pickupLocation.lat] };
  return Donation.create(doc);
}

async function list({ status, page, limit }, user) {
  const filter = {};
  if (user.role === 'DONOR') filter.donorId = user.id;
  if (status) filter.status = status;
  const p = paginate({ page, limit });
  const query = Donation.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit);
  if (user.role === 'ADMIN') query.populate('donorId', 'name email phone');
  const [items, total] = await Promise.all([query.lean(), Donation.countDocuments(filter)]);
  return { items, meta: p.meta(total) };
}

async function getAccessible(id, user) {
  const donation = await Donation.findById(id).populate('donorId', 'name email').lean();
  if (!donation) throw new ApiError(404, codes.NOT_FOUND, 'Donation not found');
  if (user.role !== 'ADMIN' && String(donation.donorId._id) !== String(user.id)) {
    throw new ApiError(403, codes.FORBIDDEN, 'You can only view your own donations');
  }
  return donation;
}

function offeredByCategory(items) {
  const totals = {};
  for (const i of items) totals[i.category] = (totals[i.category] || 0) + i.quantity;
  return totals;
}

async function verify(id, { acceptedItems, note }, actorId) {
  const existing = await Donation.findById(id).lean();
  if (!existing) throw new ApiError(404, codes.NOT_FOUND, 'Donation not found');
  if (existing.status !== 'PENDING') throw new ApiError(409, codes.DONATION_ALREADY_PROCESSED, `Donation is already ${existing.status}`);

  const offered = offeredByCategory(existing.items);
  for (const a of acceptedItems) {
    if (!offered[a.category]) {
      throw new ApiError(400, codes.ACCEPTED_EXCEEDS_OFFERED, `${a.category} was not part of this donation`);
    }
    if (a.quantity > offered[a.category]) {
      throw new ApiError(400, codes.ACCEPTED_EXCEEDS_OFFERED, `Cannot accept ${a.quantity} ${a.category}: only ${offered[a.category]} offered`);
    }
  }
  const accepted = acceptedItems.filter((a) => a.quantity > 0);

  const donation = await withTransaction(async (session) => {
    // Atomic PENDING -> VERIFIED: a second verify (or a concurrent one) matches nothing.
    const updated = await Donation.findOneAndUpdate(
      { _id: id, status: 'PENDING' },
      {
        $set: { status: 'VERIFIED', acceptedItems: accepted, verifiedBy: actorId, verifiedAt: new Date() },
        $push: { statusHistory: { status: 'VERIFIED', by: actorId, note: note || 'Items checked at the collection centre' } },
      },
      { session, returnDocument: 'after' },
    );
    if (!updated) throw new ApiError(409, codes.DONATION_ALREADY_PROCESSED, 'Donation was already processed');
    for (const a of accepted) {
      await inventory.receiveDonationStock(a.category, a.quantity, { session, refId: updated._id, actorId, note: `Donation ${updated._id}` });
    }
    return updated;
  });

  // After commit only.
  for (const a of accepted) inventory.emitInventoryChanged(a.category, 'DONATION_IN', a.quantity, 'Donation', donation._id);
  eventBus.emit(eventBus.EVENTS.DONATION_VERIFIED, {
    donationId: String(donation._id),
    donorId: String(donation.donorId),
    acceptedItems: accepted,
    actorId: String(actorId),
  });
  return donation;
}

async function reject(id, { reason }, actorId) {
  const donation = await Donation.findOneAndUpdate(
    { _id: id, status: 'PENDING' },
    {
      $set: { status: 'REJECTED', rejectionReason: reason, verifiedBy: actorId, verifiedAt: new Date() },
      $push: { statusHistory: { status: 'REJECTED', by: actorId, note: reason } },
    },
    { returnDocument: 'after' },
  );
  if (!donation) {
    const exists = await Donation.exists({ _id: id });
    if (!exists) throw new ApiError(404, codes.NOT_FOUND, 'Donation not found');
    throw new ApiError(409, codes.DONATION_ALREADY_PROCESSED, 'Donation was already processed');
  }
  return donation;
}

/**
 * Donor transparency timeline. Phase 2 covers submitted / verified / rejected.
 * Bundle steps (reserved -> picked up -> confirmed) come from the bundles
 * module once it is implemented (Phase 4); until then that part is empty.
 */
async function timeline(id, user) {
  const donation = await getAccessible(id, user);
  const entries = donation.statusHistory.map((h) => ({
    type: h.status,
    title: { PENDING: 'Donation submitted', VERIFIED: 'Verified at collection centre', REJECTED: 'Donation not accepted' }[h.status],
    note: h.note,
    at: h.at,
  }));

  let distribution = [];
  let distributionAvailable = true;
  try {
    // Lazy require: bundles also depends on donations (FIFO attribution).
    // eslint-disable-next-line global-require
    distribution = await require('../bundles').getDonationTimeline(id);
  } catch (err) {
    if (err.code !== codes.NOT_IMPLEMENTED) throw err;
    distributionAvailable = false;
  }
  return { donation, entries, distribution, distributionAvailable };
}

// ---- integration ----

/** Verified donations of a category, oldest verification first (FIFO attribution). */
async function listVerifiedForAttribution(category, { session } = {}) {
  const rows = await Donation.find({ status: 'VERIFIED', 'acceptedItems.category': category })
    .sort({ verifiedAt: 1, _id: 1 })
    .select('donorId acceptedItems verifiedAt')
    .session(session || null)
    .lean();
  return rows.map((d) => ({
    donationId: d._id,
    donorId: d.donorId,
    acceptedQty: d.acceptedItems.filter((a) => a.category === category).reduce((s, a) => s + a.quantity, 0),
  }));
}

/** { PENDING, VERIFIED, REJECTED } counts. */
async function countByStatus() {
  const rows = await Donation.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  const out = { PENDING: 0, VERIFIED: 0, REJECTED: 0 };
  rows.forEach((r) => { out[r._id] = r.n; });
  return out;
}

/** Number of distinct donors with at least one verified donation. */
async function countDonors() {
  return (await Donation.distinct('donorId', { status: 'VERIFIED' })).length;
}

/** Distinct donor ids of the given donations. */
async function getDonorIds(donationIds) {
  if (!donationIds.length) return [];
  const ids = await Donation.distinct('donorId', { _id: { $in: donationIds } });
  return ids.map(String);
}

/** Ids of every donation made by this donor (any status). */
async function listIdsByDonor(donorId) {
  return Donation.distinct('_id', { donorId });
}

module.exports = { create, list, verify, reject, timeline, listVerifiedForAttribution, getDonorIds, listIdsByDonor, countByStatus, countDonors };
