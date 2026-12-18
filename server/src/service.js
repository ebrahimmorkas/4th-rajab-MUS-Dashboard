// Shared by the Express server (local / any Node host) and the Vercel functions in /api.
import ExcelJS from 'exceljs';
import { config } from './config.js';
import { readSheetRows } from './sheet.js';
import { parseSheet, summarize, key } from './submissions.js';
import { connectStore, saveSnapshot, loadSnapshot } from './store.js';
import { JAMAAT_LIST } from './jamaat-list.js';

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

const YES_NO = { yes: 'yes', y: 'yes', no: 'no', n: 'no' };
const UPLOAD = /^https?:\/\/(drive|docs)\.google\.com\//i;

/** Keeps each jamaat's latest submission (rows are in submission order). */
function latestPerJamaat(records) {
  const latest = new Map();
  for (const r of records) latest.set(`${key(r.jamiat)}|${key(r.jamaat)}`, r);
  return [...latest.values()];
}

/** A question counts as Yes/No when at least 3 jamaats answered it and 70%+ of answers are "Yes" or "No". */
function yesNoColumns(sheet, records) {
  return sheet.questions.flatMap((_, qi) => {
    const answered = records.filter((r) => r.answers[qi]);
    const yn = answered.filter((r) => YES_NO[key(r.answers[qi])]).length;
    return answered.length >= 3 && yn / answered.length >= 0.7 ? [qi] : [];
  });
}

/** File-upload questions: every non-empty answer is a Google Drive link. */
function uploadColumns(sheet) {
  return sheet.questions.flatMap((_, qi) => {
    const values = sheet.records.map((r) => r.answers[qi]).filter(Boolean);
    return values.length && values.every((v) => UPLOAD.test(v)) ? [qi] : [];
  });
}

/**
 * Super-admin summary of every Yes/No question.
 * Each jamaat counts once, using its latest submission.
 */
export async function getYesNoSummary() {
  const { sheet, syncedAt, stale } = await load();
  if (!sheet) throw new Error('Data is not available right now. Try again in a moment.');

  const records = latestPerJamaat(sheet.records);
  const ynCols = new Set(yesNoColumns(sheet, records));

  const questions = [];
  sheet.questions.forEach((question, qi) => {
    if (!ynCols.has(qi)) return;
    const answered = records.filter((r) => r.answers[qi]);
    const values = answered.map((r) => YES_NO[key(r.answers[qi])]);
    const yn = values.filter(Boolean).length;

    const bucket = () => ({ count: 0, byJamiat: new Map() });
    const groups = { yes: bucket(), no: bucket() };
    answered.forEach((r, i) => {
      const g = groups[values[i]];
      if (!g) return;
      g.count++;
      if (!g.byJamiat.has(r.jamiat)) g.byJamiat.set(r.jamiat, []);
      g.byJamiat.get(r.jamiat).push(r.jamaat);
    });
    const finish = (g) => ({
      count: g.count,
      jamiats: [...g.byJamiat]
        .map(([name, jamaats]) => ({ name, jamaats: jamaats.sort((a, b) => a.localeCompare(b)) }))
        .sort((a, b) => b.jamaats.length - a.jamaats.length || a.name.localeCompare(b.name)),
    });
    questions.push({
      question,
      yes: finish(groups.yes),
      no: finish(groups.no),
      other: answered.length - yn,
      unanswered: records.length - answered.length,
    });
  });

  return { totalJamaats: records.length, questions, counts: countSummary(sheet, records), syncedAt, stale };
}

/** "1,200" or " 45 " -> number; anything else (text, blank) -> null. */
function toCount(v) {
  const s = String(v ?? '').replace(/[,\s]/g, '');
  return /^\d+(\.\d+)?$/.test(s) ? Number(s) : null;
}

/** Count questions ("Kitna mumineen…"): at least 3 jamaats answered and 80%+ of answers are plain numbers. */
function countColumns(sheet, records) {
  return sheet.questions.flatMap((_, qi) => {
    const answered = records.filter((r) => r.answers[qi]);
    const nums = answered.filter((r) => toCount(r.answers[qi]) !== null).length;
    return answered.length >= 3 && nums / answered.length >= 0.8 ? [qi] : [];
  });
}

/**
 * Count questions with each jamaat's number (latest submission):
 * { questions: string[], jamiats: [{ name, jamaats: [{ name, values: (number|null)[] }] }] }
 * values[i] answers questions[i]; null = left blank. Totals are summed in the browser.
 */
