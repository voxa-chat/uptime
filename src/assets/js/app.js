import { icon, statusIcon, brandMark } from './icons.js';
import { makeI18n } from './i18n.js';
import { renderMarkdown } from './markdown.js';
import { mountResponseChart, destroyChart } from './chart.js';

const refs = {
  header: document.getElementById('header'),
  main: document.getElementById('main'),
  footer: document.getElementById('footer'),
  modal: document.getElementById('modal'),
  tooltip: document.getElementById('tooltip'),
};

const state = {
  data: null,
  i18n: makeI18n('fr'),
  error: null,
  range: 90,
  offset: 0,
  chartRange: '24h',
  calMonth: null,
  modal: null,
  route: { name: 'home' },
};

const UPDATE_DEFAULT_KEYS = {
  investigating: 'updateTypes.investigatingDefault',
  resolved: 'updateTypes.resolvedDefault',
  update: 'updateTypes.updateDefault',
};

/* ────────────────────────────── helpers ────────────────────────────── */

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeUrl(value) {
  const text = String(value || '').trim();
  return /^https?:\/\//i.test(text) ? text : null;
}

function encodeTip(html) {
  return encodeURIComponent(html);
}

function normalizeStatus(status) {
  if (['up', 'operational'].includes(status)) return 'up';
  if (['degraded', 'incident'].includes(status)) return 'degraded';
  if (['down', 'outage'].includes(status)) return 'down';
  if (status === 'maintenance') return 'maintenance';
  return 'unknown';
}

function todayKeyUTC() {
  return new Date().toISOString().slice(0, 10);
}

function addDaysKey(key, days) {
  const date = new Date(`${key}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

function monthIndex(year, month) {
  return year * 12 + month;
}

function getRoute() {
  const hash = window.location.hash.replace(/^#\/?/, '');
  if (hash === 'history') return { name: 'history' };
  if (hash.startsWith('incident/')) {
    let id = hash.slice('incident/'.length);
    try {
      id = decodeURIComponent(id);
    } catch {
      // Keep raw id.
    }
    return { name: 'incident', id };
  }
  return { name: 'home' };
}

function siteBySlug(slug) {
  return state.data?.sites.find((site) => site.slug === slug) || null;
}

function orderedIncidents(data = state.data) {
  if (!data) return [];
  const byId = new Map(data.incidents.map((incident) => [incident.id, incident]));
  const active = (data.overall.activeIncidentIds || []).map((id) => byId.get(id)).filter(Boolean);
  const rest = data.incidents
    .filter((incident) => incident.state !== 'open')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  return [...active, ...rest];
}

/* ────────────────────────────── periods ────────────────────────────── */

function getPeriodAt(range, offset) {
  const endKey = addDaysKey(todayKeyUTC(), -offset * range);
  const startKey = addDaysKey(endKey, -(range - 1));
  const days = [];
  for (let index = 0; index < range; index += 1) days.push(addDaysKey(startKey, index));
  return { startKey, endKey, days, range, offset, isCurrent: offset === 0 };
}

function currentPeriod() {
  return getPeriodAt(state.range, state.offset);
}

function oldestDataDate() {
  const dates = (state.data?.sites || []).map((site) => site.days?.[0]?.date).filter(Boolean).sort();
  return dates[0] || null;
}

function canGoPrev() {
  const oldest = oldestDataDate();
  if (!oldest) return false;
  const previous = getPeriodAt(state.range, state.offset + 1);
  return previous.endKey >= oldest;
}

function summarizeWindow(site, period) {
  const byDate = new Map((site.days || []).map((day) => [day.date, day]));
  const bars = [];
  let total = 0;
  let eligible = 0;
  let ok = 0;
  let weightedMs = 0;

  for (const date of period.days) {
    const day = byDate.get(date) || null;
    bars.push({ date, day });
    if (day && day.total > 0) {
      total += day.total;
      const dayEligible = Number.isFinite(day.eligible) ? day.eligible : day.total;
      eligible += dayEligible;
      ok += Number.isFinite(day.ok) ? day.ok : (day.uptime / 100) * dayEligible;
      weightedMs += day.ms * day.total;
    }
  }

  return {
    bars,
    uptime: total > 0 ? (eligible > 0 ? (ok / eligible) * 100 : 100) : null,
    averageMs: total > 0 ? weightedMs / total : null,
  };
}

/* ────────────────────────────── theme & accent ────────────────────────────── */

function setThemeColorMeta(theme) {
  const meta = document.getElementById('theme-color-meta');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0f0f11' : '#fbfbfc');
}

function applyAccent() {
  const accent = state.data?.config?.accentColor;
  if (accent && /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(accent)) {
    document.documentElement.style.setProperty('--accent', accent);
  } else {
    document.documentElement.style.removeProperty('--accent');
  }
}

function toggleTheme() {
  const root = document.documentElement;
  const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  try {
    localStorage.setItem('voxa-theme', next);
  } catch {
    // Storage can be disabled; the theme still changes for this visit.
  }
  setThemeColorMeta(next);
  renderHeader();
}

/* ────────────────────────────── header & footer ────────────────────────────── */

function renderHeader() {
  const data = state.data;
  if (!data) {
    refs.header.innerHTML = `<div class="container header-inner"><span class="brand"><span class="brand-mark-skeleton skeleton"></span></span></div>`;
    return;
  }
  const { config } = data;
  const i18n = state.i18n;
  const theme = document.documentElement.getAttribute('data-theme') || 'light';
  const repoUrl = safeUrl(config.repo?.url);
  const themeLabel = theme === 'dark' ? i18n.t('header.themeToLight') : i18n.t('header.themeToDark');
  const logoUrl = config.logoUrl && /^(https?:\/\/|\.\/|\/)/.test(config.logoUrl) ? config.logoUrl : null;
  const logoHeight = Number(config.logoHeight) || 28;

  const brand = logoUrl
    ? `<img class="brand-logo" src="${escapeHtml(logoUrl)}" alt="" height="${logoHeight}" style="height:${logoHeight}px" /><span class="brand-divider"></span><span class="brand-sub">Status</span>`
    : `${brandMark(30)}<span class="brand-name">${escapeHtml(config.name)}</span><span class="brand-divider"></span><span class="brand-sub">Status</span>`;

  refs.header.innerHTML = `
    <div class="container header-inner">
      <a class="brand" href="#/" aria-label="${escapeHtml(`${config.name} — ${i18n.t('header.home')}`)}">${brand}</a>
      <div class="header-actions">
        <button class="icon-btn" type="button" data-action="toggle-theme" aria-label="${escapeHtml(themeLabel)}" title="${escapeHtml(themeLabel)}">
          ${icon(theme === 'dark' ? 'sun' : 'moon', 17)}
        </button>
        ${repoUrl ? `<a class="icon-btn" href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${escapeHtml(i18n.t('header.github'))}" title="GitHub">${icon('github', 17)}</a>` : ''}
      </div>
    </div>`;
}

function renderFooter() {
  const data = state.data;
  if (!data) {
    refs.footer.innerHTML = '';
    return;
  }
  const i18n = state.i18n;
  const repoUrl = safeUrl(data.config.repo?.url);
  const minutes = data.config.checkIntervalMinutes || 5;
  const parts = [
    `<span>${escapeHtml(i18n.t('footer.monitored', { minutes }))}</span>`,
    repoUrl
      ? `<a href="${escapeHtml(repoUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(i18n.t('footer.source'))} ${icon('arrowUpRight', 11)}</a>`
      : null,
    `<a href="./api/status.json" target="_blank" rel="noopener noreferrer">${escapeHtml(i18n.t('footer.api'))} ${icon('arrowUpRight', 11)}</a>`,
    `<a href="./api/" target="_blank" rel="noopener noreferrer">${escapeHtml(i18n.t('footer.apiDoc'))} ${icon('arrowUpRight', 11)}</a>`,
    `<a href="https://anubis.techaro.lol/" target="_blank" rel="noopener noreferrer">Anubis ${icon('arrowUpRight', 11)}</a>`,
    `<span>${escapeHtml(i18n.t('footer.powered'))}</span>`,
    data.demo ? `<span class="footer-demo">${escapeHtml(i18n.t('footer.demo'))}</span>` : null,
  ].filter(Boolean);
  refs.footer.innerHTML = `<div class="container footer-inner"><p>${parts.join('<span class="sep">·</span>')}</p></div>`;
}

