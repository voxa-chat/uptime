import fs from 'node:fs/promises';
import path from 'node:path';
import YAML from 'yaml';
import { hostnameOf, isHttpUrl, safeColor, slugify, clamp } from './util.mjs';

export const CONFIG_FILENAMES = ['.upptimerc.yml', '.upptimerc.yaml', 'upptime.yml'];
export const APP_FILENAMES = ['app.json'];

const PLACEHOLDER_OWNERS = new Set(['', 'your-github-username', 'your-org', 'voxa', 'owner', 'username']);
const PLACEHOLDER_REPOS = new Set(['', 'voxa-status', 'your-repo', 'repo', 'upptime']);

const DEFAULT_LABELS = {
  incident: 'incident',
  maintenance: 'maintenance',
  outage: 'outage',
};

function normalizeHeaders(input) {
  const headers = {};
  if (!input) return headers;
  if (Array.isArray(input)) {
    for (const line of input) {
      const text = String(line);
      const index = text.indexOf(':');
      if (index > 0) {
        headers[text.slice(0, index).trim()] = text.slice(index + 1).trim();
      }
    }
    return headers;
  }
  if (typeof input === 'object') {
    for (const [key, value] of Object.entries(input)) {
      if (value !== null && value !== undefined) headers[String(key)] = String(value);
    }
  }
  return headers;
}

function normalizeExpectedCodes(input) {
  if (input === undefined || input === null) return null;
  const list = (Array.isArray(input) ? input : [input])
    .map((value) => Number(value))
    .filter((value) => Number.isInteger(value) && value >= 100 && value <= 599);
  return list.length ? list : null;
}

function normalizeSite(raw, index, config) {
  if (!raw || typeof raw !== 'object') {
    throw new Error(`sites[${index}] doit être un objet avec au moins "name" et "url".`);
  }
  const name = String(raw.name ?? '').trim();
  const ip = String(raw.ip ?? '').trim();
  let url = String(raw.url ?? '').trim();
  const check = raw.check ? String(raw.check) : 'http';
  if (!name) throw new Error(`sites[${index}].name est obligatoire.`);
  if (!url && ip) url = /^https?:\/\//i.test(ip) ? ip : `https://${ip}/`;
  if (!url) throw new Error(`sites[${index}].url est obligatoire.`);
  if (check === 'http' && !isHttpUrl(url)) {
    throw new Error(`sites[${index}].url doit être une URL http(s) valide (reçu : ${url}).`);
  }

  const slug = slugify(raw.slug || name);
  const maxResponseTime = Number(raw.maxResponseTime ?? config.maxResponseTime ?? 5000);
  const timeout = Number(raw.timeout ?? config.timeout ?? 15000);

  return {
    slug,
    name,
    url,
    check,
    port: raw.port !== undefined ? Number(raw.port) : null,
    ipv6: Boolean(raw.ipv6),
    method: String(raw.method || 'GET').toUpperCase(),
    group: raw.group ? String(raw.group).trim() : null,
    ip: ip || hostnameOf(url),
    hideIp: Boolean(raw.hideIp) || Boolean(raw.private),
    description: raw.description ? String(raw.description).trim() : '',
    comment: raw.comment !== undefined && raw.comment !== null ? String(raw.comment).trim() : '',
    icon: raw.icon ? String(raw.icon).trim() : null,
    headers: normalizeHeaders(raw.headers),
    body: raw.body !== undefined && raw.body !== null ? String(raw.body) : null,
    expectedStatusCodes: normalizeExpectedCodes(raw.expectedStatusCodes),
    maxResponseTime: Number.isFinite(maxResponseTime) && maxResponseTime > 0 ? maxResponseTime : 5000,
    timeout: Number.isFinite(timeout) && timeout > 0 ? timeout : 15000,
    assignees: Array.isArray(raw.assignees) ? raw.assignees.map(String).filter(Boolean) : [],
    raw,
  };
}

export function defaultConfigPath(root = process.cwd()) {
  return path.join(root, CONFIG_FILENAMES[0]);
}

