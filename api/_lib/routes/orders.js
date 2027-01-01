import crypto from 'crypto';
// POST /api/orders                          → إنشاء طلب جديد (من صفحة السلة)
// GET  /api/orders?mine=1                   → طلبات العميل الحالي (بتوكن العميل)
// GET  /api/orders?track=ORD-123&phone=010  → تتبع طلب (عام)
// GET  /api/orders                          → كل الطلبات (إدارة)
// PUT  /api/orders                          → تغيير حالة طلب (إدارة)
import { getProducts, saveProducts, getOrders, saveOrders, getUsers, saveUsers, logActivity, getSettings, getKV, setKV } from '../db.js';
import { getUser } from '../auth.js';
import { returnedOff, totalAfterReturns } from '../returns.js';
import { findCoupon, calcDiscount, markCouponUsed, unmarkCouponUsed } from './coupons.js';
import { generateFromOrder } from './maintenance.js';
import { markRecovered } from './carts.js';
import { applyToNewOrder, onOrderStatus, onOrderReturn, willEarnCashback } from './cashback.js';
import { pushAdmins } from '../push.js';
import { pushOrderStatus } from '../autopush.js';
import { notifyOrder } from '../whatsapp.js';
import { sendNewOrder, syncOrderStatus, syncReturn } from '../mousstec.js';

// 📣 مصدر الطلب (أول إعلان/لينك جاب العميل) — علشان تقرير «أنهي إعلان بيجيب فلوس»
// 🔎 رقم الطلب والموبايل زي ما العميل بيكتبهم: «Ord- 335193» أو «335193» أو «ord335193» كلهم = ORD-335193
//    والموبايل: مسافات، +20، أرقام عربي (٠١١...) — كله بيتظبط قبل المقارنة
const AR_DIG = '٠١٢٣٤٥٦٧٨٩', FA_DIG = '۰۱۲۳۴۵۶۷۸۹';
const toLatin = (x) => String(x || '').replace(/[٠-٩]/g, (d) => AR_DIG.indexOf(d)).replace(/[۰-۹]/g, (d) => FA_DIG.indexOf(d));
export function normOrderNo(x) { const d = toLatin(x).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^ORD/, ''); return d ? 'ORD-' + d : ''; }
export function normPhoneIn(x) { let d = toLatin(x).replace(/\D/g, ''); if (/^20(1\d{9})$/.test(d)) d = '0' + d.slice(2); if (/^1\d{9}$/.test(d)) d = '0' + d; return d; }
const sameOrder = (o, number, phone) => o.number === normOrderNo(number) && normPhoneIn(o.customer && o.customer.phone) === normPhoneIn(phone) && normPhoneIn(phone).length >= 8;
function cleanAttr(a) {
  if (!a || typeof a !== 'object') return undefined;
  const c = (v, n) => String(v || '').replace(/[^\w\u0600-\u06FF .:/-]/g, '').trim().slice(0, n);
  const out = { src: c(a.src, 30).toLowerCase(), camp: c(a.camp, 80), med: c(a.med, 30).toLowerCase(), at: c(a.at, 30) };
  return out.src ? out : undefined;
}
import { sendCapi } from '../meta.js';
import { heldByOthers, releaseHolds } from './flash.js';
import { tierConfig, tierLive, tierOffer, condFail, tierHold, levelOf } from '../tiers.js';
import { flashConfig, flashLive, flashEligible, flashPrice, flashPctFor, flashHold, FLASH_GRACE_MS } from '../flash.js';
import { normalizePoints, spendPoints, earnPoints, reversePointsForOrder, loyaltyConfig, redeemable, promoActive, welcomeEligible, welcomeAmount } from '../points.js';
import { sendOrderConfirm, sendStatusUpdate } from '../email.js';
import { cors, requireAdmin, rateLimit, validPhone, calcDeposit, shippingFee } from '../util.js';
import { ensureAccMigration, isAccOrder } from '../acc-store.js';

