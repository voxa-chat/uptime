import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig, resolveRepo } from './lib/config.mjs';
import { loadAllHistories } from './lib/history.mjs';
import { buildPublicApi, buildStatusData } from './lib/status.mjs';
import { buildDemoStatus } from './lib/demo.mjs';
import { escapeHtml, log, safeColor, warn } from './lib/util.mjs';

const DEFAULT_ACCENT = '#2f9e6f';

async function readPreviousStatus(root) {
  try {
    return JSON.parse(await fs.readFile(path.join(root, 'data', 'status.json'), 'utf8'));
  } catch {
    return null;
  }
}

function fillTemplate(template, values) {
  let output = template;
  for (const [key, value] of Object.entries(values)) {
    output = output.replaceAll(`{{${key}}}`, value);
  }
  return output;
}

function applyAccent(template, accent) {
  if (!accent) return template;
  return template.replaceAll('{{ACCENT}}', accent);
}

function shortHash(buffer) {
  return createHash('sha1').update(buffer).digest('hex').slice(0, 8);
}

// Ajoute une empreinte aux imports locaux pour éviter les fichiers en cache après un déploiement.
async function versionAssets(dist) {
  const jsDir = path.join(dist, 'assets', 'js');
  const names = (await fs.readdir(jsDir)).filter((name) => name.endsWith('.js'));
  const sources = new Map();
  for (const name of names) {
    sources.set(name, await fs.readFile(path.join(jsDir, name), 'utf8'));
  }
  const hashes = new Map(names.map((name) => [name, shortHash(sources.get(name))]));
  for (const name of names) {
    let code = sources.get(name);
    let changed = false;
    code = code.replace(/(\bfrom\s+['"])(\.\/[\w-]+\.js)(['"])/g, (match, start, spec, end) => {
      const target = spec.slice(2);
      if (!hashes.has(target)) return match;
      changed = true;
      return `${start}${spec}?v=${hashes.get(target)}${end}`;
    });
    if (changed) await fs.writeFile(path.join(jsDir, name), code, 'utf8');
  }
  const css = await fs.readFile(path.join(dist, 'assets', 'css', 'styles.css'));
  const app = await fs.readFile(path.join(jsDir, 'app.js'));
  return { css: shortHash(css), js: shortHash(app) };
}

// Page d'explication de l'API, servie à côté des fichiers JSON (dist/api/index.html).
function buildApiDoc(api, _unused) {
  const example = escapeHtml(JSON.stringify(api, null, 2));
  const rows = [
    ['apiVersion', 'Version du format de l’API. Actuellement 1.'],
    ['generatedAt', 'Date et heure de génération du fichier (UTC, ISO 8601).'],
    ['updatedAt', 'Date et heure de la dernière vérification d’un serveur.'],
    ['overall.status', 'État général : operational, degraded, maintenance, outage ou unknown.'],
    ['overall.online', 'true si la plateforme répond globalement, false en cas de panne ou de données inconnues.'],
    ['overall.activeIncidents', 'Nombre d’incidents en cours.'],
    ['siteCount', 'Nombre de serveurs surveillés.'],
    ['sites[].id', 'Identifiant court du serveur (slug), par exemple serveur-principal.'],
    ['sites[].name', 'Nom affiché du serveur.'],
    ['sites[].ip', 'Adresse IP ou nom d’hôte vérifié (champ ip de app.json).'],
    ['sites[].comment', 'Commentaire libre du serveur (champ comment de app.json).'],
    ['sites[].url', 'URL complète testée par le contrôle.'],
    ['sites[].status', 'up, degraded, down, maintenance ou unknown.'],
    ['sites[].online', 'true si le serveur répond (up, degraded ou maintenance), sinon false.'],
    ['sites[].httpCode', 'Dernier code HTTP reçu (0 si erreur réseau).'],
    ['sites[].responseTimeMs', 'Dernier temps de réponse en millisecondes.'],
    ['sites[].lastCheckedAt', 'Date du dernier contrôle (UTC, ISO 8601).'],
    ['sites[].uptime', 'Disponibilité en % sur 24 h, 7, 30 et 90 jours, et depuis le début.'],
    ['activeIncidents[]', 'Incidents ouverts : id, title, type, sites concernés, url GitHub, createdAt.'],
  ]
    .map(([field, text]) => `<tr><td><code>${escapeHtml(field)}</code></td><td>${escapeHtml(text)}</td></tr>`)
    .join('\n');

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>API Voxa Status</title>
  <style>
    body { font-family: system-ui, -apple-system, Segoe UI, sans-serif; margin: 0; background: #fbfbfc; color: #1b1c1f; }
    main { max-width: 860px; margin: 0 auto; padding: 32px 20px 60px; line-height: 1.55; }
    h1 { font-size: 26px; margin: 0 0 6px; }
    h2 { font-size: 18px; margin: 30px 0 10px; }
    p, li { font-size: 14.5px; color: #44474d; }
    a { color: #2f9e6f; }
    code { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 13px; background: #eef0f2; padding: 1px 5px; border-radius: 4px; }
    pre { background: #14161a; color: #e8eaed; padding: 14px 16px; border-radius: 10px; overflow: auto; font-size: 12.5px; line-height: 1.45; }
    table { width: 100%; border-collapse: collapse; background: #fff; border: 1px solid #e3e5e8; border-radius: 10px; overflow: hidden; }
    td { padding: 8px 12px; border-top: 1px solid #eef0f2; font-size: 13.5px; vertical-align: top; }
    tr:first-child td { border-top: 0; }
  </style>
</head>
<body>
<main>
  <h1>API Voxa Status</h1>
  <p>Fichiers statiques générés à chaque contrôle. Aucune clé n’est nécessaire.</p>

  <h2>Adresses</h2>
  <ul>
    <li><a href="./status.json"><code>./api/status.json</code></a> : état léger, prévu pour les applications.</li>
    <li><a href="./status.js"><code>./api/status.js</code></a> : même contenu, utilisable avec une balise <code>&lt;script&gt;</code> (contourne l’absence d’en-tête CORS de GitHub Pages).</li>
    <li><code>./data/status.json</code> : données complètes utilisées par la page (barres de 90 jours, incidents).</li>
  </ul>

  <h2>Exemple avec curl</h2>
  <pre>curl -s https://&lt;utilisateur&gt;.github.io/&lt;depot&gt;/api/status.json</pre>

  <h2>Exemple en JavaScript (navigateur)</h2>
  <pre>&lt;script src="https://&lt;utilisateur&gt;.github.io/&lt;depot&gt;/api/status.js"&gt;&lt;/script&gt;
&lt;script&gt;
  for (const site of window.VOXA_STATUS.sites) {
    console.log(site.name, site.ip, site.online ? 'allumé' : 'éteint', site.responseTimeMs + ' ms');
  }
&lt;/script&gt;</pre>

  <h2>Exemple avec fetch (serveur, script ou application de bureau)</h2>
  <pre>const res = await fetch('https://&lt;utilisateur&gt;.github.io/&lt;depot&gt;/api/status.json');
const data = await res.json();
for (const site of data.sites) {
  console.log(site.name, site.comment, site.online);
}</pre>
  <p>Depuis une autre page web, GitHub Pages ne renvoie pas l’en-tête CORS : utilisez plutôt la variante <code>api/status.js</code>.</p>

  <h2>Champs principaux</h2>
  <table>
${rows}
  </table>

  <h2>Réponse actuelle</h2>
  <pre>${example}</pre>

  <p><a href="../">Retour à la page de statut</a></p>
</main>
</body>
</html>
`;
}

async function main() {
  const root = process.cwd();
  const demo = process.argv.includes('--demo');
  const config = await loadConfig(root);
  const now = new Date();
  const repo = resolveRepo(config, process.env);

  let status;
  if (demo) {
    status = buildDemoStatus(config, now);
    log('build', 'Mode démonstration : historique et incidents générés localement.');
  } else {
    const histories = await loadAllHistories(root, config.sites);
    const previous = await readPreviousStatus(root);
    const incidents = Array.isArray(previous?.incidents) ? previous.incidents : [];
    status = buildStatusData({ config, histories, incidents, repo, now, demo: false });
  }

  const dist = path.join(root, 'dist');
  await fs.rm(dist, { recursive: true, force: true });
  await fs.mkdir(path.join(dist, 'data'), { recursive: true });

  const srcDir = path.join(root, 'src');
  const template = await fs.readFile(path.join(srcDir, 'index.html'), 'utf8');
  const accent = safeColor(config.website.accentColor) || DEFAULT_ACCENT;
  const title = `${config.website.name} Status`;
  const themed = applyAccent(template, accent).replaceAll('{{DEFAULT_ACCENT}}', accent);

  const html = fillTemplate(themed, {
    LANG: config.language,
    TITLE: escapeHtml(title),
    DESCRIPTION: escapeHtml(config.website.description),
    THEME: config.website.theme,
    THEME_COLOR: '#fbfbfc',
    NAME: escapeHtml(config.website.name),
  });

  await fs.cp(path.join(srcDir, 'assets'), path.join(dist, 'assets'), { recursive: true });

  // Icône du projet : icon/icon.png (ou icon.png à la racine) devient le favicon
  // et le logo de l'en-tête, sans configuration supplémentaire.
  let icon = null;
  for (const candidate of [path.join(root, 'icon', 'icon.png'), path.join(root, 'icon.png')]) {
    try {
      await fs.access(candidate);
      icon = candidate;
      break;
    } catch {
      // Fichier absent : on essaie le suivant.
    }
  }
  let withIcon = html;
  if (icon) {
    await fs.copyFile(icon, path.join(dist, 'assets', 'icon.png'));
    withIcon = html.replace(
      '<link rel="icon" href="./assets/favicon.svg" type="image/svg+xml" />',
      '<link rel="icon" href="./assets/icon.png" type="image/png" />',
    );
    if (!status.config.logoUrl) {
      status.config.logoUrl = './assets/icon.png';
    }
  }

  const version = await versionAssets(dist);
  const versioned = withIcon
    .replace('./assets/css/styles.css', `./assets/css/styles.css?v=${version.css}`)
    .replace('./assets/js/app.js', `./assets/js/app.js?v=${version.js}`);
  await fs.writeFile(path.join(dist, 'index.html'), versioned, 'utf8');
  const api = buildPublicApi(status);
  await fs.writeFile(path.join(dist, 'data', 'status.json'), `${JSON.stringify(status)}\n`, 'utf8');
  await fs.mkdir(path.join(dist, 'api'), { recursive: true });
  await fs.writeFile(path.join(dist, 'api', 'status.json'), `${JSON.stringify(api, null, 2)}\n`, 'utf8');
  // Variante chargeable par balise <script> : GitHub Pages ne permet pas d'en-tête CORS.
  await fs.writeFile(
    path.join(dist, 'api', 'status.js'),
    `window.VOXA_STATUS = ${JSON.stringify(api)};\n`,
    'utf8',
  );
  await fs.writeFile(path.join(dist, 'api', 'index.html'), buildApiDoc(api), 'utf8');

  const bytes = Buffer.byteLength(JSON.stringify(status));
  log(
    'build',
    `Page générée dans dist/ (${status.sites.length} services, ${status.incidents.length} incidents, data ${(bytes / 1024).toFixed(0)} Ko). API : dist/api/status.json.`,
  );
  if (!demo && !repo) {
    warn('build', 'owner/repo ne sont pas définis : les liens GitHub seront masqués.');
  }
  if (!repo && config.website.logoUrl?.startsWith('./')) {
    warn('build', 'logoUrl relatif : vérifiez que le fichier est bien copié dans dist/.');
  }
}

main().catch((error) => {
  console.error(`[build] Échec : ${error.message}`);
  process.exitCode = 1;
});