/* ────────────────────────────── banner & services ────────────────────────────── */

function activeIncidents(data) {
  const byId = new Map(data.incidents.map((incident) => [incident.id, incident]));
  return (data.overall.activeIncidentIds || []).map((id) => byId.get(id)).filter(Boolean);
}

function formatSince(iso, i18n) {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return i18n.time(iso);
  return i18n.dateTimeShort(iso);
}

function renderBanner() {
  const data = state.data;
  const i18n = state.i18n;
  const rawStatus = data.overall.status;
  const status = normalizeStatus(rawStatus);
  const active = activeIncidents(data);
  let title = '';
  let sub = '';

  if (active.length === 1) {
    const incident = active[0];
    title = escapeHtml(incident.title);
    const cta = incident.type === 'maintenance' ? i18n.t('banner.seeMaintenance') : i18n.t('banner.seeIncident');
    sub = `<span>${escapeHtml(i18n.t('banner.activeSince', { when: formatSince(incident.createdAt, i18n) }))}</span><span class="sep">·</span><a class="banner-link" href="#/incident/${encodeURIComponent(incident.id)}">${escapeHtml(cta)} ${icon('arrowRight', 12)}</a>`;
  } else if (active.length > 1) {
    title = escapeHtml(i18n.tn('banner.multipleCount', active.length));
    sub = `<a class="banner-link" href="#/history">${escapeHtml(i18n.t('banner.seeDetails'))} ${icon('arrowRight', 12)}</a>`;
  } else if (rawStatus === 'operational') {
    title = i18n.t('banner.allOperational');
    const pieces = [];
    if (data.meta.lastUpdated) {
      pieces.push(`<span>${escapeHtml(i18n.t('banner.lastCheck', { when: i18n.timeAgo(data.meta.lastUpdated) }))}</span>`);
    }
    pieces.push(`<span>${escapeHtml(i18n.tn('banner.sitesWatched', data.sites.length))}</span>`);
    sub = pieces.join('<span class="sep">·</span>');
  } else if (rawStatus === 'unknown') {
    title = i18n.t('banner.unknownTitle');
    sub = `<span>${escapeHtml(i18n.t('banner.unknownSub'))}</span>`;
  } else {
    const key = status === 'down' ? 'banner.outageGeneric' : status === 'maintenance' ? 'banner.maintenanceGeneric' : 'banner.degradedGeneric';
    title = i18n.t(key);
    if (data.meta.lastUpdated) {
      sub = `<span>${escapeHtml(i18n.t('banner.lastCheck', { when: i18n.timeAgo(data.meta.lastUpdated) }))}</span>`;
    }
  }

  return `
    <section class="status-banner" aria-label="${escapeHtml(title)}">
      <span class="banner-icon">${statusIcon(status, 22)}</span>
      <div class="banner-body">
        <h1 class="banner-title">${title}</h1>
        ${sub ? `<p class="banner-sub">${sub}</p>` : ''}
      </div>
    </section>`;
}

function buildBarTip(dateKey, day, i18n) {
  let html = `<div class="tip-title">${escapeHtml(i18n.dayFull(dateKey))}</div>`;
  if (day) {
    html += `<div class="tip-line"><span class="tip-dot bar-${day.status}"></span><span>${escapeHtml(i18n.t('service.uptimeTip'))} <strong>${escapeHtml(i18n.percent(day.uptime))}</strong></span></div>`;
    html += `<div class="tip-line tip-muted">${escapeHtml(i18n.t('service.responseTip'))} · ${escapeHtml(i18n.ms(day.ms))}</div>`;
    html += `<div class="tip-line tip-muted">${escapeHtml(i18n.tn('service.checks', day.total))}</div>`;
  } else {
    html += `<div class="tip-line tip-muted">${escapeHtml(i18n.t('service.noData'))}</div>`;
  }
  return html;
}

