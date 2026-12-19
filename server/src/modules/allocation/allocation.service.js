'use strict';
const crypto = require('crypto');
const AllocationRun = require('./allocationRun.model');
const engine = require('./engine');
const weather = require('./weather.service');
const inventory = require('../inventory');
const needs = require('../needs');
const bundles = require('../bundles');
const ApiError = require('../../shared/utils/ApiError');
const codes = require('../../shared/utils/codes');
const { paginate } = require('../../shared/utils/response');
const { withTransaction } = require('../../shared/utils/transaction');
const eventBus = require('../../shared/events/eventBus');

/** Everything the engine needs for one category, read from the database (optionally inside a session). */
async function loadInputs(category, { session, withWeather = true } = {}) {
  // Sequential on purpose: parallel operations on one transaction session are not safe.
  const stock = await inventory.getStock(category, { session });
  const activeNeeds = await needs.listActiveNeeds(category, { session });
  const pending = await bundles.getPendingQtyByShelter(category, { session });

  let weatherInfo = { source: 'off', minTemps: {} };
  if (withWeather) {
    const points = activeNeeds.map((n) => ({
      id: String(n.shelterId),
      lng: n.shelter.location.coordinates[0],
      lat: n.shelter.location.coordinates[1],
    }));
    weatherInfo = await weather.getMinTemps(points);
  }

  const candidates = activeNeeds.map((n) => ({
    shelterId: n.shelterId,
    needRequestId: n.needId,
    shelterName: n.shelter.name,
    peopleServed: n.shelter.peopleServed,
    quantityNeeded: n.quantityNeeded,
    fulfilledQty: n.fulfilledQty,
    // Bundles on the way plus quantity reserved for accepted direct offers.
    pending: (pending[String(n.shelterId)] || 0) + (n.reservedQty || 0),
    urgency: n.urgency,
    lastDeliveryAt: n.shelter.lastDeliveryAt,
    minTempC: weatherInfo.minTemps[String(n.shelterId)] ?? null,
  }));
  return { stock, candidates, weather: weatherInfo };
}

/** Fingerprint of the inputs, so a run can show exactly what it was computed from. */
function hashInputs(stock, candidates) {
  const data = {
    available: stock.available,
    needs: candidates
      .map((c) => [String(c.needRequestId), c.quantityNeeded, c.fulfilledQty, c.pending, c.urgency])
      .sort((a, b) => a[0].localeCompare(b[0])),
  };
  return crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
}

function toLine(l) {
  return {
    shelterId: l.shelterId,
    needRequestId: l.needRequestId,
    unmet: l.unmet,
    scores: l.scores,
    priority: l.priority,
    priorityLabel: l.priorityLabel,
    rank: l.rank,
    suggestedQty: l.suggestedQty,
    finalQty: l.suggestedQty,
    explanation: l.explanation,
    minTempC: l.minTempC,
  };
}

/** Live ranking without saving anything. */
async function preview(category) {
  const { stock, candidates, weather: w } = await loadInputs(category);
  const lines = engine.computeAllocation({ stock: stock.available, candidates });
  return {
    category,
    stock,
    weather: { source: w.source, applied: lines.some((l) => l.scores.weatherBoost > 0) },
    lines: lines.map((l) => ({ ...toLine(l), shelterName: l.shelterName, peopleServed: l.peopleServed, pending: l.pending, exactShare: l.exactShare })),
  };
}

const RUN_POPULATE = { path: 'lines.shelterId', select: 'name address peopleServed' };

async function getById(id) {
  const run = await AllocationRun.findById(id)
    .populate(RUN_POPULATE)
    .populate('generatedBy', 'name')
    .populate('approvedBy', 'name')
    .lean();
  if (!run) throw new ApiError(404, codes.NOT_FOUND, 'Allocation run not found');
  const stock = await inventory.getStock(run.category);
  const runBundles = run.status === 'APPROVED' ? await bundles.listBundlesByRun(run._id) : [];
  return { ...run, currentStock: stock, bundles: runBundles };
}

