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
