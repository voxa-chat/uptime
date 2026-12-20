const STRINGS = {
  fr: {
    common: {
      close: 'Fermer',
      back: 'Retour',
      retry: 'Réessayer',
      viewDetails: 'Voir les détails',
      demo: 'Démo',
    },
    header: {
      alerts: 'Recevoir les alertes',
      alertsShort: 'Alertes',
      goTo: 'Visiter',
      home: 'Accueil',
      themeToLight: 'Passer en mode clair',
      themeToDark: 'Passer en mode sombre',
      github: 'Ouvrir le dépôt GitHub',
    },
    status: {
      operational: 'Opérationnel',
      degraded: 'Dégradé',
      outage: 'Panne',
      maintenance: 'Maintenance',
      unknown: 'En attente',
      site: {
        up: 'Opérationnel',
        degraded: 'Dégradé',
        down: 'Indisponible',
        maintenance: 'Maintenance',
        unknown: 'En attente',
      },
    },
    banner: {
      allOperational: 'Tous les systèmes sont opérationnels',
      sitesWatchedOne: '{count} service surveillé',
      sitesWatchedMany: '{count} services surveillés',
      lastCheck: 'Dernière vérification {when}',
      lastCheckLabel: 'Dernière vérification : {when}',
      activeSince: 'Depuis {when}',
      seeIncident: 'Voir les détails de l’incident',
      seeMaintenance: 'Voir les détails de la maintenance',
      seeDetails: 'Voir les détails',
      multipleActive: 'Plusieurs événements sont en cours',
      multipleCountOne: '{count} événement en cours',
      multipleCountMany: '{count} événements en cours',
      degradedGeneric: 'Certains services rencontrent des problèmes',
      outageGeneric: 'Un ou plusieurs services sont indisponibles',
      maintenanceGeneric: 'Une maintenance est en cours',
      unknownTitle: 'En attente des premières vérifications',
      unknownSub: 'Le premier contrôle sera lancé par GitHub Actions.',
    },
    sections: {
      services: 'Services',
    },
    controls: {
      rangeAria: 'Période affichée',
      d30: '30 jours',
      d90: '90 jours',
      prev: 'Période précédente',
      next: 'Période suivante',
    },
    service: {
      uptimeWord: 'de disponibilité',
      uptimeTitle: 'Disponibilité sur {days} jours',
      daysAgo: 'il y a {days} jours',
      today: 'aujourd’hui',
      noData: 'Aucune donnée',
      noDataShort: 'Pas de donnée',
      checksOne: '{count} vérification',
      checksMany: '{count} vérifications',
      uptimeTip: 'Disponibilité',
      responseTip: 'Temps de réponse moyen',
      viewDetails: 'Voir les détails de {name}',
      barAria: 'Disponibilité sur {range} jours : {value}',
    },
    notices: {
      label: 'Annonces récentes',
      emptyTitle: 'Aucun incident récent',
      emptyText: 'Tous les services ont fonctionné normalement. Les nouveaux incidents apparaîtront ici.',
      affected: 'Services affectés :',
      allServices: 'Tous les services',
      open: 'En cours',
      resolved: 'Résolu',
      completed: 'Terminée',
      viewOnGitHub: 'Voir le ticket #{number} sur GitHub',
      viewOnGitHubPlain: 'Voir sur GitHub',
      showHistory: 'Voir l’historique',
      moreUpdates: 'Voir les {count} mises à jour',
    },
    incidentTypes: {
      incident: 'Incident',
      outage: 'Panne',
      maintenance: 'Maintenance',
    },
    updateTypes: {
      investigating: 'Sous investigation',
      identified: 'Identifié',
      monitoring: 'Sous surveillance',
      resolved: 'Résolu',
      update: 'Mise à jour',
      maintenanceResolved: 'Terminée',
      closedDefault: 'Incident clôturé.',
      investigatingDefault: 'Nous enquêtons sur ce problème.',
      resolvedDefault: 'Le service fonctionne de nouveau normalement.',
      maintenanceDefault: 'Une maintenance planifiée est en cours.',
      maintenanceDoneDefault: 'La maintenance est terminée.',
      updateDefault: 'Mise à jour de l’incident.',
    },
    history: {
      back: 'Retour au statut',
      title: 'Historique',
      subtitleOne: '1 événement publié',
      subtitleMany: '{count} événements publiés',
      calendarTitle: 'Calendrier des incidents',
      prevMonth: 'Mois précédent',
      nextMonth: 'Mois suivant',
      eventsThisMonthLabel: 'Événements du mois',
      eventsThisMonthOne: '1 jour avec événement ce mois-ci',
      eventsThisMonthMany: '{count} jours avec événement ce mois-ci',
      noEventsThisMonth: 'Aucun événement ce mois-ci',
      avgUptimeLabel: 'Disponibilité moyenne (90 j)',
      legendIncident: 'Incident',
      legendOutage: 'Panne',
      legendMaintenance: 'Maintenance',
      legendToday: 'Aujourd’hui',
      listTitle: 'Tous les événements',
      emptyTitle: 'Aucun incident publié',
      emptyText: 'Lorsqu’un incident ou une maintenance sera publié sur GitHub, il apparaîtra ici.',
      calendarAria: 'Calendrier de {month}',
      dayWithEvents: '{date} : {titles}',
    },
    incidentPage: {
      backHistory: 'Retour à l’historique',
      openedOn: 'Ouvert le {when}',
      closedOn: 'Résolu le {when}',
      closedOnMaintenance: 'Terminée le {when}',
      ongoing: 'En cours depuis {when}',
      duration: 'Durée : {value}',
      viewTicket: 'Voir le ticket #{number} sur GitHub',
      demoNote: 'Aperçu local : cet incident provient des données de démonstration.',
      notFoundTitle: 'Incident introuvable',
      notFoundText: 'Cet incident n’existe pas ou n’est plus publié.',
      timelineTitle: 'Chronologie',
    },
    serviceModal: {
      availabilityLabel: 'Disponibilité',
      availabilitySub: 'Lissée sur 90 jours',
      avgResponseLabel: 'Réponse moyenne',
      avgResponseSub: 'Sur les 7 derniers jours',
      lastCheckLabel: 'Dernière vérification',
      httpCodeLabel: 'Code HTTP',
      chartTitle: 'Temps de réponse',
      range24h: '24 h',
      range7d: '7 j',
      range30d: '30 j',
      chartAria: 'Graphique du temps de réponse de {name} sur {range}. Moyenne : {avg}.',
      chartEmpty: 'Pas encore assez de données pour ce graphique.',
      chartDailySuffix: 'moyenne du jour',
      uptimeBreakdown: 'Disponibilité par période',
      h24: '24 h',
      d7: '7 jours',
      d30: '30 jours',
      d90: '90 jours',
      all: 'Total',
      recentChecks: 'Dernières vérifications',
      noChecks: 'Aucune vérification enregistrée.',
      checkNetwork: 'Erreur réseau',
      viewHistory: 'Voir l’historique Git sur GitHub',
      demoNote: 'Données de démonstration',
      ipLabel: 'Adresse IP',
      commentLabel: 'Commentaire',
      close: 'Fermer',
    },
    alerts: {
      title: 'Recevoir les alertes',
      intro: 'Les incidents sont publiés comme des tickets GitHub. Abonnez-vous pour recevoir chaque ouverture et chaque mise à jour par email.',
      watchTitle: 'Suivre les incidents sur GitHub',
      watchText: 'GitHub vous prévient à chaque nouvel incident et à chaque commentaire publié par l’équipe.',
      watchButton: 'S’abonner sur GitHub',
      issuesButton: 'Voir les incidents sur GitHub',
      stepsTitle: 'Comment faire',
      step1: 'Ouvrez la page du dépôt et cliquez sur « Watch ».',
      step2: 'Choisissez « Custom » puis cochez « Issues ».',
      step3: 'Validez : chaque incident arrivera dans votre boîte mail.',
      note: 'Aucun compte à créer ici : GitHub gère les alertes et les désinscriptions.',
      noRepoTitle: 'Alertes via GitHub',
      noRepoText: 'Cette page n’est pas encore reliée à un dépôt GitHub.',
      noRepoHint: 'Renseignez owner et repo dans .upptimerc.yml, puis relancez le workflow. Sur GitHub, ce bouton ouvre l’abonnement aux tickets du dépôt.',
      close: 'Fermer',
    },
    errors: {
      title: 'Impossible de charger l’état des services',
      text: 'Vérifiez votre connexion puis réessayez.',
      retry: 'Réessayer',
    },
    footer: {
      monitored: 'Surveillé par GitHub Actions toutes les {minutes} min',
      source: 'Code source',
      powered: 'Propulsé par Voxa Status',
      api: 'API JSON',
      apiDoc: 'Documentation API',
      demo: 'Données de démonstration',
      incidentsVia: 'Incidents via GitHub Issues',
    },
    time: {
      justNow: 'à l’instant',
      minAgo: 'il y a {count} min',
      hourAgo: 'il y a {count} h',
      dayAgo: 'il y a {count} j',
    },
  },
  en: {
    common: {
      close: 'Close',
      back: 'Back',
      retry: 'Try again',
      viewDetails: 'View details',
      demo: 'Demo',
    },
    header: {
      alerts: 'Get updates',
      alertsShort: 'Updates',
      goTo: 'Visit',
      home: 'Home',
      themeToLight: 'Switch to light mode',
      themeToDark: 'Switch to dark mode',
      github: 'Open the GitHub repository',
    },
    status: {
      operational: 'Operational',
      degraded: 'Degraded',
      outage: 'Outage',
      maintenance: 'Maintenance',
      unknown: 'Pending',
      site: {
        up: 'Operational',
        degraded: 'Degraded',
        down: 'Unavailable',
        maintenance: 'Maintenance',
        unknown: 'Pending',
      },
    },
    banner: {
      allOperational: 'All systems operational',
      sitesWatchedOne: '{count} service monitored',
      sitesWatchedMany: '{count} services monitored',
      lastCheck: 'Last check {when}',
      lastCheckLabel: 'Last check: {when}',
      activeSince: 'Since {when}',
      seeIncident: 'See incident details',
      seeMaintenance: 'See maintenance details',
      seeDetails: 'See details',
      multipleActive: 'Multiple events are in progress',
      multipleCountOne: '{count} active event',
      multipleCountMany: '{count} active events',
      degradedGeneric: 'Some services are experiencing issues',
      outageGeneric: 'One or more services are unavailable',
      maintenanceGeneric: 'Maintenance is in progress',
      unknownTitle: 'Waiting for the first checks',
      unknownSub: 'The first check will run on GitHub Actions.',
    },
    sections: {
      services: 'Services',
    },
    controls: {
      rangeAria: 'Displayed period',
      d30: '30 days',
      d90: '90 days',
      prev: 'Previous period',
      next: 'Next period',
    },
    service: {
      uptimeWord: 'uptime',
      uptimeTitle: 'Uptime over {days} days',
      daysAgo: '{days} days ago',
      today: 'today',
      noData: 'No data',
      noDataShort: 'No data',
      checksOne: '{count} check',
      checksMany: '{count} checks',
      uptimeTip: 'Uptime',
      responseTip: 'Average response time',
      viewDetails: 'View details for {name}',
      barAria: 'Uptime over {range} days: {value}',
    },
    notices: {
      label: 'Recent notices',
      emptyTitle: 'No recent incidents',
      emptyText: 'All services have been running normally. New incidents will show up here.',
      affected: 'Affected services:',
      allServices: 'All services',
      open: 'Ongoing',
      resolved: 'Resolved',
      completed: 'Completed',
      viewOnGitHub: 'View issue #{number} on GitHub',
      viewOnGitHubPlain: 'View on GitHub',
      showHistory: 'Show history',
      moreUpdates: 'View all {count} updates',
    },
    incidentTypes: {
      incident: 'Incident',
      outage: 'Outage',
      maintenance: 'Maintenance',
    },
    updateTypes: {
      investigating: 'Investigating',
      identified: 'Identified',
      monitoring: 'Monitoring',
      resolved: 'Resolved',
      update: 'Update',
      maintenanceResolved: 'Completed',
      closedDefault: 'Incident closed.',
      investigatingDefault: 'We are investigating this issue.',
      resolvedDefault: 'The service is responding normally again.',
      maintenanceDefault: 'Planned maintenance is in progress.',
      maintenanceDoneDefault: 'Maintenance is complete.',
      updateDefault: 'Incident update.',
    },
    history: {
      back: 'Back to status',
      title: 'History',
      subtitleOne: '1 published event',
      subtitleMany: '{count} published events',
      calendarTitle: 'Incident calendar',
      prevMonth: 'Previous month',
      nextMonth: 'Next month',
      eventsThisMonthLabel: 'Events this month',
      eventsThisMonthOne: '1 day with an event this month',
      eventsThisMonthMany: '{count} days with events this month',
      noEventsThisMonth: 'No events this month',
      avgUptimeLabel: 'Average uptime (90 d)',
      legendIncident: 'Incident',
      legendOutage: 'Outage',
      legendMaintenance: 'Maintenance',
      legendToday: 'Today',
      listTitle: 'All events',
      emptyTitle: 'No incidents published',
      emptyText: 'When an incident or maintenance is published on GitHub, it will show up here.',
      calendarAria: 'Calendar for {month}',
      dayWithEvents: '{date}: {titles}',
    },
    incidentPage: {
      backHistory: 'Back to history',
      openedOn: 'Opened on {when}',
      closedOn: 'Resolved on {when}',
      closedOnMaintenance: 'Completed on {when}',
      ongoing: 'Ongoing since {when}',
      duration: 'Duration: {value}',
      viewTicket: 'View issue #{number} on GitHub',
      demoNote: 'Local preview: this incident comes from demo data.',
      notFoundTitle: 'Incident not found',
      notFoundText: 'This incident does not exist or is no longer published.',
      timelineTitle: 'Timeline',
    },
    serviceModal: {
      availabilityLabel: 'Uptime',
      availabilitySub: 'Rolling 90 days',
      avgResponseLabel: 'Avg response time',
      avgResponseSub: 'Over the last 7 days',
      lastCheckLabel: 'Last check',
      httpCodeLabel: 'HTTP status',
      chartTitle: 'Response time',
      range24h: '24 h',
      range7d: '7 d',
      range30d: '30 d',
      chartAria: 'Response time chart for {name} over {range}. Average: {avg}.',
      chartEmpty: 'Not enough data for this chart yet.',
      chartDailySuffix: 'daily average',
      uptimeBreakdown: 'Uptime by period',
      h24: '24 h',
      d7: '7 days',
      d30: '30 days',
      d90: '90 days',
      all: 'All time',
      recentChecks: 'Recent checks',
      noChecks: 'No checks recorded yet.',
      checkNetwork: 'Network error',
      viewHistory: 'View Git history on GitHub',
      demoNote: 'Demo data',
      ipLabel: 'IP address',
      commentLabel: 'Comment',
      close: 'Close',
    },
    alerts: {
      title: 'Get updates',
      intro: 'Incidents are published as GitHub issues. Subscribe to get every new incident and every update by email.',
      watchTitle: 'Follow incidents on GitHub',
      watchText: 'GitHub notifies you for every new incident and every comment posted by the team.',
      watchButton: 'Subscribe on GitHub',
      issuesButton: 'View incidents on GitHub',
      stepsTitle: 'How it works',
      step1: 'Open the repository page and click “Watch”.',
      step2: 'Choose “Custom” and tick “Issues”.',
      step3: 'Save: every incident will land in your inbox.',
      note: 'No account to create here: GitHub handles alerts and unsubscribing.',
      noRepoTitle: 'Alerts through GitHub',
      noRepoText: 'This page is not connected to a GitHub repository yet.',
      noRepoHint: 'Set owner and repo in .upptimerc.yml, then run the workflow again. On GitHub, this button opens the repository issue subscription page.',
      close: 'Close',
    },
    errors: {
      title: 'Could not load service status',
      text: 'Check your connection and try again.',
      retry: 'Try again',
    },
    footer: {
      monitored: 'Monitored by GitHub Actions every {minutes} min',
      source: 'Source code',
      powered: 'Powered by Voxa Status',
      api: 'JSON API',
      apiDoc: 'API documentation',
      demo: 'Demo data',
      incidentsVia: 'Incidents via GitHub Issues',
    },
    time: {
      justNow: 'just now',
      minAgo: '{count} min ago',
      hourAgo: '{count} hr ago',
      hourAgoPlural: '{count} hr ago',
      dayAgo: '{count} day ago',
      dayAgoPlural: '{count} days ago',
    },
  },
};

