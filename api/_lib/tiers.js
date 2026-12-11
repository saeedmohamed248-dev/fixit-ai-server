// 🎯 «اختار عرضك» — مستويات عروض: كل مستوى ليه خصم فوري أو كاش باك أكبر، والعميل يختار
// الأدمن بيحط القطع في المستويات (map: productId → levelId). كله بيتحسب على السيرفر.
const LEVEL_IDS = ['A', 'B', 'C', 'D', 'E', 'F'];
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
  for (const [k, v] of Object.entries(t.map && typeof t.map === 'object' ? t.map : {})) if (ids.includes(v)) map[String(k).slice(0, 60)] = v;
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
    payMins: Math.min(120, Math.max(3, Number(t.payMins) || 10)),
    // 🛡️ وعود الضمان اللي بتظهر للعميل بأرقام واضحة
    refundHours: Math.min(168, Math.max(1, Number(t.refundHours) || 24)),
    fitDays: Math.min(90, Math.max(0, Number(t.fitDays != null ? t.fitDays : 14) || 0)),
    minMargin: Math.min(200, Math.max(0, Number(t.minMargin != null ? t.minMargin : 10) || 0)),
  };
}
export function tierLive(cfg, now = Date.now(), grace = 0) {
  if (!cfg.active) return false;
  const s = Date.parse(cfg.startsAt || 0) || 0;
  const e = cfg.endsAt ? Date.parse(cfg.endsAt) || 0 : 0;
  return now >= s && (!e || now <= e + grace);
}
const floorOf = (cost, cfg) => (Number(cost) > 0 ? Math.ceil(Number(cost) * (1 + cfg.minMargin / 100) - 1e-9) : 0);
// عرض القطعة دي: { id, name, disc, discPrice, cash, cashAmt } — بحماية المكسب في الاتنين
export function tierOffer(p, cfg) {
  const lv = cfg.levels.find((l) => l.id === cfg.map[p.id]);
  const price = Number(p.price);
  if (!lv || !(price > 0)) return null;
  const floor = floorOf(p.cost, cfg);
  const discPrice = lv.disc > 0 ? Math.min(price, Math.max(Math.round(price * (1 - lv.disc / 100)), floor, 1)) : price;
  const cashAmt = lv.cash > 0 ? Math.max(0, Math.min(Math.round(price * lv.cash / 100), floor ? price - floor : Infinity)) : 0;
  const disc = Math.round((1 - discPrice / price) * 100);
  const cash = Math.round(cashAmt / price * 100);
  if (disc < 1 && cash < 1) return null;
  return { id: lv.id, name: lv.name, disc, discPrice, cash, cashAmt };
}
export function withTier(p, cfg, now = Date.now()) {
  if (!cfg || !cfg.active || p.flash || p.cashFest || !tierLive(cfg, now)) return p;
  const o = tierOffer(p, cfg);
  return o ? { ...p, tier: { ...o, endsAt: cfg.endsAt } } : p;
}
