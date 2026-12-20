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
 *
 * Failed pickups: the NGO or its collector reports each unsuccessful attempt (the offer goes
 * back to ACCEPTED so the NGO can reschedule). At MAX_FAILED_PICKUPS (3) the offer becomes
 * ACTION_REQUIRED (reason FAILED_PICKUPS) and the donor chooses: change NGO (a new PENDING
 * offer to another NGO that needs the same item, which that NGO must accept), give one last
 * chance (once per offer; a further failure comes straight back to the donor), or cancel.
 * Every report and decision is written to the offer's auditLog and statusHistory.
 */
const mongoose = require('mongoose');
const Offer = require('./offer.model');
const OfferMessage = require('./offerMessage.model');
const OfferPhoto = require('./offerPhoto.model');
const discovery = require('./discovery.service');
const shelters = require('../shelters');
const needs = require('../needs');
const users = require('../users');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');
const { codeMatches, newCertificateNo } = require('./handover');
const { MAX_FAILED_PICKUPS } = require('../../shared/utils/constants');
const { latLng } = require('../../shared/utils/geo');
const base = require('./offers.service');

const { EVENTS } = eventBus;
const { roleOf, loadFor, stateError, emitNeedChanged, firstName, same, ownShelterId, checkTarget, placement, MAX_CODE_ATTEMPTS, DAY } = base.internals;
const EXTENSION_DAYS = 2;
const DECISION_DAYS = 3;
const IN_WINDOW = ['ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTOR_ASSIGNED'];
const CLOSED = ['REJECTED', 'CANCELLED', 'EXPIRED'];

