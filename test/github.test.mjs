import test from 'node:test';
import assert from 'node:assert/strict';
import { collectIncidents, syncIssues } from '../scripts/lib/github.mjs';

function makeConfig() {
  return {
    language: 'fr',
    userAgent: 'voxa-status-test',
    assignees: [],
    skipDeleteIssues: true,
    labels: { incident: 'incident', maintenance: 'maintenance', outage: 'outage' },
    sites: [
      {
        slug: 'api',
        name: 'API',
        url: 'https://api.example.com',
        assignees: [],
        maxResponseTime: 2000,
      },
    ],
  };
}

function makeCtx() {
  return {
    owner: 'acme',
    name: 'status',
    token: 'fake-token',
    apiUrl: 'https://api.github.test',
    repoUrl: 'https://github.com/acme/status',
  };
}

function makeIssue(overrides) {
  return {
    number: 1,
    title: 'Incident',
    body: '',
    labels: ['incident'],
    state: 'open',
    created_at: '2026-12-20T10:00:00.000Z',
    updated_at: '2026-12-20T10:00:00.000Z',
    closed_at: null,
    html_url: 'https://github.com/acme/status/issues/1',
    user: { login: 'github-actions[bot]' },
    ...overrides,
  };
}

// Fausse API GitHub en mémoire : assez fidèle pour exercer syncIssues et collectIncidents.
function createGitHubMock(issues) {
  const requests = [];
  const comments = new Map();
  const state = { issues };
  let nextNumber = Math.max(0, ...issues.map((issue) => issue.number)) + 1;
  const json = (data, status = 200) =>
    new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const build = '/repos/acme/status';
  const find = (number) => state.issues.find((issue) => issue.number === Number(number));
  const serialize = (issue) => ({ ...issue, labels: issue.labels.map((name) => ({ name })) });

  const fetchMock = async (url, options = {}) => {
    const method = options.method || 'GET';
    const target = new URL(url);
    const path = target.pathname;
    const body = options.body ? JSON.parse(options.body) : null;
    requests.push({ method, path, search: target.search, body });

    if (method === 'POST' && path === `${build}/labels`) {
      return json({ name: body?.name }, 201);
    }

    if (method === 'GET' && path === `${build}/issues`) {
      const wantedState = target.searchParams.get('state') || 'open';
      const wantedLabel = (target.searchParams.get('labels') || '').toLowerCase();
      const list = state.issues.filter((issue) => {
        if (wantedState !== 'all' && issue.state !== wantedState) return false;
        if (wantedLabel && !issue.labels.some((label) => label.toLowerCase() === wantedLabel)) return false;
        return true;
      });
      return json(list.map(serialize));
    }

    if (method === 'POST' && path === `${build}/issues`) {
      const created = makeIssue({
        number: nextNumber++,
        title: body?.title || 'Incident',
        body: body?.body || '',
        labels: (body?.labels || []).map((name) => String(name)),
      });
      state.issues.push(created);
      return json(serialize(created), 201);
    }

    let match = path.match(/^\/repos\/acme\/status\/issues\/(\d+)\/comments$/);
    if (match) {
      const issue = find(match[1]);
      if (!issue) return json({ message: 'Not Found' }, 404);
      if (!comments.has(issue.number)) comments.set(issue.number, []);
      if (method === 'GET') return json(comments.get(issue.number));
      if (method === 'POST') {
        const comment = {
          body: body?.body || '',
          created_at: new Date().toISOString(),
          user: { login: 'github-actions[bot]' },
        };
        comments.get(issue.number).push(comment);
        return json(comment, 201);
      }
    }

    match = path.match(/^\/repos\/acme\/status\/issues\/(\d+)\/labels$/);
    if (match && method === 'POST') {
      const issue = find(match[1]);
      if (!issue) return json({ message: 'Not Found' }, 404);
      for (const label of body?.labels || []) {
        if (!issue.labels.includes(label)) issue.labels.push(label);
      }
      return json(issue.labels.map((name) => ({ name })));
    }

    match = path.match(/^\/repos\/acme\/status\/issues\/(\d+)\/labels\/(.+)$/);
    if (match && method === 'DELETE') {
      const issue = find(match[1]);
      if (!issue) return json({ message: 'Not Found' }, 404);
      const label = decodeURIComponent(match[2]);
      const index = issue.labels.indexOf(label);
      if (index < 0) return json({ message: 'Label does not exist' }, 404);
      issue.labels.splice(index, 1);
      return json(issue.labels.map((name) => ({ name })));
    }

    match = path.match(/^\/repos\/acme\/status\/issues\/(\d+)$/);
    if (match && method === 'PATCH') {
      const issue = find(match[1]);
      if (!issue) return json({ message: 'Not Found' }, 404);
      if (body?.title !== undefined) issue.title = body.title;
      if (body?.body !== undefined) issue.body = body.body;
      if (body?.state !== undefined) {
        issue.state = body.state;
        issue.closed_at = body.state === 'closed' ? new Date().toISOString() : null;
      }
      issue.updated_at = new Date().toISOString();
      return json(serialize(issue));
    }

    return json({ message: `Unhandled ${method} ${path}` }, 404);
  };

  return { fetchMock, requests, state, comments };
}

