// كود مشترك بين كل الصفحات: الهيدر، الفوتر، السلة، الحساب، المفضلة، الاتصال بالـ API

// 📱 لما التطبيق يشتغل كتطبيق موبايل (أندرويد/iOS) عبر Capacitor بيكون محمّل
// محلياً من https://localhost، فالمسار النسبي /api مش هيوصل للسيرفر. عشان كده
// بنوجّه نداءات الـ API لدومين الإنتاج. على الويب العادي بيفضل نسبي زي ما هو.
// 🐛 [FIX]: fixitauto.parts بيعمل تحويل 308 لـ www — طلبات الـ CORS (preflight) مابتمشيش ورا التحويل
// فكانت بتقع بـ «Failed to fetch» والتطبيق يهنّج. بنكلّم www مباشرة.
const PROD_ORIGIN = 'https://www.fixitauto.parts';
const IS_NATIVE = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform());
const API = IS_NATIVE ? PROD_ORIGIN + '/api' : '/api';

/* ---------- 🇪🇬🇦🇪 الفرع: قطاعي (مصر) / جملة (الإمارات) ---------- */
// الوضع محفوظ في المتصفح، والافتراضي القطاعي (مصر). العملة في الجملة: درهم/دولار
// صفحات الجملة الثابتة (عن الشركة/الشروط) بتحدد window.__MODE للصفحة دي بس من غير ما تغيّر اختيار الزائر
window.MODE = window.__MODE || (localStorage.getItem('mode') === 'wholesale' ? 'wholesale' : 'retail');
// 👤 البروفايل تبع نوع الحساب: عميل مصر → متجر مصر، تاجر → الجملة
// 🐛 [FIX]: زيارة صفحة الإمارات مرة كانت بتسيب الجهاز على «جملة الإمارات»، فالبروفايل يفتح أسود والبحث فيه يدوّر في الإمارات بس
try {
  if (!window.__MODE && /\/account(\.html)?$/.test(location.pathname) && localStorage.getItem('user_token')) {
    const u0 = JSON.parse(localStorage.getItem('user') || 'null');
    const want = u0 && u0.account === 'wholesale' ? 'wholesale' : 'retail';
    if (u0 && want !== window.MODE) { localStorage.setItem('mode', want); window.MODE = want; document.documentElement.dataset.mode = want; }
  }
} catch {}
window.WCUR = localStorage.getItem('wcur') === 'usd' ? 'usd' : 'aed';
function isWholesale() { return MODE === 'wholesale'; }
function wsConf() { return SITE.wholesale || {}; }
// 🇦🇪 فرع الجملة يبيع قطع مستعملة (وارد) فقط — مفيش جديد
// 🏬 فرع القطعة: الإمارات (جملة) ولا مصر (قطاعي)؟ بنطابق اسم/مكان الفرع بالكلمات المضبوطة
//    في config (wholesale.branchMatch).
// 🐛 [FIX]: قبل كده أي فرع مكتوب على القطعة كان بيحسب — حتى لو رصيده فيه صفر — فقطعة مصر
//    اللي ليها سطر فاضي في فرع الإمارات كانت بتظهر للتجار، والمتجر القطاعي كان بيعرض قطع
//    الإمارات لعملاء مصر. دلوقتي العبرة بالفرع اللي فيه رصيد فعلاً.
function wsUaeRe() {
  const pat = (wsConf().branchMatch) || 'إمارات|امارات|uae|dubai|دبي|الشارقة|sharjah';
  try { return new RegExp(pat, 'i'); } catch { return /إمارات|امارات|uae|dubai/i; }
}
function wsIsUaeBranch(b) { return wsUaeRe().test([b && b.name, b && b.location].filter(Boolean).join(' | ')); }
function wsStockedBranches(p) { return (p.branches || []).filter((b) => Number(b.stock) > 0); }
function wsInUaeBranch(p) {
  const stocked = wsStockedBranches(p);
  if (stocked.length) return stocked.some(wsIsUaeBranch);
  // مفيش رصيد في أي فرع (أو قطعة متضافة يدوي من اللوحة): بالفرع المكتوب عليها
  const parts = [p.originBranch, p.originLocation];
  for (const b of (p.branches || [])) { parts.push(b.name, b.location); }
  return wsUaeRe().test(parts.filter(Boolean).join(' | '));
}
function wsInEgyptBranch(p) {
  const stocked = wsStockedBranches(p);
  if (stocked.length) return stocked.some((b) => !wsIsUaeBranch(b));
  return !wsInUaeBranch(p);
}
// مكتب التجارة (جملة) يعرض قطع فرع الإمارات بس، والمتجر القطاعي يعرض قطع مصر بس.
// قطعة ليها رصيد في الفرعين بتظهر في الاتنين.
function wsCatalogFilter(list) {
  return (list || []).filter(isWholesale() ? wsInUaeBranch : wsInEgyptBranch);
}
// 🆕 وصل حديثاً — القطع المضافة خلال آخر 21 يوم
const NEW_ARRIVAL_DAYS = 21;
function isNewArrival(p) {
  if (!p || !p.createdAt) return false;
  return (Date.now() - new Date(p.createdAt).getTime()) / 86400000 <= NEW_ARRIVAL_DAYS;
}
// ترتيب من الأحدث للأقدم
function byNewest(a, b) { return new Date(b.createdAt || 0) - new Date(a.createdAt || 0); }
// أحدث المنتجات (مع فلتر الفرع)
function newArrivals(list, n = 8) {
  return wsCatalogFilter([...(list || [])]).filter(isNewArrival).sort(byNewest).slice(0, n);
}
function usdRate() { return Number(wsConf().usdRate) || 3.6725; }
function setMode(m) {
  const ws = m === 'wholesale';
  // 🛒 كل فرع ليه سلة لوحده — التحويل مابيمسحش حاجة، بس بننبّه الزائر إن القطع هتفضل في سلة الفرع التاني
  const n = Object.keys(getCart()).length;
  if (ws !== isWholesale() && n) {
    const msg = LANG === 'en'
      ? `Your cart has ${n} item(s) from the ${isWholesale() ? 'Wholesale (UAE)' : 'Retail (Egypt)'} store. They stay saved there — switch back anytime to check out. Continue?`
      : `سلتك فيها ${n} قطعة من ${isWholesale() ? 'الجملة (الإمارات)' : 'القطاعي (مصر)'}. هتفضل محفوظة هناك وتقدر ترجعلها في أي وقت. نكمّل التحويل؟`;
    if (!confirm(msg)) return;
  }
  localStorage.setItem('mode', ws ? 'wholesale' : 'retail');
  location.href = ws ? '/trade.html' : '/';
}
function setWCur(c) {
  localStorage.setItem('wcur', c === 'usd' ? 'usd' : 'aed');
  location.reload();
}
// رقم الواتساب حسب الفرع (جملة الإمارات ليها رقمها)
function waNumber() {
  return isWholesale() && wsConf().whatsapp ? wsConf().whatsapp : SITE.whatsapp;
}
// 📞 رابط اتصال مباشر (نفس رقم الواتساب بكود الدولة)
function telLink() {
  return 'tel:+' + String(waNumber() || '').replace(/\D/g, '');
}
// 💵 العربون — نفس حسبة السيرفر (api/_lib/util.js → calcDeposit). المبلغ النهائي بيرجع من السيرفر مع الطلب.
function calcDeposit(total) {
  const d = SITE.deposit || {};
  const tt = Math.max(0, Math.round(Number(total) || 0));
  let pct = Number(d.pct);
  if (!Number.isFinite(pct) || pct <= 0) pct = 20;
  pct = Math.min(90, Math.max(5, pct));
  let min = d.min === undefined || d.min === '' ? 300 : Number(d.min);
  if (!Number.isFinite(min) || min < 0) min = 300;
  const deposit = Math.min(tt, Math.max(Math.ceil((tt * pct) / 100 / 10) * 10, min));
  return { deposit, balance: tt - deposit, pct };
}
function phoneDisplay() {
  return isWholesale() && wsConf().phoneDisplay ? wsConf().phoneDisplay : SITE.phoneDisplay;
}
// سعر العرض للمنتج حسب الفرع والعملة — يرجّع رقم، أو null لو مفيش سعر جملة
// 🇦🇪 سعر الجملة بالدرهم: لو مش متحدد، قطع فرع الإمارات بتستخدم سعرها الأساسي
//    (موس تك بيبعت سعر فرع الإمارات بالدرهم في خانة السعر، ومش بيملا خانة الجملة)
function wsBaseAED(p) {
  const w = Number(p.wholesalePrice) || 0;
  if (w > 0) return w;
  return wsInUaeBranch(p) ? (Number(p.price) || 0) : 0;
}
function dispPrice(p) {
  if (isWholesale()) {
    const aed = wsBaseAED(p);
    if (aed <= 0) return null;
    return WCUR === 'usd' ? aed / usdRate() : aed;
  }
  return Number(p.price) || 0;
}
// السعر قبل الخصم (الشطب) — للقطاعي فقط
function dispOld(p) {
  if (isWholesale()) return 0;
  return Number(p.oldPrice) || 0;
}

/* ---------- 📊 التسعير المتدرّج حسب الكمية (جملة) ---------- */
// شرائح الأسعار مرتبة تنازلياً حسب أقل كمية
function wsTiers() {
  const t = (wsConf().tiers || []).filter((x) => x && x.min >= 1);
  const list = t.length ? t : [{ min: 1, off: 0 }];
  return [...list].sort((a, b) => a.min - b.min);
}
function wsMOQ() { return Math.max(1, Number(wsConf().moq) || 1); }
// الشريحة المطبّقة على كمية معيّنة
function tierFor(qty) {
  const tiers = wsTiers();
  let chosen = tiers[0];
  for (const tr of tiers) if (qty >= tr.min) chosen = tr;
  return chosen;
}
// سعر الوحدة بالدرهم بعد خصم الشريحة
function wsUnitAED(p, qty = 1) {
  const base = wsBaseAED(p);
  if (base <= 0) return null;
  const off = Number(tierFor(qty).off) || 0;
  return base * (1 - off / 100);
}
// سعر الوحدة بعملة العرض (درهم/دولار) عند كمية معيّنة — أو null
function tierUnit(p, qty = 1) {
  const aed = wsUnitAED(p, qty);
  if (aed === null) return null;
  return WCUR === 'usd' ? aed / usdRate() : aed;
}
// جدول الأسعار المتدرّجة الجاهز لصفحة المنتج / منصة التجارة
function tierTableHtml(p) {
  if (!isWholesale() || wsLocked() || dispPrice(p) === null) return '';
  const tiers = wsTiers();
  if (tiers.length < 2) return '';
  const rows = tiers.map((tr, i) => {
    const next = tiers[i + 1];
    const range = next
      ? `${tr.min} – ${next.min - 1}`
      : t('tier_pcs_plus', { n: tr.min });
    const unit = tierUnit(p, tr.min);
    return `<tr class="${tr.off > 0 && !next ? 'best' : ''}">
      <td>${range}</td>
      <td><span class="u">${money(unit)}</span></td>
      <td class="save">${tr.off > 0 ? '−' + tr.off + '%' : '—'}</td>
    </tr>`;
  }).join('');
  return `
  <div class="tier-block">
    <h3 style="margin:4px 0 2px;">📊 ${t('tier_title')}</h3>
    <div class="panel-sub" style="color:var(--muted);font-size:13px;">${t('tier_sub')}</div>
    <table class="tier-table">
      <thead><tr><th>${t('tier_qty')}</th><th>${t('tier_unit')}</th><th>${t('tier_save')}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
  </div>`;
}

/* ---------- 🚢 محرك الشحن والحاويات (CBM · Load Planner · Freight · Incoterms) ---------- */
function containerList() {
  return [...(wsConf().containers || [])].sort((a, b) => (a.sort || 0) - (b.sort || 0));
}
function lclMaxCbm() { return Number(wsConf().lclMaxCbm) || 15; }
// حجم/وزن السلة — items = [{ p, qty }]
function sumCbm(items) { return items.reduce((s, i) => s + (Number(i.p.cbm) || 0) * i.qty, 0); }
function sumWeight(items) { return items.reduce((s, i) => s + (Number(i.p.weightKg) || 0) * i.qty, 0); }
// أصغر حاوية تكفي الحجم والوزن — أو LCL أو حاويات متعددة
function planLoad(cbm, kg) {
  if (cbm <= 0) return { mode: 'EMPTY', cbm: 0 };
  if (cbm < lclMaxCbm()) return { mode: 'LCL', cbm, chargeableCbm: Math.max(cbm, 1) };
  const sizes = containerList();
  for (const ct of sizes) {
    if (cbm <= ct.usableCbm && kg <= ct.maxKg) {
      return { mode: 'FCL', container: ct, count: 1, cbm, fillPct: Math.round(cbm / ct.usableCbm * 100) };
    }
  }
  const big = sizes[sizes.length - 1] || { usableCbm: 68, code: '40HC' };
  const count = Math.ceil(cbm / big.usableCbm);
  return { mode: 'FCL_MULTI', container: big, count, cbm, fillPct: Math.round(cbm / (big.usableCbm * count) * 100) };
}
// كود الدولة من نص حساب التاجر (حر) → EG / RU / DEFAULT
function countryCode(str) {
  const s = String(str || '').toLowerCase();
  if (/(مصر|egypt|eg\b)/.test(s)) return 'EG';
  if (/(روسيا|russia|ru\b|россия)/.test(s)) return 'RU';
  return 'DEFAULT';
}
function dealerCountryCode() { return countryCode(wsBuyer().country); }
function lane(code) { return (wsConf().freight?.lanes || {})[code] || (wsConf().freight?.lanes || {}).DEFAULT || {}; }
function countryPolicy(code) { return (wsConf().countryPolicy || {})[code] || (wsConf().countryPolicy || {}).DEFAULT || { incoterms: ['FOB', 'CIF'], customs: false }; }
function incotermDef(c) { return (wsConf().incoterms || {})[c] || {}; }
// شروط الدفع حسب الدولة (مصر: 65/35 · غيرها: كامل مقدّماً)
function paymentTerms(code) {
  const p = wsConf().payment || {};
  return p[code] || p.DEFAULT || { fullUpfront: true };
}
function freightMarkup() { return Number(wsConf().freight?.markupPct) || 0; }
// تكلفة الشحن الخام (دولار) قبل الهامش
function rawFreightUsd(code, plan) {
  const ln = lane(code);
  if (plan.mode === 'LCL') return Math.max((Number(ln.lclPerCbm) || 0) * plan.chargeableCbm, Number(ln.minCharge) || 0);
  if (plan.mode === 'FCL' || plan.mode === 'FCL_MULTI') {
    const per = (ln.fcl || {})[plan.container.code] || 0;
    return per * (plan.count || 1);
  }
  return 0;
}
function freightUsd(code, plan) { return rawFreightUsd(code, plan) * (1 + freightMarkup() / 100); }
// تقدير الجمارك: نسبة جمرك كل منتج (من لوحة التحكم) على قيمته + ضريبة ورسوم الدولة
function customsEstimateUsd(code, items, cifExclDutyUsd) {
  const c = (wsConf().customs || {})[code];
  if (!c) return 0;
  const duty = items.reduce((s, i) => {
    const aed = wsUnitAED(i.p, i.qty);
    const goodsUsd = aed === null ? 0 : (aed / usdRate()) * i.qty;
    return s + goodsUsd * ((Number(i.p.customsPct) || 0) / 100);
  }, 0);
  const vat = cifExclDutyUsd * ((Number(c.vatPct) || 0) / 100);
  return duty + vat + (Number(c.clearanceUsd) || 0);
}
// عرض سعر شحن كامل بالدولار — items=[{p,qty}]
function freightQuote(items, incotermCode, code) {
  const inc = incotermDef(incotermCode);
  const cbm = sumCbm(items), kg = sumWeight(items);
  const plan = planLoad(cbm, kg);
  // قيمة البضاعة بالدولار (أسعار الجملة بالدرهم ÷ سعر الصرف، مع خصم الكمية)
  const goods = items.reduce((s, i) => {
    const aed = wsUnitAED(i.p, i.qty);
    return s + (aed === null ? 0 : (aed / usdRate()) * i.qty);
  }, 0);
  let freight = 0, insurance = 0, customs = 0;
  if (inc.freight) freight = freightUsd(code, plan);
  if (inc.insurance) insurance = (goods + freight) * ((Number(wsConf().freight?.insurancePct) || 0) / 100);
  if (inc.customs && countryPolicy(code).customs) customs = customsEstimateUsd(code, items, goods + freight + insurance);
  return { cbm, kg, plan, goods, freight, insurance, customs, total: goods + freight + insurance + customs, port: lane(code).port || '' };
}
function usdMoney(n) { return '$ ' + new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n); }
function leadBufferPct() { return Number(wsConf().leadBufferPct) || 40; }
// صياغة مدة التوريد: أيام + تقريب بالشهور لو طويلة
function monthsAr(m) {
  const map = { 0.5: 'نص شهر', 1: 'شهر', 1.5: 'شهر ونص', 2: 'شهرين', 2.5: 'شهرين ونص', 3: '3 شهور', 3.5: '3 شهور ونص', 4: '4 شهور', 4.5: '4 شهور ونص', 5: '5 شهور' };
  return map[m] || `${m} شهر`;
}
function fmtLead(min, max) {
  const days = LANG === 'en' ? `${min}–${max} days` : `${min}–${max} يوم`;
  const avg = (min + max) / 2;
  if (avg < 25) return days;
  const months = Math.round(avg / 30 * 2) / 2;
  const m = LANG === 'en' ? `≈ ${months} mo` : `≈ ${monthsAr(months)}`;
  return `${days} (${m})`;
}
// وصف الحمولة الموصى بها بلغة العرض
function loadLabel(plan) {
  if (plan.mode === 'EMPTY') return '';
  if (plan.mode === 'LCL') return t('load_lcl');
  const ctName = LANG === 'en' ? plan.container.nameEn : plan.container.nameAr;
  if (plan.mode === 'FCL') return `${ctName} · ${plan.fillPct}%`;
  return `${plan.count}× ${ctName} · ${plan.fillPct}%`;
}

// 🚚 ملاحظة التوصيل/الوصول اليدوية للقطعة (باللغة الحالية)
function deliveryNote(p) {
  const note = (LANG === 'en' && p.deliveryNoteEn) ? p.deliveryNoteEn : (p.deliveryNote || '');
  return note.trim();
}
function deliveryBadge(p, cls = '') {
  const n = deliveryNote(p);
  if (!isWholesale() || !n) return '';
  return `<div class="delivery-badge ${cls}">🚚 ${esc(n)}</div>`;
}

// 🔓 أسعار الجملة والكتالوج بقوا ظاهرين للكل — 57% من زوار مكتب التجارة كانوا بيقفوا عند التسجيل.
//    التسجيل بقى عند إرسال الطلب بس (الاسم + رقم الواتساب). الدالة متسابة عشان باقي الكود.
function wsLocked() { return false; }
// 🧾 بيانات تاجر الجملة: الحساب المسجّل لو موجود، وإلا اللي كتبه في آخر طلب (اسم + واتساب + دولة)
function wsBuyer() {
  const u = currentUser();
  if (u) return u;
  try { return JSON.parse(localStorage.getItem('ws_guest')) || {}; } catch { return {}; }
}
function saveWsGuest(d) {
  try { localStorage.setItem('ws_guest', JSON.stringify({ ...wsBuyer(), ...d })); } catch {}
}
// كتلة السعر الجاهزة (قديم + حالي) أو "السعر عند الطلب" أو قفل تسجيل الدخول
function priceBlock(p) {
  // ⚠️ span مش <a>: الكارت نفسه لينك، واللينك جوه لينك بيخلّي المتصفح يقسم الكارت لقطع متفرقة
  if (wsLocked()) return `<span class="price price-lock" data-login role="link">🔒 ${t('ws_login_price')}</span>`;
  const d = dispPrice(p);
  if (d === null) return `<span class="price price-req">${t('price_request')}</span>`;
  const old = dispOld(p);
  const showOld = old > (Number(p.price) || 0);
  return `${showOld ? `<span class="old-price">${money(old)}</span>` : ''}<span class="price">${money(d)}</span>`;
}

/* ---------- إعدادات المتجر (من لوحة التحكم) ---------- */
window.SETTINGS = {};

// تغميق لون hex بنسبة معينة (لاشتقاق درجات اللون الأساسي)
function shadeColor(hex, pct) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c * (1 + pct / 100))));
  const r = f((n >> 16) & 255), g = f((n >> 8) & 255), b = f(n & 255);
  return '#' + ((r << 16) | (g << 8) | b).toString(16).padStart(6, '0');
}

/* ---------- 📣 Meta Pixel (فيسبوك/انستجرام) — الـ ID بيتحط من لوحة التحكم ← الإعدادات ---------- */
function initPixel(id) {
  id = String(id || '').trim();
  if (!/^\d{6,20}$/.test(id) || window._pxInit || IS_NATIVE) return;
  window._pxInit = id;
  /* eslint-disable */
  !function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');
  /* eslint-enable */
  fbq('init', id);
  fbq('track', 'PageView');
  (window._pxQueue || []).forEach((a) => (a[2] ? fbq('track', a[0], a[1], { eventID: a[2] }) : fbq('track', a[0], a[1])));
  window._pxQueue = [];
}
/* ---------- 📈 Google Analytics 4 — الـ ID من لوحة التحكم ← الإعدادات ---------- */
function initGA(id) {
  id = String(id || '').trim();
  if (!/^G-[A-Z0-9]{4,15}$/.test(id) || window._gaInit || IS_NATIVE) return;
  window._gaInit = id;
  const sc = document.createElement('script'); sc.async = true; sc.src = 'https://www.googletagmanager.com/gtag/js?id=' + id; document.head.appendChild(sc);
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag('js', new Date()); gtag('config', id);
}
// 💬 كل ضغطة على واتساب بتتسجّل (بنعرف أي صفحة بتجيب عملاء)
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('a[href*="wa.me"], a[href*="whatsapp"]');
  if (a) try { trackEvent('wa_click', { path: location.pathname }); } catch {}
}, true);
function px(ev, data, eventID) {
  try {
    // eventID = نفس رقم الحدث اللي السيرفر بيبعته (Conversions API) → فيسبوك بيشيل التكرار
    if (window.fbq) eventID ? fbq('track', ev, data || {}, { eventID }) : fbq('track', ev, data || {});
    else (window._pxQueue = window._pxQueue || []).push([ev, data || {}, eventID]);
  } catch {}
}
// كوكيز فيسبوك (_fbp / _fbc) — بتتبعت مع الطلب علشان السيرفر يربط الشراء بالإعلان
function fbCookies() {
  const c = (n) => (document.cookie.match('(?:^|; )' + n + '=([^;]*)') || [])[1] || '';
  let fbc = c('_fbc');
  const clid = new URLSearchParams(location.search).get('fbclid');
  if (!fbc && clid) fbc = 'fb.1.' + Date.now() + '.' + clid;
  try { if (fbc) localStorage.setItem('fbc', fbc); else fbc = localStorage.getItem('fbc') || ''; } catch {}
  return { fbp: c('_fbp'), fbc };
}
fbCookies();
function pxCurrency() { return isWholesale() ? (WCUR === 'usd' ? 'USD' : 'AED') : 'EGP'; }

