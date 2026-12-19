'use strict';
const mongoose = require('mongoose');
const QRCode = require('qrcode');
const { customAlphabet } = require('nanoid');
const Bundle = require('./bundle.model');
const DonationAttribution = require('./donationAttribution.model');
const VerificationLog = require('./verificationLog.model');
const tokens = require('./tokens');
const donations = require('../donations');
const inventory = require('../inventory');
const needs = require('../needs');
const shelters = require('../shelters');
const users = require('../users');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { BUNDLE_PENDING_STATUS, BUNDLE_IN_TRANSIT_STATUS } = require('../../shared/utils/constants');
const { paginate } = require('../../shared/utils/response');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');

const { EVENTS } = eventBus;
const MAX_OTP_ATTEMPTS = 5;

// No 0/O/1/I so codes are easy to read aloud.
const makeCode = customAlphabet('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 6);
const oid = (id) => new mongoose.Types.ObjectId(String(id));
const same = (a, b) => a != null && b != null && String(a._id || a) === String(b._id || b);

// ---------------------------------------------------------------------------
// Allocation contract (Phase 3)
// ---------------------------------------------------------------------------

/** { [shelterId]: qty } of bundles still on the way (RESERVED / ASSIGNED / PICKED_UP). */
async function getPendingQtyByShelter(category, { session } = {}) {
  const rows = await Bundle.aggregate([
    { $match: { category, status: { $in: [...BUNDLE_PENDING_STATUS] } } },
    { $group: { _id: '$shelterId', qty: { $sum: '$quantity' } } },
  ]).session(session || null);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.qty]));
}

/**
 * FIFO attribution: each bundle's quantity is drawn from verified donations,
 * oldest verification first, skipping what earlier bundles already took.
 * Stock added by manual adjustment has no donor, so a bundle can be only
 * partly attributed. Returns attribution docs to insert.
 */
async function planAttributions(category, bundles, session) {
  const sources = await donations.listVerifiedForAttribution(category, { session });
  if (!sources.length) return [];
  const used = await DonationAttribution.aggregate([
    { $match: { category, donationId: { $in: sources.map((s) => oid(s.donationId)) } } },
    { $group: { _id: '$donationId', qty: { $sum: '$quantity' } } },
  ]).session(session || null);
  const usedBy = new Map(used.map((u) => [String(u._id), u.qty]));
  const pool = sources
    .map((s) => ({ ...s, left: s.acceptedQty - (usedBy.get(String(s.donationId)) || 0) }))
    .filter((s) => s.left > 0);

  const docs = [];
  let p = 0;
  for (const b of bundles) {
    let need = b.quantity;
    while (need > 0 && p < pool.length) {
      const take = Math.min(need, pool[p].left);
      docs.push({ donationId: pool[p].donationId, donorId: pool[p].donorId, bundleId: b._id, category, quantity: take });
      pool[p].left -= take;
      need -= take;
      if (pool[p].left === 0) p += 1;
    }
  }
  return docs;
}

/**
 * Called by allocation approve inside its transaction (stock is already reserved).
 * ({ run, lines: [{ shelterId, needRequestId, finalQty }], session, actorId })
 * => { bundles: [{ bundleId, code, shelterId, quantity }], donorIds }
 */
async function createReservedBundles({ run, lines, session, actorId }) {
  const toCreate = lines
    .filter((l) => l.finalQty > 0)
    .map((l) => ({
      code: `BR-${makeCode()}`,
      category: run.category,
      quantity: l.finalQty,
      allocationRunId: run._id,
      shelterId: l.shelterId,
      needRequestId: l.needRequestId,
      status: 'RESERVED',
      qrNonce: tokens.newNonce(),
      statusHistory: [{ status: 'RESERVED', by: actorId, note: 'Reserved by allocation' }],
    }));
  if (!toCreate.length) return { bundles: [], donorIds: [] };

  const created = await Bundle.create(toCreate, { session, ordered: true });
  const attributions = await planAttributions(run.category, created, session);
  if (attributions.length) {
    await DonationAttribution.insertMany(
      attributions.map(({ donorId, ...a }) => a),
      { session },
    );
  }
  return {
    bundles: created.map((b) => ({ bundleId: b._id, code: b.code, shelterId: b.shelterId, quantity: b.quantity })),
    donorIds: [...new Set(attributions.map((a) => String(a.donorId)))],
  };
}