function renderServiceRow(site, period) {
  const i18n = state.i18n;
  const summary = summarizeWindow(site, period);
  const daysCount = period.days.length;
  const leftLabel = period.isCurrent ? i18n.t('service.daysAgo', { days: daysCount }) : i18n.dayMonth(period.startKey);
  const rightLabel = period.isCurrent ? i18n.t('service.today') : i18n.dayMonth(period.endKey);

  const bars = summary.bars
    .map(({ date, day }) => {
      const kind = day ? day.status : 'nodata';
      return `<span class="bar bar-${kind}" data-tip="${escapeHtml(encodeTip(buildBarTip(date, day, i18n)))}"></span>`;
    })
    .join('');

  const safeStatusLabel = ['up', 'degraded', 'down', 'maintenance'].includes(site.status)
    ? i18n.t(`status.site.${site.status}`)
    : i18n.t('status.site.unknown');
  const stateChip = site.status !== 'up'
    ? `<span class="svc-state st-text-${normalizeStatus(site.status)}">${escapeHtml(safeStatusLabel)}</span>`
    : '';
  const uptimeWord = i18n.t('service.uptimeWord');
  const uptimeHtml = summary.uptime === null
    ? `<span class="svc-uptime svc-uptime-empty">${escapeHtml(i18n.t('service.noData'))}</span>`
    : `<span class="svc-uptime" title="${escapeHtml(i18n.t('service.uptimeTitle', { days: daysCount }))}">${escapeHtml(i18n.percent(summary.uptime))} <span class="uptime-word">${escapeHtml(uptimeWord)}</span></span>`;

  const aria = `${site.name} — ${safeStatusLabel} — ${summary.uptime === null ? i18n.t('service.noData') : `${i18n.percent(summary.uptime)} ${uptimeWord}`}. ${i18n.t('service.viewDetails', { name: site.name })}.`;

  return `
    <button class="service-row" type="button" data-action="open-service" data-slug="${escapeHtml(site.slug)}" aria-label="${escapeHtml(aria)}">
      <span class="service-top">
        <span class="service-id">
          ${statusIcon(site.status, 18)}
          <span class="service-name">${escapeHtml(site.name)}</span>
        </span>
        <span class="service-meta">
          ${stateChip}
          ${uptimeHtml}
          ${icon('chevronRight', 15, 'service-chevron')}
        </span>
      </span>
      ${
        site.ip || site.comment
          ? `<span class="service-sub">${[site.ip, site.comment].filter(Boolean).map(escapeHtml).join(' · ')}</span>`
          : ''
      }
      <span class="service-bars" aria-hidden="true">${bars}</span>
      <span class="service-bar-labels" aria-hidden="true"><span>${escapeHtml(leftLabel)}</span><span>${escapeHtml(rightLabel)}</span></span>
    </button>`;
}

function renderPeriodBar(period) {
  const i18n = state.i18n;
  const prevDisabled = !canGoPrev();
  const nextDisabled = state.offset === 0;
  return `
    <div class="period-bar">
      <div class="range-tabs" role="group" aria-label="${escapeHtml(i18n.t('controls.rangeAria'))}">
        <button type="button" data-action="set-range" data-range="30" aria-pressed="${state.range === 30}">${escapeHtml(i18n.t('controls.d30'))}</button>
        <button type="button" data-action="set-range" data-range="90" aria-pressed="${state.range === 90}">${escapeHtml(i18n.t('controls.d90'))}</button>
      </div>
      <div class="period-nav">
        <button type="button" class="period-btn" data-action="period-prev" aria-label="${escapeHtml(i18n.t('controls.prev'))}" ${prevDisabled ? 'disabled' : ''}>${icon('chevronLeft', 15)}</button>
        <span class="period-label">${escapeHtml(i18n.periodLabel(period.startKey, period.endKey))}</span>
        <button type="button" class="period-btn" data-action="period-next" aria-label="${escapeHtml(i18n.t('controls.next'))}" ${nextDisabled ? 'disabled' : ''}>${icon('chevronRight', 15)}</button>
      </div>
    </div>`;
}

/* ────────────────────────────── incidents ────────────────────────────── */

function updateLabel(update, incident, i18n) {
  if (update.type === 'resolved' && incident.type === 'maintenance') return i18n.t('updateTypes.maintenanceResolved');
  return i18n.t(`updateTypes.${update.type}`);
}

function updateDefaultText(update, incident, i18n) {
  if (update.type === 'resolved') {
    return i18n.t(incident.type === 'maintenance' ? 'updateTypes.maintenanceDoneDefault' : 'updateTypes.resolvedDefault');
  }
  if (incident.type === 'maintenance' && update.type === 'update') return i18n.t('updateTypes.maintenanceDefault');
  return i18n.t(UPDATE_DEFAULT_KEYS[update.type] || 'updateTypes.updateDefault');
}

function renderTimeline(incident, maxUpdates = Infinity) {
  const i18n = state.i18n;
  const updates = [...incident.updates].reverse();
  const shown = updates.slice(0, maxUpdates);

  const rows = shown
    .map((update) => {
      const resolved = update.type === 'resolved';
      const textHtml = renderMarkdown(update.text) || `<p>${escapeHtml(updateDefaultText(update, incident, i18n))}</p>`;
      return `
        <div class="update${resolved ? ' is-resolved' : ''}">
          <div class="update-rail">${resolved ? `<span class="update-badge">${statusIcon('up', 16)}</span>` : '<span class="update-dot"></span>'}</div>
          <div class="update-content">
            <span class="update-label">${escapeHtml(updateLabel(update, incident, i18n))}</span>
            <div class="update-text">${textHtml}</div>
            <time class="update-date" datetime="${escapeHtml(update.createdAt)}">${escapeHtml(i18n.dateTime(update.createdAt))}</time>
          </div>
        </div>`;
    })
    .join('');

  const hidden = updates.length - shown.length;
  const more = hidden > 0
    ? `<a class="updates-more" href="#/incident/${encodeURIComponent(incident.id)}">${escapeHtml(i18n.t('notices.moreUpdates', { count: updates.length }))} ${icon('arrowRight', 12)}</a>`
    : '';

  return `<div class="timeline">${rows}</div>${more}`;
}

function incidentChip(incident) {
  const i18n = state.i18n;
  if (incident.state === 'open') {
    const kind = incident.type === 'outage' ? 'down' : incident.type === 'maintenance' ? 'maintenance' : 'degraded';
    return `<span class="state-chip state-chip-open st-text-${kind}">${escapeHtml(i18n.t('notices.open'))}</span>`;
  }
  return `<span class="state-chip state-chip-closed">${escapeHtml(incident.type === 'maintenance' ? i18n.t('notices.completed') : i18n.t('notices.resolved'))}</span>`;
}

function renderIncidentMeta(incident) {
  const i18n = state.i18n;
  const parts = [`<span>${escapeHtml(i18n.t('incidentPage.openedOn', { when: i18n.dateTime(incident.createdAt) }))}</span>`];
  if (incident.closedAt) {
    const key = incident.type === 'maintenance' ? 'incidentPage.closedOnMaintenance' : 'incidentPage.closedOn';
    parts.push(`<span>${escapeHtml(i18n.t(key, { when: i18n.dateTime(incident.closedAt) }))}</span>`);
    const minutes = (new Date(incident.closedAt).getTime() - new Date(incident.createdAt).getTime()) / 60000;
    parts.push(`<span>${escapeHtml(i18n.t('incidentPage.duration', { value: i18n.duration(minutes) }))}</span>`);
  } else {
    parts.push(`<span>${escapeHtml(i18n.t('incidentPage.ongoing', { when: i18n.timeAgo(incident.createdAt) }))}</span>`);
  }
  return `<div class="incident-meta">${icon('calendar', 13)}${parts.join('<span class="meta-sep">·</span>')}</div>`;
}

