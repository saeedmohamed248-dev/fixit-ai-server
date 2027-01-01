// ⚡ الفلاش سيل: خصم مؤقت على كل الموقع أو جزء منه — بيتطبّق على السيرفر
// (في عرض المنتجات وفي حساب الطلب) علشان محدش يقدر يتلاعب بالسعر من المتصفح.
// الإعدادات محفوظة في settings.flash ومتحكم فيها من لوحة التحكم.
export const FLASH_GRACE_MS = 2 * 60 * 1000; // دقيقتين سماح للي كان في نص الدفع لما العداد خلص

export function flashConfig(settings = {}) {
  const f = (settings && settings.flash) || {};
  const pct = Math.min(90, Math.max(1, Number(f.pct) || 0));
  return {
    active: Boolean(f.active) && pct > 0,
    pct,
    // 💰 نوع المهرجان: discount = خصم على السعر · cashback = السعر زي ما هو والعميل ياخد pct% من طلبه رصيد
    mode: f.mode === 'cashback' ? 'cashback' : 'discount',
    cashDays: Math.min(365, Math.max(1, Number(f.cashDays) || 90)),       // صلاحية الرصيد بالأيام
    cashSplit: Math.min(10, Math.max(1, Number(f.cashSplit) || 2)),       // الرصيد بيتصرف على كام مرة
    cashOrderPct: Math.min(100, Math.max(10, Number(f.cashOrderPct) || 50)), // أقصى صرف = % من قيمة الطلب
    // 💎 الرصيد الكبير: لو الكاش باك ≥ المبلغ ده بيتصرف على عدد مرات أكتر
    cashBigAt: Math.max(0, Number(f.cashBigAt != null ? f.cashBigAt : 10000) || 0),
    cashBigSplit: Math.min(10, Math.max(1, Number(f.cashBigSplit) || 3)),
    // 🧾 رصيد المهرجان بيتصرف على إيه: used = الاستيراد بس (الافتراضي) · all = الجديد والاستيراد
    cashUseOn: f.cashUseOn === 'all' ? 'all' : 'used',
    title: String(f.title || '').slice(0, 80),
    titleEn: String(f.titleEn || '').slice(0, 80),
    startsAt: f.startsAt || '',
    endsAt: f.endsAt || '',
    market: ['eg', 'uae'].includes(f.market) ? f.market : '', // 🏬 فرع مصر بس / الإمارات بس
    conditions: Array.isArray(f.conditions) ? f.conditions.filter((c) => ['new', 'used', 'acc'].includes(c)) : [], // acc = 🧩 الاكسسوارات
    accDisc: Math.min(90, Math.max(0, Number(f.accDisc) || 0)), // خصم الاكسسوارات لوحدها (0 = نفس نسبة العرض)
    categories: Array.isArray(f.categories) ? f.categories.map(String).slice(0, 30) : [],
    brands: Array.isArray(f.brands) ? f.brands.map(String).slice(0, 5) : [],
    excludeIds: Array.isArray(f.excludeIds) ? f.excludeIds.map(String).slice(0, 500) : [],
    minPrice: Math.max(0, Number(f.minPrice) || 0),
    maxOff: Math.max(0, Number(f.maxOff) || 0), // 💰 أقصى خصم بالجنيه على القطعة الواحدة (0 = من غير حد)
    // 🛡️ حماية المكسب: سعر العرض مايقلّش عن التكلفة + الهامش ده (%) — للقطع اللي ليها تكلفة متسجّلة
    minMargin: Math.min(200, Math.max(0, Number(f.minMargin != null ? f.minMargin : 10) || 0)),
    // ⛔ وقف بيع قطع العرض من لحظة الإعلان لحد ما المهرجان يبدأ (علشان محدش يشتري بالسعر الكامل وهو مستني)
    holdBefore: Boolean(f.holdBefore),
    // 🚀 أدوات البيع السريع (كل واحدة بتتقفل وتتفتح من لوحة التحكم)
    boost: {
      buyNow: f.boost ? f.boost.buyNow !== false : true,        // زرار «اشتري دلوقتي»
      reserveMin: Math.min(60, Math.max(0, Number(f.boost && f.boost.reserveMin != null ? f.boost.reserveMin : 15))), // حجز القطعة في السلة (دقايق، 0 = مقفول)
      proof: f.boost ? f.boost.proof !== false : true,          // بيتفرجوا دلوقتي + اتباع كام
      ticker: f.boost ? f.boost.ticker !== false : true,        // «حد لسه طلب...»
      notify: f.boost ? f.boost.notify !== false : true,        // «فكّرني أول ما يبدأ»
      freeShip: Boolean(f.boost && f.boost.freeShip),            // شحن مجاني وقت المهرجان
      nudge: f.boost ? f.boost.nudge !== false : true,          // تنبيه السلة: آخر قطعة / العرض بيخلص
      exitIntent: f.boost ? f.boost.exitIntent !== false : true, // تنبيه قبل ما يمشي
    },
    notifiedAt: f.notifiedAt || '',
    theme: ['fire', 'gold', 'neon'].includes(f.theme) ? f.theme : 'fire',
  };
}

