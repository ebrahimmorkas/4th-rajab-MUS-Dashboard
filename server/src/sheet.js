// Reads the raw rows (header row first) from the Google Sheet.
import { parse } from 'csv-parse/sync';
import { JWT } from 'google-auth-library';
import { config } from './config.js';

let jwtClient = null;
let tabTitle = null;

async function readWithServiceAccount() {
  const { email, key } = config.serviceAccount;
  jwtClient ??= new JWT({
    email,
    key,
    scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
  });
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${config.sheetId}`;

  // Resolve the tab name from its gid once.
  if (!tabTitle) {
    const meta = await jwtClient.request({ url: `${base}?fields=sheets.properties` });
    const tab = meta.data.sheets.find((s) => String(s.properties.sheetId) === String(config.sheetGid));
    if (!tab) throw new Error(`No tab with gid ${config.sheetGid} in the spreadsheet`);
    tabTitle = tab.properties.title;
  }

  const res = await jwtClient.request({
    url: `${base}/values/${encodeURIComponent(`'${tabTitle}'`)}`,
    params: { valueRenderOption: 'FORMATTED_VALUE' },
  });
  return res.data.values || [];
}

async function readPublicCsv() {
  const url = `https://docs.google.com/spreadsheets/d/${config.sheetId}/export?format=csv&gid=${config.sheetGid}`;
  const res = await fetch(url, { redirect: 'follow' });
  const type = res.headers.get('content-type') || '';
  if (!res.ok || !type.includes('text/csv')) {
    throw new Error(
      'Could not read the sheet. Either share it as "Anyone with the link -> Viewer", ' +
        'or configure a service account in server/.env.'
    );
  }
  return parse(await res.text(), { relax_column_count: true, skip_empty_lines: true });
}

export function accessMode() {
  return config.serviceAccount ? 'service-account' : 'public-link';
}

export async function readSheetRows() {
  return config.serviceAccount ? readWithServiceAccount() : readPublicCsv();
}