function featureOn(s, key) {
  if (!s || s[key + 'Off'] !== true) return true;
  const until = s[key + 'OffUntil'];
  return Boolean(until && Date.now() > new Date(until + 'T23:59:59+02:00').getTime());
}

function applySettings(s) {
  // 🐛 [FIX]: لازم الاتنين يتحطوا الأول وبعدين نحسب الحالة — قبل كده الحالة كانت بتتحسب مرة من غير العرض
  //    ومرة بيه فتبان «اتغيّرت» والصفحة تعمل ريفريش كل شوية (لوب).
  if (s && 'flash' in s) window.FLASH = s.flash;
  if (s && s.tiers) window.TIERS = s.tiers;
  if (s && ('flash' in s || s.tiers)) { try { applyFestMode(); } catch {} }
  if (s && s.loyalty) window.LOYALTY = s.loyalty; // ⭐ إعدادات النقاط والترحيب (للعرض)
  if (!s || typeof s !== 'object') return;
  window.SETTINGS = s;
  if (s.metaPixel) initPixel(s.metaPixel);
  if (s.gaId) initGA(s.gaId);
  // 🐛 [FIX]: لون المتجر من اللوحة كان بيتحط inline على :root فبيغطي ذهبي سكين الجملة (الأسعار والزراير
  //    بقت أزرق غامق على خلفية سودا ومش مقروءة) — سكين الجملة له هويته الثابتة، فاللون للقطاعي بس.
  // #2f33bf = اللون القديم الافتراضي → نسيب ألوان التصميم الجديد. أي لون تاني يختاره الأدمن بيتطبّق.
  if (s.accent && /^#[0-9a-fA-F]{6}$/.test(s.accent) && s.accent.toLowerCase() !== '#2f33bf' && !isWholesale()) {
    const root = document.documentElement.style;
    root.setProperty('--accent', s.accent);
    root.setProperty('--accent-dark', shadeColor(s.accent, -14));
    root.setProperty('--accent-deep', shadeColor(s.accent, -28));
  }
  if (s.storeName) SITE.name = s.storeName;
  if (s.whatsapp) SITE.whatsapp = s.whatsapp;
  if ('waUpdates' in s) { SITE.waUpdates = s.waUpdates === true; document.querySelectorAll('[data-wa-updates]').forEach((x) => { x.hidden = !SITE.waUpdates; }); }
  if (s.phoneDisplay) SITE.phoneDisplay = s.phoneDisplay;
  if (s.instapay) SITE.instapay = s.instapay;
  if (s.wallet) SITE.wallet = s.wallet;
  SITE.instapayPct = s.instapayPct === undefined || s.instapayPct === '' ? 1 : Math.max(0, Number(s.instapayPct) || 0);
  SITE.returnDays = Number(s.returnDays) > 0 && Number(s.returnDays) <= 90 ? Math.round(Number(s.returnDays)) : 14;
  SITE.cardFeePct = s.cardFeePct === undefined || s.cardFeePct === '' || s.cardFeePct === null ? 2.5 : Math.min(10, Math.max(0, Number(s.cardFeePct) || 0));
  if (/^https:\/\//.test(s.instapayLink || '')) SITE.instapayLink = s.instapayLink;
  SITE.deposit = SITE.deposit || {};
  if (s.depositPct !== undefined && s.depositPct !== '') SITE.deposit.pct = Number(s.depositPct);
  if (s.depositMin !== undefined && s.depositMin !== '') SITE.deposit.min = Number(s.depositMin);
  if (s.freeShippingOver !== undefined && s.freeShippingOver !== '') {
    SITE.freeShippingOver = Number(s.freeShippingOver) || 0;
  }
  // 🔀 مفاتيح مؤقتة من الأدمن: إيقاف الشحن المجاني / العربون (ولو فيه تاريخ رجوع، بيرجع تلقائي بعده)
  if (!featureOn(s, 'freeShip')) SITE.freeShippingOver = 0;
  SITE.depositOff = !featureOn(s, 'deposit');
  document.documentElement.classList.toggle('no-deposit', SITE.depositOff);
}

// نطبق نسخة متخزنة فوراً (من غير وميض)، وبعدين نحدّث من السيرفر
try { applySettings(JSON.parse(localStorage.getItem('site_settings'))); } catch {}
window.SETTINGS_READY = fetch(API + '/settings')
  .then((r) => { const age = Number(r.headers.get('age')) || 0; return r.json().then((s) => { if (s && s.serverNow && age > 0) s.serverNow += age * 1000; return s; }); })
  .then((s) => {
    localStorage.setItem('site_settings', JSON.stringify(s));
    // ⏱️ فرق ساعة الجهاز عن السيرفر (النسخة ممكن تكون من الكاش — اتصحّحت بهيدر Age فوق)
    if (s && s.serverNow) window.CLOCK_SKEW = s.serverNow - Date.now();
    applySettings(s);
    if (window._layoutRendered) renderLayout(window._active || '');
  })
  .catch(() => {});

/* ---------- API ---------- */
async function api(path, options = {}) {
  // ⚠️ الـ headers لازم تتدمج بعد ...options — غير كده أي طلب فيه توكن كان بيفقد Content-Type: application/json
  const res = await fetch(API + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || (LANG === 'en' ? 'Something went wrong, try again' : 'حصل خطأ، حاول تاني'));
    err.status = res.status;
    throw err;
  }
  return data;
}

/* ---------- 📈 تتبّع (تحليلات مجمّعة — بدون أي بيانات شخصية) ---------- */
function anonId() {
  try {
    let v = localStorage.getItem('an_vid');
    if (!v) { v = (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12)); localStorage.setItem('an_vid', v); }
    return v;
  } catch { return 'nostore-' + Math.random().toString(36).slice(2, 12); }
}
// 🧭 معرّف الزيارة (الجلسة): بيتجدد بعد 30 دقيقة خمول — عشان نشوف رحلة كل زائر صفحة بصفحة
function sessId() {
  try {
    // ⚠️ ليه توقيت خاص بيه (an_sid_t) بيتحدّث مع كل حدث — قبل كده أي بحث قبل تسجيل الصفحة كان بيعمل "زيارة" جديدة فاضية
    const now = Date.now(), last = Number(sessionStorage.getItem('an_sid_t') || 0);
    let s = sessionStorage.getItem('an_sid');
    if (!s || (last && now - last > 30 * 60 * 1000)) { s = 's' + now.toString(36) + Math.random().toString(36).slice(2, 8); sessionStorage.setItem('an_sid', s); }
    sessionStorage.setItem('an_sid_t', String(now));
    return s;
  } catch { return 'nos'; }
}
// ⏱️ الوقت الفعلي على الصفحة (بنحسب بس وهي ظاهرة قدامه) — بيتبعت لما يقفل/يسيب الصفحة
let _pgStart = Date.now(), _pgVisible = 0, _pgSent = false;
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') { _pgVisible += Date.now() - _pgStart; sendLeave(); }
  else { _pgStart = Date.now(); _pgSent = false; }
});
window.addEventListener('pagehide', () => { if (document.visibilityState !== 'hidden') _pgVisible += Date.now() - _pgStart; sendLeave(); });
function sendLeave() {
  if (_pgSent || /admin/.test(location.pathname)) return;
  _pgSent = true;
  track('leave', { path: location.pathname, dur: Math.min(3600, Math.round(_pgVisible / 1000)), scroll: Math.round(Math.min(1, (scrollY + innerHeight) / Math.max(1, document.documentElement.scrollHeight)) * 100) });
}
// 🔥 نشاط تاجر الجملة المسجّل بيتربط بحسابه — عشان لوحة التحكم تفرز الجاد من اللي بيجمع أسعار
function traderTag() {
  try { const u = currentUser(); return u && u.account === 'wholesale' && userToken() ? { tk: userToken() } : {}; } catch { return {}; }
}
const IS_BOT = /bot|crawl|spider|slurp|headless|lighthouse|facebookexternalhit|meta-external/i.test(navigator.userAgent || '');
function track(type, data = {}) {
  if (IS_BOT) return; // 🤖 بوت إعلانات Meta وغيره: مفيش داعي نشغّل السيرفر
  try {
    if (localStorage.getItem('admin_token')) return; // زيارات صاحب المتجر مش بتتحسب
  } catch {}
  // الخروج من الصفحة: sendBeacon بيوصل حتى والصفحة بتتقفل
  if (type === 'leave' && navigator.sendBeacon) {
    try { navigator.sendBeacon(API + '/track', new Blob([JSON.stringify({ t: type, vid: anonId(), sid: sessId(), br: isWholesale() ? 'ae' : 'eg', ...traderTag(), ...data })], { type: 'application/json' })); return; } catch {}
  }
  try {
    fetch(API + '/track', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ t: type, vid: anonId(), sid: sessId(), br: isWholesale() ? 'ae' : 'eg', ...traderTag(), ...data }), keepalive: true,
    }).catch(() => {});
  } catch {}
}
function trackPageview(extra = {}) {
  let nv = false, ns = false;
  try { if (!localStorage.getItem('visited')) { localStorage.setItem('visited', '1'); nv = true; } } catch {}
  // جلسة جديدة لو أول صفحة في التاب أو بعد 30 دقيقة خمول
  try {
    const last = Number(sessionStorage.getItem('an_last') || 0);
    if (!last || Date.now() - last > 30 * 60 * 1000) ns = true;
    sessionStorage.setItem('an_last', String(Date.now()));
  } catch { ns = true; }
  const utm = new URLSearchParams(location.search).get('utm_source') || '';
  track('view', { path: location.pathname, q: location.search.slice(0, 80), nv, ns, ref: ns ? document.referrer : '', utm: ns ? utm : '', locked: wsLocked() ? 1 : 0, cart: Object.keys(getCart()).length, ...extra });
}
// 🛍️ أرقام القطع لازم تروح مع الشراء علشان إعلانات الكتالوج تعرف إيه اللي اتباع
const pxIds = (ids) => (ids && ids.length ? { content_ids: ids, content_type: 'product' } : {});
function trackEvent(ev, extra = {}) {
  const { ids, ...rest } = extra;
  track('event', { ev, ...rest });
  // 📣 نفس الأحداث بتروح لفيسبوك بالأسماء القياسية (للإعلانات والـ Retargeting)
  // begin_checkout = أول ما يبدأ يكتب بياناته في فورم السلة → InitiateCheckout
  // checkout = ضغط «تأكيد الطلب» → AddPaymentInfo · order_placed = الطلب اتسجّل → Purchase
  const map = { add_cart: 'AddToCart', begin_checkout: 'InitiateCheckout', checkout: 'AddPaymentInfo', ws_order: 'Lead', container_request: 'Lead', part_request: 'Lead', savings_lead: 'Lead' };
  if (ev === 'order_placed') px('Purchase', { value: Number(extra.val) || 0, currency: 'EGP', order_id: extra.ord, ...pxIds(extra.ids) }, extra.ord);
  else if (ev === 'begin_checkout') px('InitiateCheckout', { value: Number(extra.val) || 0, currency: extra.cur || 'EGP', num_items: Number(extra.n) || 0, ...pxIds(extra.ids) });
  else if (map[ev]) px(map[ev], extra.pid ? { content_ids: [extra.pid], content_type: 'product' } : {});
  else if (ev === 'wa_click') px('Contact', {});
  try { if (window.gtag) gtag('event', ev === 'order_placed' ? 'purchase' : ev, ev === 'order_placed' ? { value: Number(extra.val) || 0, currency: 'EGP', transaction_id: extra.ord } : {}); } catch {}
}
// 🔎 تسجيل البحث (مرة واحدة لكل كلمة في الجلسة) — n=0 يعني مالقاش حاجة متاحة في المخزون
// بنستنى العميل يخلّص كتابة (ثانية ونص من غير كتابة) — عشان مانسجّلش "طقم فوانيس خ" و"خا" و"خلف" كل واحدة لوحدها
let _searchTimer = null, _searchPending = null;
function flushSearch() {
  clearTimeout(_searchTimer);
  const x = _searchPending; _searchPending = null;
  if (!x) return;
  try { if (sessionStorage.getItem('an_lastq') === x.q) return; sessionStorage.setItem('an_lastq', x.q); } catch {}
  trackEvent('search', x);
}
function trackSearch(q, n) {
  q = String(q || '').trim().toLowerCase();
  if (q.length < 3) return;
  _searchPending = { q, n };
  clearTimeout(_searchTimer);
  _searchTimer = setTimeout(flushSearch, 1500);
}
window.addEventListener('pagehide', flushSearch);
// زيارة الصفحة تلقائياً (ما عدا لوحة التحكم، أو الصفحات اللي بتسجّل بنفسها زي المنتج)
document.addEventListener('DOMContentLoaded', () => {
  if (window.SKIP_AUTOVIEW || /admin/.test(location.pathname)) return;
  trackPageview();
});
// 🔒 "سجّل دخول لرؤية السعر" جوه الكارت: يودّي لصفحة الحساب بدل صفحة المنتج
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-login]');
  if (!el) return;
  e.preventDefault(); e.stopPropagation();
  location.href = '/account.html?mode=register&next=' + encodeURIComponent(location.pathname + location.search);
}, true);
// تتبّع نقرات واتساب
document.addEventListener('click', (e) => {
  if (e.target.closest('a[href^="https://wa.me"]')) trackEvent('whatsapp');
}, true);

/* ---------- حساب العميل ---------- */
function currentUser() {
  try { return JSON.parse(localStorage.getItem('user')) || null; }
  catch { return null; }
}
function userToken() { return localStorage.getItem('user_token') || ''; }
function setSession(token, user) {
  localStorage.setItem('user_token', token);
  localStorage.setItem('user', JSON.stringify(user));
}
function clearSession() {
  localStorage.removeItem('user_token');
  localStorage.removeItem('user');
}
function userHeaders() {
  return userToken() ? { Authorization: 'Bearer ' + userToken() } : {};
}

/* ---------- 🤝 رابط الدعوة (?ref=CODE) — بنحفظه لحد ما الزائر يسجّل ---------- */
try {
  const rf = new URLSearchParams(location.search).get('ref');
  if (rf && /^[A-Z0-9]{3,16}$/i.test(rf)) localStorage.setItem('ref', rf.toUpperCase());
} catch {}

/* ---------- السلة (localStorage) ---------- */
// 🛒 سلة منفصلة لكل فرع: 'cart' للقطاعي (مصر) و 'cart_ws' للجملة (الإمارات)
function cartKey(ws = isWholesale()) { return ws ? 'cart_ws' : 'cart'; }
function getCart(ws) {
  try { return JSON.parse(localStorage.getItem(cartKey(ws))) || {}; }
  catch { return {}; }
}
function setCart(cart, ws) {
  localStorage.setItem(cartKey(ws), JSON.stringify(cart));
  updateCartBadge();
}
function addToCart(id, qty = 1) {
  const cart = getCart();
  cart[id] = (cart[id] || 0) + qty;
  setCart(cart);
  toast(t('toast_added'), { href: '/cart.html', label: LANG === 'en' ? 'Checkout →' : 'كمّل الطلب ←' });
  trackEvent('add_cart', { pid: id });
  // 🔒 وقت المهرجان: نحجز القطعة باسم العميل كام دقيقة
  let held = null;
  if (flashLiveNow() && FLASH.boost && FLASH.boost.reserveMin) {
    held = api('/flash', { method: 'POST', body: JSON.stringify({ action: 'reserve', id, qty: cart[id], sid: fxSid() }) })
      .then((r) => { if (r && r.until) { const h = fxHolds(); h[id] = r.until; try { localStorage.setItem('fx_holds', JSON.stringify(h)); } catch {} } return r; }).catch(() => null);
  }
  const ask = () => { if (!window._fxBuyNow) setTimeout(waAskSheet, 900); };
  if (!window._fxBuyNow && dealSiteLive() && boostOn('nudge')) return cartNudge(id, held, ask);
  // 📲 أول ما يحط حاجة في السلة: نطلب رقم الواتساب (مرة واحدة) — عشان لو ما كمّلش نقدر نكلّمه
  //    (قبل كده الرقم كان بيتاخد بس لو وصل لفورم الدفع، فاللي بيمشي من السلة مكانش بيسيب أي وسيلة تواصل)
  ask();
}

