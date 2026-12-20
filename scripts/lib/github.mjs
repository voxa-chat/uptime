import { log, warn } from './util.mjs';
import { serverStrings } from './server-i18n.mjs';
import { resolveRepo } from './config.mjs';

export class GitHubError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
  }
}

export function getRepoContext(config, env = process.env) {
  let owner = '';
  let name = '';
  if (env.GITHUB_REPOSITORY && env.GITHUB_REPOSITORY.includes('/')) {
    [owner, name] = env.GITHUB_REPOSITORY.split('/');
  } else {
    const resolved = resolveRepo(config, {});
    if (resolved) ({ owner, name } = resolved);
  }
  if (!owner || !name) return null;
  const token = env.GITHUB_TOKEN || env.GH_PAT || null;
  const apiUrl = String(env.GITHUB_API_URL || 'https://api.github.com').replace(/\/+$/, '');
  const serverUrl = String(env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/+$/, '');
  return { owner, name, token, apiUrl, repoUrl: `${serverUrl}/${owner}/${name}` };
}

function parseMarker(body) {
  const match = String(body || '').match(/<!--\s*voxa-status:([\s\S]*?)-->/);
  if (!match) return {};
  const attrs = {};
  for (const part of match[1].split(/[;\s]+/)) {
    const index = part.indexOf('=');
    if (index > 0) attrs[part.slice(0, index).trim()] = part.slice(index + 1).trim();
  }
  return attrs;
}

