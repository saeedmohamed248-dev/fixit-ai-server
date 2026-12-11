// ⚡ أدوات البيع السريع وقت المهرجان — كلها بأرقام حقيقية من الموقع
// POST {action:'reserve', id, qty, sid}   → حجز القطعة للعميل X دقيقة
// POST {action:'release', id, sid}
// POST {action:'beat', pid, sid}          → «أنا بتفرج على القطعة دي» (كل 30 ثانية)
// GET  ?proof=PID                         → { viewers, sold } (بيتفرجوا دلوقتي / اتباع في المهرجان)
// GET  ?ticker=1                          → آخر طلبات المهرجان (من غير أسماء ولا أرقام)
// POST {action:'notifySub', sub}          → «فكّرني أول ما يبدأ» (Push للعميل)
// GET  ?pushEvent=1                       → آخر إشعار للعملاء (الـ Service Worker بيسأل عنه)
import { getSettings, getOrders, getKV, setKV } from '../db.js';
import { cors, rateLimit, requireAdmin } from '../util.js';
import { flashConfig, flashLive } from '../flash.js';

const now = () => Date.now();
const cleanSid = (s) => String(s || '').replace(/[^\w-]/g, '').slice(0, 40);

export async function activeHolds() {
  const list = (await getKV('flash_holds', [])).filter((h) => h.until > now());
  return list;
}
// الكمية المحجوزة لعملاء تانيين على قطعة
export async function heldByOthers(pid, sid) {
  return (await activeHolds()).filter((h) => h.pid === pid && h.sid !== sid).reduce((s, h) => s + h.qty, 0);
}
export async function releaseHolds(sid, pids) {
  if (!sid) return;
  const list = await activeHolds();
  const next = list.filter((h) => !(h.sid === sid && (!pids || pids.includes(h.pid))));
  if (next.length !== list.length) await setKV('flash_holds', next);
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const cfg = flashConfig(await getSettings());
    const live = flashLive(cfg);
    const body = req.body || {};

    // 📚 سجل العروض (إدارة)
    if (req.method === 'GET' && req.query.history) {
      if (!requireAdmin(req, res, 'marketing')) return;
      return res.status(200).json(await getKV('flash_history', []));
    }
    // 🎯 نتايج «اختار عرضك»: كام عميل اختار خصم وكام اختار كاش باك (من بداية العرض)
    if (req.method === 'GET' && req.query.tierStats) {
      if (!requireAdmin(req, res, 'marketing')) return;
      const from = Date.parse(String(req.query.from || '')) || 0;
      const out = { disc: { orders: 0, sales: 0, saved: 0 }, cash: { orders: 0, sales: 0, cash: 0 }, levels: {} };
      (await getOrders()).forEach((o) => {
        if (!o.offerChoice || o.status === 'cancelled' || Date.parse(o.createdAt) < from) return;
        const k = o.offerChoice === 'cash' ? 'cash' : 'disc';
        out[k].orders++; out[k].sales += Number(o.total) || 0;
        if (k === 'disc') out.disc.saved += Number(o.tierSaved) || 0; else out.cash.cash += Number(o.cashbackEarned) || 0;
        (o.items || []).forEach((i) => { if (!i.tier) return; const L = out.levels[i.tier.id] = out.levels[i.tier.id] || { disc: 0, cash: 0 }; L[k] += i.qty || 1; });
      });
      return res.status(200).json(out);
    }
    if (req.method === 'GET' && req.query.pushEvent) {
      const ev = await getKV('cust_push_event', null);
      return res.status(200).json(ev);
    }
    if (req.method === 'GET' && req.query.proof) {
      const pid = String(req.query.proof);
      const beats = (await getKV('flash_beats', {}))[pid] || {};
      const viewers = Object.values(beats).filter((t) => now() - t < 75000).length;
      let sold = 0;
      if (req.query.week) {
        const from = now() - 7 * 864e5;
        (await getOrders()).forEach((o) => { if (o.status !== 'cancelled' && Date.parse(o.createdAt) >= from) (o.items || []).forEach((i) => { if (i.id === pid) sold += i.qty || 1; }); });
      } else if (live) {
        const from = Date.parse(cfg.startsAt);
        (await getOrders()).forEach((o) => { if (o.status !== 'cancelled' && Date.parse(o.createdAt) >= from) (o.items || []).forEach((i) => { if (i.id === pid) sold += i.qty || 1; }); });
      }
      res.setHeader('Cache-Control', 'no-store');
      return res.status(200).json({ viewers, sold });
    }
    if (req.method === 'GET' && req.query.ticker) {
      if (!live || !cfg.boost.ticker) return res.status(200).json([]);
      const from = Date.parse(cfg.startsAt);
      const list = (await getOrders())
        .filter((o) => o.status !== 'cancelled' && Date.parse(o.createdAt) >= from)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 8)
        .map((o) => ({ id: o.id.slice(-6), city: String((o.customer && (o.customer.area || o.customer.city)) || '').slice(0, 30), item: String(((o.items || [])[0] || {}).name || '').slice(0, 60), more: Math.max(0, (o.items || []).length - 1), at: o.createdAt }));
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=20');
      return res.status(200).json(list);
    }

    if (req.method === 'POST') {
      if (!rateLimit(req, res, 'flash', 60)) return;
      const sid = cleanSid(body.sid);
      if (body.action === 'beat') {
        if (!live || !cfg.boost.proof || !sid) return res.status(200).json({ ok: false });
        const pid = String(body.pid || '').slice(0, 40);
        const beats = await getKV('flash_beats', {});
        const t = now();
        for (const k of Object.keys(beats)) { for (const s of Object.keys(beats[k])) if (t - beats[k][s] > 90000) delete beats[k][s]; if (!Object.keys(beats[k]).length) delete beats[k]; }
        (beats[pid] = beats[pid] || {})[sid] = t;
        await setKV('flash_beats', beats);
        return res.status(200).json({ ok: true, viewers: Object.keys(beats[pid]).length });
      }
      if (body.action === 'reserve') {
        if (!live || !cfg.boost.reserveMin || !sid) return res.status(200).json({ ok: false });
        const pid = String(body.id || '').slice(0, 40);
        const qty = Math.max(1, Math.min(20, Number(body.qty) || 1));
        const list = (await activeHolds()).filter((h) => !(h.pid === pid && h.sid === sid));
        // الحجز مايتعدّاش وقت نهاية المهرجان
        const until = Math.min(now() + cfg.boost.reserveMin * 6e4, Date.parse(cfg.endsAt) || Infinity);
        list.push({ pid, sid, qty, until });
        await setKV('flash_holds', list.slice(-2000));
        return res.status(200).json({ ok: true, until });
      }
      if (body.action === 'release') {
        await releaseHolds(sid, body.id ? [String(body.id)] : null);
        return res.status(200).json({ ok: true });
      }
      if (body.action === 'notifySub') {
        const sub = body.sub || {};
        if (!/^https:\/\//.test(sub.endpoint || '')) return res.status(400).json({ error: 'اشتراك غير صالح' });
        const list = (await getKV('cust_push', [])).filter((s) => s.endpoint !== sub.endpoint);
        list.push({ endpoint: sub.endpoint, at: new Date().toISOString() });
        await setKV('cust_push', list.slice(-5000));
        return res.status(200).json({ ok: true });
      }
    }
    return res.status(400).json({ error: 'طلب غير معروف' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
