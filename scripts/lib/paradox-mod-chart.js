import { escapeHtml } from '../../src/templates/escape.js';

const VIEW_W = 2160;
const VIEW_H = 1420;
const X0 = 176;
const X1 = 1415;
const Y0 = 1275;
const Y_TOP_LIMIT = 365;
const AXIS_TOP_Y = 210;
const DOT_X = 1478;
const TEXT_X = 1518;
const NUM_X = 2114;
const WORKSHOP_AUTHOR_URL = 'https://steamcommunity.com/profiles/76561198021158813/myworkshopfiles/';
const LORE_WIKI_URL = 'https://lore.wangyufeng.org/';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function parseIsoDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso));
  if (!m) throw new Error(`Invalid ISO date: ${iso}`);
  return Math.round(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86400000);
}

export function formatDayTick(dayNum, showYear = false) {
  const d = new Date(dayNum * 86400000);
  const yy = String(d.getUTCFullYear()).slice(-2);
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return showYear ? `${yy}/${mm}` : `${mm}/${dd}`;
}

export function formatK(val) {
  if (val === 0) return '0';
  if (val % 1000 === 0) return `${val / 1000}k`;
  return `${(val / 1000).toFixed(1)}k`;
}

export function formatNumber(val) {
  return Math.round(val).toLocaleString('en-US');
}

export function formatApproxStats(subs) {
  if (subs >= 10000) {
    const floor1k = Math.floor(subs / 100) * 100;
    return `Steam 创意工坊 ${formatNumber(floor1k)}+ 订阅`;
  }
  if (subs >= 1000) {
    const floor100 = Math.floor(subs / 100) * 100;
    return `Steam 创意工坊 ${formatNumber(floor100)}+ 订阅`;
  }
  if (subs >= 100) {
    const floor10 = Math.floor(subs / 10) * 10;
    return `Steam 创意工坊 ${formatNumber(floor10)}+ 订阅`;
  }
  return `Steam 创意工坊 ${formatNumber(subs)} 订阅`;
}

export function resolveSeriesLabel(item) {
  if (item.labelTemplate) {
    return item.labelTemplate.replace('{count}', String(item.ids?.length ?? 0));
  }
  return item.label;
}

export function computeNiceYScale(maxTotal) {
  const safeMax = Math.max(1000, Number(maxTotal) || 0);
  const bases = [1, 2, 4, 5, 6, 8];
  const candidates = [];
  for (let exp = 2; exp <= 6; exp++) {
    const mag = 10 ** exp;
    for (const b of bases) {
      candidates.push(b * mag);
    }
  }

  let best = null;
  for (const step of candidates) {
    for (const count of [4, 5, 6]) {
      const topTick = step * count;
      const ratio = safeMax / topTick;
      if (ratio >= 0.78 && ratio <= 1.12) {
        // Prefer 5 ticks and ratio close to ~1.0 (matches 20k tick for 21k total)
        const score = Math.abs(count - 5) * 0.12 + Math.abs(ratio - 0.98);
        if (!best || score < best.score) {
          best = { step, count, topTick, score };
        }
      }
    }
  }

  if (!best) {
    const step = Math.ceil(safeMax / 5 / 1000) * 1000 || 1000;
    best = { step, count: 5, topTick: step * 5 };
  }

  const ticks = [];
  for (let i = 0; i <= best.count; i++) {
    ticks.push(i * best.step);
  }
  const scaleMax = Math.max(safeMax * 1.03, best.topTick * 1.05);
  return { step: best.step, ticks, topTick: best.topTick, scaleMax };
}

export function computeXTicks(startDay, endDay) {
  const span = Math.max(1, endDay - startDay);
  const showYear = span > 180;
  const fractions = [0, 0.25, 0.5, 0.75, 1];
  const days = fractions.map((f, idx) => {
    if (idx === 0) return startDay;
    if (idx === fractions.length - 1) return endDay;
    return Math.round(startDay + span * f);
  });

  const unique = [];
  let prevYear = new Date(startDay * 86400000).getUTCFullYear();
  for (const day of days) {
    if (unique.length && unique[unique.length - 1].day === day) continue;
    const yr = new Date(day * 86400000).getUTCFullYear();
    let label = formatDayTick(day, showYear);
    if (!showYear && yr !== prevYear && unique.length > 0) {
      label = `${String(yr).slice(-2)}/${label}`;
      prevYear = yr;
    }
    unique.push({ day, frac: (day - startDay) / span, label });
  }
  return unique;
}