/* ==================== 📲 رقم الواتساب بعد «أضف للسلة» ==================== */
function savedPhone() { try { return localStorage.getItem('fx_phone') || ''; } catch { return ''; } }
function normEgPhone(v) {
  return String(v || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/^\+?20(?=1)/, '0').replace(/[^\d]/g, '');
}
// بنبعت السلة الحالية مع الرقم → بتظهر في «السلات المتروكة» في لوحة التحكم (السيرفر بيكمّل أسماء وأسعار القطع)
function saveCartPhone(phone, name) {
  const items = Object.entries(getCart()).map(([id, qty]) => ({ id, qty }));
  if (!items.length || !/^01[0125]\d{8}$/.test(phone)) return Promise.resolve();
  return api('/carts', { method: 'POST', headers: userHeaders(), body: JSON.stringify({ br: 'eg', phone, name: name || '', items, vid: anonId(), src: 'atc' }) }).catch(() => {});
}
function waAskSheet() {
  if (isWholesale() || userToken() || savedPhone() || /cart\.html|admin/.test(location.pathname) || !Object.keys(getCart()).length) return;
  try { if (sessionStorage.getItem('fx_wa_ask')) return; sessionStorage.setItem('fx_wa_ask', '1'); } catch {}
  if (document.querySelector('.wa-ask')) return;
  const en = LANG === 'en';
  const el = document.createElement('div');
  el.className = 'wa-ask';
  el.setAttribute('role', 'dialog');
  el.innerHTML = `<button type="button" class="wa-ask-x" aria-label="${en ? 'Close' : 'اقفل'}">✕</button>
    <b>📲 ${en ? 'Leave your WhatsApp number' : 'سيب رقم الواتساب بتاعك'}</b>
    <small>${en ? 'If anything stops you while ordering, we message you and finish it together.' : 'لو وقفت في أي خطوة وانت بتطلب، نكلّمك واتساب ونكمّل معاك الطلب.'}</small>
    <form class="wa-ask-f"><input type="tel" inputmode="numeric" dir="ltr" autocomplete="tel" placeholder="01xxxxxxxxx" aria-label="${en ? 'WhatsApp number' : 'رقم الواتساب'}">
    <button type="submit" class="btn btn-green btn-sm">${en ? 'Save' : 'احفظ'}</button></form>
    <small class="wa-ask-err" hidden></small>
    <small class="wa-ask-note">${en ? 'We save it with your cart only to help you order.' : 'بنحفظه مع سلتك بس، عشان نساعدك تكمّل طلبك.'}</small>`;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('on'));
  const close = () => { el.classList.remove('on'); setTimeout(() => el.remove(), 250); };
  el.querySelector('.wa-ask-x').onclick = () => { track('event', { ev: 'wa_ask_skip' }); close(); };
  el.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const inp = el.querySelector('input'), err = el.querySelector('.wa-ask-err');
    const ph = normEgPhone(inp.value);
    inp.value = ph;
    if (!/^01[0125]\d{8}$/.test(ph)) {
      err.hidden = false;
      err.textContent = en ? '11 digits starting with 010, 011, 012 or 015' : 'الرقم ١١ رقم ويبدأ بـ 010 أو 011 أو 012 أو 015';
      inp.focus();
      return;
    }
    try { localStorage.setItem('fx_phone', ph); } catch {}
    saveCartPhone(ph);
    track('event', { ev: 'wa_capture' });
    el.innerHTML = `<b>✅ ${en ? 'Saved — thanks!' : 'اتحفظ، شكراً!'}</b><a class="btn btn-sm" href="/cart.html#checkout">${en ? 'Complete my order' : 'كمّل طلبي'} ←</a>`;
    setTimeout(close, 4000);
  };
}
function removeFromCart(id) {
  const cart = getCart();
  delete cart[id];
  setCart(cart);
  const pc = getPartChoices();
  if (pc[id]) { delete pc[id]; try { localStorage.setItem('cartPart', JSON.stringify(pc)); } catch {} }
  setPosChoice(id, '');
}
/* ↔️ مكان التركيب اللي العميل اختاره (يمين/شمال/أمامي/خلفي...) */
const POSITIONS = [
  ['right', 'يمين', 'Right'], ['left', 'شمال', 'Left'], ['front', 'أمامي', 'Front'], ['rear', 'خلفي', 'Rear'],
  ['front-right', 'أمامي يمين', 'Front right'], ['front-left', 'أمامي شمال', 'Front left'],
  ['rear-right', 'خلفي يمين', 'Rear right'], ['rear-left', 'خلفي شمال', 'Rear left'],
];
function posLabel(k) { const r = POSITIONS.find((x) => x[0] === k); return r ? (LANG === 'en' ? r[2] : r[1]) : String(k || ''); }
function getPosChoices() {
  try { return JSON.parse(localStorage.getItem('cartPos')) || {}; }
  catch { return {}; }
}
// الاختيار بيتخزّن كـ {مكان: كمية} — العميل يقدر ياخد يمين وشمال مع بعض
function getPosMap(id) {
  const v = getPosChoices()[id];
  if (!v) return {};
  if (typeof v === 'string') return { [v]: getCart()[id] || 1 }; // تخزين قديم
  return v;
}
function setPosChoice(id, map) {
  const pc = getPosChoices();
  if (map && typeof map === 'object' && Object.keys(map).length) pc[id] = map;
  else if (typeof map === 'string' && map) pc[id] = { [map]: getCart()[id] || 1 };
  else delete pc[id];
  try { localStorage.setItem('cartPos', JSON.stringify(pc)); } catch {}
}
// مخزون جهة معيّنة: رقم، أو null لو المنتج مخزونه واحد لكل الجهات
function sideStock(p, k) {
  const ps = p && p.positionStock;
  if (!ps || typeof ps !== 'object' || !Object.keys(ps).length) return null;
  return Math.max(0, Number(ps[k]) || 0);
}
// 🎁 صندوق «سجّل واكسب» — بيظهر للزائر قبل ما يشتري، وللعميل يوريه هيكسب كام
function earnBox(value, where) {
  const ly = window.LOYALTY || { earnPct: 2, welcomePct: 10, welcomeMax: 50 };
  if (isWholesale() || !value || value <= 0) return '';
  const pts = Math.floor(value * (ly.earnPct || 0) / 100);
  const wel = ly.welcomePct ? Math.min(Math.floor(value * ly.welcomePct / 100), ly.welcomeMax || Infinity) : 0;
  const en = LANG === 'en';
  const next = encodeURIComponent(location.pathname + location.search);
  if (!userToken()) {
    return `<div class="earn-box guest">
      <div class="eb-ic">🎁</div>
      <div class="eb-body">
        <b>${pts ? (en ? `Sign up to earn <b>${pts} points</b> (${money(pts)}) when you buy this` : `سجّل علشان تكسب <b>${pts} نقطة</b> (= ${money(pts)}) لما تشتري ${where || 'القطعة دي'}`) : (en ? 'Members pay less' : 'الأعضاء بيدفعوا أقل')}</b>
        <ul>
          ${wel ? `<li>${en ? `<b>${ly.welcomePct}% off</b> your first order (up to ${money(ly.welcomeMax)}) — save <b>${money(wel)}</b> here` : `<b>خصم ${ly.welcomePct}%</b> على أول طلب (لحد ${money(ly.welcomeMax)}) — يعني توفّر <b>${money(wel)}</b> هنا`}</li>` : ''}
          ${pts ? `<li>${en ? `Points = cash off your next order` : `النقاط بتتخصم كاش من طلبك الجاي — من غير تسجيل مفيش نقاط`}</li>` : ''}
        </ul>
        <a class="btn btn-sm" href="/account.html?mode=register&next=${next}">${en ? 'Join free in 30 seconds' : 'سجّل ببلاش في 30 ثانية'} ←</a>
        <small>${en ? 'Sign up with your email to unlock the welcome discount' : 'سجّل بإيميلك علشان يتفعّل خصم الترحيب'}</small>
      </div></div>`;
  }
  return pts ? `<div class="earn-box slim"><div class="eb-ic">⭐</div><div class="eb-body"><span>${en ? `You'll earn <b>${pts} points</b> (${money(pts)}) on this ${where || 'item'}` : `هتكسب <b>${pts} نقطة</b> (${money(pts)}) لما تشتري ${where || 'القطعة دي'}`}</span></div></div>` : '';
}
/* ==================== ⚡ الفلاش سيل: وضع المهرجان على كل الموقع ==================== */
function nowSrv() { return Date.now() + (window.CLOCK_SKEW || 0); }
function flashLiveNow() {
  const f = window.FLASH;
  if (!f || !f.active || isWholesale()) return false;
  const s = Date.parse(f.startsAt || 0) || 0, e = Date.parse(f.endsAt || 0) || 0;
  const n = nowSrv();
  return n >= s && (!e || n <= e);
}
function flashUpcoming() {
  const f = window.FLASH;
  return Boolean(f && f.active && !isWholesale() && Date.parse(f.startsAt || 0) > nowSrv());
}
function cdText(ms) {
  ms = Math.max(0, ms);
  const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3);
  const p2 = (x) => String(x).padStart(2, '0');
  return (h ? p2(h) + ':' : '') + p2(m) + ':' + p2(s);
}
function flashScopeText() {
  const f = window.FLASH || {}; const en = LANG === 'en'; const parts = [];
  const CN = { used: ['المستعمل الوارد', 'used imports'], new: ['القطع الجديدة', 'new parts'], acc: ['الاكسسوارات', 'accessories'] };
  if (f.conditions && f.conditions.length && f.conditions.length < 3) parts.push(f.conditions.filter((c) => CN[c]).map((c) => CN[c][en ? 1 : 0]).join(en ? ' & ' : ' و'));
  if (f.categories && f.categories.length) parts.push(f.categories.join(en ? ', ' : '، '));
  if (f.brands && f.brands.length) parts.push(f.brands.join(' / '));
  return parts.length ? parts.join(' · ') : (en ? 'everything' : 'كل القطع');
}
// 🎯 حالة «اختار عرضك» على مستوى الموقع: live / soon / off
function tierEnd() {
  const T = window.TIERS || {};
  const ends = [T.discCond && !T.discCond.off && (T.discCond.endsAt || T.endsAt), T.cashCond && !T.cashCond.off && (T.cashCond.endsAt || T.endsAt)].filter(Boolean).map(Date.parse).filter(Boolean);
  return ends.length ? Math.max(...ends) : (Date.parse(T.endsAt || '') || 0);
}
function tierState() {
  const T = window.TIERS;
  if (!T || !T.active || isWholesale() || !(T.levels || []).length) return 'off';
  const n = nowSrv(), s = Date.parse(T.startsAt || '') || 0, e = tierEnd();
  if (n < s) return 'soon';
  return !e || n <= e ? 'live' : 'off';
}
function tierMax() {
  const L = (window.TIERS || {}).levels || [], T = window.TIERS || {};
  return { disc: T.discCond && T.discCond.off ? 0 : Math.max(0, ...L.map((l) => l.disc)), cash: T.cashCond && T.cashCond.off ? 0 : Math.max(0, ...L.map((l) => l.cash)) };
}
function tierHeadline(en) {
  const m = tierMax();
  return [m.disc ? (en ? `up to ${m.disc}% off` : `خصم لحد ${m.disc}%`) : '', m.cash ? (en ? `up to ${m.cash}% cashback` : `كاش باك لحد ${m.cash}%`) : ''].filter(Boolean).join(en ? ' or ' : ' أو ');
}
// 🎯 «اختار عرضك»: القطعة عليها خصم فوري أو كاش باك أكبر — العميل يختار في السلة
function tierTag(p) {
  if (p.tierSoon) { const o = p.tierSoon, en = LANG === 'en'; return `<span class="discount-tag tier-tag soon">⏳ ${o.disc ? `-${o.disc}%` : ''}${o.disc && o.cash ? ` <i>${en ? 'or' : 'أو'}</i> ` : ''}${o.cash ? `${o.cash}% ${en ? 'back' : 'كاش'}` : ''} ${en ? 'soon' : 'قريب'}</span>`; }
  const o = p.tier; if (!o) return '';
  const en = LANG === 'en';
  return `<span class="discount-tag tier-tag">${o.disc ? `-${o.disc}%` : ''}${o.disc && o.cash ? ` <i>${en ? 'or' : 'أو'}</i> ` : ''}${o.cash ? `${o.cash}% ${en ? 'back' : 'كاش'}` : ''}</span>`;
}
function tierLine(p) {
  const o = p.tier || p.tierSoon; if (!o) return '';
  const en = LANG === 'en';
  return `<div class="tier-line">${o.disc ? `<span class="tl-d">🟠 ${en ? 'Pay' : 'ادفع'} <b>${money(o.discPrice)}</b></span>` : ''}${o.cash ? `<span class="tl-c">🔵 ${en ? `or pay ${money(p.price)} & get` : `أو ادفع ${money(p.price)} وخد`} <b>${money(o.cashAmt)}</b> ${en ? 'credit' : 'رصيد'}</span>${tierNet(p, o)}` : ''}</div>`;
}
// ⚡ «كأنها عليك بـ» = السعر − الرصيد اللي هيرجعلك — دايماً معاها نجمة ولينك للشروط
function tierNet(p, o) {
  // span مش <a>: الكارت كله لينك، ولينك جوه لينك بيكسر شكل الكروت
  if (!o || !o.cash || !o.cashAmt) return '';
  const en = LANG === 'en';
  return `<span class="tl-net" role="link" onclick="event.preventDefault();event.stopPropagation();location.href='/sale.html#cash-how'">⚡ ${en ? 'Feels like' : 'كأنها عليك بـ'} <b>${money(p.price - o.cashAmt)}</b><sup>*</sup></span>`;
}
// 💡 شرح الكاش باك بمثال بالأرقام + الشروط واضحة (صفحة العرض)
function tierCashExplain() {
  const T = window.TIERS || {}, en = LANG === 'en', m = tierMax();
  if (!m.cash) return '';
  const X = 10000, back = Math.round(X * m.cash / 100), split = T.cashSplit || 3, mult = T.cashMult || 2, per = Math.ceil(back / split), need = per * mult;
  return `<div class="cash-explain" id="cash-how">
    <div class="ce-h">💡 ${en ? `How ${m.cash}% cashback makes it feel like ${money(X - back)}` : `إزاي الكاش باك ${m.cash}% بيخلّي القطعة كأنها بـ ${money(X - back)}`}</div>
    <div class="ce-steps">
      <div><span>1</span><b>${en ? `Buy for ${money(X)}` : `اشتري بـ ${money(X)}`}</b><small>${en ? 'any deal part' : 'أي قطعة من العرض'}</small></div>
      <i>←</i>
      <div><span>2</span><b>${en ? `Get ${money(back)} back` : `يرجعلك ${money(back)}`}</b><small>${en ? 'credit, once delivered' : 'رصيد أول ما الطلب يوصلك'}</small></div>
      <i>←</i>
      <div><span>3</span><b>${en ? `Spend it over ${split} orders` : `اصرفه على ${split} طلبات`}</b><small>${en ? `up to ${money(per)} off each` : `لحد ${money(per)} خصم كل مرة`}</small></div>
      <i>=</i>
      <div class="ce-res"><span>⚡</span><b>${en ? `Feels like ${money(X - back)}` : `كأنها عليك بـ ${money(X - back)}`}</b><small>${en ? `instead of ${money(X)}` : `بدل ${money(X)}`}</small></div>
    </div>
    <div class="ce-terms">* ${en
      ? `Credit is used over ${split} future orders — each order must be at least ${mult}× the credit used (e.g. ${money(per)} off an order of ${money(need)}+)— <b>spent on imported (used) parts only</b>. Valid ${T.cashDays || 90} days.`
      : `الرصيد بيتصرف على ${split} طلبات جاية — كل طلب لازم يبقى ${mult === 2 ? 'ضعف' : mult + '×'} المبلغ اللي بتصرفه على الأقل (مثلاً ${money(per)} خصم على طلب بـ ${money(need)} أو أكتر)— <b>وبيتصرف على قطع الاستيراد (المستعمل الوارد) بس</b>. صالح ${T.cashDays || 90} يوم.`}</div>
  </div>`;
}
// 🛡️ وعد الضمان بأرقام واضحة (من إعدادات العرض)
function tierPromise(short) {
  const T = window.TIERS || {}, en = LANG === 'en', h = T.refundHours || 24, d = T.fitDays;
  if (short) return en ? `Wrong part or any issue? Full refund within ${h}h, same way you paid.` : `لو القطعة مش هي أو فيها أي مشكلة — فلوسك بترجع خلال ${h} ساعة بنفس طريقة الدفع.`;
  return `<div class="tier-promise"><span>🛡️ ${en ? `Refund within <b>${h}h</b> if it's wrong` : `فلوسك بترجع خلال <b>${h} ساعة</b> لو القطعة مش هي`}</span>${d ? `<span>🔧 ${en ? `<b>${d}-day</b> fitting guarantee` : `ضمان تركيب <b>${d} يوم</b>`}</span>` : ''}<span>🔒 ${en ? 'Pay only after we confirm' : 'بتدفع بعد ما نأكدلك'}</span></div>`;
}
// 🔎 اتأكد إنها تركب (رقم الشاسيه) + 📸 صوّرهالي — بيطمّن العميل قبل ما يدفع
function fitCheckBox(p) {
  const en = LANG === 'en';
  let vin = ''; try { vin = localStorage.getItem('my_vin') || ''; } catch {}
  return `<div class="fit-box" data-fit-name="${esc(pname(p))}" data-fit-oem="${esc(p.oem || '')}" data-fit-url="${esc(location.origin + productUrl(p))}">
    <div class="fx-h">🔎 ${en ? 'Make sure it fits your car' : 'اتأكد إنها تركب على عربيتك'}</div>
    <div class="fx-row"><input id="vin-in" dir="ltr" maxlength="17" autocomplete="off" placeholder="${en ? 'VIN — 17 characters' : 'رقم الشاسيه (VIN) — 17 حرف'}" value="${esc(vin)}"><button type="button" class="btn btn-sm" id="vin-go">${en ? 'Check' : 'أكّدلي'}</button></div>
    <small>${en ? 'On your car licence or under the windshield — we reply on WhatsApp in minutes' : 'هتلاقيه في رخصة العربية أو تحت الزجاج الأمامي — بنرد عليك واتساب في دقايق'}</small>
    <button type="button" class="fx-photo" id="photo-ask">📸 ${en ? 'Send me real photos of this exact piece first' : 'صوّرهالي الأول — عاوز أشوف القطعة نفسها'}</button>
  </div>`;
}
document.addEventListener('click', (e) => {
  const box = e.target.closest('.fit-box'); if (!box) return;
  const en = LANG === 'en', nm = box.dataset.fitName, oem = box.dataset.fitOem, url = box.dataset.fitUrl;
  if (e.target.closest('#vin-go')) {
    const inp = box.querySelector('#vin-in'), v = inp.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (v.length < 7) { inp.focus(); return toast(en ? 'Enter your VIN (at least the last 7 characters)' : 'اكتب رقم الشاسيه (على الأقل آخر 7 حروف)'); }
    try { localStorage.setItem('my_vin', v); } catch {}
    try { trackEvent('fit_check', { p: nm }); } catch {}
    window.open(waLink((en ? 'Does this part fit my car? 🔎\n' : 'القطعة دي تركب على عربيتي؟ 🔎\n') + nm + (oem ? ' — ' + oem : '') + '\nVIN: ' + v + '\n' + url), '_blank');
  }
  if (e.target.closest('#photo-ask')) {
    try { trackEvent('photo_ask', { p: nm }); } catch {}
    window.open(waLink((en ? 'Can you send me real photos/video of this exact piece? 📸\n' : 'ممكن تصوّرلي القطعة دي نفسها (صور أو فيديو) قبل ما أطلب؟ 📸\n') + nm + (oem ? ' — ' + oem : '') + '\n' + url), '_blank');
  }
});
// 📋 شروط اختيار (خصم/كاش باك) بكلام بسيط للعميل
function tierCondText(c) {
  if (!c) return '';
  const en = LANG === 'en', P = { card: en ? 'Card' : 'فيزا', instapay: en ? 'InstaPay' : 'انستاباي', wallet: en ? 'e-wallet' : 'محفظة', deposit: en ? 'deposit' : 'عربون', cod: en ? 'COD' : 'عند الاستلام' };
  const out = [];
  if (c.minTotal) out.push(en ? `orders over ${money(c.minTotal)}` : `لطلب فوق ${money(c.minTotal)}`);
  if (c.cond) out.push(c.cond === 'used' ? (en ? 'imported parts' : 'قطع الاستيراد') : (en ? 'new parts' : 'القطع الجديدة'));
  if (c.pays && c.pays.length) out.push(c.pays.map((x) => P[x]).join(en ? ' / ' : ' أو ') + (en ? ' only' : ' بس'));
  if (c.login) out.push(en ? 'members only' : 'للمسجلين');
  if (c.first) out.push(en ? 'first order only' : 'لأول طلب');
  return out.join(' · ');
}
// الاختيار ده لسه شغّال للقطعة؟ (بيراعي معاد نهاية الخصم/الكاش باك)
function tierOptOk(p, k) {
  const o = p && p.tier; if (!o || !(k === 'disc' ? o.disc : o.cash)) return false;
  const e = k === 'disc' ? o.discEndsAt : o.cashEndsAt;
  return !e || Date.parse(e) > nowSrv();
}
function tierHowTo() {
  const T = window.TIERS || {};
  const en = LANG === 'en';
  const split = T.cashSplit || 3, mult = T.cashMult || 2, days = T.cashDays || 90;
  return `<div class="tier-how">${en
    ? `💡 You choose at checkout: <b>instant discount</b> now, or <b>bigger cashback</b> credit you spend on your next ${split} orders (each order ≥ ${mult}× the credit used, on imported parts only) — valid ${days} days.`
    : `💡 انت اللي بتختار في السلة: <b>خصم فوري</b> دلوقتي، أو <b>كاش باك أكبر</b> رصيد تصرفه على ${split} طلبات جاية (على قطع الاستيراد بس، وكل طلب ≥ ${mult === 2 ? 'ضعف' : mult + '×'} المبلغ اللي بتصرفه) — صالح ${days} يوم.`}</div>`;
}
function isCashFest() { return Boolean(window.FLASH && FLASH.mode === 'cashback'); }
function cashFestLine(en) {
  const f = window.FLASH || {};
  return en ? `Buy anything — get ${f.pct}% back as credit` : `اشتري بأي مبلغ وخد ${f.pct}% منه رصيد كاش باك`;
}
// 💡 إزاي بتاخد الكاش باك — ٣ خطوات واضحة قبل الشرا
function cashHowTo() {
  if (!isCashFest() || !(flashLiveNow() || flashUpcoming())) return '';
  const f = window.FLASH, en = LANG === 'en', months = Math.max(1, Math.round((f.cashDays || 90) / 30)), half = Math.round(f.cashOrderPct || 50);
  // الرصيد بيتصرف على الاستيراد بس، إلا لو المهرجان متظبط «الجديد والاستيراد»
  const onlyUsed = f.cashUseOn !== 'all', onlyNew = false;
  return `<div class="cash-how"><b>💡 ${en ? 'How does the cashback work?' : 'إزاي بتاخد الكاش باك؟'}</b><ol>
    <li><span>🛒</span>${en ? `<b>Buy now</b> and get ${f.pct}% of your order back as credit.` : `<b>اشتري دلوقتي</b> وخد ${f.pct}% من طلبك رصيد.`}</li>
    <li><span>📦</span>${en ? '<b>Your credit activates</b> as soon as your order is delivered.' : '<b>الرصيد يتفعّل</b> أول ما طلبك يوصلك.'}</li>
    <li><span>💰</span>${en ? `<b>Use it on your next order</b> from the cart — pay up to ${half}% of ${onlyUsed ? 'used-import parts' : onlyNew ? 'new parts' : 'the order'} with it. Valid ${months} months.` : `<b>استخدمه في طلبك الجاي</b> من السلة — تدفع بيه لحد ${half === 50 ? 'نص' : half + '%'} تمن ${onlyUsed ? 'قطع الاستيراد' : onlyNew ? 'القطع الجديدة' : 'الطلب'}، وصالح ${months} شهور.`}</li>
  </ol></div>`;
}
function tierBarHtml() {
  const st = tierState(), T = window.TIERS || {}, en = LANG === 'en';
  if (st === 'live') return `<a class="flash-bar fb-fire fb-tier" href="/sale.html">
      <span class="fb-bolt">🎯</span>
      <b>${esc(T.title || (en ? 'PICK YOUR DEAL' : 'اختار عرضك'))}</b>
      <span class="fb-pct fbt-d">🟠 ${tierMax().disc ? '-' + tierMax().disc + '%' : ''}</span><span class="fb-or">${en ? 'or' : 'أو'}</span><span class="fb-pct fbt-c">🔵 ${tierMax().cash}%</span>
      <span class="fb-scope">${en ? 'instant discount or bigger cashback — you choose' : 'خصم فوري أو كاش باك أكبر — انت تختار'}</span>
      ${tierEnd() ? `<span class="fb-cd">${en ? 'ends in' : 'بيخلص بعد'} <b data-tier-cd>${cdText(tierEnd() - nowSrv())}</b></span>` : ''}
      <span class="fb-go">${en ? 'Shop now' : 'الحق دلوقتي'} ←</span></a>`;
  if (st === 'soon') return `<a class="flash-bar fb-fire fb-tier fb-tsoon" href="/sale.html">🎯 <b>${esc(T.title || (en ? 'Pick your deal' : 'اختار عرضك'))} — ${esc(tierHeadline(en))} — ${en ? 'starts in' : 'بيبدأ بعد'}</b> <b data-tier-start>${cdText(Date.parse(T.startsAt) - nowSrv())}</b> — ${T.hold !== false ? (en ? 'deal parts unlock at zero — add them to your cart now!' : 'قطع العرض هتتفتح للشراء أول ما العداد يخلص — حطها في السلة من دلوقتي!') : (en ? 'get ready!' : 'جهّز سلتك!')}</a>`;
  return '';
}
function flashBarHtml() {
  if (!flashLiveNow() && !flashUpcoming() && tierState() !== 'off') return tierBarHtml();
  if (flashLiveNow() && isCashFest()) {
    const f = window.FLASH, en = LANG === 'en';
    return `<a class="flash-bar fb-cash" href="/sale.html">
      <span class="fb-bolt">💰</span>
      <b>${esc((en ? f.titleEn : f.title) || (en ? 'MEGA CASHBACK' : 'الكاش باك الجبار'))}</b>
      <span class="fb-pct">${f.pct}%</span>
      <span class="fb-scope">${esc(cashFestLine(en))}</span>
      ${f.endsAt ? `<span class="fb-cd">${en ? 'ends in' : 'بيخلص بعد'} <b data-flash-cd>${cdText(Date.parse(f.endsAt) - nowSrv())}</b></span>` : ''}
      <span class="fb-go">${en ? 'Shop now' : 'الحق دلوقتي'} ←</span></a>`;
  }
  if (flashUpcoming() && isCashFest()) {
    const f = window.FLASH, en = LANG === 'en';
    return `<a class="flash-bar fb-soon fb-cash" href="/sale.html">💰 <b>${esc((en ? f.titleEn : f.title) || (en ? 'Mega cashback' : 'الكاش باك الجبار'))} — ${en ? `${f.pct}% cashback starts in` : `كاش باك ${f.pct}% بيبدأ بعد`}</b> <b data-flash-start>${cdText(Date.parse(f.startsAt) - nowSrv())}</b> — ${en ? 'get your cart ready!' : 'جهّز سلتك!'}</a>${notifyMeBtn('fb-notify')}`;
  }
  if (flashLiveNow()) {
    const f = window.FLASH, en = LANG === 'en';
    return `<a class="flash-bar fb-${f.theme || 'fire'}" href="/sale.html">
      <span class="fb-bolt">⚡</span>
      <b>${esc((en ? f.titleEn : f.title) || (en ? 'FLASH SALE' : 'مهرجان الخصومات'))}</b>
      <span class="fb-pct">-${f.pct}%</span>${f.maxOff ? `<span class="fb-scope">${en ? `up to ${money(f.maxOff)} off per item` : `لحد ${money(f.maxOff)} خصم للقطعة`}</span>` : ''}
      <span class="fb-scope">${en ? 'on' : 'على'} ${esc(flashScopeText())}</span>
      ${f.endsAt ? `<span class="fb-cd">${en ? 'ends in' : 'بيخلص بعد'} <b data-flash-cd>${cdText(Date.parse(f.endsAt) - nowSrv())}</b></span>` : ''}
      <span class="fb-go">${en ? 'Shop now' : 'الحق دلوقتي'} ←</span></a>`;
  }
  if (flashUpcoming()) {
    const f = window.FLASH, en = LANG === 'en';
    return `<a class="flash-bar fb-${f.theme || 'fire'} fb-tsoon" href="/sale.html">⏳ <b>${esc((en ? f.titleEn : f.title) || '')}${(en ? f.titleEn : f.title) ? ' — ' : ''}${en ? `-${f.pct}% starts in` : `خصم ${f.pct}% بيبدأ بعد`}</b> <b data-flash-start>${cdText(Date.parse(f.startsAt) - nowSrv())}</b> — ${f.holdBefore ? (en ? 'sale items unlock at zero — add them to your cart now!' : 'قطع العرض هتتفتح للشراء أول ما العداد يخلص — حطها في السلة من دلوقتي!') : (en ? 'get ready!' : 'جهّز سلتك!')}</a>${notifyMeBtn('fb-notify')}`;
  }
  return '';
}
// 🔥 بانر «اختار عرضك» الكبير في أول الصفحة الرئيسية (قبل البداية وأثناءه)
function tierCdBlocks(endMs) {
  const en = LANG === 'en', ms = Math.max(0, endMs - nowSrv());
  const d = Math.floor(ms / 864e5), h = Math.floor(ms % 864e5 / 36e5), m = Math.floor(ms % 36e5 / 6e4), s = Math.floor(ms % 6e4 / 1e3), p2 = (x) => String(x).padStart(2, '0');
  const u = (v, k, l) => `<span><b data-u="${k}">${p2(v)}</b><small>${l}</small></span>`;
  return `<div class="th-cd" data-th-end="${endMs}">${d ? u(d, 'd', en ? 'days' : 'يوم') : ''}${u(h, 'h', en ? 'hours' : 'ساعة')}${u(m, 'm', en ? 'min' : 'دقيقة')}${u(s, 's', en ? 'sec' : 'ثانية')}</div>`;
}
function tierHeroHtml() {
  const st = tierState(); if (st === 'off') return '';
  const T = window.TIERS || {}, en = LANG === 'en', m = tierMax(), soon = st === 'soon';
  return `<section class="tier-hero ${soon ? 'is-soon' : 'is-live'}"><div class="container th-in">
    <div class="th-copy">
      <div class="th-kicker">${soon ? (en ? '🔥 The biggest deal is coming' : '🔥 العرض الأقوى جاي') : (en ? '🔥 LIVE NOW' : '🔥 شغّال دلوقتي')}</div>
      <h2>${esc(T.title || (en ? 'Pick your deal' : 'اختار عرضك'))}</h2>
      <p>${en ? 'Instant discount <b>or</b> bigger cashback — <b>you choose</b> at checkout.' : 'خصم فوري <b>أو</b> كاش باك أكبر — <b>انت اللي تختار</b> وانت بتدفع.'}</p>
      <div class="th-duo">${m.disc ? `<div class="d"><small>${en ? 'Instant discount' : 'خصم فوري'}</small><b>${m.disc}%</b><span>${en ? 'up to' : 'لحد'}</span></div>` : ''}${m.disc && m.cash ? `<i>${en ? 'OR' : 'أو'}</i>` : ''}${m.cash ? `<div class="c"><small>${en ? 'Cashback' : 'كاش باك'}</small><b>${m.cash}%</b><span>${en ? 'up to' : 'لحد'}</span></div>` : ''}</div>
    </div>
    <div class="th-side">
      <div class="th-cd-l">${soon ? (en ? 'Starts in' : 'بيبدأ بعد') : (en ? 'Ends in' : 'بيخلص بعد')}</div>
      ${tierCdBlocks(soon ? Date.parse(T.startsAt) : tierEnd())}
      <a class="th-go" href="/sale.html">${soon ? (en ? 'See the deal parts' : 'شوف قطع العرض') : (en ? 'Shop the deal now' : 'الحق العرض دلوقتي')} ←</a>
      <small class="th-note">${soon ? (en ? 'Add them to your cart now — checkout unlocks at zero. Limited stock.' : 'حطها في السلة من دلوقتي — الشرا بيتفتح أول ما العداد يخلص. الكميات محدودة.') : (en ? `Refund within ${T.refundHours || 24}h if it's the wrong part` : `فلوسك بترجع خلال ${T.refundHours || 24} ساعة لو القطعة مش هي`)}</small>
    </div>
  </div></section>`;
}
function mountTierHero() {
  if (window._active !== 'home') return;
  const main = document.querySelector('main'); if (!main) return;
  let el = document.getElementById('tier-hero-mount');
  const st = flashLiveNow() || flashUpcoming() ? 'off' : tierState();
  if (st === 'off') { if (el) el.remove(); return; }
  if (!el) { el = document.createElement('div'); el.id = 'tier-hero-mount'; main.prepend(el); }
  if (el.dataset.st !== st) { el.dataset.st = st; el.innerHTML = tierHeroHtml(); }
  el.querySelectorAll('[data-th-end]').forEach((cd) => {
    const ms = Math.max(0, Number(cd.dataset.thEnd) - nowSrv()), p2 = (x) => String(x).padStart(2, '0');
    const v = { d: Math.floor(ms / 864e5), h: Math.floor(ms % 864e5 / 36e5), m: Math.floor(ms % 36e5 / 6e4), s: Math.floor(ms % 6e4 / 1e3) };
    cd.querySelectorAll('[data-u]').forEach((b) => { const t = p2(v[b.dataset.u]); if (b.textContent !== t) { b.textContent = t; b.classList.remove('tick'); void b.offsetWidth; b.classList.add('tick'); } });
  });
}
var _festState = null, _flashTimer = null; // var (مش let): applySettings بتنادي قبل السطر ده
function applyFestMode() {
  const tst = tierState();
  const tierOn = !flashLiveNow() && !flashUpcoming() && (tst === 'live' || tst === 'soon');
  const live = flashLiveNow() || flashUpcoming() || tierOn; // 🔴 الموقع بيلبس لون المهرجان من أول ما العداد يشتغل
  const state = (flashLiveNow() ? 'live' : flashUpcoming() ? 'soon' : 'off') + '|' + tst;
  try { mountTierHero(); } catch {}
  if (document.body) document.body.classList.toggle('fest-tier', tierOn);
  // 🔴 «اختار عرضك» بياخد نفس ثيم الفلاش سيل الأحمر (النار) على الموقع كله
  if (document.body && tierOn) { document.body.classList.add('fest', 'fest-fire'); ['fest-cash', 'fest-gold', 'fest-neon'].forEach((c) => document.body.classList.remove(c)); }
  if (document.body && !tierOn) {
    document.body.classList.toggle('fest', live);
    // 💰 الكاش باك ليه لونه (أزرق/لبني) — البرتقالي للخصم بس
    const cash = live && isCashFest();
    document.body.classList.toggle('fest-cash', cash);
    ['fire', 'gold', 'neon'].forEach((th) => document.body.classList.toggle('fest-' + th, live && !cash && (window.FLASH.theme || 'fire') === th));
  }
  // لما الحالة تتغيّر (بدأ / خلص) نعيد تحميل الصفحة علشان الأسعار تتحدّث من السيرفر
  // ريفريش بس لما العداد نفسه يعدّي (بداية/نهاية) وانت فاتح الصفحة — مش أول ما الصفحة تفتح، ومرة واحدة كل دقيقة على الأكتر
  if (_festState && _festState !== state && (/live/.test(_festState) || /live/.test(state)) && performance.now() > 10000) {
    let last = 0; try { last = Number(sessionStorage.getItem('fest_reload')) || 0; } catch {}
    if (Date.now() - last > 60000) { try { sessionStorage.setItem('fest_reload', String(Date.now())); } catch {} setTimeout(() => location.reload(), 1500); }
  }
  _festState = state;
  if (!_flashTimer && state !== 'off|off') {
    _flashTimer = setInterval(() => {
      const f = window.FLASH;
      if (f) {
        document.querySelectorAll('[data-flash-cd]').forEach((el) => { el.textContent = cdText(Date.parse(f.endsAt) - nowSrv()); });
        document.querySelectorAll('[data-flash-start]').forEach((el) => { el.textContent = cdText(Date.parse(f.startsAt) - nowSrv()); });
      }
      const T = window.TIERS;
      if (T) {
        document.querySelectorAll('[data-tier-cd]').forEach((el) => { el.textContent = cdText(tierEnd() - nowSrv()); });
        document.querySelectorAll('[data-tier-start]').forEach((el) => { el.textContent = cdText(Date.parse(T.startsAt) - nowSrv()); });
      }
      document.querySelectorAll('[data-hold-until]').forEach((el) => { const ms = Number(el.dataset.holdUntil) - Date.now(); el.textContent = ms > 0 ? cdText(ms) : (LANG === 'en' ? 'expired' : 'خلص'); });
      applyFestMode();
    }, 1000);
  }
}
document.addEventListener('DOMContentLoaded', () => applyFestMode());

/* ==================== 🚀 أدوات البيع السريع وقت المهرجان ==================== */
function fxSid() {
  let s = ''; try { s = localStorage.getItem('fx_sid'); } catch {}
  if (!s) { s = 'sx' + Math.random().toString(36).slice(2, 12); try { localStorage.setItem('fx_sid', s); } catch {} }
  return s;
}
function fxHolds() { try { const h = JSON.parse(localStorage.getItem('fx_holds')) || {}; const n = Date.now(); Object.keys(h).forEach((k) => { if (h[k] < n) delete h[k]; }); return h; } catch { return {}; } }
function boostOn(k) { return Boolean(window.FLASH && FLASH.boost && FLASH.boost[k]); }

// ⚡ اشتري دلوقتي: يحط القطعة ويروح للدفع على طول
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-buynow]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  window._fxBuyNow = true; // رايح للدفع على طول — مش هنوقفه بسؤال الواتساب
  addToCart(b.dataset.buynow, 1);
  setTimeout(() => { location.href = '/cart.html#checkout'; }, 250);
}, true);

// 🔔 فكّرني أول ما يبدأ
function notifyMeBtn(cls) {
  if (!flashUpcoming() || !boostOn('notify')) return '';
  let on = false; try { on = localStorage.getItem('fx_notify') === FLASH.startsAt; } catch {}
  return on ? `<span class="${cls || ''} notify-on">🔔 ${LANG === 'en' ? "We'll notify you" : 'هنفكّرك أول ما يبدأ'}</span>`
    : `<button type="button" class="${cls || ''} notify-me" onclick="event.preventDefault();event.stopPropagation();notifyMe(this)">🔔 ${LANG === 'en' ? 'Remind me' : 'فكّرني أول ما يبدأ'}</button>`;
}
async function notifyMe(btn) {
  const en = LANG === 'en';
  const ios = /iPhone|iPad/.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const waFallback = () => window.open(waLink(isCashFest() ? (en ? `Remind me when the ${FLASH.pct}% cashback starts` : `فكّروني أول ما الكاش باك ${FLASH.pct}% يبدأ 🔔`) : (en ? `Remind me when the ${FLASH.pct}% flash sale starts` : `فكّروني أول ما مهرجان الخصم ${FLASH.pct}% يبدأ 🔔`)), '_blank');
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || (ios && !standalone)) return waFallback();
  try {
    if ((await Notification.requestPermission()) !== 'granted') return waFallback();
    const reg = await navigator.serviceWorker.register('/push-sw.js'); await navigator.serviceWorker.ready;
    const { publicKey } = await api('/staff?vapid=1');
    const p = '='.repeat((4 - publicKey.length % 4) % 4); const raw = atob((publicKey + p).replace(/-/g, '+').replace(/_/g, '/'));
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from([...raw].map((c) => c.charCodeAt(0))) });
    await api('/flash', { method: 'POST', body: JSON.stringify({ action: 'notifySub', sub: sub.toJSON() }) });
    try { await pushSync(sub); } catch {}
    try { localStorage.setItem('fx_notify', FLASH.startsAt); } catch {}
    if (btn) btn.outerHTML = `<span class="notify-on">🔔 ${en ? "We'll notify you" : 'هنفكّرك أول ما يبدأ'}</span>`;
    toast(en ? "✓ We'll notify you the moment it starts" : '✓ هيجيلك إشعار أول ما المهرجان يبدأ');
  } catch { waFallback(); }
}

// 🛒 «حد لسه طلب...» — من طلبات المهرجان الحقيقية بس (من غير أسماء)
var _tickT = null;
function startFlashTicker() {
  if (_tickT || !flashLiveNow() || !boostOn('ticker') || isWholesale() || /admin/.test(location.pathname)) return;
  let seen = {}; try { seen = JSON.parse(sessionStorage.getItem('fx_seen')) || {}; } catch {}
  const show = (o) => {
    const mins = Math.max(1, Math.round((nowSrv() - Date.parse(o.at)) / 6e4));
    const el = document.createElement('div'); el.className = 'fx-ticker';
    el.innerHTML = `<span>🛒</span><div><b>${LANG === 'en' ? 'Someone' : 'حد'}${o.city ? (LANG === 'en' ? ' in ' : ' من ') + esc(o.city) : ''} ${LANG === 'en' ? 'just ordered' : 'لسه طلب'}</b><br><small>${esc(o.item)}${o.more ? ' +' + o.more : ''} · ${LANG === 'en' ? mins + ' min ago' : 'من ' + mins + ' دقيقة'}</small></div>`;
    document.body.appendChild(el); setTimeout(() => el.classList.add('in'), 30);
    setTimeout(() => { el.classList.remove('in'); setTimeout(() => el.remove(), 400); }, 6000);
  };
  const tick = async () => {
    if (!flashLiveNow()) return;
    try {
      const list = await api('/flash?ticker=1');
      const fresh = list.find((o) => !seen[o.id] && nowSrv() - Date.parse(o.at) < 60 * 6e4);
      if (fresh) { seen[fresh.id] = 1; try { sessionStorage.setItem('fx_seen', JSON.stringify(seen)); } catch {} show(fresh); }
    } catch {}
  };
  setTimeout(tick, 8000); _tickT = setInterval(tick, 30000);
}

// ⏰ قبل ما يمشي وفي سلته حاجة وقت المهرجان
function setupExitIntent() {
  if (!flashLiveNow() || !boostOn('exitIntent') || isWholesale() || /admin/.test(location.pathname)) return;
  try { if (sessionStorage.getItem('fx_exit')) return; } catch {}
  const fire = () => {
    // صفحة السلة نفسها مستثناة: العميل بيخرج منها لتطبيق إنستاباي/المحفظة/الواتساب ويرجع — مانطلعلوش بوب أب فوق الفورم
    if (!flashLiveNow() || !Object.keys(getCart()).length || /cart\.html/.test(location.pathname)) return;
    try { if (sessionStorage.getItem('fx_exit')) return; sessionStorage.setItem('fx_exit', '1'); } catch {}
    const ov = document.createElement('div'); ov.className = 'fx-exit';
    ov.innerHTML = `<div class="fx-exit-box"><div style="font-size:40px;">⏰</div><h3>${LANG === 'en' ? 'Wait! The sale ends in' : 'استنى! المهرجان بيخلص بعد'} <b data-flash-cd>${cdText(Date.parse(FLASH.endsAt) - nowSrv())}</b></h3>
      <p>${isCashFest()
        ? (LANG === 'en' ? `Your cart is still waiting — order before the timer ends to get ${FLASH.pct}% back as cashback.` : `سلتك لسه مستنياك — اطلب قبل ما العداد يخلص وخد ${FLASH.pct}% كاش باك.`)
        : (LANG === 'en' ? 'Your cart is still waiting at the sale price.' : 'سلتك لسه مستنياك بسعر المهرجان — بعد العداد الأسعار بترجع.')}</p>
      <a class="btn" href="/cart.html#checkout">${LANG === 'en' ? 'Complete my order' : 'كمّل طلبي دلوقتي'} ←</a><button type="button" class="fx-exit-x">${LANG === 'en' ? 'Later' : 'بعدين'}</button></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.classList.contains('fx-exit-x')) ov.remove(); });
  };
  document.addEventListener('mouseout', (e) => { if (!e.relatedTarget && e.clientY <= 0) fire(); });
  // موبايل: لو خرج من الصفحة ورجع بعد شوية
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt > 20000) fire(); });
}
document.addEventListener('DOMContentLoaded', () => setTimeout(() => { startFlashTicker(); setupExitIntent(); }, 1500));