function renderIncidentCard(incident, { context = 'home' } = {}) {
  const i18n = state.i18n;
  const siteMap = new Map(state.data.sites.map((site) => [site.slug, site.name]));
  const kind = incident.type === 'outage' ? 'down' : incident.type === 'maintenance' ? 'maintenance' : 'degraded';
  const affected = incident.sites.map((slug) => siteMap.get(slug)).filter(Boolean);
  const chips = (affected.length ? affected : [i18n.t('notices.allServices')])
    .map((name) => `<span class="chip">${escapeHtml(name)}</span>`)
    .join('');
  const detail = context === 'detail';
  const maxUpdates = detail ? Infinity : context === 'home' ? 3 : 5;
  const url = safeUrl(incident.url);
  const titleHtml = detail
    ? `<h1 class="incident-title">${escapeHtml(incident.title)}</h1>`
    : `<h3 class="incident-title"><a href="#/incident/${encodeURIComponent(incident.id)}" data-incident-link>${escapeHtml(incident.title)}</a></h3>`;
  const foot = url
    ? `<div class="incident-foot"><a class="gh-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${icon('github', 14)} ${escapeHtml(
        incident.number ? i18n.t('notices.viewOnGitHub', { number: incident.number }) : i18n.t('notices.viewOnGitHubPlain'),
      )} ${icon('arrowUpRight', 12)}</a></div>`
    : '';

  return `
    <article class="incident-card${detail ? ' incident-detail' : ''}" ${detail ? '' : `data-incident-card data-incident-id="${escapeHtml(incident.id)}"`}>
      <div class="incident-head">
        <div class="incident-kicker">${statusIcon(kind, 14)}<span>${escapeHtml(i18n.t(`incidentTypes.${incident.type}`))}</span></div>
        ${incidentChip(incident)}
      </div>
      ${titleHtml}
      ${detail ? renderIncidentMeta(incident) : ''}
      <div class="incident-affected"><span class="affected-label">${escapeHtml(i18n.t('notices.affected'))}</span>${chips}</div>
      ${renderTimeline(incident, maxUpdates)}
      ${foot}
    </article>`;
}

/* ────────────────────────────── home view ────────────────────────────── */

function renderHome() {
  const data = state.data;
  const i18n = state.i18n;
  const period = currentPeriod();

  const groups = [];
  const groupMap = new Map();
  for (const site of data.sites) {
    const key = site.group || '';
    if (!groupMap.has(key)) {
      groupMap.set(key, []);
      groups.push({ key, sites: groupMap.get(key) });
    }
    groupMap.get(key).push(site);
  }

  const groupsHtml = groups
    .map(
      (group, index) => `
        <section class="services-group" aria-labelledby="group-title-${index}">
          <h2 class="section-label" id="group-title-${index}">${escapeHtml(group.key || i18n.t('sections.services'))}</h2>
          <div class="services-card">${group.sites.map((site) => renderServiceRow(site, period)).join('')}</div>
        </section>`,
    )
    .join('');

  const ordered = orderedIncidents(data);
  const recent = ordered.slice(0, 3);
  const noticesHtml = recent.length
    ? `${recent.map((incident) => renderIncidentCard(incident, { context: 'home' })).join('')}
       <div class="notices-foot"><a class="history-link" href="#/history">${escapeHtml(i18n.t('notices.showHistory'))} ${icon('arrowRight', 13)}</a></div>`
    : `<div class="empty-notices">
         <span class="empty-icon">${statusIcon('up', 20)}</span>
         <div><p class="empty-title">${escapeHtml(i18n.t('notices.emptyTitle'))}</p><p class="empty-text">${escapeHtml(i18n.t('notices.emptyText'))}</p></div>
       </div>`;

  refs.main.innerHTML = `
    ${renderBanner()}
    ${renderPeriodBar(period)}
    ${groupsHtml}
    <section class="notices-section" aria-labelledby="notices-title">
      <h2 class="section-label" id="notices-title">${escapeHtml(i18n.t('notices.label'))}</h2>
      ${noticesHtml}
    </section>`;
}

/* ────────────────────────────── history view ────────────────────────────── */

function monthBounds() {
  const now = new Date();
  const nowIndex = monthIndex(now.getFullYear(), now.getMonth());
  const limits = state.data.incidents.map((incident) => {
    const date = new Date(incident.createdAt);
    return monthIndex(date.getFullYear(), date.getMonth());
  });
  const minIndex = limits.length ? Math.min(nowIndex, ...limits) : nowIndex;
  return { nowIndex, minIndex };
}

function eventsByLocalDay() {
  const map = new Map();
  const seen = new Set();
  for (const incident of state.data.incidents) {
    const keys = new Set([localDateKey(incident.createdAt)]);
    if (incident.closedAt) keys.add(localDateKey(incident.closedAt));
    for (const key of keys) {
      const dedupe = `${incident.id}|${key}`;
      if (seen.has(dedupe)) continue;
      seen.add(dedupe);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(incident);
    }
  }
  return map;
}

function severityOfEvents(events) {
  if (events.some((incident) => incident.type === 'outage')) return 'outage';
  if (events.some((incident) => incident.type === 'incident')) return 'incident';
  return 'maintenance';
}

