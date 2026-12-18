'use strict';
const crypto = require('crypto');
const mongoose = require('mongoose');
const { customAlphabet } = require('nanoid');
const Bundle = require('./bundle.model');
const DonationAttribution = require('./donationAttribution.model');
const donations = require('../donations');
const { BUNDLE_PENDING_STATUS } = require('../../shared/utils/constants');

// No 0/O/1/I so codes are easy to read aloud.
const makeCode = customAlphabet('23456789ABCDEFGHJKLMNPQRSTUVWXYZ', 6);
const newNonce = () => crypto.randomBytes(16).toString('hex');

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
    { $match: { category, donationId: { $in: sources.map((s) => new mongoose.Types.ObjectId(String(s.donationId))) } } },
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
      qrNonce: newNonce(),
      statusHistory: [{ status: 'RESERVED', by: actorId, note: `Allocation run ${run._id}` }],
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

module.exports = { getPendingQtyByShelter, createReservedBundles, listByRun };