function posMapText(m) { return Object.entries(m).filter(([, q]) => q > 0).map(([k, q]) => posLabel(k) + (q > 1 ? ' ×' + q : '')).join(' + '); }
// سطر صغير تحت القطعة في السلة: البارت نمبر والمكان اللي العميل اختارهم
function choiceLine(p) {
  const pn = getPartChoices()[p.id], pm = getPosMap(p.id), pos = posMapText(pm);
  if (!pn && !pos) return '';
  const posQty = Object.values(pm).reduce((a, b) => a + b, 0), inCart = getCart()[p.id] || 0;
  return `<div class="choice-line">${pos ? `↔️ ${esc(pos)}` : ''}${pn && pos ? ' · ' : ''}${pn ? `🔢 <span dir="ltr">${esc(pn)}</span>` : ''} <a href="${productUrl(p)}">${LANG === 'en' ? 'change' : 'غيّر'}</a>${pos && posQty !== inCart ? `<div class="pos-err">${LANG === 'en' ? '⚠️ Quantity doesn\'t match the chosen sides — we\'ll confirm with you' : '⚠️ الكمية مش مطابقة للجهات المختارة — هنأكد معاك'}</div>` : ''}</div>`;
}
/* 🔢 البارت نمبر اللي العميل اختاره لكل قطعة في السلة (لنفس القطعة أكتر من رقم) */
function getPartChoices() {
  try { return JSON.parse(localStorage.getItem('cartPart')) || {}; }
  catch { return {}; }
}
function setPartChoice(id, partNumber) {
  const pc = getPartChoices();
  if (partNumber) pc[id] = String(partNumber); else delete pc[id];
  try { localStorage.setItem('cartPart', JSON.stringify(pc)); } catch {}
}
/* 🎨 اللون/الاختيار اللي العميل اختاره لكل قطعة في السلة */
function getVarChoices() { try { return JSON.parse(localStorage.getItem('cartVar')) || {}; } catch { return {}; } }
function setVarChoice(id, name) {
  const v = getVarChoices();
  if (name) v[id] = String(name); else delete v[id];
  try { localStorage.setItem('cartVar', JSON.stringify(v)); } catch {}
}
// سعر القطعة حسب الاختيار (لو الاختيار ليه سعر مختلف)
function variantOf(p) { const n = getVarChoices()[p.id]; return (p.variants || []).find((v) => v.name === n) || null; }
function cartCount() {
  return Object.values(getCart()).reduce((a, b) => a + b, 0);
}
/* 🛒 شريط ثابت «كمّل الطلب» — بيظهر طول ما السلة فيها حاجة (الزوار كانوا بيحطوا في السلة ومش بيرجعولها) */
function updateCartBar() {
  if (/\/(cart|account|admin)\.html/.test(location.pathname)) return;
  const n = cartCount();
  let bar = document.getElementById('cart-bar');
  if (!n) { if (bar) bar.remove(); document.body.classList.remove('has-cartbar'); return; }
  if (!bar) {
    bar = document.createElement('a');
    bar.id = 'cart-bar';
    bar.className = 'cart-bar';
    bar.href = '/cart.html';
    bar.addEventListener('click', () => trackEvent('cartbar_click'));
    document.body.appendChild(bar);
  }
  bar.innerHTML = `<span>🛒 ${LANG === 'en' ? 'Cart' : 'سلتك'} (${n})</span><b>${LANG === 'en' ? 'Complete order →' : 'كمّل الطلب ←'}</b>`;
  document.body.classList.add('has-cartbar');
}
document.addEventListener('DOMContentLoaded', () => { try { updateCartBar(); } catch {} });

function updateCartBadge() {
  try { updateCartBar(); } catch {}
  const badge = document.querySelector('.cart-badge');
  if (badge) {
    const n = cartCount();
    badge.textContent = n;
    badge.style.display = n > 0 ? 'grid' : 'none';
  }
  const wBadge = document.querySelector('.wish-badge');
  if (wBadge) {
    const n = getWishlist().length;
    wBadge.textContent = n;
    wBadge.style.display = n > 0 ? 'grid' : 'none';
  }
}

/* ---------- المفضلة ---------- */
function getWishlist() {
  try { return JSON.parse(localStorage.getItem('wishlist')) || []; }
  catch { return []; }
}
function toggleWishlist(id) {
  let list = getWishlist();
  const has = list.includes(id);
  list = has ? list.filter((x) => x !== id) : [...list, id];
  localStorage.setItem('wishlist', JSON.stringify(list));
  updateCartBadge();
  toast(has ? t('wish_removed') : t('wish_added'));
  return !has;
}
function inWishlist(id) { return getWishlist().includes(id); }

/* ---------- 🚗 جراج عربيتي ---------- */
const CAR_GROUPS = {
  BMW: [
    ['E36', '3 · 1990-2000'], ['E46', '3 · 1998-2006'], ['E90', '3 · 2005-2012'], ['E92', '3 Coupé · 2006-2013'],
    ['F30', '3 · 2012-2019'], ['G20', '3 · 2019+'], ['E87', '1 · 2004-2011'], ['F20', '1 · 2011-2019'],
    ['E39', '5 · 1995-2004'], ['E60', '5 · 2003-2010'], ['F10', '5 · 2010-2017'], ['G30', '5 · 2017+'],
    ['E65', '7 · 2001-2008'], ['F01', '7 · 2008-2015'], ['F02', '7 L · 2008-2015'],
    ['E84', 'X1 · 2009-2015'], ['F48', 'X1 · 2015-2022'], ['E83', 'X3 · 2003-2010'], ['F25', 'X3 · 2010-2017'],
    ['G01', 'X3 · 2017+'], ['E70', 'X5 · 2006-2013'], ['F15', 'X5 · 2013-2018'], ['G05', 'X5 · 2018+'], ['F16', 'X6 · 2014-2019'],
  ],
  MINI: [
    ['R56', 'Hatch · 2006-2013'], ['R55', 'Clubman · 2007-2014'], ['R60', 'Countryman · 2010-2016'],
    ['F56', 'Hatch · 2014+'], ['F55', '5-door · 2014+'], ['F54', 'Clubman · 2015+'], ['F60', 'Countryman · 2017+'],
  ],
};
const CAR_MODELS = Object.values(CAR_GROUPS).flat().map((x) => x[0]);

