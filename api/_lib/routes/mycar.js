// 🚗 عربيتي — بيانات عربية العميل + سجلها (أعطال وصيانات ومصاريف)
// GET    /api/mycar            → { car, log }
// PUT    /api/mycar  { car }   → حفظ بيانات العربية
// POST   /api/mycar  { entry } → إضافة سطر في السجل (أو تعديله لو فيه id)
// DELETE /api/mycar?id=        → حذف سطر
// كل الطلبات بتوكن العميل — كل عميل بيشوف عربيته بس.
import { getUsers, saveUsers, getOrders, getProducts, getSettings, getMaintenance, getAbandonedCarts, getSavingsLeads, getRequests, getReviews, logActivity } from '../db.js';
import { getUser } from '../auth.js';
import { cors, rateLimit, requireAdmin } from '../util.js';
import { earnPoints, spendPoints, normalizePoints, loyaltyConfig, pointsSummary } from '../points.js';
import { extractInvoice, compareInvoice, carCodes } from './savings.js';
import { aiEnabled } from '../ai.js';
import crypto from 'crypto';

const MAX_LOG = 300;
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const num = (v) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : 0; };
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : new Date().toISOString().slice(0, 10));
const url = (v) => (/^https:\/\/[^\s"'<>]+$/i.test(String(v || '')) ? String(v).slice(0, 500) : '');

function cleanCar(c = {}) {
  return {
    brand: c.brand === 'MINI' ? 'MINI' : 'BMW',
    model: str(c.model, 12).toUpperCase(),
    year: Number(c.year) >= 1980 && Number(c.year) <= 2035 ? Number(c.year) : '',
    engine: str(c.engine, 30),
    vin: str(c.vin, 17).toUpperCase(),
    km: num(c.km),
    plate: str(c.plate, 20),
    color: str(c.color, 20),
    notes: str(c.notes, 300),
    updatedAt: new Date().toISOString(),
  };
}

function cleanEntry(e = {}) {
  const type = ['issue', 'service', 'expense'].includes(e.type) ? e.type : 'service';
  return {
    id: /^cl[\w]{4,30}$/.test(e.id || '') ? e.id : 'cl' + Date.now() + Math.random().toString(36).slice(2, 6),
    type,
    date: date(e.date),
    title: str(e.title, 120),
    notes: str(e.notes, 600),
    cost: num(e.cost),
    km: num(e.km),
    workshop: str(e.workshop, 80),
    status: type === 'issue' ? (e.status === 'fixed' ? 'fixed' : 'open') : '',
    receipt: url(e.receipt),
    // ✅ موثّق: اتعمل من فيكست أو عليه فاتورة مرفوعة
    pointsAwarded: Boolean(e.pointsAwarded),
  };
}

// 📄 ملف العربية العام (اللي العميل بيشاركه وقت البيع) — من غير أسعار ولا أرقام تليفون
async function sharedFile(id) {
  const users = await getUsers();
  const user = users.find((u) => u.carShareId && u.carShareId === id);
  if (!user || !user.car) return null;
  const orders = (await getOrders()).filter((o) => o.userId === user.id && o.status === 'delivered');
  const fixit = orders.flatMap((o) => (o.items || []).map((i) => ({ date: String(o.deliveredAt || o.createdAt).slice(0, 10), title: i.name, source: 'fixit' })));
  const log = (user.carLog || []).filter((e) => e.type !== 'expense').map((e) => ({ date: e.date, title: e.title, type: e.type, status: e.status, km: e.km, workshop: e.workshop, verified: Boolean(e.receipt) }));
  const c = user.car;
  return {
    owner: String(user.name || '').split(/\s+/)[0],
    car: { brand: c.brand, model: c.model, year: c.year, engine: c.engine, km: c.km, vinTail: c.vin ? c.vin.slice(-6) : '' },
    entries: [...fixit, ...log].sort((a, b) => String(b.date).localeCompare(String(a.date))),
    updatedAt: new Date().toISOString(),
  };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  if (req.method === 'GET' && req.query.share) {
    const f = await sharedFile(String(req.query.share).slice(0, 40));
    return f ? res.status(200).json(f) : res.status(404).json({ error: 'الملف غير موجود أو صاحبه وقف المشاركة' });
  }
  // 📊 تقرير شهري لكل العملاء (لوحة التحكم) — رسالة واتساب جاهزة لكل عميل
  if (req.method === 'GET' && req.query.report) {
    if (!requireAdmin(req, res)) return;
    const [users, orders, settings] = await Promise.all([getUsers(), getOrders(), getSettings().catch(() => ({}))]);
    const cfg = loyaltyConfig(settings);
    const monthAgo = Date.now() - 30 * 864e5;
    const list = users.filter((u) => u.account !== 'wholesale').map((u) => {
      const mo = orders.filter((o) => o.userId === u.id && o.status !== 'cancelled' && Date.parse(o.createdAt) > monthAgo);
      const ml = (u.carLog || []).filter((e) => Date.parse(e.date) > monthAgo);
      const ps = pointsSummary(u, Date.now(), cfg.days);
      return {
        id: u.id, name: u.name, phone: u.phone, car: u.car ? `${u.car.model || ''} ${u.car.year || ''}`.trim() : '', km: u.car?.km || 0,
        monthFixit: mo.reduce((s, o) => s + (Number(o.total) || 0), 0), monthOutside: ml.reduce((s, e) => s + (Number(e.cost) || 0), 0),
        openIssues: (u.carLog || []).filter((e) => e.type === 'issue' && e.status === 'open').map((e) => e.title),
        points: ps.points, expiry: ps.pointsNextExpiry,
        lastActive: [u.car?.updatedAt, ...(u.carLog || []).map((e) => e.date), ...orders.filter((o) => o.userId === u.id).map((o) => o.createdAt)].filter(Boolean).sort().pop() || u.createdAt,
      };
    });
    return res.status(200).json(list);
  }
  // 🗂️ ملف العميل الكامل للإدارة + التحكم فيه
  if (req.query.admin) {
    if (!requireAdmin(req, res)) return;
    return adminCustomer(req, res, String(req.query.admin));
  }
  const session = getUser(req);
  if (!session) return res.status(401).json({ error: 'سجّل دخول الأول' });
  try {
    const users = await getUsers();
    const user = users.find((u) => u.id === session.uid);
    if (!user) return res.status(404).json({ error: 'الحساب غير موجود' });
    user.carLog = Array.isArray(user.carLog) ? user.carLog : [];

    if (req.method === 'GET') {
      return res.status(200).json({ car: user.car || null, log: user.carLog, shareId: user.carShareId || '' });
    }
    const body = req.body || {};
    if (req.method === 'PUT' && 'share' in body) {
      // 📄 تشغيل/إيقاف مشاركة ملف العربية
      if (body.share) user.carShareId = user.carShareId || crypto.randomBytes(9).toString('base64url');
      else delete user.carShareId;
      await saveUsers(users);
      return res.status(200).json({ shareId: user.carShareId || '' });
    }
    // 🧾 قراءة فاتورة من بره بالذكاء الاصطناعي + مقارنتها بأسعار فيكست
    if (req.method === 'POST' && body.action === 'scan') {
      if (!rateLimit(req, res, 'mycar_scan', 6)) return;
      if (!aiEnabled()) return res.status(503).json({ error: 'قراءة الفواتير مش متاحة دلوقتي — اكتب البيانات بإيدك' });
      const img = String(body.image || '');
      if (!/^(https:\/\/|data:image\/)/i.test(img)) return res.status(400).json({ error: 'ارفع صورة الفاتورة' });
      const { items } = await extractInvoice([img]);
      const cmp = compareInvoice(items, await getProducts(), carCodes(`${user.car?.model || ''} ${user.car?.engine || ''}`));
      const total = items.reduce((s, i) => s + (Number(i.unit_price) || Number(i.price) || 0) * (Number(i.qty) || 1), 0);
      return res.status(200).json({
        items: items.slice(0, 20).map((i) => ({ name: i.name_ar || i.name, qty: Number(i.qty) || 1, price: Number(i.unit_price) || Number(i.price) || 0 })),
        total: Math.round(total), saving: cmp.totals.saving > 0 ? cmp.totals.saving : 0, matched: cmp.totals.matchedCount,
        ours: cmp.confident.slice(0, 6).map((c) => ({ name: c.product?.name || c.name, price: c.product?.price || c.ourPrice || 0, id: c.product?.id || '' })),
      });
    }
    if (req.method === 'PUT') {
      user.car = cleanCar(body.car);
      await saveUsers(users);
      return res.status(200).json({ car: user.car });
    }
    if (req.method === 'POST') {
      const entry = cleanEntry(body.entry);
      if (!entry.title) return res.status(400).json({ error: 'اكتب عنوان (المشكلة أو اللي اتصلّح)' });
      const i = user.carLog.findIndex((x) => x.id === entry.id);
      // 🎁 نقاط على رفع فاتورة (مرة لكل سطر، وبحد أقصى في الشهر)
      let bonus = 0;
      const prev = i > -1 ? user.carLog[i] : null;
      entry.pointsAwarded = Boolean(prev && prev.pointsAwarded);
      if (entry.receipt && !entry.pointsAwarded && entry.type !== 'issue') {
        const cfg = loyaltyConfig(await getSettings().catch(() => ({})));
        const monthAgo = Date.now() - 30 * 864e5;
        const recent = (user.pointLots || []).filter((l) => l.source === 'receipt' && Date.parse(l.earnedAt) > monthAgo).length;
        if (cfg.receiptPoints > 0 && recent < cfg.receiptMax) {
          earnPoints(user, cfg.receiptPoints, { source: 'receipt', note: entry.title.slice(0, 40) }, Date.now(), cfg.days);
          entry.pointsAwarded = true; bonus = cfg.receiptPoints;
        }
      }
      if (i > -1) user.carLog[i] = entry; else user.carLog.unshift(entry);
      // 🔔 مشكلة جديدة من العميل → تظهر في سجل نشاط الإدارة (فرصة بيع)
      if (i === -1 && entry.type === 'issue') { try { await logActivity('customer', `⚠️ ${user.name} (${user.phone}) سجّل مشكلة في عربيته ${user.car?.model || ''}: ${entry.title}`); } catch {} }
      user.carLog = user.carLog.sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_LOG);
      // 🛣️ لو الكيلومترات في السجل أكبر من المسجّلة، نحدّث عداد العربية
      if (user.car && entry.km > (user.car.km || 0)) user.car.km = entry.km;
      await saveUsers(users);
      return res.status(200).json({ entry, log: user.carLog, car: user.car || null, bonus });
    }
    if (req.method === 'DELETE') {
      const id = String(req.query.id || '');
      user.carLog = user.carLog.filter((x) => x.id !== id);
      await saveUsers(users);
      return res.status(200).json({ ok: true, log: user.carLog });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}

const normPh = (p) => String(p || '').replace(/[^\d]/g, '').replace(/^20(?=1\d{9}$)/, '0');
async function adminCustomer(req, res, id) {
  try {
    const users = await getUsers();
    const user = users.find((u) => u.id === id);
    if (!user) return res.status(404).json({ error: 'العميل غير موجود' });
    const cfg = loyaltyConfig(await getSettings().catch(() => ({})));
    const body = req.body || {};
    if (req.method === 'POST') {
      const a = body.action;
      let note = '';
      if (a === 'points') {
        const n = Math.trunc(Number(body.amount) || 0);
        if (!n) return res.status(400).json({ error: 'اكتب عدد النقاط' });
        if (n > 0) earnPoints(user, n, { source: 'admin', note: str(body.reason, 60) }, Date.now(), cfg.days);
        else spendPoints(user, -n);
        note = `${n > 0 ? '➕' : '➖'} ${Math.abs(n)} نقطة للعميل ${user.name}${body.reason ? ' — ' + str(body.reason, 60) : ''}`;
      } else if (a === 'credit') {
        user.credit = Math.max(0, (Number(user.credit) || 0) + (Number(body.amount) || 0));
        note = `💳 تعديل رصيد ${user.name}: ${body.amount}`;
      } else if (a === 'account') {
        user.account = body.account === 'wholesale' ? 'wholesale' : 'retail';
        note = `🔁 تحويل ${user.name} لحساب ${user.account === 'wholesale' ? 'جملة' : 'قطاعي'}`;
      } else if (a === 'note') {
        user.adminNote = str(body.note, 1000);
      } else if (a === 'car') {
        user.car = cleanCar(body.car);
      } else if (a === 'entry') {
        user.carLog = Array.isArray(user.carLog) ? user.carLog : [];
        const e = cleanEntry(body.entry); if (!e.title) return res.status(400).json({ error: 'اكتب العنوان' });
        e.byAdmin = true;
        const i = user.carLog.findIndex((x) => x.id === e.id);
        if (i > -1) { e.pointsAwarded = user.carLog[i].pointsAwarded; user.carLog[i] = e; } else user.carLog.unshift(e);
        user.carLog.sort((x, y) => y.date.localeCompare(x.date));
      } else if (a === 'delEntry') {
        user.carLog = (user.carLog || []).filter((x) => x.id !== String(body.entryId || ''));
      } else if (a === 'unshare') {
        delete user.carShareId;
      } else if (a === 'blocked') {
        user.blocked = Boolean(body.blocked);
        note = `${user.blocked ? '⛔ إيقاف' : '✅ تفعيل'} حساب ${user.name}`;
      } else return res.status(400).json({ error: 'إجراء غير معروف' });
      normalizePoints(user, Date.now(), cfg.days);
      await saveUsers(users);
      if (note) { try { await logActivity('customer', note); } catch {} }
    }
    // ---- الملف الكامل ----
    const ph = normPh(user.phone);
    const same = (p) => normPh(p) === ph;
    const [orders, maint, carts, leads, reqs, reviews] = await Promise.all([
      getOrders(), getMaintenance().catch(() => []), getAbandonedCarts().catch(() => []), getSavingsLeads().catch(() => []), getRequests().catch(() => []), getReviews().catch(() => []),
    ]);
    const myOrders = orders.filter((o) => o.userId === user.id || same(o.customer && o.customer.phone));
    const { pass, ...safe } = user;
    return res.status(200).json({
      user: { ...safe, ...pointsSummary(user, Date.now(), cfg.days) },
      referredBy: user.referredBy ? (users.find((u) => u.id === user.referredBy) || {}).name || '' : '',
      invited: users.filter((u) => u.referredBy === user.id).map((u) => ({ id: u.id, name: u.name, refUsed: u.refUsed || '' })),
      orders: myOrders,
      maintenance: maint.filter((m) => m.userId === user.id || same(m.phone)),
      carts: carts.filter((c) => same(c.phone)),
      savings: leads.filter((l) => same(l.phone)).map((l) => ({ id: l.id, at: l.at, mode: l.mode, car: l.car, totals: l.totals, lastStage: l.lastStage, imageUrls: l.imageUrls })),
      requests: reqs.filter((r) => same(r.phone)),
      reviews: reviews.filter((r) => r.userId === user.id || same(r.phone)),
    });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
