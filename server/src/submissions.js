// Turns raw sheet rows into { jamiats: [{ name, jamaats: [{ name, submittedAt, count }] }] }.
// Only jamiat, jamaat and timestamp ever leave the server; every other column is dropped here.
import { config } from './config.js';

const norm = (s) => String(s ?? '').trim().replace(/\s+/g, ' ');
const key = (s) => norm(s).toLowerCase();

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

export function buildSubmissions(rows) {
  if (!rows.length) return { jamiats: [], totalJamaats: 0, totalResponses: 0 };
  const [headers, ...data] = rows;
  const jamiatIdx = findColumn(headers, config.jamiatColumn, 'jamiat');
  const jamaatIdx = findColumn(headers, config.jamaatColumn, 'jamaat');
  const tsIdx = headers.findIndex((h) => key(h).includes('timestamp'));

  const byJamiat = new Map();
  let totalResponses = 0;

  for (const row of data) {
    const jamiat = norm(row[jamiatIdx]);
    const jamaat = norm(row[jamaatIdx]);
    if (!jamiat || !jamaat) continue;
    totalResponses++;
    const ts = tsIdx >= 0 ? norm(row[tsIdx]) : '';

    if (!byJamiat.has(key(jamiat))) byJamiat.set(key(jamiat), { name: jamiat, jamaats: new Map() });
    const group = byJamiat.get(key(jamiat));
    const existing = group.jamaats.get(key(jamaat));
    if (existing) {
      existing.count++;
      existing.lastSubmittedAt = ts || existing.lastSubmittedAt;
    } else {
      // Rows are in submission order, so the first one seen is the first submission.
      group.jamaats.set(key(jamaat), { name: jamaat, submittedAt: ts, lastSubmittedAt: ts, count: 1 });
    }
  }

  const sortByName = (a, b) => a.name.localeCompare(b.name);
  const jamiats = [...byJamiat.values()]
    .map((g) => ({ name: g.name, jamaats: [...g.jamaats.values()].sort(sortByName) }))
    .sort(sortByName);

  return {
    jamiats,
    totalJamaats: jamiats.reduce((n, j) => n + j.jamaats.length, 0),
    totalResponses,
  };
}
