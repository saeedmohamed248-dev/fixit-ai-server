// 📈 /api/reports?r=<تقرير>&days=<فترة> — إدارة (صلاحية التحليلات)
import { cors, requireAdmin } from '../util.js';
import { REPORTS } from '../reports.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  if (!requireAdmin(req, res, 'analytics')) return;
  const r = String((req.query && req.query.r) || '');
  const fn = REPORTS[r];
  if (!fn) return res.status(400).json({ error: 'تقرير غير معروف' });
  try {
    const days = Number((req.query && req.query.days) || 30);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json(await fn(days));
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