function countSummary(sheet, records) {
  const cols = countColumns(sheet, records);
  const groups = new Map();
  for (const r of records) {
    if (!groups.has(r.jamiat)) groups.set(r.jamiat, []);
    groups.get(r.jamiat).push({ name: r.jamaat, values: cols.map((qi) => toCount(r.answers[qi])) });
  }
  return {
    questions: cols.map((qi) => sheet.questions[qi]),
    jamiats: [...groups]
      .map(([name, jamaats]) => ({ name, jamaats: jamaats.sort((a, b) => byName(a.name, b.name)) }))
      .sort((a, b) => byName(a.name, b.name)),
  };
}

const today = () => new Date().toISOString().slice(0, 10);
const fileSafe = (s, max = 60) => s.replace(/[^\w ()-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
const xlsx = async (wb) => Buffer.from(await wb.xlsx.writeBuffer());

const YES_NO_FILTERS = { yes: 'Only Yes', no: 'Only No', all: 'Yes and No' };

/** Rows of one Yes/No question: [Jamiat, Jamaat] or, for 'all', [Jamiat, Jamaat, Answer] with Yes rows first. */
function yesNoRows(q, answer) {
  const rows = [];
  for (const k of answer === 'all' ? ['yes', 'no'] : [answer]) {
    const list = q[k].jamiats.flatMap((j) => j.jamaats.map((m) => [j.name, m]));
    list.sort((a, b) => byName(a[0], b[0]) || byName(a[1], b[1]));
    for (const [jamiat, jamaat] of list) rows.push(answer === 'all' ? [jamiat, jamaat, k === 'yes' ? 'Yes' : 'No'] : [jamiat, jamaat]);
  }
  return rows;
}

function addYesNoSheet(wb, name, rows, answer) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: 'Jamiat', width: 24 },
    { header: 'Jamaat', width: 40 },
    ...(answer === 'all' ? [{ header: 'Answer', width: 10 }] : []),
  ];
  ws.addRows(rows);
  styleHeader(ws, ws.columns.length);
  return ws;
}

/**
 * Excel of Yes/No answers. answer 'yes' or 'no': Jamiat | Jamaat. answer 'all': Jamiat | Jamaat | Answer.
 * With a question: one sheet for it. Without: every Yes/No question in one file, as
 * a Questions sheet (counts), an All answers sheet (Yes and No only: one row per jamaat,
 * one column per question), then one sheet per question.
 */
export async function buildYesNoExcel(question, answer) {
  if (!YES_NO_FILTERS[answer]) throw new Error(`Unknown answer "${answer}". Use yes, no or all.`);
  const data = await getYesNoSummary();
  const wb = new ExcelJS.Workbook();
  wb.created = new Date();

  if (question) {
    const qi = data.questions.findIndex((q) => key(q.question) === key(question));
    if (qi === -1) throw new Error('That Yes/No question was not found.');
    const q = data.questions[qi];
    addYesNoSheet(wb, sheetName(`Q${qi + 1} ${YES_NO_FILTERS[answer]}`, new Set()), yesNoRows(q, answer), answer);
    const filename = `Q${qi + 1} ${YES_NO_FILTERS[answer]} - ${fileSafe(q.question)} - ${today()}.xlsx`;
    return { buffer: await xlsx(wb), filename };
  }

  if (!data.questions.length) throw new Error('No Yes/No questions found in the form yet.');
  const used = new Set();
  const frozen = { views: [{ state: 'frozen', ySplit: 1 }] };

  const summary = wb.addWorksheet(sheetName('Questions', used), frozen);
  summary.columns = [
    { header: '#', width: 6 },
    { header: 'Question', width: 70 },
    { header: 'Yes', width: 8 },
    { header: 'No', width: 8 },
    { header: 'Blank', width: 8 },
  ];
  data.questions.forEach((q, i) => summary.addRow([`Q${i + 1}`, q.question, q.yes.count, q.no.count, q.unanswered]));
  summary.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
  styleHeader(summary, 5);

  if (answer === 'all') {
    // One row per jamaat that answered Yes or No to at least one question.
    const byJamaat = new Map();
    data.questions.forEach((q, i) => {
      for (const k of ['yes', 'no']) {
        for (const j of q[k].jamiats) {
          for (const m of j.jamaats) {
            const id = `${key(j.name)}|${key(m)}`;
            if (!byJamaat.has(id)) byJamaat.set(id, [j.name, m, ...data.questions.map(() => '')]);
            byJamaat.get(id)[2 + i] = k === 'yes' ? 'Yes' : 'No';
          }
        }
      }
    });
    const matrix = wb.addWorksheet(sheetName('All answers', used), frozen);
    matrix.columns = [
      { header: 'Jamiat', width: 24 },
      { header: 'Jamaat', width: 40 },
      ...data.questions.map((_, i) => ({ header: `Q${i + 1}`, width: 8 })),
    ];
    matrix.addRows([...byJamaat.values()].sort((a, b) => byName(a[0], b[0]) || byName(a[1], b[1])));
    styleHeader(matrix, matrix.columns.length);
  }

  data.questions.forEach((q, i) => addYesNoSheet(wb, sheetName(`Q${i + 1}`, used), yesNoRows(q, answer), answer));

  const filename = `All Yes-No questions - ${YES_NO_FILTERS[answer]} - ${today()}.xlsx`;
  return { buffer: await xlsx(wb), filename };
}

