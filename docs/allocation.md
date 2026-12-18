# Allocation engine

Owner: **M3**. Status: implemented (Phase 3). Code: `server/src/modules/allocation/engine.js` (pure functions), `allocation.service.js` (runs), `weather.service.js`. Tests: `server/tests/allocation.test.js` (worked example, 500 random invariant cases, stale detection, concurrent approvals).

The engine is deterministic and rule-based: the same inputs always produce the same output, and every line carries a plain-English explanation. No machine learning is involved. An admin always reviews, can edit, and must approve a run before anything is reserved.

## Inputs (per category)

- Verified shelters with an active need (`OPEN` or `PARTIALLY_FULFILLED`) for the category.
- `available` stock for the category from inventory.

## Per-shelter scores

| Symbol | Name | Formula |
|---|---|---|
| pending | Already on the way | quantity in that shelter's bundles of the category with status `RESERVED`, `ASSIGNED` or `PICKED_UP` |
| unmet | Unmet need | `max(0, quantityNeeded − fulfilledQty − pending)`. Shelters with unmet = 0 are skipped |
| S | Shortage | `min(100, unmet / peopleServed × 100)` |
| P | Scale | `unmet / maxUnmetAcrossShelters × 100` |
| U | Urgency | urgency score (LOW 25, MEDIUM 50, HIGH 75, CRITICAL 100) + weatherBoost, capped at 100 |
| weatherBoost | Cold wave | +15 if 3-day forecast minimum ≤ 5 °C, +8 if ≤ 10 °C, else 0 |
| T | Time since last delivery | `min(daysSince(lastDeliveryAt) / 14, 1) × 100`; never delivered = 100 |

```
priority = 0.35·S + 0.30·P + 0.20·U + 0.15·T      (rounded to 1 decimal)
```

Labels: ≥ 80 CRITICAL, ≥ 60 HIGH, ≥ 40 MEDIUM, otherwise LOW. Weights live in one config object.

**Weather.** Open-Meteo (free, no key), `daily=temperature_2m_min&forecast_days=3`, cached for 1 hour per rounded lat/lng. With `WEATHER_MODE=off` the boost is 0 and the run records `source: "off"`. If the API fails, the boost is 0 with `source: "unavailable"`. Weather never blocks allocation.

## Distribution

1. `weight = priority × unmet` (using the rounded priority shown to the admin).
2. Each uncapped shelter gets `remainingStock × weight / Σweight(uncapped)`, capped at its unmet.
3. If a cap leaves stock unused, repeat step 2 among uncapped shelters until no stock is left or every shelter is capped.
4. Round with the **largest-remainder method**: floor everything, then give +1 to the largest fractional parts (never above a shelter's unmet) until the total equals `min(stock, Σunmet)`.

Invariants (asserted in code and tests): no line > its unmet; total ≤ available stock; no negative values.

## Worked example (must be a unit test)

Stock = 100 blankets, weather off.

| Shelter | People | Needed | Fulfilled | Urgency | Days since delivery |
|---|---|---|---|---|---|
| A | 100 | 80 | 0 | HIGH | 10 |
| B | 150 | 30 | 0 | MEDIUM | 3 |
| C | 80 | 80 | 0 | CRITICAL | never |

| Shelter | unmet | S | P | U | T | priority | weight | exact share | **final** |
|---|---|---|---|---|---|---|---|---|---|
| A | 80 | 80.00 | 100.00 | 75 | 71.43 | 83.7 (CRITICAL) | 6696.0 | 42.811 | **43** |
| B | 30 | 20.00 | 37.50 | 50 | 21.43 | 31.5 (LOW) | 945.0 | 6.042 | **6** |
| C | 80 | 100.00 | 100.00 | 100 | 100.00 | 100.0 (CRITICAL) | 8000.0 | 51.148 | **51** |

Floors are 42 + 6 + 51 = 99. The one leftover blanket goes to A (largest remainder 0.811). Total = 100. Order: C > A > B. No line exceeds unmet.

Example explanation string:

> Shelter C ranked #1 (priority 100, CRITICAL): 80 of 80 people uncovered (0% coverage), critical urgency, no delivery yet.

## Admin flow and safety

- `POST /api/allocations/generate` creates a `DRAFT` run.
- `PATCH /api/allocations/:id/lines` edits `finalQty` (each ≤ unmet, sum ≤ current available).
- `POST /api/allocations/:id/approve` runs in one transaction:
  1. `findOneAndUpdate({ _id, status: 'DRAFT' }, { status: 'APPROVED' })`. No match returns 409 `ALREADY_PROCESSED` or `STALE_ALLOCATION`.
  2. `inventory.reserveStock(...)` with condition `available ≥ total`. No match returns 409 `INSUFFICIENT_STOCK`.
  3. `bundles.createReservedBundles(...)` creates bundles, codes, nonces and FIFO attributions.
  4. Events are emitted only after commit.
- MongoDB write conflicts between concurrent approvals become 409 `CONCURRENT_MODIFICATION` (see `shared/utils/transaction.js`), never 500.
- Any `need.updated`, `inventory.changed`, `bundle.cancelled` or `bundle.confirmed` in a category marks that category's `DRAFT` runs `STALE`. Generating a new draft also marks older drafts of the category `STALE`.
- Events are asynchronous, so approve does not rely on them alone: inside the transaction it re-reads every line's live unmet need (needed − fulfilled − pending) and refuses with 409 `STALE_ALLOCATION` if any line no longer fits.
- Weather: a shelter whose forecast could not be fetched gets no boost (its `minTempC` is null). The run records `open-meteo` if at least one forecast was fetched, otherwise `unavailable`.
