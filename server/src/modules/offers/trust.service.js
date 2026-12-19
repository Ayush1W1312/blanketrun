'use strict';
/**
 * GiveLoop G3: trust around direct donations.
 * - reviews: donor rates the NGO after a completed offer; NGO may reply once; admins can hide
 * - disputes: donor or NGO reports a problem on an offer; an admin resolves it and may
 *   correct the received quantity (requirement, shelter stock and certificate follow)
 * - insights: per-NGO numbers built only from offers, reviews, disputes and NGO-reported distributions
 */
const mongoose = require('mongoose');
const Offer = require('./offer.model');
const Review = require('./review.model');
const Dispute = require('./dispute.model');
const shelters = require('../shelters');
const needs = require('../needs');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const env = require('../../config/env');
const { OFFER_STATUS } = require('../../shared/utils/constants');
const { paginate } = require('../../shared/utils/response');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');
const { newCertificateNo } = require('./handover');
const base = require('./offers.service');

const { EVENTS } = eventBus;
const { roleOf, emitNeedChanged, firstName } = base.internals;
const REVIEW_DAYS = 60;
const oid = (x) => new mongoose.Types.ObjectId(String(x));

async function ngoUserId(shelterId) {
  const s = await shelters.getShelterById(shelterId);
  return String(s.adminUserId);
}

// ---------------------------------------------------------------- reviews
function reviewView(r, viewer) {
  const v = {
    id: String(r._id),
    offerId: String(r.offerId),
    rating: r.rating,
    comment: r.comment || null,
    reply: r.reply || null,
    repliedAt: r.repliedAt,
    createdAt: r.createdAt,
    hidden: r.hidden,
  };
  if (viewer === 'ADMIN') Object.assign(v, { hiddenReason: r.hiddenReason || null, shelter: r.shelterId?.name ? { id: String(r.shelterId._id), name: r.shelterId.name } : undefined, donor: r.donorId?.name ? { name: r.donorId.name } : undefined });
  return v;
}

async function createReview(id, { rating, comment }, user, now = new Date()) {
  const offer = await Offer.findOne({ _id: id, donorId: user.id }).lean();
  if (!offer) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  if (offer.status !== 'COMPLETED') throw new ApiError(409, codes.INVALID_OFFER_STATE, 'You can rate the NGO after it confirms receiving your items');
  if (now - new Date(offer.completedAt) > REVIEW_DAYS * 24 * 3600e3) throw new ApiError(409, codes.INVALID_OFFER_STATE, `Reviews are open for ${REVIEW_DAYS} days after the hand-over`);
  const review = await Review.create({ offerId: offer._id, shelterId: offer.shelterId, donorId: user.id, rating, comment }).catch((err) => {
    if (err.code === 11000) throw new ApiError(409, codes.REVIEW_EXISTS, 'You already reviewed this donation');
    throw err;
  });
  eventBus.emit(EVENTS.REVIEW_CREATED, { reviewId: String(review._id), offerId: String(offer._id), ngoUserId: await ngoUserId(offer.shelterId), rating });
  return reviewView(review.toObject(), 'DONOR');
}

async function replyReview(id, { text }, user) {
  if (!user.shelterId) throw new ApiError(404, codes.NOT_FOUND, 'Review not found');
  const r = await Review.findOneAndUpdate({ offerId: id, shelterId: user.shelterId, reply: { $in: [null, ''] } }, { $set: { reply: text, repliedAt: new Date() } }, { returnDocument: 'after' }).lean();
  if (!r) {
    if (await Review.exists({ offerId: id, shelterId: user.shelterId })) throw new ApiError(409, codes.CONFLICT, 'You already replied to this review');
    throw new ApiError(404, codes.NOT_FOUND, 'Review not found');
  }
  return reviewView(r, 'SHELTER');
}

async function listReviews({ hidden, page, limit }) {
  const p = paginate({ page, limit });
  const filter = hidden === undefined ? {} : { hidden: hidden === 'true' };
  const [items, total] = await Promise.all([
    Review.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).populate([{ path: 'shelterId', select: 'name' }, { path: 'donorId', select: 'name' }]).lean(),
    Review.countDocuments(filter),
  ]);
  return { items: items.map((r) => reviewView(r, 'ADMIN')), meta: p.meta(total) };
}

