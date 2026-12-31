import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_PATH = path.resolve(__dirname, '../src/data/paradox-mod-stats.json');
const STEAM_API_URL = 'https://api.steampowered.com/ISteamRemoteStorage/GetPublishedFileDetails/v1/';

export function formatUtc8Now(now = new Date()) {
  const shifted = new Date(now.getTime() + 8 * 3600 * 1000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mi = String(shifted.getUTCMinutes()).padStart(2, '0');
  const ss = String(shifted.getUTCSeconds()).padStart(2, '0');
  return {
    date: `${yyyy}-${mm}-${dd}`,
    iso: `${yyyy}-${mm}-${dd}T${hh}:${mi}:${ss}+08:00`,
  };
}

export async function fetchSteamDetails(ids, fetchImpl = fetch, { retries = 3, timeoutMs = 20000 } = {}) {
  const form = new URLSearchParams();
  form.set('itemcount', String(ids.length));
  ids.forEach((id, idx) => form.set(`publishedfileids[${idx}]`, String(id)));

  let lastErr;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(STEAM_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'wangyufeng-blog-mod-stats/1.0',
        },
        body: form.toString(),
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Steam API HTTP ${res.status}`);
      }
      const json = await res.json();
      const details = json?.response?.publishedfiledetails;
      if (!Array.isArray(details) || details.length !== ids.length) {
        throw new Error(`Unexpected Steam response count: ${details?.length ?? 'none'} vs ${ids.length}`);
      }
      return details;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

export function applySteamSnapshot(currentData, details, now = new Date()) {
  const ids = currentData.series.flatMap((s) => s.ids);
  const byId = new Map(details.map((item) => [String(item.publishedfileid), item]));

  for (const id of ids) {
    const item = byId.get(String(id));
    if (!item || Number(item.result) !== 1) {
      throw new Error(`Steam API failed for workshop item ${id}: result=${item?.result ?? 'missing'}`);
    }
    const subs = Number(item.subscriptions);
    if (!Number.isInteger(subs) || subs < 0) {
      throw new Error(`Invalid subscription count for ${id}: ${item.subscriptions}`);
    }
  }

  const { date, iso } = formatUtc8Now(now);
  const nextMods = { ...(currentData.mods || {}) };
  for (const id of ids) {
    const item = byId.get(String(id));
    const prev = nextMods[id] || {};
    nextMods[id] = {
      key: prev.key || id,
      name: prev.name || item.title || id,
      subscriptions: Number(item.subscriptions),
      favorited: Number(item.favorited ?? prev.favorited ?? 0),
      views: Number(item.views ?? prev.views ?? 0),
    };
  }

  const snapshot = { date };
  let newTotal = 0;
  for (const s of currentData.series) {
    const sum = s.ids.reduce((acc, id) => acc + nextMods[id].subscriptions, 0);
    snapshot[s.key] = sum;
    newTotal += sum;
  }

  const prevHistory = currentData.history || [];
  if (prevHistory.length > 0) {
    const prevLast = prevHistory[prevHistory.length - 1];
    const prevTotal = currentData.series.reduce((acc, s) => acc + Number(prevLast[s.key] || 0), 0);
    if (prevTotal > 1000 && newTotal < prevTotal * 0.7) {
      throw new Error(`Sanity check failed: total dropped sharply from ${prevTotal} to ${newTotal}`);
    }
  }

  const nextHistory = prevHistory.filter((row) => row.date !== date);
  nextHistory.push(snapshot);
  nextHistory.sort((a, b) => a.date.localeCompare(b.date));

  return {
    data: {
      ...currentData,
      updatedAt: iso,
      mods: nextMods,
      history: nextHistory,
    },
    date,
    total: newTotal,
  };
}

export async function updateParadoxModStats(dataPath = DEFAULT_DATA_PATH, fetchImpl = fetch, now = new Date()) {
  const currentData = JSON.parse(fs.readFileSync(dataPath, 'utf-8'));
  const ids = currentData.series.flatMap((s) => s.ids);
  const details = await fetchSteamDetails(ids, fetchImpl);
  const { data: nextData, date, total } = applySteamSnapshot(currentData, details, now);

  const prevSerialized = JSON.stringify(currentData, null, 2) + '\n';
  const nextSerialized = JSON.stringify(nextData, null, 2) + '\n';

  // Only write if counts or dates actually changed (ignore updatedAt-only noise)
  const prevNoTs = JSON.stringify({ ...currentData, updatedAt: '' });
  const nextNoTs = JSON.stringify({ ...nextData, updatedAt: '' });
  if (prevNoTs === nextNoTs && prevSerialized.length > 0) {
    console.log(`No subscription changes on ${date} (total=${total.toLocaleString('en-US')}); keeping existing file.`);
    return { changed: false, date, total };
  }

  fs.writeFileSync(dataPath, nextSerialized, 'utf-8');
  console.log(`Updated ${path.relative(process.cwd(), dataPath)} for ${date}: total=${total.toLocaleString('en-US')}`);
  return { changed: true, date, total };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  updateParadoxModStats().catch((err) => {
    console.error('Failed to update Paradox mod stats:', err);
    process.exit(1);
  });
}
