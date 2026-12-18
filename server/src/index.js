import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { accessMode } from './sheet.js';
import { getSubmissions, getResponses, buildExcel, getYesNoSummary, getFollowUp, buildFollowUpExcel, buildYesNoExcel, buildCountsExcel } from './service.js';

const app = express();
app.use(cors());

app.get('/api/submissions', async (_req, res) => {
  try {
    res.json(await getSubmissions());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/responses', async (req, res) => {
  const { jamiat, jamaat } = req.query;
  if (!jamiat || !jamaat) return res.status(400).json({ error: 'jamiat and jamaat are required' });
  try {
    res.json(await getResponses(String(jamiat), String(jamaat)));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/export', async (req, res) => {
  try {
    const { buffer, filename } = await buildExcel(req.query.jamiat ? String(req.query.jamiat) : '');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.send(buffer);
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/admin/yesno', async (_req, res) => {
  try {
    res.json(await getYesNoSummary());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

function sendExcel(res, { buffer, filename }) {
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.send(buffer);
}

app.get('/api/admin/yesno-export', async (req, res) => {
  try {
    sendExcel(res, await buildYesNoExcel(String(req.query.question || ''), String(req.query.answer || '')));
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.get('/api/admin/counts-export', async (req, res) => {
  try {
    sendExcel(res, await buildCountsExcel(req.query.jamiat ? String(req.query.jamiat) : ''));
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/followup', async (_req, res) => {
  try {
    res.json(await getFollowUp());
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

app.get('/api/followup-export', async (req, res) => {
  try {
    const { list, layout, jamiat } = req.query;
    const { buffer, filename } = await buildFollowUpExcel(String(list || ''), String(layout || ''), jamiat ? String(jamiat) : '');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.send(buffer);
  } catch (err) {
    res.status(400).json({ error: err.message });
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
