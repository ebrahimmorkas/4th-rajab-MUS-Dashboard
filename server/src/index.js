import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { accessMode } from './sheet.js';
import { getSubmissions } from './service.js';

const app = express();
app.use(cors());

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

app.listen(config.port, () => {
  console.log(`Server on http://localhost:${config.port} (sheet access: ${accessMode()})`);
});
