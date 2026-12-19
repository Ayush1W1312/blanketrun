'use strict';
/**
 * Direct donations, phase G2: what happens after the NGO accepts.
 *
 *   ACCEPTED -> PICKUP_SCHEDULED (NGO picks a slot) -> COLLECTOR_ASSIGNED (volunteer or NGO staff;
 *   a hand-over code appears for the donor) -> COLLECTED (collector enters the donor's code)
 *   -> COMPLETED (NGO confirms the quantity it really received; certificate issued).
 *   Drop-off offers skip the collector: the NGO confirms receipt directly.
 *
 * The 3-day window can be extended once (+2 days). If it runs out the offer becomes
 * ACTION_REQUIRED and the donor decides (extend if still possible, cancel, or give
 * elsewhere). Nothing ever moves to another NGO automatically. Undecided after
 * 3 days -> EXPIRED. The reservation on the requirement is released on every exit.
 */
const Offer = require('./offer.model');
const OfferMessage = require('./offerMessage.model');
const shelters = require('../shelters');
const needs = require('../needs');
const users = require('../users');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');
const { codeMatches, newCertificateNo } = require('./handover');
const base = require('./offers.service');

const { EVENTS } = eventBus;
const { roleOf, loadFor, stateError, emitNeedChanged, firstName, same, ownShelterId, MAX_CODE_ATTEMPTS, DAY } = base.internals;
const EXTENSION_DAYS = 2;
const DECISION_DAYS = 3;
const IN_WINDOW = ['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTOR_ASSIGNED'];
const CLOSED = ['REJECTED', 'CANCELLED', 'EXPIRED'];

const history = (status, user, role, note) => ({ status, by: user ? user.id : null, role, note });

async function ngoOffer(id, user) {
  const shelterId = ownShelterId(user);
  const offer = await Offer.findOne({ _id: id, shelterId }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  return offer;
}

async function ngoInfo(shelterId) {
  const s = await shelters.getShelterById(shelterId);
  return { name: s.name, userId: String(s.adminUserId) };
}

/** Conditional update: only applies if the status is still one of `from`. */
async function transition(id, from, update, { session } = {}) {
  const res = await Offer.findOneAndUpdate({ _id: id, status: { $in: from } }, update, { session, returnDocument: 'after' });
  if (!res) throw await stateError(id);
  return res;
}

// ---------------------------------------------------------------- schedule
async function schedule(id, { from, to }, user, now = new Date()) {
  const offer = await ngoOffer(id, user);
  if (!IN_WINDOW.includes(offer.status)) throw await stateError(id, 'accepted');
  if (to <= from) throw new ApiError(400, codes.VALIDATION_ERROR, 'The slot must end after it starts');
  if (to - from > 12 * 3600e3) throw new ApiError(400, codes.VALIDATION_ERROR, 'Keep the slot within 12 hours');
  if (to < now) throw new ApiError(400, codes.VALIDATION_ERROR, 'The slot is in the past');
  if (offer.windowEndsAt && from > offer.windowEndsAt) {
    throw new ApiError(400, codes.VALIDATION_ERROR, 'The slot must start before the collection window ends. Extend the window first if you need more time.');
  }
  const next = offer.status === 'ACCEPTED' ? 'PICKUP_SCHEDULED' : offer.status;
  const what = offer.dropOff ? 'Drop-off' : 'Pickup';
  await transition(id, IN_WINDOW, {
    $set: { pickupSlot: { from, to }, status: next },
    $push: { statusHistory: history(next, user, 'SHELTER', `${what} slot set`) },
  });
  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_SCHEDULED, { offerId: String(id), donorId: String(offer.donorId), shelterName: ngo.name, category: offer.category, from, to, dropOff: offer.dropOff });
  return base.getById(id, user);
}

// ---------------------------------------------------------------- extension (once)
async function extendInternal(offer, user, role, now) {
  if (offer.extensionUsed) throw new ApiError(409, codes.EXTENSION_USED, 'The collection window was already extended once');
  if (![...IN_WINDOW, 'ACTION_REQUIRED'].includes(offer.status)) throw await stateError(offer._id);
  const start = Math.max(now.getTime(), new Date(offer.windowEndsAt || now).getTime());
  const windowEndsAt = new Date(start + EXTENSION_DAYS * DAY);
  const resume = offer.status === 'ACTION_REQUIRED' ? offer.resumeStatus || 'ACCEPTED' : offer.status;
  const updated = await Offer.findOneAndUpdate(
    { _id: offer._id, status: offer.status, extensionUsed: false },
    {
      $set: { windowEndsAt, extensionUsed: true, status: resume, actionRequiredAt: null, decisionDueAt: null },
      $unset: { resumeStatus: 1 },
      $push: { statusHistory: history(resume, user, role, `Window extended by ${EXTENSION_DAYS} days`) },
    },
    { returnDocument: 'after' },
  );
  if (!updated) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'This offer changed at the same time. Try again.');
  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_EXTENDED, { offerId: String(offer._id), donorId: String(offer.donorId), ngoUserId: ngo.userId, by: role, windowEndsAt });
  return updated;
}

