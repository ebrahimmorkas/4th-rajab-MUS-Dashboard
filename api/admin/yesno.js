import { getYesNoSummary } from '../../server/src/service.js';

export default async function handler(_req, res) {
  try {
    res.setHeader('Cache-Control', 's-maxage=5, stale-while-revalidate=10');
    res.status(200).json(await getYesNoSummary());
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: err.message });
  }
}
