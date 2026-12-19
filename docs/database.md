# Database

MongoDB **replica set** (transactions are required). All models have `createdAt`/`updatedAt` unless noted. Coordinates are GeoJSON `{ type: "Point", coordinates: [lng, lat] }`. Every status change appends `{ status, at, by, note }` to `statusHistory`. Seeded records carry `isSeed: true`.

Shared enums (`server/src/shared/utils/constants.js`):

- Categories: `BLANKET`, `JACKET`, `SWEATER`, `CAP_GLOVES`
- Urgency (score): `LOW` 25, `MEDIUM` 50, `HIGH` 75, `CRITICAL` 100
- Roles: `DONOR`, `ADMIN`, `SHELTER`, `VOLUNTEER`

## users (module: users)
| Field | Type | Notes |
|---|---|---|
| name | string | 2–80 |
| email | string | **unique**, lowercase, indexed |
| passwordHash | string | bcrypt cost 10, `select: false`, never serialized |
| role | enum | indexed |
| phone | string | optional |
| shelterId | ObjectId → Shelter | SHELTER role only |
| isAvailable | bool | volunteers |
| isActive | bool | disabled accounts cannot log in |

## shelters (module: shelters)
| Field | Type | Notes |
|---|---|---|
| name, address | string | |
| adminUserId | ObjectId → User | **unique** (one shelter per SHELTER user) |
| location | GeoJSON Point | **2dsphere** index |
| peopleServed | int ≥ 1 | |
| currentStock | `{ BLANKET, JACKET, SWEATER, CAP_GLOVES }` ints ≥ 0 | |
| urgency | enum | |
| lastDeliveryAt | date \| null | drives T score |
| verified, verifiedBy, verifiedAt | | indexed `verified`. Only verified shelters enter allocation |

## donations (module: donations)
| Field | Type | Notes |
|---|---|---|
| donorId | ObjectId → User | indexed |
| items | `[{ category, quantity ≥ 1, condition: NEW/GOOD/USABLE }]` | ≥ 1 item |
| pickupAddress, pickupLocation | | optional |
| status | `PENDING`/`VERIFIED`/`REJECTED` | indexed |
| acceptedItems | `[{ category, quantity ≥ 0 }]` | admin may accept fewer than offered |
| rejectionReason, verifiedBy, verifiedAt, statusHistory | | |

Indexes: `donorId`, `status`, `{ status, verifiedAt }` (FIFO attribution).

## inventories (module: inventory)
One document per category: `category` (**unique**), `available`, `reserved`, `distributed` (ints ≥ 0). Schema `min: 0` guards saves. **Every update query must also include a condition** (`available: { $gte: qty }`) because validators do not run on `$inc`.

## inventoryledgers (module: inventory)
Append-only audit trail. Update/delete hooks throw.
| Field | Notes |
|---|---|
| category | indexed |
| type | `DONATION_IN`, `RESERVE`, `RELEASE`, `DISTRIBUTE`, `ADJUST` |
| quantity | int (signed only for `ADJUST`) |
| refType, refId | `Donation`/`Bundle`/`AllocationRun`/`Manual`; refId indexed |
| actorId, note, createdAt | |

## donationattributions (module: bundles)
`donationId` (indexed), `bundleId` (indexed), `category`, `quantity ≥ 1`. Created FIFO when a bundle is reserved and removed if it is cancelled.

## needrequests (module: needs)
| Field | Notes |
|---|---|
| shelterId | indexed |
| category, quantityNeeded ≥ 1, urgency, note | |
| source | `FORM` / `MESSAGE` (+ `rawMessage`) |
| status | `OPEN`, `PARTIALLY_FULFILLED`, `FULFILLED`, `CANCELLED` |
| fulfilledQty | int ≥ 0 |
| reservedQty | int ≥ 0: quantity held by accepted direct offers (counted as "on the way" by allocation) |
| acceptingOffers, acceptedConditions, deadline, unit, minOfferQty, maxPickupKm, dropOffAllowed | direct-offer settings (defaults: open, all conditions, no deadline, pieces, 1, no limit, no drop-off) |
| statusHistory | also records `oldQty`, `newQty`, `urgency` on edits |

**Partial unique index** `{ shelterId, category }` where status ∈ {OPEN, PARTIALLY_FULFILLED}: at most one active need per shelter per category. Also `{ category, status }`.

## allocationruns (module: allocation)
`category`, `stockAtRun`, `status` (`DRAFT`/`APPROVED`/`DISCARDED`/`STALE`), `weather { applied, source: open-meteo/off/unavailable }`, `lines [{ shelterId, needRequestId, unmet, scores { S, P, U, T, weatherBoost }, priority, priorityLabel, rank, suggestedQty, finalQty, explanation, minTempC }]`, `generatedBy`, `approvedBy`, `approvedAt`, `inputsHash`, `statusHistory`. Indexes `{ category, status }`, `createdAt`.

