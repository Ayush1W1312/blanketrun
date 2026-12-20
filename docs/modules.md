# Modules, ownership and integration contracts

One Express app, one MongoDB database, one React app. Every backend module lives in `server/src/modules/<name>/` and exposes its public interface **only** through `index.js`. Modules talk to each other through those exports or through the event bus. Never import another module's model, service or controller file.

## Ownership

| Owner | Backend modules | Frontend |
|---|---|---|
| **M1 – Foundation & Supply** (integration lead) | `auth`, `users`, `shelters`, `donations`, `inventory` (+ ledger), `needs` (+ Hinglish parser), `seed`, `shared/*` | `api/auth.js`, `api/users.js`, `api/shelters.js`, `api/donations.js`, `api/inventory.js`, `api/needs.js`; admin pages: DonationsQueue, InventoryPage, SheltersPage, NeedsPage, UsersPage |
| **M2 – UX Lead** | `analytics` (read-only), `/api/public/impact` | `components/ui/*`, layouts, public pages, donor pages, shelter pages (except IncomingBundles), AdminOverview, `api/analytics.js` |
| **M3 – Intelligence** | `allocation` (engine, weather, runs, approval) | AllocationPage, `api/allocations.js` |
| **M4 – Last Mile** | `bundles` (+ VerificationLog, DonationAttribution), `notifications` | volunteer pages, shelter IncomingBundles, admin BundlesPage + MapPage, `components/NotificationBell.jsx`, `api/bundles.js`, `api/notifications.js` |

### Files nobody edits without asking M1

These were fixed in Phase 1 so parallel work does not conflict:

- `server/src/app.js` (all routers already mounted)
- `server/src/shared/utils/codes.js` (all error codes already defined)
- `server/src/shared/utils/constants.js`, `shared/events/eventBus.js`
- `client/src/App.jsx` (all routes already exist) and `client/src/layouts/navConfig.js`

To build a page, **replace the page file**. App.jsx already routes to it. To build a module, replace the `notImplementedRouter(...)` and `todo(...)` stubs in its `index.js`.

## Integration functions (agreed signatures)

Every module is implemented: inventory, needs, shelters, donations (Phase 2), allocation (Phase 3), bundles and notifications (Phase 4), analytics (Phase 5), tracking (Phase 6). Analytics is read-only and calls only the count/summary functions below, never another module's models. `session` is a Mongoose `ClientSession`. Pass it whenever you are inside a transaction.

### inventory (M1, implemented)
| Function | Behaviour |
|---|---|
| `getStock(category)` | `{ category, available, reserved, distributed }` |
| `listStock()` | stock rows for every category |
| `receiveDonationStock(category, qty, { session, refType, refId, actorId, note })` | `available += qty`; ledger `DONATION_IN`. Used by donation verify |
| `reserveStock(category, qty, { session, refType, refId, actorId, note })` | atomic `available −= qty, reserved += qty` with condition `available ≥ qty`; ledger `RESERVE`; else 409 `INSUFFICIENT_STOCK` |
| `releaseStock(category, qty, opts)` | `reserved −= qty, available += qty` (condition `reserved ≥ qty`); ledger `RELEASE` |
| `distributeStock(category, qty, opts)` | `reserved −= qty, distributed += qty` (condition `reserved ≥ qty`); ledger `DISTRIBUTE` |
| `emitInventoryChanged(category, type, quantity, refType, refId)` | emits `inventory.changed`. Call after commit |

### needs (M1, implemented)
| Function | Behaviour |
|---|---|
| `listActiveNeeds(category)` | active needs of verified shelters, with shelter data (lean) |
| `applyNeedFulfillment(needRequestId, qty, { session, actorId })` | `fulfilledQty += qty`; status becomes `PARTIALLY_FULFILLED` or `FULFILLED`; history entry |
| `summarizeActiveByShelter()` | active needs grouped by shelter: `[{ shelterId, needed, fulfilled, count }]` (analytics) |
| `listActiveForShelters(ids)`, `getNeedById(id)` | lean reads with the direct-offer defaults filled in (needs saved before G1 lack those fields) |
| `adjustReserved(needId, delta, { session, expect })` | `reservedQty += delta`; a positive delta is conditional on the `reservedQty`/`fulfilledQty` the caller read, so racing accepts cannot over-reserve |
| `parseNeedMessage(text)` | `{ items: [{ category, quantityNeeded, urgency }], confidence, unparsed }`. Rule-based now, swappable for an LLM later |

### shelters (M1, implemented)
| Function | Behaviour |
|---|---|
| `getShelterById(id)` | shelter or 404 |
| `listShelters({ verifiedOnly, ids })` | lean shelters with location, peopleServed, lastDeliveryAt |
| `recordShelterDelivery(shelterId, category, qty, { session })` | `currentStock[category] += qty`, `lastDeliveryAt = now` |
| `countByVerified()` | `{ verified, pending }` (analytics) |