export function flashLive(cfg, now = Date.now(), grace = 0) {
  if (!cfg.active) return false;
  const s = Date.parse(cfg.startsAt || 0) || 0;
  const e = Date.parse(cfg.endsAt || 0) || 0;
  return now >= s && (!e || now <= e + grace);
}

// 🏬 فرع القطعة (نفس قاعدة الموقع): الإمارات لو ليها رصيد في فرع إماراتي
const UAE_RE = /إمارات|امارات|uae|dubai|دبي|الشارقة|sharjah/i;
const brTxt = (b) => [b && b.name, b && b.location].filter(Boolean).join(' | ');
export function inUaeBranch(p) {
  const st = (p.branches || []).filter((b) => Number(b.stock) > 0);
  if (st.length) return st.some((b) => UAE_RE.test(brTxt(b)));
  return UAE_RE.test([p.originBranch, p.originLocation, ...(p.branches || []).map(brTxt)].filter(Boolean).join(' | '));
}
export function inEgyptBranch(p) {
  const st = (p.branches || []).filter((b) => Number(b.stock) > 0);
  if (st.length) return st.some((b) => !UAE_RE.test(brTxt(b)));
  return !inUaeBranch(p);
}
export function flashEligible(p, cfg) {
  if (!p || !(Number(p.price) > 0)) return false;
  if (cfg.excludeIds.includes(p.id)) return false;
  if (cfg.conditions.length && !cfg.conditions.includes(p.condition === 'used' ? 'used' : 'new')) return false;
  if (cfg.market === 'uae' && !inUaeBranch(p)) return false;
  if (cfg.market === 'eg' && !inEgyptBranch(p)) return false;
  if (cfg.categories.length && !cfg.categories.includes(p.category)) return false;
  if (cfg.brands.length && !cfg.brands.includes(p.brand)) return false;
  if (cfg.minPrice && Number(p.price) < cfg.minPrice) return false;
  // لو التكلفة + الهامش مش سايبين مكان لخصم (أقل من 3%)، القطعة مابتدخلش العرض
  if (Number(p.cost) > 0 && flashPctFor(p.price, cfg, p.cost) < 3) return false;
  return true;
}

// cost = تكلفة القطعة (اختياري): سعر العرض عمره ما ينزل تحت التكلفة + هامش المكسب
export function flashFloor(cost, cfg) {
  return Number(cost) > 0 ? Math.ceil(Number(cost) * (1 + (cfg.minMargin || 0) / 100)) : 0;
}
export function flashPrice(price, cfg, cost = 0) {
  let off = Number(price) * cfg.pct / 100;
  if (cfg.maxOff > 0) off = Math.min(off, cfg.maxOff);
  const p = Math.max(1, Math.round(Number(price) - off));
  return Math.min(Number(price), Math.max(p, flashFloor(cost, cfg)));
}
// النسبة الفعلية بعد الحد الأقصى وحماية المكسب (علشان العلامة على الكارت تقول الحقيقة)
export function flashPctFor(price, cfg, cost = 0) {
  return Math.round((1 - flashPrice(price, cfg, cost) / Number(price)) * 100);
}

export function flashHold(cfg, now = Date.now()) {
  return cfg.active && cfg.mode !== 'cashback' && cfg.holdBefore && now < (Date.parse(cfg.startsAt || 0) || 0);
}

// نسخة من المنتج بسعر الفلاش (السعر الأصلي بيروح في oldPrice علشان يظهر مشطوب)
export function withFlash(p, cfg, now = Date.now()) {
  if (cfg.mode === 'cashback') {
    // السعر مابيتغيّرش — بس بنعلّم القطعة إنها بتكسب كاش باك
    if (!flashEligible(p, cfg)) return p;
    if (flashLive(cfg, now)) return { ...p, cashFest: { pct: cfg.pct, endsAt: cfg.endsAt } };
    if (cfg.active && now < (Date.parse(cfg.startsAt || 0) || 0)) return { ...p, cashSoon: { pct: cfg.pct, startsAt: cfg.startsAt } };
    return p;
  }
  if (flashHold(cfg, now) && flashEligible(p, cfg)) return { ...p, flashSoon: { pct: flashPctFor(p.price, cfg, p.cost), startsAt: cfg.startsAt } };
  if (!flashLive(cfg, now) || !flashEligible(p, cfg)) return p;
  return { ...p, oldPrice: Math.max(Number(p.oldPrice) || 0, Number(p.price)), price: flashPrice(p.price, cfg, p.cost), flash: { pct: flashPctFor(p.price, cfg, p.cost), endsAt: cfg.endsAt } };
}
