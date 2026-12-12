// Turns raw sheet rows (header row first) into clean records, and records into the dashboard summary.
import { config } from './config.js';

export const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
export const key = (s) => norm(s).toLowerCase();

function findColumn(headers, configured, needle) {
  if (configured) {
    const i = headers.findIndex((h) => key(h) === key(configured));
    if (i === -1) throw new Error(`Column "${configured}" not found. Headers: ${headers.join(' | ')}`);
    return i;
  }
  const i = headers.findIndex((h) => key(h).includes(needle));
  if (i === -1) {
    throw new Error(`No column containing "${needle}" found. Set it in server/.env. Headers: ${headers.join(' | ')}`);
  }
  return i;
}

/**
 * The form branches by jamiat, so the sheet has one "Jamaat (<JAMIAT>)" column per jamiat.
 * parseSheet collapses those into a single "Jamaat" column placed right after "Jamiat".
 *
 * Returns { questions: string[], records: [{ jamiat, jamaat, timestamp, answers: string[] }] }
 * where answers[i] is the answer to questions[i].
 */
export function parseSheet(rows) {
  if (!rows.length) return { questions: [], records: [] };
  const [rawHeaders, ...data] = rows;
  const headers = rawHeaders.map(norm);
  const jamiatIdx = findColumn(headers, config.jamiatColumn, 'jamiat');
  const tsIdx = headers.findIndex((h) => key(h).includes('timestamp'));

  const jamaatCols = new Map(); // jamiat key -> column index
  const jamaatIdxs = new Set();
  if (config.jamaatColumn) {
    jamaatIdxs.add(findColumn(headers, config.jamaatColumn, 'jamaat'));
  } else {
    headers.forEach((h, i) => {
      const m = h.match(/^jamaat\s*\((.*)\)$/i);
      if (m) {
        jamaatCols.set(key(m[1]), i);
        jamaatIdxs.add(i);
      } else if (key(h).startsWith('jamaat')) {
        jamaatIdxs.add(i);
      }
    });
    if (!jamaatIdxs.size) findColumn(headers, '', 'jamaat'); // throws a clear error
  }
  const generic = [...jamaatIdxs].filter((i) => ![...jamaatCols.values()].includes(i));
  const jamaatFor = (row, jamiat) => {
    const own = jamaatCols.get(key(jamiat));
    if (own !== undefined && norm(row[own])) return norm(row[own]);
    for (const i of [...generic, ...jamaatCols.values()]) if (norm(row[i])) return norm(row[i]);
    return '';
  };

  // Output columns: every original column except the per-jamiat jamaat ones, with "Jamaat" after "Jamiat".
  const kept = headers.map((_, i) => i).filter((i) => !jamaatIdxs.has(i));
  const questions = [];
  const plan = []; // column index, or 'JAMAAT'
  for (const i of kept) {
    questions.push(headers[i] || `Column ${i + 1}`);
    plan.push(i);
    if (i === jamiatIdx) {
      questions.push('Jamaat');
      plan.push('JAMAAT');
    }
  }

  const records = [];
  for (const row of data) {
    const jamiat = norm(row[jamiatIdx]);
    const jamaat = jamaatFor(row, jamiat);
    if (!jamiat || !jamaat) continue;
    records.push({
      jamiat,
      jamaat,
      timestamp: tsIdx >= 0 ? norm(row[tsIdx]) : '',
      answers: plan.map((p) => (p === 'JAMAAT' ? jamaat : String(row[p] ?? '').trim())),
    });
  }
  return { questions, records };
}

/** Dashboard summary: { jamiats: [{ name, jamaats: [{ name, submittedAt, lastSubmittedAt, count }] }] } */
export function summarize({ records }) {
  const byJamiat = new Map();
  for (const r of records) {
    if (!byJamiat.has(key(r.jamiat))) byJamiat.set(key(r.jamiat), { name: r.jamiat, jamaats: new Map() });
    const group = byJamiat.get(key(r.jamiat));
    const existing = group.jamaats.get(key(r.jamaat));
    if (existing) {
      existing.count++;
      existing.lastSubmittedAt = r.timestamp || existing.lastSubmittedAt;
    } else {
      // Rows are in submission order, so the first one seen is the first submission.
      group.jamaats.set(key(r.jamaat), {
        name: r.jamaat,
        submittedAt: r.timestamp,
        lastSubmittedAt: r.timestamp,
        count: 1,
      });
    }
  }

  const sortByName = (a, b) => a.name.localeCompare(b.name);
  const jamiats = [...byJamiat.values()]
    .map((g) => ({ name: g.name, jamaats: [...g.jamaats.values()].sort(sortByName) }))
    .sort(sortByName);

  return {
    jamiats,
    totalJamaats: jamiats.reduce((n, j) => n + j.jamaats.length, 0),
    totalResponses: records.length,
  };
}

// Kept for compatibility with earlier callers/tests.
export const buildSubmissions = (rows) => summarize(parseSheet(rows));
