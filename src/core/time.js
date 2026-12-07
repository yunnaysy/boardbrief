const DAY = 24 * 60 * 60 * 1000;

/** Parse an ISO date or date-time; returns ms or null. */
export function toMs(value) {
  if (value == null || value === '') return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  const ms = Date.parse(value);
  return Number.isNaN(ms) ? null : ms;
}

/** Whole days from a to b (b - a), floored. */
export function daysBetween(a, b) {
  const x = toMs(a);
  const y = toMs(b);
  if (x == null || y == null) return null;
  return Math.floor((y - x) / DAY);
}

export function addDays(value, days) {
  const ms = toMs(value);
  if (ms == null) return null;
  return new Date(ms + days * DAY).toISOString();
}

/** "12 January 2027" in UTC, stable for letters and tests. */
export function formatDate(value) {
  const ms = toMs(value);
  if (ms == null) return '';
  const d = new Date(ms);
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  return `${d.getUTCDate()} ${months[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
