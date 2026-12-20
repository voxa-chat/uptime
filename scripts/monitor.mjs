import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfig, resolveRepo } from './lib/config.mjs';
import { runCheck } from './lib/checks.mjs';
import { appendCheck, loadAllHistories, saveHistory, writeSnapshot } from './lib/history.mjs';
import { getRepoContext, syncIssues } from './lib/github.mjs';
import { buildStatusData } from './lib/status.mjs';
import { log, warn } from './lib/util.mjs';

async function readPreviousIncidents(root) {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(root, 'data', 'status.json'), 'utf8'));
    return Array.isArray(raw.incidents) ? raw.incidents : [];
  } catch {
    return [];
  }
}

async function main() {
  const root = process.cwd();
  const config = await loadConfig(root);
  const now = new Date();
  const repo = resolveRepo(config, process.env);
  const histories = await loadAllHistories(root, config.sites);

  log('monitor', `${config.sites.length} service(s) à vérifier…`);
  const results = await Promise.all(
    config.sites.map(async (site) => {
      try {
        const check = await runCheck(site, config);
        return { site, check };
      } catch (error) {
        return {
          site,
          check: {
            status: 'down',
            code: 0,
            responseTime: 0,
            checkedAt: new Date().toISOString(),
            error: error.message,
          },
        };
      }
    }),
  );

  const checks = new Map();
  for (const { site, check } of results) {
    const updated = appendCheck(histories[site.slug], check, now);
    histories[site.slug] = updated;
    checks.set(site.slug, check);
    await saveHistory(root, site.slug, updated);
    await writeSnapshot(root, site, check, updated, config);
    const detail = [
      check.code > 0 ? `HTTP ${check.code}` : null,
      check.responseTime !== undefined ? `${check.responseTime} ms` : null,
      check.error ? `— ${check.error}` : null,
    ]
      .filter(Boolean)
      .join(', ');
    log('check', `${site.name} -> ${check.status}${detail ? ` (${detail})` : ''}`);
  }

  let incidents = await readPreviousIncidents(root);
  try {
    const ctx = getRepoContext(config, process.env);
    const result = await syncIssues({ ctx, config, checks, previousIncidents: incidents });
    incidents = result.incidents;
  } catch (error) {
    warn('github', `Synchronisation ignorée : ${error.message}`);
  }

  const status = buildStatusData({ config, histories, incidents, repo, now, demo: false });
  await fs.mkdir(path.join(root, 'data'), { recursive: true });
  await fs.writeFile(path.join(root, 'data', 'status.json'), `${JSON.stringify(status)}\n`, 'utf8');

  log(
    'monitor',
    `Statut global : ${status.overall.status} · ${status.incidents.length} incident(s) · données écrites dans data/status.json`,
  );
}

main().catch((error) => {
  console.error(`[monitor] Échec : ${error.message}`);
  process.exitCode = 1;
});
