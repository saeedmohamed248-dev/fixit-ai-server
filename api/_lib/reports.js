// 📈 تقارير جاهزة من الداتا الحقيقية: البحث · المنتجات الميتة · الفلوس المعلقة · مسار العميل · العميل الراجع · أداء الفرع
// المصدر: هاش 'an:d:<تاريخ>' اللي بيتكتب من /api/track + قايمة الطلبات الموحدة + كتالوج المنتجات.
import { redis } from './whatsapp.js';
import { getOrders, getProducts } from './db.js';
import { totalAfterReturns } from './returns.js';

const DAY = 864e5;
const cairoDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const days = (n) => {
  const k = Math.max(1, Math.min(400, Number(n) || 30));
  return Array.from({ length: k }, (_, i) => cairoDay(Date.now() - i * DAY)); // الأحدث الأول
};
const num = (v) => Number(v) || 0;

async function dayHashes(list) {
  const res = await redis(list.map((d) => ['HGETALL', 'an:d:' + d]));
  return list.map((d, i) => {
    const flat = res[i] || [];
    const o = {};
    for (let j = 0; j < flat.length; j += 2) o[flat[j]] = flat[j + 1];
    return { day: d, h: o };
  });
}
const sumField = (rows, pred) => rows.reduce((s, r) => s + Object.entries(r.h).filter(([k]) => pred(k)).reduce((a, [, v]) => a + num(v), 0), 0);
const acc = (m, k, n = 1) => { m[k] = (m[k] || 0) + n; };

/* ---------- (أ) البحث اللي مبيرجعش نتيجة ---------- */
export async function searchesReport(d = 30) {
  const rows = await dayHashes(days(d));
  const total = {}, zero = {}, last = {};
  for (const { day, h } of rows) {
    for (const [k, v] of Object.entries(h)) {
      if (k.startsWith('q0:')) { acc(zero, k.slice(3), num(v)); if (!last[k.slice(3)]) last[k.slice(3)] = day; }
      else if (k.startsWith('q:')) { acc(total, k.slice(2), num(v)); if (!last[k.slice(2)]) last[k.slice(2)] = day; }
    }
  }
  const keys = Array.from(new Set([...Object.keys(total), ...Object.keys(zero)]));
  const all = keys.map((q) => ({ q, n: total[q] || 0, zero: zero[q] || 0, lastAt: last[q] || '' }));
  return {
    days: d,
    totalSearches: all.reduce((s, r) => s + r.n, 0),
    terms: all.length,
    zeroTotal: all.reduce((s, r) => s + r.zero, 0),
    zero: all.filter((r) => r.zero > 0).sort((a, b) => b.zero - a.zero || b.n - a.n).slice(0, 200),
    top: all.slice().sort((a, b) => b.n - a.n).slice(0, 100),
  };
}

/* ---------- مبيعات كل منتج من الطلبات ---------- */
function salesIndex(orders) {
  const idx = {};
  for (const o of orders) {
    if (!o || o.status === 'cancelled') continue;
    for (const it of (o.items || [])) {
      const id = it && it.id;
      if (!id) continue;
      const e = idx[id] || (idx[id] = { qty: 0, value: 0, lastAt: '', orders: 0 });
      e.qty += num(it.qty) || 1;
      e.value += num(it.price) * (num(it.qty) || 1);
      e.orders++;
      if (!e.lastAt || Date.parse(o.createdAt) > Date.parse(e.lastAt)) e.lastAt = o.createdAt || '';
    }
  }
  return idx;
}

