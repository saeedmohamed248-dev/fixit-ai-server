// 🧑‍🔧 FixIt Care — «مندوبك في الورشة»
// العميل بيطلب مندوب يقعد مكانه في مركز الصيانة اللي بيتعامل معاه. المندوب بيتابع، بيجيب القطع،
// ولو قطعة فيها مشكلة هو اللي بيرجّعها ويجيب بدلها. والعميل بيتابع كل حاجة بالصور من الموقع،
// وبيوافق على كل قطعة وسعرها قبل ما تتشترى.
//
// عام:   POST {action:'create', ...}                  → طلب جديد (بيرجّع id + key للمتابعة)
//        GET  ?id=&key=                                → شاشة المتابعة (بالـ key أو بحساب العميل)
//        GET  ?mine=1                                  → طلبات العميل المسجّل
//        POST {action:'decide', id, key, partId, ok}   → العميل وافق/رفض قطعة
//        GET  ?config=1                                → الأسعار والمناطق (للصفحة)
// إدارة: GET ?all=1 · POST {action:'update', id, ...} · POST {action:'config', ...}
import crypto from 'crypto';
import { getKV, setKV, logActivity } from '../db.js';
import { getUser } from '../auth.js';
import { cors, rateLimit, requireAdmin, validPhone, adminIdentity } from '../util.js';
import { pushAdmins } from '../push.js';
import { autoPush } from '../autopush.js';

