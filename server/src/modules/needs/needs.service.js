'use strict';
const NeedRequest = require('./needRequest.model');
const shelters = require('../shelters');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { NEED_ACTIVE_STATUS } = require('../../shared/utils/constants');
const { paginate } = require('../../shared/utils/response');
const eventBus = require('../../shared/events/eventBus');
const { parseNeedMessage } = require('./parser');

function requireShelter(user) {
  if (!user.shelterId) throw new ApiError(404, codes.NOT_FOUND, 'Create your shelter profile first');
  return user.shelterId;
}

function emitUpdated(need, oldQty, actorId) {
  eventBus.emit(eventBus.EVENTS.NEED_UPDATED, {
    needId: String(need._id),
    shelterId: String(need.shelterId),
    category: need.category,
    oldQty,
    newQty: need.quantityNeeded,
    urgency: need.urgency,
    status: need.status,
    actorId: String(actorId),
  });
}

async function create(body, user) {
  const shelterId = requireShelter(user);
  const existing = await NeedRequest.findOne({ shelterId, category: body.category, status: { $in: NEED_ACTIVE_STATUS } }).lean();
  if (existing) {
    throw new ApiError(409, codes.NEED_EXISTS, `You already have an open ${body.category} need. Update it instead.`, { needId: existing._id });
  }
  let need;
  try {
    need = await NeedRequest.create({
      ...body,
      shelterId,
      source: body.source || 'FORM',
      status: 'OPEN',
      statusHistory: [{ status: 'OPEN', by: user.id, newQty: body.quantityNeeded, urgency: body.urgency, note: 'Need posted' }],
    });
  } catch (err) {
    if (err.code === 11000) throw new ApiError(409, codes.NEED_EXISTS, `You already have an open ${body.category} need. Update it instead.`);
    throw err;
  }
  emitUpdated(need, 0, user.id);
  return need;
}

async function update(id, body, user) {
  const shelterId = requireShelter(user);
  const need = await NeedRequest.findOne({ _id: id, shelterId });
  if (!need) throw new ApiError(404, codes.NOT_FOUND, 'Need not found');
  if (!NEED_ACTIVE_STATUS.includes(need.status)) throw new ApiError(409, codes.NEED_CLOSED, `This need is already ${need.status}`);

  const oldQty = need.quantityNeeded;
  const set = {};
  for (const k of ['quantityNeeded', 'urgency', 'note', 'source', 'rawMessage']) if (body[k] !== undefined) set[k] = body[k];

  let status = need.status;
  let note = 'Need updated';
  if (body.status === 'CANCELLED') {
    status = 'CANCELLED';
    note = 'Need cancelled by shelter';
  } else if (set.quantityNeeded !== undefined) {
    if (set.quantityNeeded <= need.fulfilledQty) {
      status = 'FULFILLED';
      note = 'Need reduced to what has already been delivered';
    } else {
      status = need.fulfilledQty > 0 ? 'PARTIALLY_FULFILLED' : 'OPEN';
    }
  }
  set.status = status;

  // Conditional on the version we read, so a concurrent delivery update is not overwritten.
  const updated = await NeedRequest.findOneAndUpdate(
    { _id: id, shelterId, status: need.status, fulfilledQty: need.fulfilledQty },
    {
      $set: set,
      $push: {
        statusHistory: { status, by: user.id, oldQty, newQty: set.quantityNeeded ?? oldQty, urgency: set.urgency ?? need.urgency, note },
      },
    },
    { returnDocument: 'after', runValidators: true },
  );
  if (!updated) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'This need changed while you were editing. Refresh and try again.');
  emitUpdated(updated, oldQty, user.id);
  return updated;
}

async function list({ status, category, shelterId, page, limit }, user) {
  const filter = {};
  if (user.role === 'SHELTER') filter.shelterId = requireShelter(user);
  else if (shelterId) filter.shelterId = shelterId;
  if (status === 'ACTIVE') filter.status = { $in: NEED_ACTIVE_STATUS };
  else if (status) filter.status = status;
  if (category) filter.category = category;
  const p = paginate({ page, limit });
  const query = NeedRequest.find(filter).sort({ status: 1, updatedAt: -1 }).skip(p.skip).limit(p.limit);
  if (user.role === 'ADMIN') query.populate('shelterId', 'name verified peopleServed');
  const [items, total] = await Promise.all([query.lean(), NeedRequest.countDocuments(filter)]);
  return { items, meta: p.meta(total) };
}

// ---- integration ----

/** Active needs of verified shelters for a category, with the shelter data the engine needs. */
async function listActiveNeeds(category, { session } = {}) {
  const needs = await NeedRequest.find({ category, status: { $in: NEED_ACTIVE_STATUS } }).session(session || null).lean();
  if (!needs.length) return [];
  const shelterRows = await shelters.listShelters({ verifiedOnly: true, ids: needs.map((n) => n.shelterId) });
  const byId = new Map(shelterRows.map((s) => [String(s._id), s]));
  return needs
    .filter((n) => byId.has(String(n.shelterId)))
    .map((n) => ({
      needId: n._id,
      shelterId: n.shelterId,
      category: n.category,
      quantityNeeded: n.quantityNeeded,
      fulfilledQty: n.fulfilledQty,
      urgency: n.urgency,
      shelter: byId.get(String(n.shelterId)),
    }));
}

/** Delivery confirmed: fulfilledQty += qty and status follows. */
async function applyNeedFulfillment(needRequestId, qty, { session, actorId } = {}) {
  if (!Number.isInteger(qty) || qty <= 0) throw new ApiError(400, codes.VALIDATION_ERROR, 'Invalid fulfilment quantity');
  const need = await NeedRequest.findById(needRequestId).session(session || null);
  if (!need) throw new ApiError(404, codes.NOT_FOUND, 'Need not found');
  const fulfilledQty = need.fulfilledQty + qty;
  let status = need.status;
  if (NEED_ACTIVE_STATUS.includes(need.status)) status = fulfilledQty >= need.quantityNeeded ? 'FULFILLED' : 'PARTIALLY_FULFILLED';
  const res = await NeedRequest.updateOne(
    { _id: needRequestId, fulfilledQty: need.fulfilledQty },
    {
      $set: { fulfilledQty, status },
      $push: { statusHistory: { status, by: actorId || null, note: `${qty} delivered`, newQty: need.quantityNeeded } },
    },
    { session },
  );
  if (res.modifiedCount !== 1) throw new ApiError(409, codes.CONCURRENT_MODIFICATION, 'Need changed concurrently');
  return { needId: need._id, category: need.category, fulfilledQty, status };
}

/** Active needs summed per shelter: [{ shelterId, needed, fulfilled, count }] */
function summarizeActiveByShelter() {
  return NeedRequest.aggregate([
    { $match: { status: { $in: [...NEED_ACTIVE_STATUS] } } },
    { $group: { _id: '$shelterId', needed: { $sum: '$quantityNeeded' }, fulfilled: { $sum: '$fulfilledQty' }, count: { $sum: 1 } } },
    { $project: { _id: 0, shelterId: '$_id', needed: 1, fulfilled: 1, count: 1 } },
  ]);
}

module.exports = { create, update, list, listActiveNeeds, applyNeedFulfillment, parseNeedMessage, summarizeActiveByShelter };
