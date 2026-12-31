import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeNiceYScale,
  computeXTicks,
  formatApproxStats,
  parseIsoDay,
  renderParadoxModChartSvg,
  summarizeParadoxStats,
} from './lib/paradox-mod-chart.js';
import { applySteamSnapshot, formatUtc8Now } from './update-paradox-mod-stats.js';

const statsPath = path.resolve('src/data/paradox-mod-stats.json');
const realData = JSON.parse(fs.readFileSync(statsPath, 'utf-8'));

test('computeNiceYScale keeps top curve gracefully within bounds from 5k to 120k', () => {
  const s21 = computeNiceYScale(21179);
  assert.deepEqual(s21.ticks, [0, 4000, 8000, 12000, 16000, 20000]);
  assert.ok(s21.scaleMax > 21179);

  for (const val of [5200, 26400, 38500, 74000, 125000]) {
    const s = computeNiceYScale(val);
    assert.ok(s.ticks.length >= 5 && s.ticks.length <= 7, `tick count for ${val}`);
    assert.ok(s.scaleMax >= val, `scaleMax >= ${val}`);
    assert.ok(val / s.scaleMax >= 0.72, `good vertical utilization for ${val}`);
  }
});

test('computeXTicks handles same-year daily spans and multi-year weekly spans cleanly', () => {
  const shortTicks = computeXTicks(parseIsoDay('2026-10-31'), parseIsoDay('2026-12-31'));
  assert.equal(shortTicks[0].label, '10/31');
  assert.equal(shortTicks[shortTicks.length - 1].label, '12/31');

  const crossYear = computeXTicks(parseIsoDay('2026-10-31'), parseIsoDay('2027-02-15'));
  assert.equal(crossYear[0].label, '10/31');
  assert.ok(crossYear.some((t) => t.label.startsWith('27/')), 'marks year transition');

  const longSpan = computeXTicks(parseIsoDay('2026-10-31'), parseIsoDay('2027-09-01'));
  assert.equal(longSpan[0].label, '26/10');
  assert.equal(longSpan[longSpan.length - 1].label, '27/09');
});

test('renderParadoxModChartSvg outputs valid hand-drawn SVG matching real data and future weekly points', () => {
  const summary = summarizeParadoxStats(realData);
  assert.ok(summary.total > 20000);
  assert.equal(summary.modCount, 15);

  const svg = renderParadoxModChartSvg(realData, { interactive: true });
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes(summary.total.toLocaleString('en-US')));
  assert.ok(svg.includes('其他 9 款'));
  assert.ok(svg.includes('https://steamcommunity.com/sharedfiles/filedetails/?id=3830305546'));

  // Simulate 6 future weekly updates into 2027
  const extended = structuredClone(realData);
  const last = extended.history[extended.history.length - 1];
  extended.history.push({
    ...last,
    date: '2027-01-25',
    eu5_tiles: last.eu5_tiles + 1500,
    ck3_desc: last.ck3_desc + 1800,
    other: last.other + 900,
  });
  const futureSvg = renderParadoxModChartSvg(extended, { standalone: true });
  assert.ok(futureSvg.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(futureSvg.includes('27/01/'));
  assert.ok(futureSvg.includes('01/25'));
});

test('applySteamSnapshot validates Steam API payloads and protects against anomalous drops', () => {
  const ids = realData.series.flatMap((s) => s.ids);
  const validDetails = ids.map((id) => ({
    publishedfileid: id,
    result: 1,
    subscriptions: realData.mods[id].subscriptions + 5,
    favorited: realData.mods[id].favorited,
    views: realData.mods[id].views + 10,
  }));

  const nextWeek = new Date('2027-01-04T01:00:00Z'); // 2027-01-04 09:00 UTC+8
  assert.equal(formatUtc8Now(nextWeek).date, '2027-01-04');
  const { data: updated, date, total } = applySteamSnapshot(realData, validDetails, nextWeek);
  assert.equal(date, '2027-01-04');
  assert.equal(updated.history.length, realData.history.length + 1);
  assert.equal(total, summarizeParadoxStats(realData).total + ids.length * 5);

  // Guard against partial API outage returning 0
  const brokenDetails = validDetails.map((item) => ({ ...item, subscriptions: 0 }));
  assert.throws(() => applySteamSnapshot(realData, brokenDetails, nextWeek), /Sanity check failed/);

  // Guard against Steam result != 1
  const errorDetails = validDetails.map((item, idx) => (idx === 0 ? { ...item, result: 9 } : item));
  assert.throws(() => applySteamSnapshot(realData, errorDetails, nextWeek), /Steam API failed/);
});

test('formatApproxStats produces clean milestone strings', () => {
  assert.equal(formatApproxStats(6054), 'Steam 创意工坊 6,000+ 订阅');
  assert.equal(formatApproxStats(2866), 'Steam 创意工坊 2,800+ 订阅');
  assert.equal(formatApproxStats(417), 'Steam 创意工坊 410+ 订阅');
});