function buildMarker(attrs) {
  const parts = Object.entries(attrs)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${key}=${String(value).replace(/[;\s>]/g, '-')}`);
  return `<!-- voxa-status:${parts.join(';')} -->`;
}

function stripMarker(body) {
  return String(body || '')
    .replace(/<!--\s*voxa-status:[\s\S]*?-->/g, '')
    .trim();
}

const TYPE_PREFIXES = [
  [/^(investigating|investigation|sous investigation|enqu[eê]te en cours)$/i, 'investigating'],
  [/^(identified|identifi[eé])$/i, 'identified'],
  [/^(monitoring|sous surveillance|surveillance)$/i, 'monitoring'],
  [/^(resolved|r[eé]solu|r[eé]solue|termin[eé]e?|completed)$/i, 'resolved'],
  [/^(update|mise [aà] jour|maintenance)$/i, 'update'],
];

export function parseUpdate(body) {
  let text = stripMarker(body).replace(/\r\n/g, '\n').trim();
  let type = 'update';
  const match = text.match(/^\[([^\]]+)\]\s*/);
  if (match) {
    const candidate = match[1].trim();
    for (const [pattern, canonical] of TYPE_PREFIXES) {
      if (pattern.test(candidate)) {
        type = canonical;
        text = text.slice(match[0].length).trim();
        break;
      }
    }
  }
  return { type, text };
}

function extractInitialText(body) {
  const clean = stripMarker(body).replace(/\r\n/g, '\n').trim();
  if (!clean) return '';
  const parts = clean.split(/\n\s*---\s*\n/);
  return (parts[0] || clean).trim();
}

function cleanTitle(title) {
  return String(title || '')
    .replace(/^\[(maintenance|incident|outage|panne)\]\s*/i, '')
    .trim() || 'Incident';
}

function parseIssue(issue, comments, config, validSlugs) {
  const labels = (issue.labels || []).map((label) => (typeof label === 'string' ? label : label.name || '').toLowerCase());
  const labelsSet = new Set(labels);
  const marker = parseMarker(issue.body);
  const cfgLabels = {
    incident: String(config.labels.incident || 'incident').toLowerCase(),
    maintenance: String(config.labels.maintenance || 'maintenance').toLowerCase(),
    outage: String(config.labels.outage || 'outage').toLowerCase(),
  };

  const isAuto = marker.kind === 'auto';
  const isMaintenance = labelsSet.has(cfgLabels.maintenance);
  // Pour un ticket automatique, le marqueur fait foi : un ancien libellé « outage »
  // ne doit pas garder un service en panne après une rétrogradation en « degraded ».
  const isOutage = isAuto && marker.severity ? marker.severity === 'outage' : labelsSet.has(cfgLabels.outage);
  const type = isMaintenance ? 'maintenance' : isOutage ? 'outage' : 'incident';

  const affected = new Set();
  if (marker.site) affected.add(marker.site);
  if (marker.sites) {
    for (const slug of marker.sites.split(',')) {
      if (slug.trim()) affected.add(slug.trim());
    }
  }
  for (const label of labels) {
    if (label.startsWith('site:')) affected.add(label.slice(5).trim());
  }
  let sites = [...affected].filter((slug) => validSlugs.has(slug));

  const updates = [];
  const initialText = extractInitialText(issue.body);
  updates.push({
    type: isMaintenance ? 'update' : 'investigating',
    text: initialText,
    createdAt: issue.created_at,
    author: issue.user?.login || null,
  });

  for (const comment of comments) {
    const parsed = parseUpdate(comment.body);
    if (!parsed.text && parsed.type === 'update') continue;
    updates.push({
      type: parsed.type,
      text: parsed.text,
      createdAt: comment.created_at,
      author: comment.user?.login || null,
    });
  }

  updates.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

  const closedAt = issue.closed_at || null;
  if (issue.state !== 'open') {
    const last = updates[updates.length - 1];
    if (!last || last.type !== 'resolved') {
      updates.push({
        type: 'resolved',
        text: '',
        createdAt: closedAt || issue.updated_at || issue.created_at,
        author: null,
        synthetic: true,
      });
    }
  }

  return {
    id: `gh-${issue.number}`,
    number: issue.number,
    title: cleanTitle(issue.title),
    type,
    state: issue.state === 'open' ? 'open' : 'closed',
    sites,
    createdAt: issue.created_at,
    updatedAt: issue.updated_at,
    closedAt,
    url: issue.html_url || null,
    author: issue.user?.login || null,
    auto: marker.kind === 'auto',
    updates,
  };
}

function createClient(ctx, config) {
  const headers = {
    Authorization: `Bearer ${ctx.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': config.userAgent || 'voxa-status',
  };
  if (config.language === 'en') headers['Accept-Language'] = 'en-US';

  async function request(method, apiPath, body) {
    const response = await fetch(`${ctx.apiUrl}${apiPath}`, {
      method,
      headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(20000),
    });
    if (response.status === 204) return null;
    const text = await response.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }
    if (!response.ok) {
      const detail = data && typeof data === 'object' ? data.message : String(data || '');
      const error = new GitHubError(`GitHub API ${method} ${apiPath} → ${response.status} ${detail}`.trim(), response.status);
      throw error;
    }
    return data;
  }

  return { request };
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  async function run() {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      results[index] = await worker(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

export async function collectIncidents(ctx, config, { max = 40 } = {}) {
  const client = createClient(ctx, config);
  const base = `/repos/${ctx.owner}/${ctx.name}`;
  const labels = [...new Set([config.labels.incident, config.labels.maintenance, config.labels.outage].filter(Boolean))];
  const issues = new Map();

  for (const label of labels) {
    try {
      const page = await client.request(
        'GET',
        `${base}/issues?state=all&labels=${encodeURIComponent(label)}&sort=updated&direction=desc&per_page=100`,
      );
      for (const issue of Array.isArray(page) ? page : []) {
        if (!issue.pull_request) issues.set(issue.number, issue);
      }
    } catch (error) {
      if (error.status === 404) continue;
      throw error;
    }
  }

  const ordered = [...issues.values()]
    .sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
    .slice(0, max);

  const validSlugs = new Set(config.sites.map((site) => site.slug));
  const withComments = await mapLimit(ordered, 6, async (issue) => {
    try {
      const comments = await client.request('GET', `${base}/issues/${issue.number}/comments?per_page=100`);
      return { issue, comments: Array.isArray(comments) ? comments : [] };
    } catch (error) {
      if (error.status === 404) return { issue, comments: [] };
      throw error;
    }
  });

  return withComments
    .map(({ issue, comments }) => parseIssue(issue, comments, config, validSlugs))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function ensureLabels(client, base, config) {
  const labels = [
    { name: config.labels.incident, color: 'F59E0B', description: 'Incident affiché sur la page de statut' },
    { name: config.labels.maintenance, color: '3B82F6', description: 'Maintenance affichée sur la page de statut' },
    { name: config.labels.outage, color: 'EF4444', description: 'Panne ou interruption majeure' },
    ...config.sites.map((site) => ({
      name: `site:${site.slug}`,
      color: '6B7280',
      description: `Service concerné : ${site.name}`,
    })),
  ];
  for (const label of labels) {
    try {
      await client.request('POST', `${base}/labels`, label);
    } catch (error) {
      if (error.status !== 422) warn('github', `Libellé "${label.name}" non créé (${error.status || error.message}).`);
    }
  }
}

function autoIssueBody(config, site, check, severity, marker) {
  const s = serverStrings(config.language);
  const paragraph =
    severity === 'outage'
      ? check.code === 0
        ? s.unavailableNetwork(site.name)
        : s.unavailableCode(site.name, check.code)
      : s.degraded(site.name, check.responseTime, site.maxResponseTime);
  const date = new Date(check.checkedAt).toISOString().replace('T', ' ').slice(0, 16);
  const response =
    check.code > 0
      ? `HTTP ${check.code} · ${check.responseTime} ms`
      : check.responseTime
        ? `${check.responseTime} ms`
        : '—';
  return [
    paragraph,
    '',
    '---',
    `**${s.siteLabel} :** [${site.name}](${site.url})`,
    `**${s.responseLabel} :** ${response}`,
    '',
    s.issueFooter(date),
    '',
    marker,
  ].join('\n');
}

async function createAutoIssue(client, base, config, site, check, severity) {
  const s = serverStrings(config.language);
  const marker = buildMarker({
    site: site.slug,
    kind: 'auto',
    severity,
    opened: check.checkedAt,
  });
  const payload = {
    title: s.autoTitle[severity](site.name),
    body: autoIssueBody(config, site, check, severity, marker),
    labels: [
      config.labels.incident,
      `site:${site.slug}`,
      ...(severity === 'outage' ? [config.labels.outage] : []),
    ].filter(Boolean),
  };
  const assignees = [...new Set([...(site.assignees || []), ...(config.assignees || [])])];
  if (assignees.length) payload.assignees = assignees;

  try {
    return await client.request('POST', `${base}/issues`, payload);
  } catch (error) {
    if (error.status === 422 && payload.assignees) {
      delete payload.assignees;
      return client.request('POST', `${base}/issues`, payload);
    }
    throw error;
  }
}

export async function syncIssues({ ctx, config, checks, previousIncidents = [] }) {
  if (!ctx || !ctx.token) {
    log('github', 'Jeton GitHub absent : synchronisation des tickets ignorée.');
    return { incidents: previousIncidents, managed: false };
  }

  const client = createClient(ctx, config);
  const base = `/repos/${ctx.owner}/${ctx.name}`;
  const s = serverStrings(config.language);

  try {
    await ensureLabels(client, base, config);

    const openIssues = await client.request('GET', `${base}/issues?state=open&labels=${encodeURIComponent(config.labels.incident)}&per_page=100`);
    const autoBySite = new Map();
    for (const issue of Array.isArray(openIssues) ? openIssues : []) {
      if (issue.pull_request) continue;
      const marker = parseMarker(issue.body);
      if (marker.kind === 'auto' && marker.site) {
        if (!autoBySite.has(marker.site)) autoBySite.set(marker.site, []);
        autoBySite.get(marker.site).push({ issue, marker });
      }
    }

    for (const site of config.sites) {
      const check = checks.get(site.slug);
      if (!check) continue;
      const severity = check.status === 'down' ? 'outage' : check.status === 'degraded' ? 'degraded' : null;
      const existing = autoBySite.get(site.slug) || [];

      if (severity && existing.length === 0) {
        try {
          const created = await createAutoIssue(client, base, config, site, check, severity);
          log('github', `Ticket #${created.number} ouvert pour ${site.name} (${severity}).`);
        } catch (error) {
          warn('github', `Impossible d'ouvrir un ticket pour ${site.name} : ${error.message}`);
        }
      } else if (severity && existing.length > 0) {
        const { issue, marker } = existing[0];

        // Aligne le libellé « outage » sur la gravité réelle du ticket auto.
        const issueLabels = (issue.labels || []).map((label) =>
          (typeof label === 'string' ? label : label.name || '').toLowerCase(),
        );
        const hasOutageLabel = issueLabels.includes(String(config.labels.outage || 'outage').toLowerCase());
        const wantOutageLabel = severity === 'outage';
        if (config.labels.outage && hasOutageLabel !== wantOutageLabel) {
          try {
            if (wantOutageLabel) {
              await client.request('POST', `${base}/issues/${issue.number}/labels`, {
                labels: [config.labels.outage],
              });
            } else {
              await client.request(
                'DELETE',
                `${base}/issues/${issue.number}/labels/${encodeURIComponent(config.labels.outage)}`,
              );
            }
          } catch (error) {
            if (error.status !== 404) {
              warn('github', `Impossible de mettre à jour le libellé de gravité du ticket #${issue.number} : ${error.message}`);
            }
          }
        }

        if (marker.severity !== severity) {
          try {
            const updatedMarker = buildMarker({
              site: site.slug,
              kind: 'auto',
              severity,
              opened: marker.opened || issue.created_at,
            });
            const newBody = String(issue.body || '').replace(/<!--\s*voxa-status:[\s\S]*?-->/, updatedMarker);
            await client.request('PATCH', `${base}/issues/${issue.number}`, {
              title: s.autoTitle[severity](site.name),
              body: newBody,
            });
            await client.request('POST', `${base}/issues/${issue.number}/comments`, {
              body: `[Update] ${severity === 'outage' ? s.severityUp(site.name) : s.severityDown(site.name)}`,
            });
            log('github', `Ticket #${issue.number} mis à jour (${severity}).`);
          } catch (error) {
            warn('github', `Impossible de mettre à jour le ticket #${issue.number} : ${error.message}`);
          }
        }
      } else if (!severity && existing.length > 0) {
        for (const { issue } of existing) {
          try {
            const openedAt = new Date(issue.created_at).getTime();
            const shortLived = Date.now() - openedAt < 15 * 60 * 1000;
            if (shortLived && !config.skipDeleteIssues) {
              await client.request('DELETE', `${base}/issues/${issue.number}`);
              log('github', `Ticket #${issue.number} supprimé (incident de moins de 15 minutes).`);
              continue;
            }
            await client.request('POST', `${base}/issues/${issue.number}/comments`, {
              body: `[Resolved] ${s.resolved(site.name, check.code, check.responseTime)}`,
            });
            await client.request('PATCH', `${base}/issues/${issue.number}`, {
              state: 'closed',
              state_reason: 'completed',
            });
            log('github', `Ticket #${issue.number} clôturé (${site.name} rétabli).`);
          } catch (error) {
            warn('github', `Impossible de clôturer le ticket #${issue.number} : ${error.message}`);
          }
        }
      }
    }

    const incidents = await collectIncidents(ctx, config);
    return { incidents, managed: true };
  } catch (error) {
    warn('github', `Synchronisation GitHub impossible : ${error.message}`);
    return { incidents: previousIncidents, managed: false };
  }
}