async function extend(id, user, now = new Date()) {
  const { offer, viewer } = await loadFor(id, user);
  if (!['DONOR', 'SHELTER'].includes(viewer)) throw new ApiError(403, codes.FORBIDDEN, 'Only the donor or the NGO can extend the window');
  const raw = await Offer.findById(id).lean();
  await extendInternal(raw, user, viewer, now);
  return base.getById(offer._id, user);
}

// ---------------------------------------------------------------- collector
async function collectorOptions() {
  const ids = await users.getVolunteerIds({ availableOnly: true });
  const list = await Promise.all(ids.map((v) => users.getUserById(v).catch(() => null)));
  return list.filter(Boolean).map((u) => ({ id: String(u._id), name: u.name })).sort((a, b) => a.name.localeCompare(b.name));
}

async function assignCollector(id, body, user, now = new Date()) {
  const offer = await ngoOffer(id, user);
  if (offer.dropOff) throw new ApiError(400, codes.VALIDATION_ERROR, 'The donor drops these items off; no collector is needed');
  if (!IN_WINDOW.includes(offer.status)) throw await stateError(id, 'accepted');
  let collector;
  if (body.kind === 'VOLUNTEER') {
    const v = await users.getUserById(body.volunteerId).catch(() => null);
    if (!v || v.role !== 'VOLUNTEER' || !v.isActive) throw new ApiError(400, codes.VALIDATION_ERROR, 'Choose an active volunteer');
    collector = { kind: 'VOLUNTEER', userId: v._id, name: v.name };
  } else {
    collector = { kind: 'STAFF', userId: null, name: body.name, phone: body.phone };
  }
  // A new code each time the collector changes, so a previous collector's code is useless.
  const set = { collector, status: 'COLLECTOR_ASSIGNED', codeIssuedAt: now, codeAttempts: 0, codeLocked: false };
  await transition(id, IN_WINDOW, { $set: set, $push: { statusHistory: history('COLLECTOR_ASSIGNED', user, 'SHELTER', `Collector: ${collector.kind === 'VOLUNTEER' ? 'volunteer' : 'NGO staff'} ${firstName(collector.name)}`) } });
  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_COLLECTOR_ASSIGNED, {
    offerId: String(id),
    donorId: String(offer.donorId),
    shelterName: ngo.name,
    category: offer.category,
    collectorName: firstName(collector.name),
    volunteerId: collector.userId ? String(collector.userId) : null,
  });
  return base.getById(id, user);
}