function getGarage() {
  try {
    const g = JSON.parse(localStorage.getItem('garage')) || null;
    if (g && g.model) g.model = String(g.model).toUpperCase();
    return g && g.model ? g : null;
  } catch { return null; }
}
function garageLabel(g = getGarage()) {
  if (!g) return '';
  const row = Object.values(CAR_GROUPS).flat().find((x) => x[0] === g.model);
  let fam = row ? row[1].split(' · ')[0] : '';
  if (/^\d$/.test(fam)) fam = (LANG === 'en' ? 'Series ' : 'الفئة ') + fam;
  return g.model + (fam ? ' · ' + fam : '') + (g.year ? ' ' + g.year : '');
}
// 🚗 هل القطعة بتركب على عربية العميل؟ true / false / null (مش معروف)
function fitsCar(p) {
  const g = getGarage();
  const codes = (p && p.fits) || [];
  if (!g || !codes.length) return null;
  return codes.includes(g.model);
}
function openGarageModal() {
  document.getElementById('garage-modal')?.remove();
  const garage = getGarage();
  const modal = document.createElement('div');
  modal.id = 'garage-modal';
  modal.className = 'modal-overlay open';
  let sel = garage?.model || '';
  const grid = Object.entries(CAR_GROUPS).map(([brand, list]) => `
    <div class="gm-brand">${brand === 'MINI' ? 'MINI Cooper' : 'BMW'}</div>
    <div class="gm-grid">${list.map(([c, d]) => `<button type="button" class="gm-car ${sel === c ? 'on' : ''}" data-c="${c}"><b>${c}</b><small>${d}</small></button>`).join('')}</div>`).join('');
  modal.innerHTML = `
  <div class="modal gm-modal">
    <button class="gm-x" type="button" aria-label="close">✕</button>
    <h3>${t('garage_title')}</h3>
    <p style="color: var(--muted); font-size: 13px; margin-bottom: 10px;">${t('garage_sub')}</p>
    <input id="g-search" type="search" placeholder="${LANG === 'en' ? 'Type: 320 2010 · E90 · 3 series 2012' : 'اكتب: ٣٢٠ ٢٠١٠ · e90 · فئة تالتة ٢٠١٢'}" dir="ltr">
    <div id="g-smart" style="display:none;margin:8px 0;"></div>
    <div class="gm-list">${grid}</div>
    <div class="gm-foot">
      <input id="g-year" type="number" min="1985" max="2030" placeholder="${t('garage_year')}" value="${garage?.year || ''}">
      <button class="btn" id="g-save" ${sel ? '' : 'disabled'}>${t('garage_save')}</button>
    </div>
    ${garage ? `<button class="btn btn-outline btn-sm" id="g-remove" style="width:100%;margin-top:8px;">${t('garage_remove')}</button>` : ''}
  </div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  modal.addEventListener('click', (e) => { if (e.target === modal) close(); });
  modal.querySelector('.gm-x').addEventListener('click', close);
  modal.querySelectorAll('.gm-car').forEach((b) => b.addEventListener('click', () => {
    sel = b.dataset.c;
    modal.querySelectorAll('.gm-car').forEach((x) => x.classList.toggle('on', x === b));
    modal.querySelector('#g-save').disabled = false;
  }));
  // 🧠 كتابة حرّة: «٣٢٠ ٢٠١٠» أو «فئة تالتة ٢٠١٢» → نجيب الشاسيه من السيرفر ونقترحه
  let smartT = null;
  const smartBox = modal.querySelector('#g-smart');
  const smart = async (txt) => {
    const q = String(txt || '').trim();
    if (q.length < 2) { smartBox.style.display = 'none'; return; }
    try {
      const r = await api('/cars?q=' + encodeURIComponent(q));
      if (!r || !r.chassis) { smartBox.style.display = 'none'; return; }
      const btn = modal.querySelector(`.gm-car[data-c="${r.chassis}"]`);
      if (!btn) { smartBox.style.display = 'none'; return; }
      smartBox.style.display = '';
      smartBox.innerHTML = `<button type="button" class="btn btn-sm" id="g-smart-go" style="width:100%;">${LANG === 'en' ? `Your car: ${esc(r.chassis)} — pick it` : `عربيتك: ${esc(r.chassis)} — اختارها`}</button>`;
      smartBox.querySelector('#g-smart-go').addEventListener('click', () => {
        sel = r.chassis;
        modal.querySelectorAll('.gm-car').forEach((x) => x.classList.toggle('on', x.dataset.c === r.chassis));
        const sv = modal.querySelector('#g-save'); if (sv) sv.disabled = false;
        btn.scrollIntoView({ block: 'center' });
      });
    } catch { smartBox.style.display = 'none'; }
  };
  modal.querySelector('#g-search').addEventListener('input', (e) => {
    clearTimeout(smartT); const v = e.target.value; smartT = setTimeout(() => smart(v), 450);
    const q = e.target.value.trim().toLowerCase();
    const yr = /^\d{4}$/.test(q) ? Number(q) : 0;
    modal.querySelectorAll('.gm-car').forEach((b) => {
      const txt = b.textContent.toLowerCase();
      let show = !q || txt.includes(q);
      if (yr) { const m = txt.match(/(\d{4})-?(\d{4})?(\+)?/); show = !!m && yr >= +m[1] && (m[3] || yr <= +(m[2] || m[1])); }
      b.style.display = show ? '' : 'none';
    });
  });
  modal.querySelector('#g-save').addEventListener('click', () => {
    if (!sel) return;
    localStorage.setItem('garage', JSON.stringify({ model: sel, year: modal.querySelector('#g-year').value.trim() }));
    toast(t('garage_saved'));
    close();
    if (typeof window.onGarageChange === 'function') window.onGarageChange();
    else location.reload();
  });
  modal.querySelector('#g-remove')?.addEventListener('click', () => {
    localStorage.removeItem('garage');
    close();
    if (typeof window.onGarageChange === 'function') window.onGarageChange();
    else location.reload();
  });
}
// شارة التوافق مع عربية العميل على صفحة المنتج
function compatBadge(p) {
  const g = getGarage();
  if (!g) return '';
  const fit = fitsCar(p);
  const m = esc(garageLabel(g));
  if (fit === true) return `<div class="compat compat-ok">${t('compat_ok', { m })}</div>`;
  // زرار واتساب جاهز برسالة فيها القطعة والعربية — يقلّل التردد والمرتجعات
  const ask = `<a class="btn btn-outline btn-sm compat-wa" target="_blank" rel="noopener" href="${esc(waLink((LANG === 'en' ? 'Does this part fit my ' : 'القطعة دي بتركب على عربيتي ') + garageLabel(g) + '؟\n' + pname(p) + (p.oem ? ' — ' + p.oem : '') + '\n' + location.href))}">💬 ${LANG === 'en' ? 'Confirm on WhatsApp' : 'اتأكد على الواتساب'}</a>`;
  if (fit === false) return `<div class="compat compat-no">${t('compat_no', { m })}${ask}</div>`;
  return `<div class="compat compat-ask">${t('compat_ask', { m })}${ask}</div>`;
}

/* ---------- شاهدتها مؤخراً ---------- */
function pushRecent(id) {
  let list = [];
  try { list = JSON.parse(localStorage.getItem('recent')) || []; } catch {}
  list = [id, ...list.filter((x) => x !== id)].slice(0, 40); // 👀 بتظهر في صفحة المفضلة تحت «شفتها مؤخراً»
  localStorage.setItem('recent', JSON.stringify(list));
}
function getRecent() {
  try { return JSON.parse(localStorage.getItem('recent')) || []; }
  catch { return []; }
}

/* ---------- أدوات عرض ---------- */
function money(n) {
  if (isWholesale()) {
    if (WCUR === 'usd') {
      const v = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 }).format(n);
      return '$ ' + v;
    }
    const v = new Intl.NumberFormat(LANG === 'en' ? 'en-US' : 'ar-EG', { maximumFractionDigits: 2 }).format(n);
    return LANG === 'en' ? 'AED ' + v : v + ' د.إ';
  }
  if (LANG === 'en') return SITE.currencyEn + ' ' + new Intl.NumberFormat('en-EG').format(n);
  return new Intl.NumberFormat('ar-EG').format(n) + ' ' + SITE.currency;
}
// 🇪🇬 مبالغ الطلبات والنقاط والرصيد محفوظة بالجنيه دايماً — نعرضها بالجنيه حتى لو الموقع في وضع الجملة
function moneyEGP(n) {
  if (LANG === 'en') return SITE.currencyEn + ' ' + new Intl.NumberFormat('en-EG').format(n);
  return new Intl.NumberFormat('ar-EG').format(n) + ' ' + SITE.currency;
}
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
// اسم المنتج ووصفه باللغة الحالية
// 🔗 رابط المنتج: على الموقع الرابط النظيف /p/… (أحسن لجوجل) — في التطبيق الملف المحلي
function productUrl(p) { return window.Capacitor ? '/product.html?id=' + encodeURIComponent(p.id) : '/' + (LANG === 'en' ? 'en/' : '') + 'p/' + encodeURIComponent(p.id); }
function pname(p) { return LANG === 'en' && p.nameEn ? p.nameEn : p.name; }
function pdesc(p) { return LANG === 'en' && p.descriptionEn ? p.descriptionEn : p.description; }

const CATEGORY_ICONS = {
  'فرامل': '🛑', 'فلاتر وصيانة': '🛢️', 'عفشة وتعليق': '🔩',
  'كهرباء وإشعال': '⚡', 'تبريد': '❄️', 'وقود': '⛽', 'محرك': '⚙️',
  'هيكل وإكسسوارات': '🚗', 'أخرى': '🔧',
};
function categoryIcon(cat) { return CATEGORY_ICONS[cat] || '🔧'; }
// ✏️ أيقونات الفئات خطية (للصور البديلة والصفحة الرئيسية) بدل الإيموجي
const CAT_SVG = {
  'فرامل': '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/>',
  'عفشة وتعليق': '<path d="M8 3h8M8 21h8M8 6l8 2-8 2 8 2-8 2 8 2-8 2"/>',
  'محرك': '<path d="M4 10h2V8h4V6h4v2h3l2 3h1v5h-1l-2 2h-6l-2-2H6v-2H4z"/><path d="M10 6V4h4v2"/>',
  'كهرباء وإشعال': '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  'تبريد': '<path d="M12 2v20M4.9 7l14.2 10M4.9 17 19.1 7"/><path d="m9 4 3 2 3-2M9 20l3-2 3 2"/>',
  'وقود': '<path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h12M6 9h6"/><path d="M14 8h2a2 2 0 0 1 2 2v6a1.5 1.5 0 0 0 3 0V9l-3-3"/>',
  'فلاتر وصيانة': '<rect x="6" y="3" width="12" height="18" rx="3"/><path d="M6 8h12M6 16h12M10 8v8M14 8v8"/>',
  'هيكل وإكسسوارات': '<path d="M3 16v-3l2-5h14l2 5v3"/><path d="M3 16h18v2H3z"/><circle cx="7" cy="16" r="2"/><circle cx="17" cy="16" r="2"/><path d="M6 12h12"/>',
  'أخرى': '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8V21h3.2l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.4-.6-.6-2.4z"/>',
};
function catSvg(cat, cls = 'cat-ic') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CAT_SVG[cat] || CAT_SVG['أخرى']}</svg>`;
}

function imgFallback(img, icon) {
  const d = document.createElement('div');
  d.className = img.className + ' img-placeholder';
  // الإيموجي اللي جاي من onerror بنرجّعه لفئته ونرسم أيقونة خطية
  const cat = Object.keys(CATEGORY_ICONS).find((k) => CATEGORY_ICONS[k] === icon) || 'أخرى';
  d.innerHTML = '<span>' + catSvg(cat) + '</span>';
  img.replaceWith(d);
}
// 🖼️ الصور المحفوظة قبل كده بدومين الموقع/مسار نسبي (/media/...) — مكانها الحقيقي سيرفر موس تك
const MEDIA_BASE = (SITE.mediaBase || 'https://fixit-02e0.mousstec.com').replace(/\/+$/, '');
function fixMediaUrl(u) {
  u = String(u || '').trim();
  if (/^\/media\//i.test(u)) return MEDIA_BASE + u;
  return u.replace(/^https?:\/\/(www\.)?fixitauto\.parts(?=\/media\/)/i, MEDIA_BASE);
}
// 🖼️ صور Cloudinary بتترفع PNG بحجمها الأصلي (ممكن ميجات) — بنطلب نسخة مصغّرة WebP/AVIF بالجودة المناسبة
//    حسب مكان العرض (كارت/صورة صغيرة/صفحة المنتج). روابط غير Cloudinary بترجع زي ما هي.
function imgSized(u, w = 400) {
  u = String(u || '');
  if (!/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(u)) return u;
  if (/\/upload\/[^/]*(?:w_|f_auto|q_auto)/.test(u)) return u; // متصغّرة قبل كده
  return u.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${w}/`);
}
function firstImage(p) {
  const direct = p.image || (Array.isArray(p.images) && p.images.find((u) => !isVideoUrl(u))) || '';
  if (direct) return fixMediaUrl(direct);
  // منتج فيه فيديوهات بس: نستخدم فريم من أول فيديو كصورة
  const m = productMedia(p);
  const img = m.find((x) => x.type === 'image');
  if (img) return img.url;
  return m.length ? videoPoster(m[0].url) : '';
}
// 🎬 وسائط المنتج (صور + فيديوهات) بترتيب الأدمن.
//    p.media = [{type:'image'|'video', url}] — ولو مش موجودة نبنيها من image/images القديمة.
function youtubeId(u) {
  const m = String(u || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/i);
  return m ? m[1] : '';
}
function isVideoUrl(u) {
  u = String(u || '');
  return !!youtubeId(u) || /\/video\/upload\//i.test(u) || /\.(mp4|webm|mov|m4v|ogg|ogv)(\?|#|$)/i.test(u);
}
function productMedia(p) {
  if (!p) return [];
  if (Array.isArray(p.media) && p.media.length) {
    return p.media
      .map((m) => (typeof m === 'string' ? { url: m } : m || {}))
      .filter((m) => m.url)
      .map((m) => ({ type: m.type === 'video' || (m.type !== 'image' && isVideoUrl(m.url)) ? 'video' : 'image', url: fixMediaUrl(m.url) }));
  }
  const seen = new Set();
  return [p.image, ...(Array.isArray(p.images) ? p.images : [])]
    .filter(Boolean).map(fixMediaUrl)
    .filter((u) => !seen.has(u) && seen.add(u))
    .map((url) => ({ type: isVideoUrl(url) ? 'video' : 'image', url }));
}
// صورة مصغّرة لفيديو: Cloudinary بيطلع فريم JPG، ويوتيوب ليه صورة جاهزة
function videoPoster(u, w = 480) {
  const yt = youtubeId(u);
  if (yt) return `https://i.ytimg.com/vi/${yt}/hqdefault.jpg`;
  if (/^https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload\//.test(u)) {
    return u.replace('/video/upload/', `/video/upload/so_1,w_${w},c_limit,f_jpg/`).replace(/\.(mp4|webm|mov|m4v|ogv?)(\?.*)?$/i, '.jpg');
  }
  return '';
}
function productImage(p, cssClass = 'card-img') {
  const src = imgSized(firstImage(p), /thumb/.test(cssClass) ? 200 : 480);
  // لو رابط الصورة بايظ/انتهى، نعرض أيقونة الفئة بدل مربع فاضي
  if (src) return `<img class="${cssClass}" src="${esc(src)}" alt="${esc(pname(p))}${p.oem ? ' ' + esc(p.oem) : ''}" loading="lazy" decoding="async" onerror="imgFallback(this, '${categoryIcon(p.category)}')">`;
  return `<div class="${cssClass} img-placeholder"><span>${catSvg(p.category)}</span></div>`;
}

function conditionBadge(p) {
  return p.condition === 'used'
    ? `<span class="badge badge-used">${t('cond_used')}</span>`
    : `<span class="badge badge-new">${t('cond_new')}</span>`;
}

function starsHtml(avg, count) {
  if (!count) return '';
  const full = Math.round(avg);
  return `<span class="stars">${'★'.repeat(full)}${'☆'.repeat(5 - full)}</span> <span class="stars-count">(${count})</span>`;
}

/* ====== 🛡️ ضمان القطعة (من بيانات المنتج — مش ثابت) ====== */
function warrantyText(p) { return !p ? '' : (LANG === 'en' && p.warrantyEn ? p.warrantyEn : p.warranty || ''); }

/* ====== 💰 عروض الكاش باك (كاش محلي + تحديث من السيرفر) ====== */
let CB_OFFERS = [];
try { CB_OFFERS = JSON.parse(localStorage.getItem('cb_offers') || '[]'); } catch {}
if (typeof fetch === 'function') fetch(API + '/cashback?offers=1').then((r) => r.json()).then((l) => {
  if (!Array.isArray(l)) return;
  const changed = JSON.stringify(l) !== JSON.stringify(CB_OFFERS);
  CB_OFFERS = l; try { localStorage.setItem('cb_offers', JSON.stringify(l)); } catch {}
  if (changed) document.dispatchEvent(new Event('cb-offers'));
}).catch(() => {});
// كام كاش باك هتاخد على قطعة واحدة من المنتج ده (أفضل عرض)
function cashbackFor(p) {
  if (isWholesale() || !p || !(Number(p.price) > 0)) return null;
  let best = null;
  for (const c of CB_OFFERS) {
    const ids = c.productIds || [];
    if (ids.length && !ids.includes(p.id)) continue;
    if (Number(p.price) < (Number(c.minPrice) || 0)) continue;
    let a = c.amountType === 'percent' ? p.price * c.value / 100 : Number(c.value);
    if (Number(c.maxPerOrder) > 0) a = Math.min(a, Number(c.maxPerOrder));
    a = Math.round(a);
    if (a > 0 && (!best || a > best.amount)) best = { amount: a, offer: c };
  }
  return best;
}
function cashbackBadge(p, big) {
  const cb = cashbackFor(p);
  if (!cb) return '';
  return big
    ? `<div class="cb-pbadge">🎁 <b>${LANG === 'en' ? `Get ${money(cb.amount)} cashback` : `خد ${money(cb.amount)} كاش باك`}</b> <span>${LANG === 'en' ? 'to spend on your next order' : 'تشتري بيهم المرة الجاية'}${cb.offer.end ? (LANG === 'en' ? ' · offer ends ' : ' · العرض لحد ') + new Date(cb.offer.end + 'T12:00:00').toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'long' }) : ''}</span></div>`
    : `<span class="cb-cbadge">🎁 +${money(cb.amount)} ${LANG === 'en' ? 'cashback' : 'كاش باك'}</span>`;
}

/* ====== 🚚 مواعيد التوصيل (قطاعي)
   • القاهرة والجيزة: في نفس اليوم للطلب قبل ٦ مساءً، وبعدها أول يوم توصيل جاي.
   • باقي المحافظات: في نفس اليوم أو تاني يوم.
   الأحد بس إجازة (الجمعة فيه توصيل). ====== */
const SAME_DAY_CUTOFF = 18;
const SAME_DAY_GOVS = ['القاهرة', 'الجيزة'];
function isSameDayGov(gov) { return SAME_DAY_GOVS.includes(String(gov || '').trim()); }
// lead = أيام تجهيز/تصنيع القطعة قبل الشحن (من إعداد المنتج) — بتتحسب أيام شغل (من غير الأحد)
function deliveryWindow(lead = 0) {
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo' }));
  const offDay = (x) => x.getDay() === 0; // الأحد إجازة
  const fmt = (x) => x.toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  lead = Math.max(0, Math.floor(Number(lead) || 0));
  // القاهرة والجيزة
  const today = !lead && !offDay(now) && now.getHours() < SAME_DAY_CUTOFF;
  const d = new Date(now);
  if (lead) { let n = 0; while (n < lead) { d.setDate(d.getDate() + 1); if (!offDay(d)) n++; } }
  else if (!today) { do { d.setDate(d.getDate() + 1); } while (offDay(d)); }
  const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);
  const rel = (x) => x.toDateString() === now.toDateString() ? (LANG === 'en' ? 'today' : 'النهارده')
    : x.toDateString() === tomorrow.toDateString() ? (LANG === 'en' ? 'tomorrow' : 'بكرة') : fmt(x);
  const label = rel(d);
  const mins = (SAME_DAY_CUTOFF * 60) - (now.getHours() * 60 + now.getMinutes());
  // باقي المحافظات: نفس يوم القاهرة أو أول يوم توصيل بعده
  const d2 = new Date(d); do { d2.setDate(d2.getDate() + 1); } while (offDay(d2));
  return {
    today, label, lead, cutoffH: today ? Math.floor(mins / 60) : 0, cutoffM: today ? mins % 60 : 0,
    farFrom: label, farTo: rel(d2),
  };
}

/* ====== 🌐 كارت الجملة (FixIt Trade) — كارت تاجر فيه التفاصيل اللي بيقرر بيها ======
   صورة أصغر (أو لوحة موديل بدل الأيقونة الكبيرة)، جدول مواصفات (الموديلات/الكود/المتاح/التوريد)،
   سعر الوحدة واضح + أحسن سعر بالكمية، وزرار "أضف للطلب" عريض. */
function wsCard(p) {
  const out = p.stock <= 0;
  const fits = ((p.fits && p.fits.length) ? p.fits : (p.models || []).filter((m) => m && m !== '—'));
  const src = firstImage(p);
  const brand = String(p.brand || '').toUpperCase().includes('MINI') ? 'MINI' : 'BMW';
  const plate = `<div class="ws-plate ws-plate-${brand.toLowerCase()}">
      <span class="ws-plate-brand">${brand}</span>
      <span class="ws-plate-model">${esc((fits[0] || '').toUpperCase())}</span>
      <span class="ws-plate-ic">${categoryIcon(p.category)}</span>
    </div>`;
  const media = src
    ? `<img class="card-img ws-img" src="${esc(imgSized(src, 480))}" alt="${esc(pname(p))}" loading="lazy" decoding="async" onerror="this.outerHTML=this.nextElementSibling.innerHTML">`
      + `<template>${plate}</template>`
    : plate;
  const tiers = wsTiers();
  const best = tiers.length > 1 && !wsLocked() ? tiers[tiers.length - 1] : null;
  const bestUnit = best && dispPrice(p) !== null ? tierUnit(p, best.min) : null;
  const note = deliveryNote(p);
  const en = LANG === 'en';
  const row = (k, v) => v ? `<div class="ws-spec"><span>${k}</span><b>${v}</b></div>` : '';
  const cbm = (p.lengthCm && p.widthCm && p.heightCm) ? (p.lengthCm * p.widthCm * p.heightCm / 1e6) : Number(p.cbm) || 0;
  return `
  <a class="card ws-card ${out ? 'card-out' : ''}" href="${productUrl(p)}">
    <div class="card-img-wrap ws-media">
      ${media}
      ${isNewArrival(p) && !p.cashFest && !p.flash ? `<span class="new-ribbon">${t('new_arrival')}</span>` : ''}
      ${p.stock > 0 && p.stock <= 2 ? `<span class="ws-low">⏳ ${t('low_left', { n: p.stock })}</span>` : ''}
    </div>
    <div class="card-body ws-body">
      <div class="card-badges">
        ${conditionBadge(p)}
        <span class="badge badge-brand">${esc(p.brand)}</span>
        ${p.category ? `<span class="badge badge-supplier">${esc(p.category)}</span>` : ''}
      </div>
      <h3 class="card-title">${esc(pname(p))}</h3>
      <div class="ws-specs">
        ${row(en ? 'Fits' : 'بتركب على', fits.slice(0, 4).map((m) => esc(String(m).toUpperCase())).join(' · '))}
        ${row('SKU', p.sku ? `<span class="mono">${esc(p.sku)}</span>` : '')}
        ${row(en ? 'In stock' : 'المتاح', p.stock > 0 ? (en ? `${p.stock} pcs` : `${p.stock} قطعة`) : '')}
        ${row(en ? 'Lead time' : 'التوريد', note ? esc(note) : (p.stock > 0 ? (en ? 'Ready to ship' : 'جاهز للشحن') : ''))}
        ${row('CBM', cbm > 0 ? `<span class="mono">${cbm.toFixed(3)} م³</span>` : '')}
      </div>
      <div class="ws-price">
        <div>
          <small>${en ? 'Unit price' : 'سعر القطعة'}</small>
          ${priceBlock(p)}
        </div>
        ${bestUnit !== null && best.off > 0 ? `<div class="ws-best"><small>${en ? `${best.min}+ pcs` : `من ${best.min} قطع`}</small><b>${money(bestUnit)}</b></div>` : ''}
      </div>
      ${out
        ? `<span class="stock-out ws-out">${t('out_stock')}</span>`
        : `<button class="add-btn ws-add" data-id="${esc(p.id)}">${en ? '＋ Add to order' : '＋ أضف للطلب'}</button>`}
    </div>
  </a>`;
}

