// Chart colours (validated with the dataviz palette validator, light surface).
// Colour follows the meaning everywhere: "on the way" (reserved) is always
// orange and "delivered" (distributed) is always aqua, in every chart.
// Orange and aqua are below 3:1 contrast on white, so every chart ships a
// table view (ChartCard) and text never uses series colours.
export const SERIES = {
  available: '#257de0',
  onTheWay: '#f47230',
  delivered: '#00b894',
  stillNeeded: '#6a4ce2',
};

export const AXIS = { tick: '#64748b', line: '#e2e8f0', grid: '#eef2f6', text: '#0f172a' };
export const SURFACE = '#ffffff';

export const fmtDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
export const shortShelter = (name = '') => name.replace(/^\[Seed\]\s*/, '').replace(/^Shelter (\w) - /, '$1 · ');
