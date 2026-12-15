import { buildFollowUpExcel } from '../server/src/service.js';

export default async function handler(req, res) {
  try {
    const { list, layout, jamiat } = req.query;
    const { buffer, filename } = await buildFollowUpExcel(String(list || ''), String(layout || ''), jamiat ? String(jamiat) : '');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buffer);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(400).json({ error: err.message });
  }
}
