import { addDays, parseDateKey, utcDateKey } from './util.mjs';
import { buildStatusData } from './status.mjs';
import { resolveRepo } from './config.mjs';

function mulberry32(seed) {
  let state = seed >>> 0;
  return function next() {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const PROFILES = [
  { ms: 122, phase: 0.4 },
  { ms: 168, phase: 1.2 },
  { ms: 94, phase: 2.1 },
  { ms: 136, phase: 0.8 },
  { ms: 46, phase: 2.9 },
];

const RAW_DAYS = 180;
const RAW_CHECKS = 2016;

function atUtc(now, daysAgo, hour, minute = 0) {
  const day = addDays(parseDateKey(utcDateKey(now)), -daysAgo);
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), hour, minute, 0, 0));
}

function incidentPlan(slugs) {
  const s = (index) => slugs[index];

  const plan = [
    {
      number: 48,
      daysAgo: 4,
      hour: 14,
      minute: 5,
      duration: 77,
      type: 'incident',
      siteIndexes: [1],
      title: { fr: 'Latence élevée sur l’API', en: 'Elevated API latency' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'Nous enquêtons sur une hausse du temps de réponse de l’API publique. Les requêtes restent traitées, mais certaines dépassent deux secondes.',
          en: 'We are investigating an increase in public API response times. Requests are still being served, but some take more than two seconds.',
        },
        {
          after: 14,
          type: 'identified',
          fr: 'Le ralentissement provient d’un pool de connexions saturé après le déploiement de 14 h. Nous avons isolé le composant responsable.',
          en: 'The slowdown comes from a connection pool saturated after the 2 pm deployment. We have isolated the component responsible.',
        },
        {
          after: 37,
          type: 'monitoring',
          fr: 'Un correctif est en cours de déploiement. Les temps de réponse reviennent progressivement à la normale.',
          en: 'A fix is being rolled out. Response times are gradually returning to normal.',
        },
        {
          after: 77,
          type: 'resolved',
          fr: 'Le pool de connexions a été redimensionné. La latence est stable depuis 30 minutes et l’incident est résolu.',
          en: 'The connection pool has been resized. Latency has been stable for 30 minutes and the incident is resolved.',
        },
      ],
    },
    {
      number: 44,
      daysAgo: 11,
      hour: 9,
      minute: 12,
      duration: 54,
      type: 'outage',
      siteIndexes: [4],
      title: { fr: 'Coupure du CDN en Europe de l’Ouest', en: 'CDN outage in Western Europe' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'Le CDN ne répond plus depuis plusieurs points de présence en Europe de l’Ouest. Les assets statiques peuvent ne pas se charger.',
          en: 'The CDN is not responding from several points of presence in Western Europe. Static assets may fail to load.',
        },
        {
          after: 11,
          type: 'identified',
          fr: 'Un changement de configuration réseau a rendu un sous-ensemble de nœuds injoignable. Le trafic est redirigé vers les nœuds sains.',
          en: 'A network configuration change made a subset of nodes unreachable. Traffic is being routed to healthy nodes.',
        },
        {
          after: 54,
          type: 'resolved',
          fr: 'La configuration a été rétablie sur tous les points de présence. Les temps de chargement sont normaux.',
          en: 'Configuration has been restored across all points of presence. Load times are back to normal.',
        },
      ],
    },
    {
      number: 39,
      daysAgo: 21,
      hour: 1,
      minute: 0,
      duration: 90,
      type: 'maintenance',
      siteIndexes: [1, 2],
      title: { fr: 'Maintenance planifiée des bases de données', en: 'Scheduled database maintenance' },
      updates: [
        {
          after: 0,
          type: 'update',
          fr: 'Une maintenance planifiée est en cours sur les bases de données. Le service reste disponible, avec un risque de ralentissement ponctuel.',
          en: 'Scheduled maintenance is underway on our databases. The service remains available, with a risk of brief slowdowns.',
        },
        {
          after: 90,
          type: 'resolved',
          fr: 'La migration est terminée et les vérifications de santé sont au vert. Aucun impact client n’a été constaté.',
          en: 'The migration is complete and health checks are green. No customer impact was observed.',
        },
      ],
    },
    {
      number: 33,
      daysAgo: 34,
      hour: 16,
      minute: 40,
      duration: 25,
      type: 'incident',
      siteIndexes: [0],
      title: { fr: 'Images produit lentes à charger', en: 'Slow product images' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'Certaines images du catalogue se chargent lentement. Le reste du site fonctionne normalement.',
          en: 'Some catalog images are loading slowly. The rest of the site is working normally.',
        },
        {
          after: 25,
          type: 'resolved',
          fr: 'Le cache d’images a été reconstruit. Les pages se chargent de nouveau en moins d’une seconde.',
          en: 'The image cache has been rebuilt. Pages load in under a second again.',
        },
      ],
    },
    {
      number: 27,
      daysAgo: 49,
      hour: 11,
      minute: 20,
      duration: 88,
      type: 'outage',
      siteIndexes: [1, 2],
      title: { fr: 'Erreurs 503 sur l’API et le tableau de bord', en: '503 errors on API and dashboard' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'L’API et le tableau de bord renvoient des erreurs 503 pour une partie des utilisateurs. Nous enquêtons en priorité.',
          en: 'The API and dashboard are returning 503 errors for some users. We are investigating with top priority.',
        },
        {
          after: 16,
          type: 'identified',
          fr: 'Une instance de base de données a atteint sa limite de connexions. Les lectures sont basculées vers le réplica.',
          en: 'A database instance reached its connection limit. Reads are being shifted to the replica.',
        },
        {
          after: 52,
          type: 'monitoring',
          fr: 'Les instances ont été redémarrées et le trafic est de nouveau accepté. Nous surveillons la stabilité.',
          en: 'Instances have been restarted and traffic is being accepted again. We are monitoring stability.',
        },
        {
          after: 88,
          type: 'resolved',
          fr: 'Le service est stable depuis 30 minutes. Les limites de connexions ont été relevées et l’incident est clôturé.',
          en: 'The service has been stable for 30 minutes. Connection limits were raised and the incident is closed.',
        },
      ],
    },
    {
      number: 22,
      daysAgo: 63,
      hour: 10,
      minute: 15,
      duration: 27,
      type: 'incident',
      siteIndexes: [3],
      title: { fr: 'Recherche indisponible dans la documentation', en: 'Search unavailable in documentation' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'Le moteur de recherche de la documentation ne renvoie plus de résultats. Les guides restent accessibles par navigation.',
          en: 'The documentation search engine is returning no results. Guides remain accessible through navigation.',
        },
        {
          after: 27,
          type: 'resolved',
          fr: 'L’index de recherche a été reconstruit. Les résultats sont de nouveau disponibles.',
          en: 'The search index has been rebuilt. Results are available again.',
        },
      ],
    },
    {
      number: 17,
      daysAgo: 78,
      hour: 0,
      minute: 30,
      duration: 45,
      type: 'maintenance',
      siteIndexes: [0, 4],
      title: { fr: 'Mise à jour des certificats TLS', en: 'TLS certificate renewal' },
      updates: [
        {
          after: 0,
          type: 'update',
          fr: 'Les certificats TLS du site et du CDN sont en cours de renouvellement. Aucune interruption n’est attendue.',
          en: 'TLS certificates for the website and CDN are being renewed. No interruption is expected.',
        },
        {
          after: 45,
          type: 'resolved',
          fr: 'Les nouveaux certificats sont déployés et valides sur l’ensemble des points de présence.',
          en: 'The new certificates are deployed and valid across all points of presence.',
        },
      ],
    },
    {
      number: 12,
      daysAgo: 96,
      hour: 18,
      minute: 2,
      duration: 38,
      type: 'incident',
      siteIndexes: [1],
      title: { fr: 'Webhooks retardés', en: 'Delayed webhooks' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'La livraison des webhooks accuse un retard de 10 à 15 minutes. Les événements sont conservés et seront tous délivrés.',
          en: 'Webhook delivery is delayed by 10 to 15 minutes. Events are retained and will all be delivered.',
        },
        {
          after: 38,
          type: 'resolved',
          fr: 'La file d’attente est résorbée et les webhooks sont délivrés en temps réel.',
          en: 'The backlog is cleared and webhooks are being delivered in real time.',
        },
      ],
    },
    {
      number: 8,
      daysAgo: 125,
      hour: 2,
      minute: 0,
      duration: 60,
      type: 'maintenance',
      siteIndexes: [2],
      title: { fr: 'Migration de la base analytique', en: 'Analytics database migration' },
      updates: [
        {
          after: 0,
          type: 'update',
          fr: 'La base analytique du tableau de bord est migrée vers un nouveau serveur. Les statistiques peuvent être retardées de quelques minutes.',
          en: 'The dashboard analytics database is being migrated to a new server. Statistics may be delayed by a few minutes.',
        },
        {
          after: 60,
          type: 'resolved',
          fr: 'La migration est terminée. Les statistiques sont à jour et le tableau de bord est pleinement opérationnel.',
          en: 'The migration is complete. Statistics are up to date and the dashboard is fully operational.',
        },
      ],
    },
    {
      number: 4,
      daysAgo: 154,
      hour: 8,
      minute: 45,
      duration: 45,
      type: 'incident',
      siteIndexes: [0, 1],
      title: { fr: 'Ralentissement du site vitrine', en: 'Storefront slowdown' },
      updates: [
        {
          after: 0,
          type: 'investigating',
          fr: 'Le site vitrine et les appels de tarification répondent lentement. Nous cherchons l’origine du ralentissement.',
          en: 'The storefront and pricing calls are responding slowly. We are looking for the source of the slowdown.',
        },
        {
          after: 12,
          type: 'identified',
          fr: 'Une requête de recherche coûteuse sature le serveur de rendu. Elle a été temporairement désactivée.',
          en: 'An expensive search query is saturating the rendering server. It has been temporarily disabled.',
        },
        {
          after: 45,
          type: 'resolved',
          fr: 'La requête a été optimisée et réactivée. Les temps de réponse sont revenus à la normale.',
          en: 'The query has been optimized and re-enabled. Response times are back to normal.',
        },
      ],
    },
  ];

  // Keep only incidents whose affected services exist in the current config.
  return plan.map((item) => ({ ...item, sites: item.siteIndexes.map(s).filter(Boolean) }));
}

