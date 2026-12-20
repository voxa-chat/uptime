import { addDays, hostnameOf, parseDateKey, round, utcDateKey } from './util.mjs';

function summaryFromBuckets(buckets) {
  let up = 0;
  let degraded = 0;
  let down = 0;
  let maintenance = 0;
  let total = 0;
  let msWeighted = 0;
  for (const bucket of buckets) {
    up += Number(bucket.up || 0);
    degraded += Number(bucket.degraded || 0);
    down += Number(bucket.down || 0);
    maintenance += Number(bucket.maintenance || 0);
    const count = Number(bucket.total || 0);
    total += count;
    msWeighted += Number(bucket.ms || 0) * count;
  }
  const eligible = total - maintenance;
  const uptime = total === 0 ? null : eligible > 0 ? ((up + degraded) / eligible) * 100 : 100;
  const averageResponseTime = total === 0 ? null : msWeighted / total;
  return { total, uptime, averageResponseTime };
}

function summarizeDaily(daily, startKey, endKey) {
  const buckets = [];
  for (const [key, bucket] of Object.entries(daily || {})) {
    if (key >= startKey && key <= endKey) buckets.push(bucket);
  }
  return summaryFromBuckets(buckets);
}

function summarizeChecks(checks, sinceMs) {
  const buckets = { up: 0, degraded: 0, down: 0, maintenance: 0, total: 0, msSum: 0 };
  for (const check of checks) {
    const time = new Date(check.t).getTime();
    if (!Number.isFinite(time) || time < sinceMs) continue;
    buckets.total += 1;
    if (check.s in buckets) buckets[check.s] += 1;
    buckets.msSum += Number(check.ms || 0);
  }
  const eligible = buckets.total - buckets.maintenance;
  const uptime = buckets.total === 0 ? null : eligible > 0 ? ((buckets.up + buckets.degraded) / eligible) * 100 : 100;
  return {
    total: buckets.total,
    uptime,
    averageResponseTime: buckets.total === 0 ? null : buckets.msSum / buckets.total,
  };
}

function roundOrNull(value, digits) {
  return value === null || value === undefined ? null : round(value, digits);
}

function summarizeSiteHistory(history, now) {
  const daily = history.daily || {};
  const checks = Array.isArray(history.checks) ? history.checks : [];
  const todayKey = utcDateKey(now);

  const days = Object.keys(daily)
    .sort()
    .map((date) => {
      const bucket = daily[date];
      const total = Number(bucket.total || 0);
      const maintenance = Number(bucket.maintenance || 0);
      const eligible = total - maintenance;
      const uptime = total === 0 ? 0 : eligible > 0 ? ((Number(bucket.up || 0) + Number(bucket.degraded || 0)) / eligible) * 100 : 100;
      let status = 'up';
      if (Number(bucket.down || 0) > 0) status = 'down';
      else if (Number(bucket.degraded || 0) > 0) status = 'degraded';
      else if (Number(bucket.maintenance || 0) > 0) status = 'maintenance';
      return {
        date,
        uptime: round(uptime, 3),
        ms: Number(bucket.ms || 0),
        total,
        ok: Number(bucket.up || 0) + Number(bucket.degraded || 0),
        eligible: Math.max(0, eligible),
        status,
      };
    });

  const windows = {
    d7: [utcDateKey(addDays(now, -6)), todayKey],
    d30: [utcDateKey(addDays(now, -29)), todayKey],
    d90: [utcDateKey(addDays(now, -89)), todayKey],
    all: ['0000-00-00', '9999-99-99'],
  };

  const h24Raw = summarizeChecks(checks, now.getTime() - 24 * 60 * 60 * 1000);
  const h24 =
    h24Raw.total > 0
      ? h24Raw
      : summarizeDaily(daily, todayKey, todayKey);

  const uptime = { h24: roundOrNull(h24.uptime, 3) };
  const avgResponseTime = { h24: roundOrNull(h24.averageResponseTime, 0) };
  for (const [key, [start, end]] of Object.entries(windows)) {
    const summary = summarizeDaily(daily, start, end);
    uptime[key] = roundOrNull(summary.uptime, 3);
    avgResponseTime[key] = roundOrNull(summary.averageResponseTime, 0);
  }

  const latest = checks.length ? checks[checks.length - 1] : null;
  const firstKey = days[0]?.date;
  const startTime = history.startTime || (firstKey ? parseDateKey(firstKey).toISOString() : null);

  return {
    days,
    checks,
    startTime,
    latest: latest
      ? {
          status: ['up', 'degraded', 'down', 'maintenance'].includes(latest.s) ? latest.s : 'unknown',
          code: Number(latest.c || 0),
          responseTime: Number(latest.ms || 0),
          lastUpdated: latest.t,
        }
      : null,
    uptime,
    avgResponseTime,
  };
}

