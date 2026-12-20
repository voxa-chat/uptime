const instances = new WeakMap();
let gradientCounter = 0;

function escapeAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downsample(points, maxPoints = 140) {
  if (points.length <= maxPoints) return points.map((point) => ({ ...point, samples: 1 }));
  const result = [];
  const bucket = points.length / maxPoints;
  for (let index = 0; index < maxPoints; index += 1) {
    const start = Math.floor(index * bucket);
    const end = Math.min(points.length, Math.floor((index + 1) * bucket));
    if (end <= start) continue;
    let sum = 0;
    let timeSum = 0;
    let dailyCount = 0;
    for (let cursor = start; cursor < end; cursor += 1) {
      sum += points[cursor].ms;
      timeSum += points[cursor].t;
      if (points[cursor].daily) dailyCount += 1;
    }
    const count = end - start;
    const middle = points[Math.floor((start + end - 1) / 2)];
    result.push({
      t: middle.t,
      ms: sum / count,
      daily: dailyCount > count / 2,
      samples: count,
      rawMs: middle.ms,
    });
  }
  return result;
}

function niceMax(maxValue) {
  const safe = Math.max(maxValue, 1);
  const rough = safe / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const fraction = rough / power;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10;
  return nice * power * 4;
}

export function destroyChart(container) {
  if (!container) return;
  const instance = instances.get(container);
  if (instance?.observer) instance.observer.disconnect();
  instances.delete(container);
  container.innerHTML = '';
}