function renderCalendar() {
  const i18n = state.i18n;
  const { year, month } = state.calMonth;
  const { nowIndex, minIndex } = monthBounds();
  const currentIndex = monthIndex(year, month);
  const canPrev = currentIndex > minIndex;
  const canNext = currentIndex < nowIndex;
  const byDay = eventsByLocalDay();
  const todayKey = localDateKey(new Date());

  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
  const eventDays = [...byDay.keys()].filter((key) => key.startsWith(monthPrefix));
  const monthIncidentCount = new Set(eventDays.flatMap((key) => (byDay.get(key) || []).map((incident) => incident.id))).size;

  const cells = [];
  for (let index = 0; index < offset; index += 1) cells.push('<span class="cal-day cal-empty" aria-hidden="true"></span>');
  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${monthPrefix}-${String(day).padStart(2, '0')}`;
    const events = byDay.get(key) || [];
    const isToday = key === todayKey;
    if (events.length) {
      const severity = severityOfEvents(events);
      const tipHtml = `<div class="tip-title">${escapeHtml(i18n.dayFull(key, { utc: false }))}</div>${events
        .map((incident) => {
          const kind = incident.type === 'outage' ? 'down' : incident.type === 'maintenance' ? 'maintenance' : 'degraded';
          return `<div class="tip-event">${statusIcon(kind, 13)}<span>${escapeHtml(incident.title)}</span></div>`;
        })
        .join('')}`;
      const aria = i18n.t('history.dayWithEvents', {
        date: i18n.dayFull(key, { utc: false }),
        titles: events.map((incident) => incident.title).join(', '),
      });
      cells.push(
        `<a class="cal-day cal-event cal-event-${severity}${isToday ? ' is-today' : ''}" href="#/incident/${encodeURIComponent(events[0].id)}" data-tip="${escapeHtml(encodeTip(tipHtml))}" aria-label="${escapeHtml(aria)}">${day}</a>`,
      );
    } else {
      cells.push(`<span class="cal-day${isToday ? ' is-today' : ''}">${day}</span>`);
    }
  }

  const uptimes = state.data.sites.map((site) => site.uptime?.d90).filter((value) => value !== null && value !== undefined);
  const averageUptime = uptimes.length ? uptimes.reduce((sum, value) => sum + value, 0) / uptimes.length : null;
  const eventText = monthIncidentCount === 0
    ? i18n.t('history.noEventsThisMonth')
    : i18n.tn('history.eventsThisMonth', monthIncidentCount);

  return `
    <section class="calendar-card" aria-labelledby="calendar-title">
      <div class="calendar-head">
        <div>
          <h2 class="calendar-title" id="calendar-title">${escapeHtml(i18n.t('history.calendarTitle'))}</h2>
          <p class="calendar-month">${escapeHtml(i18n.calendarMonth(year, month))}</p>
        </div>
        <div class="calendar-nav">
          <button type="button" class="period-btn" data-action="calendar-prev" aria-label="${escapeHtml(i18n.t('history.prevMonth'))}" ${canPrev ? '' : 'disabled'}>${icon('chevronLeft', 15)}</button>
          <button type="button" class="period-btn" data-action="calendar-next" aria-label="${escapeHtml(i18n.t('history.nextMonth'))}" ${canNext ? '' : 'disabled'}>${icon('chevronRight', 15)}</button>
        </div>
      </div>
      <div class="calendar-body">
        <div class="calendar-grid" role="group" aria-label="${escapeHtml(i18n.t('history.calendarAria', { month: i18n.calendarMonth(year, month) }))}">
          ${i18n.weekdays.map((day) => `<span class="cal-weekday" aria-hidden="true">${escapeHtml(day)}</span>`).join('')}
          ${cells.join('')}
        </div>
        <aside class="calendar-side">
          <div class="cal-stat">
            <span class="cal-stat-label">${escapeHtml(i18n.t('history.eventsThisMonthLabel'))}</span>
            <strong class="cal-stat-value cal-stat-value-sm">${escapeHtml(eventText)}</strong>
          </div>
          <div class="cal-stat">
            <span class="cal-stat-label">${escapeHtml(i18n.t('history.avgUptimeLabel'))}</span>
            <strong class="cal-stat-value">${escapeHtml(i18n.percent(averageUptime))}</strong>
          </div>
          <ul class="cal-legend">
            <li><span class="legend-ring legend-incident"></span>${escapeHtml(i18n.t('history.legendIncident'))}</li>
            <li><span class="legend-ring legend-outage"></span>${escapeHtml(i18n.t('history.legendOutage'))}</li>
            <li><span class="legend-ring legend-maintenance"></span>${escapeHtml(i18n.t('history.legendMaintenance'))}</li>
            <li><span class="legend-today"></span>${escapeHtml(i18n.t('history.legendToday'))}</li>
          </ul>
        </aside>
      </div>
    </section>`;
}

function renderHistoryGroups(ordered) {
  const i18n = state.i18n;
  const active = ordered.filter((incident) => incident.state === 'open');
  const closed = ordered
    .filter((incident) => incident.state !== 'open')
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  const sections = [];
  if (active.length) {
    sections.push(`
      <div class="month-group">
        <div class="month-heading"><h3>${escapeHtml(i18n.t('notices.open'))}</h3><span class="month-count">${active.length}</span><span class="month-line"></span></div>
        ${active.map((incident) => renderIncidentCard(incident, { context: 'history' })).join('')}
      </div>`);
  }

  const groups = new Map();
  for (const incident of closed) {
    const date = new Date(incident.createdAt);
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(incident);
  }
  for (const key of [...groups.keys()].sort().reverse()) {
    const list = groups.get(key);
    sections.push(`
      <div class="month-group">
        <div class="month-heading"><h3>${escapeHtml(i18n.monthYearFromKey(key))}</h3><span class="month-count">${list.length}</span><span class="month-line"></span></div>
        ${list.map((incident) => renderIncidentCard(incident, { context: 'history' })).join('')}
      </div>`);
  }
  return sections.join('');
}

function renderHistory() {
  const data = state.data;
  const i18n = state.i18n;
  const ordered = orderedIncidents(data);
  const disabledCalendar = data.config.showCalendar === false;

  refs.main.innerHTML = `
    <div class="page-head">
      <a class="back-link" href="#/">${icon('arrowLeft', 14)} ${escapeHtml(i18n.t('history.back'))}</a>
      <h1 class="page-title">${escapeHtml(i18n.t('history.title'))}</h1>
      <p class="page-sub">${escapeHtml(i18n.tn('history.subtitle', data.incidents.length))}</p>
    </div>
    ${disabledCalendar ? '' : renderCalendar()}
    <section class="history-section" aria-labelledby="history-list-title">
      <h2 class="section-label" id="history-list-title">${escapeHtml(i18n.t('history.listTitle'))}</h2>
      ${ordered.length
        ? renderHistoryGroups(ordered)
        : `<div class="empty-notices"><span class="empty-icon">${statusIcon('up', 20)}</span><div><p class="empty-title">${escapeHtml(i18n.t('history.emptyTitle'))}</p><p class="empty-text">${escapeHtml(i18n.t('history.emptyText'))}</p></div></div>`}
    </section>`;
}

/* ────────────────────────────── incident view ────────────────────────────── */

function renderIncident() {
  const data = state.data;
  const i18n = state.i18n;
  const incident = data.incidents.find((item) => item.id === state.route.id);
  if (!incident) {
    refs.main.innerHTML = `
      <div class="page-head">
        <a class="back-link" href="#/history">${icon('arrowLeft', 14)} ${escapeHtml(i18n.t('incidentPage.backHistory'))}</a>
        <h1 class="page-title">${escapeHtml(i18n.t('incidentPage.notFoundTitle'))}</h1>
        <p class="page-sub">${escapeHtml(i18n.t('incidentPage.notFoundText'))}</p>
      </div>`;
    return;
  }
  const url = safeUrl(incident.url);
  refs.main.innerHTML = `
    <div class="page-head page-head-compact">
      <a class="back-link" href="#/history">${icon('arrowLeft', 14)} ${escapeHtml(i18n.t('incidentPage.backHistory'))}</a>
    </div>
    ${renderIncidentCard(incident, { context: 'detail' })}
    ${url ? '' : `<p class="detail-note">${icon('info', 14)} ${escapeHtml(i18n.t('incidentPage.demoNote'))}</p>`}`;
}

/* ────────────────────────────── error view ────────────────────────────── */

function renderError() {
  const i18n = state.i18n;
  refs.main.innerHTML = `
    <div class="error-card">
      <span class="error-icon">${icon('info', 22)}</span>
      <h1>${escapeHtml(i18n.t('errors.title'))}</h1>
      <p>${escapeHtml(i18n.t('errors.text'))}</p>
      <button type="button" class="btn btn-primary" data-action="retry">${icon('activity', 15)} ${escapeHtml(i18n.t('errors.retry'))}</button>
    </div>`;
}

/* ────────────────────────────── modals ────────────────────────────── */

function openModal(html, { wide = false, size = '' } = {}) {
  refs.modal.innerHTML = html;
  if (!refs.modal.open) refs.modal.showModal();
  document.documentElement.classList.add('has-modal');
  const shell = refs.modal.querySelector('.modal-shell');
  if (shell) {
    shell.classList.toggle('modal-shell-wide', wide);
    if (size) shell.classList.add(`modal-shell-${size}`);
  }
  refs.modal.querySelector('.modal-card')?.scrollTo(0, 0);
}

function closeModal() {
  hideTip();
  if (refs.modal.open) refs.modal.close();
  else cleanupModal();
}

function cleanupModal() {
  destroyChart(refs.modal.querySelector('#service-chart'));
  state.modal = null;
  refs.modal.innerHTML = '';
  document.documentElement.classList.remove('has-modal');
}

function closeButton(i18n) {
  return `<button type="button" class="modal-close" data-action="close-modal" aria-label="${escapeHtml(i18n.t('common.close'))}">${icon('x', 18)}</button>`;
}

function statusPill(site) {
  const i18n = state.i18n;
  const kind = normalizeStatus(site.status);
  const key = ['up', 'degraded', 'down', 'maintenance'].includes(site.status) ? site.status : 'unknown';
  return `<span class="state-pill pill-${kind}">${escapeHtml(i18n.t(`status.site.${key}`))}</span>`;
}

function serviceChartPoints(site, range) {
  if (range === '24h') {
    const since = Date.now() - 24 * 60 * 60 * 1000;
    return (site.checks || [])
      .filter((check) => new Date(check.t).getTime() >= since)
      .map((check) => ({ t: new Date(check.t).getTime(), ms: check.ms, daily: false }));
  }
  if (range === '7d') {
    return (site.checks || []).map((check) => ({ t: new Date(check.t).getTime(), ms: check.ms, daily: false }));
  }
  return (site.days || []).slice(-30).map((day) => ({
    t: Date.parse(`${day.date}T12:00:00Z`),
    ms: day.ms,
    daily: true,
  }));
}

function refreshServiceChart() {
  if (!state.modal || state.modal.type !== 'service') return;
  const site = siteBySlug(state.modal.slug);
  const container = refs.modal.querySelector('#service-chart');
  if (!site || !container) return;
  const i18n = state.i18n;
  refs.modal.querySelectorAll('[data-action="chart-range"]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.range === state.chartRange));
  });
  const points = serviceChartPoints(site, state.chartRange);
  const average = points.length ? points.reduce((sum, point) => sum + point.ms, 0) / points.length : null;
  const rangeKey = state.chartRange === '24h' ? 'range24h' : state.chartRange === '7d' ? 'range7d' : 'range30d';
  const rangeLabel = i18n.t(`serviceModal.${rangeKey}`);
  const formatX = state.chartRange === '24h'
    ? (timestamp) => i18n.time(new Date(timestamp).toISOString())
    : state.chartRange === '7d'
      ? (timestamp) => i18n.weekdayDay(new Date(timestamp).toISOString())
      : (timestamp) => i18n.dateShort(new Date(timestamp).toISOString());

  mountResponseChart(container, points, {
    height: 200,
    emptyText: i18n.t('serviceModal.chartEmpty'),
    unit: 'ms',
    ariaLabel: i18n.t('serviceModal.chartAria', {
      name: site.name,
      range: rangeLabel,
      avg: average === null ? '—' : i18n.ms(average),
    }),
    formatY: (value) => i18n.number(Math.round(value)),
    formatX,
    tooltip: (point) => {
      const dateLine = state.chartRange === '30d'
        ? i18n.dayMonth(new Date(point.t).toISOString().slice(0, 10))
        : i18n.dateTimeWeekday(new Date(point.t).toISOString());
      const suffix = state.chartRange === '30d' ? `<div class="chart-tip-sub">${escapeHtml(i18n.t('serviceModal.chartDailySuffix'))}</div>` : '';
      return `<div class="chart-tip-value">${escapeHtml(i18n.ms(point.ms))}</div><div class="chart-tip-date">${escapeHtml(dateLine)}</div>${suffix}`;
    },
  });
}

function recentChecksHtml(site) {
  const i18n = state.i18n;
  const checks = (site.checks || []).slice(-6).reverse();
  if (!checks.length) return `<p class="modal-note">${escapeHtml(i18n.t('serviceModal.noChecks'))}</p>`;
  return `<ul class="check-list">${checks
    .map((check) => {
      const statusKey = ['up', 'degraded', 'down', 'maintenance'].includes(check.s) ? check.s : 'unknown';
      const code = check.c > 0 ? `HTTP ${check.c}` : i18n.t('serviceModal.checkNetwork');
      return `<li class="check-row">
        <span class="check-main">${statusIcon(check.s, 15)}<span class="check-state">${escapeHtml(i18n.t(`status.site.${statusKey}`))}</span><time class="check-time" datetime="${escapeHtml(check.t)}">${escapeHtml(i18n.dateTimeShort(check.t))}</time></span>
        <span class="check-meta"><span class="check-code">${escapeHtml(code)}</span><strong class="check-ms">${escapeHtml(i18n.ms(check.ms))}</strong></span>
      </li>`;
    })
    .join('')}</ul>`;
}

function serviceModalHtml(site) {
  const i18n = state.i18n;
  const data = state.data;
  const repoUrl = safeUrl(data.config.repo?.url);
  const url = safeUrl(site.url);
  const chartBlock = data.config.showResponseTime === false
    ? ''
    : `<section class="modal-section">
        <div class="modal-section-head">
          <h3>${escapeHtml(i18n.t('serviceModal.chartTitle'))}</h3>
          <div class="mini-tabs" role="group" aria-label="${escapeHtml(i18n.t('serviceModal.chartTitle'))}">
            ${[
              ['24h', 'range24h'],
              ['7d', 'range7d'],
              ['30d', 'range30d'],
            ]
              .map(([value, key]) => `<button type="button" data-action="chart-range" data-range="${value}" aria-pressed="${state.chartRange === value}">${escapeHtml(i18n.t(`serviceModal.${key}`))}</button>`)
              .join('')}
          </div>
        </div>
        <div id="service-chart" class="chart"></div>
      </section>`;

  const uptimeCells = [
    ['h24', site.uptime?.h24],
    ['d7', site.uptime?.d7],
    ['d30', site.uptime?.d30],
    ['d90', site.uptime?.d90],
    ['all', site.uptime?.all],
  ]
    .map(([key, value]) => `<div class="uptime-cell"><span class="uptime-cell-label">${escapeHtml(i18n.t(`serviceModal.${key}`))}</span><strong class="uptime-cell-value">${escapeHtml(i18n.percent(value))}</strong></div>`)
    .join('');

  const footer = repoUrl && site.startTime
    ? `<a class="modal-link" href="${escapeHtml(`${repoUrl}/commits/HEAD/history/${site.slug}.yml`)}" target="_blank" rel="noopener noreferrer">${icon('github', 14)} ${escapeHtml(i18n.t('serviceModal.viewHistory'))} ${icon('arrowUpRight', 12)}</a>`
    : `<span class="modal-note">${escapeHtml(i18n.t('serviceModal.demoNote'))}</span>`;

  return `
    <div class="modal-shell modal-shell-wide">
      ${closeButton(i18n)}
      <div class="modal-card">
        <div class="svc-modal-head">
          <div class="svc-modal-title">
            ${statusIcon(site.status, 22)}
            <h2 id="modal-title">${escapeHtml(site.name)}</h2>
            ${statusPill(site)}
          </div>
          ${site.description ? `<p class="modal-desc">${escapeHtml(site.description)}</p>` : ''}
          ${site.comment ? `<p class="modal-desc">${escapeHtml(i18n.t('serviceModal.commentLabel'))} : ${escapeHtml(site.comment)}</p>` : ''}
          ${site.ip ? `<p class="svc-ip"><span>${escapeHtml(i18n.t('serviceModal.ipLabel'))} : ${escapeHtml(site.ip)}</span></p>` : ''}
          ${url ? `<a class="svc-url" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${icon('globe', 14)} <span>${escapeHtml(site.host || url)}</span> ${icon('arrowUpRight', 12)}</a>` : ''}
        </div>

        <div class="stat-grid">
          <div class="stat">
            <span class="stat-label">${escapeHtml(i18n.t('serviceModal.availabilityLabel'))}</span>
            <strong class="stat-value">${escapeHtml(i18n.percent(site.uptime?.d90))}</strong>
            <span class="stat-sub">${escapeHtml(i18n.t('serviceModal.availabilitySub'))}</span>
          </div>
          <div class="stat">
            <span class="stat-label">${escapeHtml(i18n.t('serviceModal.avgResponseLabel'))}</span>
            <strong class="stat-value">${escapeHtml(i18n.ms(site.avgResponseTime?.d7))}</strong>
            <span class="stat-sub">${escapeHtml(i18n.t('serviceModal.avgResponseSub'))}</span>
          </div>
          <div class="stat">
            <span class="stat-label">${escapeHtml(i18n.t('serviceModal.lastCheckLabel'))}</span>
            <strong class="stat-value stat-value-sm">${escapeHtml(site.lastUpdated ? i18n.timeAgo(site.lastUpdated) : '—')}</strong>
            <span class="stat-sub">${escapeHtml(site.lastUpdated ? i18n.time(site.lastUpdated) : '—')}</span>
          </div>
          <div class="stat">
            <span class="stat-label">${escapeHtml(i18n.t('serviceModal.httpCodeLabel'))}</span>
            <strong class="stat-value">${escapeHtml(site.code ? site.code : '—')}</strong>
            <span class="stat-sub">${escapeHtml(site.responseTime !== null && site.responseTime !== undefined ? i18n.ms(site.responseTime) : '—')}</span>
          </div>
        </div>

        ${chartBlock}

        <section class="modal-section">
          <h3>${escapeHtml(i18n.t('serviceModal.uptimeBreakdown'))}</h3>
          <div class="uptime-grid">${uptimeCells}</div>
        </section>

        <section class="modal-section">
          <h3>${escapeHtml(i18n.t('serviceModal.recentChecks'))}</h3>
          ${recentChecksHtml(site)}
        </section>

        <div class="modal-foot">${footer}</div>
      </div>
    </div>`;
}

function openServiceModal(slug) {
  const site = siteBySlug(slug);
  if (!site) return;
  hideTip();
  state.chartRange = '24h';
  state.modal = { type: 'service', slug };
  openModal(serviceModalHtml(site), { wide: true });
  refreshServiceChart();
}

/* ────────────────────────────── tooltip ────────────────────────────── */

function hideTip() {
  refs.tooltip.classList.remove('is-visible');
  refs.tooltip.setAttribute('aria-hidden', 'true');
  refs.tooltip.innerHTML = '';
}

function showTip(target) {
  const encoded = target.getAttribute('data-tip');
  if (!encoded) return;
  let html = '';
  try {
    html = decodeURIComponent(encoded);
  } catch {
    return;
  }
  refs.tooltip.innerHTML = html;
  refs.tooltip.classList.add('is-visible');
  refs.tooltip.setAttribute('aria-hidden', 'false');

  const rect = target.getBoundingClientRect();
  const tipRect = refs.tooltip.getBoundingClientRect();
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(8, Math.min(window.innerWidth - tipRect.width - 8, left));
  let top = rect.top - tipRect.height - 10;
  let placement = 'top';
  if (top < 8) {
    top = rect.bottom + 10;
    placement = 'bottom';
  }
  refs.tooltip.style.left = `${Math.round(left)}px`;
  refs.tooltip.style.top = `${Math.round(top)}px`;
  refs.tooltip.dataset.placement = placement;
}

/* ────────────────────────────── routing & render ────────────────────────────── */

function updateTitle() {
  if (!state.data) return;
  const i18n = state.i18n;
  const name = state.data.config.name;
  if (state.route.name === 'incident') {
    const incident = state.data.incidents.find((item) => item.id === state.route.id);
    document.title = incident ? `${incident.title} · ${name} Status` : `${i18n.t('incidentPage.notFoundTitle')} · ${name} Status`;
    return;
  }
  if (state.route.name === 'history') {
    document.title = `${i18n.t('history.title')} · ${name} Status`;
    return;
  }
  const overall = state.data.overall.status;
  const label = overall === 'operational'
    ? i18n.t('status.operational')
    : overall === 'unknown'
      ? i18n.t('status.unknown')
      : i18n.t(`status.${overall}`);
  document.title = `${name} Status · ${label}`;
}

function render() {
  state.route = getRoute();
  renderHeader();
  if (state.error && !state.data) {
    renderError();
    renderFooter();
    return;
  }
  if (!state.data) return;
  applyAccent();
  document.documentElement.lang = state.i18n.lang;
  updateTitle();
  if (state.route.name === 'history') renderHistory();
  else if (state.route.name === 'incident') renderIncident();
  else renderHome();
  renderFooter();
}

function renderSkeleton() {
  refs.main.innerHTML = `
    <div class="boot" aria-hidden="true">
      <div class="boot-banner skeleton"></div>
      <div class="boot-row"><div class="boot-tab skeleton"></div><div class="boot-range skeleton"></div></div>
      <div class="boot-label skeleton"></div>
      <div class="boot-card">
        ${[0, 1, 2].map(() => `<div class="boot-service"><div class="boot-service-top"><div class="boot-name skeleton"></div><div class="boot-pct skeleton"></div></div><div class="boot-bars skeleton"></div></div>`).join('')}
      </div>
    </div>`;
}

async function loadData({ silent = false } = {}) {
  if (!silent) {
    state.error = null;
    if (!state.data) {
      renderHeader();
      renderSkeleton();
    }
  }
  try {
    const response = await fetch('./data/status.json', { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const json = await response.json();
    if (!json || !Array.isArray(json.sites) || !json.config || !json.overall) {
      throw new Error('Format de données invalide');
    }
    const previous = state.data;
    const changed = !previous || previous.generatedAt !== json.generatedAt;
    state.data = json;
    state.i18n = makeI18n(json.config.language);
    state.error = null;
    if (state.calMonth === null) {
      const now = new Date();
      state.calMonth = { year: now.getFullYear(), month: now.getMonth() };
    }
    if (!silent || changed) {
      render();
      if (state.modal?.type === 'service' && refs.modal.open) refreshServiceChart();
    }
  } catch (error) {
    if (silent && state.data) return;
    state.error = error;
    render();
  }
}

function shiftCalendar(delta) {
  const { year, month } = state.calMonth;
  const next = new Date(year, month + delta, 1);
  const { nowIndex, minIndex } = monthBounds();
  const index = monthIndex(next.getFullYear(), next.getMonth());
  if (index < minIndex || index > nowIndex) return;
  state.calMonth = { year: next.getFullYear(), month: next.getMonth() };
  hideTip();
  renderHistory();
}

/* ────────────────────────────── events ────────────────────────────── */

function handleAction(element) {
  const action = element.dataset.action;
  switch (action) {
    case 'toggle-theme':
      toggleTheme();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'open-service':
      openServiceModal(element.dataset.slug);
      break;
    case 'set-range': {
      const range = Number(element.dataset.range) === 30 ? 30 : 90;
      if (range !== state.range) {
        state.range = range;
        state.offset = 0;
        hideTip();
        render();
      }
      break;
    }
    case 'period-prev':
      if (canGoPrev()) {
        state.offset += 1;
        hideTip();
        render();
      }
      break;
    case 'period-next':
      if (state.offset > 0) {
        state.offset -= 1;
        hideTip();
        render();
      }
      break;
    case 'chart-range':
      if (['24h', '7d', '30d'].includes(element.dataset.range)) {
        state.chartRange = element.dataset.range;
        refreshServiceChart();
      }
      break;
    case 'calendar-prev':
      shiftCalendar(-1);
      break;
    case 'calendar-next':
      shiftCalendar(1);
      break;
    case 'retry':
      loadData();
      break;
    default:
      break;
  }
}

document.addEventListener('click', (event) => {
  const actionElement = event.target.closest?.('[data-action]');
  if (actionElement) {
    if (actionElement.disabled) return;
    handleAction(actionElement);
    return;
  }
  const card = event.target.closest?.('[data-incident-card]');
  if (card && !event.target.closest('a, button')) {
    window.location.hash = `#/incident/${encodeURIComponent(card.dataset.incidentId)}`;
  }
});

