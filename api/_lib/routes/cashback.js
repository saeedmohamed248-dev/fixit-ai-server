// 💰 كاش باك — عروض بيحددها الأدمن + رصيد لكل عميل (برقم الموبايل) يشتري بيه تاني
// العرض: قطع معينة (أو الكل) + أقل سعر للقطعة + قيمة الكاش باك (ثابت/نسبة، لكل قطعة/للطلب)
//   + فترة العرض (من/إلى) + صلاحية الرصيد بالأيام + شرط الاستخدام: الفاتورة ≥ (المضاعف × الكاش باك)
// الرصيد بيتسجل "معلّق" مع الطلب، ويتفعّل لما الطلب يتسلّم (delivered)، ويتلغي لو الطلب اتلغى.
//
// GET  /api/cashback?offers=1          → العروض الشغالة (عام)
// GET  /api/cashback?mine=1            → رصيد وحركات العميل المسجّل
// POST /api/cashback {action:'preview', items:[{id,qty}], net} → هيكسب كام + يقدر يستخدم كام
// GET  /api/cashback                   → (إدارة) العروض + ملخص أرصدة العملاء
// GET  /api/cashback?phone=010...      → (إدارة) كشف حساب عميل: الطلبات + حركات الكاش باك
// POST /api/cashback {action:'campaign', campaign}  → (إدارة) إضافة/تعديل عرض
// POST /api/cashback {action:'adjust', phone, amount, note, validDays, multiplier} → (إدارة) إضافة/خصم يدوي
// DELETE /api/cashback?id=...          → (إدارة) حذف عرض
import { getProducts, getOrders, getUsers, logActivity } from '../db.js';
import { getUser } from '../auth.js';
import { cors, requireAdmin, validPhone } from '../util.js';
import * as db from '../db.js';
import { flashConfig, flashLive, flashEligible, withFlash, FLASH_GRACE_MS, inUaeBranch as inUae, inEgyptBranch as inEgypt } from '../flash.js';

// 💰 مهرجان الكاش باك (من صفحة الفلاش سيل): كل طلب وقت المهرجان ياخد pct% من اللي دفعه رصيد
async function festEarn(items, paid) {
  try {
    const cfg = flashConfig(await db.getSettings());
    if (!cfg.active || cfg.mode !== 'cashback' || !flashLive(cfg, Date.now(), FLASH_GRACE_MS)) return null;
    const products = await getProducts();
    const sub = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0);
    const elig = items.reduce((s, i) => { const p = products.find((x) => x.id === i.id) || i; return s + (flashEligible(p, cfg) ? (Number(i.price) || 0) * (Number(i.qty) || 1) : 0); }, 0);
    if (!elig || !sub) return null;
    const base = paid != null ? Math.min(elig, elig * (Number(paid) / sub)) : elig; // على اللي اتدفع فعلاً بعد أي خصم
    const amount = Math.round(base * cfg.pct / 100);
    if (amount <= 0) return null;
    return { amount, campaign: { id: 'fest', name: cfg.title || 'مهرجان الكاش باك', multiplier: 100 / cfg.cashOrderPct, validDays: cfg.cashDays,
      split: cfg.cashBigAt > 0 && amount >= cfg.cashBigAt ? Math.max(cfg.cashSplit, cfg.cashBigSplit) : cfg.cashSplit,
      condition: cfg.conditions.length === 1 ? cfg.conditions[0] : '', market: cfg.market || '', useAll: cfg.cashUseOn === 'all' } };
  } catch { return null; }
}

const DAY = 86400000;
const round = (n) => Math.round(Number(n) || 0);
const normPhone = (p) => String(p || '').replace(/\D/g, '').replace(/^20(?=1\d{9}$)/, '0');

// تخزين: لو db.js مفيهوش الكولكشن، نستخدم الذاكرة (للتجربة المحلية)
const mem = {};
async function col(key) {
  const g = db['get' + key];
  return g ? g() : (mem[key] || []);
}
async function saveCol(key, v) {
  const s = db['save' + key];
  if (s) return s(v);
  mem[key] = v;
}
export const getCampaigns = () => col('CashbackCampaigns');
const saveCampaigns = (v) => saveCol('CashbackCampaigns', v);
export const getLedger = () => col('CashbackLedger');
const saveLedger = (v) => saveCol('CashbackLedger', v);
export const saveLedgerExt = saveLedger;