// 🚚 شحنة جاية: القطعة خلصت بس تقدر تتحجز من الشحنة اللي جاية
function incomingOf(p) {
  const i = p && p.incoming;
  if (!i || !Date.parse(i.eta)) return null;
  const left = Math.max(0, (Number(i.qty) || 0) - (Number(i.reserved) || 0));
  return { ...i, left, days: Math.ceil((new Date(i.eta).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5) };
}
function preorderable(p) { const i = incomingOf(p); return Boolean(!isWholesale() && !(Number(p.stock) > 0) && i && i.left > 0); }
function etaText(i) {
  const en = LANG === 'en';
  if (!i) return { d: '', rel: '' };
  const d = new Date(i.eta).toLocaleDateString(en ? 'en-GB' : 'ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });
  const rel = i.days <= 0 ? (en ? 'today' : 'النهارده') : i.days === 1 ? (en ? 'tomorrow' : 'بكره') : en ? `in ${i.days} days` : `بعد ${i.days} يوم`;
  return { d, rel };
}
// عميل بيحجز من شحنة جاية: نعامل «المتاح للحجز» كأنه المخزون (السيرفر بيتأكد تاني)
function asPreorder(p) { if (!preorderable(p)) return p; const i = incomingOf(p); return { ...p, stock: i.left, _pre: i }; }
function productCard(p) {
  if (isWholesale()) return wsCard(p);
  const pre = preorderable(p) ? incomingOf(p) : null;
  const out = p.stock <= 0 && !pre;
  const discount = !isWholesale() && p.oldPrice > p.price ? Math.round((1 - p.price / p.oldPrice) * 100) : 0;
  return `
  <a class="card ${out ? 'card-out' : ''}" href="${productUrl(p)}">
    <div class="card-img-wrap">
      ${productImage(p)}
      ${p.flash && flashLiveNow() && FLASH.boost && FLASH.boost.buyNow && !(p.positions && p.positions.length) && !(p.partNumbers && p.partNumbers.length > 1) && !(p.variants && p.variants.length) && p.stock > 0 ? `<span class="buy-now" role="button" data-buynow="${esc(p.id)}">⚡ ${LANG === 'en' ? 'Buy now' : 'اشتري دلوقتي'}</span>` : ''}
      ${p.cashFest ? `<span class="discount-tag flash-tag cash-tag">💰 ${p.cashFest.pct}% ${LANG === 'en' ? 'cashback' : 'كاش باك'}</span>` : p.cashSoon ? `<span class="discount-tag flash-tag soon">💰 ${p.cashSoon.pct}% ${LANG === 'en' ? 'soon' : 'قريب'}</span>` : p.flashSoon ? `<span class="discount-tag flash-tag soon">⏳ -${p.flashSoon.pct}% ${LANG === 'en' ? 'soon' : 'قريب'}</span>` : p.flash ? `<span class="discount-tag flash-tag">⚡ -${p.flash.pct}%</span>` : p.tier || p.tierSoon ? tierTag(p) : discount ? `<span class="discount-tag">${LANG === 'en' ? discount + '% ' + t('discount') : t('discount') + ' ' + discount + '%'}</span>` : ''}
      ${isNewArrival(p) && !p.cashFest && !p.flash ? `<span class="new-ribbon">${t('new_arrival')}</span>` : ''}
      ${productMedia(p).some((m) => m.type === 'video') ? `<span class="video-tag">▶ ${LANG === 'en' ? 'Video' : 'فيديو'}</span>` : ''}
      <button type="button" class="card-wish ${inWishlist(p.id) ? 'on' : ''}" data-wish="${esc(p.id)}" aria-label="${LANG === 'en' ? 'Save' : 'المفضلة'}">${inWishlist(p.id) ? '❤️' : '🤍'}</button>
      ${pre ? `<span class="pre-tag">🚚 ${LANG === 'en' ? `Pre-order · arrives ${etaText(pre).rel}` : `احجزها · توصل ${etaText(pre).rel}`}</span>` : ''}
    </div>
    <div class="card-body">
      <div class="card-badges">
        ${conditionBadge(p)}
        <span class="badge badge-brand">${esc(p.brand)}</span>
        ${p.supplier ? `<span class="badge badge-supplier" title="${t('supplier')}">${esc(p.supplier)}</span>` : ''}
        ${p.stock > 0 && p.stock <= 2 ? `<span class="badge badge-low">${t('low_left', { n: p.stock })}</span>` : ''}
        ${p.stock > 0 ? cashbackBadge(p) : ''}
      </div>
      <h3 class="card-title">${esc(pname(p))}</h3>
      ${fitsCar(p) === true ? `<div class="fit-badge">✅ ${t('fits_yours')}</div>` : ''}
      <div class="card-models">${((p.fits && p.fits.length) ? p.fits : p.models.filter((m) => m && m !== '—')).slice(0, 6).map((m) => esc(m)).join(' • ')}</div>
      ${p.ratingCount ? `<div class="card-rating">${starsHtml(p.ratingAvg, p.ratingCount)}</div>` : ''}
      ${isWholesale() && !wsLocked() && dispPrice(p) !== null && wsTiers().length > 1
        ? `<div class="tier-hint">📊 ${t('tier_hint')}</div>` : ''}
      ${deliveryBadge(p, 'card-delivery')}
      <div class="card-footer">
        <div class="card-price">
          ${priceBlock(p)}
          ${tierLine(p)}
          ${p.cashSoon && Number(p.price) > 0 ? `<div class="cash-line">💰 ${LANG === 'en' ? `${money(Math.round(p.price * p.cashSoon.pct / 100))} credit back when it starts` : `هترجعلك ${money(Math.round(p.price * p.cashSoon.pct / 100))} رصيد لما يبدأ`}</div>` : ''}
          ${p.cashFest ? `<div class="cash-line">💰 ${LANG === 'en' ? `+${money(Math.round(p.price * p.cashFest.pct / 100))} credit back` : `+ ${money(Math.round(p.price * p.cashFest.pct / 100))} رصيد كاش باك`}</div>` : ''}
        </div>
        ${out
          ? `<span class="stock-out">${t('out_stock')}</span>`
          : `<button class="btn-icon add-btn" data-id="${esc(p.id)}" title="${t('add_cart')}" aria-label="${t('add_cart')}">${uiIc('plus')}</button>`}
      </div>
    </div>
  </a>`;
}

// 🔧 كارت الاكسسوار في «كل القطع» والبحث — بيفتح صفحة الاكسسوار نفسها
function accUrl(a) { return '/accessories/' + encodeURIComponent(a.id); }
function accPrice(a) { return Number(a.price) > 0 ? money(Number(a.price)) : t('price_request'); }
// 🎯 سعر وعلامة العرض على الاكسسوار
function accPriceHtml(a) {
  return a.accDeal && a.oldPrice > a.price ? `<b>${money(a.price)}</b> <del class="muted" style="font-size:.8em;font-weight:500;">${money(a.oldPrice)}</del>` : `<b>${accPrice(a)}</b>`;
}
function accDealTag(a) {
  const en = LANG === 'en';
  return a.accDeal ? `<span class="discount-tag">-${a.accDeal.pct}%</span>` : a.accSoon ? `<span class="discount-tag">⏳ -${a.accSoon.pct}% ${en ? 'soon' : 'قريب'}</span>` : '';
}
function accessoryCard(a) {
  const en = LANG === 'en';
  const name = en && a.nameEn ? a.nameEn : a.name;
  return `
  <a class="card" href="${accUrl(a)}">
    <div class="card-img-wrap"><img src="${esc(a.image)}" alt="${esc(name)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;">${accDealTag(a)}</div>
    <div class="card-body">
      <div class="card-badges"><span class="badge badge-brand">${esc(a.brand || '')}</span><span class="badge badge-new">${en ? 'Accessory' : 'اكسسوار'}</span></div>
      <h3 class="card-title">${esc(name)}</h3>
      <div class="card-models">${(a.models || []).slice(0, 6).map((m) => esc(m)).join(' • ')}</div>
      <div class="card-footer"><div class="card-price">${accPriceHtml(a)}</div></div>
    </div>
  </a>`;
}
let _accCardsPromise = null;
function accCards() {
  if (!_accCardsPromise) {
    _accCardsPromise = api('/accessories?action=cards')
      .then((r) => (r && Array.isArray(r.cards) ? r.cards : []))
      .catch(() => []);
  }
  return _accCardsPromise;
}
// 🔤 توحيد عربي للبحث: شيل التشكيل، وّحد أ/ا وى/ي وة/ه، وحوّل الأرقام العربي
function arNorm(v) {
  return String(v == null ? '' : v)
    .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه')
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .toLowerCase().replace(/\s+/g, ' ').trim();
}
function accMatches(a, q) {
  const t2 = arNorm(q);
  if (!t2) return true;
  const hay = arNorm([a.name, a.nameEn, a.oem, a.brand, ...(a.models || [])].join(' '));
  return t2.split(' ').filter(Boolean).every((w) => hay.includes(w));
}

/* ==================== 🔥 تنبيه السلة وقت العروض: آخر قطعة + العرض بيخلص ==================== */
function dealSiteLive() { return !isWholesale() && !/admin/.test(location.pathname) && (flashLiveNow() || tierState() === 'live'); }
// نهاية العرض على القطعة دي بالذات (ms) — 0 = مش في عرض شغّال أو من غير نهاية
function dealEndOf(p) {
  const d = p && (p.flash || p.cashFest || p.tier); if (!d) return 0;
  const ends = (p.tier && d === p.tier ? [d.discEndsAt, d.cashEndsAt] : [d.endsAt]).map((x) => Date.parse(x || '') || 0).filter(Boolean);
  const e = ends.length ? Math.max(...ends) : Date.parse(d.endsAt || '') || 0;
  return e > nowSrv() ? e : 0;
}
let _nxT = null;
function nudgeSheet({ kicker, title, sub, img, end, cta, later }, onClose) {
  document.querySelectorAll('.nx').forEach((x) => x.remove()); clearInterval(_nxT);
  const en = LANG === 'en', el = document.createElement('div');
  el.className = 'nx'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title);
  el.innerHTML = `<button type="button" class="nx-x" aria-label="${en ? 'Close' : 'اقفل'}">✕</button>
    <div class="nx-top">${img ? `<img src="${esc(img)}" alt="" onerror="this.remove()">` : ''}<div><small>${kicker}</small><b>${title}</b><p>${sub}</p></div></div>
    ${end ? `<div class="nx-cd"><span>${en ? 'Deal ends in' : 'العرض بيخلص بعد'}</span><b dir="ltr">${cdText(end - nowSrv())}</b></div>` : ''}
    <div class="nx-go"><a class="btn" href="/cart.html#checkout">${cta || (en ? 'Complete my order' : 'كمّل الطلب')} ←</a><button type="button" class="nx-later">${later || (en ? 'Keep shopping' : 'أكمّل تسوّق')}</button></div>`;
  document.body.appendChild(el); document.body.classList.add('nx-on');
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  const close = () => { if (!el.isConnected || el._c) return; el._c = 1; clearInterval(_nxT); document.removeEventListener('keydown', key); document.body.classList.remove('nx-on'); el.classList.remove('on'); setTimeout(() => el.remove(), 260); if (onClose) onClose(); };
  const key = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', key);
  el.querySelector('.nx-x').onclick = close; el.querySelector('.nx-later').onclick = close;
  if (end) _nxT = setInterval(() => { const l = end - nowSrv(); if (l <= 0) return close(); el.querySelector('.nx-cd b').textContent = cdText(l); }, 1000);
}
// بيتأكد من المخزون الحقيقي من السيرفر وقت الإضافة — «آخر قطعة» مابتتقالش غير لو فاضل واحدة فعلًا
async function cartNudge(id, held, after) {
  const en = LANG === 'en';
  const [p, h] = await Promise.all([api('/products?id=' + encodeURIComponent(id)).catch(() => null), held]);
  const end = dealEndOf(p), deal = p && (p.flash || p.cashFest || p.tier);
  if (!p || !deal) return after();
  try { const m = JSON.parse(sessionStorage.getItem('fx_deal') || '{}'); m[id] = end; sessionStorage.setItem('fx_deal', JSON.stringify(m)); } catch {}
  const last = Number(p.stock) === 1, until = h && Number(h.until) > nowSrv() ? Number(h.until) : 0;
  if (!last && !end) return after();
  const mins = until ? Math.max(1, Math.round((until - nowSrv()) / 6e4)) : 0;
  const price = p.flash && Number(p.oldPrice) > Number(p.price) ? (en ? `Now ${money(p.price)} instead of ${money(p.oldPrice)}.` : `دلوقتي ${money(p.price)} بدل ${money(p.oldPrice)}.`) : '';
  const sub = last
    ? (mins ? (en ? `We're holding it for you for ${mins} min — after that someone else can buy it.` : `حجزناهالك ${mins} دقيقة — بعدها أي حد تاني يقدر يشتريها.`)
      : (en ? "It's yours only once you place the order — someone else could buy it first." : 'مش بتبقى بتاعتك غير لما تأكّد الطلب — ممكن تتباع لحد تاني قبلك.'))
    : (en ? 'Order before the timer ends to keep the deal.' : 'أكّد طلبك قبل ما العداد يخلص عشان العرض مايروحش عليك.');
  const t0 = document.querySelector('.toast'); if (t0) t0.classList.remove('show');
  trackEvent('cart_nudge', { pid: id, last: last ? 1 : 0 });
  nudgeSheet({ kicker: last ? (en ? '🔥 Last one' : '🔥 آخر قطعة') : (en ? '✓ Added to cart' : '✓ اتضافت للسلة'), title: last ? (en ? 'This is the last one we have' : 'دي آخر قطعة عندنا') : esc(pname(p)), sub: (last ? esc(pname(p)) + '<br>' : '') + [price, sub].filter(Boolean).join(' '), img: firstImage(p) || '', end }, after);
}
// ⏰ تذكير واحد قبل نهاية العرض بربع ساعة — للي في سلته قطعة من العرض فعلًا
function dealReminder() {
  if (!dealSiteLive() || !boostOn('nudge') || /cart\.html/.test(location.pathname) || document.querySelector('.nx,.fx-exit,.wa-ask')) return;
  let m = {}; try { m = JSON.parse(sessionStorage.getItem('fx_deal') || '{}'); } catch {}
  const c = getCart(), n = nowSrv(), ids = Object.keys(c).filter((id) => m[id] > n && m[id] - n <= 15 * 6e4);
  if (!ids.length) return;
  const end = Math.min(...ids.map((id) => m[id])), en = LANG === 'en';
  try { if (sessionStorage.getItem('fx_deal_rem') === String(end)) return; sessionStorage.setItem('fx_deal_rem', String(end)); } catch {}
  nudgeSheet({ kicker: en ? '⏰ Almost over' : '⏰ العرض قرّب يخلص', title: en ? 'Your cart still has the deal' : 'سلتك لسه فيها سعر العرض', sub: en ? `${ids.length} deal item(s) in your cart — after the timer the normal price is back.` : `في سلتك ${ids.length === 1 ? 'قطعة' : ids.length === 2 ? 'قطعتين' : ids.length + ' قطع'} من العرض — بعد العداد السعر بيرجع عادي.`, end, later: en ? 'Later' : 'بعدين' });
}
if (!/admin/.test(location.pathname)) setInterval(dealReminder, 20000);

/* ==================== 🧩 لوحة جانبية: اكسسوارات الموديل اللي العميل بيدوّر عليه ==================== */
// «e90» · «طقم تيل E90» · «اي ٩٠» → E90 (كود شاسيه عندنا له اكسسوارات بس)
function chassisIn(text, known) {
  const s = arNorm(text).toUpperCase().replace(/(^|\s)(?:اي|ايه)\s*(?=\d\d(?!\d))/g, '$1E').replace(/(^|\s)اف\s*(?=\d\d(?!\d))/g, '$1F').replace(/(^|\s)جي\s*(?=\d\d(?!\d))/g, '$1G').replace(/(^|\s)ار\s*(?=\d\d(?!\d))/g, '$1R');
  return (s.match(/(?<![A-Z0-9])[EFGRUIJ]\s?\d\d(?!\d)/g) || []).map((c) => c.replace(/\s/g, '')).find((c) => known.has(c)) || '';
}
let _apSeq = 0;
async function accPanel(text, tabOnly) {
  const seq = ++_apSeq, drop = () => document.querySelectorAll('.ap,.ap-tab').forEach((x) => x.remove());
  if (isWholesale() || !text) return drop();
  const cards = await accCards(); if (seq !== _apSeq) return;
  const up = (a) => (a.fits || []).map((c) => String(c).trim().toUpperCase());
  const code = chassisIn(text, new Set(cards.flatMap(up)));
  if (!code) return drop();
  const cur = document.querySelector('.ap'); if (cur && cur.dataset.code === code) return;
  drop();
  const en = LANG === 'en', list = cards.filter((a) => up(a).includes(code)).sort((a, b) => (b.accDeal ? 1 : 0) - (a.accDeal ? 1 : 0) || (a.price > 0 ? 0 : 1) - (b.price > 0 ? 0 : 1) || a.sort - b.sort);
  const all = (window.Capacitor ? '/accessories.html' : '/accessories') + '?code=' + encodeURIComponent(code);
  const mem = (v) => { try { if (v === undefined) return sessionStorage.getItem('fx_ap') || ''; sessionStorage.setItem('fx_ap', v); } catch {} return ''; };
  try { sessionStorage.setItem('fx_code', code); } catch {}
  const el = document.createElement('aside');
  el.className = 'ap'; el.dataset.code = code; el.setAttribute('aria-label', en ? `Accessories for ${code}` : `اكسسوارات ${code}`); el.inert = true;
  el.innerHTML = `<header><div><small>${en ? 'Made for your car' : 'على مقاس عربيتك'}</small><b>${en ? `<bdi>${code}</bdi> accessories` : `اكسسوارات <bdi>${code}</bdi>`}</b></div><button type="button" class="ap-x" aria-label="${en ? 'Close' : 'اقفل'}">✕</button></header>
    <div class="ap-list">${list.slice(0, 6).map((a) => `<a class="ap-i" href="${accUrl(a)}"><span class="ap-im"><img src="${esc(a.image)}" alt="" loading="lazy">${accDealTag(a)}</span><span class="ap-t"><span>${esc(en && a.nameEn ? a.nameEn : a.name)}</span>${accPriceHtml(a)}</span></a>`).join('')}</div>
    <a class="ap-all" href="${all}">${en ? `See all ${code} accessories` : `شوف كل اكسسوارات ${code}`} <b>${list.length}</b></a>`;
  const tab = document.createElement('button');
  tab.type = 'button'; tab.className = 'ap-tab'; tab.innerHTML = `${en ? 'Accessories' : 'اكسسوارات'} <bdi>${code}</bdi>`;
  document.body.append(el, tab);
  const open = (on) => { el.classList.toggle('on', on); el.inert = !on; tab.classList.toggle('on', !on); };
  el.querySelector('.ap-x').onclick = () => { mem(code); open(false); tab.focus({ preventScroll: true }); };
  tab.onclick = () => { mem(''); open(true); trackEvent('acc_panel_open', { code }); };
  el.addEventListener('keydown', (e) => { if (e.key === 'Escape') el.querySelector('.ap-x').click(); });
  el.addEventListener('click', (e) => { if (e.target.closest('a')) trackEvent('acc_panel_click', { code }); });
  // قفلها قبل كده للموديل ده؟ تفضل علامة صغيرة على الجنب لحد ما يفتحها هو
  setTimeout(() => { if (seq === _apSeq && el.isConnected) open(!tabOnly && mem() !== code); }, tabOnly ? 600 : 1200);
}
// في صفحة القطعة: علامة صغيرة بس، لو كان بيدوّر على موديل قبلها
document.addEventListener('DOMContentLoaded', () => {
  if (!/^\/(product\.html|products?\/)/.test(location.pathname)) return;
  let c = ''; try { c = sessionStorage.getItem('fx_code') || ''; } catch {}
  if (c) accPanel(c, true);
});

// ❤️ زرار المفضلة على كارت القطعة
document.addEventListener('click', (e) => {
  const w = e.target.closest('.card-wish');
  if (!w) return;
  e.preventDefault(); e.stopPropagation();
  const on = toggleWishlist(w.dataset.wish);
  document.querySelectorAll(`.card-wish[data-wish="${CSS.escape(w.dataset.wish)}"]`).forEach((b) => { b.classList.toggle('on', on); b.textContent = on ? '❤️' : '🤍'; });
});
// زرار الإضافة للسلة داخل الكروت
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.add-btn');
  if (btn) {
    e.preventDefault();
    addToCart(btn.dataset.id, 1);
  }
});

// كروت تحميل هيكلية (Skeleton) بدل نص "جاري التحميل"
function skeletonCards(n = 8) {
  return Array.from({ length: n }, () => `
    <div class="card skeleton-card">
      <div class="sk sk-img"></div>
      <div class="card-body">
        <div class="sk sk-line" style="width: 40%;"></div>
        <div class="sk sk-line" style="width: 85%;"></div>
        <div class="sk sk-line" style="width: 60%;"></div>
      </div>
    </div>`).join('');
}

// ظهور تدريجي للعناصر مع السكرول
function initReveal() {
  if (!('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('shown'); io.unobserve(e.target); }
    });
  }, { threshold: 0.08 });
  const observeAll = () => document.querySelectorAll('.card:not(.shown), .feature:not(.shown), .cat-card:not(.shown)').forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });
  observeAll();
  new MutationObserver(observeAll).observe(document.body, { childList: true, subtree: true });
}
document.addEventListener('DOMContentLoaded', initReveal);

function toast(msg, action) {
  let el = document.querySelector('.toast');
  if (!el) {
    el = document.createElement('div');
    el.className = 'toast';
    document.body.appendChild(el);
  }
  el.textContent = msg;
  if (action) {
    const a = document.createElement('a');
    a.href = action.href; a.textContent = action.label; a.className = 'toast-action';
    el.appendChild(a);
  }
  el.classList.toggle('has-action', !!action);
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), action ? 4000 : 2200);
}

function waLink(text) {
  return `https://wa.me/${waNumber()}?text=${encodeURIComponent(text)}`;
}

