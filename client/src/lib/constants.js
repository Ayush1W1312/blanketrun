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