function inWindow(c, at = Date.now()) {
  if (!c.active) return false;
  if (c.start && at < new Date(c.start + 'T00:00:00+02:00').getTime()) return false;
  if (c.end && at > new Date(c.end + 'T23:59:59+02:00').getTime()) return false;
  return true;
}

// العرض على الجديد/الاستيراد بس، وعلى فرع مصر/الإمارات بس
function scopeOk(c, p) {
  if (!p) return !c.condition && !c.market;
  if (c.condition === 'used' && p.condition !== 'used') return false;
  if (c.condition === 'new' && p.condition === 'used') return false;
  if (c.market === 'uae' && !inUae(p)) return false;
  if (c.market === 'eg' && !inEgypt(p)) return false;
  return true;
}

// كام كاش باك هيكسب الطلب ده (أفضل عرض واحد — من غير تجميع عروض)
export function computeEarn(items, campaigns, at = Date.now(), products = null) {
  let best = null;
  for (const c of campaigns) {
    if (!inWindow(c, at)) continue;
    const ids = Array.isArray(c.productIds) ? c.productIds : [];
    const q = items.filter((i) => (!ids.length || ids.includes(i.id)) && Number(i.price) >= (Number(c.minPrice) || 0)
      && ((!c.condition && !c.market) || scopeOk(c, (products && products.find((x) => x.id === i.id)) || (c.market ? null : i))));
    if (!q.length) continue;
    const qSub = q.reduce((s, i) => s + i.price * i.qty, 0);
    const qQty = q.reduce((s, i) => s + i.qty, 0);
    const v = Number(c.value) || 0;
    let amount = c.amountType === 'percent'
      ? qSub * v / 100
      : c.per === 'order' ? v : v * qQty;
    if (Number(c.maxPerOrder) > 0) amount = Math.min(amount, Number(c.maxPerOrder));
    amount = round(amount);
    if (amount > 0 && (!best || amount > best.amount)) best = { amount, campaign: c };
  }
  return best;
}

// الأرصدة المتاحة (lots) لعميل
function liveLots(ledger, phone, now = Date.now()) {
  return ledger
    .filter((e) => e.phone === phone && e.kind === 'lot' && e.status === 'active' && e.remaining > 0 &&
      (!e.validUntil || new Date(e.validUntil).getTime() >= now))
    .sort((a, b) => new Date(a.validUntil || 8.64e15) - new Date(b.validUntil || 8.64e15));
}

// كام يقدر يستخدم في فاتورة صافيها net: لازم net ≥ المضاعف × المستخدم
// netFor(lot) → قيمة القطع في الطلب اللي الرصيد ده يتصرف عليها (رصيد الاستيراد يتصرف على الاستيراد بس)
// 📦 قاعدة ثابتة: رصيد الكاش باك (أي رصيد، قديم أو جديد) بيتصرف على قطع الاستيراد (المستعمل الوارد) بس
export const CB_ONLY_USED = true;
// استثناء: رصيد اتكسب من مهرجان متظبط «الجديد والاستيراد» (useCond = 'all') بيتصرف على أي قطعة
const lotCond = (l) => (l.useCond === 'all' ? '' : CB_ONLY_USED ? 'used' : l.useCond || '');
export function redeemPlan(ledger, phone, net, netFor = null) {
  const lots = liveLots(ledger, phone);
  const balance = lots.reduce((s, l) => s + l.remaining, 0);
  let used = 0, maxMult = 1;
  const usedScope = {};
  const take = [];
  for (const l of lots) {
    const m = Math.max(maxMult, Number(l.multiplier) || 1);
    let cap = Math.floor(net / m) - used; // أقصى إضافة مع المضاعف ده
    if (cap <= 0) break;
    if ((lotCond(l) || l.useMarket) && netFor) {
      const key = lotCond(l) + '|' + (l.useMarket || '');
      cap = Math.min(cap, Math.floor(netFor(l) / m) - (usedScope[key] || 0));
      if (cap <= 0) continue;
      usedScope[key] = (usedScope[key] || 0); // بيتزود تحت
      l._key = key;
    }
    // 🪙 رصيد بيتصرف على كام مرة: أقصى صرف من الدفعة دي في الطلب الواحد = قيمتها ÷ عدد المرات
    const perUse = Number(l.split) > 1 ? Math.ceil(Number(l.amount) / Number(l.split)) : Infinity;
    const amt = Math.min(l.remaining, cap, perUse);
    take.push({ id: l.id, amt });
    used += amt; maxMult = m;
    if (l._key) { usedScope[l._key] += amt; delete l._key; }
    if (amt < l.remaining && amt < perUse && !(lotCond(l) || l.useMarket)) break;
  }
  // أقل مضاعف مطلوب لاستخدام كل الرصيد
  const fullMult = lots.reduce((m, l) => Math.max(m, Number(l.multiplier) || 1), 1);
  const onlyUsed = lots.length > 0 && lots.every((l) => lotCond(l) === 'used');
  const onlyNew = lots.length > 0 && lots.every((l) => lotCond(l) === 'new');
  return { balance, usable: used, take, needForFull: balance * fullMult, multiplier: fullMult, scope: onlyUsed ? 'used' : onlyNew ? 'new' : '' };
}