// Lit app.json (facultatif). Les applications déclarées ici sont ajoutées
// automatiquement aux sites vérifiés : name, ip, url (facultative), comment.
async function loadAppEntries(root) {
  // Secret facultatif (GitHub Actions) : le contenu de app.json peut venir de
  // la variable APP_CONFIG au lieu du fichier, pour garder les IP hors du dépôt.
  if (process.env.APP_CONFIG && process.env.APP_CONFIG.trim()) {
    let parsed;
    try {
      parsed = JSON.parse(process.env.APP_CONFIG);
    } catch (error) {
      throw new Error(`APP_CONFIG (secret) n'est pas un JSON valide : ${error.message}`);
    }
    const list = Array.isArray(parsed) ? parsed : parsed?.apps ?? parsed?.sites;
    if (!Array.isArray(list)) {
      throw new Error('APP_CONFIG (secret) doit contenir un tableau "apps" (name, ip, url, comment).');
    }
    return list;
  }
  for (const filename of APP_FILENAMES) {
    const candidate = path.join(root, filename);
    let text;
    try {
      text = await fs.readFile(candidate, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (error) {
      throw new Error(`Impossible de lire ${filename} : ${error.message}`);
    }
    const list = Array.isArray(parsed) ? parsed : parsed?.apps ?? parsed?.sites;
    if (!Array.isArray(list)) {
      throw new Error(`${filename} doit contenir un tableau "apps" (name, ip, url, comment).`);
    }
    return list;
  }
  return [];
}

export async function loadConfig(root = process.cwd()) {
  let filePath = null;
  let text = null;
  for (const filename of CONFIG_FILENAMES) {
    const candidate = path.join(root, filename);
    try {
      text = await fs.readFile(candidate, 'utf8');
      filePath = candidate;
      break;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
  }
  if (!filePath) {
    throw new Error(`Configuration introuvable. Créez ${CONFIG_FILENAMES[0]} à la racine du projet.`);
  }

  let raw;
  try {
    raw = YAML.parse(text) || {};
  } catch (error) {
    throw new Error(`Impossible de lire ${path.basename(filePath)} : ${error.message}`);
  }
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error(`${path.basename(filePath)} doit contenir un objet YAML.`);
  }

  const config = {
    configPath: filePath,
    owner: raw.owner ? String(raw.owner).trim() : '',
    repo: raw.repo ? String(raw.repo).trim() : '',
    language: ['fr', 'en'].includes(String(raw.language || '').toLowerCase())
      ? String(raw.language).toLowerCase()
      : 'fr',
    userAgent: String(raw['user-agent'] || raw['user_agent'] || 'voxa-status'),
    maxResponseTime: Number(raw.maxResponseTime) > 0 ? Number(raw.maxResponseTime) : 5000,
    timeout: Number(raw.timeout) > 0 ? Number(raw.timeout) : 15000,
    assignees: Array.isArray(raw.assignees) ? raw.assignees.map(String).filter(Boolean) : [],
    skipDeleteIssues: raw.skipDeleteIssues !== false,
    labels: {
      ...DEFAULT_LABELS,
      ...(raw.labels && typeof raw.labels === 'object' ? raw.labels : {}),
    },
  };

  const yamlSites = Array.isArray(raw.sites) ? raw.sites : [];
  const appEntries = await loadAppEntries(root);
  // app.json complète .upptimerc.yml : une entrée avec le même nom remplace
  // l'ancienne, une nouvelle entrée est ajoutée toute seule.
  const appSlugs = new Set(
    appEntries.map((entry) => slugify(entry?.slug || entry?.name || entry?.url || entry?.ip || 'site')),
  );
  const combinedSites = [
    ...yamlSites.filter((site) => !appSlugs.has(slugify(site?.slug || site?.name || site?.url || 'site'))),
    ...appEntries,
  ];
  if (combinedSites.length === 0) {
    throw new Error('Ajoutez au moins un service dans app.json (apps) ou dans "sites" de .upptimerc.yml.');
  }

  const seen = new Map();
  config.sites = combinedSites.map((site, index) => {
    const normalized = normalizeSite(site, index, config);
    const count = seen.get(normalized.slug) || 0;
    seen.set(normalized.slug, count + 1);
    if (count > 0) normalized.slug = `${normalized.slug}-${count + 1}`;
    return normalized;
  });

  const website = raw['status-website'] && typeof raw['status-website'] === 'object' ? raw['status-website'] : {};
  const name = String(website.name || config.owner || 'Status').trim() || 'Status';
  const logoUrl = website.logoUrl ? String(website.logoUrl).trim() : null;
  config.website = {
    name,
    description: website.description
      ? String(website.description).trim()
      : `État des services ${name} en temps réel.`,
    website: isHttpUrl(website.website) ? String(website.website) : null,
    logoUrl: logoUrl && (isHttpUrl(logoUrl) || logoUrl.startsWith('./') || logoUrl.startsWith('/')) ? logoUrl : null,
    logoHeight: clamp(Number(website.logoHeight) || 28, 20, 64),
    theme: ['auto', 'light', 'dark'].includes(website.theme) ? website.theme : 'auto',
    accentColor: safeColor(website.accentColor),
    showCalendar: website.showCalendar !== false,
    showResponseTime: website.showResponseTime !== false,
    checkIntervalMinutes: clamp(Number(website.checkIntervalMinutes) || 5, 1, 1440),
    footer: website.footer ? String(website.footer) : null,
  };

  return config;
}

export function resolveRepo(config, env = process.env) {
  let owner = '';
  let name = '';

  if (env.GITHUB_REPOSITORY && env.GITHUB_REPOSITORY.includes('/')) {
    [owner, name] = env.GITHUB_REPOSITORY.split('/');
  } else {
    owner = String(config.owner || '').trim();
    name = String(config.repo || '').trim();
  }

  if (!owner || !name) return null;
  if (PLACEHOLDER_OWNERS.has(owner.toLowerCase()) || PLACEHOLDER_REPOS.has(name.toLowerCase())) return null;
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(name)) return null;

  const server = String(env.GITHUB_SERVER_URL || 'https://github.com').replace(/\/+$/, '');
  return {
    owner,
    name,
    url: `${server}/${owner}/${name}`,
  };
}
