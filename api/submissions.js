import { getSubmissions } from '../server/src/service.js';

export default async function handler(_req, res) {
  try {
    const body = await getSubmissions();
    // Let Vercel's edge cache absorb bursts of coordinators opening the page.
    res.setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60');
    res.status(200).json(body);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: err.message });
  }
}
