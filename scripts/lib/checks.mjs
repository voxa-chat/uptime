import net from 'node:net';

function friendlyNetworkError(error) {
  if (!error) return 'Erreur réseau';
  const name = error.name || '';
  const code = error.cause?.code || error.code || '';
  if (name === 'TimeoutError' || name === 'AbortError' || code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT') {
    return 'Délai dépassé';
  }
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'Nom de domaine introuvable';
  if (code === 'ECONNREFUSED') return 'Connexion refusée';
  if (code === 'ECONNRESET') return 'Connexion réinitialisée';
  if (code === 'CERT_HAS_EXPIRED' || code === 'DEPTH_ZERO_SELF_SIGNED_CERT' || String(code).startsWith('ERR_TLS')) {
    return 'Certificat TLS invalide';
  }
  return String(error.cause?.message || error.message || 'Erreur réseau').slice(0, 160);
}

function stripHost(value) {
  return String(value || '')
    .replace(/^[a-z]+:\/\//i, '')
    .split('/')[0]
    .replace(/:\d+$/, '');
}

function tcpCheck(site, startedAt) {
  return new Promise((resolve) => {
    const host = stripHost(site.url);
    const port = Number(site.port || 443);
    const started = performance.now();
    let settled = false;

    const finish = (status, code, error) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve({
        status,
        code,
        responseTime: Math.round(performance.now() - started),
        checkedAt: new Date().toISOString(),
        startedAt,
        error: error || null,
      });
    };

    const socket = net.connect({ host, port, family: site.ipv6 ? 6 : 0 });
    socket.setTimeout(site.timeout);
    socket.once('connect', () => {
      const ms = Math.round(performance.now() - started);
      if (ms > site.maxResponseTime) {
        finish('degraded', 0, `Connexion TCP lente (${ms} ms)`);
      } else {
        finish('up', 0, null);
      }
    });
    socket.once('timeout', () => finish('down', 0, 'Délai dépassé'));
    socket.once('error', (error) => finish('down', 0, friendlyNetworkError(error)));
  });
}

export async function runCheck(site, config) {
  const startedAt = new Date().toISOString();
  if (site.check === 'tcp-ping') return tcpCheck(site, startedAt);

  const started = performance.now();
  const timeout = site.timeout || config.timeout || 15000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);

  const options = {
    method: site.method || 'GET',
    headers: site.headers || {},
    redirect: 'follow',
    signal: controller.signal,
  };
  if (site.body !== null && site.body !== undefined && !['GET', 'HEAD'].includes(options.method)) {
    options.body = site.body;
  }

  const needsBody = Boolean(
    site.raw?.__dangerous__body_down ||
      site.raw?.__dangerous__body_degraded ||
      site.raw?.__dangerous__body_down_if_text_missing ||
      site.raw?.__dangerous__body_degraded_if_text_missing,
  );

  let response;
  try {
    response = await fetch(site.url, options);
  } catch (error) {
    clearTimeout(timer);
    return {
      status: 'down',
      code: 0,
      responseTime: Math.round(performance.now() - started),
      checkedAt: new Date().toISOString(),
      startedAt,
      error: friendlyNetworkError(error),
    };
  }

  let bodyText = '';
  try {
    if (needsBody) bodyText = await response.text();
    else if (response.body) await response.body.cancel();
  } catch {
    // A body read error must not hide a valid HTTP status.
  }
  clearTimeout(timer);

  const responseTime = Math.round(performance.now() - started);
  const code = response.status;
  const make = (status, error = null) => ({
    status,
    code,
    responseTime,
    checkedAt: new Date().toISOString(),
    startedAt,
    error,
  });

  const expected = site.expectedStatusCodes;
  const statusOk = expected ? expected.includes(code) : code >= 200 && code < 400;
  if (!statusOk) return make('down', `HTTP ${code}`);

  if (needsBody) {
    const raw = site.raw || {};
    if (raw.__dangerous__body_down && bodyText.includes(String(raw.__dangerous__body_down))) {
      return make('down', 'Contenu de panne détecté');
    }
    if (raw.__dangerous__body_degraded && bodyText.includes(String(raw.__dangerous__body_degraded))) {
      return make('degraded', 'Contenu dégradé détecté');
    }
    if (
      raw.__dangerous__body_down_if_text_missing &&
      !bodyText.includes(String(raw.__dangerous__body_down_if_text_missing))
    ) {
      return make('down', 'Texte de succès absent');
    }
    if (
      raw.__dangerous__body_degraded_if_text_missing &&
      !bodyText.includes(String(raw.__dangerous__body_degraded_if_text_missing))
    ) {
      return make('degraded', 'Texte de succès absent');
    }
  }

  if (responseTime > site.maxResponseTime) {
    return make('degraded', `Temps de réponse supérieur à ${site.maxResponseTime} ms`);
  }
  return make('up');
}