/* ---------- البحث الفوري في الهيدر ---------- */
function initHeaderSearch() {
  const input = document.getElementById('hdr-search');
  const box = document.getElementById('hdr-suggest');
  if (!input || !box) return;
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 2) { box.classList.remove('open'); return; }
    timer = setTimeout(async () => {
      try {
        const all = await api('/products?q=' + encodeURIComponent(q));
        const results = wsCatalogFilter(all).slice(0, 6);
        // 🔧 الاكسسوارات بتظهر في البحث برضه
        const accs = (await accCards()).filter((a) => accMatches(a, q)).slice(0, 4);
        const accHtml = accs.map((a) => `
            <a href="${accUrl(a)}" class="suggest-item">
              <span class="suggest-icon">🔧</span>
              <span class="suggest-name">${esc(LANG === 'en' && a.nameEn ? a.nameEn : a.name)}<small>${(a.models || []).map((m) => esc(m)).join(' • ')}</small></span>
              <b>${accPrice(a)}</b>
            </a>`).join('');
        // 🔁 مش موجودة في الفرع ده بس موجودة في الفرع التاني → نقول ونوديه هناك (بدل «مفيش نتايج»)
        const other = (all || []).filter(isWholesale() ? wsInEgyptBranch : wsInUaeBranch).filter((p) => !p._near);
        input.dataset.other = !results.length && other.length ? (isWholesale() ? 'retail' : 'wholesale') : '';
        trackSearch(q, results[0] && results[0]._near ? 0 : results.length);
        const otherHtml = !results.length && other.length ? `<div class="suggest-empty" style="text-align:start;">${isWholesale()
            ? (LANG === 'en' ? `🇪🇬 Found ${other.length} result(s) in the Egypt store` : `🇪🇬 لقينا ${other.length} نتيجة في متجر مصر`)
            : (LANG === 'en' ? `🇦🇪 Found ${other.length} result(s) in UAE wholesale` : `🇦🇪 لقينا ${other.length} نتيجة في جملة الإمارات`)}</div>` + other.slice(0, 4).map((p) => `
            <a href="${productUrl(p)}" class="suggest-item" data-mode-to="${isWholesale() ? 'retail' : 'wholesale'}">
              <span class="suggest-icon">${categoryIcon(p.category)}</span>
              <span class="suggest-name">${esc(pname(p))}<small>${(p.models || []).map(esc).join(' • ')}</small></span>
              <b>${isWholesale() ? '🇪🇬' : '🇦🇪'}</b>
            </a>`).join('') : '';
        box.innerHTML = otherHtml ? otherHtml : (results.length || accs.length)
          ? (results[0] && results[0]._near ? `<div class="suggest-empty" style="padding:6px 10px;">🔎 ${LANG === 'en' ? 'Closest results' : 'أقرب نتايج'} — <a href="/shop.html?q=${encodeURIComponent(q)}">${LANG === 'en' ? 'not it? request it' : 'مش هي؟ اطلبها'}</a></div>` : '') + results.map((p) => `
            <a href="${productUrl(p)}" class="suggest-item">
              <span class="suggest-icon">${categoryIcon(p.category)}</span>
              <span class="suggest-name">${esc(pname(p))}<small>${p.models.map(esc).join(' • ')}</small></span>
              <b>${wsLocked() ? '🔒' : (dispPrice(p) === null ? t('price_request') : money(dispPrice(p)))}</b>
            </a>`).join('') + accHtml + `<a class="suggest-all" href="/shop.html?q=${encodeURIComponent(q)}">${t('suggest_all')}</a>`
          : `<div class="suggest-empty">${t('suggest_none')} "${esc(q)}"
              <a class="btn btn-sm" style="display:block;margin-top:8px;text-align:center;" href="/shop.html?q=${encodeURIComponent(q)}">📩 ${LANG === 'en' ? 'Can\'t find it? Request it — we\'ll source it' : 'مش لاقيها؟ اطلبها — هنوفّرهالك'}</a>
              <a class="btn btn-sm btn-green" style="display:block;margin-top:6px;text-align:center;" target="_blank" rel="noopener" href="${waLink(LANG === 'en' ? `Hi FixIt 👋\nI'm looking for: ${q}\nChassis number (VIN): ` : `أهلاً FixIt 👋\nبدوّر على: ${q}\nرقم الشاسيه (VIN): `)}">💬 ${LANG === 'en' ? 'Send part name or VIN on WhatsApp' : 'ابعت اسم القطعة أو رقم الشاسيه على واتساب'}</a></div>`;
        box.classList.add('open');
      } catch {}
    }, 300);
  });
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    // لو النتايج في الفرع التاني بس → نحوّل للفرع ده ونفتح البحث هناك
    if (input.dataset.other) try { localStorage.setItem('mode', input.dataset.other); } catch {}
    location.href = '/shop.html?q=' + encodeURIComponent(input.value.trim());
  });
  // ضغطة على نتيجة من الفرع التاني → نحوّل الفرع الأول
  box.addEventListener('click', (e) => {
    const a = e.target.closest('[data-mode-to]');
    if (a) try { localStorage.setItem('mode', a.dataset.modeTo); } catch {}
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.hdr-search-wrap')) box.classList.remove('open');
  });
}

/* ---------- الهيدر والفوتر ---------- */
function siteName() { return LANG === 'en' ? SITE.name : SITE.nameAr + ' FixIt'; }

function logoHtml() {
  // لو الاسم اتغير من الإعدادات نعرضه زي ما هو، غير كده نعرض FixIt بتلوين مميز
  if (SITE.name && SITE.name !== 'FixIt') return esc(SITE.name);
  return 'Fix<em>It</em>';
}

// 🅵🅸🆇🅸🆃 لوجو FixIt الرسمي (SVG) — أزرق بحدود بيضا زي يافطة المحل، والـ X مثلثات
function fixitLogoMark(h = 34) {
  // 🏷️ اللوجو الرسمي (FIXIT · BMW SPARE PARTS) — أسود/أزرق، وبيتقلب أبيض لوحده على الخلفيات الغامقة
  return `<img class="fixit-mark" src="/assets/logo-fixit.png?v=2" alt="FixIt — BMW Spare Parts" height="${Math.round(h * 1.25)}" style="height:${Math.round(h * 1.25)}px;width:auto;display:block;flex:0 0 auto;">`;
}

// ✏️ أيقونات خطية موحّدة للواجهة (بدل الإيموجي) — 24×24
const UI_IC = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  cart: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20" r="1.3"/><circle cx="17" cy="20" r="1.3"/>',
  car: '<path d="M5 16v2M19 16v2M3 13l2-6a2 2 0 0 1 2-1.4h10A2 2 0 0 1 19 7l2 6v3H3z"/><path d="M3 13h18"/><circle cx="7.5" cy="15.5" r=".8"/><circle cx="16.5" cy="15.5" r=".8"/>',
  phone: '<path d="M5 4h3l2 5-2 1.5a11 11 0 0 0 5.5 5.5L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
  wa: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1a4 4 0 0 1-2-2l1-1-1-2z"/>',
  truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="17" r="1.8"/><circle cx="17" cy="17" r="1.8"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
