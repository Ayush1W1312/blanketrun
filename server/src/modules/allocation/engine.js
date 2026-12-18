'use strict';
/**
 * Allocation engine: pure, deterministic functions (no database, no clock
 * unless passed in). Same inputs always give the same output. See
 * docs/allocation.md for the formulas and the worked example.
 */
const { URGENCY_SCORE } = require('../../shared/utils/constants');

const WEIGHTS = Object.freeze({ S: 0.35, P: 0.3, U: 0.2, T: 0.15 });
const T_FULL_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

const round = (n, d) => {
  const f = 10 ** d;
  return Math.round((n + Number.EPSILON) * f) / f;
};

/** +15 if the 3-day minimum is <= 5 °C, +8 if <= 10 °C, else 0. null (unknown) = 0. */
function weatherBoostFor(minTempC) {
  if (minTempC === null || minTempC === undefined || Number.isNaN(minTempC)) return 0;
  if (minTempC <= 5) return 15;
  if (minTempC <= 10) return 8;
  return 0;
}

function priorityLabel(priority) {
  if (priority >= 80) return 'CRITICAL';
  if (priority >= 60) return 'HIGH';
  if (priority >= 40) return 'MEDIUM';
  return 'LOW';
}

function daysSince(date, now) {
  if (!date) return null;
  return Math.max(0, (now.getTime() - new Date(date).getTime()) / DAY_MS);
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

function explain(line, rank) {
  const coverage = Math.max(0, Math.round((1 - Math.min(1, line.unmet / line.peopleServed)) * 100));
  const parts = [
    `${Math.min(line.unmet, line.peopleServed)} of ${line.peopleServed} people uncovered (${coverage}% coverage)`,
    `${line.urgency.toLowerCase()} urgency`,
  ];
  if (line.scores.weatherBoost > 0) parts.push(`cold-wave forecast (min ${round(line.minTempC, 1)} °C, +${line.scores.weatherBoost})`);
  if (line.days === null) parts.push('no delivery yet');
  else parts.push(`last delivery ${plural(Math.floor(line.days), 'day')} ago`);
  if (line.pending > 0) parts.push(`${line.pending} already on the way`);
  return `${line.shelterName} ranked #${rank} (priority ${line.priority}, ${line.priorityLabel}): ${parts.join(', ')}.`;
}

/**
 * Scores every candidate and returns ranked lines (unmet > 0 only).
 * candidate: { shelterId, needRequestId, shelterName, peopleServed, quantityNeeded,
 *              fulfilledQty, pending, urgency, lastDeliveryAt, minTempC }
 */
function scoreCandidates(candidates, { now = new Date() } = {}) {
  const withUnmet = candidates
    .map((c) => ({ ...c, pending: c.pending || 0, unmet: Math.max(0, c.quantityNeeded - c.fulfilledQty - (c.pending || 0)) }))
    .filter((c) => c.unmet > 0);
  if (!withUnmet.length) return [];
  const maxUnmet = Math.max(...withUnmet.map((c) => c.unmet));

  const lines = withUnmet.map((c) => {
    const weatherBoost = weatherBoostFor(c.minTempC);
    const days = daysSince(c.lastDeliveryAt, now);
    const S = Math.min(100, (c.unmet / c.peopleServed) * 100);
    const P = (c.unmet / maxUnmet) * 100;
    const U = Math.min(100, URGENCY_SCORE[c.urgency] + weatherBoost);
    const T = days === null ? 100 : Math.min(days / T_FULL_DAYS, 1) * 100;
    const priority = round(WEIGHTS.S * S + WEIGHTS.P * P + WEIGHTS.U * U + WEIGHTS.T * T, 1);
    return {
      ...c,
      days,
      scores: { S: round(S, 2), P: round(P, 2), U: round(U, 2), T: round(T, 2), weatherBoost },
      priority,
      priorityLabel: priorityLabel(priority),
      minTempC: c.minTempC ?? null,
    };
  });

  // Deterministic order: priority desc, unmet desc, then id.
  lines.sort((a, b) => b.priority - a.priority || b.unmet - a.unmet || String(a.shelterId).localeCompare(String(b.shelterId)));
  return lines.map((l, i) => ({ ...l, rank: i + 1, explanation: explain(l, i + 1) }));
}

/**
 * Splits `stock` across lines by weight = priority × unmet, capped at unmet,
 * redistributing what caps leave over, then rounds with the largest-remainder
 * method. Returns integer quantities in the same order as `lines`.
 */
function distribute(lines, stock) {
  const n = lines.length;
  const exact = new Array(n).fill(0);
  const target = Math.min(Math.max(0, Math.floor(stock)), lines.reduce((s, l) => s + l.unmet, 0));
  if (!n || target === 0) return { exact, quantities: new Array(n).fill(0) };

  let remaining = target;
  let open = lines.map((_, i) => i);
  while (remaining > 1e-9 && open.length) {
    const totalW = open.reduce((s, i) => s + lines[i].priority * lines[i].unmet, 0);
    if (totalW <= 0) break;
    const capped = open.filter((i) => exact[i] + (remaining * lines[i].priority * lines[i].unmet) / totalW >= lines[i].unmet - 1e-9);
    if (!capped.length) {
      for (const i of open) exact[i] += (remaining * lines[i].priority * lines[i].unmet) / totalW;
      remaining = 0;
      break;
    }
    for (const i of capped) {
      remaining -= lines[i].unmet - exact[i];
      exact[i] = lines[i].unmet;
    }
    open = open.filter((i) => !capped.includes(i));
  }

  const quantities = exact.map((x, i) => Math.min(lines[i].unmet, Math.floor(x + 1e-9)));
  let leftover = target - quantities.reduce((s, q) => s + q, 0);
  const order = exact
    .map((x, i) => ({ i, frac: x - Math.floor(x + 1e-9) }))
    .sort((a, b) => b.frac - a.frac || lines[b.i].priority - lines[a.i].priority || a.i - b.i);
  for (let k = 0; leftover > 0 && k < order.length * 2; k += 1) {
    const { i } = order[k % order.length];
    if (quantities[i] < lines[i].unmet) {
      quantities[i] += 1;
      leftover -= 1;
    }
  }

  assertInvariants(lines, quantities, stock);
  return { exact, quantities };
}

function assertInvariants(lines, quantities, stock) {
  const total = quantities.reduce((s, q) => s + q, 0);
  quantities.forEach((q, i) => {
    if (!Number.isInteger(q) || q < 0 || q > lines[i].unmet) throw new Error(`Allocation invariant broken for line ${i}: ${q} / unmet ${lines[i].unmet}`);
  });
  if (total > stock) throw new Error(`Allocation invariant broken: total ${total} > stock ${stock}`);
}

/** Full computation: scored, ranked lines with suggestedQty. */
function computeAllocation({ stock, candidates, now = new Date() }) {
  const lines = scoreCandidates(candidates, { now });
  const { exact, quantities } = distribute(lines, stock);
  return lines.map((l, i) => ({ ...l, exactShare: round(exact[i], 3), suggestedQty: quantities[i] }));
}

module.exports = { WEIGHTS, weatherBoostFor, priorityLabel, scoreCandidates, distribute, computeAllocation, assertInvariants };
