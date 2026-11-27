// All dates are stored as 'YYYY-MM-DD' strings (local calendar dates, no time zone).

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const pad = (n) => String(n).padStart(2, '0');

export function toISO(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseISO(iso) {
  if (!iso) return null;
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO() {
  return toISO(new Date());
}

export function addDays(iso, n) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISO(d);
}

export function diffDays(a, b) {
  // days from a to b
  return Math.round((parseISO(b) - parseISO(a)) / 86400000);
}

export function fmt(iso, withYear = true) {
  if (!iso) return '—';
  const d = parseISO(iso);
  return `${pad(d.getDate())} ${MONTHS[d.getMonth()]}${withYear ? ' ' + d.getFullYear() : ''}`;
}

export function fmtLong(iso) {
  if (!iso) return '—';
  const d = parseISO(iso);
  return `${DAYS[d.getDay()]}, ${fmt(iso)}`;
}

export function maxISO(...xs) {
  const v = xs.filter(Boolean).sort();
  return v.length ? v[v.length - 1] : null;
}

export function minISO(...xs) {
  const v = xs.filter(Boolean).sort();
  return v.length ? v[0] : null;
}

export function startOfWeek(iso) {
  const d = parseISO(iso);
  const day = (d.getDay() + 6) % 7; // Monday = 0
  d.setDate(d.getDate() - day);
  return toISO(d);
}

export function startOfMonth(iso) {
  return iso.slice(0, 8) + '01';
}

export function endOfMonth(iso) {
  const d = parseISO(iso);
  return toISO(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

export function isValidISO(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function nowStamp() {
  const d = new Date();
  return `${toISO(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