function summarize(ledger, phone) {
  const now = Date.now();
  const lots = ledger.filter((e) => e.phone === phone && e.kind === 'lot');
  return {
    balance: liveLots(ledger, phone, now).reduce((s, l) => s + l.remaining, 0),
    pending: lots.filter((l) => l.status === 'pending').reduce((s, l) => s + l.amount, 0),
    earned: lots.filter((l) => l.status !== 'cancelled' && l.source !== 'adjust').reduce((s, l) => s + l.amount, 0),
    used: ledger.filter((e) => e.phone === phone && e.kind === 'redeem' && !e.reversed).reduce((s, e) => s + e.amount, 0),
  };
}

// ========== ربط مع الطلبات ==========
// بيتنادى من orders.js جوه إنشاء الطلب (قبل الحفظ)
// قيمة القطع اللي تنفع للرصيد ده في الطلب (بعد نسبة الخصومات)
// 🚫 القطع اللي عليها خصم تاني (فلاش سيل) مابيتصرفش عليها رصيد كاش باك — بنحسب الرصيد على الباقي بس
const promoItem = (i, products) => Boolean(i.flash) || Boolean(((products || []).find((x) => x.id === i.id) || {}).flash);
function eligibleNet(items, products, net) {
  const sub = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0) || 1;
  const ok = items.reduce((s, i) => s + (promoItem(i, products) ? 0 : (Number(i.price) || 0) * (Number(i.qty) || 1)), 0);
  return ok * Math.min(1, net / sub);
}
function makeNetFor(items, products, net) {
  const sub = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.qty) || 1), 0) || 1;
  const ratio = Math.min(1, net / sub);
  return (lot) => items.reduce((s, i) => {
    const p = products.find((x) => x.id === i.id) || i;
    return s + (!promoItem(i, products) && scopeOk({ condition: lotCond(lot), market: lot.useMarket }, p) ? (Number(i.price) || 0) * (Number(i.qty) || 1) : 0);
  }, 0) * ratio;
}
// 🔎 هل الطلب ده هيكسب كاش باك (حملة أو مهرجان)؟ — علشان «عرض واحد في الطلب» يلغي الترحيب/الدعوة قبل الحساب
export async function willEarnCashback(items, total) {
  try { return Boolean(computeEarn(items, await getCampaigns(), Date.now(), await getProducts()) || await festEarn(items, total)); }
  catch { return false; }
}
export async function applyToNewOrder(order, { redeem, phone }) {
  const ledger = await getLedger();
  const campaigns = await getCampaigns();
  const p = normPhone(phone || order.customer.phone);
  let cashbackUsed = 0;
  if (redeem) {
    const prods = await getProducts();
    const plan = redeemPlan(ledger, p, eligibleNet(order.items, prods, order.total), makeNetFor(order.items, prods, order.total));
    for (const t of plan.take) {
      const lot = ledger.find((l) => l.id === t.id);
      lot.remaining -= t.amt;
    }
    cashbackUsed = plan.usable;
    if (cashbackUsed > 0) {
      ledger.push({ id: 'cr' + Date.now(), kind: 'redeem', phone: p, name: order.customer.name, amount: cashbackUsed,
        orderNumber: order.number, at: new Date().toISOString(), take: plan.take });
    }
  }
  // 🚫 عرض واحد بس: الطلب اللي اتصرف فيه رصيد كاش باك مابيكسبش كاش باك جديد
  const earn = cashbackUsed > 0 ? null : (computeEarn(order.items, campaigns, Date.now(), await getProducts()) || await festEarn(order.items, order.total));
  if (cashbackUsed > 0) delete order.tierEarn;
  if (earn) {
    const c = earn.campaign;
    ledger.push({ id: 'cl' + Date.now() + Math.random().toString(36).slice(2, 5), kind: 'lot', source: 'order', status: 'pending',
      phone: p, name: order.customer.name, amount: earn.amount, remaining: earn.amount,
      campaignId: c.id, campaignName: c.name, orderNumber: order.number,
      multiplier: Number(c.multiplier) || 1, validDays: Number(c.validDays) || 0, split: Number(c.split) || 1,
      // 📦 رصيد اتكسب على الاستيراد (أو فرع معيّن) → يتصرف على نفس النوع بس
      useCond: c.useAll ? 'all' : CB_ONLY_USED ? 'used' : ['new', 'used'].includes(c.condition) ? c.condition : '', useMarket: ['eg', 'uae'].includes(c.market) ? c.market : '',
      at: new Date().toISOString() });
  }
  // 🎯 كاش باك «اختار عرضك» (العميل اختار الكاش باك بدل الخصم)
  const te = order.tierEarn;
  if (te && te.amount > 0) {
    ledger.push({ id: 'ct' + Date.now() + Math.random().toString(36).slice(2, 5), kind: 'lot', source: 'order', status: 'pending',
      phone: p, name: order.customer.name, amount: te.amount, remaining: te.amount, campaignId: 'tiers', campaignName: te.name, orderNumber: order.number,
      multiplier: te.multiplier, validDays: te.validDays, split: te.split, useCond: CB_ONLY_USED ? 'used' : te.useCond || '', useMarket: '', at: new Date().toISOString() });
    delete order.tierEarn;
  }
  await saveLedger(ledger);
  const tAmt = te && te.amount > 0 ? te.amount : 0;
  return { cashbackUsed, cashbackEarned: (earn ? earn.amount : 0) + tAmt, cashbackCampaign: [earn && earn.campaign.name, tAmt && te.name].filter(Boolean).join(' + ') };
}