/** Donor: new hand-over code (after a lock, or if the old one was shared by mistake). */
async function reissueCode(id, user, now = new Date()) {
  const offer = await Offer.findOne({ _id: id, donorId: user.id }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  await transition(id, ['COLLECTOR_ASSIGNED'], { $set: { codeIssuedAt: now, codeAttempts: 0, codeLocked: false } });
  return base.getById(id, user);
}

/** Collector (assigned volunteer, or the NGO when its own staff collects) enters the donor's code. */
async function collect(id, { code }, user, now = new Date()) {
  const offer = await Offer.findById(id).lean();
  const viewer = offer && roleOf(offer, user);
  if (!viewer || !['SHELTER', 'VOLUNTEER'].includes(viewer)) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  if (offer.status !== 'COLLECTOR_ASSIGNED') throw await stateError(id, 'waiting for collection');
  if (offer.codeLocked) throw new ApiError(423, codes.OTP_LOCKED, 'Too many wrong codes. The donor must open the offer and get a new code.');
  if (!codeMatches(offer._id, offer.codeIssuedAt, code)) {
    const after = await Offer.findOneAndUpdate({ _id: id, status: 'COLLECTOR_ASSIGNED', codeLocked: false, codeIssuedAt: offer.codeIssuedAt }, { $inc: { codeAttempts: 1 } }, { returnDocument: 'after' });
    if (!after || after.codeAttempts >= MAX_CODE_ATTEMPTS) {
      await Offer.updateOne({ _id: id, codeIssuedAt: offer.codeIssuedAt }, { $set: { codeLocked: true } });
      throw new ApiError(423, codes.OTP_LOCKED, 'Too many wrong codes. The donor must open the offer and get a new code.');
    }
    throw new ApiError(400, codes.OTP_INVALID, `Wrong code. ${MAX_CODE_ATTEMPTS - after.codeAttempts} attempts left.`, { attemptsLeft: MAX_CODE_ATTEMPTS - after.codeAttempts });
  }
  await transition(id, ['COLLECTOR_ASSIGNED'], {
    $set: { status: 'COLLECTED', collectedAt: now },
    $push: { statusHistory: history('COLLECTED', user, viewer, 'Collected from the donor (code verified)') },
  });
  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_COLLECTED, { offerId: String(id), donorId: String(offer.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: offer.category });
  return base.getById(id, user);
}

// ---------------------------------------------------------------- NGO confirms receipt
async function confirm(id, { receivedQty, note }, user, now = new Date()) {
  const offer = await ngoOffer(id, user);
  const from = offer.dropOff ? ['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTED'] : ['COLLECTED'];
  if (!from.includes(offer.status)) throw await stateError(id, offer.dropOff ? 'accepted' : 'collected');
  if (receivedQty > offer.quantity) throw new ApiError(400, codes.VALIDATION_ERROR, `The donor offered ${offer.quantity}; you cannot confirm more`);
  if (receivedQty < offer.quantity && !note) throw new ApiError(400, codes.VALIDATION_ERROR, 'Say why fewer items were received', [{ path: 'note', message: 'Required when fewer items arrived' }]);
  const certificateNo = receivedQty > 0 ? newCertificateNo() : undefined;

  const result = await withTransaction(async (session) => {
    const before = await Offer.findOneAndUpdate(
      { _id: id, status: { $in: from } },
      {
        $set: { status: 'COMPLETED', receivedQty, receivedNote: note, completedAt: now, reservedQty: 0, ...(certificateNo ? { certificateNo } : {}) },
        $push: { statusHistory: history('COMPLETED', user, 'SHELTER', `${receivedQty} of ${offer.quantity} received${note ? `: ${note}` : ''}`) },
      },
      { session, returnDocument: 'before' },
    );
    if (!before) throw await stateError(id);
    if (before.reservedQty > 0) await needs.adjustReserved(before.needRequestId, -before.reservedQty, { session });
    if (receivedQty > 0) {
      await needs.applyNeedFulfillment(before.needRequestId, receivedQty, { session, actorId: user.id });
      await shelters.recordShelterDelivery(before.shelterId, before.category, receivedQty, { session, at: now });
    }
    return needs.getNeedById(before.needRequestId, { session });
  });

  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_COMPLETED, { offerId: String(id), donorId: String(offer.donorId), shelterName: ngo.name, category: offer.category, receivedQty, quantity: offer.quantity, certificateNo: certificateNo || null });
  if (result) emitNeedChanged(result);
  return base.getById(id, user);
}