/* ---------- (ب) المنتجات الميتة ---------- */
export async function deadProductsReport(d = 30) {
  const [rows, products, orders] = await Promise.all([dayHashes(days(d)), getProducts(), getOrders()]);
  const views = {}, carts = {}, lastView = {};
  for (const { day, h } of rows) {
    for (const [k, v] of Object.entries(h)) {
      if (k.startsWith('pr:')) { const id = k.slice(3); acc(views, id, num(v)); lastView[id] = day; }
      else if (k.startsWith('pc:')) { const id = k.slice(3); acc(carts, id, num(v)); }
    }
  }
  const sales = salesIndex(orders);
  const list = products.filter((p) => p && p.id).map((p) => {
    const s = sales[p.id] || { qty: 0, value: 0, lastAt: '' };
    return {
      id: p.id, name: p.name || '', price: num(p.price), stock: num(p.stock),
      views: views[p.id] || 0, carts: carts[p.id] || 0, sales: s.qty, value: Math.round(s.value), lastSale: s.lastAt, lastView: lastView[p.id] || '',
    };
  });
  const dead = list.filter((r) => !r.views && !r.sales && !r.carts);
  const seenNotSold = list.filter((r) => (r.views > 0 || r.carts > 0) && !r.sales).sort((a, b) => b.carts - a.carts || b.views - a.views);
  return {
    days: d, products: list.length,
    deadCount: dead.length, seenNotSoldCount: seenNotSold.length,
    soldCount: list.filter((r) => r.sales > 0).length,
    dead: dead.slice(0, 300), seenNotSold: seenNotSold.slice(0, 300),
  };
}

/* ---------- (ج) فلوس معلقة ---------- */
export async function pendingReport() {
  const orders = await getOrders();
  const now = Date.now();
  const rows = orders
    .filter((o) => o && o.status !== 'cancelled' && !o.paid && ['instapay', 'wallet', 'deposit'].includes(String(o.payment || '')))
    .filter((o) => now - (Date.parse(o.createdAt) || now) > 24 * 36e5)
    .map((o) => ({
      number: o.number, kind: o.kind === 'acc' ? 'acc' : 'shop', name: (o.customer && o.customer.name) || '',
      phone: (o.customer && o.customer.phone) || '', total: totalAfterReturns(o), payment: o.payment || '',
      createdAt: o.createdAt, ageH: Math.round((now - (Date.parse(o.createdAt) || now)) / 36e5), status: o.status,
    }))
    .sort((a, b) => b.ageH - a.ageH);
  return { count: rows.length, total: rows.reduce((s, r) => s + r.total, 0), orders: rows.slice(0, 500) };
}

/* ---------- (د) مسار العميل ---------- */
export async function funnelReport(d = 30) {
  const rows = await dayHashes(days(d));
  const orders = await getOrders();
  const from = Date.now() - (Number(d) || 30) * DAY;
  const win = orders.filter((o) => o && (Date.parse(o.createdAt) || 0) >= from);
  const live = win.filter((o) => o.status !== 'cancelled');
  const ev = (name) => sumField(rows, (k) => k === 'ev:' + name);
  const steps = [
    { key: 'visit', label: 'زيارة', count: sumField(rows, (k) => k === 'sessions') },
    { key: 'view', label: 'مشاهدة منتج', count: sumField(rows, (k) => k.startsWith('pr:')) },
    { key: 'cart', label: 'إضافة للسلة', count: ev('add_cart') },
    { key: 'checkout', label: 'بدء الطلب', count: ev('begin_checkout') },
    { key: 'order', label: 'طلب', count: live.length },
    { key: 'paid', label: 'دفع', count: live.filter((o) => o.paid).length },
    { key: 'delivered', label: 'استلام', count: win.filter((o) => o.status === 'delivered').length },
  ];
  const top = steps[0].count || 0;
  return {
    days: d,
    steps: steps.map((s, i) => ({
      ...s,
      fromPrev: i === 0 ? null : (steps[i - 1].count ? Math.round((s.count / steps[i - 1].count) * 1000) / 10 : 0),
      fromTop: top ? Math.round((s.count / top) * 1000) / 10 : 0,
    })),
    sources: Object.entries(rows.reduce((m, r) => { for (const [k, v] of Object.entries(r.h)) if (k.startsWith('src:')) acc(m, k.slice(4), num(v)); return m; }, {}))
      .map(([src, n]) => ({ src, n })).sort((a, b) => b.n - a.n).slice(0, 12),
  };
}