export function mountResponseChart(container, rawPoints, options = {}) {
  destroyChart(container);
  const clean = (rawPoints || [])
    .map((point) => ({ t: Number(point.t), ms: Number(point.ms), daily: Boolean(point.daily) }))
    .filter((point) => Number.isFinite(point.t) && Number.isFinite(point.ms))
    .sort((a, b) => a.t - b.t);

  if (!clean.length) {
    container.innerHTML = `<div class="chart-empty">${escapeAttr(options.emptyText || '')}</div>`;
    return;
  }

  const series = downsample(clean);
  const width = Math.max(280, Math.round(container.clientWidth || 640));
  const height = options.height || 196;
  const margin = { top: 14, right: 10, bottom: 26, left: 44 };
  const plotWidth = width - margin.left - margin.right;
  const plotHeight = height - margin.top - margin.bottom;
  const bottom = margin.top + plotHeight;
  const yMax = niceMax(Math.max(...series.map((point) => point.ms)));
  const gradientId = `chart-gradient-${++gradientCounter}`;

  const xAt = (index) => {
    if (series.length === 1) return margin.left + plotWidth / 2;
    return margin.left + (index / (series.length - 1)) * plotWidth;
  };
  const yAt = (value) => margin.top + plotHeight - (Math.min(yMax, Math.max(0, value)) / yMax) * plotHeight;

  const coordinates = series.map((point, index) => ({ x: xAt(index), y: yAt(point.ms) }));
  const linePath = coordinates.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${coordinates[coordinates.length - 1].x.toFixed(1)} ${bottom} L${coordinates[0].x.toFixed(1)} ${bottom} Z`;

  const ticks = [0, 1, 2, 3, 4].map((step) => {
    const value = (yMax / 4) * step;
    const y = yAt(value);
    return `
      <line x1="${margin.left}" x2="${width - margin.right}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}" class="chart-grid" />
      <text x="${margin.left - 9}" y="${(y + 3.5).toFixed(1)}" text-anchor="end" class="chart-axis-label">${escapeAttr(options.formatY ? options.formatY(value) : Math.round(value))}</text>`;
  }).join('');

  const xTickIndexes = [...new Set(
    series.length === 1 ? [0] : series.length === 2 ? [0, 1] : [0, Math.floor((series.length - 1) / 2), series.length - 1],
  )];
  const xTicks = xTickIndexes.map((index, position) => {
    const anchor = xTickIndexes.length === 1 ? 'middle' : position === 0 ? 'start' : position === xTickIndexes.length - 1 ? 'end' : 'middle';
    const point = series[index];
    return `<text x="${xAt(index).toFixed(1)}" y="${height - 6}" text-anchor="${anchor}" class="chart-axis-label">${escapeAttr(
      options.formatX ? options.formatX(point.t, point) : '',
    )}</text>`;
  }).join('');

  const last = coordinates[coordinates.length - 1];

  container.innerHTML = `
    <svg class="chart-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeAttr(options.ariaLabel || '')}">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" class="chart-stop-top" />
          <stop offset="100%" class="chart-stop-bottom" />
        </linearGradient>
      </defs>
      <text x="${width - margin.right}" y="11" text-anchor="end" class="chart-unit">${escapeAttr(options.unit || 'ms')}</text>
      ${ticks}
      <path d="${areaPath}" fill="url(#${gradientId})" />
      <path d="${linePath}" fill="none" class="chart-line" stroke-linejoin="round" stroke-linecap="round" />
      ${series.length === 1 ? '' : `<circle cx="${last.x.toFixed(1)}" cy="${last.y.toFixed(1)}" r="3.25" class="chart-last-dot" />`}
      <line class="chart-cross" x1="0" x2="0" y1="${margin.top}" y2="${bottom}" visibility="hidden" />
      <circle class="chart-hover-dot" cx="0" cy="0" r="4.5" visibility="hidden" />
      <rect class="chart-overlay" x="${margin.left}" y="${margin.top}" width="${plotWidth}" height="${plotHeight}" fill="transparent" />
      ${xTicks}
    </svg>
    <div class="chart-tip" aria-hidden="true"></div>
  `;

  const svg = container.querySelector('svg');
  const cross = container.querySelector('.chart-cross');
  const hoverDot = container.querySelector('.chart-hover-dot');
  const tip = container.querySelector('.chart-tip');
  const overlay = container.querySelector('.chart-overlay');

  function hide() {
    cross.setAttribute('visibility', 'hidden');
    hoverDot.setAttribute('visibility', 'hidden');
    tip.classList.remove('is-visible');
  }

  function show(clientX) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width) return;
    const viewX = ((clientX - rect.left) / rect.width) * width;
    const ratio = series.length === 1 ? 0 : (viewX - margin.left) / plotWidth;
    const index = Math.max(0, Math.min(series.length - 1, Math.round(ratio * (series.length - 1))));
    const point = series[index];
    const coordinate = coordinates[index];

    cross.setAttribute('x1', coordinate.x.toFixed(1));
    cross.setAttribute('x2', coordinate.x.toFixed(1));
    cross.setAttribute('visibility', 'visible');
    hoverDot.setAttribute('cx', coordinate.x.toFixed(1));
    hoverDot.setAttribute('cy', coordinate.y.toFixed(1));
    hoverDot.setAttribute('visibility', 'visible');

    tip.innerHTML = options.tooltip ? options.tooltip(point, index) : '';
    tip.classList.add('is-visible');

    const pixelX = (coordinate.x / width) * rect.width;
    const pixelY = (coordinate.y / height) * rect.height;
    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    const left = Math.max(4, Math.min(rect.width - tipWidth - 4, pixelX - tipWidth / 2));
    let top = pixelY - tipHeight - 12;
    if (top < 2) top = pixelY + 14;
    tip.style.left = `${left}px`;
    tip.style.top = `${Math.max(2, top)}px`;
  }

  overlay.addEventListener('pointermove', (event) => show(event.clientX));
  overlay.addEventListener('pointerdown', (event) => show(event.clientX));
  overlay.addEventListener('pointerleave', hide);
  container.addEventListener('pointerleave', hide);

  const instance = { observer: null, redraw: null };
  let lastWidth = container.clientWidth;
  instance.redraw = () => mountResponseChart(container, rawPoints, options);
  instances.set(container, instance);
  if ('ResizeObserver' in window) {
    instance.observer = new ResizeObserver(() => {
      const currentWidth = container.clientWidth;
      if (currentWidth && Math.abs(currentWidth - lastWidth) > 6) {
        lastWidth = currentWidth;
        requestAnimationFrame(() => instance.redraw());
      }
    });
    instance.observer.observe(container);
  }
}
