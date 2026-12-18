import { buildYesNoExcel } from '../../server/src/service.js';

export default async function handler(req, res) {
  try {
    const { buffer, filename } = await buildYesNoExcel(String(req.query.question || ''), String(req.query.answer || ''));
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buffer);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    res.status(400).json({ error: err.message });
  }
}
