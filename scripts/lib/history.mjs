import fs from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { addDays, eachDay, parseDateKey, utcDateKey } from './util.mjs';

export const MAX_RAW_CHECKS = 2016; // 7 days at one check every 5 minutes
export const MAX_DAILY_DAYS = 400;

export function emptyHistory(slug) {
  return { slug, startTime: null, daily: {}, checks: [] };
}

function normalizeHistory(raw, slug) {
  if (!raw || typeof raw !== 'object') return emptyHistory(slug);
  const daily = raw.daily && typeof raw.daily === 'object' ? raw.daily : {};
  const checks = Array.isArray(raw.checks)
    ? raw.checks.filter((check) => check && check.t && ['up', 'degraded', 'down', 'maintenance'].includes(check.s))
    : [];
  return {
    slug,
    startTime: raw.startTime || checks[0]?.t || null,
    daily,
    checks: checks.slice(-MAX_RAW_CHECKS),
  };
}

export async function loadHistory(root, slug) {
  const file = path.join(root, 'data', 'history', `${slug}.json`);
  try {
    const raw = JSON.parse(await fs.readFile(file, 'utf8'));
    return normalizeHistory(raw, slug);
  } catch (error) {
    if (error.code === 'ENOENT') return emptyHistory(slug);
    throw new Error(`Historique illisible (${file}) : ${error.message}`);
  }
}

export async function loadAllHistories(root, sites) {
  const entries = await Promise.all(sites.map(async (site) => [site.slug, await loadHistory(root, site.slug)]));
  return Object.fromEntries(entries);
}

export function appendCheck(history, check, now = new Date(check.checkedAt)) {
  const bucketKey = utcDateKey(check.checkedAt);
  const next = {
    slug: history.slug,
    startTime: history.startTime || check.checkedAt,
    daily: { ...history.daily },
    checks: [...history.checks],
  };

  next.checks.push({
    t: check.checkedAt,
    s: check.status,
    c: check.code,
    ms: check.responseTime,
  });
  if (next.checks.length > MAX_RAW_CHECKS) {
    next.checks = next.checks.slice(-MAX_RAW_CHECKS);
  }

  const bucket = next.daily[bucketKey]
    ? { ...next.daily[bucketKey] }
    : { up: 0, degraded: 0, down: 0, maintenance: 0, total: 0, ms: 0 };
  const field = ['up', 'degraded', 'down', 'maintenance'].includes(check.status) ? check.status : 'down';
  bucket.ms = Math.round((Number(bucket.ms || 0) * Number(bucket.total || 0) + check.responseTime) / (Number(bucket.total || 0) + 1));
  bucket.total = Number(bucket.total || 0) + 1;
  bucket[field] = Number(bucket[field] || 0) + 1;
  next.daily[bucketKey] = bucket;

  const cutoff = utcDateKey(addDays(parseDateKey(utcDateKey(now)), -(MAX_DAILY_DAYS - 1)));
  for (const key of Object.keys(next.daily)) {
    if (key < cutoff) delete next.daily[key];
  }
  return next;
}

export async function saveHistory(root, slug, history) {
  const dir = path.join(root, 'data', 'history');
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${slug}.json`);
  await fs.writeFile(file, `${JSON.stringify(history)}\n`, 'utf8');
}

export async function writeSnapshot(root, site, check, history, config) {
  const dir = path.join(root, 'history');
  await fs.mkdir(dir, { recursive: true });
  const snapshot = {
    url: site.url,
    status: check.status,
    code: check.code,
    responseTime: check.responseTime,
    lastUpdated: check.checkedAt,
    startTime: history.startTime || check.checkedAt,
    generator: `Voxa Status <https://github.com/${config.owner || 'voxa'}/${config.repo || 'status'}>`,
  };
  await fs.writeFile(path.join(dir, `${site.slug}.yml`), YAML.stringify(snapshot), 'utf8');
}

export function listDaysInWindow(endKey, range, offset = 0) {
  const end = addDays(parseDateKey(endKey), -offset * range);
  const start = addDays(end, -(range - 1));
  return { startKey: utcDateKey(start), endKey: utcDateKey(end), days: eachDay(utcDateKey(start), utcDateKey(end)) };
}
