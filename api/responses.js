import { getResponses } from '../server/src/service.js';

export default async function handler(req, res) {
  const { jamiat, jamaat } = req.query;
  if (!jamiat || !jamaat) return res.status(400).json({ error: 'jamiat and jamaat are required' });
  try {
    res.setHeader('Cache-Control', 's-maxage=5, stale-while-revalidate=10');
    res.status(200).json(await getResponses(String(jamiat), String(jamaat)));
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(502).json({ error: err.message });
  }
}
