const STROKE_ICONS = {
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z"/>',
  github:
    '<path d="M9 19c-4.3 1.4-4.3-2.5-6-3m12 5v-3.5c0-1 .1-1.4-.5-2 2.8-.3 5.5-1.4 5.5-6a4.6 4.6 0 0 0-1.3-3.2 4.2 4.2 0 0 0-.1-3.2s-1.1-.3-3.5 1.3a12.3 12.3 0 0 0-6.2 0C6.5 2.8 5.4 3.1 5.4 3.1a4.2 4.2 0 0 0-.1 3.2A4.6 4.6 0 0 0 4 9.5c0 4.6 2.7 5.7 5.5 6-.6.6-.6 1.2-.5 2V21"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  arrowUpRight: '<path d="M7 17 17 7M7 7h10v10"/>',
  arrowLeft: '<path d="M19 12H5m7-7-7 7 7 7"/>',
  arrowRight: '<path d="M5 12h14m-7-7 7 7-7 7"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  calendar:
    '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  external: '<path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
  globe:
    '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/>',
  activity: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  check: '<path d="m5 12 4.5 4.5L19 7"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 7 10 6 10-6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><path d="m9 12 2 2 4-4"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  wrench:
    '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
};

export function icon(name, size = 16, className = '') {
  const paths = STROKE_ICONS[name] || STROKE_ICONS.info;
  return `<svg class="ic ${className}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function normalizeStatus(status) {
  if (status === 'operational' || status === 'up') return 'up';
  if (status === 'degraded' || status === 'incident') return 'degraded';
  if (status === 'outage' || status === 'down') return 'down';
  if (status === 'maintenance') return 'maintenance';
  return 'unknown';
}

export function statusIcon(status, size = 18, className = '') {
  const kind = normalizeStatus(status);
  const common = `class="ic ic-status st-${kind} ${className}" width="${size}" height="${size}" viewBox="0 0 20 20" aria-hidden="true"`;
  if (kind === 'up') {
    return `<svg ${common}><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M6 10.2l2.65 2.65 5.35-5.5" fill="none" stroke="var(--icon-ink, #fff)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  if (kind === 'degraded') {
    return `<svg ${common}><path d="M9.12 2.55a1.03 1.03 0 0 1 1.76 0l7.15 12.9a1 1 0 0 1-.88 1.47H2.85a1 1 0 0 1-.88-1.47l7.15-12.9z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M10 7.1v4" fill="none" stroke="var(--icon-ink, #fff)" stroke-width="1.9" stroke-linecap="round"/><circle cx="10" cy="13.7" r="1.05" fill="var(--icon-ink, #fff)"/></svg>`;
  }
  if (kind === 'down') {
    return `<svg ${common}><circle cx="10" cy="10" r="9" fill="currentColor"/><path d="M7.1 7.1l5.8 5.8M12.9 7.1l-5.8 5.8" fill="none" stroke="var(--icon-ink, #fff)" stroke-width="1.9" stroke-linecap="round"/></svg>`;
  }
  if (kind === 'maintenance') {
    return `<svg ${common}><rect x="1" y="1" width="18" height="18" rx="5" fill="currentColor"/><g transform="translate(3.05 3.05) scale(0.58)" fill="none" stroke="var(--icon-ink, #fff)" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></g></svg>`;
  }
  return `<svg ${common}><circle cx="10" cy="10" r="9" fill="currentColor" opacity=".35"/><path d="M7.8 7.8a2.35 2.35 0 1 1 3.55 2.1c-.85.5-1.35 1-1.35 2" fill="none" stroke="var(--icon-ink, #fff)" stroke-width="1.8" stroke-linecap="round"/><circle cx="10" cy="14.2" r="1" fill="var(--icon-ink, #fff)"/></svg>`;
}

export function brandMark(size = 30) {
  return `<svg class="brand-mark" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="currentColor"/><path d="M6.5 17.5h4.2l2.7-6.6 4.4 11 2.6-6.1h5.1" fill="none" stroke="var(--bg)" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="25.3" cy="15.8" r="1.7" fill="var(--accent)"/></svg>`;
}