const autoBody = (severity, opened = '2026-12-20T10:00:00Z') =>
  `L’API ne répond pas correctement.\n\n---\n\n<!-- voxa-status:site=api;kind=auto;severity=${severity};opened=${opened} -->`;

test('syncIssues retire le libellé outage et le marqueur passe à degraded', async () => {
  const mock = createGitHubMock([
    makeIssue({
      number: 7,
      title: 'API indisponible',
      body: autoBody('outage'),
      labels: ['incident', 'outage', 'site:api'],
      html_url: 'https://github.com/acme/status/issues/7',
    }),
  ]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mock.fetchMock;
  try {
    const checks = new Map([
      ['api', { status: 'degraded', code: 200, responseTime: 4200, checkedAt: '2026-12-20T10:10:00.000Z' }],
    ]);
    const result = await syncIssues({ ctx: makeCtx(), config: makeConfig(), checks, previousIncidents: [] });

    assert.equal(result.managed, true);
    const issue = mock.state.issues[0];
    assert.equal(issue.labels.includes('outage'), false);
    assert.deepEqual(issue.labels, ['incident', 'site:api']);
    assert.match(issue.body, /severity=degraded/);
    assert.ok(
      mock.requests.some(
        (request) => request.method === 'DELETE' && request.path === '/repos/acme/status/issues/7/labels/outage',
      ),
    );
    assert.equal(mock.comments.get(7).filter((comment) => comment.body.startsWith('[Update]')).length, 1);
    assert.ok(mock.requests.some((request) => request.method === 'GET' && request.search.includes('labels=outage')));
    assert.equal(result.incidents.length, 1);
    assert.equal(result.incidents[0].type, 'incident');
    assert.equal(result.incidents[0].state, 'open');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('collectIncidents prend en compte une issue avec le seul libellé outage', async () => {
  const mock = createGitHubMock([
    makeIssue({ number: 3, title: 'Panne manuelle', body: 'Le serveur ne répond plus.', labels: ['outage'] }),
  ]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mock.fetchMock;
  try {
    const incidents = await collectIncidents(makeCtx(), makeConfig());
    assert.equal(incidents.length, 1);
    assert.equal(incidents[0].number, 3);
    assert.equal(incidents[0].type, 'outage');
    assert.equal(incidents[0].state, 'open');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('syncIssues clôture le ticket auto quand le service répond de nouveau', async () => {
  const mock = createGitHubMock([
    makeIssue({
      number: 9,
      title: 'API indisponible',
      body: autoBody('outage'),
      labels: ['incident', 'outage', 'site:api'],
      html_url: 'https://github.com/acme/status/issues/9',
    }),
  ]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = mock.fetchMock;
  try {
    const checks = new Map([
      ['api', { status: 'up', code: 200, responseTime: 120, checkedAt: '2026-12-20T10:15:00.000Z' }],
    ]);
    const result = await syncIssues({ ctx: makeCtx(), config: makeConfig(), checks, previousIncidents: [] });

    assert.equal(result.managed, true);
    const issue = mock.state.issues[0];
    assert.equal(issue.state, 'closed');
    const posted = mock.comments.get(9);
    assert.equal(posted.length, 1);
    assert.match(posted[0].body, /^\[Resolved\]/);
    assert.equal(result.incidents.length, 1);
    assert.equal(result.incidents[0].state, 'closed');
  } finally {
    globalThis.fetch = originalFetch;
  }
});
