// Shared by the Express server (local / any Node host) and the Vercel functions in /api.
import { config } from './config.js';
import { readSheetRows } from './sheet.js';
import { buildSubmissions } from './submissions.js';
import { connectStore, saveSnapshot, loadSnapshot } from './store.js';

let cache = null; // { data, syncedAt }
let inflight = null;
let storeReady = null;

const ensureStore = () => (storeReady ??= connectStore());

async function sync() {
  const data = buildSubmissions(await readSheetRows());
  cache = { data, syncedAt: new Date() };
  await ensureStore();
  await saveSnapshot(data, cache.syncedAt).catch((e) => console.warn('Snapshot save failed:', e.message));
  return cache;
}

export async function getSubmissions() {
  const fresh = cache && Date.now() - cache.syncedAt.getTime() < config.cacheSeconds * 1000;
  if (fresh) return { ...cache, stale: false };
  try {
    inflight ??= sync().finally(() => (inflight = null));
    return { ...(await inflight), stale: false };
  } catch (err) {
    console.error('Sheet read failed:', err.message);
    await ensureStore();
    const fallback = cache || (await loadSnapshot());
    if (fallback) return { ...fallback, stale: true, error: err.message };
    throw err;
  }
}