/** Bundles of one allocation run (for the admin run view). */
function listByRun(runId) {
  return Bundle.find({ allocationRunId: runId }).select('code shelterId quantity status category').populate('shelterId', 'name').lean();
}

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

const SHELTER_FIELDS = 'name address location peopleServed';
const VOLUNTEER_FIELDS = 'name phone';

function withRefs(query) {
  return query.populate('shelterId', SHELTER_FIELDS).populate('volunteerId', VOLUNTEER_FIELDS);
}

async function list({ status, category, open, page, limit }, user) {
  const filter = {};
  let sort = { updatedAt: -1, _id: -1 };
  if (user.role === 'VOLUNTEER') {
    if (open) {
      filter.status = 'RESERVED';
      filter.volunteerId = null;
      sort = { createdAt: 1, _id: 1 };
    } else {
      filter.volunteerId = user.id;
    }
  } else if (user.role === 'SHELTER') {
    if (!user.shelterId) return { items: [], meta: paginate({ page, limit }).meta(0) };
    filter.shelterId = user.shelterId;
  }
  if (status?.length && !(user.role === 'VOLUNTEER' && open)) filter.status = { $in: status };
  if (category) filter.category = category;

  const p = paginate({ page, limit });
  const [items, total] = await Promise.all([
    withRefs(Bundle.find(filter).sort(sort).skip(p.skip).limit(p.limit)).lean(),
    Bundle.countDocuments(filter),
  ]);
  return { items, meta: p.meta(total) };
}

function canSee(bundle, user) {
  if (user.role === 'ADMIN') return true;
  if (user.role === 'SHELTER') return same(bundle.shelterId, user.shelterId);
  if (user.role === 'VOLUNTEER') return same(bundle.volunteerId, user.id) || (bundle.status === 'RESERVED' && !bundle.volunteerId);
  return false;
}

async function getById(id, user) {
  const bundle = await withRefs(Bundle.findById(id)).populate('statusHistory.by', 'name role').lean();
  if (!bundle || !canSee(bundle, user)) throw new ApiError(404, codes.NOT_FOUND, 'Bundle not found');
  if (user.role === 'ADMIN') {
    bundle.verificationLogs = await VerificationLog.find({ bundleId: id }).sort({ createdAt: -1 }).limit(50).populate('actorId', 'name role').lean();
  }
  return bundle;
}

// ---------------------------------------------------------------------------
// Assignment
// ---------------------------------------------------------------------------

/** Explains why a conditional update matched nothing. */
async function stateError(id, { expect }) {
  const b = await Bundle.findById(id).lean();
  if (!b) return new ApiError(404, codes.NOT_FOUND, 'Bundle not found');
  if (expect === 'RESERVED' && b.status === 'ASSIGNED') return new ApiError(409, codes.ALREADY_CLAIMED, 'Another volunteer already claimed this bundle');
  return new ApiError(409, codes.INVALID_BUNDLE_STATE, `Bundle is ${b.status}`, { status: b.status });
}

async function assignTo(id, volunteerId, actorId, byAdmin) {
  const bundle = await Bundle.findOneAndUpdate(
    { _id: id, status: 'RESERVED', volunteerId: null },
    {
      $set: { status: 'ASSIGNED', volunteerId },
      $push: { statusHistory: { status: 'ASSIGNED', by: actorId, note: byAdmin ? 'Assigned by admin' : 'Claimed by volunteer' } },
    },
    { returnDocument: 'after' },
  );
  if (!bundle) throw await stateError(id, { expect: 'RESERVED' });
  eventBus.emit(EVENTS.BUNDLE_CLAIMED, { bundleId: String(bundle._id), volunteerId: String(volunteerId), shelterId: String(bundle.shelterId), byAdmin });
  return bundle;
}

function claim(id, user) {
  if (!user.isAvailable) throw new ApiError(403, codes.VOLUNTEER_UNAVAILABLE, 'Turn on availability to claim deliveries');
  return assignTo(id, user.id, user.id, false);
}

async function assign(id, { volunteerId }, actorId) {
  const volunteer = await users.getUserById(volunteerId).catch(() => null);
  if (!volunteer || volunteer.role !== 'VOLUNTEER' || volunteer.isActive === false) {
    throw new ApiError(400, codes.VALIDATION_ERROR, 'Choose an active volunteer');
  }
  if (!volunteer.isAvailable) throw new ApiError(403, codes.VOLUNTEER_UNAVAILABLE, `${volunteer.name} is not available right now`);
  return assignTo(id, volunteer._id, actorId, true);
}

