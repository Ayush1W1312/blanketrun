'use strict';
// Shared enums used by models, validation and the client contract.

const ROLES = Object.freeze({ DONOR: 'DONOR', ADMIN: 'ADMIN', SHELTER: 'SHELTER', VOLUNTEER: 'VOLUNTEER' });
const SELF_REGISTER_ROLES = Object.freeze([ROLES.DONOR, ROLES.SHELTER, ROLES.VOLUNTEER]);

const CATEGORIES = Object.freeze(['BLANKET', 'JACKET', 'SWEATER', 'CAP_GLOVES']);
const CONDITIONS = Object.freeze(['NEW', 'GOOD', 'USABLE']);

const URGENCY_SCORE = Object.freeze({ LOW: 25, MEDIUM: 50, HIGH: 75, CRITICAL: 100 });
const URGENCIES = Object.freeze(Object.keys(URGENCY_SCORE));

const DONATION_STATUS = Object.freeze(['PENDING', 'VERIFIED', 'REJECTED']);
const NEED_STATUS = Object.freeze(['OPEN', 'PARTIALLY_FULFILLED', 'FULFILLED', 'CANCELLED']);
const NEED_ACTIVE_STATUS = Object.freeze(['OPEN', 'PARTIALLY_FULFILLED']);
const NEED_SOURCE = Object.freeze(['FORM', 'MESSAGE']);
const LEDGER_TYPES = Object.freeze(['DONATION_IN', 'RESERVE', 'RELEASE', 'DISTRIBUTE', 'ADJUST']);
const LEDGER_REF_TYPES = Object.freeze(['Donation', 'Bundle', 'AllocationRun', 'Manual']);
const ALLOCATION_STATUS = Object.freeze(['DRAFT', 'APPROVED', 'DISCARDED', 'STALE']);
const WEATHER_SOURCES = Object.freeze(['open-meteo', 'off', 'unavailable']);
// No separate DELIVERED status: CONFIRMED means the shelter's OTP was verified.
const BUNDLE_STATUS = Object.freeze(['RESERVED', 'ASSIGNED', 'PICKED_UP', 'CONFIRMED', 'CANCELLED']);
const BUNDLE_PENDING_STATUS = Object.freeze(['RESERVED', 'ASSIGNED', 'PICKED_UP']);
// A volunteer is on the way: the only states in which live location is shared.
const BUNDLE_IN_TRANSIT_STATUS = Object.freeze(['ASSIGNED', 'PICKED_UP']);
const VERIFICATION_TYPES = Object.freeze(['PICKUP', 'DELIVERY']);

module.exports = {
  ROLES,
  SELF_REGISTER_ROLES,
  CATEGORIES,
  CONDITIONS,
  URGENCY_SCORE,
  URGENCIES,
  DONATION_STATUS,
  NEED_STATUS,
  NEED_ACTIVE_STATUS,
  NEED_SOURCE,
  LEDGER_TYPES,
  LEDGER_REF_TYPES,
  ALLOCATION_STATUS,
  WEATHER_SOURCES,
  BUNDLE_STATUS,
  BUNDLE_PENDING_STATUS,
  BUNDLE_IN_TRANSIT_STATUS,
  VERIFICATION_TYPES,
};
