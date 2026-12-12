import { accessMode } from '../server/src/sheet.js';

export default function handler(_req, res) {
  res.status(200).json({ ok: true, mode: accessMode() });
}
