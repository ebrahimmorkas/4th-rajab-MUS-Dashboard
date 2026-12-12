import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { readSheetRows, accessMode } from './sheet.js';
import { buildSubmissions } from './submissions.js';
import { connectStore, saveSnapshot, loadSnapshot } from './store.js';

const app = express();
app.use(cors());

let cache = null; // { data, syncedAt }
let inflight = null;

async function sync() {
  const data = buildSubmissions(await readSheetRows());
  cache = { data, syncedAt: new Date() };
  saveSnapshot(data, cache.syncedAt).catch((e) => console.warn('Snapshot save failed:', e.message));
  return cache;
}

async function getSubmissions() {
  const fresh = cache && Date.now() - cache.syncedAt.getTime() < config.cacheSeconds * 1000;
  if (fresh) return { ...cache, stale: false };
  try {
    inflight ??= sync().finally(() => (inflight = null));
    return { ...(await inflight), stale: false };
  } catch (err) {
    console.error('Sheet read failed:', err.message);
    const fallback = cache || (await loadSnapshot());
    if (fallback) return { ...fallback, stale: true, error: err.message };
    throw err;
  }
}

app.get('/api/submissions', async (_req, res) => {
  try {
    res.json(await getSubmissions());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/health', (_req, res) => res.json({ ok: true, mode: accessMode() }));

// Serve the built React app in production.
const clientDist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

await connectStore();
app.listen(config.port, () => {
  console.log(`Server on http://localhost:${config.port} (sheet access: ${accessMode()})`);
});