async function unassign(id, actorId) {
  const bundle = await Bundle.findOneAndUpdate(
    { _id: id, status: 'ASSIGNED' },
    { $set: { status: 'RESERVED', volunteerId: null }, $push: { statusHistory: { status: 'RESERVED', by: actorId, note: 'Volunteer unassigned by admin' } } },
    { returnDocument: 'after' },
  );
  if (!bundle) throw await stateError(id, {});
  // Stock and pending quantity are unchanged, so no event: the bundle is simply open again.
  return bundle;
}

/** RESERVED/ASSIGNED -> CANCELLED: stock goes back to available and donor attribution is removed. */
async function cancel(id, { reason }, actorId) {
  const bundle = await withTransaction(async (session) => {
    const b = await Bundle.findOneAndUpdate(
      { _id: id, status: { $in: ['RESERVED', 'ASSIGNED'] } },
      { $set: { status: 'CANCELLED' }, $push: { statusHistory: { status: 'CANCELLED', by: actorId, note: reason } } },
      { session, returnDocument: 'before' },
    );
    if (!b) throw await stateError(id, {});
    await inventory.releaseStock(b.category, b.quantity, { session, refId: b._id, actorId, note: `Bundle ${b.code} cancelled: ${reason}` });
    await DonationAttribution.deleteMany({ bundleId: b._id }, { session });
    return b;
  });
  inventory.emitInventoryChanged(bundle.category, 'RELEASE', bundle.quantity, 'Bundle', bundle._id);
  eventBus.emit(EVENTS.BUNDLE_CANCELLED, {
    bundleId: String(bundle._id),
    shelterId: String(bundle.shelterId),
    volunteerId: bundle.volunteerId ? String(bundle.volunteerId) : null,
    category: bundle.category,
    quantity: bundle.quantity,
    reason,
  });
  return Bundle.findById(id).lean();
}

// ---------------------------------------------------------------------------
// Pickup (signed QR) and delivery (OTP)
// ---------------------------------------------------------------------------

async function getQr(id) {
  const bundle = await Bundle.findById(id).select('+qrNonce code status').lean();
  if (!bundle) throw new ApiError(404, codes.NOT_FOUND, 'Bundle not found');
  if (!['RESERVED', 'ASSIGNED'].includes(bundle.status)) {
    throw new ApiError(409, codes.INVALID_BUNDLE_STATE, `No pickup code: bundle is ${bundle.status}`);
  }
  const { token, expiresAt } = tokens.signPickupToken(bundle._id, bundle.qrNonce);
  const qrDataUrl = await QRCode.toDataURL(token, { errorCorrectionLevel: 'M', margin: 1, width: 320 });
  return { code: bundle.code, qrDataUrl, payload: token, expiresAt };
}

const log = (bundleId, type, actorId, success, reason) =>
  VerificationLog.create({ bundleId: bundleId && mongoose.isValidObjectId(bundleId) ? bundleId : null, type, actorId, success, reason }).catch(() => {});