/**
 * Excel of the count questions, optionally for one jamiat.
 * Sheet "By jamaat": Jamiat | Jamaat | one column per question, with a Total row.
 * Sheet "By jamiat": Jamiat | Jamaats | one total column per question, with a Total row.
 */
export async function buildCountsExcel(jamiat) {
  const { counts } = await getYesNoSummary();
  const groups = counts.jamiats.filter((g) => !jamiat || key(g.name) === key(jamiat));
  const sum = (list, i) => list.reduce((t, m) => t + (m.values[i] ?? 0), 0);

  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const frozen = { views: [{ state: 'frozen', ySplit: 1 }] };
  const qCols = counts.questions.map((q) => ({ header: q, width: Math.min(Math.max(q.length * 0.6, 16), 34) }));
  const bold = (row) => (row.font = { bold: true });

  const byJamaat = wb.addWorksheet('By jamaat', frozen);
  byJamaat.columns = [{ header: 'Jamiat', width: 24 }, { header: 'Jamaat', width: 40 }, ...qCols];
  for (const g of groups) for (const m of g.jamaats) byJamaat.addRow([g.name, m.name, ...m.values]);
  const all = groups.flatMap((g) => g.jamaats);
  bold(byJamaat.addRow(['Total', '', ...counts.questions.map((_, i) => sum(all, i))]));
  styleHeader(byJamaat, byJamaat.columns.length);

  const byJamiat = wb.addWorksheet('By jamiat', frozen);
  byJamiat.columns = [{ header: 'Jamiat', width: 24 }, { header: 'Jamaats', width: 10 }, ...qCols];
  for (const g of groups) byJamiat.addRow([g.name, g.jamaats.length, ...counts.questions.map((_, i) => sum(g.jamaats, i))]);
  bold(byJamiat.addRow(['Total', all.length, ...counts.questions.map((_, i) => sum(all, i))]));
  styleHeader(byJamiat, byJamiat.columns.length);

  for (const ws of [byJamaat, byJamiat]) {
    ws.getRow(1).alignment = { vertical: 'middle', wrapText: true };
    ws.getRow(1).height = 48;
  }

  const filename = `Mumineen counts - ${fileSafe(jamiat || 'All jamiats')} - ${today()}.xlsx`;
  return { buffer: await xlsx(wb), filename };
}

const byName = (a, b) => a.localeCompare(b);
function groupByJamiat(items) {
  const groups = new Map();
  for (const { jamiat, jamaat } of items) {
    if (!groups.has(jamiat)) groups.set(jamiat, []);
    groups.get(jamiat).push(jamaat);
  }
  return [...groups]
    .map(([name, jamaats]) => ({ name, jamaats: jamaats.sort(byName) }))
    .sort((a, b) => byName(a.name, b.name));
}

/**
 * Follow-up lists:
 *  - noImages: filled the form but uploaded no picture in any submission. Jamaats whose latest
 *    submission answered "No" to every Yes/No question are left out (they had nothing to photograph).
 *  - notFilled: in the form's jamaat list but no submission yet.
 */