### donations (M1, implemented)
| Function | Behaviour |
|---|---|
| `getDonorIds(donationIds)` | distinct donor ids (strings) |
| `listIdsByDonor(donorId)` | ids of all of the donor's donations (tracking: donor visibility) |
| `countByStatus()` | `{ PENDING, VERIFIED, REJECTED }` (analytics) |
| `countDonors()` | distinct donors with at least one verified donation (analytics) |
| `listVerifiedForAttribution(category, { session })` | verified donations oldest `verifiedAt` first: `[{ donationId, donorId, acceptedQty }]` |

### users (M1, implemented)
`createUser`, `findByEmailWithPassword`, `emailExists`, `getUserById`, `linkShelter(userId, shelterId, { session })`, `getAdminIds()`, `getVolunteerIds({ availableOnly })`, `countVolunteers()` → `{ volunteers, availableVolunteers }` (analytics)

### allocation (M3)
| Function | Behaviour |
|---|---|
| `markRunsStale(category, { session })` | every `DRAFT` run of the category becomes `STALE` |

### bundles (M4, implemented)
| Function | Behaviour |
|---|---|
| `createReservedBundles({ run, lines, session, actorId })` | one `RESERVED` bundle per line with `finalQty > 0` (unique `BR-XXXXXX` code, `qrNonce`) plus FIFO `DonationAttribution` rows. Returns `{ bundles: [{ bundleId, code, shelterId, quantity }], donorIds }`. Called by M3 inside the approve transaction |
| `getPendingQtyByShelter(category, { session }?)` | `{ [shelterId]: qty }` over `RESERVED`/`ASSIGNED`/`PICKED_UP` bundles. Used by the engine for `pending` |
| `listBundlesByRun(runId)` | bundles created by an allocation run, with shelter names (admin run view) |
| `getDonationTimeline(donationId)` | timeline entries for the donor page. Called by the donations timeline route. Entries: `{ type, title, description, at, bundleCode, bundleStatus, shelterName, quantity, category }`, oldest first |
| `countBundlesByStatus()` | `{ RESERVED, ASSIGNED, PICKED_UP, CONFIRMED, CANCELLED }` (analytics) |
| `deliveredTotals()` | confirmed deliveries: `{ items, deliveries, shelters, byCategory: { [category]: qty } }` |
| `deliveryTrend({ days, timezone, now })` | `[{ date, quantity, deliveries }]` per day, zero-filled, days grouped in `timezone` |
| `pendingQtyByShelterAll()` | `{ [shelterId]: qty }` on the way across every category |
| `listActiveDeliveries({ volunteerId } \| { shelterId } \| { donationIds } \| { all: true })` | `ASSIGNED`/`PICKED_UP` bundles with shelter (name, address, location) and volunteer name. Used by tracking to decide who may see what |

### tracking (implemented)
Live volunteer location. Uses only `bundles.listActiveDeliveries`, `offers.listActivePickups` and `donations.listIdsByDonor`; bundles and offers never call tracking. An NGO pickup the volunteer has accepted (offer `COLLECTOR_ASSIGNED` or `COLLECTED`) counts as a delivery in progress: its NGO, its donor and admins can follow it. Tracking rows for NGO pickups hold the offer id in `bundleId`; they are deleted on `offer.completed` / `offer.cancelled` / `offer.collectorDeclined` / `offer.actionRequired` / `offer.expired`. `registerSubscribers()` (app.js) deletes a bundle's location on `bundle.confirmed` / `bundle.cancelled` and refreshes open streams on `bundle.claimed` / `bundle.pickedUp`. Unassign has no event, so every read also checks that the bundle is still in transit with the same volunteer. `tracking.stream.js` is an in-process SSE hub: each connection gets snapshots computed with its own user's permissions.

### offers (implemented, GiveLoop G1)
Direct donor → NGO offers and NGO discovery. Uses `shelters`, `needs` and `bundles.getPendingQtyByShelter` through their `index.js`. Photos live in their own collection (`OfferPhoto`) so offer lists stay small. Exports `{ router, discoverRouter, completedTotals, listActivePickups }`. Allocation reads `reservedQty` through `needs.listActiveNeeds`, so accepted offers reduce what allocation sends; offers emit `need.updated` (via needs) to mark drafts stale.

`fulfilment.service.js` (G2) adds schedule, one extension, collector (a volunteer collector accepts, or declines with a reason and a note to the NGO), hand-over code (`handover.js`), collect, confirm (uses `needs.applyNeedFulfillment` and `shelters.recordShelterDelivery`), the donor's decision, messages (`OfferMessage`), the public certificate, and `sweep(now)`, exported as `sweepOfferWindows` and run by `server.js` every `OFFER_SWEEP_SECONDS`. Uses `users.getVolunteerIds` / `getUserById` for collector choice.