async function verifyPickup({ qrPayload }, user) {
  let bid = null;
  try {
    const t = tokens.verifyPickupToken(qrPayload);
    bid = t.bid;
    const bundle = mongoose.isValidObjectId(bid) ? await Bundle.findById(bid).select('+qrNonce').lean() : null;
    if (!bundle) throw new ApiError(400, codes.QR_INVALID, 'This is not a valid BlanketRun pickup code.');
    if (bundle.qrNonce !== t.nonce) throw new ApiError(409, codes.QR_REUSED, 'This code was already used for pickup.');
    if (bundle.status !== 'ASSIGNED') throw new ApiError(409, codes.INVALID_BUNDLE_STATE, bundle.status === 'RESERVED' ? 'Claim this bundle before picking it up.' : `Bundle is ${bundle.status}`);
    if (!same(bundle.volunteerId, user.id)) throw new ApiError(403, codes.WRONG_VOLUNTEER, 'This bundle is assigned to another volunteer.');

    const otp = tokens.issueOtp(bundle._id);
    const updated = await Bundle.findOneAndUpdate(
      { _id: bundle._id, status: 'ASSIGNED', volunteerId: user.id, qrNonce: t.nonce },
      {
        $set: {
          status: 'PICKED_UP',
          pickedUpAt: new Date(),
          qrNonce: tokens.newNonce(), // the scanned code is now dead
          deliveryOtpHash: otp.hash,
          deliveryOtpExpiresAt: otp.expiresAt,
          otpAttempts: 0,
          otpLocked: false,
        },
        $push: { statusHistory: { status: 'PICKED_UP', by: user.id, note: 'QR verified at pickup' } },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ApiError(409, codes.QR_REUSED, 'This code was already used for pickup.');
    await log(bid, 'PICKUP', user.id, true, 'OK');
    eventBus.emit(EVENTS.BUNDLE_PICKED_UP, { bundleId: String(updated._id), volunteerId: String(user.id), shelterId: String(updated.shelterId) });
    return withRefs(Bundle.findById(updated._id)).lean();
  } catch (err) {
    await log(bid || err.bundleId, 'PICKUP', user.id, false, err.code || 'ERROR');
    throw err;
  }
}

/** Shelter view of the delivery code. Same code until it expires; a new one after expiry or lock. */
async function getDeliveryOtp(id, user) {
  const bundle = await Bundle.findById(id).lean();
  if (!bundle || !same(bundle.shelterId, user.shelterId)) throw new ApiError(404, codes.NOT_FOUND, 'Bundle not found');
  if (bundle.status !== 'PICKED_UP') throw new ApiError(409, codes.INVALID_BUNDLE_STATE, `No delivery code: bundle is ${bundle.status}`);

  const valid = bundle.deliveryOtpExpiresAt && bundle.deliveryOtpExpiresAt > new Date() && !bundle.otpLocked;
  if (valid) return { otp: tokens.deriveOtp(bundle._id, bundle.deliveryOtpExpiresAt), expiresAt: bundle.deliveryOtpExpiresAt, attemptsLeft: MAX_OTP_ATTEMPTS - bundle.otpAttempts };

  const otp = tokens.issueOtp(bundle._id);
  const res = await Bundle.updateOne(
    { _id: id, status: 'PICKED_UP', deliveryOtpExpiresAt: bundle.deliveryOtpExpiresAt },
    { $set: { deliveryOtpHash: otp.hash, deliveryOtpExpiresAt: otp.expiresAt, otpAttempts: 0, otpLocked: false } },
  );
  if (res.modifiedCount !== 1) return getDeliveryOtp(id, user); // someone else refreshed it first
  return { otp: otp.otp, expiresAt: otp.expiresAt, attemptsLeft: MAX_OTP_ATTEMPTS };
}

async function confirmDelivery(id, { otp }, user) {
  try {
    const bundle = await Bundle.findById(id).select('+deliveryOtpHash').lean();
    if (!bundle) throw new ApiError(404, codes.NOT_FOUND, 'Bundle not found');
    if (!same(bundle.volunteerId, user.id)) throw new ApiError(403, codes.WRONG_VOLUNTEER, 'This bundle is assigned to another volunteer.');
    if (bundle.status !== 'PICKED_UP') throw new ApiError(409, codes.INVALID_BUNDLE_STATE, `Bundle is ${bundle.status}`);
    if (bundle.otpLocked) throw new ApiError(423, codes.OTP_LOCKED, 'Too many wrong codes. Ask the shelter to open the bundle again for a new code.');
    if (!bundle.deliveryOtpExpiresAt || bundle.deliveryOtpExpiresAt <= new Date()) {
      throw new ApiError(400, codes.OTP_EXPIRED, 'This code expired. Ask the shelter to open the bundle again for a new code.');
    }

    if (!tokens.otpMatches(bundle._id, otp, bundle.deliveryOtpHash)) {
      const after = await Bundle.findOneAndUpdate({ _id: id, status: 'PICKED_UP', otpLocked: false }, { $inc: { otpAttempts: 1 } }, { returnDocument: 'after' });
      if (!after || after.otpAttempts >= MAX_OTP_ATTEMPTS) {
        await Bundle.updateOne({ _id: id }, { $set: { otpLocked: true } });
        throw new ApiError(423, codes.OTP_LOCKED, 'Too many wrong codes. Ask the shelter to open the bundle again for a new code.');
      }
      const attemptsLeft = MAX_OTP_ATTEMPTS - after.otpAttempts;
      throw new ApiError(400, codes.OTP_INVALID, `Wrong code. ${attemptsLeft} attempt${attemptsLeft === 1 ? '' : 's'} left.`, { attemptsLeft });
    }

    const confirmed = await withTransaction(async (session) => {
      const b = await Bundle.findOneAndUpdate(
        { _id: id, status: 'PICKED_UP', volunteerId: user.id, deliveryOtpHash: bundle.deliveryOtpHash },
        {
          $set: { status: 'CONFIRMED', confirmedAt: new Date(), deliveryOtpHash: null },
          $push: { statusHistory: { status: 'CONFIRMED', by: user.id, note: 'Delivery code confirmed by shelter' } },
        },
        { session, returnDocument: 'after' },
      );
      if (!b) throw await stateError(id, {});
      await inventory.distributeStock(b.category, b.quantity, { session, refId: b._id, actorId: user.id, note: `Bundle ${b.code} delivered` });
      if (b.needRequestId) await needs.applyNeedFulfillment(b.needRequestId, b.quantity, { session, actorId: user.id });
      await shelters.recordShelterDelivery(b.shelterId, b.category, b.quantity, { session });
      return b;
    });

    await log(id, 'DELIVERY', user.id, true, 'OK');
    const donationIds = await DonationAttribution.distinct('donationId', { bundleId: confirmed._id });
    const donorIds = await donations.getDonorIds(donationIds);
    inventory.emitInventoryChanged(confirmed.category, 'DISTRIBUTE', confirmed.quantity, 'Bundle', confirmed._id);
    eventBus.emit(EVENTS.BUNDLE_CONFIRMED, {
      bundleId: String(confirmed._id),
      shelterId: String(confirmed.shelterId),
      category: confirmed.category,
      quantity: confirmed.quantity,
      donorIds,
    });
    return withRefs(Bundle.findById(id)).lean();
  } catch (err) {
    if (err.code !== codes.NOT_FOUND) await log(id, 'DELIVERY', user.id, false, err.code || 'ERROR');
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Donor transparency
// ---------------------------------------------------------------------------

const UNITS = { BLANKET: ['blanket', 'blankets'], JACKET: ['jacket', 'jackets'], SWEATER: ['sweater', 'sweaters'], CAP_GLOVES: ['cap & gloves set', 'caps & gloves'] };
const units = (category, q) => `${q} ${UNITS[category][q === 1 ? 0 : 1]}`;

const STEP = {
  RESERVED: { title: 'Reserved for a shelter', text: (b, q) => `${q} reserved for ${b.shelterId?.name} (bundle ${b.code}).` },
  ASSIGNED: { title: 'Volunteer assigned', text: (b) => `A volunteer will carry bundle ${b.code} to ${b.shelterId?.name}.` },
  PICKED_UP: { title: 'Picked up by a volunteer', text: (b) => `Bundle ${b.code} collected; QR code verified.` },
  CONFIRMED: { title: 'Delivered and confirmed by the shelter', text: (b, q) => `${b.shelterId?.name} confirmed ${q} with its one-time code.` },
  CANCELLED: { title: 'Bundle cancelled', text: (b) => `Bundle ${b.code} was cancelled; items went back to stock for the next allocation.` },
};

/** (donationId) => [{ type, title, description, at, bundleCode, shelterName, quantity, category }] oldest first */
async function getDonationTimeline(donationId) {
  const attrs = await DonationAttribution.find({ donationId }).lean();
  if (!attrs.length) return [];
  const qtyByBundle = new Map(attrs.map((a) => [String(a.bundleId), a.quantity]));
  const bundles = await Bundle.find({ _id: { $in: attrs.map((a) => a.bundleId) } }).populate('shelterId', 'name').lean();
  const entries = [];
  for (const b of bundles) {
    const q = qtyByBundle.get(String(b._id));
    for (const h of b.statusHistory) {
      const step = STEP[h.status];
      if (!step) continue;
      if (h.status === 'RESERVED' && h.note && h.note.startsWith('Volunteer unassigned')) continue;
      entries.push({
        type: h.status,
        title: step.title,
        description: step.text(b, units(b.category, q)),
        at: h.at,
        bundleCode: b.code,
        bundleStatus: b.status,
        shelterName: b.shelterId?.name,
        quantity: q,
        category: b.category,
      });
    }
  }
  return entries.sort((a, b) => new Date(a.at) - new Date(b.at));
}

// ---------------------------------------------------------------------------
// Aggregates for analytics (read-only)
// ---------------------------------------------------------------------------

/** Counts per status, every status present (0 when none). */
async function countByStatus() {
  const rows = await Bundle.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]);
  const out = { RESERVED: 0, ASSIGNED: 0, PICKED_UP: 0, CONFIRMED: 0, CANCELLED: 0 };
  rows.forEach((r) => { out[r._id] = r.n; });
  return out;
}

/** Confirmed deliveries: { items, deliveries, shelters, byCategory: { [category]: qty } } */
async function deliveredTotals() {
  const [totals] = await Bundle.aggregate([
    { $match: { status: 'CONFIRMED' } },
    { $group: { _id: null, items: { $sum: '$quantity' }, deliveries: { $sum: 1 }, shelters: { $addToSet: '$shelterId' } } },
  ]);
  const byCat = await Bundle.aggregate([{ $match: { status: 'CONFIRMED' } }, { $group: { _id: '$category', qty: { $sum: '$quantity' } } }]);
  return {
    items: totals?.items || 0,
    deliveries: totals?.deliveries || 0,
    shelters: totals?.shelters.length || 0,
    byCategory: Object.fromEntries(byCat.map((r) => [r._id, r.qty])),
  };
}

/** Units confirmed per local day for the last `days` days: [{ date: 'YYYY-MM-DD', quantity, deliveries }] (zero-filled). */
async function deliveryTrend({ days = 30, timezone = 'UTC', now = new Date() } = {}) {
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' });
  const dates = [];
  for (let i = days - 1; i >= 0; i -= 1) dates.push(fmt.format(new Date(now.getTime() - i * 86400000)));
  const since = new Date(now.getTime() - (days + 1) * 86400000);
  const rows = await Bundle.aggregate([
    { $match: { status: 'CONFIRMED', confirmedAt: { $gte: since } } },
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$confirmedAt', timezone } }, quantity: { $sum: '$quantity' }, deliveries: { $sum: 1 } } },
  ]);
  const byDate = new Map(rows.map((r) => [r._id, r]));
  return dates.map((date) => ({ date, quantity: byDate.get(date)?.quantity || 0, deliveries: byDate.get(date)?.deliveries || 0 }));
}

/** { [shelterId]: qty } on the way across every category. */
async function pendingQtyByShelterAll() {
  const rows = await Bundle.aggregate([
    { $match: { status: { $in: [...BUNDLE_PENDING_STATUS] } } },
    { $group: { _id: '$shelterId', qty: { $sum: '$quantity' } } },
  ]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.qty]));
}