## weathercaches (module: allocation)
`key` (**unique**, rounded "lat,lng"), `minTemp3d`, `fetchedAt` (refetch after 1 hour).

## bundles (module: bundles)
| Field | Notes |
|---|---|
| code | **unique**, e.g. `BR-7K2Q` |
| category, quantity ≥ 1 | |
| allocationRunId, shelterId, needRequestId | shelterId indexed |
| volunteerId | null until assigned; indexed |
| status | `RESERVED`, `ASSIGNED`, `PICKED_UP`, `CONFIRMED`, `CANCELLED` (no separate DELIVERED: CONFIRMED means the shelter's OTP was verified) |
| qrNonce | secret, `select: false`, rotated after pickup |
| deliveryOtpHash, deliveryOtpExpiresAt, otpAttempts, otpLocked | hash is secret, `select: false` |
| pickedUpAt, confirmedAt, statusHistory | |

Indexes: `code`, `status`, `volunteerId`, `shelterId`, `{ status, volunteerId }`, `{ status, confirmedAt }`.

## verificationlogs (module: bundles)
`bundleId` (indexed), `type` (`PICKUP`/`DELIVERY`), `actorId`, `success`, `reason`, `createdAt`. Every attempt, success or failure.

## trackings (module: tracking)
Latest shared position only, one row per `{ volunteerId, bundleId }` (unique index). `sharingEnabled`, `location` (GeoJSON Point, 2dsphere index), `latitude`, `longitude`, `accuracy` (metres), `lastUpdatedAt`. No GPS history: each update overwrites the row; stop clears the coordinates; confirm/cancel delete the rows; a TTL index on `updatedAt` removes anything untouched for 24 h.

## offers (module: offers)
`donorId`, `shelterId`, `needRequestId`, `category`, `quantity`, `condition`, `description`, `photos` (ids), `dropOff`, `pickupArea` (shown before acceptance), `pickupAddress` + `pickupLocation` (Point; shared after acceptance with consent), `shareAddressConsent`, `preferredSlots`, `distanceKm`, `flags { belowMinimum, outsideRadius }`, `status`, `reservedQty`, `decisionReason`, `cancelReason`, `cancelledBy`, `acceptedAt`, `windowEndsAt`, `statusHistory` (with role). **Partial unique index** `{ donorId, needRequestId }` while the offer is open: one open offer per donor per requirement. Also `{ shelterId, status, createdAt }`.

G2 fields: `extensionUsed`, `pickupSlot { from, to }`, `collector { kind: VOLUNTEER|STAFF, userId, name, phone }`, `codeIssuedAt` (code is derived, not stored), `codeAttempts`, `codeLocked`, `collectedAt`, `receivedQty`, `receivedNote`, `completedAt`, `certificateNo` (unique when set), `resumeStatus`, `actionRequiredAt`, `decisionDueAt`. Indexes `{ collector.userId, status }`, `{ status, windowEndsAt }` (the sweep).

## offermessages (module: offers)
`offerId`, `senderId`, `role`, `text` (≤ 1000), `createdAt`. Index `{ offerId, createdAt }`.

## offerphotos (module: offers)
`offerId`, `mime`, `size`, `data` (Buffer, hidden by default). Max 3 per offer, ≤ 800 KB each, type checked from the bytes.

## reviews (module: offers)
`offerId` (unique), `shelterId`, `donorId`, `rating` 1–5, `comment`, `reply`, `repliedAt`, `hidden`, `hiddenReason`, `hiddenBy`. Index `{ shelterId, hidden, createdAt }`.

## disputes (module: offers)
`offerId`, `shelterId`, `donorId`, `raisedBy`, `raisedByRole`, `reason`, `description`, `status` (OPEN/RESOLVED/DISMISSED), `resolutionNote`, `correction { fromQty, toQty }`, `resolvedBy`, `resolvedAt`. **Partial unique index** on `offerId` while OPEN.

## distributions (module: shelters)
NGO-reported hand-outs: `shelterId`, `category`, `quantity`, `distributedOn`, `beneficiaries`, `area`, `note`, `reportedBy`, `source: NGO_REPORTED`. Index `{ shelterId, distributedOn }`.

## shelterdocuments (module: shelters)
`shelterId`, `kind`, `filename`, `mime` (PDF/JPEG/PNG), `bytes`, `data` (Buffer, hidden by default), `status` (PENDING/ACCEPTED/REJECTED), `reviewNote`, `reviewedBy`, `reviewedAt`, `uploadedBy`.

## shelters: G1 fields
`city`, `description`, `donationAvailability` (`ACCEPTING` / `PAUSED` / `NOT_ACCEPTING`), `availabilityNote`, `organization { registrationNumber, organizationType, representativeName, contactEmail }` (admin-only), `verificationScope`, `verificationRejectedReason`.

## notifications (module: notifications)
`userId`, `type`, `title`, `message`, `link`, `read`, `createdAt`. Compound index `{ userId: 1, read: 1, createdAt: -1 }`.