export function appliesToSite(incident, slug) {
  return !incident.sites || incident.sites.length === 0 || incident.sites.includes(slug);
}

const ONLINE_SITE_STATUSES = new Set(['up', 'degraded', 'maintenance']);

// API publique légère, écrite dans dist/api/. Un booléen « online » permet de
// savoir si un serveur répond, sans avoir à interpréter les statuts détaillés.
export function buildPublicApi(status) {
  const sites = (status.sites || []).map((site) => ({
    id: site.slug,
    name: site.name,
    url: null,
    host: null,
    ip: null,
    comment: site.comment || '',
    group: site.group || null,
    status: site.status || 'unknown',
    online: ONLINE_SITE_STATUSES.has(site.status),
    httpCode: site.code ?? null,
    responseTimeMs: site.responseTime ?? null,
    lastCheckedAt: site.lastUpdated || null,
    uptime: {
      h24: site.uptime?.h24 ?? null,
      d7: site.uptime?.d7 ?? null,
      d30: site.uptime?.d30 ?? null,
      d90: site.uptime?.d90 ?? null,
      all: site.uptime?.all ?? null,
    },
  }));
  const overallStatus = status.overall?.status || 'unknown';
  const activeIncidents = (status.incidents || [])
    .filter((incident) => incident.state === 'open')
    .map((incident) => ({
      id: incident.id,
      title: incident.title,
      type: incident.type,
      sites: incident.sites || [],
      url: incident.url || null,
      createdAt: incident.createdAt,
    }));
  return {
    apiVersion: 1,
    generatedAt: status.generatedAt,
    updatedAt: status.meta?.lastUpdated || status.generatedAt,
    demo: Boolean(status.demo),
    overall: {
      status: overallStatus,
      online: overallStatus !== 'outage' && overallStatus !== 'unknown',
      activeIncidents: activeIncidents.length,
    },
    siteCount: sites.length,
    sites,
    activeIncidents,
  };
}

