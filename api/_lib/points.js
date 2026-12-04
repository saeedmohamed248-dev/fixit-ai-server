// ⭐ نقاط الولاء بصلاحية — كل دفعة نقاط ليها تاريخ انتهاء (30 يوم من يوم ما اتكسبت)
// النقطة = 1 جنيه خصم. بنصرف من الأقدم انتهاءً الأول (FIFO) زي برامج الولاء العالمية.
export const POINT_DAYS = 60;

// ⚙️ إعدادات برنامج الولاء (بتتغيّر من لوحة التحكم ← الإعدادات)
export const LOYALTY_DEFAULTS = { earnPct: 2, goldPct: 3, goldSpend: 20000, maxPct: 20, minRedeem: 50, days: 60, promoMult: 1, promoUntil: '', promoCats: [], refDiscount: 100, refMin: 1000, refBonus: 100, receiptPoints: 10, receiptMax: 5, welcomePct: 10, welcomeMax: 200, reviewPoints: 20, emailBonus: 50 };
export function loyaltyConfig(settings = {}) {
  const l = { ...LOYALTY_DEFAULTS, ...((settings && settings.loyalty) || {}) };
  const n = (v, lo, hi, d) => { const x = Number(v); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
  return {
    earnPct: n(l.earnPct, 0, 20, 2), goldPct: n(l.goldPct, 0, 30, 3), goldSpend: n(l.goldSpend, 0, 1e9, 20000),
    maxPct: n(l.maxPct, 1, 100, 20), minRedeem: n(l.minRedeem, 0, 1e6, 50), days: Math.round(n(l.days, 7, 730, 60)),
    promoMult: n(l.promoMult, 1, 10, 1), promoUntil: /^\d{4}-\d{2}-\d{2}$/.test(l.promoUntil || '') ? l.promoUntil : '',
    promoCats: Array.isArray(l.promoCats) ? l.promoCats.map(String).slice(0, 30) : [],
    // 🤝 ادعو صاحبك + 🧾 نقاط رفع الفواتير
    refDiscount: n(l.refDiscount, 0, 1e5, 100), refMin: n(l.refMin, 0, 1e6, 1000), refBonus: n(l.refBonus, 0, 1e5, 100),
    receiptPoints: n(l.receiptPoints, 0, 1000, 10), receiptMax: n(l.receiptMax, 0, 100, 5),
    // 🎁 ترحيب: خصم % على أول طلب لو مسجّل بإيميل، بحد أقصى
    welcomePct: n(l.welcomePct, 0, 50, 10), welcomeMax: n(l.welcomeMax, 0, 1e5, 200),
    // ⭐ نقاط على تقييم بصورة من عميل اشترى القطعة فعلاً
    reviewPoints: n(l.reviewPoints, 0, 1000, 20),
    // 📧 نقاط هدية لما العميل يسجّل إيميله (مرة واحدة)
    emailBonus: n(l.emailBonus, 0, 1000, 50),
  };
}
export function promoActive(cfg, now = Date.now()) {
  return cfg.promoMult > 1 && cfg.promoUntil && now <= Date.parse(cfg.promoUntil + 'T23:59:59+02:00');
}
// أقصى نقاط ممكن تتصرف على طلب: حد أدنى للرصيد + سقف نسبة من الفاتورة
export function redeemable(points, orderValue, cfg) {
  if (points < cfg.minRedeem) return 0;
  return Math.max(0, Math.min(points, Math.floor(orderValue * cfg.maxPct / 100)));
}
const DAY = 864e5;
const lotId = () => 'pl' + Date.now() + Math.random().toString(36).slice(2, 6);

// تحويل الرصيد القديم (رقم بس) لدفعة بصلاحية + تطبيق الانتهاء. بيعدّل user ويرجّع true لو اتغيّر حاجة
export function normalizePoints(user, now = Date.now(), days = POINT_DAYS) {
  let changed = false;
  if (!Array.isArray(user.pointLots)) {
    const legacy = Math.max(0, Math.floor(Number(user.points) || 0));
    user.pointLots = legacy ? [{ id: lotId(), amount: legacy, remaining: legacy, earnedAt: new Date(now).toISOString(), expiresAt: new Date(now + days * DAY).toISOString(), source: 'legacy' }] : [];
    changed = true;
  }
  for (const l of user.pointLots) {
    if (l.remaining > 0 && Date.parse(l.expiresAt) <= now) { l.expired = l.remaining; l.remaining = 0; changed = true; }
  }
  // نسيب آخر 60 حركة بس
  if (user.pointLots.length > 60) { user.pointLots = user.pointLots.slice(-60); changed = true; }
  const bal = user.pointLots.reduce((s, l) => s + (l.remaining || 0), 0);
  if (user.points !== bal) { user.points = bal; changed = true; }
  return changed;
}

export function earnPoints(user, amount, orderNumber, now = Date.now(), days = POINT_DAYS) {
  normalizePoints(user, now, days);
  amount = Math.floor(Number(amount) || 0);
  if (amount <= 0) return null;
  const lot = { id: lotId(), amount, remaining: amount, earnedAt: new Date(now).toISOString(), expiresAt: new Date(now + days * DAY).toISOString(), source: 'order', order: orderNumber || '' };
  if (typeof orderNumber === 'object' && orderNumber) { lot.source = orderNumber.source || 'bonus'; lot.order = orderNumber.note || ''; }
  user.pointLots.push(lot);
  user.points += amount;
  return lot;
}

// صرف نقاط: من أقرب دفعة هتنتهي. بيرجّع [{lot, amount}] عشان نقدر نرجّعها لو الطلب اتلغى
export function spendPoints(user, amount, now = Date.now()) {
  normalizePoints(user, now);
  let left = Math.min(Math.floor(Number(amount) || 0), user.points);
  const used = [];
  const lots = user.pointLots.filter((l) => l.remaining > 0).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  for (const l of lots) {
    if (left <= 0) break;
    const take = Math.min(l.remaining, left);
    l.remaining -= take; left -= take; used.push({ lot: l.id, amount: take });
  }
  const total = used.reduce((s, u) => s + u.amount, 0);
  user.points -= total;
  return { total, used };
}

// إلغاء طلب: نرجّع النقاط اللي اتصرفت فيه (بصلاحية جديدة 30 يوم) ونشيل اللي اتكسب منه
export function reversePointsForOrder(user, order, now = Date.now(), days = POINT_DAYS) {
  normalizePoints(user, now);
  let changed = false;
  if (order.pointsUsed > 0 && !order.pointsRefunded) {
    user.pointLots.push({ id: lotId(), amount: order.pointsUsed, remaining: order.pointsUsed, earnedAt: new Date(now).toISOString(), expiresAt: new Date(now + days * DAY).toISOString(), source: 'refund', order: order.number });
    order.pointsRefunded = true; changed = true;
  }
  if (order.pointsEarned > 0 && !order.pointsRevoked) {
    const lot = user.pointLots.find((l) => l.source === 'order' && l.order === order.number);
    if (lot) lot.remaining = 0;
    order.pointsRevoked = true; changed = true;
  }
  normalizePoints(user, now);
  return changed;
}

// ملخص للعرض (من غير تعديل): الرصيد + أقرب انتهاء + آخر الحركات
export function pointsSummary(user, now = Date.now(), days = POINT_DAYS) {
  const copy = { points: user.points, pointLots: JSON.parse(JSON.stringify(user.pointLots || null)) };
  if (!Array.isArray(user.pointLots)) copy.pointLots = undefined;
  normalizePoints(copy, now, days);
  const live = copy.pointLots.filter((l) => l.remaining > 0).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const next = live[0];
  const nextAmount = next ? live.filter((l) => l.expiresAt.slice(0, 10) === next.expiresAt.slice(0, 10)).reduce((s, l) => s + l.remaining, 0) : 0;
  return {
    points: copy.points,
    pointsDays: days,
    pointsNextExpiry: next ? { amount: nextAmount, date: next.expiresAt } : null,
    pointsHistory: copy.pointLots.slice(-15).reverse().map((l) => ({ amount: l.amount, remaining: l.remaining, expired: l.expired || 0, earnedAt: l.earnedAt, expiresAt: l.expiresAt, source: l.source, order: l.order || '' })),
  };
}

// 🛠️ تصليح مرة واحدة: الرصيد القديم (قبل نظام الصلاحية) كان بيفضل حتى لو الطلب اتلغى.
// بنحسبه من جديد من الطلبات: المكتسب من الطلبات غير الملغية − المستخدم فيها.
export function repairLegacyPoints(user, orders) {
  if (user.pointsRepairedV1 || !Array.isArray(user.pointLots)) return false;
  const mine = (orders || []).filter((o) => o.userId === user.id && o.status !== 'cancelled');
  const fair = Math.max(0, mine.reduce((s, o) => s + (Number(o.pointsEarned) || 0) - (Number(o.pointsUsed) || 0), 0));
  // اللي اتكسب بعد نظام الصلاحية متسجّل في دفعات منفصلة — نطرحه علشان مايتحسبش مرتين
  const newLots = user.pointLots.filter((l) => l.source === 'order').reduce((s, l) => s + l.amount, 0);
  let allowed = Math.max(0, fair - newLots);
  for (const l of user.pointLots.filter((x) => x.source === 'legacy')) {
    const keep = Math.min(l.remaining, allowed);
    l.remaining = keep; l.amount = keep; // الحركة تبان بالرقم الصح
    allowed -= keep;
  }
  user.pointLots = user.pointLots.filter((l) => !(l.source === 'legacy' && l.amount === 0));
  user.pointsRepairedV1 = true;
  user.points = user.pointLots.reduce((s, l) => s + (l.remaining || 0), 0);
  return true;
}

// 🤝 كود الدعوة الثابت لكل عميل
export function refCodeFor(user) {
  if (!user.refCode) user.refCode = 'FX' + String(user.id || '').replace(/\D/g, '').slice(-6).replace(/^0+/, '') + Math.random().toString(36).slice(2, 4).toUpperCase();
  return user.refCode;
}

// 🎁 هل العميل يستحق خصم الترحيب؟ (قطاعي + إيميل + مفيش طلب سابق غير ملغي)
export function welcomeEligible(user, orders, cfg) {
  if (!user || user.account === 'wholesale' || !cfg.welcomePct || !/^\S+@\S+\.\S+$/.test(user.email || '')) return false;
  return !(orders || []).some((o) => o.userId === user.id && o.status !== 'cancelled');
}
export function welcomeAmount(value, cfg) {
  return Math.max(0, Math.min(Math.floor(value * cfg.welcomePct / 100), cfg.welcomeMax || Infinity));
}

// 📧 هدية الإيميل: مرة واحدة لكل حساب قطاعي، وبس لو الإيميل شكله صحيح ومش مستخدم في حساب تاني
export function grantEmailBonus(user, users, cfg) {
  if (!user || user.account === 'wholesale' || user.emailBonusAt || !cfg.emailBonus) return 0;
  const em = String(user.email || '').toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(em)) return 0;
  if ((users || []).some((u) => u.id !== user.id && String(u.email || '').toLowerCase() === em && u.emailBonusAt)) return 0;
  earnPoints(user, cfg.emailBonus, { source: 'email', note: 'تسجيل الإيميل' }, Date.now(), cfg.days);
  user.emailBonusAt = new Date().toISOString();
  return cfg.emailBonus;
}
