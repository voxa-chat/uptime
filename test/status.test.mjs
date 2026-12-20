import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPublicApi, buildStatusData } from '../scripts/lib/status.mjs';
import { parseUpdate } from '../scripts/lib/github.mjs';
import { resolveRepo } from '../scripts/lib/config.mjs';

const now = new Date('2026-12-20T12:00:00.000Z');

function makeConfig(sites) {
  return {
    language: 'fr',
    sites: sites.map((site) => ({
      slug: site.slug,
      name: site.name,
      url: site.url,
      group: site.group || null,
      description: site.description || '',
      icon: site.icon || null,
    })),
    website: {
      name: 'Voxa',
      description: 'Test',
      website: null,
      language: 'fr',
      theme: 'auto',
      accentColor: null,
      logoUrl: null,
      logoHeight: 28,
      showCalendar: true,
      showResponseTime: true,
      checkIntervalMinutes: 5,
    },
    repo: null,
  };
}

test('buildStatusData calcule l’état, la disponibilité et les dates', () => {
  const config = makeConfig([
    { slug: 'site', name: 'Site', url: 'https://example.com' },
    { slug: 'api', name: 'API', url: 'https://api.example.com', group: 'Produit' },
  ]);
  const histories = {
    site: {
      startTime: '2026-12-19T00:00:00.000Z',
      daily: {
        '2026-12-19': { up: 288, total: 288, ms: 120 },
        '2026-12-20': { up: 143, total: 144, degraded: 0, down: 1, ms: 150 },
      },
      checks: [
        { t: '2026-12-20T11:55:00.000Z', s: 'up', c: 200, ms: 130 },
        { t: '2026-12-20T12:00:00.000Z', s: 'up', c: 200, ms: 140 },
      ],
    },
    api: {
      startTime: '2026-12-20T11:55:00.000Z',
      daily: {
        '2026-12-20': { up: 1, down: 1, total: 2, ms: 500 },
      },
      checks: [
        { t: '2026-12-20T11:55:00.000Z', s: 'up', c: 200, ms: 100 },
        { t: '2026-12-20T12:00:00.000Z', s: 'down', c: 0, ms: 0 },
      ],
    },
  };

  const status = buildStatusData({ config, histories, incidents: [], now });
  assert.equal(status.generatedAt, '2026-12-20T12:00:00.000Z');
  assert.equal(status.meta.siteCount, 2);
  assert.equal(status.sites[0].status, 'up');
  assert.equal(status.sites[0].uptime.d7, 99.769);
  assert.equal(status.sites[0].days[1].ok, 143);
  assert.equal(status.sites[0].days[1].eligible, 144);
  assert.equal(status.sites[1].status, 'down');
  assert.equal(status.sites[1].uptime.d7, 50);
  assert.equal(status.overall.status, 'outage');
  assert.equal(status.demo, false);

  const api = buildPublicApi(status);
  assert.equal(api.apiVersion, 1);
  assert.equal(api.generatedAt, '2026-12-20T12:00:00.000Z');
  assert.equal(api.updatedAt, '2026-12-20T12:00:00.000Z');
  assert.equal(api.siteCount, 2);
  assert.equal(api.overall.online, false);
  assert.equal(api.sites[0].online, true);
  assert.equal(api.sites[1].online, false);
  assert.equal(api.sites[1].lastCheckedAt, '2026-12-20T12:00:00.000Z');
  assert.equal(api.sites[1].httpCode, 0);
  assert.equal(api.activeIncidents.length, 0);
});

test('buildStatusData applique les incidents actifs et expose l’API', () => {
  const config = makeConfig([{ slug: 'api', name: 'API', url: 'https://api.example.com' }]);
  const histories = {
    api: {
      startTime: '2026-12-20T11:55:00.000Z',
      daily: { '2026-12-20': { up: 2, total: 2, ms: 100 } },
      checks: [{ t: '2026-12-20T12:00:00.000Z', s: 'up', c: 200, ms: 100 }],
    },
  };
  const incidents = [
    {
      id: 'gh-1',
      number: 1,
      title: 'Maintenance planifiée',
      type: 'maintenance',
      state: 'open',
      sites: ['api'],
      createdAt: '2026-12-20T10:00:00.000Z',
      updatedAt: '2026-12-20T10:00:00.000Z',
      updates: [],
    },
    {
      id: 'gh-2',
      number: 2,
      title: 'Incident déjà résolu',
      type: 'outage',
      state: 'closed',
      sites: [],
      createdAt: '2026-12-18T10:00:00.000Z',
      closedAt: '2026-12-18T11:00:00.000Z',
      updates: [],
    },
  ];

  const status = buildStatusData({ config, histories, incidents, now });
  assert.equal(status.sites[0].status, 'maintenance');
  assert.equal(status.overall.status, 'maintenance');
  assert.deepEqual(status.overall.activeIncidentIds, ['gh-1']);

  const api = buildPublicApi(status);
  assert.equal(api.overall.status, 'maintenance');
  assert.equal(api.overall.online, true);
  assert.equal(api.overall.activeIncidents, 1);
  assert.equal(api.sites[0].status, 'maintenance');
  assert.equal(api.sites[0].online, true);
  assert.equal(api.activeIncidents[0].id, 'gh-1');
  assert.equal(api.activeIncidents[0].sites[0], 'api');
});

test('buildPublicApi gère un service jamais vérifié', () => {
  const config = makeConfig([{ slug: 'new', name: 'Nouveau', url: 'https://new.example.com' }]);
  const status = buildStatusData({ config, histories: { new: { daily: {}, checks: [] } }, incidents: [], now });
  assert.equal(status.sites[0].status, 'unknown');
  assert.equal(status.overall.status, 'unknown');
  const api = buildPublicApi(status);
  assert.equal(api.overall.online, false);
  assert.equal(api.sites[0].online, false);
  assert.equal(api.sites[0].lastCheckedAt, null);
  assert.equal(api.generatedAt, now.toISOString());
});

test('parseUpdate reconnaît les préfixes français et anglais', () => {
  assert.deepEqual(parseUpdate('[Investigating] Nous cherchons la cause.'), {
    type: 'investigating',
    text: 'Nous cherchons la cause.',
  });
  assert.deepEqual(parseUpdate('[Résolu] Tout est rétabli.'), { type: 'resolved', text: 'Tout est rétabli.' });
  assert.deepEqual(parseUpdate('[Sous surveillance] Retour progressif.'), {
    type: 'monitoring',
    text: 'Retour progressif.',
  });
  assert.deepEqual(parseUpdate('[Update] <!-- voxa-status:site=api --> Nouvelle info.'), {
    type: 'update',
    text: 'Nouvelle info.',
  });
  assert.deepEqual(parseUpdate('Texte libre sans préfixe.'), { type: 'update', text: 'Texte libre sans préfixe.' });
});

test('resolveRepo ignore les valeurs d’exemple et lit GITHUB_REPOSITORY', () => {
  const placeholder = { owner: 'your-github-username', repo: 'voxa-status' };
  assert.equal(resolveRepo(placeholder, {}), null);
  assert.equal(resolveRepo(placeholder, { GITHUB_REPOSITORY: 'alice/mon-status' })?.url, 'https://github.com/alice/mon-status');
  assert.equal(resolveRepo({ owner: 'alice', repo: 'mon-status' }, {})?.name, 'mon-status');
});