function buildIncidents(config, sites, now) {
  const plan = incidentPlan(sites.map((site) => site.slug));
  const lang = config.language === 'en' ? 'en' : 'fr';
  return plan.map((item) => {
    const started = atUtc(now, item.daysAgo, item.hour, item.minute);
    const updates = item.updates.map((update) => ({
      type: update.type,
      text: update[lang],
      createdAt: new Date(started.getTime() + update.after * 60 * 1000).toISOString(),
      author: 'voxa-bot',
    }));
    const closedAt = new Date(started.getTime() + item.duration * 60 * 1000).toISOString();
    return {
      id: `demo-${item.number}`,
      number: item.number,
      title: item.title[lang],
      type: item.type,
      state: 'closed',
      sites: item.sites,
      createdAt: started.toISOString(),
      updatedAt: closedAt,
      closedAt,
      url: null,
      author: 'voxa-bot',
      auto: false,
      updates,
    };
  });
}

function impactPlan(slugs) {
  const raw = [
    { daysAgo: 4, siteIndex: 1, degraded: 5 },
    { daysAgo: 6, siteIndex: 3, degraded: 1 },
    { daysAgo: 11, siteIndex: 4, down: 11 },
    { daysAgo: 21, siteIndex: 1, maintenance: 288 },
    { daysAgo: 21, siteIndex: 2, maintenance: 288 },
    { daysAgo: 27, siteIndex: 1, degraded: 1 },
    { daysAgo: 34, siteIndex: 0, degraded: 2 },
    { daysAgo: 49, siteIndex: 1, down: 14 },
    { daysAgo: 49, siteIndex: 2, down: 8 },
    { daysAgo: 58, siteIndex: 1, degraded: 1 },
    { daysAgo: 63, siteIndex: 3, degraded: 3 },
    { daysAgo: 72, siteIndex: 0, degraded: 1 },
    { daysAgo: 78, siteIndex: 0, maintenance: 288 },
    { daysAgo: 78, siteIndex: 4, maintenance: 288 },
    { daysAgo: 96, siteIndex: 1, degraded: 4 },
    { daysAgo: 112, siteIndex: 3, degraded: 1 },
    { daysAgo: 125, siteIndex: 2, maintenance: 288 },
    { daysAgo: 154, siteIndex: 0, degraded: 4 },
    { daysAgo: 154, siteIndex: 1, degraded: 4 },
  ];
  const map = new Map();
  for (const item of raw) {
    const slug = slugs[item.siteIndex];
    if (!slug) continue;
    const key = `${slug}|${item.daysAgo}`;
    const current = map.get(key) || { degraded: 0, down: 0, maintenance: 0 };
    current.degraded += item.degraded || 0;
    current.down += item.down || 0;
    current.maintenance += item.maintenance || 0;
    map.set(key, current);
  }
  return map;
}

