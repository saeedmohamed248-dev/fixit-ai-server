// 🧠 مركز القيادة — كل الأرقام اللي صاحب المتجر محتاجها في مكان واحد
// المكسب الصافي · التزامات الكاش باك · ذكاء المخزون · سرعة التنفيذ · الموظفين · مصادر الطلبات · رجوع العملاء · هدف الشهر
import { getOrders, getProducts, getSettings, getActivity } from './db.js';
import { getLedger } from './routes/cashback.js';
import { returnedOff } from './returns.js';

const DAY = 864e5;
const cairoDate = (d) => new Date(d).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const num = (x) => Number(x) || 0;
const round = (x) => Math.round(x);
const normPhone = (p) => String(p || '').replace(/\D/g, '').replace(/^20(?=1\d{9}$)/, '0');

// صافي اللي دخل من الطلب (من غير الشحن)
// رسوم الفيزا بتروح لبوابة الدفع — مش إيراد
// والمرتجعات بتتخصم (فلوس أو رصيد رجع للعميل، أو قطع رجعت من غير فلوس)
const netRevenue = (o) => num(o.total) + num(o.creditUsed) - num(o.shipping) - num(o.cardFee) - returnedOff(o);

export async function buildInsights({ from, to } = {}) {
  const now = Date.now();
  const [orders0, products, settings, activity, ledger] = await Promise.all([getOrders(), getProducts(), getSettings(), getActivity().catch(() => []), getLedger().catch(() => [])]);
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const todayStr = cairoDate(now);
  const toStr = to || todayStr;
  const fromStr = from || cairoDate(now - 29 * DAY);
  const inRange = (iso) => { const d = cairoDate(iso); return d >= fromStr && d <= toStr; };
  const live = orders0.filter((o) => o.status !== 'cancelled' && o.mode !== 'wholesale');
  const period = live.filter((o) => o.createdAt && inRange(o.createdAt));

  // ================= 1) 💰 المكسب الصافي =================
  const costOf = (i) => { const p = byId[i.id]; const c = num(i.cost) || num(p && p.cost); return c > 0 ? c : null; };
  let revenue = 0, cogs = 0, uncoveredRev = 0, discounts = 0, cashbackCost = 0, shipping = 0;
  const daily = {}, prodAgg = {}, catAgg = {};
  for (const o of period) {
    const rev = netRevenue(o);
    const sub = (o.items || []).reduce((s, i, idx) => s + num(i.price) * Math.max(0, num(i.qty) - num((o.restockedQty || {})[idx])), 0) || 1;
    const ratio = Math.max(0, rev) / sub; // الخصومات بتتوزع على القطع بالنسبة
    let oc = 0, oCovered = 0;
    const back = o.restockedQty || {};
    for (const [idx, i0] of (o.items || []).entries()) {
      // القطع اللي اترجعت للمخزون مالهاش تكلفة ولا إيراد في الطلب ده
      const q = Math.max(0, num(i0.qty) - num(back[idx]));
      if (!q) continue;
      const i = { ...i0, qty: q };
      const line = num(i.price) * num(i.qty), lineNet = line * ratio, c = costOf(i);
      const pa = prodAgg[i.id] = prodAgg[i.id] || { id: i.id, name: i.name, qty: 0, revenue: 0, cost: 0, hasCost: c != null };
      pa.qty += num(i.qty); pa.revenue += lineNet;
      const cat = (byId[i.id] && byId[i.id].category) || 'أخرى';
      const ca = catAgg[cat] = catAgg[cat] || { cat, revenue: 0, cost: 0, covered: 0 };
      ca.revenue += lineNet;
      if (c != null) { oc += c * num(i.qty); oCovered += lineNet; pa.cost += c * num(i.qty); ca.cost += c * num(i.qty); ca.covered += lineNet; }
      else uncoveredRev += lineNet;
    }
    revenue += rev; cogs += oc; shipping += num(o.shipping);
    discounts += num(o.discount) + num(o.pointsDiscount) + num(o.welcomeDiscount) + num(o.refDiscount) + num(o.cashbackUsed) + num(o.instapayDiscount) + num(o.tierSaved);
    cashbackCost += num(o.cashbackEarned);
    const d = cairoDate(o.createdAt);
    const dd = daily[d] = daily[d] || { d, revenue: 0, cost: 0, covered: 0, orders: 0, cashback: 0 };
    dd.revenue += rev; dd.cost += oc; dd.covered += oCovered; dd.orders += 1; dd.cashback += num(o.cashbackEarned);
  }
  const coveredRev = revenue - uncoveredRev;
  const grossOnCovered = coveredRev - cogs;
  const marginPct = coveredRev > 0 ? grossOnCovered / coveredRev : 0;
  // تقدير مكسب القطع اللي مالهاش تكلفة بنفس هامش القطع المعروفة (وبنقول إنه تقدير)
  const estGross = grossOnCovered + uncoveredRev * marginPct;
  const profit = {
    revenue: round(revenue), cogs: round(cogs), grossKnown: round(grossOnCovered), marginPct: Math.round(marginPct * 1000) / 10,
    estGross: round(estGross), cashbackCost: round(cashbackCost), netAfterCashback: round(estGross - cashbackCost),
    discounts: round(discounts), shipping: round(shipping), orders: period.length,
    coveragePct: revenue > 0 ? Math.round(coveredRev / revenue * 100) : 100, uncoveredRev: round(uncoveredRev),
    daily: Object.values(daily).sort((a, b) => a.d.localeCompare(b.d)).map((x) => ({ d: x.d, revenue: round(x.revenue), profit: round(x.covered - x.cost + (x.revenue - x.covered) * marginPct - x.cashback), orders: x.orders })),
    topProducts: Object.values(prodAgg).map((p) => ({ ...p, revenue: round(p.revenue), profit: p.hasCost ? round(p.revenue - p.cost) : null })).sort((a, b) => (b.profit ?? -1e12) - (a.profit ?? -1e12)).slice(0, 10),
    losers: Object.values(prodAgg).filter((p) => p.hasCost && p.revenue - p.cost < 0).map((p) => ({ name: p.name, qty: p.qty, loss: round(p.revenue - p.cost) })).slice(0, 8),
    categories: Object.values(catAgg).map((c) => ({ cat: c.cat, revenue: round(c.revenue), marginPct: c.covered > 0 ? Math.round((c.covered - c.cost) / c.covered * 1000) / 10 : null })).sort((a, b) => b.revenue - a.revenue).slice(0, 10),
  };

  // ================= 2) 💳 التزامات الكاش باك =================
  const lots = ledger.filter((e) => e.kind === 'lot' && e.status !== 'cancelled');
  const activeLots = lots.filter((l) => l.status === 'active' && l.remaining > 0 && (!l.validUntil || Date.parse(l.validUntil) > now));
  const sum = (arr, f) => arr.reduce((s, x) => s + num(f(x)), 0);
  const earned = sum(lots, (l) => l.amount), redeemed = sum(ledger.filter((e) => e.kind === 'redeem' && !e.reversed), (e) => e.amount);
  const expired = sum(lots.filter((l) => l.validUntil && Date.parse(l.validUntil) <= now), (l) => l.remaining);
  const cashback = {
    outstanding: round(sum(activeLots, (l) => l.remaining)),
    pending: round(sum(lots.filter((l) => l.status === 'pending'), (l) => l.remaining)),
    expiring30: round(sum(activeLots.filter((l) => l.validUntil && Date.parse(l.validUntil) - now < 30 * DAY), (l) => l.remaining)),
    earned: round(earned), redeemed: round(redeemed), expired: round(expired),
    redeemRate: earned > 0 ? Math.round(redeemed / earned * 100) : 0,
    customers: new Set(activeLots.map((l) => l.phone)).size,
    // أقصى حاجة ممكن تتصرف في الطلب الجاي لكل العملاء (بحدود الدفعات)
    nextOrderMax: round(sum(activeLots, (l) => Math.min(l.remaining, num(l.split) > 1 ? Math.ceil(l.amount / l.split) : l.remaining))),
  };

  // ================= 3) 📦 ذكاء المخزون =================
  const soldIn = {}; // آخر 30 و60 يوم
  for (const o of live) {
    const age = now - Date.parse(o.createdAt);
    for (const i of o.items || []) {
      const s = soldIn[i.id] = soldIn[i.id] || { d30: 0, d60: 0, last: 0 };
      if (age <= 30 * DAY) s.d30 += num(i.qty);
      if (age <= 60 * DAY) s.d60 += num(i.qty);
      s.last = Math.max(s.last, Date.parse(o.createdAt));
    }
  }
  const retail = products.filter((p) => num(p.stock) > 0);
  let stockCost = 0, stockRetail = 0, deadValue = 0;
  const dead = [], reorder = [], noCost = [];
  for (const p of retail) {
    const s = soldIn[p.id] || { d30: 0, d60: 0, last: 0 };
    const val = num(p.cost) > 0 ? num(p.cost) * num(p.stock) : null;
    stockRetail += num(p.price) * num(p.stock);
    if (val != null) stockCost += val; else noCost.push({ id: p.id, name: p.name, price: num(p.price), stock: num(p.stock) });
    const ageDays = p.createdAt ? (now - Date.parse(p.createdAt)) / DAY : 999;
    if (!s.d60 && ageDays > 60) { const v = val != null ? val : num(p.price) * num(p.stock); deadValue += v; dead.push({ id: p.id, name: p.name, stock: num(p.stock), value: round(v), lastSold: s.last ? cairoDate(s.last) : null }); }
    const vel = s.d30 / 30;
    if (vel > 0) { const cover = num(p.stock) / vel; if (cover < 21) reorder.push({ id: p.id, name: p.name, stock: num(p.stock), perWeek: Math.round(vel * 7 * 10) / 10, daysLeft: Math.round(cover) }); }
  }
  const inventory = {
    skus: retail.length, units: sum(retail, (p) => p.stock), stockCost: round(stockCost), stockRetail: round(stockRetail),
    deadValue: round(deadValue), deadCount: dead.length, dead: dead.sort((a, b) => b.value - a.value).slice(0, 15),
    reorder: reorder.sort((a, b) => a.daysLeft - b.daysLeft).slice(0, 15),
    noCostCount: noCost.length, noCost: noCost.sort((a, b) => b.price * b.stock - a.price * a.stock).slice(0, 15),
    outOfStockSelling: products.filter((p) => num(p.stock) <= 0 && soldIn[p.id] && soldIn[p.id].d30 > 0).map((p) => ({ id: p.id, name: p.name, sold30: soldIn[p.id].d30 })).sort((a, b) => b.sold30 - a.sold30).slice(0, 10),
  };

  // ================= 4) ⏱️ سرعة تنفيذ الطلبات =================
  const T = (o, k) => { const t = (o.timeline || []).find((x) => x.s === k); return t ? Date.parse(t.at) : (k === 'delivered' && o.deliveredAt ? Date.parse(o.deliveredAt) : null); };
  const hrs = (a, b) => (a && b && b > a ? (b - a) / 36e5 : null);
  const avg = (arr) => { const v = arr.filter((x) => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length * 10) / 10 : null; };
  const recent = live.filter((o) => now - Date.parse(o.createdAt) < 60 * DAY);
  const lastChange = (o) => { const tl = o.timeline || []; return tl.length ? Date.parse(tl[tl.length - 1].at) : Date.parse(o.createdAt); };
  const late = [];
  for (const o of live) {
    const since = (now - lastChange(o)) / 36e5;
    if (o.status === 'new' && since > 2) late.push({ number: o.number, name: o.customer && o.customer.name, status: o.status, hours: round(since), why: 'لسه ماتأكدش' });
    else if (o.status === 'confirmed' && since > 24) late.push({ number: o.number, name: o.customer && o.customer.name, status: o.status, hours: round(since), why: 'متأكد ولسه ماتشحنش' });
    else if (['shipped', 'with_courier'].includes(o.status) && since > 72) late.push({ number: o.number, name: o.customer && o.customer.name, status: o.status, hours: round(since), why: 'متشحن ولسه ماوصلش' });
  }
  const ops = {
    toConfirm: avg(recent.map((o) => hrs(Date.parse(o.createdAt), T(o, 'confirmed')))),
    toShip: avg(recent.map((o) => hrs(T(o, 'confirmed') || Date.parse(o.createdAt), T(o, 'shipped')))),
    toDeliver: avg(recent.map((o) => hrs(Date.parse(o.createdAt), T(o, 'delivered')))),
    tracked: recent.filter((o) => (o.timeline || []).length).length,
    late: late.sort((a, b) => b.hours - a.hours).slice(0, 20),
    cancelRate: (() => { const all = orders0.filter((o) => o.createdAt && inRange(o.createdAt) && o.mode !== 'wholesale'); return all.length ? Math.round(all.filter((o) => o.status === 'cancelled').length / all.length * 100) : 0; })(),
  };

  // ================= 4.5) 💵 فلوس لسه برّه (اتباعت ولسه ماتحصّلتش) =================
  const unpaid = live.filter((o) => !o.paid);
  const owe = (o) => (o.payment === 'deposit' ? (o.depositPaidAt ? num(o.balanceDue) : num(o.deposit) + num(o.balanceDue)) : num(o.total));
  const receivables = {
    codOut: round(sum(unpaid.filter((o) => o.payment === 'cod' && ['shipped', 'delivered'].includes(o.status)), owe)),
    codUpcoming: round(sum(unpaid.filter((o) => o.payment === 'cod' && !['shipped', 'delivered'].includes(o.status)), owe)),
    transfers: round(sum(unpaid.filter((o) => ['instapay', 'wallet'].includes(o.payment)), owe)),
    deposits: round(sum(unpaid.filter((o) => o.payment === 'deposit'), owe)),
    list: unpaid.map((o) => ({ number: o.number, id: o.id, name: o.customer && o.customer.name, amount: round(owe(o)), status: o.status, payment: o.payment, days: Math.floor((now - Date.parse(o.createdAt)) / DAY), offer: o.payOffer && !o.payOffer.appliedAt && Date.parse(o.payOffer.expiresAt) > now })).sort((a, b) => b.amount - a.amount).slice(0, 25),
  };
  receivables.total = receivables.codOut + receivables.codUpcoming + receivables.transfers + receivables.deposits;

  // ================= 5) 👥 الموظفين وسجل التغييرات =================
  const staff = {};
  const bump = (who, k) => { if (!who) return; const s = staff[who] = staff[who] || { name: who, actions: 0, confirmed: 0, shipped: 0, delivered: 0, paid: 0, priceChanges: 0, stockChanges: 0, last: null }; s[k] = (s[k] || 0) + 1; };
  // 🐛 [FIX]: «رحلة الطلب» فيها كمان خطوات العميل (سكرين/طلب إرجاع) وسبب رفض الفيزا مكان الاسم — دول مش موظفين
  const STAFF_STEPS = ['confirmed', 'processing', 'in_production', 'shipped', 'with_courier', 'delivered', 'cancelled', 'new', 'awaiting_payment', 'paid', 'unpaid', 'deposit_paid', 'returned'];
  const NOT_STAFF = ['Paymob', 'النظام'];
  for (const o of live) {
    for (const t of o.timeline || []) {
      if (!t.by || NOT_STAFF.includes(t.by) || !STAFF_STEPS.includes(t.s) || !inRange(t.at)) continue;
      bump(t.by, 'actions'); if (['confirmed', 'shipped', 'delivered'].includes(t.s)) bump(t.by, t.s);
      if (!staff[t.by].last || t.at > staff[t.by].last) staff[t.by].last = t.at;
    }
    if (o.paidBy && !NOT_STAFF.includes(o.paidBy) && o.paidAt && inRange(o.paidAt)) bump(o.paidBy, 'paid');
  }
  for (const a of activity) {
    if (!a.by || !inRange(a.at)) continue;
    bump(a.by, 'actions');
    if (/سعر/.test(a.message)) bump(a.by, 'priceChanges');
    if (/مخزون/.test(a.message)) bump(a.by, 'stockChanges');
    if (!staff[a.by].last || a.at > staff[a.by].last) staff[a.by].last = a.at;
  }
  const sensitive = activity.filter((a) => /🗑️|حذف|إلغاء|اتلغى|سعر|خصم|كوبون|كاش باك|رصيد/.test(a.message)).slice(0, 25).map((a) => ({ at: a.at, by: a.by || '—', message: a.message }));

  // ================= 6) 📣 الطلبات جت منين =================
  const srcAgg = {};
  for (const o of period) {
    const k = o.attr && o.attr.src ? `${o.attr.src}${o.attr.camp ? ' · ' + o.attr.camp : ''}` : 'مباشر / غير معروف';
    const s = srcAgg[k] = srcAgg[k] || { source: k, orders: 0, revenue: 0 };
    s.orders += 1; s.revenue += netRevenue(o);
  }
  const sources = Object.values(srcAgg).map((s) => ({ ...s, revenue: round(s.revenue) })).sort((a, b) => b.revenue - a.revenue);

  // ================= 7) 🔁 رجوع العملاء =================
  const cust = {};
  for (const o of live) {
    const k = o.userId || normPhone(o.customer && o.customer.phone); if (!k) continue;
    const c = cust[k] = cust[k] || { orders: [], spent: 0 };
    c.orders.push(Date.parse(o.createdAt)); c.spent += netRevenue(o);
  }
  const custs = Object.values(cust);
  custs.forEach((c) => c.orders.sort((a, b) => a - b));
  const repeaters = custs.filter((c) => c.orders.length > 1);
  const gaps = repeaters.map((c) => (c.orders[1] - c.orders[0]) / DAY);
  const cohorts = {};
  custs.forEach((c) => { const m = cairoDate(c.orders[0]).slice(0, 7); const x = cohorts[m] = cohorts[m] || { month: m, customers: 0, returned: 0 }; x.customers++; if (c.orders.length > 1) x.returned++; });
  const retention = {
    customers: custs.length, repeaters: repeaters.length,
    repeatRate: custs.length ? Math.round(repeaters.length / custs.length * 100) : 0,
    avgDaysToSecond: gaps.length ? Math.round(gaps.reduce((s, x) => s + x, 0) / gaps.length) : null,
    ltv: custs.length ? round(custs.reduce((s, c) => s + c.spent, 0) / custs.length) : 0,
    ltvRepeat: repeaters.length ? round(repeaters.reduce((s, c) => s + c.spent, 0) / repeaters.length) : 0,
    newInPeriod: custs.filter((c) => inRange(c.orders[0])).length,
    returningInPeriod: custs.filter((c) => c.orders.length > 1 && c.orders.slice(1).some((t) => inRange(t))).length,
    cohorts: Object.values(cohorts).sort((a, b) => a.month.localeCompare(b.month)).slice(-6).map((x) => ({ ...x, rate: x.customers ? Math.round(x.returned / x.customers * 100) : 0 })),
  };

  // ================= 8) 🎯 هدف الشهر =================
  const goalAmt = num(settings.monthGoal);
  const mStart = todayStr.slice(0, 8) + '01';
  const monthOrders = live.filter((o) => cairoDate(o.createdAt) >= mStart);
  const mRev = monthOrders.reduce((s, o) => s + netRevenue(o), 0);
  const dim = new Date(Number(todayStr.slice(0, 4)), Number(todayStr.slice(5, 7)), 0).getDate();
  const dayOfMonth = Number(todayStr.slice(8, 10));
  const daysLeft = dim - dayOfMonth + 1;
  const goal = {
    target: goalAmt, revenue: round(mRev), orders: monthOrders.length,
    pct: goalAmt ? Math.min(999, Math.round(mRev / goalAmt * 100)) : null,
    perDayNeeded: goalAmt ? Math.max(0, round((goalAmt - mRev) / daysLeft)) : null,
    pace: round(mRev / dayOfMonth * dim), daysLeft,
  };

  return { range: { from: fromStr, to: toStr }, profit, cashback, inventory, ops, receivables, staff: Object.values(staff).sort((a, b) => b.actions - a.actions), sensitive, sources, retention, goal, generatedAt: new Date().toISOString() };
}

// 🌙 ملخص اليوم (للإشعار اليومي)
export async function dailySummary() {
  const today = cairoDate(Date.now());
  const ins = await buildInsights({ from: today, to: today });
  const p = ins.profit;
  const top = p.topProducts[0];
  const alerts = [];
  if (ins.ops.late.length) alerts.push(`${ins.ops.late.length} طلب متأخر`);
  if (ins.inventory.reorder.length) alerts.push(`${ins.inventory.reorder.length} قطعة قربت تخلص`);
  if (ins.cashback.expiring30) alerts.push(`${ins.cashback.expiring30} ج كاش باك بيخلص الشهر ده`);
  return {
    title: `🌙 ملخص النهارده: ${p.revenue.toLocaleString('en')} ج · ${p.orders} طلب`,
    body: [`مكسب تقريبي ${p.netAfterCashback.toLocaleString('en')} ج`, top ? `الأكتر: ${top.name}` : '', ins.goal.target ? `الشهر ${ins.goal.pct}% من الهدف` : '', alerts.join(' · ')].filter(Boolean).join(' — '),
    url: '/admin.html#command',
  };
}