export async function getFollowUp() {
  const { sheet, syncedAt, stale } = await load();
  if (!sheet) throw new Error('Data is not available right now. Try again in a moment.');

  const latest = latestPerJamaat(sheet.records);
  const ynCols = yesNoColumns(sheet, latest);
  const imgCols = uploadColumns(sheet);
  const withImages = new Set(
    sheet.records.filter((r) => imgCols.some((qi) => r.answers[qi])).map((r) => `${key(r.jamiat)}|${key(r.jamaat)}`)
  );

  const noImages = [];
  const allNo = [];
  for (const r of latest) {
    if (withImages.has(`${key(r.jamiat)}|${key(r.jamaat)}`)) continue;
    const yn = ynCols.map((qi) => YES_NO[key(r.answers[qi])]).filter(Boolean);
    const target = yn.length && yn.every((v) => v === 'no') ? allNo : noImages;
    target.push({ jamiat: r.jamiat, jamaat: r.jamaat });
  }

  const filled = new Set(latest.map((r) => `${key(r.jamiat)}|${key(r.jamaat)}`));
  const notFilled = [];
  for (const [jamiat, jamaats] of Object.entries(JAMAAT_LIST)) {
    for (const jamaat of jamaats) {
      if (!filled.has(`${key(jamiat)}|${key(jamaat)}`)) notFilled.push({ jamiat, jamaat });
    }
  }

  return {
    totalJamaats: Object.values(JAMAAT_LIST).reduce((n, list) => n + list.length, 0),
    filled: latest.length,
    imageQuestions: imgCols.map((qi) => sheet.questions[qi]),
    noImages: groupByJamiat(noImages),
    allNo: groupByJamiat(allNo),
    notFilled: groupByJamiat(notFilled),
    syncedAt,
    stale,
  };
}

const FOLLOW_UP_LISTS = { notFilled: 'Not filled yet', noImages: 'Filled, no pictures' };

function styleHeader(ws, columns) {
  const header = ws.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F766E' } };
  header.alignment = { vertical: 'middle' };
  header.height = 24;
  ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: columns } };
}

/** Excel sheet names: max 31 chars, none of []:*?/\, unique within the workbook. */
function sheetName(name, used) {
  const base = name.replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet';
  let out = base;
  for (let i = 2; used.has(out.toLowerCase()); i++) out = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
  used.add(out.toLowerCase());
  return out;
}

/**
 * Excel of a follow-up list ('notFilled' or 'noImages').
 * layout 'perJamiat': a Summary sheet, then one sheet per jamiat listing its jamaats.
 * layout 'single': one sheet with Jamiat and Jamaat columns.
 */
export async function buildFollowUpExcel(list, layout, jamiat) {
  if (!FOLLOW_UP_LISTS[list]) throw new Error(`Unknown list "${list}"`);
  const data = await getFollowUp();
  const groups = data[list].filter((g) => !jamiat || key(g.name) === key(jamiat));

  const wb = new ExcelJS.Workbook();
  wb.created = new Date();
  const frozen = { views: [{ state: 'frozen', ySplit: 1 }] };

  if (layout === 'single') {
    const ws = wb.addWorksheet(sheetName(FOLLOW_UP_LISTS[list], new Set()), frozen);
    ws.columns = [
      { header: '#', width: 6 },
      { header: 'Jamiat', width: 24 },
      { header: 'Jamaat', width: 40 },
    ];
    let n = 0;
    for (const g of groups) for (const m of g.jamaats) ws.addRow([++n, g.name, m]);
    styleHeader(ws, 3);
  } else {
    const used = new Set();
    const summary = wb.addWorksheet(sheetName('Summary', used), frozen);
    summary.columns = [
      { header: 'Jamiat', width: 26 },
      { header: 'Jamaats', width: 10 },
    ];
    for (const g of groups) summary.addRow([g.name, g.jamaats.length]);
    const total = summary.addRow(['Total', groups.reduce((t, g) => t + g.jamaats.length, 0)]);
    total.font = { bold: true };
    styleHeader(summary, 2);

    for (const g of groups) {
      const ws = wb.addWorksheet(sheetName(g.name, used), frozen);
      ws.columns = [
        { header: '#', width: 6 },
        { header: 'Jamaat', width: 40 },
      ];
      g.jamaats.forEach((m, i) => ws.addRow([i + 1, m]));
      styleHeader(ws, 2);
    }
  }

  const date = new Date().toISOString().slice(0, 10);
  const scope = (jamiat || 'All jamiats').replace(/[^\w ()-]+/g, '').trim();
  const shape = layout === 'single' ? 'one sheet' : 'sheet per jamiat';
  const filename = `${FOLLOW_UP_LISTS[list].replace(/,/g, '')} - ${scope} - ${shape} - ${date}.xlsx`;
  return { buffer: Buffer.from(await wb.xlsx.writeBuffer()), filename };
}