async function setReviewHidden(reviewId, hidden, reason, actor) {
  const r = await Review.findByIdAndUpdate(
    reviewId,
    hidden ? { $set: { hidden: true, hiddenReason: reason, hiddenBy: actor.id } } : { $set: { hidden: false, hiddenReason: null, hiddenBy: null } },
    { returnDocument: 'after' },
  ).populate([{ path: 'shelterId', select: 'name' }, { path: 'donorId', select: 'name' }]).lean();
  if (!r) throw new ApiError(404, codes.NOT_FOUND, 'Review not found');
  return reviewView(r, 'ADMIN');
}

/** Public rating block for the NGO profile (hidden reviews excluded). */
async function reviewSummary(shelterId, { recent = 5 } = {}) {
  const sid = oid(shelterId);
  const [stars, latest] = await Promise.all([
    Review.aggregate([{ $match: { shelterId: sid, hidden: false } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
    Review.find({ shelterId: sid, hidden: false }).sort({ createdAt: -1 }).limit(recent).populate('donorId', 'name').lean(),
  ]);
  const byStar = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const s of stars) byStar[s._id] = s.n;
  const count = Object.values(byStar).reduce((a, b) => a + b, 0);
  const sum = Object.entries(byStar).reduce((a, [k, n]) => a + Number(k) * n, 0);
  return {
    count,
    average: count ? Math.round((sum / count) * 10) / 10 : null,
    byStar,
    latest: latest.map((r) => ({ rating: r.rating, comment: r.comment || null, reply: r.reply || null, at: r.createdAt, donor: firstName(r.donorId?.name || 'Donor') })),
  };
}

// ---------------------------------------------------------------- disputes
function disputeView(d, viewer) {
  const o = d.offerId && d.offerId._id ? d.offerId : null;
  return {
    id: String(d._id),
    offer: o ? { id: String(o._id), category: o.category, quantity: o.quantity, receivedQty: o.receivedQty, status: o.status, certificateNo: o.certificateNo || null } : { id: String(d.offerId) },
    shelter: d.shelterId?.name ? { id: String(d.shelterId._id), name: d.shelterId.name } : { id: String(d.shelterId) },
    donor: d.donorId?.name ? { name: viewer === 'ADMIN' || viewer === 'DONOR' ? d.donorId.name : firstName(d.donorId.name) } : null,
    raisedByRole: d.raisedByRole,
    reason: d.reason,
    description: d.description,
    status: d.status,
    resolutionNote: d.resolutionNote || null,
    correction: d.correction || null,
    createdAt: d.createdAt,
    resolvedAt: d.resolvedAt,
  };
}

const DISPUTE_POPULATE = [
  { path: 'offerId', select: 'category quantity receivedQty status certificateNo' },
  { path: 'shelterId', select: 'name' },
  { path: 'donorId', select: 'name' },
];

async function openDispute(id, { reason, description }, user) {
  const offer = await Offer.findById(id).lean();
  const viewer = offer && roleOf(offer, user);
  if (!viewer || !['DONOR', 'SHELTER'].includes(viewer)) throw new ApiError(404, codes.NOT_FOUND, 'Offer not found');
  if (['PENDING', 'REJECTED'].includes(offer.status)) throw new ApiError(409, codes.INVALID_OFFER_STATE, 'Problems can be reported once an offer was accepted');
  const d = await Dispute.create({ offerId: offer._id, shelterId: offer.shelterId, donorId: offer.donorId, raisedBy: user.id, raisedByRole: viewer, reason, description }).catch((err) => {
    if (err.code === 11000) throw new ApiError(409, codes.DISPUTE_EXISTS, 'A report on this offer is already open');
    throw err;
  });
  const other = viewer === 'DONOR' ? await ngoUserId(offer.shelterId) : String(offer.donorId);
  eventBus.emit(EVENTS.DISPUTE_OPENED, { disputeId: String(d._id), offerId: String(offer._id), role: viewer, otherUserId: other, reason });
  const full = await Dispute.findById(d._id).populate(DISPUTE_POPULATE).lean();
  return disputeView(full, viewer);
}

async function listDisputes({ status, page, limit }, user) {
  const filter = {};
  if (user.role === 'DONOR') filter.donorId = user.id;
  else if (user.role === 'SHELTER') filter.shelterId = user.shelterId || null;
  if (status) filter.status = status;
  const p = paginate({ page, limit });
  const [items, total] = await Promise.all([
    Dispute.find(filter).sort({ status: 1, createdAt: -1 }).skip(p.skip).limit(p.limit).populate(DISPUTE_POPULATE).lean(),
    Dispute.countDocuments(filter),
  ]);
  return { items: items.map((d) => disputeView(d, user.role)), meta: p.meta(total) };
}

async function resolveDispute(disputeId, { outcome, note, correctedReceivedQty }, actor) {
  const dispute = await Dispute.findById(disputeId).lean();
  if (!dispute) throw new ApiError(404, codes.NOT_FOUND, 'Report not found');
  if (dispute.status !== 'OPEN') throw new ApiError(409, codes.CONFLICT, 'This report is already closed');
  const offer = await Offer.findById(dispute.offerId).lean();
  const correcting = correctedReceivedQty !== undefined && correctedReceivedQty !== null;
  if (correcting) {
    if (outcome !== 'RESOLVED') throw new ApiError(400, codes.VALIDATION_ERROR, 'A correction is only made when resolving');
    if (offer.status !== 'COMPLETED') throw new ApiError(409, codes.INVALID_OFFER_STATE, 'Only a completed donation has a received quantity to correct');
    if (correctedReceivedQty > offer.quantity) throw new ApiError(400, codes.VALIDATION_ERROR, `The donor offered ${offer.quantity}`);
  }
  const fromQty = offer.receivedQty || 0;
  const delta = correcting ? correctedReceivedQty - fromQty : 0;

  const need = await withTransaction(async (session) => {
    const d = await Dispute.findOneAndUpdate(
      { _id: disputeId, status: 'OPEN' },
      { $set: { status: outcome, resolutionNote: note, resolvedBy: actor.id, resolvedAt: new Date(), ...(correcting ? { correction: { fromQty, toQty: correctedReceivedQty } } : {}) } },
      { session },
    );
    if (!d) throw new ApiError(409, codes.CONFLICT, 'This report is already closed');
    if (!delta) return null;
    const set = { receivedQty: correctedReceivedQty };
    const unset = {};
    if (correctedReceivedQty === 0) unset.certificateNo = 1;
    else if (!offer.certificateNo) set.certificateNo = newCertificateNo();
    const res = await Offer.updateOne(
      { _id: offer._id, status: 'COMPLETED', receivedQty: offer.receivedQty },
      { $set: set, ...(Object.keys(unset).length ? { $unset: unset } : {}), $push: { statusHistory: { status: 'COMPLETED', by: actor.id, role: 'ADMIN', note: `Admin correction: ${fromQty} → ${correctedReceivedQty} received. ${note}` } } },
      { session },
    );
    if (res.modifiedCount !== 1) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'The offer changed at the same time. Try again.');
    await needs.adjustFulfilled(offer.needRequestId, delta, { session, actorId: actor.id, note: `Admin correction of a direct donation: ${delta > 0 ? '+' : ''}${delta}` });
    await shelters.adjustStock(offer.shelterId, offer.category, delta, { session });
    return needs.getNeedById(offer.needRequestId, { session });
  });

  eventBus.emit(EVENTS.DISPUTE_RESOLVED, { disputeId: String(disputeId), offerId: String(offer._id), donorId: String(offer.donorId), ngoUserId: await ngoUserId(offer.shelterId), outcome, note });
  if (need) emitNeedChanged(need);
  const full = await Dispute.findById(disputeId).populate(DISPUTE_POPULATE).lean();
  return disputeView(full, 'ADMIN');
}

// ---------------------------------------------------------------- NGO insights
function median(nums) {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

async function insights(shelterId, { days = 30, now = new Date() } = {}) {
  const sid = oid(shelterId);
  const tz = env.ANALYTICS_TZ;
  const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' });
  const dates = [];
  for (let i = days - 1; i >= 0; i -= 1) dates.push(fmt.format(new Date(now.getTime() - i * 86400000)));
  const since = new Date(now.getTime() - (days + 1) * 86400000);

  const [statusRows, acceptedRows, completedRow, byCategory, dailyRows, rating, distributions, disputeRows] = await Promise.all([
    Offer.aggregate([{ $match: { shelterId: sid } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
    Offer.find({ shelterId: sid, acceptedAt: { $ne: null } }).select('createdAt acceptedAt').sort({ acceptedAt: -1 }).limit(1000).lean(),
    Offer.aggregate([{ $match: { shelterId: sid, status: 'COMPLETED' } }, { $group: { _id: null, n: { $sum: 1 }, offered: { $sum: '$quantity' }, received: { $sum: { $ifNull: ['$receivedQty', 0] } } } }]),
    Offer.aggregate([
      { $match: { shelterId: sid, status: 'COMPLETED' } },
      { $group: { _id: '$category', offers: { $sum: 1 }, offered: { $sum: '$quantity' }, received: { $sum: { $ifNull: ['$receivedQty', 0] } } } },
      { $project: { _id: 0, category: '$_id', offers: 1, offered: 1, received: 1 } },
      { $sort: { received: -1 } },
    ]),
    Offer.aggregate([
      { $match: { shelterId: sid, status: 'COMPLETED', completedAt: { $gte: since } } },
      { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$completedAt', timezone: tz } }, quantity: { $sum: { $ifNull: ['$receivedQty', 0] } } } },
    ]),
    reviewSummary(shelterId, { recent: 3 }),
    shelters.distributionSummary(shelterId, { recent: 0 }),
    Dispute.aggregate([{ $match: { shelterId: sid } }, { $group: { _id: '$status', n: { $sum: 1 } } }]),
  ]);

  const byStatus = Object.fromEntries(OFFER_STATUS.map((s) => [s, 0]));
  for (const r of statusRows) byStatus[r._id] = r.n;
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  const accepted = acceptedRows.length;
  const decided = accepted + byStatus.REJECTED;
  const hours = acceptedRows.map((o) => (new Date(o.acceptedAt) - new Date(o.createdAt)) / 3600e3);
  const med = median(hours);
  const c = completedRow[0] || { n: 0, offered: 0, received: 0 };
  const byDay = new Map(dailyRows.map((r) => [r._id, r.quantity]));
  const disputes = Object.fromEntries(disputeRows.map((r) => [r._id, r.n]));

  return {
    offers: {
      total,
      byStatus,
      acceptedEver: accepted,
      acceptanceRate: decided ? Math.round((accepted / decided) * 100) : null,
      medianHoursToAccept: med === null ? null : Math.round(med * 10) / 10,
      completed: c.n,
      expired: byStatus.EXPIRED,
      awaitingDecision: byStatus.PENDING,
    },
    items: { offered: c.offered, received: c.received, receivedRate: c.offered ? Math.round((c.received / c.offered) * 100) : null },
    byCategory,
    daily: dates.map((date) => ({ date, quantity: byDay.get(date) || 0 })),
    rating: { average: rating.average, count: rating.count, byStar: rating.byStar },
    distributions: { source: 'NGO_REPORTED', byCategory: distributions.byCategory },
    disputes: { open: disputes.OPEN || 0, total: Object.values(disputes).reduce((a, b) => a + b, 0) },
    timezone: tz,
  };
}

/** { [shelterId]: { average, count } } for NGO cards. */
async function ratingsFor(shelterIds) {
  const rows = await Review.aggregate([
    { $match: { shelterId: { $in: shelterIds.map(oid) }, hidden: false } },
    { $group: { _id: '$shelterId', count: { $sum: 1 }, avg: { $avg: '$rating' } } },
  ]);
  return Object.fromEntries(rows.map((r) => [String(r._id), { average: Math.round(r.avg * 10) / 10, count: r.count }]));
}

module.exports = { ratingsFor, createReview, replyReview, listReviews, setReviewHidden, reviewSummary, openDispute, listDisputes, resolveDispute, insights };