refs.modal.addEventListener('click', (event) => {
  if (event.target === refs.modal) closeModal();
});
refs.modal.addEventListener('close', cleanupModal);

function tipTarget(event) {
  return event.target && event.target.closest ? event.target.closest('[data-tip]') : null;
}

document.addEventListener('pointerover', (event) => {
  const target = tipTarget(event);
  if (target && !target.contains(event.relatedTarget)) showTip(target);
});
document.addEventListener('pointerout', (event) => {
  const target = tipTarget(event);
  if (target && !target.contains(event.relatedTarget)) hideTip();
});
document.addEventListener('focusin', (event) => {
  const target = tipTarget(event);
  if (target) showTip(target);
});
document.addEventListener('focusout', (event) => {
  const target = tipTarget(event);
  if (target) hideTip();
});
window.addEventListener('scroll', hideTip, true);
window.addEventListener('resize', hideTip);

window.addEventListener('hashchange', () => {
  const next = getRoute();
  const same = next.name === state.route.name && next.id === state.route.id;
  closeModal();
  hideTip();
  state.route = next;
  state.offset = 0;
  state.chartRange = '24h';
  render();
  if (!same) window.scrollTo(0, 0);
});

/* ────────────────────────────── boot ────────────────────────────── */

async function init() {
  setThemeColorMeta(document.documentElement.getAttribute('data-theme') || 'light');
  renderHeader();
  await loadData();
  window.setInterval(() => loadData({ silent: true }), 60000);
}

init();
