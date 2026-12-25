// 🚗 /api/cars?q=320 2010 → الشاسيه · ?list=1 قايمة الشاسيهات وعدد القطع · ?report=1 (إدارة) تغطية الوسم
import { cors, requireAdmin, carCodes } from '../util.js';
import { getProducts } from '../db.js';
import { chassisFromText, carMap } from '../car-match.js';

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const q = String((req.query && req.query.q) || '').trim().slice(0, 60);
    if (q) {
      const r = await chassisFromText(q);
      res.setHeader('Cache-Control', 'public, s-maxage=600');
      return res.status(200).json(r || { chassis: '', why: 'unknown' });
    }
    const products = await getProducts();
    const counts = {};
    let withChassis = 0;
    for (const p of products) {
      const codes = carCodes(p);
      if (codes.length) withChassis++;
      for (const c of codes) counts[c] = (counts[c] || 0) + 1;
    }
    if (String((req.query && req.query.list) || '') === '1') {
      res.setHeader('Cache-Control', 'public, s-maxage=300');
      return res.status(200).json({ chassis: Object.entries(counts).map(([c, n]) => ({ chassis: c, count: n })).sort((a, b) => b.count - a.count) });
    }
    if (String((req.query && req.query.report) || '') === '1') {
      if (!requireAdmin(req, res, 'products')) return;
      const missing = products.filter((p) => !carCodes(p).length).map((p) => ({ id: p.id, name: p.name || '', brand: p.brand || '', price: Number(p.price) || 0, stock: Number(p.stock) || 0 }));
      return res.status(200).json({
        products: products.length, withChassis, noChassis: missing.length,
        pct: products.length ? Math.round((withChassis / products.length) * 1000) / 10 : 0,
        top: Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 20).map(([chassis, count]) => ({ chassis, count })),
        missing: missing.slice(0, 200), missingCount: missing.length,
        mapRules: (await carMap()).length,
      });
    }
    res.setHeader('Cache-Control', 'public, s-maxage=300');
    return res.status(200).json({ chassis: Object.entries(counts).map(([c, n]) => ({ chassis: c, count: n })).sort((a, b) => b.count - a.count) });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