export function buildStatusData({ config, histories, incidents = [], repo = null, now = new Date(), demo = false }) {
  const siteSlugs = new Set(config.sites.map((site) => site.slug));
  const normalizedIncidents = (incidents || [])
    .map((incident) => ({
      id: String(incident.id),
      number: incident.number ? Number(incident.number) : null,
      title: String(incident.title || '').trim() || 'Incident',
      type: ['incident', 'outage', 'maintenance'].includes(incident.type) ? incident.type : 'incident',
      state: incident.state === 'open' ? 'open' : 'closed',
      sites: Array.isArray(incident.sites) ? incident.sites.filter((slug) => siteSlugs.has(slug)) : [],
      createdAt: incident.createdAt,
      updatedAt: incident.updatedAt || incident.createdAt,
      closedAt: incident.closedAt || null,
      url: incident.url || null,
      author: incident.author || null,
      auto: Boolean(incident.auto),
      updates: Array.isArray(incident.updates)
        ? incident.updates.map((update, index) => ({
            type: ['investigating', 'identified', 'monitoring', 'resolved', 'update'].includes(update.type)
              ? update.type
              : 'update',
            text: String(update.text || ''),
            createdAt: update.createdAt || incident.createdAt,
            author: update.author || null,
            order: index,
          }))
        : [],
    }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const activeIncidents = normalizedIncidents.filter((incident) => incident.state === 'open');

  const sites = config.sites.map((site) => {
    const history = histories?.[site.slug] || { daily: {}, checks: [] };
    const summary = summarizeSiteHistory(history, now);
    let status = summary.latest?.status || 'unknown';

    const relevant = activeIncidents.filter((incident) => appliesToSite(incident, site.slug));
    for (const incident of relevant) {
      if (incident.type === 'maintenance') {
        if (status === 'up' || status === 'unknown' || status === 'degraded') status = 'maintenance';
      } else if (incident.type === 'outage') {
        if (status !== 'maintenance') status = 'down';
      } else if (incident.type === 'incident') {
        if (status === 'up' || status === 'unknown') status = 'degraded';
      }
    }

    // L'IP, l'URL et le nom d'hôte ne sont jamais publiés dans le HTML ni l'API.
    return {
      slug: site.slug,
      name: site.name,
      url: '',
      host: null,
      ip: null,
      group: site.group,
      description: site.description,
      comment: site.comment || '',
      icon: site.icon,
      status,
      code: summary.latest?.code ?? null,
      responseTime: summary.latest?.responseTime ?? null,
      lastUpdated: summary.latest?.lastUpdated || null,
      startTime: summary.startTime,
      uptime: summary.uptime,
      avgResponseTime: summary.avgResponseTime,
      days: summary.days,
      checks: summary.checks,
    };
  });

  let overall = 'operational';
  if (sites.length === 0 || sites.every((site) => site.status === 'unknown')) {
    overall = 'unknown';
  }
  const activeOutage = activeIncidents.some((incident) => incident.type === 'outage');
  const activeIncident = activeIncidents.some((incident) => incident.type === 'incident');
  const activeMaintenance = activeIncidents.some((incident) => incident.type === 'maintenance');

  if (sites.some((site) => site.status === 'down') || activeOutage) overall = 'outage';
  else if (sites.some((site) => site.status === 'degraded') || activeIncident) overall = 'degraded';
  else if (sites.some((site) => site.status === 'maintenance') || activeMaintenance) overall = 'maintenance';
  else if (sites.every((site) => site.status === 'unknown')) overall = 'unknown';
  else overall = 'operational';

  const priority = { outage: 0, incident: 1, maintenance: 2 };
  const sortedActive = [...activeIncidents].sort(
    (a, b) => (priority[a.type] ?? 9) - (priority[b.type] ?? 9) || new Date(b.createdAt) - new Date(a.createdAt),
  );

  const lastUpdatedTimes = sites.map((site) => site.lastUpdated).filter(Boolean).sort();
  const lastUpdated = lastUpdatedTimes.length ? lastUpdatedTimes[lastUpdatedTimes.length - 1] : null;
  const startTimes = sites.map((site) => site.startTime).filter(Boolean).sort();
  const firstCheckAt = startTimes.length ? startTimes[0] : null;

  return {
    version: 1,
    generatedAt: now.toISOString(),
    demo: Boolean(demo),
    meta: {
      lastUpdated,
      firstCheckAt,
      siteCount: sites.length,
    },
    config: {
      name: config.website.name,
      description: config.website.description,
      website: config.website.website,
      language: config.language,
      theme: config.website.theme,
      accentColor: config.website.accentColor,
      logoUrl: config.website.logoUrl,
      logoHeight: config.website.logoHeight,
      showCalendar: config.website.showCalendar,
      showResponseTime: config.website.showResponseTime,
      checkIntervalMinutes: config.website.checkIntervalMinutes,
      repo,
    },
    overall: {
      status: overall,
      activeCount: sortedActive.length,
      activeIncidentIds: sortedActive.map((incident) => incident.id),
      primaryIncidentId: sortedActive[0]?.id || null,
    },
    sites,
    incidents: normalizedIncidents,
  };
}
