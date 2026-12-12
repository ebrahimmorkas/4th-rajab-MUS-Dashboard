import fs from 'node:fs';

const env = process.env;

function loadServiceAccount() {
  if (env.GOOGLE_APPLICATION_CREDENTIALS) {
    const json = JSON.parse(fs.readFileSync(env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
    return { email: json.client_email, key: json.private_key };
  }
  if (env.GOOGLE_SERVICE_ACCOUNT_EMAIL && env.GOOGLE_PRIVATE_KEY) {
    return {
      email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      key: env.GOOGLE_PRIVATE_KEY.replace(/\\n/g, '\n'),
    };
  }
  return null;
}

export const config = {
  port: Number(env.PORT) || 5000,
  sheetId: env.SHEET_ID || '1fCjq-xEUOK5GjVkHh9k7eGIyNIiUtSlm3gmvXhnNXTM',
  sheetGid: env.SHEET_GID || '1743722236',
  jamiatColumn: env.JAMIAT_COLUMN?.trim() || '',
  jamaatColumn: env.JAMAAT_COLUMN?.trim() || '',
  cacheSeconds: Number(env.CACHE_SECONDS) || 30,
  mongoUri: env.MONGO_URI?.trim() || '',
  serviceAccount: loadServiceAccount(),
};