function handWobbleLine(x0, y0, x1, y1, nPts = 64, amp = 1.6, seed = 42) {
  const rng = mulberry32(seed);
  const freqs = [1.0, 2.3, 4.7, 8.1];
  const amps = [0.45, 0.30, 0.17, 0.08];
  const phases = freqs.map(() => rng() * Math.PI * 2);
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const pts = [];
  for (let i = 0; i < nPts; i++) {
    const t = i / (nPts - 1);
    let offset = 0;
    for (let j = 0; j < freqs.length; j++) {
      offset += amps[j] * Math.sin(2 * Math.PI * freqs[j] * t + phases[j]);
    }
    const env = 0.25 + 0.75 * Math.sin(Math.PI * t);
    const w = offset * amp * env;
    pts.push([x0 + dx * t + nx * w, y0 + dy * t + ny * w]);
  }
  return pts;
}

function wobbleCurve(xs, ys, amp = 1.3, seed = 10) {
  const rng = mulberry32(seed);
  const freqs = [2.5, 5.5, 11.0, 19.0];
  const amps = [0.40, 0.30, 0.20, 0.10];
  const phases = freqs.map(() => rng() * Math.PI * 2);
  const n = xs.length;
  const outY = new Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    let wy = 0;
    for (let j = 0; j < freqs.length; j++) {
      wy += amps[j] * Math.sin(2 * Math.PI * freqs[j] * t + phases[j]);
    }
    const env = Math.pow(Math.sin(Math.PI * t), 0.4);
    outY[i] = ys[i] + wy * amp * env;
  }
  outY[0] = ys[0];
  outY[n - 1] = ys[n - 1];
  return outY;
}

function resolveLegendPositions(targets, minGap = 92, yMin = 320, yMax = 1245) {
  const ys = [...targets];
  const n = ys.length;
  for (let iter = 0; iter < 90; iter++) {
    let moved = false;
    for (let i = 0; i < n - 1; i++) {
      const gap = ys[i + 1] - ys[i];
      if (gap < minGap) {
        const diff = (minGap - gap) * 0.5;
        if (i === 0 && ys[0] - diff >= yMin) {
          ys[0] -= diff * 1.3;
          ys[1] += diff * 0.7;
        } else {
          ys[i] -= diff;
          ys[i + 1] += diff;
        }
        moved = true;
      }
    }
    ys[0] = Math.max(yMin, ys[0]);
    ys[n - 1] = Math.min(yMax, ys[n - 1]);
    if (!moved) break;
  }
  return ys;
}

function r1(v) {
  return Math.round(v * 10) / 10;
}

function pointsToPath(pts) {
  if (!pts.length) return '';
  let d = `M${r1(pts[0][0])},${r1(pts[0][1])}`;
  for (let i = 1; i < pts.length; i++) {
    d += `L${r1(pts[i][0])},${r1(pts[i][1])}`;
  }
  return d;
}

function areaToPath(xs, yTop, yBot) {
  const parts = [`M${r1(xs[0])},${r1(yTop[0])}`];
  for (let i = 1; i < xs.length; i++) {
    parts.push(`L${r1(xs[i])},${r1(yTop[i])}`);
  }
  for (let i = xs.length - 1; i >= 0; i--) {
    parts.push(`L${r1(xs[i])},${r1(yBot[i])}`);
  }
  parts.push('Z');
  return parts.join('');
}

function resampleByDay(days, values, sampleDays) {
  const out = new Array(sampleDays.length);
  let j = 0;
  for (let i = 0; i < sampleDays.length; i++) {
    const t = sampleDays[i];
    while (j < days.length - 2 && days[j + 1] < t) j++;
    const d0 = days[j];
    const d1 = days[j + 1] ?? d0;
    const v0 = values[j];
    const v1 = values[j + 1] ?? v0;
    if (d1 === d0) {
      out[i] = v0;
    } else {
      const f = (t - d0) / (d1 - d0);
      out[i] = v0 + (v1 - v0) * f;
    }
  }
  return out;
}

