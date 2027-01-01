// 🎯 «اختار عرضك» — مستويات عروض: كل مستوى ليه خصم فوري أو كاش باك أكبر، والعميل يختار
// الأدمن بيحط القطع في المستويات (map: productId → levelId). كله بيتحسب على السيرفر.
import { flashConfig, flashLive, flashHold } from './flash.js';
const LEVEL_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
const PAYS = ['card', 'instapay', 'wallet', 'deposit', 'cod'];
// 📋 شروط كل اختيار لوحده (الخصم / الكاش باك) — كلها اختيارية والأدمن بيتحكم فيها
function cleanCond(c = {}) {
  return {
    startsAt: c.startsAt || '',            // يبدأ (فاضي = مع العرض)
    endsAt: c.endsAt || '',                // يخلص (فاضي = مع العرض) — مثلاً الخصم 3 ساعات والكاش باك يوم
    minTotal: Math.max(0, Number(c.minTotal) || 0),   // أقل قيمة للطلب
    pays: (Array.isArray(c.pays) ? c.pays : []).filter((x) => PAYS.includes(x)), // طرق دفع مسموحة (فاضي = الكل)
    cond: ['used', 'new'].includes(c.cond) ? c.cond : '',  // على الاستيراد/الجديد بس
    login: Boolean(c.login),               // للمسجلين بس
    first: Boolean(c.first),               // لأول طلب بس
    off: Boolean(c.off),                   // الاختيار ده مقفول خالص
  };
}
export function optLive(c, cfg, now = Date.now(), grace = 0) {
  if (c.off) return false;
  // الاختيار مايبدأش قبل العرض نفسه
  const s = Math.max(Date.parse(c.startsAt || '') || 0, Date.parse(cfg.startsAt || '') || 0);
  const eRaw = c.endsAt || cfg.endsAt;
  const e = eRaw ? Date.parse(eRaw) || 0 : 0;
  return now >= s && (!e || now <= e + grace);
}
// سبب إن الاختيار مش متاح للطلب ده ('' = متاح)
export function condFail(c, ctx) {
  if (c.minTotal && ctx.total < c.minTotal) return `محتاج طلب بـ ${c.minTotal} ج.م أو أكتر`;
  if (c.login && !ctx.user) return 'للعملاء المسجلين بس — سجّل دخول';
  if (c.first && ctx.hasOrders) return 'لأول طلب بس';
  if (c.pays.length && ctx.payment && !c.pays.includes(ctx.payment)) return 'طريقة الدفع دي مش متاحة مع الاختيار ده';
  return '';
}
// 🧹 مواعيد اختيار من عرض قديم (خلصت قبل ما العرض الحالي يبدأ) = مالهاش معنى → يمشي مع العرض
function freshCond(c, startsAt) {
  const s = Date.parse(startsAt || '') || 0, e = Date.parse(c.endsAt || '') || 0;
  return s && e && e <= s ? { ...c, startsAt: '', endsAt: '' } : c;
}
export function tierConfig(settings = {}) {
  const t = (settings && settings.tiers) || {};
  const levels = (Array.isArray(t.levels) ? t.levels : []).slice(0, 6).map((l, i) => ({
    id: LEVEL_IDS.includes(l && l.id) ? l.id : LEVEL_IDS[i],
    name: String((l && l.name) || '').slice(0, 40),
    disc: Math.min(90, Math.max(0, Number(l && l.disc) || 0)),
    cash: Math.min(100, Math.max(0, Number(l && l.cash) || 0)),
  })).filter((l) => l.disc > 0 || l.cash > 0);
  const ids = levels.map((l) => l.id);
  const map = {};
  // 'X' = القطعة دي متشالة من العرض بالإيد (حتى لو «الدخول التلقائي» شغّال)
  for (const [k, v] of Object.entries(t.map && typeof t.map === 'object' ? t.map : {})) if (ids.includes(v) || v === 'X') map[String(k).slice(0, 60)] = v;
  return {
    active: Boolean(t.active) && levels.length > 0,
    title: String(t.title || '').slice(0, 80),
    startsAt: t.startsAt || '',
    endsAt: t.endsAt || '',
    levels, map,
    cashDays: Math.min(365, Math.max(1, Number(t.cashDays) || 90)),
    cashSplit: Math.min(10, Math.max(1, Number(t.cashSplit) || 3)),
    cashMult: Math.min(10, Math.max(1, Number(t.cashMult) || 2)),     // الطلب لازم يبقى ≥ المضاعف × المصروف
    maxCash: Math.max(0, Number(t.maxCash) || 0),                      // أقصى كاش باك للطلب (0 = من غير حد)
    useOn: ['used', 'new'].includes(t.useOn) ? t.useOn : '',           // الرصيد يتصرف على الاستيراد/الجديد بس
    // 💳 العرض بالدفع المقدّم بس (انستاباي/فيزا/عربون) + مهلة الدفع بالدقايق
    payOnly: t.payOnly !== false,
    hold: t.hold !== false,   // ⛔ قطع العرض البيع بتاعها بيقف لحد ما العرض يبدأ
    payMins: Math.min(120, Math.max(3, Number(t.payMins) || 10)),
    // 🛡️ وعود الضمان اللي بتظهر للعميل بأرقام واضحة
    refundHours: Math.min(168, Math.max(1, Number(t.refundHours) || 24)),
    fitDays: Math.min(90, Math.max(0, Number(t.fitDays != null ? t.fitDays : 14) || 0)),
    minMargin: Math.min(200, Math.max(0, Number(t.minMargin != null ? t.minMargin : 10) || 0)),
    // ➕ أي قطعة مش متحددة (زي القطع اللي لسه نازلة) بتدخل لوحدها في المستوى ده
    autoLevel: ids.includes(t.autoLevel) ? t.autoLevel : '',
    autoCond: ['used', 'new'].includes(t.autoCond) ? t.autoCond : '',
    discCond: freshCond(cleanCond(t.discCond), t.startsAt),
    // 🧩 الاكسسوارات: خصم فوري بس (من غير كاش باك) بنفس مواعيد الخصم. accDisc = 0 → نفس خصم المستوى التلقائي
    accOn: t.accOn !== false,
    accDisc: Math.min(90, Math.max(0, Number(t.accDisc) || 0)),
    cashCond: freshCond(cleanCond(t.cashCond), t.startsAt),
  };
}
// 🧩 عرض الاكسسوارات دلوقتي: { state: 'live' | 'soon', pct, startsAt, endsAt } أو null
export function accOffer(cfg, now = Date.now(), grace = 0) {
  if (!cfg || !cfg.active || !cfg.accOn || cfg.discCond.off) return null;
  const lv = cfg.levels.find((l) => l.id === cfg.autoLevel);
  const pct = cfg.accDisc || (lv ? lv.disc : 0);
  if (!(pct > 0)) return null;
  const startsAt = [cfg.startsAt, cfg.discCond.startsAt].filter(Boolean).sort((a, b) => Date.parse(b) - Date.parse(a))[0] || '';
  const endsAt = cfg.discCond.endsAt || cfg.endsAt || '';
  if (optLive(cfg.discCond, cfg, now, grace)) return { state: 'live', pct, startsAt, endsAt };
  return tierHold(cfg, now) ? { state: 'soon', pct, startsAt, endsAt } : null;
}
// ⚡ الفلاش سيل على الاكسسوارات: خصم بس (من غير كاش باك)، ولو «نوع القطع» متحدد لازم «اكسسوارات» تكون متعلّمة
export function flashAccOffer(f, now = Date.now(), grace = 0) {
  if (!f || !f.active || f.mode === 'cashback' || f.market === 'uae') return null;
  if (f.conditions.length ? !f.conditions.includes('acc') : f.categories.length) return null;
  const o = { pct: f.accDisc || f.pct, startsAt: f.startsAt, endsAt: f.endsAt, flash: true, maxOff: f.maxOff, minPrice: f.minPrice, brands: f.brands };
  if (flashLive(f, now, grace)) return { ...o, state: 'live' };
  return flashHold(f, now) ? { ...o, state: 'soon' } : null;
}
// عرض الاكسسوارات على الموقع: الشغّال الأول (الفلاش قبل «اختار عرضك»)، وإلا اللي جاي
export function siteAccOffer(settings, now = Date.now(), grace = 0) {
  const a = [flashAccOffer(flashConfig(settings || {}), now, grace), accOffer(tierConfig(settings || {}), now, grace)].filter(Boolean);
  return a.find((o) => o.state === 'live') || a[0] || null;
}
// القطعة دي داخلة في العرض؟ (الماركة وأقل سعر)
export function accFits(p, o) {
  if (!o || !p) return false;
  const mk = /mini/i.test(p.carMake || '') ? 'MINI' : 'BMW';
  return !(o.brands && o.brands.length && !o.brands.includes(mk)) && !(o.minPrice && Number(p.price) < o.minPrice);
}
export const accDealPrice = (price, o) => {
  const v = Number(price) || 0;
  if (!o || !(v > 0)) return v;
  let off = v * o.pct / 100;
  if (o.maxOff > 0) off = Math.min(off, o.maxOff);
  return Math.max(1, Math.round(v - off));
};
const accPctOf = (price, o) => (Number(price) > 0 && o.maxOff > 0 ? Math.max(1, Math.round((1 - accDealPrice(price, o) / price) * 100)) : o.pct);
// نسخة العميل من الاكسسوار بسعر العرض (القطعة واختياراتها)
export function withAccOffer(p, o) {
  if (!accFits(p, o) || !(Number(p.price) > 0 || (p.variants || []).some((v) => v.price > 0))) return p;
  if (o.state === 'soon') return { ...p, accSoon: { pct: accPctOf(p.price, o), startsAt: o.startsAt, price: accDealPrice(p.price, o) } };
  return { ...p, price: accDealPrice(p.price, o), oldPrice: Number(p.price) || 0, accDeal: { pct: accPctOf(p.price, o), endsAt: o.endsAt },
    ...(p.variants ? { variants: p.variants.map((v) => ({ ...v, price: accDealPrice(v.price, o), oldPrice: v.price })) } : {}) };
}
// العرض شغّال لو أي اختيار من الاتنين شغّال
export function tierLive(cfg, now = Date.now(), grace = 0) {
  if (!cfg.active) return false;
  return optLive(cfg.discCond || {}, cfg, now, grace) || optLive(cfg.cashCond || {}, cfg, now, grace);
}
const floorOf = (cost, cfg) => (Number(cost) > 0 ? Math.ceil(Number(cost) * (1 + cfg.minMargin / 100) - 1e-9) : 0);
// عرض القطعة دي: { id, name, disc, discPrice, cash, cashAmt } — بحماية المكسب في الاتنين
export function tierOffer(p, cfg, now = Date.now(), grace = 0) {
  let lv = cfg.levels.find((l) => l.id === levelOf(p, cfg));
  const price = Number(p.price);
  if (!lv || !(price > 0)) return null;
  const floor = floorOf(p.cost, cfg);
  const okCond = (c) => !c.cond || (c.cond === 'used' ? p.condition === 'used' : p.condition !== 'used');
  const dOn = optLive(cfg.discCond, cfg, now, grace) && okCond(cfg.discCond);
  const cOn = optLive(cfg.cashCond, cfg, now, grace) && okCond(cfg.cashCond);
  lv = { ...lv, disc: dOn ? lv.disc : 0, cash: cOn ? lv.cash : 0 };
  const discPrice = lv.disc > 0 ? Math.min(price, Math.max(Math.round(price * (1 - lv.disc / 100)), floor, 1)) : price;
  const cashAmt = lv.cash > 0 ? Math.max(0, Math.min(Math.round(price * lv.cash / 100), floor ? price - floor : Infinity)) : 0;
  const disc = Math.round((1 - discPrice / price) * 100);
  const cash = Math.round(cashAmt / price * 100);
  if (disc < 1 && cash < 1) return null;
  return { id: lv.id, name: lv.name, disc, discPrice, cash, cashAmt };
}
// مستوى القطعة: المتحدد بالإيد، وإلا المستوى التلقائي (لو شرطه منطبق)
export function levelOf(p, cfg) {
  const v = cfg.map[p.id];
  if (v === 'X') return '';
  if (v) return v;
  if (!cfg.autoLevel || !(Number(p.price) > 0)) return '';
  if (cfg.autoCond && (cfg.autoCond === 'used' ? p.condition !== 'used' : p.condition === 'used')) return '';
  return cfg.autoLevel;
}
// ⛔ قبل ما العرض يبدأ: القطع اللي في المستويات البيع بتاعها واقف (بتظهر «قريب» بعداد)
export function tierHold(cfg, now = Date.now()) {
  return Boolean(cfg && cfg.active && cfg.hold && cfg.startsAt && now < (Date.parse(cfg.startsAt) || 0));
}
export function withTier(p, cfg, now = Date.now()) {
  if (cfg && tierHold(cfg, now) && !p.flash && !p.cashFest) {
    const lv = cfg.levels.find((l) => l.id === levelOf(p, cfg));
    if (lv) {
      // الأسعار الحقيقية وقت ما العرض يبدأ (بحماية المكسب) علشان العميل يشوف الرقم من دلوقتي
      const at = Math.max(...[cfg.startsAt, cfg.discCond.startsAt, cfg.cashCond.startsAt].map((x) => Date.parse(x || '') || 0)) + 1000;
      const o = tierOffer(p, cfg, at);
      if (o) return { ...p, tierSoon: { ...o, startsAt: cfg.startsAt } };
    }
  }
  if (!cfg || !cfg.active || p.flash || p.cashFest || !tierLive(cfg, now)) return p;
  const o = tierOffer(p, cfg, now);
  const endOf = (c) => c.endsAt || cfg.endsAt || '';
  return o ? { ...p, tier: { ...o, endsAt: cfg.endsAt, discEndsAt: o.disc ? endOf(cfg.discCond) : '', cashEndsAt: o.cash ? endOf(cfg.cashCond) : '' } } : p;
}