export const CARE_STAGES = {
  new: 'طلب جديد',
  confirmed: 'اتأكد — المندوب اتحدد',
  atCenter: 'المندوب في المركز',
  inspect: 'بيتم الفحص',
  approval: 'مستني موافقتك',
  parts: 'بنجيب القطع',
  install: 'بيتركّب',
  test: 'تجربة العربية',
  done: 'العربية جاهزة ✅',
  cancelled: 'اتلغى',
};
export const CARE_DEFAULTS = {
  enabled: true,
  areas: 'القاهرة والجيزة',
  tiers: [
    { id: 'light', name: 'شغلانة خفيفة', hint: 'زيت وفلاتر، تيل، تغيير قطعة واحدة — لحد ٣ ساعات', price: 400 },
    { id: 'medium', name: 'شغلانة متوسطة', hint: 'عفشة، فرامل كاملة، كهربا — نص يوم', price: 750 },
    { id: 'big', name: 'شغلانة كبيرة', hint: 'موتور، فتيس، عَمرة — لليوم الواحد', price: 1200 },
  ],
  pickup: 300, // استلام العربية من البيت وتوصيلها للمركز ورجوعها
};
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const media = (a) => (Array.isArray(a) ? a : []).map((m) => ({ type: m && m.type === 'video' ? 'video' : 'image', url: clean(m && m.url, 400) })).filter((m) => /^https:\/\/res\.cloudinary\.com\//.test(m.url)).slice(0, 12);

export async function careConfig() {
  const c = await getKV('care_config', null);
  const d = CARE_DEFAULTS;
  if (!c) return d;
  return {
    enabled: c.enabled !== false,
    areas: clean(c.areas, 120) || d.areas,
    tiers: (Array.isArray(c.tiers) && c.tiers.length ? c.tiers : d.tiers).slice(0, 6).map((t, i) => ({ id: clean(t.id, 20) || 't' + i, name: clean(t.name, 60), hint: clean(t.hint, 160), price: Math.max(0, Number(t.price) || 0) })),
    pickup: Math.max(0, Number(c.pickup ?? d.pickup) || 0),
  };
}

function publicJob(j) {
  const { key, adminNote, ...rest } = j;
  return rest;
}
function totals(j) {
  const parts = (j.parts || []).filter((p) => p.status === 'approved' || p.status === 'bought' || p.status === 'installed');
  const partsSum = parts.reduce((s, p) => s + (Number(p.price) || 0) * (Number(p.qty) || 1), 0);
  const fee = (Number(j.fee) || 0) + (j.pickup ? Number(j.pickupFee) || 0 : 0) + (Number(j.extraFee) || 0);
  return { partsSum, fee, total: partsSum + fee, paid: Number(j.paid) || 0, due: Math.max(0, partsSum + fee - (Number(j.paid) || 0)) };
}
async function notifyCustomer(j, title, body) {
  try { await autoPush('care', { uid: j.userId, vid: j.vid }, { title, body, url: `/care-track.html?id=${j.id}&key=${j.key}` }); } catch {}
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const q = req.query || {};
    const b = req.body || {};
    const jobs = await getKV('care_jobs', []);

    if (req.method === 'GET' && q.config) return res.status(200).json(await careConfig());

    if (req.method === 'GET' && q.id) {
      const j = jobs.find((x) => x.id === q.id);
      const u = getUser(req);
      if (!j || !(q.key === j.key || (u && u.uid && u.uid === j.userId))) return res.status(404).json({ error: 'الطلب مش موجود' });
      return res.status(200).json({ ...publicJob(j), key: j.key, totals: totals(j), stages: CARE_STAGES });
    }
    if (req.method === 'GET' && q.mine) {
      const u = getUser(req);
      if (!u || !u.uid) return res.status(401).json({ error: 'سجّل دخول الأول' });
      return res.status(200).json(jobs.filter((j) => j.userId === u.uid).reverse().map((j) => ({ id: j.id, key: j.key, number: j.number, stage: j.stage, car: j.car, center: j.center, createdAt: j.createdAt, waiting: (j.parts || []).filter((p) => p.status === 'pending').length })));
    }

    if (req.method === 'POST' && b.action === 'create') {
      if (!rateLimit(req, res, 'care_new', 4, 10 * 60e3)) return;
      const cfg = await careConfig();
      if (!cfg.enabled) return res.status(400).json({ error: 'الخدمة واقفة مؤقتاً' });
      const phone = clean(b.phone, 20).replace(/[\s-]/g, '');
      if (!clean(b.name, 60) || !validPhone(phone)) return res.status(400).json({ error: 'اكتب اسمك ورقم موبايل صحيح' });
      if (!clean(b.center, 120)) return res.status(400).json({ error: 'اكتب اسم مركز الصيانة ومكانه' });
      const tier = cfg.tiers.find((t) => t.id === b.tier) || cfg.tiers[0];
      const u = getUser(req);
      const j = {
        id: 'cj' + Date.now().toString(36) + crypto.randomBytes(2).toString('hex'),
        key: crypto.randomBytes(9).toString('base64url'),
        number: 'CARE-' + String(Date.now()).slice(-6),
        createdAt: new Date().toISOString(),
        stage: 'new',
        name: clean(b.name, 60), phone,
        car: clean(b.car, 80), vin: clean(b.vin, 20).toUpperCase(),
        center: clean(b.center, 120), centerPhone: clean(b.centerPhone, 20), centerMap: clean(b.centerMap, 300),
        date: clean(b.date, 30), problem: clean(b.problem, 800),
        tier: tier.id, tierName: tier.name, fee: tier.price,
        pickup: Boolean(b.pickup), pickupFee: b.pickup ? cfg.pickup : 0, address: clean(b.address, 200),
        partId: clean(b.partId, 60), partName: clean(b.partName, 120), orderNumber: clean(b.orderNumber, 30),
        userId: (u && u.uid) || '', vid: /^[a-z0-9-]{8,40}$/i.test(String(b.vid || '')) ? b.vid : '',
        updates: [{ at: new Date().toISOString(), stage: 'new', text: 'استلمنا طلبك — هنكلمك خلال ساعة نأكد الميعاد ونحدد المندوب' }],
        parts: [], paid: 0,
      };
      await setKV('care_jobs', [...jobs, j].slice(-3000));
      try { await pushAdmins({ title: `🧑‍🔧 طلب مندوب جديد ${j.number}`, body: `${j.name} — ${j.car || ''} — ${j.center}`, url: '/admin.html#care' }); } catch {}
      try { await logActivity('care', `🧑‍🔧 طلب مندوب جديد ${j.number} — ${j.name}`); } catch {}
      return res.status(200).json({ ok: true, id: j.id, key: j.key, number: j.number });
    }

    if (req.method === 'POST' && b.action === 'decide') {
      if (!rateLimit(req, res, 'care_decide', 30)) return;
      const j = jobs.find((x) => x.id === b.id);
      const u = getUser(req);
      if (!j || !(b.key === j.key || (u && u.uid === j.userId))) return res.status(404).json({ error: 'الطلب مش موجود' });
      const p = (j.parts || []).find((x) => x.id === b.partId);
      if (!p || p.status !== 'pending') return res.status(400).json({ error: 'القطعة دي اتحدد قرارها قبل كده' });
      p.status = b.ok ? 'approved' : 'rejected';
      p.decidedAt = new Date().toISOString();
      if (!b.ok && b.note) p.customerNote = clean(b.note, 200);
      j.updates.push({ at: p.decidedAt, stage: j.stage, by: 'customer', text: `${b.ok ? '✅ وافقت على' : '❌ رفضت'}: ${p.name} — ${p.price} ج.م${p.customerNote ? ' (' + p.customerNote + ')' : ''}` });
      await setKV('care_jobs', jobs);
      try { await pushAdmins({ title: `${b.ok ? '✅' : '❌'} ${j.number}: ${p.name}`, body: `${j.name} ${b.ok ? 'وافق' : 'رفض'} — ${p.price} ج.م`, url: '/admin.html#care' }); } catch {}
      return res.status(200).json({ ok: true, totals: totals(j) });
    }

    // ===== إدارة =====
    if (!requireAdmin(req, res, 'orders')) return;
    const who = adminIdentity(req) || {};
    const by = who.name || (who.owner ? 'FixIt' : '');

    if (req.method === 'GET') return res.status(200).json({ jobs: jobs.slice().reverse().map((j) => ({ ...j, totals: totals(j) })), stages: CARE_STAGES, config: await careConfig() });

    if (req.method === 'POST' && b.action === 'config') {
      const c = b.config || {};
      await setKV('care_config', { enabled: c.enabled !== false, areas: clean(c.areas, 120), tiers: c.tiers, pickup: Number(c.pickup) || 0 });
      return res.status(200).json(await careConfig());
    }

    if (req.method === 'POST' && b.action === 'update') {
      const j = jobs.find((x) => x.id === b.id);
      if (!j) return res.status(404).json({ error: 'الطلب مش موجود' });
      const now = new Date().toISOString();
      let notify = null;
      if (b.stage && CARE_STAGES[b.stage] && b.stage !== j.stage) {
        j.stage = b.stage;
        notify = [`🧑‍🔧 ${CARE_STAGES[b.stage]}`, `${j.car || 'عربيتك'} — ${j.number}`];
      }
      ['rep', 'repPhone', 'adminNote', 'center', 'centerPhone', 'date'].forEach((k) => { if (typeof b[k] === 'string') j[k] = clean(b[k], k === 'adminNote' ? 1000 : 120); });
      ['fee', 'extraFee', 'paid'].forEach((k) => { if (b[k] != null && b[k] !== '') j[k] = Math.max(0, Number(b[k]) || 0); });
      const m = media(b.media);
      if (clean(b.text, 1000) || m.length || notify) {
        j.updates.push({ at: now, stage: j.stage, by, text: clean(b.text, 1000) || (notify ? CARE_STAGES[j.stage] : ''), media: m });
        if (!notify && (clean(b.text, 1000) || m.length)) notify = ['📸 تحديث جديد على عربيتك', clean(b.text, 120) || `${m.length} صورة جديدة من المركز`];
      }
      // قطعة جديدة محتاجة موافقة العميل
      if (b.part && clean(b.part.name, 120)) {
        const p = { id: 'p' + Date.now().toString(36), name: clean(b.part.name, 120), price: Math.max(0, Number(b.part.price) || 0), qty: Math.max(1, Number(b.part.qty) || 1), why: clean(b.part.why, 300), media: media(b.part.media), status: b.part.preApproved ? 'approved' : 'pending', at: now };
        j.parts.push(p);
        if (p.status === 'pending') { j.stage = 'approval'; notify = ['⚠️ محتاجين موافقتك', `${p.name} — ${p.price} ج.م · ادخل وافق أو ارفض`]; }
        j.updates.push({ at: now, stage: j.stage, by, text: `🔧 قطعة ${p.status === 'pending' ? 'محتاجة موافقتك' : 'اتضافت'}: ${p.name} — ${p.price} ج.م${p.why ? ' · ' + p.why : ''}`, media: p.media });
      }
      // حالة قطعة: اتشترت / اتركّبت / فيها مشكلة واتبدّلت
      if (b.partStatus && b.partStatus.id) {
        const p = j.parts.find((x) => x.id === b.partStatus.id);
        const ST = { bought: '🛒 اتجابت', installed: '🔧 اتركّبت', replaced: '🔁 كان فيها مشكلة — رجّعناها وجبنا بدلها', returned: '↩️ اترجعت' };
        if (p && ST[b.partStatus.status]) {
          p.status = b.partStatus.status === 'replaced' ? 'bought' : b.partStatus.status;
          if (b.partStatus.status === 'replaced') p.replaced = (p.replaced || 0) + 1;
          j.updates.push({ at: now, stage: j.stage, by, text: `${ST[b.partStatus.status]}: ${p.name}` });
          if (b.partStatus.status === 'replaced') notify = ['🔁 بدّلنا قطعة ليك', `${p.name} كان فيها مشكلة — رجّعناها وجبنا بدلها من غير ما تتحرك`];
        }
      }
      await setKV('care_jobs', jobs);
      if (notify && b.notify !== false) await notifyCustomer(j, notify[0], notify[1]);
      return res.status(200).json({ ...j, totals: totals(j) });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