// ---------------------------------------------------------------- donor decision after a missed window
async function decide(id, { action, reason }, user, now = new Date()) {
  const offer = await Offer.findOne({ _id: id, donorId: user.id }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  if (offer.status !== 'ACTION_REQUIRED') throw await stateError(id, 'waiting for your decision');
  if (action === 'EXTEND') {
    await extendInternal(offer, user, 'DONOR', now);
    return base.getById(id, user);
  }
  const text = reason || (action === 'GIVE_ELSEWHERE' ? 'Donor will give these items to another NGO' : 'Donor cancelled after the collection window ended');
  return base.cancel(id, { reason: text }, user);
}

// ---------------------------------------------------------------- window sweep (runs on a timer)
async function releaseAndClose(offer, status, note, now) {
  return withTransaction(async (session) => {
    const before = await Offer.findOneAndUpdate(
      { _id: offer._id, status: 'ACTION_REQUIRED', decisionDueAt: { $lte: now } },
      { $set: { status, reservedQty: 0 }, $unset: { resumeStatus: 1 }, $push: { statusHistory: history(status, null, 'SYSTEM', note) } },
      { session, returnDocument: 'before' },
    );
    if (!before) return null;
    if (before.reservedQty > 0) await needs.adjustReserved(before.needRequestId, -before.reservedQty, { session });
    return { need: await needs.getNeedById(before.needRequestId, { session }) };
  });
}

/** Moves offers whose window ended to ACTION_REQUIRED, and undecided ones to EXPIRED. Returns counts. */
async function sweep(now = new Date()) {
  let actionRequired = 0;
  let expired = 0;
  const late = await Offer.find({ status: { $in: IN_WINDOW }, windowEndsAt: { $lte: now } }).select('_id status donorId shelterId category').lean();
  for (const o of late) {
    const decisionDueAt = new Date(now.getTime() + DECISION_DAYS * DAY);
    const res = await Offer.updateOne(
      { _id: o._id, status: o.status, windowEndsAt: { $lte: now } },
      {
        $set: { status: 'ACTION_REQUIRED', resumeStatus: o.status, actionRequiredAt: now, decisionDueAt },
        $push: { statusHistory: history('ACTION_REQUIRED', null, 'SYSTEM', 'Collection window ended before hand-over. Waiting for the donor to decide.') },
      },
    );
    if (res.modifiedCount === 1) {
      actionRequired += 1;
      const ngo = await ngoInfo(o.shelterId);
      eventBus.emit(EVENTS.OFFER_ACTION_REQUIRED, { offerId: String(o._id), donorId: String(o.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: o.category, decisionDueAt });
    }
  }
  const undecided = await Offer.find({ status: 'ACTION_REQUIRED', decisionDueAt: { $lte: now } }).select('_id donorId shelterId category').lean();
  for (const o of undecided) {
    const closed = await releaseAndClose(o, 'EXPIRED', 'No decision within 3 days. Reservation released.', now);
    if (closed) {
      const { need } = closed;
      expired += 1;
      const ngo = await ngoInfo(o.shelterId);
      eventBus.emit(EVENTS.OFFER_EXPIRED, { offerId: String(o._id), donorId: String(o.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: o.category });
      if (need) emitNeedChanged(need);
    }
  }
  return { actionRequired, expired };
}

// ---------------------------------------------------------------- messages
function senderLabel(m, offer, viewer, shelterName) {
  if (m.role === 'SHELTER') return shelterName;
  if (m.role === 'DONOR') return viewer === 'DONOR' || viewer === 'ADMIN' ? 'You' : firstName(offer.donorId?.name || 'Donor');
  if (m.role === 'VOLUNTEER') return `${firstName(offer.collector?.name || 'Volunteer')} (collector)`;
  return 'BlanketRun admin';
}

async function messages(id, user) {
  const { offer, viewer } = await loadFor(id, user);
  const rows = await OfferMessage.find({ offerId: id }).sort({ createdAt: 1 }).limit(500).lean();
  const shelterName = offer.shelterId?.name || 'NGO';
  return rows.map((m) => ({
    id: String(m._id),
    role: m.role,
    from: same(m.senderId, user.id) ? 'You' : senderLabel(m, offer, viewer, shelterName),
    mine: same(m.senderId, user.id),
    text: m.text,
    at: m.createdAt,
  }));
}

async function postMessage(id, { text }, user) {
  const { offer, viewer } = await loadFor(id, user);
  if (viewer === 'ADMIN') throw new ApiError(403, codes.FORBIDDEN, 'Admins can read but not post in offer chats');
  if (CLOSED.includes(offer.status)) throw new ApiError(409, codes.INVALID_OFFER_STATE, 'This offer is closed; messages are read-only');
  const msg = await OfferMessage.create({ offerId: id, senderId: user.id, role: viewer, text });
  const donorId = String(offer.donorId?._id || offer.donorId);
  const ngoUserId = (await ngoInfo(offer.shelterId._id || offer.shelterId)).userId;
  const recipients = [
    { userId: donorId, link: '/donor/offers' },
    { userId: ngoUserId, link: '/shelter/offers' },
    ...(offer.collector?.kind === 'VOLUNTEER' && ['COLLECTOR_ASSIGNED', 'COLLECTED'].includes(offer.status) ? [{ userId: String(offer.collector.userId), link: '/volunteer/pickups' }] : []),
  ].filter((r) => r.userId !== String(user.id));
  const fromLabel = viewer === 'SHELTER' ? offer.shelterId?.name || 'The NGO' : viewer === 'DONOR' ? 'The donor' : 'The collector';
  eventBus.emit(EVENTS.OFFER_MESSAGE, { offerId: String(id), fromUserId: String(user.id), recipients, fromLabel });
  return { id: String(msg._id), role: viewer, from: 'You', mine: true, text: msg.text, at: msg.createdAt };
}

// ---------------------------------------------------------------- public certificate check
async function certificate(no) {
  const offer = await Offer.findOne({ certificateNo: no, status: 'COMPLETED' }).populate([{ path: 'shelterId', select: 'name city verified' }, { path: 'donorId', select: 'name' }]).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'No certificate with this number');
  const initials = (offer.donorId?.name || '')
    .replace(/^\[Seed\]\s*/, '')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => `${w[0].toUpperCase()}.`)
    .join(' ');
  return {
    certificateNo: offer.certificateNo,
    issuedAt: offer.completedAt,
    donor: initials || 'A donor',
    ngo: { name: offer.shelterId?.name, city: offer.shelterId?.city || null, verified: Boolean(offer.shelterId?.verified) },
    category: offer.category,
    condition: offer.condition,
    quantity: offer.receivedQty,
    confirmedBy: 'The receiving NGO confirmed this quantity on BlanketRun after a code-verified hand-over or drop-off.',
  };
}

module.exports = { schedule, extend, collectorOptions, assignCollector, reissueCode, collect, confirm, decide, sweep, messages, postMessage, certificate, EXTENSION_DAYS, DECISION_DAYS };
