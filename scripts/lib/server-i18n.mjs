const STRINGS = {
  fr: {
    unavailable: (site) => `Le service **${site}** ne répond pas correctement.`,
    unavailableCode: (site, code) => `Le service **${site}** ne répond pas correctement (HTTP ${code}).`,
    unavailableNetwork: (site) => `Le service **${site}** ne répond pas (délai dépassé ou erreur réseau).`,
    degraded: (site, ms, max) =>
      `Le service **${site}** répond plus lentement que prévu (${ms} ms, seuil de ${max} ms).`,
    issueFooter: (date) =>
      `**Vérifié le :** ${date} (UTC)\n\nAjoutez un commentaire pour publier une mise à jour sur la page de statut. Préfixe possible : \`[Identified]\`, \`[Monitoring]\`, \`[Resolved]\`, ou \`[Update]\` pour une mise à jour libre.`,
    severityUp: (site) => `Le service **${site}** est désormais indisponible.`,
    severityDown: (site) => `Le service **${site}** répond de nouveau, avec des performances dégradées.`,
    resolved: (site, code, ms) =>
      code > 0
        ? `${site} répond de nouveau normalement (HTTP ${code} en ${ms} ms).`
        : `${site} répond de nouveau normalement.`,
    closedWithoutComment: 'Incident clôturé.',
    siteLabel: 'Service',
    responseLabel: 'Réponse',
    autoTitle: {
      outage: (site) => `${site} — Service indisponible`,
      degraded: (site) => `${site} — Performances dégradées`,
    },
  },
  en: {
    unavailable: (site) => `The **${site}** service is not responding correctly.`,
    unavailableCode: (site, code) => `The **${site}** service is not responding correctly (HTTP ${code}).`,
    unavailableNetwork: (site) => `The **${site}** service is not responding (timeout or network error).`,
    degraded: (site, ms, max) =>
      `The **${site}** service is responding slower than expected (${ms} ms, threshold ${max} ms).`,
    issueFooter: (date) =>
      `**Checked at:** ${date} (UTC)\n\nAdd a comment to publish an update on the status page. Optional prefix: \`[Identified]\`, \`[Monitoring]\`, \`[Resolved]\`, or \`[Update]\` for a free-form update.`,
    severityUp: (site) => `The **${site}** service is now unavailable.`,
    severityDown: (site) => `The **${site}** service is responding again, with degraded performance.`,
    resolved: (site, code, ms) =>
      code > 0
        ? `${site} is responding normally again (HTTP ${code} in ${ms} ms).`
        : `${site} is responding normally again.`,
    closedWithoutComment: 'Incident closed.',
    siteLabel: 'Service',
    responseLabel: 'Response',
    autoTitle: {
      outage: (site) => `${site} — Service unavailable`,
      degraded: (site) => `${site} — Degraded performance`,
    },
  },
};

export function serverStrings(lang) {
  return STRINGS[lang === 'en' ? 'en' : 'fr'];
}
