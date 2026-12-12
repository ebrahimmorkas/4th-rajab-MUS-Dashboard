// Shared by the Express server (local / any Node host) and the Vercel functions in /api.
import ExcelJS from 'exceljs';
import { config } from './config.js';
import { readSheetRows } from './sheet.js';
import { parseSheet, summarize, key } from './submissions.js';
import { connectStore, saveSnapshot, loadSnapshot } from './store.js';

let cache = null; // { data, sheet, syncedAt }
let inflight = null;
let storeReady = null;

const ensureStore = () => (storeReady ??= connectStore());

async function sync() {
  const sheet = parseSheet(await readSheetRows());
  const data = summarize(sheet);
  cache = { data, sheet, syncedAt: new Date() };
  await ensureStore();
  await saveSnapshot(data, sheet, cache.syncedAt).catch((e) => console.warn('Snapshot save failed:', e.message));
  return cache;
}

/** Latest { data, sheet, syncedAt, stale, error? }, re-reading Google at most every CACHE_SECONDS. */
async function load() {
  const fresh = cache && Date.now() - cache.syncedAt.getTime() < config.cacheSeconds * 1000;
  if (fresh) return { ...cache, stale: false };
  try {
    inflight ??= sync().finally(() => (inflight = null));
    return { ...(await inflight), stale: false };
  } catch (err) {
    console.error('Sheet read failed:', err.message);
    await ensureStore();
    const fallback = cache || (await loadSnapshot());
    if (fallback?.data) return { ...fallback, stale: true, error: err.message };
    throw err;
  }
}

/** Summary for the dashboard (no answers). */
export async function getSubmissions() {
  const { data, syncedAt, stale, error } = await load();
  return { data, syncedAt, stale, ...(error && { error }) };
}

/** Every submission of one jamaat, as [{ question, answer }] lists (empty answers left out). */
export async function getResponses(jamiat, jamaat) {
  const { sheet, syncedAt } = await load();
  if (!sheet) throw new Error('Answers are not available right now. Try again in a moment.');
  const submissions = sheet.records
    .filter((r) => key(r.jamiat) === key(jamiat) && key(r.jamaat) === key(jamaat))
    .map((r) => ({
      timestamp: r.timestamp,
      answers: sheet.questions
        .map((question, i) => ({ question, answer: r.answers[i] }))
        .filter((a) => a.answer),
    }));
  return { jamiat, jamaat, submissions, syncedAt };
}

/** Excel workbook (Buffer) of all responses, optionally limited to one jamiat. */
export async function buildExcel(jamiat) {
  const { sheet } = await load();
  if (!sheet) throw new Error('Data is not available right now. Try again in a moment.');
  const records = jamiat ? sheet.records.filter((r) => key(r.jamiat) === key(jamiat)) : sheet.records;

  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const ws = wb.addWorksheet('Responses', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = sheet.questions.map((q) => ({
    header: q,
    width: Math.min(Math.max(q.length, 12), 45),
  }));
  for (const r of records) {
    const row = ws.addRow(r.answers);
    row.eachCell((cell) => {
      const v = String(cell.value ?? '');
      if (/^https?:\/\/\S+$/.test(v)) cell.value = { text: v, hyperlink: v };
    });
  }
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  header.alignment = { vertical: 'middle', wrapText: true };
  header.height = 36;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sheet.questions.length } };

  const date = new Date().toISOString().slice(0, 10);
  const label = (jamiat || 'All jamiats').replace(/[^\w ()-]+/g, '').trim();
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename: `MUS Follow-up - ${label} - ${date}.xlsx`, count: records.length };
}