async function generate(category, actorId) {
  const { stock, candidates, weather: w } = await loadInputs(category);
  const lines = engine.computeAllocation({ stock: stock.available, candidates });
  if (stock.available <= 0) throw new ApiError(409, codes.NOTHING_TO_ALLOCATE, `No ${category} stock available to allocate`);
  if (!lines.length) throw new ApiError(409, codes.NOTHING_TO_ALLOCATE, `No verified shelter has an unmet ${category} need`);

  // A newer draft replaces older ones for the same category.
  await markRunsStale(category, { note: 'Replaced by a newer draft' });

  const run = await AllocationRun.create({
    category,
    stockAtRun: stock.available,
    status: 'DRAFT',
    weather: { source: w.source, applied: lines.some((l) => l.scores.weatherBoost > 0) },
    lines: lines.map(toLine),
    generatedBy: actorId,
    inputsHash: hashInputs(stock, candidates),
    statusHistory: [{ status: 'DRAFT', by: actorId, note: 'Generated' }],
  });
  return getById(run._id);
}

async function list({ category, status, page, limit }) {
  const filter = {};
  if (category) filter.category = category;
  if (status) filter.status = status;
  const p = paginate({ page, limit });
  const [items, total] = await Promise.all([
    AllocationRun.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(p.skip)
      .limit(p.limit)
      .select('category status stockAtRun weather lines.finalQty lines.shelterId createdAt approvedAt generatedBy')
      .populate('generatedBy', 'name')
      .lean(),
    AllocationRun.countDocuments(filter),
  ]);
  return {
    items: items.map(({ lines, ...r }) => ({ ...r, shelters: lines.length, totalQty: lines.reduce((s, l) => s + l.finalQty, 0) })),
    meta: p.meta(total),
  };
}

function notDraftError(run) {
  if (!run) return new ApiError(404, codes.NOT_FOUND, 'Allocation run not found');
  if (run.status === 'STALE') {
    return new ApiError(409, codes.STALE_ALLOCATION, 'Needs or stock changed after this draft was generated. Generate a new one.');
  }
  return new ApiError(409, codes.ALREADY_PROCESSED, `This run is already ${run.status}`);
}

async function updateLines(id, { lines: edits }, actorId) {
  const run = await AllocationRun.findById(id).lean();
  if (!run || run.status !== 'DRAFT') throw notDraftError(run);

  const byShelter = new Map(run.lines.map((l) => [String(l.shelterId), l]));
  const finals = new Map(run.lines.map((l) => [String(l.shelterId), l.finalQty]));
  for (const e of edits) {
    const line = byShelter.get(String(e.shelterId));
    if (!line) throw new ApiError(400, codes.VALIDATION_ERROR, `Shelter ${e.shelterId} is not part of this run`);
    if (e.finalQty > line.unmet) {
      throw new ApiError(400, codes.QTY_EXCEEDS_UNMET, `Quantity ${e.finalQty} is more than this shelter's unmet need (${line.unmet})`, {
        shelterId: e.shelterId,
        unmet: line.unmet,
      });
    }
    finals.set(String(e.shelterId), e.finalQty);
  }
  const total = [...finals.values()].reduce((s, q) => s + q, 0);
  const stock = await inventory.getStock(run.category);
  if (total > stock.available) {
    throw new ApiError(400, codes.QTY_EXCEEDS_STOCK, `Total ${total} is more than the ${stock.available} available`, {
      total,
      available: stock.available,
    });
  }

  const newLines = run.lines.map((l) => ({ ...l, finalQty: finals.get(String(l.shelterId)) }));
  const updated = await AllocationRun.findOneAndUpdate(
    { _id: id, status: 'DRAFT' },
    { $set: { lines: newLines }, $push: { statusHistory: { status: 'DRAFT', by: actorId, note: 'Quantities edited' } } },
    { returnDocument: 'after' },
  );
  if (!updated) throw notDraftError(await AllocationRun.findById(id).lean());
  return getById(id);
}

/**
 * Approve = reserve stock + create bundles, all or nothing.
 * Safe against double clicks, two admins, and needs/stock changing underneath:
 *  - the DRAFT -> APPROVED switch is a conditional update (only one request wins);
 *  - every line is re-checked against live unmet need inside the transaction;
 *  - stock is reserved with an atomic `available >= total` condition;
 *  - write conflicts become 409 CONCURRENT_MODIFICATION.
 */