// بيتنادى لما حالة الطلب تتغير
// ↩️ الطلب رجع: الكاش باك اللي اتكسب منه بيتلغي، والرصيد اللي اتصرف فيه بيرجع للعميل
export async function onOrderReturn(order, share = 1) {
  const ledger = await getLedger();
  let changed = false;
  // ↩️ إرجاع جزء من الطلب: نقلّل الكاش باك المكتسب بنفس نسبة اللي رجع بس
  if (share > 0 && share < 0.999) {
    for (const e of ledger) {
      if (e.orderNumber !== order.number || e.kind !== 'lot' || e.source !== 'order' || e.status === 'cancelled') continue;
      if (e.origAmount == null) e.origAmount = Number(e.amount) || 0;
      const cut = Math.min(Number(e.amount) || 0, Math.round(e.origAmount * share));
      if (cut <= 0) continue;
      e.amount = Math.max(0, (Number(e.amount) || 0) - cut);
      e.remaining = Math.max(0, Math.min(e.amount, (Number(e.remaining) || 0) - cut));
      e.partialReturn = (e.partialReturn || 0) + cut; changed = true;
    }
    // الكاش باك اللي اتصرف في الطلب: جزء منه يرجع لرصيد العميل بنفس النسبة
    for (const e of ledger) {
      if (e.orderNumber !== order.number || e.kind !== 'redeem' || e.reversed) continue;
      const total = (e.take || []).reduce((s2, t) => s2 + (Number(t.amt) || 0), 0);
      for (const t of e.take || []) {
        const give = Math.floor((Number(t.amt) || 0) * share);
        const already = Number(t.back) || 0;
        const g = Math.max(0, Math.min((Number(t.amt) || 0) - already, give));
        if (!g) continue;
        const lot = ledger.find((l) => l.id === t.id);
        if (lot) { lot.remaining += g; t.back = already + g; changed = true; }
      }
      e.partialBack = (e.take || []).reduce((s2, t) => s2 + (Number(t.back) || 0), 0);
      if (total && e.partialBack >= total) e.reversed = true;
    }
    if (changed) { await saveLedger(ledger); await logActivity('credit', `↩️ تقليل كاش باك طلب ${order.number} (إرجاع جزئي ${Math.round(share * 100)}%)`); }
    return;
  }
  for (const e of ledger) {
    if (e.orderNumber !== order.number) continue;
    if (e.kind === 'lot' && e.source === 'order' && e.status !== 'cancelled') { e.status = 'cancelled'; e.remaining = 0; e.cancelReason = 'return'; changed = true; }
    if (e.kind === 'redeem' && !e.reversed) {
      for (const t of e.take || []) { const lot = ledger.find((l) => l.id === t.id); if (lot) lot.remaining += Math.max(0, (Number(t.amt) || 0) - (Number(t.back) || 0)); t.back = t.amt; }
      e.reversed = true; changed = true;
    }
  }
  if (changed) { await saveLedger(ledger); await logActivity('credit', `↩️ إلغاء كاش باك طلب مرتجع ${order.number}`); }
}
export async function onOrderStatus(order, status) {
  const ledger = await getLedger();
  let changed = false;
  for (const e of ledger) {
    if (e.orderNumber !== order.number) continue;
    if (e.kind === 'lot' && e.source === 'order') {
      if (status === 'delivered' && e.status === 'pending') {
        e.status = 'active'; e.activatedAt = new Date().toISOString();
        if (e.validDays > 0) e.validUntil = new Date(Date.now() + e.validDays * DAY).toISOString();
        changed = true;
      } else if (status === 'cancelled' && e.status !== 'cancelled') {
        e.status = 'cancelled'; e.remaining = 0; changed = true;
      }
    }
    // طلب اتلغى وكان مستخدم فيه كاش باك → نرجّع الرصيد
    if (e.kind === 'redeem' && status === 'cancelled' && !e.reversed) {
      for (const t of e.take || []) { const lot = ledger.find((l) => l.id === t.id); if (lot) lot.remaining += t.amt; }
      e.reversed = true; changed = true;
    }
  }
  if (changed) {
    await saveLedger(ledger);
    if (status === 'delivered') await logActivity('credit', `💰 تفعيل كاش باك طلب ${order.number} لـ ${order.customer.name}`);
  }
}