/**
 * Bundles a volunteer is carrying right now (ASSIGNED or PICKED_UP), for live tracking.
 * Exactly one scope: { volunteerId } | { shelterId } | { donationIds } | { all: true }.
 * Shelter (name, address, location) and volunteer (name only) are populated.
 */
async function listActiveDeliveries({ volunteerId, shelterId, donationIds, all } = {}) {
  const filter = { status: { $in: [...BUNDLE_IN_TRANSIT_STATUS] }, volunteerId: { $ne: null } };
  if (volunteerId) filter.volunteerId = oid(volunteerId);
  else if (shelterId) filter.shelterId = oid(shelterId);
  else if (donationIds) {
    if (!donationIds.length) return [];
    const ids = await DonationAttribution.distinct('bundleId', { donationId: { $in: donationIds.map(oid) } });
    if (!ids.length) return [];
    filter._id = { $in: ids };
  } else if (!all) return [];
  return Bundle.find(filter)
    .select('code category quantity status shelterId volunteerId pickedUpAt updatedAt')
    .populate('shelterId', 'name address location')
    .populate('volunteerId', 'name')
    .sort({ updatedAt: -1, _id: -1 })
    .lean();
}

module.exports = {
  countByStatus,
  deliveredTotals,
  deliveryTrend,
  pendingQtyByShelterAll,
  listActiveDeliveries,
  getPendingQtyByShelter,
  createReservedBundles,
  listByRun,
  list,
  getById,
  claim,
  assign,
  unassign,
  cancel,
  getQr,
  verifyPickup,
  getDeliveryOtp,
  confirmDelivery,
  getDonationTimeline,
};
