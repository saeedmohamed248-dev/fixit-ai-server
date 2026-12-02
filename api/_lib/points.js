// ⭐ نقاط الولاء بصلاحية — كل دفعة نقاط ليها تاريخ انتهاء (30 يوم من يوم ما اتكسبت)
// النقطة = 1 جنيه خصم. بنصرف من الأقدم انتهاءً الأول (FIFO) زي برامج الولاء العالمية.
export const POINT_DAYS = 30;
const DAY = 864e5;
const lotId = () => 'pl' + Date.now() + Math.random().toString(36).slice(2, 6);

// تحويل الرصيد القديم (رقم بس) لدفعة بصلاحية + تطبيق الانتهاء. بيعدّل user ويرجّع true لو اتغيّر حاجة
export function normalizePoints(user, now = Date.now()) {
  let changed = false;
  if (!Array.isArray(user.pointLots)) {
    const legacy = Math.max(0, Math.floor(Number(user.points) || 0));
    user.pointLots = legacy ? [{ id: lotId(), amount: legacy, remaining: legacy, earnedAt: new Date(now).toISOString(), expiresAt: new Date(now + POINT_DAYS * DAY).toISOString(), source: 'legacy' }] : [];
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

export function earnPoints(user, amount, orderNumber, now = Date.now()) {
  normalizePoints(user, now);
  amount = Math.floor(Number(amount) || 0);
  if (amount <= 0) return null;
  const lot = { id: lotId(), amount, remaining: amount, earnedAt: new Date(now).toISOString(), expiresAt: new Date(now + POINT_DAYS * DAY).toISOString(), source: 'order', order: orderNumber || '' };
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
export function reversePointsForOrder(user, order, now = Date.now()) {
  normalizePoints(user, now);
  let changed = false;
  if (order.pointsUsed > 0 && !order.pointsRefunded) {
    user.pointLots.push({ id: lotId(), amount: order.pointsUsed, remaining: order.pointsUsed, earnedAt: new Date(now).toISOString(), expiresAt: new Date(now + POINT_DAYS * DAY).toISOString(), source: 'refund', order: order.number });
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
export function pointsSummary(user, now = Date.now()) {
  const copy = { points: user.points, pointLots: JSON.parse(JSON.stringify(user.pointLots || null)) };
  if (!Array.isArray(user.pointLots)) copy.pointLots = undefined;
  normalizePoints(copy, now);
  const live = copy.pointLots.filter((l) => l.remaining > 0).sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  const next = live[0];
  const nextAmount = next ? live.filter((l) => l.expiresAt.slice(0, 10) === next.expiresAt.slice(0, 10)).reduce((s, l) => s + l.remaining, 0) : 0;
  return {
    points: copy.points,
    pointsDays: POINT_DAYS,
    pointsNextExpiry: next ? { amount: nextAmount, date: next.expiresAt } : null,
    pointsHistory: copy.pointLots.slice(-15).reverse().map((l) => ({ amount: l.amount, remaining: l.remaining, expired: l.expired || 0, earnedAt: l.earnedAt, expiresAt: l.expiresAt, source: l.source, order: l.order || '' })),
  };
}