const STATUSES = ['new', 'confirmed', 'shipped', 'delivered', 'cancelled'];
// 💵 الدفع عند الاستلام (cod) هو الخيار الأساسي، والعربون اختياري (للطلبات الكبيرة)
export const cardFeePct = (st = {}) => (st.cardFeePct === undefined || st.cardFeePct === '' || st.cardFeePct === null ? 2.5 : Math.min(10, Math.max(0, Number(st.cardFeePct) || 0)));
// ↩️ مدة الإرجاع (من يوم الاستلام) — من الإعدادات، افتراضي 14 يوم
export const returnWindowDays = (st = {}) => { const n = Number(st.returnDays); return n > 0 && n <= 90 ? Math.round(n) : 14; };
// 🛡️ مدة الضمان بالشهور من نص زي «6 شهور» / «سنة» / «30 يوم»
export function warrantyMonthsOf(w) {
  w = String(w || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (!w.trim() || /بدون|مفيش|no warranty/i.test(w)) return 0;
  if (/سنتين/.test(w)) return 24;
  const n = Number((w.match(/\d+(\.\d+)?/) || [])[0]) || 1;
  if (/سن|year/i.test(w)) return n * 12;
  if (/يوم|day/i.test(w)) return n / 30.4;
  if (/اسبوع|أسبوع|week/i.test(w)) return n / 4.3;
  return n;
}
// الكميات اللي اترجعت قبل كده (طلبات إرجاع اتوافق عليها أو لسه بتتراجع) لكل سطر في الطلب
function returnedQty(order) {
  const out = {};
  for (const r of [...(order.returns || []), order.returnRequest].filter(Boolean)) {
    if (r.status === 'rejected' || !Array.isArray(r.items)) continue;
    for (const i of r.items) out[i.idx] = (out[i.idx] || 0) + (Number(i.qty) || 0);
  }
  return out;
}
// الفلوس اللي العميل دفعها فعلاً في البنود دي (من غير الشحن ورسوم الفيزا) — الرصيد/الكاش باك/النقاط بيرجعوا لوحدهم
export function returnMoneyOf(order, itemsVal) {
  const base = (order.items || []).reduce((s2, i) => s2 + (Number(i.price) || 0) * (Number(i.qty) || 0), 0) || 1;
  const paid = Math.max(0, (Number(order.total) || 0) - (Number(order.shipping) || 0) - (Number(order.cardFee) || 0));
  return Math.round(paid * Math.min(1, itemsVal / base));
}
async function restoreBenefits(order, share) {
  const prev = Math.min(1, Number(order.retShare) || 0);
  const cum = Math.min(1, prev + share);
  order.retShare = cum;
  const full = cum >= 0.999;
  const back = order.retBack = order.retBack || {};
  // المطلوب يرجع لحد دلوقتي (تراكمي) ناقص اللي رجع قبل كده
  const due = (k, total) => { const t = full ? Math.floor(Number(total) || 0) : Math.floor((Number(total) || 0) * cum); const d = Math.max(0, t - (back[k] || 0)); back[k] = (back[k] || 0) + d; return d; };
  const out = {};
  const users = await getUsers();
  const u = users.find((x) => (order.userId && x.id === order.userId) || (x.phone && x.phone === order.customer.phone));
  let uChanged = false, days;
  try { days = loyaltyConfig(await getSettings()).days; } catch {}
  // 💳 رصيد الحساب اللي اتخصم في الطلب
  const cr = due('credit', order.creditUsed);
  if (cr && u) { u.credit = (u.credit || 0) + cr; out.credit = cr; uChanged = true; }
  // ⭐ النقاط اللي صرفها ترجعله — واللي كسبها من القطع دي تتشال
  const pu = due('pointsUsed', order.pointsUsed);
  if (pu && u) { earnPoints(u, pu, { source: 'refund', note: order.number }, Date.now(), days); out.pointsBack = pu; uChanged = true; }
  const pe = due('pointsEarned', order.pointsEarned);
  if (pe && u) { const r = spendPoints(u, pe); out.pointsRemoved = r.total; uChanged = true; }
  if (full && u) {
    // 🤝 خصم الدعوة يرجع متاح لو الطلب كله رجع
    if (u.refUsed === order.number) { delete u.refUsed; out.refAgain = true; uChanged = true; }
  }
  // 🤝 مكافأة صاحب الدعوة اتلغت لو الطلب كله رجع
  if (full && order.referrerId && order.refPaid && !order.refRevoked) {
    try { const cfg = loyaltyConfig(await getSettings()); const ref = users.find((x) => x.id === order.referrerId); if (ref && cfg.refBonus > 0) { spendPoints(ref, cfg.refBonus); uChanged = true; } order.refRevoked = true; } catch {}
  }
  if (uChanged) await saveUsers(users);
  // 💰 الكاش باك: المكتسب بيقل، واللي اتصرف في الطلب بيرجع لرصيده
  try { await onOrderReturn(order, full ? 1 : share); } catch {}
  if (Number(order.cashbackUsed) > 0) out.cashbackBack = full ? Number(order.cashbackUsed) - Math.floor(Number(order.cashbackUsed) * prev) : Math.floor(Number(order.cashbackUsed) * share);
  // 🎟️ الكوبون يرجع متاح (لو الفاتورة كلها رجعت)
  if (full && order.coupon && !order.couponRestored) { try { await unmarkCouponUsed(order.coupon); order.couponRestored = true; out.coupon = order.coupon; } catch {} }
  return out;
}
// الفاتورة كلها اترجعت؟
const markFull = (order) => { const d = returnedQty(order); if ((order.items || []).every((it, idx) => (d[idx] || 0) >= (Number(it.qty) || 0))) order.fullyReturned = true; };
const RKIND = { refund: 'إرجاع', exchange: 'استبدال', warranty: 'ضمان' };
const retWhat = (r) => (r.items || []).map((i) => `${i.name}${i.qty > 1 ? ' ×' + i.qty : ''}`).join('، ');
// تنفيذ المرتجع: رصيد للعميل / فلوس رجعت / من غير فلوس + رجوع للمخزون + تقليل الكاش باك بنفس النسبة
async function applyReturn(order, entry, { method, amount, restock, by }) {
  let credited = 0, hasAccount = false;
  if (method === 'credit' && amount > 0) {
    const users = await getUsers();
    const u = users.find((x) => (order.userId && x.id === order.userId) || (x.phone && x.phone === order.customer.phone));
    if (u) { u.credit = (u.credit || 0) + amount; credited = amount; hasAccount = true; await saveUsers(users); }
  }
  entry.method = method;
  entry.rid = entry.rid || 'r' + Date.now().toString(36) + crypto.randomBytes(3).toString('hex'); // مفتاح المرتجع عند موس تك
  entry.credit = method === 'credit' ? credited : 0;
  entry.refunded = method === 'cash' ? amount : 0;
  entry.decidedAt = new Date().toISOString();
  entry.decidedBy = by || '';
  // الفلوس اللي رجعت للعميل (رصيد أو كاش) بتتخصم من إيراد الطلب في التحليلات
  if (method !== 'none') order.returnedAmount = (Number(order.returnedAmount) || 0) + amount;
  if (restock) {
    const products = await getProducts();
    let changed = false;
    order.restockedQty = order.restockedQty || {};
    for (const i of entry.items || []) {
      const p = products.find((x) => x.id === i.id);
      if (!p) continue;
      p.stock = (Number(p.stock) || 0) + i.qty;
      p.sold = Math.max(0, (Number(p.sold) || 0) - i.qty);
      order.restockedQty[i.idx] = (order.restockedQty[i.idx] || 0) + i.qty;
      changed = true;
    }
    if (changed) { await saveProducts(products); entry.restocked = true; }
  }
  // ♻️ كل اللي العميل استخدمه أو كسبه على القطع اللي رجعت بيرجع لأصله (بنفس النسبة — ولو الفاتورة كلها رجعت يرجع كله)
  const base = (order.items || []).reduce((s2, i) => s2 + (Number(i.price) || 0) * (Number(i.qty) || 0), 0) || 1;
  const share = Math.min(1, (Number(entry.amount) || 0) / base);
  try { entry.restored = await restoreBenefits(order, share); } catch (e) { console.warn('restore', e.message); }
  order.timeline = (order.timeline || []).concat({ s: 'returned', at: entry.decidedAt, by: by || 'الإدارة', amt: method === 'none' ? 0 : amount }).slice(-20);
  return { credited, hasAccount };
}
// ↩️ مرتجع اتعمل في موس تك → يتعلّم على طلب الموقع (إيراد ونقاط وكاش باك). المخزون بيوصل لوحده من موس تك فمابنزوّدهوش هنا
export async function applyMousstecReturn(b) {
  const ref = Number(b.ref) || 0, orders = await getOrders(), order = orders.find((o) => o.number === normOrderNo(b.order));
  if (!ref) return { code: 400, error: 'رقم المرتجع ناقص' };
  if (!order) return { code: 404, error: 'الطلب مش موجود' };
  const all = [...(order.returns || []), order.returnRequest].filter(Boolean);
  // ده مرتجع الموقع نفسه والمحاسب اعتمده
  const mine = b.rid && all.find((r) => r.rid === b.rid);
  if (mine) { mine.ms = { ...(mine.ms || {}), id: ref, posted: true, retry: false, reason: '', at: new Date().toISOString() }; await saveOrders(orders); return { code: 200, linked: true }; }
  if (all.some((r) => r.msRef === ref)) return { code: 200, duplicate: true };
  // العميل كان طالب إرجاع ومستني؟ يبقى هو ده
  const pend = order.returnRequest && order.returnRequest.status === 'pending' ? order.returnRequest : null;
  const done = returnedQty(pend ? { ...order, returnRequest: null } : order), items = [];
  for (const it of (Array.isArray(b.items) ? b.items : []).slice(0, 50)) {
    let need = Math.floor(Number(it.qty) || 0);
    for (const [idx, src] of (order.items || []).entries()) {
      if (need <= 0 || String(src.sku || '') !== String(it.sku || '') || !src.sku) continue;
      const had = items.filter((x) => x.idx === idx).reduce((a, x) => a + x.qty, 0), qty = Math.min(need, (Number(src.qty) || 0) - (done[idx] || 0) - had);
      if (qty > 0) { items.push({ idx, id: src.id, name: src.name, qty, price: Number(src.price) || 0 }); need -= qty; }
    }
  }
  if (!items.length) return { code: 409, error: 'القطع دي مش في الطلب أو اترجعت قبل كده' };
  const amount = Math.max(0, Math.min(Number(b.amount) || 0, (Number(order.total) || 0) - returnedOff(order))), refund = Math.max(0, Math.min(Number(b.refund) || 0, amount));
  const entry = pend || { kind: 'refund', reason: '', at: new Date().toISOString(), admin: true };
  Object.assign(entry, { items, amount: items.reduce((a, i) => a + i.price * i.qty, 0), status: 'approved', msRef: ref }); if (!entry.reason) entry.reason = String(b.reason || '').trim().slice(0, 300) || 'مرتجع اتسجّل في موس تك';
  await applyReturn(order, entry, { method: 'cash', amount, restock: false, by: 'موس تك' });
  entry.refunded = refund; entry.offDue = amount - refund; // اللي اتخصم من حسابه من غير ما ياخد كاش
  order.restockedQty = order.restockedQty || {}; for (const i of items) order.restockedQty[i.idx] = (order.restockedQty[i.idx] || 0) + i.qty;
  if (!pend) order.returns = (order.returns || []).concat(entry).slice(-20);
  markFull(order); await saveOrders(orders);
  await logActivity('credit', `↩️ مرتجع ${order.number} (${order.customer.name}) جه من موس تك #${ref} — ${retWhat(entry)} — ${amount} ج.م`, 'موس تك');
  return { code: 200, applied: true };
}
// 🧾 طلب من فريق واتساب: قطعة اتجابت مخصوص للعميل (مش من منتجات الموقع، فمفيش مخزون يتخصم)
export async function createSourcedOrder({ name, phone, city, address, item, notes, ref }) {
  const orders = await getOrders();
  const dup = orders.find((o) => o.caseRef === ref && o.status !== 'cancelled');
  if (dup) return dup;
  const total = item.price * item.qty;
  const order = {
    id: 'o' + Date.now(), number: 'ORD-' + String(Date.now()).slice(-6), createdAt: new Date().toISOString(), status: 'new',
    customer: { name, phone, city: city || '', address }, userId: null, email: '', notes: notes || '', payment: 'cod',
    items: [{ id: '', sku: '', name: item.name, condition: item.condition || undefined, price: item.price, qty: item.qty }],
    subtotal: total, discount: 0, coupon: '', pointsUsed: 0, creditUsed: 0, total, source: 'whatsapp', caseRef: ref,
  };
  orders.unshift(order);
  await saveOrders(orders);
  await logActivity('order', `💬 طلب من واتساب ${order.number} (${ref}) — ${name} — ${total} ج.م`);
  await notifyOrder(order, 'received');
  await sendNewOrder(order);
  return order;
}
const PAYMENTS = ['cod', 'deposit', 'instapay', 'wallet', 'card', 'installments'];

export default async function handler(req, res) {
  if (cors(req, res)) return;

  try {
    if (req.method === 'POST') {
      const body = req.body || {};

      // 📸 العميل رفع سكرين التحويل من الموقع (برقم الطلب + الموبايل)
      if (body.action === 'pay_proof') {
        if (!rateLimit(req, res, 'payproof', 6)) return;
        const img = String(body.image || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 900000) return res.status(400).json({ error: 'الصورة مش مظبوطة أو كبيرة — جرّب تاني' });
        const orders = await getOrders();
        const order = orders.find((o) => sameOrder(o, body.number, body.phone));
        if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
        await setKV('payproof:' + order.number, { image: img, at: new Date().toISOString() });
        order.proofAt = new Date().toISOString();
        await saveOrders(orders);
        await logActivity('order', `📸 سكرين تحويل وصل على ${order.number} من ${order.customer.name}`);
        try { await pushAdmins({ kind: 'order', perm: 'orders', title: `📸 سكرين تحويل — ${order.number}`, body: `${order.customer.name} حوّل ${order.payment === 'deposit' ? order.deposit : order.total} ج.م — راجع وأكّد الطلب`, url: '/admin.html#orders' }); } catch {}
        return res.status(200).json({ ok: true });
      }
      // ⚡ العميل دفع من لينك «ادفع دلوقتي ووفّر»: بنحفظ السكرين، ولو لسه في الوقت بنطبّق الخصم على الفاتورة
      if (body.action === 'pay_offer_proof') {
        if (!rateLimit(req, res, 'payproof', 6)) return;
        const img = String(body.image || '');
        if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 900000) return res.status(400).json({ error: 'الصورة مش مظبوطة أو كبيرة — جرّب تاني' });
        const orders = await getOrders();
        const order = orders.find((o) => o.payOffer && o.payOffer.token === String(body.token || ''));
        if (!order || order.status === 'cancelled') return res.status(404).json({ error: 'اللينك ده مش صالح' });
        if (order.paid) return res.status(400).json({ error: 'الطلب ده اتدفع خلاص ✅' });
        const po = order.payOffer;
        let applied = false;
        if (!po.appliedAt && Date.now() < Date.parse(po.expiresAt)) {
          order.total = Math.max(0, (Number(order.total) || 0) - po.amount);
          po.appliedAt = new Date().toISOString(); applied = true;
        }
        // 💳 كان مختار فيزا ودفع تحويل → نشيل رسوم الفيزا
        if (order.payment === 'card' && Number(order.cardFee) > 0) { order.total = Math.max(0, (Number(order.total) || 0) - Number(order.cardFee)); order.cardFee = undefined; order.cardFeePct = undefined; }
        if (order.payment === 'cod' || order.payment === 'card') order.payment = ['instapay', 'wallet'].includes(body.method) ? body.method : 'instapay';
        await setKV('payproof:' + order.number, { image: img, at: new Date().toISOString() });
        order.proofAt = new Date().toISOString();
        order.timeline = (order.timeline || []).concat({ s: 'proof', at: order.proofAt, by: order.customer.name, amt: order.total }).slice(-20);
        await saveOrders(orders);
        await logActivity('order', `⚡ ${order.customer.name} دفع ${order.number} من لينك «ادفع دلوقتي»${applied ? ` وخد خصم ${po.amount}` : ''} — ${order.total} ج.م`);
        try { await pushAdmins({ kind: 'order', perm: 'orders', title: `⚡ دفع بدري — ${order.number}`, body: `${order.customer.name} بعت سكرين ${order.total} ج.م${applied ? ` (خد خصم ${po.amount})` : ''} — راجع وأكّد`, url: '/admin.html#orders' }); } catch {}
        return res.status(200).json({ ok: true, applied, total: order.total });
      }
      // ↩️ طلب إرجاع من العميل
      if (body.action === 'return_request') {
        if (!rateLimit(req, res, 'returns', 5)) return;
        const orders = await getOrders();
        const order = orders.find((o) => sameOrder(o, body.number, body.phone));
        if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
        if (order.returnRequest && order.returnRequest.status === 'pending') return res.status(400).json({ error: 'فيه طلب إرجاع لسه بنراجعه على الطلب ده — هنكلمك قريب' });
        if (!['delivered', 'shipped', 'with_courier'].includes(order.status)) return res.status(400).json({ error: 'الإرجاع بيكون بعد ما الطلب يوصلك' });
        let st = {};
        try { st = await getSettings(); } catch {}
        const kind = ['refund', 'exchange', 'warranty'].includes(body.kind) ? body.kind : 'refund';
        const delivered = Date.parse(order.deliveredAt || order.updatedAt || order.createdAt);
        const days = returnWindowDays(st);
        const already = returnedQty(order);
        // القطع اللي اختارها (بالترتيب في الطلب) — لو مفيش اختيار (نسخة قديمة) نعتبر الطلب كله
        const pick = Array.isArray(body.items) && body.items.length ? body.items : (order.items || []).map((_, idx) => ({ idx, qty: (order.items[idx] || {}).qty }));
        const items = [];
        for (const it of pick.slice(0, 30)) {
          const idx = Number(it.idx);
          const src = (order.items || [])[idx];
          if (!src) continue;
          const left = (Number(src.qty) || 0) - (already[idx] || 0);
          const qty = Math.min(left, Math.max(1, Math.floor(Number(it.qty) || 1)));
          if (qty <= 0) continue;
          if (kind === 'warranty') {
            let wtxt = src.warranty;
            if (wtxt === undefined || wtxt === '') { try { wtxt = ((await getProducts()).find((p) => p.id === src.id) || {}).warranty; } catch {} }
            const m = warrantyMonthsOf(wtxt);
            if (!m) return res.status(400).json({ error: `«${src.name}» مالهاش ضمان` });
            if (order.status !== 'delivered' || Date.now() > delivered + m * 30.4 * 864e5) return res.status(400).json({ error: `ضمان «${src.name}» خلص` });
          }
          items.push({ idx, id: src.id, name: src.name, qty, price: Number(src.price) || 0 });
        }
        if (!items.length) return res.status(400).json({ error: 'اختار القطعة اللي عاوز ترجعها' });
        if (kind !== 'warranty' && order.status === 'delivered' && Date.now() > delivered + days * 864e5) {
          return res.status(400).json({ error: `مدة الإرجاع (${days} يوم من الاستلام) خلصت — لو فيها عيب استخدم الضمان` });
        }
        const REASONS = { wrong: 'مش هي القطعة / مش مناسبة لعربيتي', defect: 'فيها عيب أو مش شغالة', damaged: 'وصلت مكسورة أو متخبطة', changed: 'غيّرت رأيي / مش محتاجها', other: 'سبب تاني' };
        const why = REASONS[body.reasonKind] ? body.reasonKind : 'other';
        const prev = order.returnRequest && order.returnRequest.status !== 'pending' ? [order.returnRequest] : [];
        order.returns = (order.returns || []).concat(prev).slice(-10);
        order.returnRequest = {
          kind, items, reasonKind: why,
          reason: (REASONS[why] + (String(body.reason || '').trim() ? ' — ' + String(body.reason).trim() : '')).slice(0, 500),
          amount: items.reduce((s2, i) => s2 + i.price * i.qty, 0),
          at: new Date().toISOString(),
          status: 'pending',
          refund: returnMoneyOf(order, items.reduce((s2, i) => s2 + i.price * i.qty, 0)),
        };
        order.timeline = (order.timeline || []).concat({ s: 'return_req', at: order.returnRequest.at, by: order.customer.name }).slice(-20);
        await saveOrders(orders);
        const KAR = { refund: '↩️ استرجاع', exchange: '🔄 استبدال', warranty: '🛡️ ضمان' };
        const what = items.map((i) => `${i.name}${i.qty > 1 ? ' ×' + i.qty : ''}`).join('، ');
        await logActivity('order', `${KAR[kind]} على ${order.number} من ${order.customer.name}: ${what} — ${order.returnRequest.reason}`);
        try { await pushAdmins({ kind: 'order', perm: 'orders', title: `${KAR[kind]} — ${order.number}`, body: `${order.customer.name}: ${what} — ${REASONS[why]}`, url: '/admin.html#orders' }); } catch {}
        return res.status(200).json({ ok: true, request: order.returnRequest });
      }

      const { customer, items } = body;

      if (!rateLimit(req, res, 'orders', 10)) return;
      const pickup = body.fulfillment === 'pickup';   // 🏬 استلام من الفرع (مش شحن)
      if (!customer?.name || !customer?.phone || (!pickup && !customer?.address)) {
        return res.status(400).json({ error: pickup ? 'الاسم ورقم الموبايل مطلوبين' : 'الاسم ورقم الموبايل والعنوان مطلوبين' });
      }
      if (!validPhone(customer.phone)) {
        return res.status(400).json({ error: 'رقم الموبايل لازم يكون 11 رقم ويبدأ بـ 01' });
      }
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'السلة فارغة' });
      }

      const products = await getProducts();
      // ⚡ سعر الفلاش سيل (بدقيقتين سماح للي كان بيدفع لما العداد خلص) — قطاعي بس
      let fcfg = null;
      try { fcfg = flashConfig(await getSettings()); } catch {}
      const flashOn = fcfg && fcfg.mode !== 'cashback' && body.mode !== 'wholesale' && flashLive(fcfg, Date.now(), FLASH_GRACE_MS);
      // 🎯 «اختار عرضك»: خصم فوري (disc) أو كاش باك أكبر (cash) — اختيار واحد للطلب كله
      let tcfg = null;
      try { tcfg = tierConfig(await getSettings()); } catch {}
      // 🚫 عرض واحد بس في الطلب: لو العميل بيصرف رصيد كاش باك → مفيش «اختار عرضك» على الطلب ده
      const tierOn = tcfg && body.mode !== 'wholesale' && body.offerChoice !== 'none' && !body.useCashback && tierLive(tcfg, Date.now(), FLASH_GRACE_MS);
      const offerChoice = body.offerChoice === 'cash' ? 'cash' : 'disc';
      // لو الاختيار مش متاح للقطعة دي (الخصم خلص وقته مثلاً) ناخد التاني
      const pickFor = (o) => (offerChoice === 'disc' ? (o.disc ? 'disc' : o.cash ? 'cash' : null) : (o.cash ? 'cash' : o.disc ? 'disc' : null));
      const usedChoices = new Set();
      let fullSub = 0;
      let tierCash = 0, tierSaved = 0;
      const flashFor0 = (product) => (flashOn && flashEligible(product, fcfg) ? flashPrice(product.price, fcfg, product.cost) : Number(product.price));
      // القطعة اللي عليها مهرجان كاش باك مابتاخدش «اختار عرضك» كمان (نفس قاعدة الموقع)
      const festOn = (product) => fcfg && fcfg.mode === 'cashback' && flashLive(fcfg, Date.now(), FLASH_GRACE_MS) && flashEligible(product, fcfg);
      const flashFor = (product) => {
        const f = flashFor0(product);
        if (f !== Number(product.price) || !tierOn || festOn(product)) return f;
        const o = tierOffer(product, tcfg, Date.now(), FLASH_GRACE_MS);
        return o && pickFor(o) === 'disc' ? o.discPrice : f;
      };
      const orderItems = [];

      // السعر يُحسب من قاعدة البيانات وليس من المتصفح
      // نجمع نفس المنتج لو اتكرر في الطلب — عشان التكرار مايتخطّاش فحص المخزون
      const merged = new Map();
      for (const item of items.slice(0, 50)) {
        const id = String(item && item.id || '');
        const qty = Math.min(999, Math.max(1, Math.floor(Number(item.qty)) || 1));
        const prev = merged.get(id);
        merged.set(id, { id, qty: (prev ? prev.qty : 0) + qty, variant: (prev && prev.variant) || String(item.variant || '').slice(0, 60), partNumber: (prev && prev.partNumber) || item.partNumber, positions: (prev && prev.positions) || item.positions || (item.position ? { [item.position]: qty } : null) });
      }
      for (const item of merged.values()) {
        const product0 = products.find((p) => p.id === item.id);
        if (!product0) return res.status(400).json({ error: 'منتج غير موجود في الطلب' });
        // 🎨 اختيارات القطعة (لون/نوع): لو ليها اختيارات لازم العميل يختار، والسعر/المخزون بتوع الاختيار
        const vars = Array.isArray(product0.variants) ? product0.variants : [];
        const vSel = vars.length ? vars.find((v) => v.name === item.variant) : null;
        if (vars.length && !vSel) return res.status(400).json({ error: `اختار ${product0.variantLabel || 'اللون/النوع'} لـ "${product0.name}" من صفحة المنتج` });
        const product = vSel ? { ...product0, price: Number(vSel.price) > 0 ? Number(vSel.price) : product0.price, stock: vSel.stock != null && vSel.stock !== '' ? Math.min(Number(vSel.stock) || 0, product0.stock) : product0.stock } : product0;
        const qty = item.qty;
        // ⛔ القطعة دي هتنزل في المهرجان — البيع واقف لحد ما يبدأ
        if (fcfg && flashHold(fcfg) && flashEligible(product, fcfg)) {
          const mins = Math.max(1, Math.ceil((Date.parse(fcfg.startsAt) - Date.now()) / 6e4));
          if (fcfg.mode === 'cashback') return res.status(409).json({ error: `«${product.name}» داخلة في الكاش باك ${fcfg.pct}% اللي بيبدأ بعد ${mins} دقيقة — سيبها في السلة وأكّد طلبك أول ما العداد يخلص 💰` });
          return res.status(409).json({ error: `«${product.name}» هتنزل لـ ${flashPrice(product.price, fcfg, product.cost)} ج.م (خصم ${flashPctFor(product.price, fcfg, product.cost)}%) بعد ${mins} دقيقة — سيبها في السلة وأكّد طلبك أول ما المهرجان يبدأ ⚡`, flashHold: true, startsAt: fcfg.startsAt });
        }
        // ⛔ القطعة دي في «اختار عرضك» اللي لسه مابدأش — البيع واقف لحد ما يبدأ
        if (tcfg && tierHold(tcfg) && levelOf(product0, tcfg) && body.mode !== 'wholesale') {
          const mins = Math.max(1, Math.ceil((Date.parse(tcfg.startsAt) - Date.now()) / 6e4));
          return res.status(409).json({ error: `«${product.name}» داخلة في عرض «${tcfg.title || 'اختار عرضك'}» اللي بيبدأ بعد ${mins} دقيقة — سيبها في السلة وأكّد طلبك أول ما العرض يبدأ 🎯`, tierHold: true, startsAt: tcfg.startsAt });
        }
        if (!(Number(product.price) > 0)) {
          return res.status(400).json({ error: `"${product.name}" سعره بيتحدد عند الطلب — كلّمنا واتساب` });
        }
        // 🚚 القطعة خلصت بس فيه شحنة جاية: بتتحجز من الشحنة (دفع مقدّم)
        const inc = product.incoming && Date.parse(product.incoming.eta) ? product.incoming : null;
        const preAv = inc ? Math.max(0, inc.qty - (inc.reserved || 0)) : 0;
        const isPre = !(Number(product.stock) > 0) && preAv >= qty && body.mode !== 'wholesale';
        if (product.stock < qty && !isPre) {
          return res.status(400).json({ error: preAv && !(Number(product.stock) > 0) ? `متاح حجز ${preAv} بس من "${product.name}" من الشحنة الجاية` : `الكمية المتاحة من "${product.name}" هي ${product.stock} فقط` });
        }
        // 🔒 وقت المهرجان: فيه قطع محجوزة لعملاء تانيين لسه في السلة
        if (!isPre && flashOn && fcfg.boost.reserveMin) {
          const held = await heldByOthers(product.id, String(body.sid || ''));
          if (product.stock - held < qty) {
            return res.status(409).json({ error: `«${product.name}» محجوزة دلوقتي في سلة عميل تاني — لو ما كمّلش هترجع خلال دقايق، جرّب تاني` });
          }
        }
        // ↔️ مخزون لكل جهة (يمين/شمال...): لازم توزيع الجهات يساوي الكمية ومايزيدش عن مخزون كل جهة
        if (hasSideStock(product)) {
          const pm = cleanPosMap(item.positions, product.positions) || {};
          const sum = Object.values(pm).reduce((a, b) => a + b, 0);
          if (sum !== qty) return res.status(400).json({ error: `اختار الجهات (يمين/شمال...) لـ "${product.name}" من صفحة المنتج — الكمية مش مطابقة` });
          for (const [k, q] of Object.entries(pm)) {
            const avail = Number(product.positionStock[k]) || 0;
            if (q > avail) return res.status(400).json({ error: `المتاح من "${product.name}" ${POS_AR[k] || k}: ${avail} بس` });
          }
        }
        orderItems.push({
          id: product.id, sku: product.sku, name: product.name + (vSel ? ` — ${vSel.name}` : ''), variant: vSel ? vSel.name : undefined,
          condition: product.condition, category: product.category, price: flashFor(product), qty, flash: flashFor(product) !== Number(product.price) ? Math.round((1 - flashFor(product) / Number(product.price)) * 100) : undefined,
          // 🔢 البارت نمبر اللي العميل اختاره (لو القطعة ليها أكتر من رقم)
          partNumber: String(item.partNumber || '').trim().slice(0, 40),
          // 🛡️ الضمان وقت البيع (لمحفظة الضمانات عند العميل)
          warranty: String(product.warranty || '').slice(0, 60),
          // ↔️ مكان التركيب اللي اختاره (يمين/شمال/...) — لازم يكون من اختيارات المنتج
          positions: cleanPosMap(item.positions, product.positions),
        });
        fullSub += Number(product.price) * qty;
        if (isPre) orderItems[orderItems.length - 1].preorder = { eta: inc.eta };
        if (tierOn && flashFor0(product) === Number(product.price) && !festOn(product)) {
          const o = tierOffer(product, tcfg, Date.now(), FLASH_GRACE_MS);
          const ch = o && pickFor(o);
          if (ch) {
            const it = orderItems[orderItems.length - 1];
            it.tier = { id: o.id, choice: ch };
            usedChoices.add(ch);
            if (ch === 'cash') { tierCash += o.cashAmt * qty; it.flash = undefined; }
            else tierSaved += (Number(product.price) - o.discPrice) * qty;
          }
        }
      }

      // 🚚 الحجز من شحنة جاية بالدفع المقدّم بس
      if (orderItems.some((i) => i.preorder) && !['card', 'instapay', 'wallet', 'deposit'].includes(body.payment)) {
        return res.status(400).json({ error: '🚚 حجز القطع اللي جاية بيكون بالدفع المقدّم أو بعربون (انستاباي · محفظة · فيزا · عربون)' });
      }
      // 💳 قطع «اختار عرضك» بالدفع المقدّم بس (انستاباي / فيزا / عربون)
      // 📋 شروط الاختيار (أقل طلب / مسجّل / أول طلب / طرق الدفع)
      if (usedChoices.size) {
        const sess = getUser(req);
        const ph = String((body.customer && body.customer.phone) || '').trim();
        const hasOrders = (tcfg.discCond.first || tcfg.cashCond.first) ? (await getOrders()).some((o) => o.status !== 'cancelled' && ((sess && o.userId === sess.uid) || (ph && o.customer && o.customer.phone === ph))) : false;
        for (const ch of usedChoices) {
          const why = condFail(ch === 'disc' ? tcfg.discCond : tcfg.cashCond, { total: fullSub, user: sess, hasOrders, payment: body.payment });
          if (why) return res.status(400).json({ error: `${ch === 'disc' ? '🟠 الخصم' : '🔵 الكاش باك'}: ${why}` });
        }
      }
      const tierPrepay = tierOn && tcfg.payOnly && orderItems.some((i) => i.tier);
      if (tierPrepay && !['card', 'instapay', 'wallet', 'deposit'].includes(body.payment)) {
        return res.status(400).json({ error: 'قطع العرض بتتحجز بالدفع المقدّم بس: انستاباي أو محفظة أو فيزا أو عربون 💳' });
      }
      const subtotal = orderItems.reduce((sum, i) => sum + i.price * i.qty, 0);

      // 🚫 قاعدة «عرض واحد في الطلب» — بتتطبّق هنا في السيرفر (محدش يقدر يلفّ عليها من المتصفح)
      const wantsPoints = Number(body.usePoints) > 0;
      // بنسجّل محاولات جمع العروض على حساب العميل (بتظهر تنبيه في ملفه عند الإدارة)
      const promoBlock = async (msg) => {
        try { const ss = getUser(req); if (ss) { const us = await getUsers(); const uu = us.find((x) => x.id === ss.uid); if (uu) { uu.promoBlocks = (uu.promoBlocks || 0) + 1; await saveUsers(us); } } } catch {}
        return res.status(400).json({ error: msg });
      };
      if (body.useCashback && (body.coupon || wantsPoints)) return promoBlock('💰 رصيد الكاش باك مش بيتجمع مع كود خصم أو نقاط — اختار واحد بس');
      if (body.coupon && wantsPoints) return promoBlock('🎟️ كود الخصم مش بيتجمع مع النقاط — اختار واحد بس');
      if (usedChoices.size && (body.coupon || wantsPoints)) return promoBlock('🎯 عرض «اختار عرضك» مش بيتجمع مع كود خصم أو نقاط — شيل الكود/النقاط أو كمّل بالعرض');
      // الترحيب/الدعوة مش بيتجمعوا مع عرض تاني: صرف رصيد، «اختار عرضك»، أو طلب هيكسب كاش باك من حملة/مهرجان
      const noAutoDisc = Boolean(body.useCashback) || usedChoices.size > 0 || (!body.useCashback && await willEarnCashback(orderItems, subtotal));

      // الكوبون يُتحقق منه في السيرفر
      let discount = 0;
      let couponCode = '';
      if (body.coupon) {
        const coupon = await findCoupon(body.coupon);
        if (coupon) {
          discount = calcDiscount(coupon, subtotal, orderItems);
          if (discount > 0) {
            couponCode = coupon.code;
            await markCouponUsed(coupon.code);
          }
        }
      }

      // ⭐ نقاط الولاء: استخدام النقاط كخصم (نقطة = جنيه) + كسب 2% من قيمة الطلب
      const session = getUser(req);
      let pointsUsed = 0;
      let pointsEarned = 0;
      let users = null;
      let user = null;
      if (session) {
        users = await getUsers();
        user = users.find((u) => u.id === session.uid);
        if (user && user.blocked) return res.status(403).json({ error: 'الحساب ده موقوف — كلّمنا واتساب' });
      }
      let loyalty = loyaltyConfig();
      try { loyalty = loyaltyConfig(await getSettings()); } catch {}
      if (user && Number(body.usePoints) > 0) {
        normalizePoints(user, Date.now(), loyalty.days); // نشيل النقاط المنتهية قبل الحساب
        // حد أدنى للرصيد + النقاط تغطي نسبة من الفاتورة بالكتير
        pointsUsed = Math.min(Math.floor(Number(body.usePoints)), redeemable(user.points || 0, subtotal - discount, loyalty));
      }

      // 💳 رصيد الاستبدال (Store Credit): يُستخدم فقط لو قيمة الطلب أكبر من الرصيد
      // (شرط الحد الأدنى) — يضمن إن العميل يشتري ويدفع فرق مع رصيده
      let creditUsed = 0;
      // 🤝 خصم الدعوة: أول طلب للعميل اللي جه بدعوة صاحبه
      let refDiscount = 0, referrerId = null;
      if (!noAutoDisc && user && user.referredBy && !user.refUsed && loyalty.refDiscount > 0 && subtotal - discount >= loyalty.refMin) {
        refDiscount = Math.max(0, Math.min(loyalty.refDiscount, subtotal - discount - pointsUsed));
        referrerId = user.referredBy;
      }
      // 🎁 خصم الترحيب لأول طلب (لو مسجّل بإيميل) — بياخد الأكبر بينه وبين خصم الدعوة، مش الاتنين
      let welcomeDiscount = 0;
      if (!noAutoDisc && user && welcomeEligible(user, await getOrders(), loyalty)) {
        const w = Math.min(welcomeAmount(subtotal - discount, loyalty), subtotal - discount - pointsUsed);
        if (w > refDiscount) { welcomeDiscount = w; refDiscount = 0; referrerId = null; }
      }
      const netBeforeCredit = subtotal - discount - pointsUsed - refDiscount - welcomeDiscount;
      if (user && body.useCredit && (user.credit || 0) > 0) {
        if (netBeforeCredit > user.credit) {
          creditUsed = user.credit; // يستخدم كل الرصيد ويدفع الفرق
        }
      }

      // خصم المخزون + عدّاد المبيعات
      for (const item of orderItems) {
        const product = products.find((p) => p.id === item.id);
        if (item.preorder && product.incoming) {
          // 🚚 حجز من الشحنة الجاية: بيتخصم من الشحنة مش من المخزون
          product.incoming.reserved = (Number(product.incoming.reserved) || 0) + item.qty;
          product.sold = (product.sold || 0) + item.qty;
          continue;
        }
        product.stock -= item.qty;
        product.sold = (product.sold || 0) + item.qty;
        if (item.variant && Array.isArray(product.variants)) {
          const v = product.variants.find((x) => x.name === item.variant);
          if (v && v.stock != null && v.stock !== '') v.stock = Math.max(0, (Number(v.stock) || 0) - item.qty);
        }
        if (hasSideStock(product) && item.positions) {
          for (const [k, q] of Object.entries(item.positions)) product.positionStock[k] = Math.max(0, (Number(product.positionStock[k]) || 0) - q);
        }
      }
      await saveProducts(products);
      const order = {
        id: 'o' + Date.now(),
        number: 'ORD-' + String(Date.now()).slice(-6),
        createdAt: new Date().toISOString(),
        status: 'new',
        customer: {
          name: customer.name,
          phone: customer.phone,
          city: customer.city || '',
          address: customer.address,
        },
        userId: session?.uid || null,
        email: (user && user.email) || (customer.email || '').trim(),
        notes: body.notes || '',
        payment: PAYMENTS.includes(body.payment) ? body.payment : 'cod',
        items: orderItems,
        subtotal,
        discount,
        coupon: couponCode,
        pointsUsed,
        refDiscount: refDiscount || undefined,
        welcomeDiscount: welcomeDiscount || undefined,
        referrerId: referrerId || undefined,
        creditUsed,
        total: netBeforeCredit - creditUsed,
        source: 'website',
        vid: /^[a-z0-9-]{8,40}$/i.test(String(body.vid || '')) ? String(body.vid) : undefined,
        attr: cleanAttr(body.attr),
      };

      // 💚 «وفّرت مع فيكس إت»: السعر اللي العميل اتقاله برّه (من حاسبة التوفير) — نحسب الفرق ونخزّنه على الطلب
      try {
        const cmp = body.compare && typeof body.compare === 'object' ? body.compare : {};
        let ms = 0;
        for (const it of orderItems) {
          const theirs = Number(cmp[it.id]) || 0;
          if (theirs > it.price && theirs <= it.price * 5) { it.marketPrice = theirs; ms += (theirs - it.price) * it.qty; }
        }
        order.marketSaving = Math.round(ms);
      } catch {}

      // 💰 كاش باك: استخدام الرصيد (للعميل المسجّل بس، برقم حسابه) + تسجيل الكاش باك المكتسب (معلّق لحد التسليم)
      try {
        if (tierCash > 0) {
          // على اللي اتدفع فعلاً (لو فيه كوبون/نقاط بنقلّل بنفس النسبة) + الحد الأقصى للطلب
          let amt = Math.round(tierCash * Math.min(1, (order.total || 0) / (subtotal || 1)));
          if (tcfg.maxCash > 0) amt = Math.min(amt, tcfg.maxCash);
          order.tierEarn = { amount: amt, name: tcfg.title || 'اختار عرضك', validDays: tcfg.cashDays, split: tcfg.cashSplit, multiplier: tcfg.cashMult, useCond: tcfg.useOn };
        }
        if (tierOn && orderItems.some((i) => i.tier)) { order.offerChoice = usedChoices.has('cash') && !usedChoices.has('disc') ? 'cash' : usedChoices.has('disc') && !usedChoices.has('cash') ? 'disc' : offerChoice; order.tierSaved = tierSaved || undefined; }
        const cb = await applyToNewOrder(order, { redeem: Boolean(user && user.phone && body.useCashback), phone: user && user.phone });
        order.cashbackUsed = cb.cashbackUsed;
        order.cashbackEarned = cb.cashbackEarned;
        order.cashbackCampaign = cb.cashbackCampaign;
        order.total -= cb.cashbackUsed;
      } catch { /* الكاش باك مايوقفش الطلب */ }

      let st = {};
      try { st = await getSettings(); } catch {}
      // ⚡ خصم الدفع كامل بانستاباي (افتراضي 1% — بيتغيّر من الإعدادات، 0 = مقفول)
      {
        const ipPct = st.instapayPct === undefined || st.instapayPct === '' ? 1 : Math.min(10, Math.max(0, Number(st.instapayPct) || 0));
        if (order.payment === 'instapay' && ipPct > 0 && order.total > 0) {
          const d = Math.round(order.total * ipPct / 100);
          if (d > 0) { order.instapayDiscount = d; order.total -= d; }
        }
      }
      // 🏬 استلام من الفرع: مفيش شحن ومفيش عنوان، والطلب بيتوسم باسم الفرع
      if (pickup) {
        order.fulfillment = 'pickup';
        order.branch = String(st.pickupBranch || 'مدينة نصر').trim() || 'مدينة نصر';
        order.shipping = 0;
        order.customer.city = order.customer.city || '';
        order.customer.address = order.customer.address || ('استلام من فرع ' + order.branch);
      }
      // 🚚 الشحن — بيتحسب هنا من نفس إعدادات المحافظات اللي الواجهة بتقرا منها (مش من المتصفح)
      if (!pickup) {
        order.fulfillment = 'shipping';
        const rates = (st.shippingRates && typeof st.shippingRates === 'object') ? st.shippingRates : {};
        const gov = String(customer.city || '').trim();
        const raw = Object.prototype.hasOwnProperty.call(rates, gov) ? rates[gov] : undefined;
        const fee = raw === undefined || raw === null || raw === '' ? null : Math.max(0, Math.round(Number(raw) || 0));
        const freeOver = ((st.freeShipOff === true && !(st.freeShipOffUntil && Date.now() > Date.parse(st.freeShipOffUntil + 'T23:59:59+02:00'))) || st.freeShippingOver === undefined || st.freeShippingOver === '') ? 0 : Number(st.freeShippingOver);
        const freeShip = (freeOver > 0 && order.total >= freeOver) || (flashOn && fcfg.boost.freeShip);
        // محافظة مش متسعّرة = الشحن بيتحدد بعدين (0 دلوقتي، زي ما الواجهة بتقول)
        const finalFee = fee === null ? 0 : (freeShip ? 0 : fee);
        // 🛡️ لو الرقم اللي العميل شافه مختلف عن اللي السيرفر حسابه → نرفض بدل ما نسجّل رقم غلط
        const cf = body.clientShipping;
        const clientFee = cf === undefined || cf === null || cf === '' ? null : Number(cf);
        if (clientFee !== null && Number.isFinite(clientFee) && Math.round(clientFee) !== finalFee) {
          return res.status(400).json({ error: `سعر الشحن اتغيّر — بقى ${finalFee} ج.م بدل ${Math.round(clientFee)} ج.م. حدّث الصفحة وجرّب تاني` });
        }
        order.shipping = finalFee;
        order.total += finalFee;
        if (freeShip && finalFee === 0) order.freeShipFlash = true;
      }
      // 💳 رسوم الدفع بالفيزا (افتراضي 2.5% — بتتغيّر من الإعدادات، 0 = مقفول) على المبلغ اللي هيتسحب من الكارت شامل الشحن
      {
        const cPct = cardFeePct(st);
        if (order.payment === 'card' && cPct > 0 && order.total > 0) {
          const f = Math.round(order.total * cPct / 100);
          if (f > 0) { order.cardFee = f; order.cardFeePct = cPct; order.total += f; }
        }
      }
      // 🔀 العربون متوقف مؤقتاً من الأدمن → نحوّل الطلب للدفع عند الاستلام
      if (order.payment === 'deposit' && !tierPrepay) {
        const until = st.depositOffUntil;
        if (st.depositOff === true && !(until && Date.now() > new Date(until + 'T23:59:59+02:00').getTime())) order.payment = 'cod';
      }

      // ⏳ مهلة دفع قطع العرض (القطعة محجوزة للعميل لحد المعاد ده)
      // 🚚 حجز من شحنة جاية: نسجّل أبعد ميعاد وصول في الطلب
      { const etas = orderItems.filter((i) => i.preorder).map((i) => i.preorder.eta).sort(); if (etas.length) order.preorderEta = etas[etas.length - 1]; }
      if (tierPrepay && order.payment !== 'card') order.payBy = new Date(Date.now() + tcfg.payMins * 6e4).toISOString();
      // 💵 عربون والباقي عند الاستلام — المبلغ بيتحسب هنا (مش من المتصفح) عشان محدش يغيّره
      if (order.payment === 'deposit') {
        let settings = {};
        try { settings = await getSettings(); } catch {}
        const { deposit, balance } = calcDeposit(order.total, settings);
        order.deposit = deposit;
        order.balanceDue = balance;
      }

      // تحديث رصيد النقاط والاستبدال: خصم المستخدَم + إضافة نقاط مكتسبة
      if (user) {
        // 🥇 العميل الذهبي: اشترى بأكتر من الحد في آخر 12 شهر → نسبة أعلى
        let pct = loyalty.earnPct;
        try {
          const yearAgo = Date.now() - 365 * 864e5;
          const spentYear = (await getOrders()).filter((o) => o.userId === user.id && o.status !== 'cancelled' && Date.parse(o.createdAt) > yearAgo).reduce((s2, o) => s2 + (Number(o.total) || 0), 0);
          if (loyalty.goldSpend > 0 && spentYear >= loyalty.goldSpend) { pct = Math.max(pct, loyalty.goldPct); order.loyaltyTier = 'gold'; }
        } catch {}
        let earn = order.total * pct / 100;
        // 🔥 نقاط مضاعفة (عرض مؤقت) — على كل الطلب أو فئات معيّنة
        if (promoActive(loyalty) && subtotal > 0) {
          const elig = orderItems.filter((i) => !loyalty.promoCats.length || loyalty.promoCats.includes(i.category)).reduce((s2, i) => s2 + i.price * i.qty, 0);
          earn += (elig / subtotal) * order.total * pct / 100 * (loyalty.promoMult - 1);
        }
        pointsEarned = Math.floor(earn);
        if (pointsUsed > 0) spendPoints(user, pointsUsed);
        if (refDiscount > 0) user.refUsed = order.number;
        if (pointsEarned > 0) {
          const lot = earnPoints(user, pointsEarned, order.number, Date.now(), loyalty.days);
          order.pointsExpireAt = lot && lot.expiresAt;
        }
        user.credit = (user.credit || 0) - creditUsed;
        order.pointsEarned = pointsEarned;
        await saveUsers(users);
      }

      const orders = await getOrders();
      orders.unshift(order);
      await saveOrders(orders);
      try { await markRecovered(order.customer.phone, order.number); } catch {}

      // توليد مواعيد الصيانة تلقائياً من القطع المشتراة
      try { await generateFromOrder(order); } catch {}

      // 📧 إيميل تأكيد الطلب (لو الإيميل متاح)
      try { await sendOrderConfirm(order, order.email); } catch {}
      // 💬 واتساب «استلمنا طلبك» (لو متفعّل من اللوحة)
      await notifyOrder(order, 'received');

      try { await releaseHolds(String(body.sid || ''), null); } catch {}
      // 📣 «اشترى» لفيسبوك من السيرفر (بنفس رقم الطلب اللي البيكسل بيبعته — مابيتحسبش مرتين)
      try {
        const px = String((await getSettings()).metaPixel || '');
        await sendCapi(px, {
          name: 'Purchase', eventId: order.number, url: 'https://' + (req.headers.host || 'fixitauto.parts') + '/cart.html',
          value: order.total, contents: orderItems.map((i) => ({ id: i.id, quantity: i.qty, item_price: i.price })),
          customer: { ...order.customer, email: order.customer.email || (user && user.email) || '', userId: user && user.id }, req, fbp: body.fbp, fbc: body.fbc,
        });
      } catch {}
      // 🔔 إشعار Push لموبايل الأدمن (حتى لو اللوحة مقفولة) — من غير ما نأخّر رد العميل كتير
      try { await pushAdmins({ kind: 'order', perm: 'orders', title: `🛒 طلب جديد ${order.number} — ${order.total} ج.م`, body: `${order.customer.name} — ${orderItems.map((i) => i.name).join('، ')}`.slice(0, 140), url: '/admin.html#orders' }); } catch {}
      await logActivity('order', `🛒 طلب جديد ${order.number} من ${order.customer.name} بقيمة ${order.total} ج.م (${orderItems.length} قطعة)` +
        (order.payment === 'deposit' ? ` — عربون ${order.deposit} والباقي ${order.balanceDue} عند الاستلام` : ''));

      // إرسال الطلب لسيستم موس تك (لو الربط مفعّل) — كفاتورة مسودة تتأكد من هناك
      await sendNewOrder(order);

      return res.status(201).json(order);
    }

    if (req.method === 'GET' && req.query.proof) {
      if (!requireAdmin(req, res, 'orders')) return;
      const r = await getKV('payproof:' + String(req.query.proof).toUpperCase().slice(0, 20), null);
      return res.status(r ? 200 : 404).json(r || { error: 'مفيش سكرين' });
    }
    if (req.method === 'GET') {
      const orders = await getOrders();

      // ⚡ صفحة «ادفع دلوقتي ووفّر» — عام بتوكن سري في اللينك اللي اتبعت للعميل
      if (req.query.payToken) {
        if (!rateLimit(req, res, 'pay_token', 30)) return;
        const order = orders.find((o) => o.payOffer && o.payOffer.token === String(req.query.payToken));
        if (!order) return res.status(404).json({ error: 'اللينك ده مش صالح' });
        const po = order.payOffer, active = !order.paid && !po.appliedAt && Date.now() < Date.parse(po.expiresAt) && order.status !== 'cancelled';
        return res.status(200).json({
          number: order.number, status: order.status, name: (order.customer && order.customer.name || '').split(' ')[0],
          items: order.items.map((i) => ({ name: i.name, qty: i.qty, price: i.price })),
          total: order.total, paid: Boolean(order.paid), proofAt: order.proofAt,
          offer: { amount: po.amount, pct: po.pct, expiresAt: po.expiresAt, active, appliedAt: po.appliedAt },
          payNow: active ? order.total - po.amount : order.total,
        });
      }
      // تتبع طلب — عام برقم الطلب + رقم الموبايل
      if (req.query.track) {
        if (!rateLimit(req, res, 'track_order', 20)) return; // منع تخمين أرقام الطلبات
        const order = orders.find((o) => sameOrder(o, req.query.track, req.query.phone));
        if (!order) return res.status(404).json({ error: 'مفيش طلب بالرقم ده — اتأكد من رقم الطلب ورقم الموبايل' });
        return res.status(200).json({
          number: order.number, status: order.status, createdAt: order.createdAt,
          items: order.items.map((i) => ({ id: i.id, name: i.name, qty: i.qty })),
          total: order.total, payment: order.payment,
          deposit: order.deposit, balanceDue: order.balanceDue,
        });
      }

      // طلبات العميل الحالي
      if (req.query.mine) {
        const session = getUser(req);
        if (!session) return res.status(401).json({ error: 'سجّل دخول الأول' });
        return res.status(200).json(orders.filter((o) => o.userId === session.uid).map(({ mousstec, ...o }) => o));
      }

      // كل الطلبات — إدارة
      if (!requireAdmin(req, res)) return;
      // 🔗 عرض موحّد: طلبات المتجر + طلبات اكسسوار وكلبس من نفس القايمة (قراءة بس)
      if (String(req.query.withAcc) === '1') {
        await ensureAccMigration();
        const all = await getOrders();
        const accRows = all.filter(isAccOrder);
        const bad = accRows.filter((o) => !o || !o.number || !o.createdAt || !o.customer || !o.customer.phone || !(o.items || []).length);
        const merged = all.slice().sort((x, y) => (Date.parse(y.createdAt) || 0) - (Date.parse(x.createdAt) || 0));
        return res.status(200).json({
          orders: merged,
          counts: {
            shop: all.length - accRows.length,
            acc: accRows.length,
            total: merged.length,
            unmatched: bad.length,
            unmatchedRefs: bad.slice(0, 20).map((o) => String((o && (o.number || o.id)) || '—')),
          },
        });
      }
      // القايمة العادية (المتجر بس) — الاكسسوار ليه تابّه ونداءه الخاص
      return res.status(200).json(orders.filter((o) => !isAccOrder(o)));

    }

    if (req.method === 'PUT') {
      if (!requireAdmin(req, res)) return;
      const orders = await getOrders();
      const order = orders.find((o) => o.id === (req.body || {}).id);
      if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
      if (isAccOrder(order)) return res.status(400).json({ error: 'الطلب ده اكسسوار وكلبس — تعديله من تاب الإكسسوار في اللوحة' });

      // ⭐ تسجيل إن الأدمن طلب تقييم من العميل بعد التسليم
      if (req.body.followup === 'review') {
        order.reviewAskedAt = new Date().toISOString();
        await saveOrders(orders);
        return res.status(200).json({ ok: true });
      }

      // 💳 تسجيل إن الأدمن بعت للعميل بيانات الدفع (انستاباي/فودافون كاش)
      if (req.body.followup === 'pay') {
        order.payAskedAt = new Date().toISOString();
        await saveOrders(orders);
        return res.status(200).json({ ok: true });
      }

      // ↩️ الموافقة على الإرجاع وإصدار رصيد استبدال للعميل
      if (req.body.returnAction) {
        if (!order.returnRequest) return res.status(400).json({ error: 'مفيش طلب إرجاع على الطلب ده' });
        const rr = order.returnRequest;
        if (rr.status !== 'pending') return res.status(400).json({ error: 'طلب الإرجاع ده اتقفل خلاص' });
        const by = (req.adminWho && req.adminWho.name) || '';
        if (req.body.returnAction === 'approve') {
          const method = ['credit', 'cash', 'none'].includes(req.body.method) ? req.body.method : 'credit';
          const amount = req.body.creditAmount === '' || req.body.creditAmount == null ? returnMoneyOf(order, rr.amount || 0) : Math.max(0, Number(req.body.creditAmount) || 0);
          // طلبات قديمة من غير قطع محددة = الطلب كله
          if (!Array.isArray(rr.items)) rr.items = (order.items || []).map((i, idx) => ({ idx, id: i.id, name: i.name, qty: i.qty, price: i.price }));
          const r = await applyReturn(order, rr, { method, amount, restock: req.body.restock !== false, by });
          rr.status = 'approved';
          markFull(order);
          await saveOrders(orders);
          await syncReturn(order.id, rr.rid);
          await logActivity('credit', `✅ موافقة ${RKIND[rr.kind] || 'إرجاع'} ${order.number} — ${retWhat(rr)} — ${method === 'credit' ? `رصيد ${amount} ج.م` : method === 'cash' ? `رجّعنا ${amount} ج.م فلوس` : 'من غير فلوس'}`, by);
          return res.status(200).json({ ok: true, credited: r.credited, hasAccount: r.hasAccount });
        }
        if (req.body.returnAction === 'reject') {
          rr.status = 'rejected';
          rr.decidedAt = new Date().toISOString();
          rr.decidedBy = by;
          rr.note = String(req.body.note || '').slice(0, 200);
          await saveOrders(orders);
          await logActivity('credit', `❌ رفض طلب إرجاع ${order.number}${rr.note ? ' — ' + rr.note : ''}`, by);
          return res.status(200).json({ ok: true });
        }
      }

      // ↩️ مرتجع من الإدارة: الفاتورة كلها أو بند أو كمية من بند — من غير ما العميل يطلب
      if (req.body.adminReturn) {
        const x = req.body.adminReturn;
        if (order.status === 'cancelled') return res.status(400).json({ error: 'الطلب ملغي' });
        const done = returnedQty(order);
        const items = [];
        for (const it of (Array.isArray(x.items) ? x.items : []).slice(0, 50)) {
          const idx = Number(it.idx), src = (order.items || [])[idx];
          if (!src) continue;
          const left = (Number(src.qty) || 0) - (done[idx] || 0);
          const qty = Math.min(left, Math.max(1, Math.floor(Number(it.qty) || 1)));
          if (qty > 0) items.push({ idx, id: src.id, name: src.name, qty, price: Number(src.price) || 0 });
        }
        if (!items.length) return res.status(400).json({ error: 'اختار بند واحد على الأقل (أو البنود دي اترجعت قبل كده)' });
        const kind = ['refund', 'exchange', 'warranty'].includes(x.kind) ? x.kind : 'refund';
        const method = ['credit', 'cash', 'none'].includes(x.method) ? x.method : 'cash';
        const itemsVal = items.reduce((s2, i) => s2 + i.price * i.qty, 0);
        const amount = x.amount === '' || x.amount == null ? returnMoneyOf(order, itemsVal) : Math.max(0, Number(x.amount) || 0);
        const by = (req.adminWho && req.adminWho.name) || '';
        const entry = { kind, items, amount: itemsVal, reason: String(x.note || '').trim().slice(0, 300) || 'مرتجع من الإدارة', at: new Date().toISOString(), status: 'approved', admin: true };
        if (order.returnRequest && order.returnRequest.status === 'pending') return res.status(400).json({ error: 'فيه طلب إرجاع من العميل مستني — وافق عليه أو ارفضه الأول' });
        const r = await applyReturn(order, entry, { method, amount, restock: x.restock !== false, by });
        order.returns = (order.returns || []).concat(entry).slice(-20);
        markFull(order);
        await saveOrders(orders);
        await syncReturn(order.id, entry.rid);
        await logActivity('credit', `↩️ مرتجع ${order.number} (${order.customer.name}) — ${retWhat(entry)} — ${method === 'credit' ? `رصيد ${amount} ج.م` : method === 'cash' ? `رجّعنا ${amount} ج.م فلوس` : 'من غير فلوس'}${entry.restocked ? ' · رجع للمخزون' : ''}`, by);
        return res.status(200).json({ ok: true, credited: r.credited, hasAccount: r.hasAccount, fullyReturned: Boolean(order.fullyReturned) });
      }

      // ✅ الأدمن اتأكد إن فلوس التحويل (انستاباي/محفظة/عربون) وصلت فعلاً → مدفوع + مؤكد
      // ⚡ عرض «ادفع دلوقتي ووفّر» على طلب لسه مادفعش: خصم لو دفع خلال وقت محدد
      if (req.body.payOffer) {
        if (order.paid || order.status === 'cancelled') return res.status(400).json({ error: 'الطلب ده مدفوع أو ملغي' });
        if (order.payOffer && order.payOffer.appliedAt) return res.status(400).json({ error: 'العميل استخدم العرض خلاص' });
        const x = req.body.payOffer, tot = Number(order.total) || 0;
        const pct = x.kind === 'fixed' ? null : Math.min(30, Math.max(1, Number(x.value) || 0));
        const amount = Math.max(1, Math.min(Math.round(tot * 0.3), Math.round(pct ? tot * pct / 100 : Number(x.value) || 0)));
        const hours = Math.min(72, Math.max(0.5, Number(x.hours) || 2));
        order.payOffer = { token: (order.payOffer && order.payOffer.token) || crypto.randomBytes(10).toString('hex'), amount, pct: pct || undefined, expiresAt: new Date(Date.now() + hours * 36e5).toISOString(), by: (req.adminWho && req.adminWho.name) || 'المالك', at: new Date().toISOString() };
        await saveOrders(orders);
        await logActivity('order', `⚡ عرض «ادفع دلوقتي» على ${order.number}: خصم ${amount} لو دفع خلال ${hours} ساعة`, order.payOffer.by);
        return res.status(200).json(order);
      }
      // 🚚 بيانات الشحن (شركة الشحن + رقم التتبع)
      if (req.body.tracking && typeof req.body.tracking === 'object' && !('status' in req.body) && !req.body.markPaid) {
        order.tracking = { courier: String(req.body.tracking.courier || '').slice(0, 40), code: String(req.body.tracking.code || '').slice(0, 60) };
        if (!order.tracking.courier && !order.tracking.code) delete order.tracking;
        await saveOrders(orders);
        return res.status(200).json(order);
      }
      // ↩️ تراجع عن تأكيد الدفع (لو اتدست بالغلط)
      if (req.body.unmarkPaid) {
        const who = (req.adminWho && req.adminWho.name) || 'المالك';
        ['paid', 'paidAt', 'paidBy', 'paidAmount', 'paidVia', 'depositPaidAt', 'depositPaidBy'].forEach((k) => delete order[k]);
        order.timeline = (order.timeline || []).concat({ s: 'unpaid', at: new Date().toISOString(), by: who }).slice(-20);
        await saveOrders(orders);
        await logActivity('order', `↩️ إلغاء تأكيد دفع ${order.number}`, who);
        return res.status(200).json(order);
      }
      // ✅ الأدمن اتأكد إن الفلوس وصلت: «العربون» أو «المبلغ كله» — وبنسجّل مين وإمتى وعن طريق إيه
      if (req.body.markPaid) {
        if (order.paid) return res.status(200).json({ ok: true, already: true });
        const who = (req.adminWho && req.adminWho.name) || 'المالك';
        const at = new Date().toISOString();
        const VIA = ['instapay', 'wallet', 'card', 'cash', 'courier', 'bank'];
        const via = VIA.includes(req.body.via) ? req.body.via : ({ instapay: 'instapay', wallet: 'wallet', card: 'card', cod: 'courier', deposit: 'instapay' }[order.payment] || 'cash');
        const stage = req.body.stage || (order.payment === 'deposit' && !order.depositPaidAt ? 'deposit' : 'full');
        if (stage === 'deposit') {
          order.depositPaidAt = at; order.depositPaidBy = who; order.depositVia = via;
          order.timeline = (order.timeline || []).concat({ s: 'deposit_paid', at, by: who, amt: Number(order.deposit) || 0 }).slice(-20);
          await logActivity('order', `💵 العربون وصل ${order.number} — ${Number(order.deposit) || 0} ج.م`, who);
        } else {
          // 💳 كان مختار فيزا ودفع بطريقة تانية → نشيل رسوم الفيزا (نفس قاعدة لينك الدفع)
          if (order.payment === 'card' && via !== 'card' && Number(order.cardFee) > 0) { order.total = Math.max(0, (Number(order.total) || 0) - Number(order.cardFee)); order.cardFee = undefined; order.cardFeePct = undefined; }
          order.paid = true; order.paidAt = at; order.paidBy = who; order.paidVia = via;
          // القطع اللي رجعت قبل الدفع (رفضها عند الاستلام) مش داخلة في المبلغ اللي اتحصّل
          order.paidAmount = totalAfterReturns(order);
          order.timeline = (order.timeline || []).concat({ s: 'paid', at, by: who, amt: order.paidAmount }).slice(-20);
          await logActivity('order', `✅ تأكيد دفع ${order.number} — ${order.paidAmount} ج.م (${via}) بواسطة ${who}`, who);
        }
        if (order.status !== 'new') { await saveOrders(orders); return res.status(200).json(order); }
        req.body.status = 'confirmed';
      }
      // تغيير حالة الطلب
      const { status } = req.body;
      if (!STATUSES.includes(status)) {
        return res.status(400).json({ error: 'حالة غير صحيحة' });
      }
      const STATUS_AR = { new: 'جديد', confirmed: 'مؤكد', shipped: 'في الشحن', delivered: 'تم التسليم', cancelled: 'ملغي' };
      // ❌ الإلغاء: نرجّع المخزون (وكل جهة) والنقاط — مرة واحدة بس
      if (status === 'cancelled' && order.status !== 'cancelled' && !order.restocked) {
        try {
          const products = await getProducts();
          for (const [idx, it0] of (order.items || []).entries()) {
            // اللي رجع للمخزون قبل كده من مرتجع مابيترجعش تاني
            const it = { ...it0, qty: Math.max(0, (Number(it0.qty) || 0) - ((order.restockedQty || {})[idx] || 0)) };
            if (!it.qty) continue;
            const p = products.find((x) => x.id === it.id);
            if (!p) continue;
            if (it.preorder && p.incoming) { p.incoming.reserved = Math.max(0, (Number(p.incoming.reserved) || 0) - it.qty); p.sold = Math.max(0, (p.sold || 0) - it.qty); continue; }
            p.stock = (Number(p.stock) || 0) + it.qty;
            p.sold = Math.max(0, (p.sold || 0) - it.qty);
            if (hasSideStock(p) && it.positions) for (const [k, q] of Object.entries(it.positions)) p.positionStock[k] = (Number(p.positionStock[k]) || 0) + q;
          }
          await saveProducts(products);
          order.restocked = true;
        } catch {}
        if (order.userId && (order.pointsUsed > 0 || order.pointsEarned > 0)) {
          try {
            const users = await getUsers();
            const u = users.find((x) => x.id === order.userId);
            let days; try { days = loyaltyConfig(await getSettings()).days; } catch {}
            if (u && reversePointsForOrder(u, order, Date.now(), days)) await saveUsers(users);
          } catch {}
        }
      }
      // 🤝 مكافأة الدعوة: صاحب الدعوة ياخد نقاط لما أول طلب لصاحبه يتسلّم
      if (status === 'delivered' && order.referrerId && !order.refPaid) {
        try {
          const cfg = loyaltyConfig(await getSettings());
          const users = await getUsers();
          const ref = users.find((x) => x.id === order.referrerId);
          if (ref && cfg.refBonus > 0) { earnPoints(ref, cfg.refBonus, { source: 'referral', note: order.number }, Date.now(), cfg.days); await saveUsers(users); }
          order.refPaid = true;
        } catch {}
      }
      // لو الطلب اللي فيه خصم الدعوة اتلغى، العميل يقدر يستخدمها تاني
      if (status === 'cancelled' && order.refDiscount && order.userId) {
        try { const users = await getUsers(); const u = users.find((x) => x.id === order.userId); if (u && u.refUsed === order.number) { delete u.refUsed; await saveUsers(users); } } catch {}
      }
      const prevStatus = order.status;
      order.status = status;
      // ⏱️ خط زمني للطلب (مين غيّر الحالة وإمتى) — لتقرير سرعة التنفيذ والموظفين
      if (prevStatus !== status) { order.timeline = (order.timeline || []).concat({ s: status, at: new Date().toISOString(), by: (req.adminWho && req.adminWho.name) || 'المالك' }).slice(-20); }
      if (status === 'delivered' && !order.deliveredAt) order.deliveredAt = new Date().toISOString();
      const statusChanged = prevStatus !== status;
      try { await onOrderStatus(order, status); } catch {}
      if (typeof req.body.adminNote === 'string') order.adminNote = req.body.adminNote;
      await saveOrders(orders);
      await logActivity('status', `📦 الطلب ${order.number} اتغيرت حالته إلى "${STATUS_AR[status]}"`, (req.adminWho && req.adminWho.name) || 'المالك');
      // 📧 إيميل تحديث الحالة + 🔔 إشعار للعميل على موبايله
      try { await sendStatusUpdate(order, order.email); } catch {}
      if (statusChanged) try { await pushOrderStatus(order, status); } catch {}
      // 💬 واتساب بالحالة الجديدة (لو متفعّل من اللوحة)
      if (statusChanged) await notifyOrder(order, status);
      // 🔗 مؤكد → الفاتورة تتسجّل في موس تك لوحدها
      if (statusChanged) await syncOrderStatus(order, status);
      return res.status(200).json(order);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}

// ↔️ {مكان: كمية} — بس الأماكن المتاحة للمنتج
function cleanPosMap(m, allowed) {
  if (!m || typeof m !== 'object' || !Array.isArray(allowed) || !allowed.length) return undefined;
  const out = {};
  for (const k of allowed) { const q = Math.floor(Number(m[k]) || 0); if (q > 0) out[k] = Math.min(999, q); }
  return Object.keys(out).length ? out : undefined;
}

const POS_AR = { right: 'يمين', left: 'شمال', front: 'أمامي', rear: 'خلفي', 'front-right': 'أمامي يمين', 'front-left': 'أمامي شمال', 'rear-right': 'خلفي يمين', 'rear-left': 'خلفي شمال' };
function hasSideStock(p) {
  return Array.isArray(p.positions) && p.positions.length > 0 && p.positionStock && typeof p.positionStock === 'object' && Object.keys(p.positionStock).length > 0;
}