async function approve(id, actorId) {
  const existing = await AllocationRun.findById(id).lean();
  if (!existing || existing.status !== 'DRAFT') throw notDraftError(existing);
  const total = existing.lines.reduce((s, l) => s + l.finalQty, 0);
  if (total <= 0) throw new ApiError(400, codes.VALIDATION_ERROR, 'Every quantity is 0. Edit the run or discard it.');

  let staleReason = null;
  let result;
  try {
    result = await withTransaction(async (session) => {
      const run = await AllocationRun.findOneAndUpdate(
        { _id: id, status: 'DRAFT' },
        {
          $set: { status: 'APPROVED', approvedBy: actorId, approvedAt: new Date() },
          $push: { statusHistory: { status: 'APPROVED', by: actorId, note: `Reserved ${total}` } },
        },
        { session, returnDocument: 'after' },
      );
      if (!run) throw notDraftError(await AllocationRun.findById(id).session(session).lean());

      // Re-check against live data (another approval or a need edit may have landed since generate).
      const { candidates } = await loadInputs(run.category, { session, withWeather: false });
      const live = new Map(candidates.map((c) => [String(c.needRequestId), Math.max(0, c.quantityNeeded - c.fulfilledQty - c.pending)]));
      for (const line of run.lines) {
        if (line.finalQty === 0) continue;
        const unmet = live.get(String(line.needRequestId));
        if (unmet === undefined || line.finalQty > unmet) {
          staleReason = 'A shelter need changed after this draft was generated';
          throw new ApiError(409, codes.STALE_ALLOCATION, `${staleReason}. Generate a new draft.`);
        }
      }

      await inventory.reserveStock(run.category, total, { session, refType: 'AllocationRun', refId: run._id, actorId, note: `Allocation run ${run._id}` });
      const created = await bundles.createReservedBundles({ run, lines: run.lines, session, actorId });
      return { run, ...created };
    });
  } catch (err) {
    if (staleReason) await markRunsStale(existing.category, { note: staleReason });
    throw err;
  }

  // After commit only.
  inventory.emitInventoryChanged(result.run.category, 'RESERVE', total, 'AllocationRun', result.run._id);
  eventBus.emit(eventBus.EVENTS.ALLOCATION_APPROVED, {
    runId: String(result.run._id),
    category: result.run.category,
    bundles: result.bundles.map((b) => ({ bundleId: String(b.bundleId), shelterId: String(b.shelterId), quantity: b.quantity })),
    donorIds: result.donorIds,
    actorId: String(actorId),
  });
  return { run: await getById(id), bundles: result.bundles };
}

async function discard(id, actorId) {
  const run = await AllocationRun.findOneAndUpdate(
    { _id: id, status: { $in: ['DRAFT', 'STALE'] } },
    { $set: { status: 'DISCARDED' }, $push: { statusHistory: { status: 'DISCARDED', by: actorId, note: 'Discarded by admin' } } },
    { returnDocument: 'after' },
  );
  if (!run) {
    const existing = await AllocationRun.findById(id).lean();
    if (!existing) throw new ApiError(404, codes.NOT_FOUND, 'Allocation run not found');
    throw new ApiError(409, codes.ALREADY_PROCESSED, `This run is already ${existing.status}`);
  }
  return getById(id);
}

/** Marks every DRAFT run of a category STALE. Returns the number of runs changed. */
async function markRunsStale(category, { session, note = 'Needs or stock changed' } = {}) {
  const res = await AllocationRun.updateMany(
    { category, status: 'DRAFT' },
    { $set: { status: 'STALE' }, $push: { statusHistory: { status: 'STALE', note } } },
    { session },
  );
  return res.modifiedCount;
}

let subscribed = false;
/** Stale detection: any change to needs, stock or pending bundles of a category invalidates its drafts. */
function registerSubscribers() {
  if (subscribed) return;
  subscribed = true;
  const { EVENTS } = eventBus;
  eventBus.on(EVENTS.NEED_UPDATED, (p) => markRunsStale(p.category, { note: 'A shelter need changed' }));
  eventBus.on(EVENTS.INVENTORY_CHANGED, (p) => markRunsStale(p.category, { note: 'Stock changed' }));
  eventBus.on(EVENTS.BUNDLE_CANCELLED, (p) => markRunsStale(p.category, { note: 'A bundle was cancelled' }));
  eventBus.on(EVENTS.BUNDLE_CONFIRMED, (p) => markRunsStale(p.category, { note: 'A delivery was confirmed' }));
}

module.exports = { preview, generate, list, getById, updateLines, approve, discard, markRunsStale, registerSubscribers, loadInputs, hashInputs };