function buildHistories(config, sites, now) {
  const rng = mulberry32(0x5eed1a2b);
  const slugs = sites.map((site) => site.slug);
  const impacts = impactPlan(slugs);
  const rawEnd = new Date(Math.floor(now.getTime() / 300000) * 300000);
  const rawStart = new Date(rawEnd.getTime() - (RAW_CHECKS - 1) * 300000);
  const incidentAStart = atUtc(now, 4, 14, 5).getTime();
  const incidentAEnd = incidentAStart + 25 * 60 * 1000;
  const todayKey = utcDateKey(now);
  const histories = {};

  sites.forEach((site, siteIndex) => {
    const profile = PROFILES[siteIndex % PROFILES.length];
    const daily = {};
    const checks = [];

    for (let i = 0; i < RAW_CHECKS; i += 1) {
      const time = new Date(rawStart.getTime() + i * 300000);
      const hour = time.getUTCHours() + time.getUTCMinutes() / 60;
      const diurnal = 1 + 0.14 * Math.sin(((hour - 9) / 24) * Math.PI * 2 + profile.phase);
      const jitter = 0.9 + rng() * 0.2;
      let ms = Math.max(12, Math.round(profile.ms * diurnal * jitter));
      let status = 'up';
      if (siteIndex === 1 && time.getTime() >= incidentAStart && time.getTime() < incidentAEnd) {
        status = 'degraded';
        ms = Math.round(1850 + rng() * 850);
      }
      checks.push({ t: time.toISOString(), s: status, c: 200, ms });
    }

    const todayChecks = checks.filter((check) => check.t.startsWith(todayKey));
    const todayMs = todayChecks.length
      ? Math.round(todayChecks.reduce((sum, check) => sum + check.ms, 0) / todayChecks.length)
      : profile.ms;
    const todayDegraded = todayChecks.filter((check) => check.s === 'degraded').length;
    daily[todayKey] = {
      up: Math.max(0, todayChecks.length - todayDegraded),
      degraded: todayDegraded,
      down: 0,
      maintenance: 0,
      total: Math.max(1, todayChecks.length),
      ms: todayMs,
    };

    for (let offset = RAW_DAYS - 1; offset >= 1; offset -= 1) {
      const day = addDays(parseDateKey(todayKey), -offset);
      const key = utcDateKey(day);
      const weekend = [0, 6].includes(day.getUTCDay());
      const factor = (weekend ? 0.9 : 1) * (0.94 + rng() * 0.12);
      const impact = impacts.get(`${site.slug}|${offset}`) || { degraded: 0, down: 0, maintenance: 0 };
      let up = 288;
      let degraded = 0;
      let down = 0;
      let maintenance = 0;
      let ms = Math.max(12, Math.round(profile.ms * factor));

      if (impact.maintenance > 0) {
        up = 0;
        maintenance = 288;
        ms = Math.round(ms * 1.04);
      } else {
        down = Math.min(288, impact.down);
        degraded = Math.min(288 - down, impact.degraded);
        up = 288 - down - degraded;
        if (down > 0) ms = Math.round(ms * 1.28);
        else if (degraded > 0) ms = Math.round(ms * 1.18);
      }

      daily[key] = { up, degraded, down, maintenance, total: 288, ms };
    }

    histories[site.slug] = {
      slug: site.slug,
      startTime: parseDateKey(utcDateKey(addDays(parseDateKey(todayKey), -(RAW_DAYS - 1)))).toISOString(),
      daily,
      checks,
    };
  });

  return histories;
}

export function buildDemoStatus(config, now = new Date()) {
  const histories = buildHistories(config, config.sites, now);
  const incidents = buildIncidents(config, config.sites, now);
  const repo = resolveRepo(config, {});
  return buildStatusData({ config, histories, incidents, repo, now, demo: true });
}
