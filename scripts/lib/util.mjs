export function slugify(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'site';
}

export function utcDateKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

export function parseDateKey(key) {
  const [year, month, day] = String(key).split('-').map(Number);
  return new Date(Date.UTC(year, (month || 1) - 1, day || 1));
}

export function addDays(date, amount) {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + amount);
  return next;
}

export function eachDay(startKey, endKey) {
  const days = [];
  const end = parseDateKey(endKey).getTime();
  let cursor = parseDateKey(startKey);
  let guard = 0;
  while (cursor.getTime() <= end && guard < 800) {
    days.push(utcDateKey(cursor));
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return days;
}

export function round(value, digits = 0) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  const factor = 10 ** digits;
  return Math.round(Number(value) * factor) / factor;
}

export function isHttpUrl(value) {
  try {
    const url = new URL(String(value));
    return url.protocol === 'http:' || url.protocol === 'https:';
  } catch {
    return false;
  }
}

export function safeColor(value) {
  return /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(String(value || '').trim())
    ? String(value).trim()
    : null;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function hostnameOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return String(url || '');
  }
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function log(scope, message) {
  console.log(`[${scope}] ${message}`);
}

export function warn(scope, message) {
  console.warn(`[${scope}] ${message}`);
}