/* ---------- (هـ) العميل الراجع ---------- */
export async function repeatReport(d = 0) {
  const all = (await getOrders()).filter((o) => o && o.status !== 'cancelled');
  const from = Number(d) ? Date.now() - Number(d) * DAY : 0;
  const by = {};
  for (const o of all) {
    if (from && (Date.parse(o.createdAt) || 0) < from) continue;
    const ph = String((o.customer && o.customer.phone) || '').replace(/\D/g, '');
    if (!ph) continue;
    const e = by[ph] || (by[ph] = { phone: ph, name: '', orders: 0, value: 0, lastAt: '', firstAt: '' });
    e.orders++; e.value += totalAfterReturns(o);
    const at = o.createdAt || '';
    if (!e.lastAt || Date.parse(at) > Date.parse(e.lastAt)) e.lastAt = at;
    if (!e.firstAt || Date.parse(at) < Date.parse(e.firstAt)) e.firstAt = at;
    if (!e.name && o.customer && o.customer.name) e.name = o.customer.name;
  }
  const rows = Object.values(by);
  const repeat = rows.filter((r) => r.orders > 1);
  const dormant = rows.filter((r) => r.orders === 1 && Date.now() - (Date.parse(r.lastAt) || 0) > 60 * DAY)
    .sort((a, b) => (Date.parse(a.lastAt) || 0) - (Date.parse(b.lastAt) || 0));
  return {
    days: Number(d) || 0,
    customers: rows.length,
    repeatCustomers: repeat.length,
    repeatPct: rows.length ? Math.round((repeat.length / rows.length) * 1000) / 10 : 0,
    repeatValue: Math.round(repeat.reduce((s, r) => s + r.value, 0)),
    totalValue: Math.round(rows.reduce((s, r) => s + r.value, 0)),
    top: rows.slice().sort((a, b) => b.value - a.value).slice(0, 20).map((r) => ({ ...r, value: Math.round(r.value) })),
    dormant: dormant.slice(0, 200).map((r) => ({ ...r, value: Math.round(r.value), daysAgo: Math.round((Date.now() - (Date.parse(r.lastAt) || 0)) / DAY) })),
  };
}

/* ---------- (و) أداء الفرع ---------- */
export async function branchesReport(d = 30) {
  const from = Number(d) ? Date.now() - Number(d) * DAY : 0;
  const orders = (await getOrders()).filter((o) => o && o.status !== 'cancelled' && (!from || (Date.parse(o.createdAt) || 0) >= from));
  const by = {};
  for (const o of orders) {
    const acc = o.kind === 'acc';
    const pickup = o.fulfillment === 'pickup';
    const branch = o.branch
      ? (pickup ? 'استلام من الفرع — ' + o.branch : 'شحن — ' + o.branch)
      : (pickup ? 'استلام من الفرع' : (o.fulfillment === 'shipping' ? 'شحن' : 'أونلاين — شحن'));
    const e = by[branch] || (by[branch] = { branch, orders: 0, sales: 0, pickup: 0, shipping: 0, acc: 0, shop: 0 });
    e.orders++; e.sales += totalAfterReturns(o);
    if (pickup) e.pickup++; else e.shipping++;
    if (acc) e.acc++; else e.shop++;
  }
  const rows = Object.values(by).map((r) => ({
    ...r, sales: Math.round(r.sales), avg: r.orders ? Math.round(r.sales / r.orders) : 0,
    pickupPct: r.orders ? Math.round((r.pickup / r.orders) * 1000) / 10 : 0,
  })).sort((a, b) => b.sales - a.sales);
  return {
    days: Number(d) || 0, rows,
    totals: { orders: rows.reduce((s, r) => s + r.orders, 0), sales: rows.reduce((s, r) => s + r.sales, 0), pickup: rows.reduce((s, r) => s + r.pickup, 0), shipping: rows.reduce((s, r) => s + r.shipping, 0) },
    note: 'الطلبات القديمة اللي مش مسجّل عليها تسليم بتتحسب «أونلاين — شحن». من دلوقتي كل طلب جديد بيتوسم استلام من الفرع أو شحن.',
  };
}

export const REPORTS = { searches: searchesReport, dead: deadProductsReport, pending: pendingReport, funnel: funnelReport, repeat: repeatReport, branches: branchesReport };
