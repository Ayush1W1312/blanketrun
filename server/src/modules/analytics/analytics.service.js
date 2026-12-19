'use strict';
/**
 * Read-only aggregations. Every number is computed from the database at
 * request time through other modules' public interfaces; nothing is stored
 * or hardcoded here.
 */
const env = require('../../config/env');
const inventory = require('../inventory');
const donations = require('../donations');
const shelters = require('../shelters');
const needs = require('../needs');
const bundles = require('../bundles');
const users = require('../users');

async function overview() {
  const [donationCounts, donors, stock, shelterCounts, needRows, bundleCounts, delivered, volunteers] = await Promise.all([
    donations.countByStatus(),
    donations.countDonors(),
    inventory.listStock(),
    shelters.countByVerified(),
    needs.summarizeActiveByShelter(),
    bundles.countBundlesByStatus(),
    bundles.deliveredTotals(),
    users.countVolunteers(),
  ]);
  const sum = (k) => stock.reduce((s, r) => s + r[k], 0);
  return {
    donations: donationCounts,
    donors,
    stock: { available: sum('available'), reserved: sum('reserved'), distributed: sum('distributed') },
    shelters: shelterCounts,
    needs: {
      active: needRows.reduce((s, r) => s + r.count, 0),
      unitsOutstanding: needRows.reduce((s, r) => s + Math.max(0, r.needed - r.fulfilled), 0),
      sheltersWithNeeds: needRows.length,
    },
    bundles: { ...bundleCounts, onTheWay: bundleCounts.RESERVED + bundleCounts.ASSIGNED + bundleCounts.PICKED_UP },
    delivered: { items: delivered.items, deliveries: delivered.deliveries, shelters: delivered.shelters },
    volunteers,
    generatedAt: new Date(),
  };
}

function categoryStock() {
  return inventory.listStock();
}

/** Per shelter with an active need: needed, delivered, on the way, still needed (never negative). */
async function shelterDemand() {
  const [rows, pending] = await Promise.all([needs.summarizeActiveByShelter(), bundles.pendingQtyByShelterAll()]);
  if (!rows.length) return [];
  const info = await shelters.listShelters({ ids: rows.map((r) => r.shelterId) });
  const byId = new Map(info.map((s) => [String(s._id), s]));
  return rows
    .filter((r) => byId.has(String(r.shelterId)))
    .map((r) => {
      const s = byId.get(String(r.shelterId));
      const onTheWay = Math.min(pending[String(r.shelterId)] || 0, Math.max(0, r.needed - r.fulfilled));
      return {
        shelterId: r.shelterId,
        name: s.name,
        verified: s.verified,
        needed: r.needed,
        fulfilled: r.fulfilled,
        onTheWay,
        stillNeeded: Math.max(0, r.needed - r.fulfilled - onTheWay),
      };
    })
    .sort((a, b) => b.stillNeeded - a.stillNeeded || b.needed - a.needed);
}

function distributionTrend({ days = 30 } = {}) {
  return bundles.deliveryTrend({ days, timezone: env.ANALYTICS_TZ });
}

/** Public numbers: aggregates only, no names, no personal data. */
async function publicImpact() {
  const [delivered, donors, trend] = await Promise.all([bundles.deliveredTotals(), donations.countDonors(), distributionTrend({ days: 30 })]);
  return {
    itemsDistributed: delivered.items,
    deliveriesConfirmed: delivered.deliveries,
    sheltersServed: delivered.shelters,
    donors,
    byCategory: delivered.byCategory,
    trend: trend.map(({ date, quantity }) => ({ date, quantity })),
    generatedAt: new Date(),
  };
}

module.exports = { overview, categoryStock, shelterDemand, distributionTrend, publicImpact };