function getPath(object, path) {
  return path.split('.').reduce((value, key) => (value == null ? undefined : value[key]), object);
}

function capitalize(value) {
  if (!value) return value;
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function stripDot(value) {
  return value.replace(/\.$/, '');
}

export function makeI18n(lang) {
  const code = lang === 'en' ? 'en' : 'fr';
  const locale = code === 'en' ? 'en-US' : 'fr-FR';
  const dict = STRINGS[code];

  const t = (key, vars = {}) => {
    const value = getPath(dict, key);
    if (typeof value === 'function') return value(vars);
    if (typeof value !== 'string') return key;
    return value.replace(/\{(\w+)\}/g, (_match, name) => (vars[name] ?? ''));
  };

  const tn = (base, count, vars = {}) => {
    const key = `${base}${count <= 1 ? 'One' : 'Many'}`;
    return t(key, { count, ...vars });
  };

  const formatterCache = new Map();
  function formatter(options) {
    const key = JSON.stringify(options);
    if (!formatterCache.has(key)) formatterCache.set(key, new Intl.DateTimeFormat(locale, options));
    return formatterCache.get(key);
  }

  function percent(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    const number = Number(value);
    let output;
    if (number >= 99.9995) output = '100';
    else if (number >= 99) output = number.toFixed(3);
    else output = number.toFixed(2);
    if (code === 'fr') output = output.replace('.', ',');
    return `${output}${code === 'fr' ? '\u00a0%' : '%'}`;
  }

  function ms(value) {
    if (value === null || value === undefined || Number.isNaN(Number(value))) return '—';
    return `${new Intl.NumberFormat(locale).format(Math.round(Number(value)))} ms`;
  }

  function number(value) {
    return new Intl.NumberFormat(locale).format(Number(value));
  }

  function dateTime(iso) {
    if (!iso) return '—';
    return formatter({ day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  }

  function dateTimeShort(iso) {
    if (!iso) return '—';
    const date = new Date(iso);
    const now = new Date();
    const sameDay = date.toDateString() === now.toDateString();
    if (sameDay) return formatter({ hour: 'numeric', minute: '2-digit' }).format(date);
    return formatter({ day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(date);
  }

  function dateTimeWeekday(iso) {
    if (!iso) return '—';
    return formatter({ weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  }

  function dateShort(iso) {
    if (!iso) return '—';
    return formatter({ day: 'numeric', month: 'short' }).format(new Date(iso));
  }

  function time(iso) {
    if (!iso) return '—';
    return formatter({ hour: 'numeric', minute: '2-digit' }).format(new Date(iso));
  }

  function utcDate(key) {
    const [year, month, day] = String(key).split('-').map(Number);
    return new Date(Date.UTC(year, (month || 1) - 1, day || 1, 12));
  }

  function localDate(key) {
    const [year, month, day] = String(key).split('-').map(Number);
    return new Date(year, (month || 1) - 1, day || 1, 12);
  }

  function dayMonth(key, { year = false } = {}) {
    return formatter({
      day: 'numeric',
      month: 'short',
      ...(year ? { year: 'numeric' } : {}),
      timeZone: 'UTC',
    }).format(utcDate(key));
  }

  function dayFull(key, { utc = true } = {}) {
    return formatter({
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(utc ? { timeZone: 'UTC' } : {}),
    }).format(utc ? utcDate(key) : localDate(key));
  }

  function periodLabel(startKey, endKey) {
    const start = utcDate(startKey);
    const end = utcDate(endKey);
    const crossYear = start.getUTCFullYear() !== end.getUTCFullYear();
    return `${dayMonth(startKey, { year: crossYear })} – ${dayMonth(endKey, { year: true })}`;
  }

  function calendarMonth(year, month) {
    return capitalize(formatter({ month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(year, month, 1, 12))));
  }

  function monthYearFromKey(key) {
    const [year, month] = String(key).split('-').map(Number);
    return calendarMonth(year, (month || 1) - 1);
  }

  const weekdays = Array.from({ length: 7 }, (_value, index) => {
    const label = formatter({ weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, 0, 1 + index, 12)));
    return capitalize(stripDot(label));
  });

  function timeAgo(iso) {
    if (!iso) return '—';
    const diff = Date.now() - new Date(iso).getTime();
    if (!Number.isFinite(diff)) return '—';
    const abs = Math.abs(diff);
    if (abs < 45000) return t('time.justNow');
    if (abs < 3600000) {
      return t('time.minAgo', { count: Math.max(1, Math.round(diff / 60000)) });
    }
    if (abs < 86400000) {
      return t('time.hourAgo', { count: Math.round(diff / 3600000) });
    }
    if (abs < 30 * 86400000) {
      const count = Math.round(diff / 86400000);
      if (code === 'fr') return t('time.dayAgo', { count });
      return t(count <= 1 ? 'time.dayAgo' : 'time.dayAgoPlural', { count });
    }
    return dateShort(iso);
  }

  function duration(minutes) {
    const total = Math.max(0, Math.round(minutes));
    if (total < 60) return `${total} min`;
    const hours = Math.floor(total / 60);
    const mins = total % 60;
    if (hours < 24) return `${hours} h${mins ? ` ${mins} min` : ''}`;
    const days = Math.floor(hours / 24);
    const rest = hours % 24;
    return `${days} j${rest ? ` ${rest} h` : ''}`;
  }

  function weekdayDay(iso) {
    if (!iso) return '—';
    return formatter({ weekday: 'short', day: 'numeric' }).format(new Date(iso));
  }

  return {
    lang: code,
    locale,
    t,
    tn,
    percent,
    ms,
    number,
    dateTime,
    dateTimeShort,
    dateTimeWeekday,
    dateShort,
    time,
    dayMonth,
    dayFull,
    periodLabel,
    calendarMonth,
    monthYearFromKey,
    weekdays,
    timeAgo,
    duration,
    weekdayDay,
    capitalize,
  };
}