function uiIc(k, cls = 'ui-ic') {
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${UI_IC[k] || ''}</svg>`;
}

function renderLayout(active = '') {
  window._layoutRendered = true;
  window._active = active;
  const user = currentUser();
  const otherLang = LANG === 'ar' ? 'en' : 'ar';
  // صفحات الاكسسوارات ليها مواعيدها (٤٨ ساعة استلام / ٣ أيام شحن)، فبنستبدل بانر «نفس اليوم»
  // اللي خاص بالمتجر العادي عشان العميل ما يشوفش وعدين مختلفين على نفس الشاشة.
  const accPage = /^\/(accessories(\/.*)?|accessory|acc-order)(\.html)?$/.test(location.pathname);
  const accTopbar = LANG === 'en'
    ? 'Accessories: pickup from our Nasr City branch within 48 hours, or delivery anywhere in Egypt in 3 days'
    : 'اكسسوارات: استلام من فرع مدينة نصر خلال ٤٨ ساعة أو شحن لكل المحافظات في ٣ أيام';
  const topbarMsg = isWholesale()
    ? `🇦🇪 ${t('ws_topbar')}`
    : (accPage ? accTopbar
      : ((LANG === 'en' ? SETTINGS.topbarEn : SETTINGS.topbarAr) ||
        `${t('topbar')} ${SITE.freeShippingOver ? `— ${t('topbar_free')} ${money(SITE.freeShippingOver)}` : ''}`));
  // مبدّل العملة (يظهر في الجملة فقط)
  const curSwitch = isWholesale() ? `
    <div class="cur-switch" title="${t('cur_hint')}">
      <button class="${WCUR === 'aed' ? 'active' : ''}" onclick="setWCur('aed')">${t('cur_aed')}</button>
      <button class="${WCUR === 'usd' ? 'active' : ''}" onclick="setWCur('usd')">${t('cur_usd')}</button>
    </div>` : '';
  const header = document.getElementById('site-header');
  if (header) {
    header.innerHTML = `${flashBarHtml()}
    <div class="topbar"><div class="container tb-inner">
      <span class="tb-msg">${isWholesale() ? '' : uiIc('truck')}${topbarMsg}</span>
      <span class="tb-links">
        <a class="tb-hide-m" href="${telLink()}">${uiIc('phone')}<span dir="ltr">${esc(phoneDisplay())}</span></a>
        <a class="tb-hide-m" href="${waLink(t('wa_greeting'))}" target="_blank" rel="noopener">${uiIc('wa')}${t('whatsapp')}</a>
        <span class="tb-store">
          <button type="button" class="${!isWholesale() ? 'on' : ''}" onclick="setMode('retail')">${LANG === 'en' ? 'Egypt' : 'مصر'}</button>
          <button type="button" class="${isWholesale() ? 'on' : ''}" onclick="setMode('wholesale')">${LANG === 'en' ? 'UAE Trade' : 'جملة الإمارات'}</button>
        </span>
        ${curSwitch}
        ${appBtn('top')}
        <button type="button" class="tb-lang" onclick="setLang('${otherLang}')">${uiIc('globe')}${otherLang === 'en' ? 'English' : 'عربي'}</button>
      </span>
    </div></div>
    <header class="header">
      <div class="container header-inner">
        <a class="logo ${isWholesale() ? '' : 'logo-brand'}" href="${isWholesale() ? '/trade.html' : '/'}">
          ${isWholesale()
            ? `<span class="logo-mark">🌐</span><span class="logo-text">Fix<em>It</em> <span class="trade-tag">TRADE</span><small>${LANG === 'en' ? esc(wsConf().taglineEn || '') : esc(wsConf().taglineAr || '')}</small></span>`
            : (SITE.name && SITE.name !== 'FixIt'
              ? `<span class="logo-mark">🔧</span><span class="logo-text">${logoHtml()}<small>${t('brand_tag')}</small></span>`
              : `${fixitLogoMark(34)}<small class="logo-tagline">${t('brand_tag')}</small>`)}
        </a>
        <div class="hdr-search-wrap">
          ${uiIc('search', 'ui-ic hdr-search-ic')}
          <input id="hdr-search" type="search" placeholder="${t('search_ph')}" autocomplete="off">
          <div class="hdr-suggest" id="hdr-suggest"></div>
        </div>
        <div class="header-actions">
          <button type="button" class="hdr-icon hdr-store" onclick="setMode('${isWholesale() ? 'retail' : 'wholesale'}')" title="${LANG === 'en' ? 'Switch store' : 'بدّل الفرع'}"><span class="hs-flag">${isWholesale() ? '🇪🇬' : '🇦🇪'}</span><small>${isWholesale() ? (LANG === 'en' ? 'Egypt' : 'مصر') : (LANG === 'en' ? 'UAE' : 'الإمارات')}</small></button>
          ${isWholesale() ? '' : `<button type="button" class="hdr-icon hdr-car garage-chip" onclick="openGarageModal()">${uiIc('car')}<small>${getGarage() ? esc(getGarage().model) : (LANG === 'en' ? 'My car' : 'عربيتي')}</small></button>`}
          <a class="hdr-icon" href="/account.html" title="${user ? esc(user.name) : t('login')}">
            ${uiIc('user')}<small>${user ? esc(user.name.split(' ')[0]) : t('login')}</small>
          </a>
          <a class="hdr-icon wish-link" href="/wishlist.html" title="${t('footer_wish')}">
            ${uiIc('heart')}<small>${LANG === 'en' ? 'Saved' : 'المفضلة'}</small><span class="wish-badge">0</span>
          </a>
          <a class="hdr-icon cart-link" href="/cart.html" title="${t('cart')}">
            ${uiIc('cart')}<small>${t('cart')}</small><span class="cart-badge">0</span>
          </a>
        </div>
      </div>
      <nav class="nav-bar">
        <div class="container nav" id="main-nav">
          ${isWholesale() ? `
          <a href="/trade.html" class="${active === 'trade' ? 'active' : ''}">${t('nav_trade_desk')}</a>
          <a href="/shop.html" class="${active === 'shop' ? 'active' : ''}">${t('nav_catalog')}</a>
          <a href="/shop.html?sort=newest">${t('nav_new_arrivals')}</a>
          <a href="/shop.html?brand=BMW" class="nav-prio">BMW</a>
          <a href="/shop.html?brand=MINI" class="nav-prio">MINI</a>
          <a href="/shop.html?brand=OTHER">${t('nav_all_makes')}</a>
          <a href="/trade.html#order-pad">${t('nav_quick_order')}</a>
          <a href="/trade.html#rfq">${t('nav_rfq')}</a>
          <a href="/about.html" class="${active === 'about' ? 'active' : ''}">${t('nav_about')}</a>
          <a href="/trade-terms.html" class="${active === 'terms' ? 'active' : ''}">${t('nav_terms')}</a>
          <a href="/track.html" class="${active === 'track' ? 'active' : ''}">${t('nav_track')}</a>
          ` : `
          <a href="/" class="${active === 'home' ? 'active' : ''}">${t('nav_home')}</a>
          <a href="/sale.html" class="nav-sale ${active === 'sale' ? 'active' : ''}">${!flashLiveNow() && tierState() !== 'off' ? '🎯 ' + esc((window.TIERS && TIERS.title) || (LANG === 'en' ? 'Pick your deal' : 'اختار عرضك')) : flashLiveNow() ? (isCashFest() ? '💰 ' + (LANG === 'en' ? `${FLASH.pct}% cashback` : `كاش باك ${FLASH.pct}%`) : '⚡ ' + (LANG === 'en' ? `Flash sale ${FLASH.pct}%` : `خصم ${FLASH.pct}%`)) : '🏷️ ' + (LANG === 'en' ? 'Deals' : 'العروض')}</a>
          ${window.Capacitor || LANG === 'en' ? '' : `<a href="/guide" class="nav-prio ${/^\/guide(\/|$)/.test(location.pathname) ? 'active' : ''}">📖 دليل BMW</a>`}
          ${isWholesale() ? '' : `<a href="/care.html" class="${active === 'care' ? 'active' : ''}">🧑‍🔧 ${LANG === 'en' ? 'Workshop rep' : 'مندوبك في الورشة'}</a>`}
          <a href="/shop.html" class="${active === 'shop' && !/^\/guide(\/|$)/.test(location.pathname) ? 'active' : ''}">${t('nav_shop')}</a>
          <a href="${window.Capacitor ? '/accessories.html' : '/accessories'}" class="nav-acc ${active === 'acc' ? 'active' : ''}">${LANG === 'en' ? 'Accessories & clips' : 'اكسسوارات وكلبس'}</a>
          <a href="/shop.html?brand=BMW" class="nav-prio">BMW</a>
          <a href="/shop.html?brand=MINI" class="nav-prio">MINI</a>
          <a href="/shop.html?brand=OTHER">${t('nav_all_makes')}</a>
          <a href="/track.html" class="${active === 'track' ? 'active' : ''}">${t('nav_track')}</a>
          <a href="/shop.html?condition=used">${t('nav_used')}</a>
          <a href="/shop.html?condition=new">${t('nav_new')}</a>
          <a href="/savings.html" class="nav-savings ${active === 'savings' ? 'active' : ''}">${t('nav_savings')}</a>
          <a href="/assistant.html" class="${active === 'assistant' ? 'active' : ''}">${t('nav_expert')}</a>
          `}
        </div>
      </nav>
    </header>`;
    initHeaderSearch();
    try { mountTierHero(); } catch {}
  }

  const footer = document.getElementById('site-footer');
  if (footer) {
    const wsAddr = LANG === 'en' ? esc(wsConf().addressEn || 'UAE') : esc(wsConf().addressAr || 'الإمارات');
    footer.innerHTML = `
    <footer class="footer">
      ${isWholesale() ? `
      <div class="container footer-grid">
        <div>
          <div class="logo"><span class="logo-mark">🌐</span><span class="logo-text">Fix<em>It</em> <span class="trade-tag">TRADE</span></span></div>
          <p>${t('ft_trade_about')}</p>
          <div class="ft-trust">${t('ft_trade_trust')}</div>
        </div>
        <div>
          <h4>${t('ft_trade_links')}</h4>
          <a href="/trade.html">${t('nav_trade_desk')}</a>
          <a href="/about.html">${t('nav_about')}</a>
          <a href="/shop.html">${t('nav_catalog')}</a>
          <a href="/trade.html#order-pad">${t('nav_quick_order')}</a>
          <a href="/trade.html#rfq">${t('nav_rfq')}</a>
          <a href="/trade.html#faq">${t('faq_title')}</a>
          <a href="/trade-terms.html">${t('nav_terms')}</a>
          <a href="/track.html">${t('footer_track')}</a>
        </div>
        <div>
          <h4>${t('footer_contact')}</h4>
          <a href="${telLink()}">📞 ${t('call_us')}: <span dir="ltr">${esc(phoneDisplay())}</span></a>
          <a href="${waLink(t('wa_greeting'))}" target="_blank" rel="noopener">💬 ${t('whatsapp')}: <span dir="ltr">${esc(phoneDisplay())}</span></a>
          <span>⚡ ${t('reply_fast')}</span>
          ${wsConf().email ? `<a href="mailto:${esc(wsConf().email)}" dir="ltr" style="text-align:start;">✉️ ${esc(wsConf().email)}</a>` : ''}
          <span>📍 ${wsAddr}</span>
          <a href="/account.html">${t('ws_account_title')}</a>
        </div>
      </div>` : `
      <div class="container footer-grid">
        <div>
          <div class="logo logo-brand">${SITE.name && SITE.name !== 'FixIt' ? `<span class="logo-mark">🔧</span><span class="logo-text">${logoHtml()}</span>` : fixitLogoMark(32)}</div>
          <p>${LANG === 'en' ? esc(SITE.sloganEn) : esc(SITE.slogan)}. ${t('footer_desc')}</p>
          <div class="pay-badges">${t('pay_badges')}</div>
        </div>
        <div>
          <h4>${t('footer_shop')}</h4>
          <a href="/shop.html">${t('footer_all')}</a>
          <a href="/shop.html?brand=BMW">${t('footer_bmw')}</a>
          <a href="/shop.html?brand=MINI">${t('footer_mini')}</a>
          <a href="/wishlist.html">${t('footer_wish')}</a>
          ${window.Capacitor ? '' : [['brakes', 'فرامل'], ['suspension', 'عفشة وتعليق'], ['engine', 'محرك'], ['electrical', 'كهرباء وإشعال'], ['cooling', 'تبريد'], ['filters', 'فلاتر وصيانة']]
            .map(([s, c]) => `<a href="/parts/${s}">${catName(c)}</a>`).join('')}
        </div>
        <div>
          <h4>${t('footer_service')}</h4>
          <a href="/request.html">${t('req_link')}</a>
          <a href="/track.html">${t('footer_track')}</a>
          <a href="/account.html">${t('footer_account')}</a>
          <a href="/policies.html">${t('footer_policies')}</a>
          <a href="/assistant.html">${t('footer_expert')}</a>
          ${window.Capacitor ? '' : `<a href="/guide">${LANG === 'en' ? 'BMW & MINI guides' : 'دليل أعطال BMW و MINI'}</a>`}
        </div>
        <div>
          <h4>${t('footer_contact')}</h4>
          <a href="${telLink()}">${t('call_us')}: <span dir="ltr">${esc(phoneDisplay())}</span></a>
          <a href="${waLink(t('wa_greeting'))}" target="_blank" rel="noopener">${t('whatsapp')}: <span dir="ltr">${esc(phoneDisplay())}</span></a>
          <a href="${esc(SITE.mapsUrl || '#')}" target="_blank" rel="noopener" style="color:inherit;">${LANG === 'en' ? esc(SITE.addressEn) : esc(SITE.address)} — ${LANG === 'en' ? 'Open in Maps' : 'افتح على الخريطة'} ↗</a>
          <span>${LANG === 'en' ? 'Daily 12 PM – 11 PM · Closed Sunday' : 'يوميًا من 12 الظهر لـ 11 بالليل · الأحد إجازة'}</span>
        </div>
      </div>`}
      ${isWholesale() || window.Capacitor ? '' : `<nav class="container ft-models" aria-label="${LANG === 'en' ? 'Parts by model' : 'قطع غيار حسب الموديل'}"><b>${LANG === 'en' ? 'Parts by model' : 'قطع غيار حسب الموديل'}</b>${[['bmw', ''], ['bmw', 'f30'], ['bmw', 'e90'], ['bmw', 'g20'], ['bmw', 'f10'], ['bmw', 'e60'], ['bmw', 'e46'], ['bmw', 'f15'], ['bmw', 'e70'], ['mini', ''], ['mini', 'r56'], ['mini', 'f56'], ['mini', 'r60']]
        .map(([b, m]) => `<a href="/${b}${m ? '/' + m : ''}">${b.toUpperCase()} ${m.toUpperCase()}</a>`).join('')}</nav>`}
      ${appBtn('promo') ? `<div class="container" style="margin-top:18px;">${appBtn('promo')}</div>` : ''}
      <div class="footer-bottom">© ${new Date().getFullYear()} ${isWholesale() ? (LANG === 'en' ? esc(wsConf().brandEn || 'FixIt Trade') : esc(wsConf().brandAr || 'فيكس إت تريد')) : esc(SITE.name)} — ${t('footer_rights')} · <a href="/privacy.html" style="color:inherit;text-decoration:underline;">${LANG === 'en' ? 'Privacy Policy' : 'سياسة الخصوصية'}</a></div>
    </footer>
    <a class="wa-float" target="_blank" rel="noopener" href="${waLink(t('wa_part'))}" title="WhatsApp" aria-label="WhatsApp">${uiIc('wa')}</a>
    ${isWholesale() ? `<a class="call-float" href="${telLink()}" title="${t('call_us')}" aria-label="${t('call_us')}">📞</a>` : ''}
    ${isWholesale() && !['container', 'product', 'cart'].includes(active) && !/\/(product|cart)\.html/.test(location.pathname) ? `<a class="ct-float" href="/container.html">🧩 ${LANG === 'en' ? 'Build / share a container' : 'اعمل أو شارك في حاوية'}</a>` : ''}
    <button class="scroll-top" id="scroll-top" title="Top" aria-label="Top">${uiIc('up')}</button>`;

    const topBtn = document.getElementById('scroll-top');
    window.addEventListener('scroll', () => {
      topBtn.classList.toggle('show', window.scrollY > 500);
    }, { passive: true });
    topBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  applyI18n();
  updateCartBadge();
  markActiveNav();
  scrollToHash();
}

// 🧭 تحديد الزرار النشط في القائمة حسب الرابط الكامل (مش الصفحة بس) — عشان "وصل حديثاً"
//    و BMW و MINI مايبانوش كأنهم رجّعوا للكتالوج، والقائمة تتحرك لحد الزرار النشط على الموبايل
function markActiveNav() {
  const nav = document.getElementById('main-nav');
  if (!nav) return;
  const here = (location.pathname === '/index.html' ? '/' : location.pathname) + location.search + location.hash;
  const links = [...nav.querySelectorAll('a')];
  const exact = links.find((a) => a.getAttribute('href') === here)
    || links.find((a) => location.hash && a.getAttribute('href') === location.pathname + location.hash);
  if (exact) { links.forEach((a) => a.classList.remove('active')); exact.classList.add('active'); }
  const act = nav.querySelector('a.active');
  if (act) requestAnimationFrame(() => { try { act.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch {} });
}
// ⚓ روابط زي /trade.html#rfq: المحتوى بيترسم بعد التحميل، فالمتصفح مابيلاقيش القسم — نوصله إحنا
function scrollToHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  if (!id || scrollToHash._done === location.href) return;
  let tries = 0;
  const go = () => {
    const el = document.getElementById(id);
    if (el && el.offsetParent !== null) { scrollToHash._done = location.href; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); return; }
    if (++tries < 20) setTimeout(go, 200);
  };
  setTimeout(go, 50);
}
// نفس الصفحة + هاش جديد (طلب سريع ⇄ عرض سعر) — المتصفح بيغيّر الرابط بس
window.addEventListener('hashchange', () => { scrollToHash._done = ''; markActiveNav(); scrollToHash(); });

/* ============================================================
   📱 تهيئة تطبيق الموبايل (Capacitor) — أندرويد / iOS
   كل ده بيشتغل فقط جوه التطبيق (IS_NATIVE)، وعلى الويب مفيش أي تأثير.
   ============================================================ */
function nativePlugin(name) {
  return (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins[name]) || null;
}

function initNativeApp() {
  if (!IS_NATIVE) return;

  // شريط الحالة: خلفية بلون الهوية ونص فاتح، والمحتوى تحته (مش تحت النوتش)
  const StatusBar = nativePlugin('StatusBar');
  if (StatusBar) {
    try { StatusBar.setOverlaysWebView({ overlay: false }); } catch {}
    try { StatusBar.setStyle({ style: 'DARK' }); } catch {}       // نص فاتح على خلفية غامقة
    try { StatusBar.setBackgroundColor({ color: '#23279c' }); } catch {} // أزرق الهوية (أندرويد)
  }

  // إخفاء شاشة البداية بعد ما الصفحة تجهز فعلاً
  const SplashScreen = nativePlugin('SplashScreen');
  if (SplashScreen) { try { SplashScreen.hide(); } catch {} }

  // زرار الرجوع في أندرويد: يرجّع صفحة، ولو مفيش تاريخ يخرج من التطبيق
  const App = nativePlugin('App');
  if (App && App.addListener) {
    try {
      App.addListener('backButton', ({ canGoBack }) => {
        if (canGoBack || (window.history && history.length > 1)) history.back();
        else if (App.exitApp) App.exitApp();
      });
    } catch {}
  }

  // الروابط الخارجية (واتساب/اتصال/إيميل/مواقع) تفتح في تطبيق النظام
  // بدل ما تفتح جوه شاشة التطبيق. الروابط الداخلية للموقع تفضل جوه التطبيق.
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href]');
    if (!a) return;
    const href = a.getAttribute('href') || '';
    if (!href || href.startsWith('#')) return;
    const isExternalScheme = /^(tel:|mailto:|whatsapp:|geo:|sms:)/i.test(href);
    const isHttp = /^https?:\/\//i.test(href);
    const isInternalHttp = isHttp && (href.startsWith(location.origin) || href.startsWith('https://localhost'));
    if (isExternalScheme || (isHttp && !isInternalHttp)) {
      e.preventDefault();
      // واتساب/اتصال/إيميل: نسلّمها لتطبيق النظام مباشرة عشان يفتح التطبيق الصح.
      // باقي المواقع: نفتحها في متصفح داخلي مريح (يرجع للتطبيق بضغطة).
      const handoff = isExternalScheme || /wa\.me|api\.whatsapp\.com/i.test(href);
      const Browser = nativePlugin('Browser');
      if (!handoff && isHttp && Browser) { try { return void Browser.open({ url: href }); } catch {} }
      window.open(href, '_system');
    }
  }, true);
}

// نشغّل التهيئة أول ما الصفحة تجهز (بعد ما window.Capacitor يبقى متاح)
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initNativeApp);
} else {
  initNativeApp();
}

/* ---------- 👀 عدّاد الزوار الحي في الرئيسية (بيتحدّث كل 30 ثانية) ---------- */
(function liveBar() {
  const el = document.getElementById('live-bar');
  if (!el) return;
  const en = typeof LANG !== 'undefined' && LANG === 'en';
  async function tick() {
    try {
      const d = await (await fetch('/api/track?live=1')).json();
      const live = d.live || 0, today = Math.max(live, d.today || 0);
      // أقل من 5 بيشتروا → الشريط كله يختفي (رقم صغير بيدّي إحساس إن الموقع فاضي)
      if (live < 5) { el.hidden = true; return; }
      el.innerHTML = en
        ? `<span class="lb-dot"></span><b>${live}</b> buying now · <b>${today}</b> visitors`
        : `<span class="lb-dot"></span><b>${live}</b> بيشتروا · <b>${today}</b> زائر`;
      el.hidden = false;
    } catch {}
  }
  tick(); setInterval(tick, 30000);
})();

/* ---------- 🤖 تطبيق أندرويد على Google Play (بدل الـ PWA على أندرويد) ---------- */
// بيشتغل لما الأدمن يفعّله من الإعدادات. الآيفون بيفضل على الـ PWA (مفيش تطبيق آيفون لسه).
const PLAY_PKG = 'parts.fixitauto.app';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=' + PLAY_PKG;
const PLAY_TEST_URL = 'https://play.google.com/apps/testing/' + PLAY_PKG;
function playAppConf() {
  const a = (window.SETTINGS && window.SETTINGS.androidApp) || null;
  if (!a || !a.on) return null;
  if (a.stage !== 'public' && !/^https:\/\/groups\.google\.com\//.test(a.groupUrl || '')) return null; // الاختبار المغلق محتاج لينك المجموعة
  return a;
}
function isAndroidWeb() { return !window.Capacitor && /Android/i.test(navigator.userAgent || ''); }
function usePlayApp() { return isAndroidWeb() && !!playAppConf(); }

/* ---------- 📱 زرار «حمّل التطبيق» — بيتحط في أماكن كتير وبيختفي لوحده جوه التطبيق ---------- */
function appBtn(kind) {
  if (window.Capacitor || isWholesale()) return '';
  const en = LANG === 'en';
  if (usePlayApp()) {
    if (kind === 'top') return `<a class="tb-app" href="/app.html">📱 ${en ? 'Get the app' : 'حمّل التطبيق'}</a>`;
    return `<div class="app-promo">
    <img src="/assets/app-icon-192.png" alt="" width="56" height="56" loading="lazy">
    <div><b>${en ? 'FixIt app on Google Play' : 'تطبيق FixIt على Google Play'}</b>
      <small>${en ? 'Faster ordering · Track orders · First to know about sales' : 'اطلب أسرع · تابع طلبك · اعرف العروض قبل أي حد'}</small></div>
    <a class="btn btn-sm" href="/app.html">${en ? 'Get it free' : 'نزّله ببلاش'}</a>
  </div>`;
  }
  if (kind === 'top') return `<a class="tb-app app-dl" href="javascript:void(0)" onclick="fixitInstall()">📱 ${en ? 'Get the app' : 'حمّل التطبيق'}</a>`;
  return `<div class="app-promo app-dl">
    <img src="/assets/app-icon-192.png" alt="" width="56" height="56" loading="lazy">
    <div><b>${en ? 'Get the FixIt app' : 'حمّل تطبيق FixIt'}</b>
      <small>${en ? 'Faster ordering · Track orders · First to know about sales' : 'اطلب أسرع · تابع طلبك · اعرف العروض قبل أي حد'}</small></div>
    <button type="button" class="btn btn-sm" onclick="fixitInstall()">${en ? 'Install free' : 'نزّله ببلاش'}</button>
  </div>`;
}

/* ---------- 📱 تطبيق FixIt للعملاء (PWA) لحد ما التطبيق ينزل على المتاجر ---------- */
(function fixitPwa() {
  if (window.Capacitor || location.pathname.startsWith('/admin')) return;
  const en = typeof LANG !== 'undefined' && LANG === 'en';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const android = /Android/i.test(ua);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const os = ios ? 'ios' : android ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac/.test(ua) ? 'mac' : 'other';
  const LS = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch {} return null; };
  const ping = (act) => {
    try {
      if (LS('admin_token')) return;
      const u = (typeof currentUser === 'function' && currentUser()) || {};
      fetch(API + '/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
        body: JSON.stringify({ t: 'pwa', act, vid: anonId(), os, uid: u.id || '', uname: u.name || '' }) }).catch(() => {});
    } catch {}
  };
  try { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/push-sw.js').catch(() => {}); } catch {}
  window.fixitInstall = () => {};

  // 🤖 عميل عنده الـ PWA على أندرويد → نعرّفه إن تطبيق FixIt بقى على Google Play (مرة كل 3 أيام لحد ما يدوس)
  function playNudge() {
    if (!usePlayApp() || document.querySelector('.pwa-sheet')) return;
    if (Number(LS('play_nudge_x') || 0) > Date.now() || LS('play_nudge_go')) return;
    const d = document.createElement('div');
    d.className = 'pwa-sheet';
    d.innerHTML = `<div class="pwa-card">
      <img src="/assets/app-icon-180.png" alt="" width="64" height="64">
      <h3>${en ? 'The FixIt app is now on Google Play' : 'تطبيق FixIt بقى على Google Play 🎉'}</h3>
      <p style="margin:6px 0 14px;line-height:1.8">${en ? 'Faster, with order tracking and sale alerts. Sign in with the same number and you\'ll find everything.' : 'أسرع، وفيه تتبع الطلب وتنبيهات العروض. سجّل دخول بنفس رقمك وهتلاقي حسابك زي ما هو.'}</p>
      <a class="btn" href="/app.html" data-go>${en ? 'Get the app' : 'حمّل التطبيق'}</a>
      <button class="btn btn-outline" style="margin-top:8px" data-x>${en ? 'Later' : 'بعدين'}</button></div>`;
    d.addEventListener('click', (e) => {
      if (e.target.closest('[data-go]')) { LS('play_nudge_go', '1'); ping('play_click'); return; }
      if (e.target === d || e.target.closest('[data-x]')) { LS('play_nudge_x', String(Date.now() + 3 * 864e5)); ping('play_later'); d.remove(); }
    });
    document.body.appendChild(d);
    ping('play_shown');
  }
  window.fixitPlayNudge = playNudge;

  // ✅ فاتح من التطبيق: نسجّل فتحة (مرة كل 6 ساعات بالكتير علشان مانكترش الطلبات)
  if (standalone) {
    document.documentElement.classList.add('is-app');
    const last = Number(LS('pwa_ping') || 0);
    if (!LS('pwa_installed')) { LS('pwa_installed', '1'); ping('install'); }
    if (Date.now() - last > 6 * 3600e3) { LS('pwa_ping', String(Date.now())); ping('open'); }
    if (android && !location.pathname.startsWith('/app')) setTimeout(playNudge, 3500);
    return;
  }
  window.addEventListener('appinstalled', () => { LS('pwa_installed', '1'); ping('install'); hide(); });

  let deferred = null, bar = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e; maybeShow(); });
  function hide() { if (bar) bar.remove(); bar = null; }
  function iosSheet() {
    const d = document.createElement('div');
    d.className = 'pwa-sheet';
    d.innerHTML = `<div class="pwa-card">
      <img src="/assets/app-icon-180.png" alt="" width="64" height="64">
      <h3>${en ? 'Install the FixIt app' : 'نزّل تطبيق FixIt على موبايلك'}</h3>
      <ol>
        <li>${en ? 'Tap the <b>≡</b> or <b>⋯</b> button in Safari’s address bar (or the Share button)' : 'دوس على زرار <b>≡</b> أو <b>⋯</b> اللي في شريط العنوان تحت في Safari (أو زرار المشاركة)'}</li>
        <li>${en ? 'Tap <b>Share</b>, then <b>Add to Home Screen</b>' : 'اختار <b>مشاركة</b> وبعدين <b>إضافة إلى الشاشة الرئيسية</b>'}</li>
        <li>${en ? 'Tap <b>Add</b> — done!' : 'دوس <b>إضافة</b> — وخلاص 🎉'}</li>
      </ol>
      <button class="btn" data-x>${en ? 'Got it' : 'تمام'}</button></div>`;
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-x]')) d.remove(); });
    document.body.appendChild(d);
    ping('ios_help');
  }
  async function install() {
    ping('click');
    if (deferred) {
      deferred.prompt();
      const r = await deferred.userChoice.catch(() => ({}));
      ping(r && r.outcome === 'accepted' ? 'accepted' : 'declined');
      deferred = null; hide();
    } else if (ios) iosSheet();
    else otherSheet();
  }
  function otherSheet() {
    const d = document.createElement('div');
    d.className = 'pwa-sheet';
    d.innerHTML = `<div class="pwa-card">
      <img src="/assets/app-icon-180.png" alt="" width="64" height="64">
      <h3>${en ? 'Install the FixIt app' : 'نزّل تطبيق FixIt'}</h3>
      <ol>
        ${android ? `<li>${en ? 'Open the browser menu <b>⋮</b> (top corner)' : 'افتح قايمة المتصفح <b>⋮</b> اللي فوق'}</li>
        <li>${en ? 'Tap <b>Install app</b> or <b>Add to Home screen</b>' : 'اختار <b>تثبيت التطبيق</b> أو <b>إضافة للشاشة الرئيسية</b>'}</li>`
        : `<li>${en ? 'Open <b>fixitauto.parts</b> on your phone' : 'افتح <b>fixitauto.parts</b> من موبايلك'}</li>
        <li>${en ? 'Tap <b>Install</b> on the banner at the bottom' : 'دوس <b>نزّله</b> من الشريط اللي هيظهر تحت'}</li>`}
      </ol>
      <button class="btn" data-x>${en ? 'Got it' : 'تمام'}</button></div>`;
    d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('[data-x]')) d.remove(); });
    document.body.appendChild(d);
  }
  // 🤖 على أندرويد ولما تطبيق Google Play متفعّل: «حمّل التطبيق» بيودّي على صفحة التطبيق بدل الـ PWA
  window.fixitInstall = () => {
    if (usePlayApp()) { ping('play_click'); location.href = '/app.html'; return; }
    return install();
  };
  function maybeShow() {
    if (bar || !(deferred || ios || usePlayApp()) || !(ios || android)) return;
    if (location.pathname.startsWith('/app')) return;
    if (Number(LS('pwa_dismiss') || 0) > Date.now()) return;
    if (maybeShow._ran) return;
    maybeShow._ran = true;
    // نستنى العميل يتفرّج شوية (صفحة تانية أو 25 ثانية) قبل ما نعرض
    const views = Number(sessionStorage.getItem('pwa_v') || 0) + 1;
    try { sessionStorage.setItem('pwa_v', String(views)); } catch {}
    const show = () => {
      if (bar || !document.body) return;
      bar = document.createElement('div');
      bar.className = 'pwa-bar';
      bar.innerHTML = `<img src="/assets/app-icon-192.png" alt="" width="40" height="40">
        <div><b>${en ? 'FixIt app' : 'تطبيق FixIt'}</b><small>${usePlayApp() ? (en ? 'Now on Google Play' : 'بقى على Google Play') : (en ? 'Faster ordering + sale alerts' : 'اطلب أسرع + اعرف العروض أول بأول')}</small></div>
        <button class="btn btn-sm" data-i>${en ? 'Install' : 'نزّله'}</button><button class="pwa-x" data-x aria-label="close">✕</button>`;
      bar.querySelector('[data-i]').onclick = window.fixitInstall;
      bar.querySelector('[data-x]').onclick = () => { LS('pwa_dismiss', String(Date.now() + 14 * 864e5)); ping('dismiss'); hide(); };
      document.body.appendChild(bar);
      ping('shown');
    };
    if (views >= 2) setTimeout(show, 3000); else setTimeout(show, 25000);
  }
  if (ios) maybeShow();
  // 🤖 الإعدادات بتوصل من السيرفر بعد التحميل — نشيك تاني علشان بانر Google Play يظهر على أندرويد
  if (android) setTimeout(() => { if (usePlayApp()) maybeShow(); }, 2500);
  // 🔗 لينك ?app=1 (من واتساب/إعلان): نفتح خطوات التثبيت على طول
  if (/[?&]app=1/.test(location.search)) setTimeout(() => { if (usePlayApp()) location.href = '/app.html'; else if (deferred || ios) install(); else if (android) otherSheet(); }, 1500);
})();

/* ---------- 🔔 إشعارات العملاء (حملات من لوحة التحكم) ---------- */
function pushOs() { const u = navigator.userAgent; return /iPhone|iPad|iPod/.test(u) ? 'ios' : /Android/i.test(u) ? 'android' : 'other'; }
function isStandalone() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; }
async function pushSync(sub) {
  await fetch(API + '/push', { method: 'POST', headers: { 'Content-Type': 'application/json', ...userHeaders() },
    body: JSON.stringify({ action: 'sub', sub: sub.toJSON(), vid: anonId(), os: pushOs(), standalone: isStandalone() }) });
  try { localStorage.setItem('push_sync', String(Date.now())); } catch {}
}
async function enablePush(btn) {
  const en = LANG === 'en';
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    return toast(en ? 'Install the app first to get notifications' : 'نزّل التطبيق الأول علشان توصلك الإشعارات');
  }
  try {
    if ((await Notification.requestPermission()) !== 'granted') { toast(en ? 'Notifications are blocked — enable them from settings' : 'الإشعارات مقفولة — فعّلها من إعدادات الموبايل'); return; }
    const reg = await navigator.serviceWorker.register('/push-sw.js'); await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      const { publicKey } = await api('/staff?vapid=1');
      const p = '='.repeat((4 - publicKey.length % 4) % 4); const raw = atob((publicKey + p).replace(/-/g, '+').replace(/_/g, '/'));
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from([...raw].map((c) => c.charCodeAt(0))) });
    }
    await pushSync(sub);
    document.querySelectorAll('.push-ask').forEach((x) => x.remove());
    toast(en ? '🔔 Done! You\'ll get our offers first' : '🔔 تمام! هتوصلك العروض أول بأول');
  } catch { toast(en ? 'Could not enable notifications' : 'ماقدرناش نفعّل الإشعارات — جرّب تاني'); }
}
(function pushAsk() {
  if (window.Capacitor || location.pathname.startsWith('/admin') || !('Notification' in window) || !('serviceWorker' in navigator)) return;
  const en = LANG === 'en';
  // موافق قبل كده؟ نحدّث الاشتراك مرة في اليوم (علشان نربطه بحساب العميل لو سجّل دخول)
  if (Notification.permission === 'granted') {
    let last = 0; try { last = Number(localStorage.getItem('push_sync') || 0); } catch {}
    if (Date.now() - last > 864e5) navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((s) => s && pushSync(s)).catch(() => {});
    return;
  }
  if (Notification.permission === 'denied' || !isStandalone()) return;
  try { if (Number(localStorage.getItem('push_ask_x') || 0) > Date.now()) return; } catch {}
  setTimeout(() => {
    if (!document.body || document.querySelector('.push-ask')) return;
    const d = document.createElement('div');
    d.className = 'push-ask';
    d.innerHTML = `<span>🔔</span><div><b>${en ? 'Turn on notifications' : 'فعّل الإشعارات'}</b><small>${en ? 'Sales, new parts and your order status' : 'العروض والقطع الجديدة وحالة طلبك'}</small></div>
      <button class="btn btn-sm">${en ? 'Enable' : 'فعّل'}</button><button class="pwa-x" aria-label="close">✕</button>`;
    d.querySelector('.btn').onclick = () => enablePush();
    d.querySelector('.pwa-x').onclick = () => { try { localStorage.setItem('push_ask_x', String(Date.now() + 7 * 864e5)); } catch {} d.remove(); };
    document.body.appendChild(d);
  }, 4000);
})();

/* ---------- 📣 مصدر العميل (أول إعلان/لينك جابه) — بيتبعت مع الطلب لتقرير الإعلانات ---------- */
function getAttr() {
  try { const a = JSON.parse(localStorage.getItem('fx_attr') || 'null'); if (a && Date.now() - Date.parse(a.at) < 30 * 864e5) return a; } catch {}
  return null;
}
(function captureAttr() {
  try {
    const q = new URLSearchParams(location.search);
    let a = null;
    if (q.get('utm_source')) a = { src: q.get('utm_source'), camp: q.get('utm_campaign') || '', med: q.get('utm_medium') || '' };
    else if (q.get('fbclid')) a = { src: 'facebook', camp: q.get('utm_campaign') || '', med: 'paid' };
    else if (q.get('gclid')) a = { src: 'google', camp: q.get('utm_campaign') || '', med: 'paid' };
    else if (!getAttr() && document.referrer && !document.referrer.includes(location.hostname)) {
      const h = new URL(document.referrer).hostname.replace(/^www\.|^m\.|^l\.|^lm\./, '');
      a = { src: /google\./.test(h) ? 'google' : /facebook|fb\./.test(h) ? 'facebook' : /instagram/.test(h) ? 'instagram' : /tiktok/.test(h) ? 'tiktok' : h.slice(0, 30), camp: '', med: 'organic' };
    }
    // آخر إعلان دوس عليه بيكسب (Last click) — بس الدخول العادي مش بيمسح مصدر الإعلان
    if (a) localStorage.setItem('fx_attr', JSON.stringify({ ...a, at: new Date().toISOString() }));
  } catch {}
})();

/* ---------- 🧑‍🔧 بلوك «مندوبك في الورشة» — في صفحة القطعة وبعد الطلب ---------- */
function careBlock(part) {
  if (isWholesale() || window.Capacitor && false) return '';
  const q = part ? `?part=${encodeURIComponent(part.id)}&pname=${encodeURIComponent(part.name)}#care-form` : '';
  return `<a class="care-mini" href="/care.html${q}">
    <span class="cm-ic">🧑‍🔧</span>
    <span class="cm-tx"><b>${LANG === 'en' ? 'Send a FixIt rep to your service center' : 'مش فاضي تقعد في الورشة؟ نبعت مندوب مكانك'}</b>
    <small>${LANG === 'en' ? 'We follow up with your center, install & swap faulty parts — you watch it all in photos' : 'يتابع مع مركزك، يجيب القطع، ولو فيه مشكلة احنا نبدّلها — وانت تتابع بالصور من البيت'}</small></span>
    <span class="cm-go">${LANG === 'en' ? 'Details' : 'اعرف أكتر'} ←</span></a>`;
}