// ========== API ==========
export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const q = req.query || {};
    const body = req.body || {};

    if (req.method === 'GET' && q.offers) {
      const list = (await getCampaigns()).filter((c) => inWindow(c)).map((c) => ({
        id: c.id, name: c.name, start: c.start, end: c.end, productIds: c.productIds || [], minPrice: c.minPrice, condition: c.condition || '', market: c.market || '',
        amountType: c.amountType, value: c.value, per: c.per, maxPerOrder: c.maxPerOrder, multiplier: c.multiplier, validDays: c.validDays,
      }));
      // ⚡ العروض واحدة لكل الزوار → كاش دقيقتين على Vercel CDN (بدل تشغيل السيرفر مع كل صفحة)
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=120, stale-while-revalidate=600');
      return res.status(200).json(list);
    }

    if (req.method === 'GET' && q.mine) {
      const s = getUser(req);
      if (!s) return res.status(401).json({ error: 'سجّل دخول الأول' });
      const u = (await getUsers()).find((x) => x.id === s.uid);
      const phone = normPhone(u && u.phone);
      const ledger = await getLedger();
      return res.status(200).json({
        ...summarize(ledger, phone),
        history: ledger.filter((e) => e.phone === phone).slice(-50).reverse()
          .map(({ take, ...e }) => e),
      });
    }

    if (req.method === 'POST' && body.action === 'preview') {
      const products = await getProducts();
      const items = (Array.isArray(body.items) ? body.items : []).slice(0, 50).map((i) => {
        const p = products.find((x) => x.id === i.id);
        return p ? { id: p.id, price: Number(p.price) || 0, qty: Math.max(1, Math.floor(Number(i.qty)) || 1) } : null;
      }).filter(Boolean);
      const earn = computeEarn(items, await getCampaigns(), Date.now(), products) || await festEarn(items, Number(body.net) || null);
      const out = { earn: earn ? earn.amount : 0, campaign: earn ? earn.campaign.name : '',
        multiplier: earn ? Number(earn.campaign.multiplier) || 1 : 0, validDays: earn ? Number(earn.campaign.validDays) || 0 : 0,
        split: earn ? Number(earn.campaign.split) || 1 : 1 };
      const s = getUser(req);
      if (s) {
        const u = (await getUsers()).find((x) => x.id === s.uid);
        const nt = Math.max(0, Number(body.net) || 0);
        let fc = null; try { fc = flashConfig(await db.getSettings()); } catch {}
        const pitems = items.map((i) => { const p0 = products.find((x) => x.id === i.id); const fp = fc && p0 ? withFlash(p0, fc) : null; return { ...i, flash: fp && fp.flash ? 1 : undefined }; });
        if (u && u.phone) Object.assign(out, { redeem: redeemPlan(await getLedger(), normPhone(u.phone), eligibleNet(pitems, products, nt), makeNetFor(pitems, products, nt)) });
        if (out.redeem) delete out.redeem.take;
      }
      return res.status(200).json(out);
    }

    // ---- إدارة ----
    if (!requireAdmin(req, res)) return;

    if (req.method === 'GET') {
      const ledger = await getLedger();
      if (q.phone) {
        const phone = normPhone(q.phone);
        const orders = (await getOrders()).filter((o) => normPhone(o.customer && o.customer.phone) === phone)
          .map((o) => ({ number: o.number, createdAt: o.createdAt, status: o.status, total: o.total, subtotal: o.subtotal,
            discount: o.discount, creditUsed: o.creditUsed, cashbackUsed: o.cashbackUsed || 0, cashbackEarned: o.cashbackEarned || 0,
            payment: o.payment, items: (o.items || []).map((i) => ({ name: i.name, qty: i.qty, price: i.price })) }));
        const user = (await getUsers()).find((u) => normPhone(u.phone) === phone);
        return res.status(200).json({
          phone, name: (user && user.name) || (orders[0] && '') || (ledger.find((e) => e.phone === phone) || {}).name || '',
          hasAccount: Boolean(user), ...summarize(ledger, phone),
          totalSpent: orders.filter((o) => o.status !== 'cancelled').reduce((s, o) => s + (o.total || 0), 0),
          orders, entries: ledger.filter((e) => e.phone === phone).reverse().map(({ take, ...e }) => e),
        });
      }
      const phones = [...new Set(ledger.map((e) => e.phone))];
      const customers = phones.map((p) => ({ phone: p, name: (ledger.filter((e) => e.phone === p).pop() || {}).name || '', ...summarize(ledger, p) }))
        .sort((a, b) => b.balance + b.pending - (a.balance + a.pending));
      return res.status(200).json({ campaigns: await getCampaigns(), customers });
    }

    if (req.method === 'POST' && body.action === 'campaign') {
      const c = body.campaign || {};
      const name = String(c.name || '').trim().slice(0, 80);
      const value = Number(c.value);
      if (!name) return res.status(400).json({ error: 'اكتب اسم العرض' });
      if (!(value > 0)) return res.status(400).json({ error: 'اكتب قيمة الكاش باك' });
      const clean = {
        id: c.id || 'cb' + Date.now(), name,
        active: c.active !== false,
        start: /^\d{4}-\d{2}-\d{2}$/.test(c.start || '') ? c.start : '',
        end: /^\d{4}-\d{2}-\d{2}$/.test(c.end || '') ? c.end : '',
        productIds: (Array.isArray(c.productIds) ? c.productIds : []).map(String).slice(0, 500),
        minPrice: Math.max(0, Number(c.minPrice) || 0),
        condition: ['new', 'used'].includes(c.condition) ? c.condition : '',
        market: ['eg', 'uae'].includes(c.market) ? c.market : '',
        amountType: c.amountType === 'percent' ? 'percent' : 'fixed',
        value,
        per: c.per === 'order' ? 'order' : 'item',
        maxPerOrder: Math.max(0, Number(c.maxPerOrder) || 0),
        multiplier: Math.max(1, Number(c.multiplier) || 1),
        validDays: Math.max(0, Math.floor(Number(c.validDays)) || 0),
        note: String(c.note || '').slice(0, 300),
      };
      const list = await getCampaigns();
      const i = list.findIndex((x) => x.id === clean.id);
      if (i >= 0) list[i] = { ...list[i], ...clean }; else list.unshift({ ...clean, createdAt: new Date().toISOString() });
      await saveCampaigns(list);
      await logActivity('credit', `💰 ${i >= 0 ? 'تعديل' : 'إضافة'} عرض كاش باك: ${name}`);
      return res.status(200).json(clean);
    }

    if (req.method === 'POST' && body.action === 'adjust') {
      const phone = normPhone(body.phone);
      if (!validPhone(phone)) return res.status(400).json({ error: 'رقم موبايل غير صحيح' });
      const amount = round(body.amount);
      if (!amount) return res.status(400).json({ error: 'اكتب المبلغ (+ للإضافة، - للخصم)' });
      const ledger = await getLedger();
      const note = String(body.note || '').slice(0, 200);
      const name = String(body.name || '').slice(0, 80) || (ledger.filter((e) => e.phone === phone).pop() || {}).name || '';
      if (amount > 0) {
        const days = Math.max(0, Math.floor(Number(body.validDays)) || 0);
        ledger.push({ id: 'cl' + Date.now(), kind: 'lot', source: 'adjust', status: 'active', phone, name, amount, remaining: amount,
          multiplier: Math.max(1, Number(body.multiplier) || 1), note, at: new Date().toISOString(),
          validUntil: days ? new Date(Date.now() + days * DAY).toISOString() : '' });
      } else {
        let left = -amount;
        for (const l of liveLots(ledger, phone)) { const a = Math.min(l.remaining, left); l.remaining -= a; left -= a; if (!left) break; }
        ledger.push({ id: 'cr' + Date.now(), kind: 'deduct', phone, name, amount: -amount - left, note, at: new Date().toISOString() });
      }
      await saveLedger(ledger);
      await logActivity('credit', `💰 تعديل يدوي كاش باك ${amount > 0 ? '+' : ''}${amount} ج.م — ${phone}${note ? ' (' + note + ')' : ''}`);
      return res.status(200).json(summarize(ledger, phone));
    }

    // 🔁 قاعدة صرف جديدة لرصيد اتكسب قبل كده (مثلاً مهرجان الكاش باك): بتغيّر «كام مرة» و«أقصى % من الطلب»
    //    على الدفعات الشغالة والمعلّقة بس، وبتحفظ القيم القديمة في prevRule علشان نرجّعها بـ undo
    // POST {action:'reRule', campaignId:'fest', since:'2026-12-14T19:00:00Z', split:3, orderPct:30, dryRun:true}
    // POST {action:'reRule', campaignId:'fest', since:'...', undo:true}
    if (req.method === 'POST' && body.action === 'reRule') {
      const cid = String(body.campaignId || 'fest');
      const since = Date.parse(body.since || 0) || 0;
      const undo = body.undo === true;
      const dryRun = body.dryRun === true;
      const split = Math.min(10, Math.max(1, Math.floor(Number(body.split)) || 1));
      const pct = Number(body.orderPct);
      if (!undo && !(pct >= 10 && pct <= 100)) return res.status(400).json({ error: 'أقصى صرف لازم يبقى بين 10 و100%' });
      const ledger = await getLedger();
      const now = new Date().toISOString();
      const lots = [];
      for (const e of ledger) {
        if (e.kind !== 'lot' || e.campaignId !== cid || !['active', 'pending'].includes(e.status)) continue;
        if (since && !(Date.parse(e.at) >= since)) continue;
        if (undo) {
          if (!e.prevRule) continue;
          if (!dryRun) { e.split = e.prevRule.split; e.multiplier = e.prevRule.multiplier; delete e.prevRule; }
        } else if (!dryRun) {
          if (!e.prevRule) e.prevRule = { split: Number(e.split) || 1, multiplier: Number(e.multiplier) || 1, at: now };
          e.split = split; e.multiplier = 100 / pct;
        }
        lots.push({ id: e.id, status: e.status, remaining: e.remaining, split: e.split, multiplier: e.multiplier, prevRule: e.prevRule || null });
      }
      if (!dryRun && lots.length) {
        await saveLedger(ledger);
        await logActivity('credit', undo ? `↩️ رجوع قاعدة صرف الكاش باك القديمة (${cid}) — ${lots.length} دفعة`
          : `🔁 قاعدة صرف جديدة لرصيد ${cid}: على ${split} مرات وبحد ${pct}% من الطلب — ${lots.length} دفعة`);
      }
      return res.status(200).json({ dryRun, undo, count: lots.length, remaining: lots.reduce((s, l) => s + (Number(l.remaining) || 0), 0), lots });
    }

    if (req.method === 'DELETE' && q.id) {
      await saveCampaigns((await getCampaigns()).filter((c) => c.id !== q.id));
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