const history = (status, user, role, note) => ({ status, by: user ? user.id : null, role, note });
const audit = (action, user, role, reason, extra = {}) => ({ action, by: user ? user.id : null, role, reason, at: new Date(), ...extra });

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
  if (offer.status === 'ACTION_REQUIRED' && offer.actionReason === 'FAILED_PICKUPS') {
    throw new ApiError(409, codes.INVALID_OFFER_STATE, 'After repeated failed pickups choose another NGO, give one last chance, or cancel');
  }
  const start = Math.max(now.getTime(), new Date(offer.windowEndsAt || now).getTime());
  const windowEndsAt = new Date(start + EXTENSION_DAYS * DAY);
  const resume = offer.status === 'ACTION_REQUIRED' ? offer.resumeStatus || 'ACCEPTED' : offer.status;
  const updated = await Offer.findOneAndUpdate(
    { _id: offer._id, status: offer.status, extensionUsed: false },
    {
      $set: { windowEndsAt, extensionUsed: true, status: resume, actionRequiredAt: null, decisionDueAt: null },
      $unset: { resumeStatus: 1, actionReason: 1 },
      $push: { statusHistory: history(resume, user, role, `Window extended by ${EXTENSION_DAYS} days`), auditLog: audit('EXTEND', user, role, `Window extended by ${EXTENSION_DAYS} days`) },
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
    // The volunteer still has to accept (or decline with a reason) before the pickup is theirs.
    collector = { kind: 'VOLUNTEER', userId: v._id, name: v.name, acceptedAt: null };
  } else {
    collector = { kind: 'STAFF', userId: null, name: body.name, phone: body.phone, acceptedAt: now };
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

/** The volunteer collector of this offer (404 for anyone else, so other offers stay hidden). */
async function collectorOffer(id, user) {
  const offer = await Offer.findById(id).lean();
  if (!offer || roleOf(offer, user) !== 'VOLUNTEER') throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  return offer;
}

/** Volunteer: takes the pickup the NGO asked them to do. Only then the donor's address and code go live. */
async function acceptCollection(id, user, now = new Date()) {
  const offer = await collectorOffer(id, user);
  if (offer.status !== 'COLLECTOR_ASSIGNED') throw await stateError(id, 'waiting for collection');
  if (offer.collector.acceptedAt) throw new ApiError(409, codes.ALREADY_PROCESSED, 'You already accepted this pickup');
  const res = await Offer.findOneAndUpdate(
    { _id: id, status: 'COLLECTOR_ASSIGNED', 'collector.userId': user.id, 'collector.acceptedAt': null },
    {
      // A fresh code from the moment the volunteer is really on the way.
      $set: { 'collector.acceptedAt': now, codeIssuedAt: now, codeAttempts: 0, codeLocked: false },
      $push: { statusHistory: history('COLLECTOR_ASSIGNED', user, 'VOLUNTEER', `Volunteer ${firstName(offer.collector.name)} accepted the pickup`) },
    },
    { returnDocument: 'after' },
  );
  if (!res) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'This pickup changed at the same time. Reload and try again.');
  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_COLLECTOR_ACCEPTED, {
    offerId: String(id), donorId: String(offer.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: offer.category, collectorName: firstName(offer.collector.name), volunteerId: String(user.id),
  });
  return base.getById(id, user);
}

/**
 * Volunteer: turns the pickup down with a reason and a short note to the NGO. The collector and
 * code are cleared and the offer goes back to the NGO (slot kept) to choose someone else.
 * Not a failed pickup: the attempt counter does not move.
 */
async function declineCollection(id, { reason, note }, user, now = new Date()) {
  const offer = await collectorOffer(id, user);
  if (offer.status !== 'COLLECTOR_ASSIGNED') throw await stateError(id, 'waiting for collection');
  if (offer.collector.acceptedAt) {
    throw new ApiError(409, codes.INVALID_OFFER_STATE, 'You already accepted this pickup. If you cannot collect, use "Pickup failed" or message the NGO.');
  }
  const next = offer.pickupSlot ? 'PICKUP_SCHEDULED' : 'ACCEPTED';
  const name = firstName(offer.collector.name);
  const res = await Offer.findOneAndUpdate(
    { _id: id, status: 'COLLECTOR_ASSIGNED', 'collector.userId': user.id, 'collector.acceptedAt': null },
    {
      $set: { status: next, codeIssuedAt: null, codeAttempts: 0, codeLocked: false },
      $unset: { collector: 1 },
      $push: {
        collectorDeclines: { volunteerId: user.id, name: offer.collector.name, reason, note, at: now },
        statusHistory: history(next, user, 'VOLUNTEER', `Volunteer ${name} declined the pickup: ${reason}`),
        auditLog: audit('COLLECTOR_DECLINED', user, 'VOLUNTEER', reason), // the note itself stays in collectorDeclines (NGO only)
      },
    },
    { returnDocument: 'after' },
  );
  if (!res) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'This pickup changed at the same time. Reload and try again.');
  const ngo = await ngoInfo(offer.shelterId);
  eventBus.emit(EVENTS.OFFER_COLLECTOR_DECLINED, {
    offerId: String(id), donorId: String(offer.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: offer.category, collectorName: name, volunteerId: String(user.id), reason, note,
  });
  // No longer theirs: the volunteer only gets a summary back.
  return { _id: String(id), status: res.status, declined: true };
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
  if (viewer === 'VOLUNTEER' && !offer.collector.acceptedAt) throw new ApiError(409, codes.INVALID_OFFER_STATE, 'Accept this pickup first.');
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

// ---------------------------------------------------------------- failed pickup attempts
/** NGO (own offer) or the assigned volunteer: the pickup did not happen. Never moves the items anywhere. */
async function pickupFailed(id, { reason }, user, now = new Date()) {
  const offer = await Offer.findById(id).lean();
  const viewer = offer && roleOf(offer, user);
  if (!viewer || !['SHELTER', 'VOLUNTEER'].includes(viewer)) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  if (offer.dropOff) throw new ApiError(400, codes.VALIDATION_ERROR, 'The donor drops these items off; there is no pickup to report');
  if (!['PICKUP_SCHEDULED', 'COLLECTOR_ASSIGNED'].includes(offer.status)) throw await stateError(id, 'scheduled for pickup');
  if (viewer === 'VOLUNTEER' && !offer.collector?.acceptedAt) throw new ApiError(409, codes.INVALID_OFFER_STATE, 'You have not accepted this pickup. Decline it instead, with a reason for the NGO.');
  const attempt = (offer.failedPickupAttempts || 0) + 1;
  const escalate = attempt >= MAX_FAILED_PICKUPS;
  const next = escalate ? 'ACTION_REQUIRED' : 'ACCEPTED';
  const decisionDueAt = escalate ? new Date(now.getTime() + DECISION_DAYS * DAY) : null;
  const set = escalate
    ? { status: next, actionReason: 'FAILED_PICKUPS', resumeStatus: 'ACCEPTED', actionRequiredAt: now, decisionDueAt, codeIssuedAt: null }
    : { status: next, codeIssuedAt: null };
  const note = `Pickup attempt ${attempt} unsuccessful: ${reason}${escalate ? '. Waiting for the donor to decide.' : '. The NGO will reschedule.'}`;
  const res = await Offer.findOneAndUpdate(
    { _id: id, status: offer.status, failedPickupAttempts: offer.failedPickupAttempts || 0 },
    {
      $set: set,
      $inc: { failedPickupAttempts: 1 },
      $unset: { pickupSlot: 1, collector: 1 },
      $push: { statusHistory: history(next, user, viewer, note), auditLog: audit('PICKUP_FAILED', user, viewer, reason, { attempt }) },
    },
    { returnDocument: 'after' },
  );
  if (!res) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'This offer changed at the same time. Try again.');
  if (escalate) {
    const ngo = await ngoInfo(offer.shelterId);
    eventBus.emit(EVENTS.OFFER_ACTION_REQUIRED, {
      offerId: String(id), donorId: String(offer.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: offer.category, decisionDueAt, reason: 'FAILED_PICKUPS', attempts: attempt,
    });
  }
  // The volunteer is no longer the collector, so they only get a summary back.
  if (viewer === 'VOLUNTEER') return { _id: String(id), status: res.status, failedPickupAttempts: res.failedPickupAttempts, released: true };
  return base.getById(id, user);
}

/** Donor: verified NGOs near the pickup point that still need the same item (for "Change NGO"). */
async function alternatives(id, user) {
  const offer = await Offer.findOne({ _id: id, donorId: user.id }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  const origin = offer.pickupLocation ? latLng(offer.pickupLocation) : latLng((await shelters.getShelterById(offer.shelterId)).location);
  const { items } = await discovery.ngos({ lat: origin.lat, lng: origin.lng, category: offer.category, condition: offer.condition });
  const fits = (r) => r.openForOffers && r.category === offer.category && r.acceptedConditions.includes(offer.condition) && (!offer.dropOff || r.dropOffAllowed);
  return items
    .filter((n) => n.id !== String(offer.shelterId) && n.verified && n.donationAvailability === 'ACCEPTING')
    .map((n) => ({ id: n.id, name: n.name, city: n.city, address: n.address, distanceKm: n.distanceKm, rating: n.rating, requirement: n.requirements.find(fits) || null }))
    .filter((n) => n.requirement)
    .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
    .slice(0, 10);
}

/** Donor picked another NGO: closes this offer (releasing its reservation) and opens a new PENDING one there. */
async function changeNgo(offer, { shelterId, needRequestId, reason }, user) {
  if (same(shelterId, offer.shelterId)) throw new ApiError(400, codes.VALIDATION_ERROR, 'Choose a different NGO');
  const { shelter, need } = await checkTarget({ shelterId, needRequestId, condition: offer.condition, dropOff: offer.dropOff }, user.id);
  if (need.category !== offer.category) throw new ApiError(400, codes.VALIDATION_ERROR, 'Choose a requirement for the same item');
  const oldNgo = await ngoInfo(offer.shelterId);
  const why = reason || `Moved to ${shelter.name} after ${offer.failedPickupAttempts || 0} unsuccessful pickup attempts`;
  const pickup = offer.pickupLocation ? latLng(offer.pickupLocation) : null;

  const result = await withTransaction(async (session) => {
    const newId = new mongoose.Types.ObjectId();
    const before = await Offer.findOneAndUpdate(
      { _id: offer._id, status: 'ACTION_REQUIRED' },
      {
        $set: { status: 'CANCELLED', cancelReason: why, cancelledBy: 'DONOR', reservedQty: 0, replacedByOfferId: newId, actionRequiredAt: null, decisionDueAt: null },
        $unset: { resumeStatus: 1 },
        $push: { statusHistory: history('CANCELLED', user, 'DONOR', `Donor chose another NGO: ${shelter.name}. ${why}`), auditLog: audit('CHANGE_NGO', user, 'DONOR', why) },
      },
      { session, returnDocument: 'before' },
    );
    if (!before) throw await stateError(offer._id, 'waiting for your decision');
    if (before.reservedQty > 0) await needs.adjustReserved(before.needRequestId, -before.reservedQty, { session });
    const [created] = await Offer.create(
      [
        {
          _id: newId,
          donorId: user.id,
          shelterId: shelter._id,
          needRequestId: need._id,
          category: need.category,
          quantity: before.quantity,
          condition: before.condition,
          description: before.description,
          dropOff: before.dropOff,
          pickupArea: before.pickupArea,
          pickupAddress: before.pickupAddress,
          pickupLocation: before.pickupLocation,
          shareAddressConsent: before.shareAddressConsent,
          preferredSlots: (before.preferredSlots || []).filter((sl) => sl.to > new Date()),
          ...placement(shelter, need, before.quantity, pickup, before.dropOff),
          status: 'PENDING',
          replacesOfferId: before._id,
          statusHistory: [{ status: 'PENDING', by: user.id, role: 'DONOR', note: `Offer moved here from ${oldNgo.name} by the donor` }],
          auditLog: [audit('CHANGE_NGO', user, 'DONOR', why)],
        },
      ],
      { session },
    ).catch((err) => {
      if (err.code === 11000) throw new ApiError(409, codes.OFFER_EXISTS, 'You already have an open offer for this requirement');
      throw err;
    });
    const photos = await OfferPhoto.find({ offerId: before._id }).select('+data mime bytes').session(session).lean();
    if (photos.length) {
      const saved = await OfferPhoto.insertMany(photos.map((p) => ({ offerId: newId, mime: p.mime, data: p.data, bytes: p.bytes })), { session });
      await Offer.updateOne({ _id: newId }, { $set: { photos: saved.map((p) => p._id) } }, { session });
    }
    return { before, created, oldNeed: before.reservedQty > 0 ? await needs.getNeedById(before.needRequestId, { session }) : null };
  });

  eventBus.emit(EVENTS.OFFER_CANCELLED, { offerId: String(offer._id), donorId: String(offer.donorId), ngoUserId: oldNgo.userId, shelterName: oldNgo.name, category: offer.category, by: 'DONOR', reason: why });
  eventBus.emit(EVENTS.OFFER_CREATED, { offerId: String(result.created._id), donorId: String(user.id), shelterId: String(shelter._id), ngoUserId: String(shelter.adminUserId), category: need.category, quantity: result.created.quantity });
  if (result.oldNeed) emitNeedChanged(result.oldNeed);
  return result.created._id;
}

// ---------------------------------------------------------------- donor decision (missed window or failed pickups)
async function decide(id, { action, reason, shelterId, needRequestId }, user, now = new Date()) {
  const offer = await Offer.findOne({ _id: id, donorId: user.id }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  if (offer.status !== 'ACTION_REQUIRED') throw await stateError(id, 'waiting for your decision');
  if (action === 'EXTEND') {
    await extendInternal(offer, user, 'DONOR', now);
    return base.getById(id, user);
  }
  if (action === 'FINAL_CHANCE') {
    if (offer.actionReason !== 'FAILED_PICKUPS') throw new ApiError(409, codes.INVALID_OFFER_STATE, 'A last chance is only offered after repeated failed pickups');
    if (offer.finalChanceUsed) throw new ApiError(409, codes.EXTENSION_USED, 'The last chance was already used. Choose another NGO or cancel.');
    const windowEndsAt = new Date(Math.max(now.getTime(), new Date(offer.windowEndsAt || now).getTime()) + EXTENSION_DAYS * DAY);
    const why = reason || 'Donor gave the NGO one last chance to collect';
    const updated = await Offer.findOneAndUpdate(
      { _id: id, status: 'ACTION_REQUIRED', finalChanceUsed: { $ne: true } },
      {
        $set: { status: 'ACCEPTED', finalChanceUsed: true, windowEndsAt, actionRequiredAt: null, decisionDueAt: null },
        $unset: { resumeStatus: 1, actionReason: 1 },
        $push: { statusHistory: history('ACCEPTED', user, 'DONOR', `${why}. Final attempt; collect by the new window end.`), auditLog: audit('FINAL_CHANCE', user, 'DONOR', why) },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'This offer changed at the same time. Try again.');
    const ngo = await ngoInfo(offer.shelterId);
    eventBus.emit(EVENTS.OFFER_EXTENDED, { offerId: String(id), donorId: String(offer.donorId), ngoUserId: ngo.userId, by: 'DONOR', windowEndsAt, finalChance: true });
    return base.getById(id, user);
  }
  if (action === 'CHANGE_NGO') {
    if (!shelterId || !needRequestId) throw new ApiError(400, codes.VALIDATION_ERROR, 'Choose the NGO and its requirement');
    const newId = await changeNgo(offer, { shelterId, needRequestId, reason }, user);
    return { ...(await base.getById(newId, user)), replacedOfferId: String(id) };
  }
  const text = reason || (action === 'GIVE_ELSEWHERE' ? 'Donor will give these items to another NGO' : offer.actionReason === 'FAILED_PICKUPS' ? 'Donor cancelled after repeated failed pickups' : 'Donor cancelled after the collection window ended');
  // base.cancel writes the CANCEL entry to the audit log (for every role, not only here).
  if (action === 'GIVE_ELSEWHERE') await Offer.updateOne({ _id: id, status: 'ACTION_REQUIRED' }, { $push: { auditLog: audit(action, user, 'DONOR', text) } });
  return base.cancel(id, { reason: text }, user);
}

// ---------------------------------------------------------------- window sweep (runs on a timer)
async function releaseAndClose(offer, status, note, now) {
  return withTransaction(async (session) => {
    const before = await Offer.findOneAndUpdate(
      { _id: offer._id, status: 'ACTION_REQUIRED', decisionDueAt: { $lte: now } },
      { $set: { status, reservedQty: 0 }, $unset: { resumeStatus: 1 }, $push: { statusHistory: history(status, null, 'SYSTEM', note), auditLog: audit('EXPIRED', null, 'SYSTEM', note) } },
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
        $set: { status: 'ACTION_REQUIRED', actionReason: 'WINDOW_MISSED', resumeStatus: o.status, actionRequiredAt: now, decisionDueAt },
        $push: { statusHistory: history('ACTION_REQUIRED', null, 'SYSTEM', 'Collection window ended before hand-over. Waiting for the donor to decide.') },
      },
    );
    if (res.modifiedCount === 1) {
      actionRequired += 1;
      const ngo = await ngoInfo(o.shelterId);
      eventBus.emit(EVENTS.OFFER_ACTION_REQUIRED, { offerId: String(o._id), donorId: String(o.donorId), ngoUserId: ngo.userId, shelterName: ngo.name, category: o.category, decisionDueAt, reason: 'WINDOW_MISSED' });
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
    donationId: String(offer._id).slice(-8).toUpperCase(),
    issuedAt: offer.completedAt,
    offeredQty: offer.quantity,
    handover: offer.dropOff ? 'DROP_OFF' : 'CODE_VERIFIED',
    collectedAt: offer.collectedAt || null,
    sample: Boolean(offer.isSeed),
    donor: initials || 'A donor',
    ngo: { name: offer.shelterId?.name, city: offer.shelterId?.city || null, verified: Boolean(offer.shelterId?.verified) },
    category: offer.category,
    condition: offer.condition,
    quantity: offer.receivedQty,
    confirmedBy: 'The receiving NGO confirmed this quantity on BlanketRun after a code-verified hand-over or drop-off.',
  };
}

module.exports = { schedule, extend, collectorOptions, assignCollector, acceptCollection, declineCollection, reissueCode, collect, confirm, decide, pickupFailed, alternatives, sweep, messages, postMessage, certificate, EXTENSION_DAYS, DECISION_DAYS };
