'use strict';
const Inventory = require('./inventory.model');
const Ledger = require('./ledger.model');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { CATEGORIES } = require('../../shared/utils/constants');
const { paginate } = require('../../shared/utils/response');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');

function assertQty(qty) {
  if (!Number.isInteger(qty) || qty <= 0) {
    throw new ApiError(400, codes.VALIDATION_ERROR, 'Quantity must be a positive integer');
  }
}

/**
 * Atomically moves `qty` units between buckets of one category and writes the
 * matching ledger entry in the same session.
 *   from: bucket that must hold >= qty (null = new stock coming in)
 *   to:   bucket that receives qty
 */
async function move(category, qty, { from, to, type, session, refType, refId, actorId, note }) {
  assertQty(qty);
  if (!CATEGORIES.includes(category)) throw new ApiError(400, codes.VALIDATION_ERROR, `Unknown category ${category}`);

  const filter = { category };
  const inc = { [to]: qty };
  if (from) {
    filter[from] = { $gte: qty };
    inc[from] = -qty;
  }
  const res = await Inventory.updateOne(filter, { $inc: inc }, { session, upsert: !from });
  if (res.matchedCount === 0 && !res.upsertedCount) {
    const current = await Inventory.findOne({ category }).session(session || null).lean();
    throw new ApiError(409, codes.INSUFFICIENT_STOCK, `Not enough ${category} ${from} stock (needed ${qty}, have ${current ? current[from] : 0})`, {
      category,
      needed: qty,
      [from]: current ? current[from] : 0,
    });
  }
  await Ledger.create([{ category, type, quantity: qty, refType, refId, actorId, note }], { session });
}

function emitChanged(category, type, quantity, refType, refId) {
  eventBus.emit(eventBus.EVENTS.INVENTORY_CHANGED, { category, type, quantity, refType, refId: refId ? String(refId) : null });
}

// ---- public integration functions (callers pass their session, emit after commit) ----

/** Verified donation: new stock -> available. */
function receiveDonationStock(category, qty, opts = {}) {
  return move(category, qty, { ...opts, to: 'available', type: 'DONATION_IN', refType: 'Donation' });
}

function reserveStock(category, qty, opts = {}) {
  return move(category, qty, { refType: 'AllocationRun', ...opts, from: 'available', to: 'reserved', type: 'RESERVE' });
}

function releaseStock(category, qty, opts = {}) {
  return move(category, qty, { refType: 'Bundle', ...opts, from: 'reserved', to: 'available', type: 'RELEASE' });
}

function distributeStock(category, qty, opts = {}) {
  return move(category, qty, { refType: 'Bundle', ...opts, from: 'reserved', to: 'distributed', type: 'DISTRIBUTE' });
}

// ---- queries ----

async function listStock() {
  const rows = await Inventory.find().lean();
  const byCat = Object.fromEntries(rows.map((r) => [r.category, r]));
  return CATEGORIES.map((category) => ({
    category,
    available: byCat[category]?.available ?? 0,
    reserved: byCat[category]?.reserved ?? 0,
    distributed: byCat[category]?.distributed ?? 0,
  }));
}

async function getStock(category, { session } = {}) {
  const row = await Inventory.findOne({ category }).session(session || null).lean();
  return { category, available: row?.available ?? 0, reserved: row?.reserved ?? 0, distributed: row?.distributed ?? 0 };
}

async function listLedger({ category, type, page, limit }) {
  const filter = {};
  if (category) filter.category = category;
  if (type) filter.type = type;
  const p = paginate({ page, limit });
  const [items, total] = await Promise.all([
    Ledger.find(filter).sort({ createdAt: -1, _id: -1 }).skip(p.skip).limit(p.limit).populate('actorId', 'name role').lean(),
    Ledger.countDocuments(filter),
  ]);
  return { items, meta: p.meta(total) };
}

/** Manual correction by an admin. delta > 0 adds stock, delta < 0 removes available stock. */
async function adjust({ category, delta, note }, actorId) {
  if (!Number.isInteger(delta) || delta === 0) throw new ApiError(400, codes.VALIDATION_ERROR, 'delta must be a non-zero integer');
  await withTransaction(async (session) => {
    const qty = Math.abs(delta);
    const filter = { category };
    if (delta < 0) filter.available = { $gte: qty };
    const res = await Inventory.updateOne(filter, { $inc: { available: delta } }, { session, upsert: delta > 0 });
    if (res.matchedCount === 0 && !res.upsertedCount) {
      throw new ApiError(409, codes.INSUFFICIENT_STOCK, `Cannot remove ${qty}: not enough available ${category}`);
    }
    await Ledger.create([{ category, type: 'ADJUST', quantity: delta, refType: 'Manual', actorId, note }], { session });
  });
  emitChanged(category, 'ADJUST', delta, 'Manual', null);
  return getStock(category);
}

module.exports = {
  receiveDonationStock,
  reserveStock,
  releaseStock,
  distributeStock,
  listStock,
  getStock,
  listLedger,
  adjust,
  emitChanged,
};