export function summarizeParadoxStats(data) {
  const history = data.history || [];
  if (!history.length) throw new Error('Paradox mod stats history is empty');
  const latest = history[history.length - 1];
  const layers = data.series.map((s) => ({
    ...s,
    label: resolveSeriesLabel(s),
    val: Number(latest[s.key] || 0),
  }));
  const total = layers.reduce((acc, item) => acc + item.val, 0);
  const modCount = data.series.reduce((acc, item) => acc + (item.ids?.length || 0), 0);
  return {
    title: data.title || 'h2o的p社系列MOD订阅量',
    latestDate: latest.date,
    updatedAt: data.updatedAt || latest.date,
    total,
    modCount,
    layers,
  };
}

export function renderParadoxModChartSvg(data, options = {}) {
  const {
    interactive = true,
    standalone = false,
    background = '#fdfbf5',
    fontFamily = "'XiaolaiChart', 'Hannotate SC', 'Wawati SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  } = options;

  const summary = summarizeParadoxStats(data);
  const history = [...data.history].sort((a, b) => parseIsoDay(a.date) - parseIsoDay(b.date));
  const days = history.map((row) => parseIsoDay(row.date));
  const startDay = days[0];
  const endDay = days[days.length - 1];
  const spanDays = Math.max(1, endDay - startDay);

  // Sample 220 evenly spaced points along real calendar time for smooth organic strokes
  const N = 220;
  const sampleDays = Array.from({ length: N }, (_, i) => startDay + (spanDays * i) / (N - 1));
  const xFine = Array.from({ length: N }, (_, i) => X0 + ((X1 - X0) * i) / (N - 1));

  // Build cumulative stacked values along the resampled calendar axis
  const cumVals = [new Array(N).fill(0)];
  for (const layer of summary.layers) {
    const rawSeries = history.map((row) => Number(row[layer.key] || 0));
    const resampled = resampleByDay(days, rawSeries, sampleDays);
    const prev = cumVals[cumVals.length - 1];
    cumVals.push(resampled.map((v, idx) => prev[idx] + Math.max(0, v)));
  }

  const maxTotal = Math.max(...cumVals[cumVals.length - 1], summary.total);
  const yScale = computeNiceYScale(maxTotal);
  const pxPerSub = (Y0 - Y_TOP_LIMIT) / yScale.scaleMax;
  const yOf = (val) => Y0 - val * pxPerSub;

  // Hand-wobbled cumulative y curves (monotonically stacked from bottom Y0 upward)
  const yCurves = [new Array(N).fill(Y0)];
  for (let k = 1; k < cumVals.length; k++) {
    const rawY = cumVals[k].map(yOf);
    const isTop = k === cumVals.length - 1;
    const wobbled = wobbleCurve(xFine, rawY, isTop ? 2.2 : 1.7, 100 + k * 17);
    const prevY = yCurves[yCurves.length - 1];
    for (let i = 0; i < N; i++) {
      wobbled[i] = Math.min(wobbled[i], prevY[i]);
    }
    wobbled[0] = rawY[0];
    wobbled[N - 1] = rawY[N - 1];
    yCurves.push(wobbled);
  }

  const endY = yCurves[yCurves.length - 1][N - 1];
  const xTicks = computeXTicks(startDay, endDay);

  const parts = [];
  const rootAttrs = [
    standalone ? 'xmlns="http://www.w3.org/2000/svg"' : '',
    `viewBox="0 0 ${VIEW_W} ${VIEW_H}"`,
    'role="img"',
    `aria-label="${escapeHtml(`${summary.title}：截至 ${summary.latestDate} 共 ${formatNumber(summary.total)} 实时订阅`)}"`,
    interactive ? 'class="mod-chart-svg"' : '',
  ].filter(Boolean).join(' ');

  parts.push(`<svg ${rootAttrs}>`);
  const descText = `${summary.title}（${history[0].date} 至 ${summary.latestDate}），共 ${summary.modCount} 款模组，实时总订阅 ${formatNumber(summary.total)}：` +
    summary.layers.map((l) => `${l.label} ${formatNumber(l.val)}`).join('、');
  parts.push(`<title>${escapeHtml(summary.title)}（${formatNumber(summary.total)}）</title>`);
  parts.push(`<desc>${escapeHtml(descText)}</desc>`);

  if (standalone) {
    const faceRule = options.embeddedFontDataUri
      ? `@font-face { font-family: 'XiaolaiChart'; src: url('${options.embeddedFontDataUri}') format('woff'); font-weight: 400 700; font-style: normal; }\n`
      : '';
    parts.push(`<style>${faceRule}text { font-family: ${fontFamily}; }</style>`);
  }

  // Canvas background
  parts.push(`<rect x="0" y="0" width="${VIEW_W}" height="${VIEW_H}" fill="${background}" />`);

  // 1. Stacked pastel areas
  for (let i = 0; i < summary.layers.length; i++) {
    const layer = summary.layers[i];
    const d = areaToPath(xFine, yCurves[i + 1], yCurves[i]);
    parts.push(`<path d="${d}" fill="${layer.fill}" />`);
  }

  // 2. Subtle horizontal hand-wobbled dashed gridlines
  for (const val of yScale.ticks) {
    if (val === 0) continue;
    const gy = yOf(val);
    const pts = handWobbleLine(X0, gy, X1, gy, 72, 1.0, val);
    parts.push(
      `<path d="${pointsToPath(pts)}" fill="none" stroke="#b8b5ac" stroke-opacity="0.45" stroke-width="4.2" stroke-dasharray="16 19" stroke-linecap="round" />`
    );
  }

  // 3. Soft darkened divider strokes between bands (drawn only where band is active)
  for (let i = 0; i < summary.layers.length - 1; i++) {
    const layer = summary.layers[i];
    const yTop = yCurves[i + 1];
    const yBot = yCurves[i];
    let firstActive = -1;
    for (let idx = 0; idx < N; idx++) {
      if (yBot[idx] - yTop[idx] > 0.6) {
        firstActive = idx;
        break;
      }
    }
    if (firstActive >= 0 && firstActive < N - 1) {
      const startIdx = Math.max(0, firstActive - 1);
      const pts = [];
      for (let idx = startIdx; idx < N; idx++) {
        pts.push([xFine[idx], yTop[idx]]);
      }
      parts.push(
        `<path d="${pointsToPath(pts)}" fill="none" stroke="${layer.edge}" stroke-opacity="0.82" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" />`
      );
    }
  }

  // 4. Bold ink-black top total curve & end dot
  const topPts = xFine.map((x, idx) => [x, yCurves[yCurves.length - 1][idx]]);
  parts.push(
    `<path d="${pointsToPath(topPts)}" fill="none" stroke="#1f1f1f" stroke-width="9.4" stroke-linecap="round" stroke-linejoin="round" />`
  );
  parts.push(`<circle cx="${r1(X1)}" cy="${r1(endY)}" r="13" fill="#1f1f1f" />`);

  // 5. Hand-drawn Y & X axes with asymmetric hand-drawn arrow tips
  const yAxis = handWobbleLine(X0, Y0 + 18, X0, AXIS_TOP_Y + 4, 80, 2.0, 7);
  const yArr1 = handWobbleLine(X0 - 18, AXIS_TOP_Y + 42, X0 + 0.5, AXIS_TOP_Y, 12, 1.0, 11);
  const yArr2 = handWobbleLine(X0 + 0.5, AXIS_TOP_Y, X0 + 19, AXIS_TOP_Y + 41, 12, 1.0, 12);
  const xAxis = handWobbleLine(X0 - 12, Y0, X1 + 38, Y0, 90, 1.8, 9);
  const xArr1 = handWobbleLine(X1 + 8, Y0 - 18, X1 + 42, Y0 + 0.5, 12, 1.0, 13);
  const xArr2 = handWobbleLine(X1 + 42, Y0 + 0.5, X1 + 9, Y0 + 19, 12, 1.0, 14);
  for (const pts of [yAxis, yArr1, yArr2, xAxis, xArr1, xArr2]) {
    parts.push(
      `<path d="${pointsToPath(pts)}" fill="none" stroke="#1f1f1f" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round" />`
    );
  }

  // 6. Y-axis tick labels
  for (const val of yScale.ticks) {
    parts.push(
      `<text x="138" y="${r1(yOf(val) + 4)}" text-anchor="end" dominant-baseline="central" font-size="54" fill="#1f1f1f">${escapeHtml(formatK(val))}</text>`
    );
  }

  // 7. X-axis ticks & date labels
  for (const tick of xTicks) {
    const tx = X0 + (X1 - X0) * tick.frac;
    if (tick.frac > 0) {
      const tk = handWobbleLine(tx, Y0 + 1, tx - 0.5, Y0 + 16, 8, 0.7, tick.day % 997);
      parts.push(
        `<path d="${pointsToPath(tk)}" fill="none" stroke="#1f1f1f" stroke-width="5.8" stroke-linecap="round" />`
      );
    }
    parts.push(
      `<text x="${r1(tx)}" y="${r1(Y0 + 62)}" text-anchor="middle" dominant-baseline="central" font-size="54" fill="#1f1f1f">${escapeHtml(tick.label)}</text>`
    );
  }

  // 8. Title & bold total readout above peak dot (clickable main area -> Paradox Lore Wiki / Workshop)
  const totalTextY = Math.max(AXIS_TOP_Y + 46, endY - 78);
  const titleMarkup = [
    `<text x="76" y="106" text-anchor="start" dominant-baseline="central" font-size="94" font-weight="700" fill="#1f1f1f">${escapeHtml(summary.title)}</text>`,
    `<text x="${r1(X1 - 18)}" y="${r1(totalTextY)}" text-anchor="end" dominant-baseline="central" font-size="86" font-weight="700" fill="#1f1f1f">${escapeHtml(formatNumber(summary.total))}</text>`,
  ].join('');
  if (interactive) {
    const mainHref = options.mainHref || LORE_WIKI_URL;
    parts.push(
      `<a class="mod-chart-main-link" href="${escapeHtml(mainHref)}" target="_blank" rel="noopener noreferrer" aria-label="前往 P 社模组百科与创意工坊合集">` +
        `<rect x="40" y="36" width="${r1(X1 + 20)}" height="${r1(Y0 - 20)}" fill="transparent" />` +
        titleMarkup +
      `</a>`
    );
  } else {
    parts.push(titleMarkup);
  }

  // 9. Right-side legend (top to bottom) with dashed Bezier connectors
  const revLayers = [...summary.layers].reverse();
  const nLayers = summary.layers.length;
  const bandMids = revLayers.map((_, rIdx) => {
    const origIdx = nLayers - 1 - rIdx;
    return 0.5 * (yCurves[origIdx + 1][N - 1] + yCurves[origIdx][N - 1]);
  });
  const legendYs = resolveLegendPositions(bandMids, 108, 305, 1235);

  for (let i = 0; i < revLayers.length; i++) {
    const layer = revLayers[i];
    const bmY = bandMids[i];
    const legY = legendYs[i];
    const cx0 = X1 + 12;
    const cx1 = DOT_X - 28;
    const mx = 0.5 * (cx0 + cx1);
    const my = 0.4 * bmY + 0.6 * legY;
    parts.push(
      `<path d="M${r1(cx0)},${r1(bmY)} Q${r1(mx)},${r1(my)} ${r1(cx1)},${r1(legY)}" fill="none" stroke="#8f8c84" stroke-opacity="0.85" stroke-width="4.2" stroke-dasharray="10 11" stroke-linecap="round" />`
    );

    const rowInner = [
      `<rect x="${DOT_X - 24}" y="${r1(legY - 46)}" width="${NUM_X - DOT_X + 38}" height="92" rx="14" fill="transparent" class="mod-chart-hit" />`,
      `<circle cx="${DOT_X}" cy="${r1(legY)}" r="16" fill="${layer.dotFill}" stroke="${layer.dotEdge}" stroke-width="6.2" />`,
      `<text x="${TEXT_X}" y="${r1(legY + 3)}" text-anchor="start" dominant-baseline="central" font-size="56" fill="#1f1f1f">${escapeHtml(layer.label)}</text>`,
      `<text x="${NUM_X}" y="${r1(legY + 3)}" text-anchor="end" dominant-baseline="central" font-size="56" fill="#1f1f1f">${escapeHtml(formatNumber(layer.val))}</text>`,
    ].join('');

    const rowHref = layer.key === 'other' ? WORKSHOP_AUTHOR_URL : layer.url;
    if (interactive && rowHref) {
      parts.push(
        `<a class="mod-chart-legend-link" href="${escapeHtml(rowHref)}" target="_blank" rel="noopener noreferrer">${rowInner}</a>`
      );
    } else {
      parts.push(`<g>${rowInner}</g>`);
    }
  }

  parts.push('</svg>');
  return parts.join('\n');
}