`distribution.service.js` adds "mark distributed" after receipt: optional photo (stored as an `OfferPhoto` not listed in `offer.photos`), in-app notification (`offer.distributed`) and the donor's thank-you email via `notifications.sendEmail` (SendGrid v3 over `fetch`; never throws, returns `SENT` / `FAILED` / `NOT_CONFIGURED`, stored on the offer). Outside production `EMAIL_TEST_RECIPIENT` receives every email. Tests never send: `tests/setupEnv.js` blanks the SendGrid settings.

`trust.service.js` (G3) adds reviews (`Review`), problem reports (`Dispute`) with admin resolution, and NGO insights. A quantity correction uses `needs.adjustFulfilled` and `shelters.adjustStock` inside one transaction. Discovery cards carry the rating; the NGO profile carries visible reviews and `shelters.distributionSummary`.

**shelters (G3 additions):** `records.service.js` holds NGO-reported distributions (`Distribution`) and verification documents (`ShelterDocument`, bytes hidden by default). Exports `adjustStock` and `distributionSummary`. **needs (G3):** exports `adjustFulfilled(needId, delta, { session })`.

### analytics (M2, implemented)
Read-only. `overview`, `categoryStock`, `shelterDemand`, `distributionTrend`, `publicImpact` are built only from the functions above. Exports `{ router, publicRouter }`; `publicRouter` serves `/api/public/impact`.

### notifications (M4)
`registerSubscribers()` is called once in `app.js`. Other modules never write notifications directly.

| Event | Who is notified |
|---|---|
| `donation.verified` | the donor |
| `allocation.approved` | each shelter that gets a bundle, available volunteers, the attributed donors |
| `bundle.claimed` | the shelter (and the volunteer when an admin assigned it) |
| `bundle.pickedUp` | the shelter |
| `bundle.confirmed` | the attributed donors, admins |
| `bundle.cancelled` | the shelter and the volunteer |
| `offer.created` | the NGO (shelter user) |
| `offer.accepted` / `offer.rejected` | the donor |
| `offer.cancelled` | the other party |
| `offer.scheduled`, `offer.collectorAssigned` | the donor (and the chosen volunteer) |
| `offer.collectorAccepted` | the NGO and the donor (code ready) |
| `offer.collectorDeclined` | the NGO (with reason and note); the donor (collector changing, no reason) |
| `offer.collected` | donor and NGO |
| `offer.completed` | the donor (certificate ready) |
| `offer.distributed` | the donor (handed out; photo by email) |
| `offer.extended` | the other party |
| `offer.actionRequired` | donor (decide) and NGO |
| `offer.expired` | donor and NGO |
| `offer.message` | the other parties in the chat |

## Events (`shared/events/eventBus.js`)

Emit **after** the transaction commits, never inside it.

| Event | Emitted by | Payload |
|---|---|---|
| `donation.verified` | donations | `{ donationId, donorId, acceptedItems, actorId }` |
| `need.updated` | needs | `{ needId, shelterId, category, oldQty, newQty, urgency, actorId }` |
| `inventory.changed` | inventory | `{ category, type, quantity, refType, refId }` |
| `allocation.approved` | allocation | `{ runId, category, bundles: [{ bundleId, shelterId, quantity }], donorIds, actorId }` |
| `bundle.claimed` | bundles | `{ bundleId, volunteerId, shelterId, byAdmin }` |
| `bundle.pickedUp` | bundles | `{ bundleId, volunteerId, shelterId }` |
| `bundle.confirmed` | bundles | `{ bundleId, shelterId, category, quantity, donorIds }` |
| `bundle.cancelled` | bundles | `{ bundleId, shelterId, volunteerId, category, quantity, reason }` |
| `offer.created` / `offer.accepted` / `offer.rejected` / `offer.cancelled` | offers | `{ offerId, donorId, ngoUserId, shelterName?, category, quantity?, reservedQty?, reason?, by? }` |

Subscribers: notifications (all events) and allocation (stale detection: `need.updated`, `inventory.changed`, `bundle.*`).

## Seed data

`seed/seed.js` is the orchestrator (M1). Phase 2 adds donations, needs and inventory. Phase 4 (M4) adds past confirmed bundles for the trend chart. Add new data as `seed/parts/<name>.js` modules called from `seed.js`.

## Git workflow

- Branches: `m1/supply`, `m2/ux`, `m3/allocation`, `m4/lastmile`. Open small PRs into `main`. M1 reviews and merges.
- Pull `main` into your branch at least twice a day.
- `npm test` in `server/` must pass before merging.
