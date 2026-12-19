// Shared enums and formatting (mirror of server/src/shared/utils/constants.js).
export const CATEGORIES = ['BLANKET', 'JACKET', 'SWEATER', 'CAP_GLOVES'];
export const CATEGORY_LABEL = { BLANKET: 'Blankets', JACKET: 'Jackets', SWEATER: 'Sweaters', CAP_GLOVES: 'Caps & gloves' };
export const CATEGORY_OPTIONS = CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }));

export const CONDITIONS = ['NEW', 'GOOD', 'USABLE'];
export const CONDITION_OPTIONS = [
  { value: 'NEW', label: 'New' },
  { value: 'GOOD', label: 'Good' },
  { value: 'USABLE', label: 'Usable' },
];

export const URGENCIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];
export const URGENCY_OPTIONS = [
  { value: 'LOW', label: 'Low' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'HIGH', label: 'High' },
  { value: 'CRITICAL', label: 'Critical' },
];

export const DEFAULT_MAP_CENTER = { lat: 28.6139, lng: 77.209 }; // New Delhi

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '-');
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '-');

export const sumItems = (items = []) => items.reduce((s, i) => s + i.quantity, 0);
export const itemsSummary = (items = []) => items.map((i) => `${i.quantity} ${CATEGORY_LABEL[i.category].toLowerCase()}`).join(', ');

/** Turns a VALIDATION_ERROR into { field: message }. */
export const fieldErrors = (err) =>
  err?.code === 'VALIDATION_ERROR' && Array.isArray(err.details) ? Object.fromEntries(err.details.map((d) => [d.path, d.message])) : {};

// Direct offers to NGOs (GiveLoop flow).
export const OFFER_STATUS_LABEL = {
  PENDING: 'Waiting for NGO',
  ACCEPTED: 'Accepted',
  PICKUP_SCHEDULED: 'Pickup scheduled',
  COLLECTOR_ASSIGNED: 'Collector assigned',
  COLLECTED: 'Collected',
  COMPLETED: 'Completed',
  ACTION_REQUIRED: 'Action required',
  REJECTED: 'Declined',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
};
// After this many unsuccessful pickups the donor decides (mirror of MAX_FAILED_PICKUPS on the server).
export const MAX_FAILED_PICKUPS = 3;
/** Label for an offer status that also reflects why a decision is needed. */
export const offerStatusLabel = (o) => (o.status === 'ACTION_REQUIRED' && o.actionReason === 'FAILED_PICKUPS' ? 'Pickup delayed · action required' : OFFER_STATUS_LABEL[o.status]);
export const needsUrgentDecision = (o) => o.status === 'ACTION_REQUIRED' && (o.actionReason === 'FAILED_PICKUPS' || (o.failedPickupAttempts || 0) >= MAX_FAILED_PICKUPS);
export const OFFER_OPEN_STATUS = ['PENDING', 'ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTOR_ASSIGNED', 'COLLECTED', 'ACTION_REQUIRED'];
export const OFFER_CANCELLABLE_STATUS = ['PENDING', 'ACCEPTED', 'PICKUP_SCHEDULED', 'COLLECTOR_ASSIGNED', 'ACTION_REQUIRED'];

export const AVAILABILITY_OPTIONS = [
  { value: 'ACCEPTING', label: 'Accepting donations' },
  { value: 'PAUSED', label: 'Temporarily paused' },
  { value: 'NOT_ACCEPTING', label: 'Not accepting' },
];
export const AVAILABILITY_LABEL = Object.fromEntries(AVAILABILITY_OPTIONS.map((o) => [o.value, o.label]));

export const ORGANIZATION_TYPE_OPTIONS = [
  { value: 'NGO', label: 'NGO' },
  { value: 'TRUST', label: 'Trust' },
  { value: 'SOCIETY', label: 'Society' },
  { value: 'SECTION_8_COMPANY', label: 'Section 8 company' },
  { value: 'SHELTER_HOME', label: 'Shelter home' },
  { value: 'OTHER', label: 'Other' },
];
export const UNIT_OPTIONS = [
  { value: 'pieces', label: 'Pieces' },
  { value: 'pairs', label: 'Pairs' },
  { value: 'sets', label: 'Sets' },
];
export const RADIUS_OPTIONS = [5, 10, 25, 50].map((r) => ({ value: String(r), label: `${r} km` }));
export const CONDITION_LABEL = { NEW: 'New', GOOD: 'Good', USABLE: 'Usable' };

export const DISPUTE_REASON_OPTIONS = [
  { value: 'QUANTITY_MISMATCH', label: 'Quantity is wrong' },
  { value: 'NOT_COLLECTED', label: 'Items were not collected / not brought' },
  { value: 'ITEMS_NOT_AS_DESCRIBED', label: 'Items not as described' },
  { value: 'MISCONDUCT', label: 'Rude or unsafe behaviour' },
  { value: 'OTHER', label: 'Something else' },
];
export const DISPUTE_REASON_LABEL = Object.fromEntries(DISPUTE_REASON_OPTIONS.map((o) => [o.value, o.label]));
export const DOCUMENT_KIND_OPTIONS = [
  { value: 'REGISTRATION', label: 'Registration certificate' },
  { value: 'ADDRESS_PROOF', label: 'Address proof' },
  { value: 'TAX_EXEMPTION', label: 'Tax exemption (12A / 80G)' },
  { value: 'ID_OF_REPRESENTATIVE', label: 'ID of representative' },
  { value: 'OTHER', label: 'Other' },
];
export const DOCUMENT_KIND_LABEL = Object.fromEntries(DOCUMENT_KIND_OPTIONS.map((o) => [o.value, o.label]));
