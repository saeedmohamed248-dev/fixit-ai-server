// 🧠 مركز القيادة — GET /api/insights?from=YYYY-MM-DD&to=YYYY-MM-DD (إدارة: صلاحية التحليلات)
import { cors, requireAdmin } from '../util.js';
import { buildInsights } from '../insights.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireAdmin(req, res, 'analytics')) return;
  try {
    const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
    let { from, to } = req.query || {};
    if (!ok(from)) from = undefined; if (!ok(to)) to = undefined;
    if (from && to && from > to) [from, to] = [to, from];
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(await buildInsights({ from, to }));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
