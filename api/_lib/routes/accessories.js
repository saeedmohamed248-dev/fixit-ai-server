// 🧩 قسم «اكسسوارات وكلبس» — قطع بديلة بتتعمل بالطلب (Made to order)
// قسم منفصل تماماً عن كتالوج قطع الغيار ومزامنة موس تك: ليه مخزنه وحاجته لوحده،
// فمفيش خطر إن المزامنة تمسحه أو إنه يتبعت لموس تك كفاتورة شراء.
//
// GET    /api/accessories                      → المنتجات المتاحة (عام)
// GET    /api/accessories?id=acc1              → منتج واحد (عام)
// GET    /api/accessories?all=1                → كل المنتجات (إدارة)
// GET    /api/accessories?action=settings      → إعدادات القسم (إدارة)
// POST   /api/accessories                      → إضافة منتج (إدارة)
// PUT    /api/accessories                      → تعديل منتج (إدارة)
// DELETE /api/accessories?id=acc1              → حذف منتج (إدارة)
// PUT    /api/accessories?action=settings      → حفظ الإعدادات (إدارة)
// POST   /api/accessories?action=order         → إنشاء طلب (عام) — بيتسجل «مستني الدفع»
// POST   /api/accessories?action=proof         → رقم عملية انستاباي + سكرين التحويل (عام)
// GET    /api/accessories?action=track         → حالة طلب برقم الطلب + الموبايل (عام)
// GET    /api/accessories?action=orders        → كل الطلبات (إدارة)
// GET    /api/accessories?action=orders&proof=ACC-123456 → سكرين التحويل (إدارة)
// PUT    /api/accessories?action=order         → تأكيد الدفع / تغيير الحالة (إدارة)
import { getKV, setKV, logActivity, getSettings } from '../db.js';
import { siteAccOffer, accFits, accDealPrice, withAccOffer } from '../tiers.js';
import { FLASH_GRACE_MS } from '../flash.js';
import { ensureAccMigration, loadAccOrders, saveAccOrders } from '../acc-store.js';
import { ACC_OFFLINE } from '../acc-offline.js';
import { ACC_PHOTO_HIDDEN, ACC_LICENCE_BLOCKED } from '../acc-photo-hide.js';
import { pushAdmins } from '../push.js';
import { notifyOrder } from '../whatsapp.js';
import { cors, requireAdmin, rateLimit, validPhone, adminIdentity } from '../util.js';
import { ACC_SEED, ACC_NAME_FIX } from '../acc-seed.js';
import { ACC_MINI } from '../acc-mini.js';
import { ACC_LISTINGS } from '../acc-listings.js';
import { ACC_FIXES } from '../acc-fixes.js';
import { ACC_CREDIT } from '../acc-credit.js';
import { ACC_CORRECTIONS } from '../acc-corrections.js';
import { ACC_OWNER_CORRECTIONS } from '../acc-owner-corrections.js';
import { ACC_ADDED } from '../acc-added.js';
import { ACC_REMOVED } from '../acc-removed.js';
import { applyAccPrices } from '../price-fill.js';
import { ACC_PRICE_OVERRIDE } from '../acc-price-override.js';
import { ACC_VARIANTS, ACC_VARIANT_LABEL } from '../acc-variants.js';

const KEY_PRODUCTS = 'acc_products';
const KEY_ORDERS = 'acc_orders';
const KEY_SETTINGS = 'acc_settings';
const KEY_SEED_VERSION = 'acc_seed_version';
const SEED_VERSION = 95; // ١ = أول ١٨٢ قطعة، ٢ = +١١٢ قطعة جديدة، ٣ = تصحيح الأسماء المكررة، ٤ = تصحيحات بيانات الدفعة الأولى، ٥ = تصحيحات الأسماء والسنوات والشاسيه ومكان التركيب من ملفات صاحب الموقع، ٦ = صور بطاقة الشبكة تطابق صورة الجاليري، ٧ = تصحيحات الدفعة الرابعة (أسماء ومكان تركيب) + مكان التركيب الناقص من ملفات الدفعات، ٨ = تصحيحات الدفعة الخامسة (مكان تركيب وشاسيه وأسماء)، ٩ = تصحيحات الدفعة السادسة، ١٠ = تصحيحات وصور الدفعة السابعة + شيل القطعة المكررة، ١١ = صور وتصحيحات الدفعات ٨ و٩ و١٠ + شيل كتيفة الموتوسيكل، ١٢ = تصحيح أكواد الشاسيه (شيل «7» و«8» الوهمية + i3 = I01)، ١٣ = أول دفعة توسيع الكتالوج، ١٤ = دفعة التوسيع التانية، ١٥ = دفعة التوسيع التالتة، ١٦ = شيل صورة الشاشة من غطا الفيوزات وشيل قطعة صورتها عليها كتابة، ١٧ = شيل صورة غلط من كتيفة فيشة الجر E60/E61، ١٨ = دفعة التوسيع ١٣ (١٧ قطعة جديدة)، ١٩ = دفعة التوسيع ١٤ (٥ قطع)، ٢٠ = دفعة الوكيل ١٤ (٧ قطع جديدة + صور ٦ قطع موجودة)، ٢١ = دفعة الوكيل ١٥ من MakerWorld (٨ قطع)، ٢٢ = حصاد ١٧ (١٠ قطع)، ٢٣ = دفعة الوكيل ١٦ (٦ قطع)، ٢٤ = حصاد ١٨ (١٠ قطع)، ٢٥ = دفعة الوكيل ١٧ (٢٩ قطعة)، ٢٦ = دفعة الحصّاد الثاني bm01 (٦ قطع)، ٢٧ = تصحيح سنين قطعتين من bm01، ٢٨ = تصحيح لينك المصدر لـ٥١ قطعة، ٢٩ = تصحيحات sourceUrl للتطبيق + دفعة bm02 (١٠ قطع)، ٣٠ = دفعة bm03 (٤ قطع)، ٣١ = دفعة bm04 (١٦ قطعة)، ٣٢ = دفعة ١٩ (٩ قطع) + سنين دفعة ١٨، ٣٣ = دفعة ٢٠ (٥ قطع)، ٣٤ = دفعة ٢١ (٧ قطع)، ٣٥ = دفعة bm05 (٢٦ قطعة) + ضغط الصور وقت الإدخال، ٣٦ = دفعة bm06 (٣٣ قطعة)، ٣٧ = دفعة bm07 (١٥ قطعة)، ٣٨ = دفعة bm08 (٢٢ قطعة)، ٣٩ = دفعة ٢٢ (٧ قطع)، ٤٠ = مكان التركيب الرسمي لقطع دفعة ٢٢، ٤١ = دفعة bm09 (٤٦ قطعة)، ٤٢ = شاسيهات bm09 المصححة + صينية سناب إن من غير أكواد، ٤٣ = شارة «بيتركّب على موديلات كتير» وسنين الصينية اتشالت، ٤٤ = شيل «aftermarket» من خانة OEM لقطع bm09، ٤٥ = صينية سناب إن: موديل BMW من غير سيريس، ٤٦ = دفعة ٢٣ (٨ قطع)، ٤٧ = دفعة bm10 (١٣ قطعة)، ٤٨ = إعادة بناء bm10 بعد مسار الصور، ٤٩ = دمج قطعتين بنفس رقم OEM 51747390255، ٥٠ = دفعة ٢٤ (٥ قطع)، ٥١ = صور حقيقية لحلقة الكالون + مصدر Printables، ٥٢ = دفعة bm11 (٢٦ قطعة)، ٥٣ = دمج حامل SafeDrive المكرر، ٥٤ = دفعات bm12 + bm13 + ٢٥ + bm14 (٦٠ قطعة)، ٥٥ = دفعة ٢٦ (٨ قطع)، ٥٦ = دفعة bm15 (١٦ قطعة)، ٥٧ = دفعة ٢٧ (١٠ قطع) + دفعة bm16 (٩ قطع)، ٥٨ = تفريغ خانة السنين لكل القطع اللي السنين ما كانتش مقروءة من صفحة المصدر، ٥٩ = تفريغ السنين من الكتالوج كله (مفيش سنة مقروءة من صفحة)، ٦٠ = دفعة bm17 (١٣ قطعة) + دفعة bm18 (١٩ قطعة) + فصل ستاند iX، ٦١ = دفعة bm19 (١٨ قطعة)، ٦٢ = منتج سعيد الأول: فريم حصيرة فتيس E90/X1/E92 (١٢ صورة)، ٦٣ = استرجاع سنين ٣ قطع مكتوبة على صفحة المصدر (كلبس فرش الباب E36 1991–1998، إيد الشنطة E90–E93 2004–2013، غطا فيشة ١٢ فولت E91 2005–2013)، ٦٧ = دفعة bm21 (١٦ قطعة)، ٦٨ = دفعة ٢٨ من MakerWorld (٧ قطع)، ٦٩ = دفعة bm22 (١١ قطعة)، ٧٠ = دفعة bm23 (٩ قطع)، ٧١ = دفعة bm24 (٦ قطع)، ٧٢ = دفعة bm26 (١١ قطعة)، ٧٣ = دفعة bm27 (٥ قطع)، ٧٤ = دفعة bm28 (٥ قطع)، ٧٥ = دفعة bm29 (٧ قطع)، ٧٦ = دفعة bm30 (٣ قطع)، ٧٧ = دفعة bm31 (قطعتين)، ٧٨ = دفعة bm32 (٤ قطع)، ٧٩ = دفعة bm33 (٣ قطع)، ٨٠ = دفعة bm34 (قطعتين)، ٨١ = دفعة bm35 (٨ قطع)، ٨٢ = دفعة bm36 (قطعة واحدة)، ٨٣ = تصحيح اسم طبة الإكصدام الأمامي F30 (عربي وإنجليزي) + الوصف، ٨٤ = تصحيح اسم ووصف شاحن ماج سيف F30 (كلام صاحب المحل)، ٨٥ = تحويله لـ«حامل شاحن ماج سيف F30» (الشاحن بيتجاب جاهز)، ٨٦ = أسماء وأوصاف حوامل الشواحن + إخفاء قطعتين ترخيصهم ممنوع (F30 NC-ND، F20 Standard)، ٨٧ = ريشة تكييف ٩٠: ١١ اختيار بأسماء وسعر لكل اختيار + ١١ صورة بالترتيب، وحذف ريشة E90 القديمة، ٨٨ = شيل «٩٠» من اسم الريشة (الاسم بقى «ريشة تكييف»)، ٨٩ = سعر الريشة الملوّن بقى ٢٠٠ (الأسود ١٢٥)، ٩٠ = أسعار وأوصاف ١٠ قطع من صاحب المحل ٣٠ ديسمبر (٤ جديدة مخفية لحد الصور)، ٩١ = العشر قطع أول صفحة الإكسسوارات بالترتيب، ٩٢ = صور القطع الجديدة
const PROOF_PREFIX = 'accproof:';

// 🏦 الدفع انستاباي بس — بيانات الحساب بتتغيّر من اللوحة (بتتجيب أول مرة من js/config.js)
export const ACC_SETTINGS_DEFAULTS = {
  instapayHandle: 'sa3edmohamed@instapay', // العنوان اللي العميل بيحوّل عليه
  instapayName: '',                        // الاسم المسجّل على الحساب (بيظهر للعميل يتأكد منه)
  instapayPhone: '01125157767',            // الرقم المرتبط بالحساب (بديل للعنوان)
  instapayLink: 'https://ipn.eg/S/sa3edmohamed/instapay/6XpRDG', // لينك الدفع بضغطة
  pickupBranch: 'فرع مدينة نصر (الحي العاشر)',
  pickupHours: 48,   // جاهز للاستلام خلال ٤٨ ساعة من فرع مدينة نصر
  shipDays: 3,       // أو شحن لأي محافظة خلال ٣ أيام
  shippingFee: 0,    // سعر الشحن (0 = على العميل وبيتحدد عند التأكيد)
  payWindowHours: 24 // بعد كده الطلب اللي مادفعش بيتلغي
};

const STATUSES = ['awaiting_payment', 'confirmed', 'in_production', 'shipped', 'with_courier', 'delivered', 'cancelled'];
const GOVERNORATES = ['القاهرة', 'الجيزة', 'القليوبية', 'الإسكندرية', 'البحيرة', 'الدقهلية', 'الغربية', 'المنوفية', 'الشرقية',
  'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا',
  'الأقصر', 'أسوان', 'البحر الأحمر', 'مطروح', 'الوادي الجديد', 'شمال سيناء', 'جنوب سيناء'];

// 🗂️ القطع الحقيقية: بتتولّد من shop_products.csv بـ scripts/import-shop-csv.py
//    وبتتزرع أول مرة بس (بعد كده تعديلات لوحة التحكم هي المصدر).
const SEED_PRODUCTS = ACC_SEED.concat(ACC_MINI);

// 📝 الوصف الطويل ومكان التركيب والجاليري — ملف بيانات منفصل، وكل حقل اختياري
const LISTINGS = (ACC_LISTINGS && typeof ACC_LISTINGS === 'object') ? ACC_LISTINGS : {};

// ✏️ الأسماء المصححة بتتطبق على الصفوف المخزنة كمان (البذرة بتضيف بس)
const NAME_FIX = (ACC_NAME_FIX && typeof ACC_NAME_FIX === 'object') ? ACC_NAME_FIX : {};
// بيصلّح الاسم مرة واحدة بس، ولو الاسم لسه زي القديم بالظبط (تعديل لوحة التحكم بيفضل زي ما هو)
const applyNameFix = (list) => {
  const keys = Object.keys(NAME_FIX);
  if (!keys.length) return list;
  return list.map((p) => {
    const f = p && NAME_FIX[p.id];
    return (f && p.name === f.from) ? { ...p, name: f.to } : p;
  });
};

// 🧭 اسم الموديل بالعربي — بيتحسب من carModel المخزّن، ولو مش عارفينه بنرجّع فاضي
// (وساعتها الصفحة بتعرض اللاتيني معزول bdi عشان الأرقام ما تتقلبش في سطر عربي)
const AR_ORD = { 1: 'الأولى', 2: 'الثانية', 3: 'الثالثة', 4: 'الرابعة', 5: 'الخامسة', 6: 'السادسة', 7: 'السابعة', 8: 'الثامنة' };
const modelArFrom = (model) => {
  const m = String(model || '').trim();
  if (!m) return '';
  const one = (seg) => {
    let mm = /^(\d) Series Touring(?: \(([^)]*)\))?$/.exec(seg);
    if (mm) return `الفئة ${AR_ORD[mm[1]] || ''} تورينج${mm[2] ? ` (${mm[2]})` : ''}`;
    mm = /^(\d) Series(?: \(([^)]*)\))?(?: (sedan|coupe|convertible))?$/i.exec(seg);
    if (mm) {
      let out = `الفئة ${AR_ORD[mm[1]] || ''}`;
      if (mm[2]) out += ` (${mm[2]})`;
      if (mm[3]) out += ' ' + ({ sedan: 'سيدان', coupe: 'كوبيه', convertible: 'كابريو' }[mm[3].toLowerCase()] || '');
      return out.trim();
    }
    let mc = /^MINI Cabrio(?: \((1st|2nd) generation\))?$/i.exec(seg);
    if (mc) return 'ميني كابريو' + (mc[1] === '1st' ? ' (الجيل الأول)' : mc[1] === '2nd' ? ' (الجيل الثاني)' : '');
    if (/^MINI Countryman$/i.test(seg)) return 'ميني كانتريمان';
    if (/^MINI Convertible$/i.test(seg)) return 'ميني كابريو';
    mm = /^MINI(?: Hatch(?: \((1st|2nd) gen\))?)?$/i.exec(seg);
    if (mm) {
      const g = mm[1] === '1st' ? ' (الجيل الأول)' : mm[1] === '2nd' ? ' (الجيل الثاني)' : '';
      return /Hatch/i.test(seg) ? `ميني هاتش${g}` : 'ميني';
    }
    if (/^BMW \(fits many models\)$/i.test(seg)) return 'BMW (بتناسب موديلات كتير)';
    return '';
  };
  const multi = /^([\d,\s]+)\s+Series and (.+)$/.exec(m);
  if (multi) {
    const nums = multi[1].match(/\d/g) || [];
    const words = nums.map((n) => AR_ORD[n]);
    if (words.length && words.every(Boolean)) return 'الفئات ' + words.join(' و') + ' و' + multi[2].trim();
    return '';
  }
  const parts = m.split(' / ').map((x) => x.trim()).filter(Boolean);
  const out = parts.map(one);
  return out.length && out.every(Boolean) ? out.join(' / ') : '';
};

// 🛠️ تصحيحات البيانات من الـ CSV بتاع صاحب الموقع (بتتطبق على الصفوف المخزّنة مرة واحدة)
const FIXES = (ACC_FIXES && typeof ACC_FIXES === 'object') ? ACC_FIXES : {};
const applyFixes = (list) => {
  const keys = Object.keys(FIXES);
  if (!keys.length) return list;
  return list.map((p) => {
    const f = p && FIXES[p.id];
    if (!f) return p;
    const next = { ...p };
    if (f.carMake) next.carMake = f.carMake;
    if (f.carModel) next.carModel = f.carModel;
    if (Array.isArray(f.chassis) && f.chassis.length) next.chassis = f.chassis.slice();
    if (Number(f.yearFrom)) next.yearFrom = Number(f.yearFrom);
    if (Number(f.yearTo)) next.yearTo = Number(f.yearTo);
    if (f.fitLocation) next.fitLocation = f.fitLocation;
    // الاسم بيتصلّح بس لو لسه زي القديم بالظبط (تعديل لوحة التحكم بيفضل زي ما هو)
    if (f.name && f.nameFrom && p.name === f.nameFrom) next.name = f.name;
    return next;
  });
};

// 🛠️ تصحيحات البيانات من ملفات صاحب الموقع — القيمة بالحرف، والفاضي معناه الحقل بيتشال
const CORR = (ACC_CORRECTIONS && typeof ACC_CORRECTIONS === 'object') ? ACC_CORRECTIONS : {};
const CORR_REQUIRED = ['name', 'nameEn', 'carMake', 'carModel'];
// 🛠️ تصحيحات صاحب المحل — آخر خطوة، بتغلب البذرة والتصحيحات التانية
const OWNER = (ACC_OWNER_CORRECTIONS && typeof ACC_OWNER_CORRECTIONS === 'object') ? ACC_OWNER_CORRECTIONS : {};
const applyOwnerCorrections = (list) => {
  if (!Object.keys(OWNER).length) return list;
  return list.map((p) => {
    const c = p && OWNER[p.id];
    if (!c) return p;
    const next = { ...p };
    for (const k of Object.keys(c)) { const v = c[k]; if (v != null && v !== '') next[k] = Array.isArray(v) ? v.slice() : v; }
    return next;
  });
};
const applyCorrections = (list) => {
  const keys = Object.keys(CORR);
  if (!keys.length) return list;
  return list.map((p) => {
    const c = p && CORR[p.id];
    if (!c) return p;
    const next = { ...p };
    for (const k of Object.keys(c)) {
      const v = c[k];
      if (v === null || v === '') {
        if (!CORR_REQUIRED.includes(k)) delete next[k];   // الحقل بيتشال خالص
        continue;
      }
      next[k] = Array.isArray(v) ? v.slice() : v;
    }
    return next;
  });
};

// 🗑️ القطع المشالة نهائياً (acc-removed.js) — الصف بيتشال من البيانات، مش بيتخفي
const REMOVED = new Set(Array.isArray(ACC_REMOVED) ? ACC_REMOVED : []);
const applyRemovals = (list) => (REMOVED.size ? list.filter((p) => p && !REMOVED.has(p.id)) : list);

/* ---------------- أدوات ---------------- */
const toLatin = (x) => String(x || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const normPhone = (x) => { let d = toLatin(x).replace(/\D/g, ''); if (/^20(1\d{9})$/.test(d)) d = '0' + d.slice(2); if (/^1\d{9}$/.test(d)) d = '0' + d; return d; };
const normNo = (x) => { const d = toLatin(x).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^ACC/, ''); return d ? 'ACC-' + d : ''; };
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const num = (v) => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
// روابط الصور: https أو مسار جوه الموقع (زي /assets/...)
const urlOk = (v) => { const t = String(v || '').trim(); return /^https?:\/\//i.test(t) || /^\/[\w\-./]*\.(svg|png|jpe?g|webp|avif)$/i.test(t) ? t.slice(0, 600) : ''; };

async function loadProductsRaw() {
  const stored = await getKV(KEY_PRODUCTS, null);
  if (!Array.isArray(stored)) {
    const seed = applyOwnerCorrections(applyRemovals(applyCorrections(applyFixes(SEED_PRODUCTS.map((p) => ({ ...p }))))));
    await setKV(KEY_PRODUCTS, seed);
    await setKV(KEY_SEED_VERSION, SEED_VERSION);
    return seed;
  }
  // ➕ ترقية البذرة: بتضيف بس القطع الجديدة اللي لسه مش موجودة، ومبتلمسش أي صف موجود
  const version = Number(await getKV(KEY_SEED_VERSION, 0)) || 0;
  if (version >= SEED_VERSION) return stored;
  const have = new Set(stored.map((p) => p && p.id));
  const added = SEED_PRODUCTS.filter((p) => p && !have.has(p.id)).map((p) => ({ ...p }));
  // من ٩٣: الجديد بس هو اللي بيتصحّح ويتضاف — تعديلات صاحب المحل على القطع الموجودة مابتتلمسش
  if (version >= 92) {
    const next = stored.concat(applyOwnerCorrections(applyRemovals(applyCorrections(applyFixes(added)))));
    await setKV(KEY_PRODUCTS, next);
    await setKV(KEY_SEED_VERSION, SEED_VERSION);
    return next;
  }
  const merged = added.length ? stored.concat(added) : stored;
  // v3: الأسماء المكررة، v4: تصحيحات الدفعة الأولى، v5: تصحيحات الأسماء والسنوات، v6: صور بطاقة الشبكة — بتتكتب مرة واحدة في قاعدة البيانات
  const next = applyOwnerCorrections(applyRemovals(applyCorrections(applyFixes(applyNameFix(merged)))));
  await setKV(KEY_PRODUCTS, next);
  await setKV(KEY_SEED_VERSION, SEED_VERSION);
  return next;
}
// 💲 تسعير الاكسسوارات اللي كانت من غير سعر: بيتطبّق على الليستة المقروءة مرة واحدة،
//    وأي صف ليه سعر أكبر من صفر بيتخطى (القاعدة متطبّقة في price-fill.js).
// 💰 أسعار ثابتة من صاحب المحل (acc-price-override.js) — بتتطبّق فوق أي سعر تاني، ظاهر أو مخفي
const OVERRIDE = (ACC_PRICE_OVERRIDE && typeof ACC_PRICE_OVERRIDE === 'object') ? ACC_PRICE_OVERRIDE : {};
const applyPriceOverride = (list) => {
  let n = 0;
  for (const p of list) {
    if (!p) continue;
    const v = OVERRIDE[p.id];
    if (v == null) continue;
    if (Number(p.price) !== Number(v)) { p.price = Number(v); n++; }
  }
  return n;
};
// 🚗 دفعة MINI نزلت من غير ترتيب (0) فطلعت قبل القطع اللي صاحب المحل مرتّبها — مكانها في الآخر لحد ما يرتّبها من اللوحة
const MINI_IDS = new Set(ACC_MINI.map((p) => p.id));
// 🏷️ تصحيح الماركة بيطبق على القراءة كمان — عشان يشتغل حتى لو ترقية البذرة ماشتغلتش
const applyFixBrand = (list) => {
  let n = 0;
  for (const p of list) {
    const f = p && FIXES[p.id];
    if (f && f.carMake && p.carMake !== f.carMake) { p.carMake = f.carMake; n++; }
  }
  return n;
};
async function loadProducts() {
  const list = await loadProductsRaw();
  try { const n = applyFixBrand(list); if (n) console.log('[acc-brand-fix]', n); } catch (e) { console.log('[acc-brand-fix] failed', e && e.message); }
  for (const p of list) if (p && MINI_IDS.has(p.id) && !Number(p.sort)) p.sort = 5000;
  try { await applyAccPrices(list); } catch (e) { console.log('[price-fill] acc failed', e && e.message); }
  try {
    const n = applyPriceOverride(list);
    if (n) {
      await setKV(KEY_PRODUCTS, list);
      try { await logActivity('accessories', `💰 تثبيت سعر ${n} قطعة (قاعدة أسعار صاحب المحل)`); } catch {}
    }
  } catch (e) { console.log('[price-override] acc failed', e && e.message); }
  return list;
}

// 🚫 طلبات تجربة اتكريت أثناء اختبار النسخ على صفحة القطعة — بتتقفل «ملغي» مرة واحدة، ومابيتحذفش حاجة
const TEST_ORDERS_CLOSE = ['ACC-444320'];
const closeTestOrders = (list) => {
  let n = 0;
  const at = new Date().toISOString();
  for (const o of list) {
    if (!o || o.status === 'cancelled' || !TEST_ORDERS_CLOSE.includes(o.number)) continue;
    o.status = 'cancelled';
    o.cancelledAt = at;
    o.cancelReason = 'طلب تجربة';
    o.timeline = (o.timeline || []).concat({ s: 'cancelled', at, by: 'النظام', note: 'طلب تجربة' }).slice(-30);
    n++;
  }
  return n;
};
// 🔗 طلبات الاكسسوار بقت جوه قايمة 'orders' الموحدة (الترحيل نسخ مش نقل — 'acc_orders' فاضل مكانه)
const loadOrders = async () => {
  const list = await loadAccOrders();
  try {
    if (closeTestOrders(list)) await saveAccOrders(list);
  } catch (e) { console.log('[orders] close test failed', e && e.message); }
  return list;
};
const saveOrders = (list) => saveAccOrders(list);

async function loadSettings() {
  const s = await getKV(KEY_SETTINGS, null);
  return { ...ACC_SETTINGS_DEFAULTS, ...(s && typeof s === 'object' ? s : {}) };
}

// الحقول اللي العميل بيشوفها من الإعدادات (مفيش حاجة داخلية)
const publicSettings = (s) => ({
  instapayHandle: s.instapayHandle, instapayName: s.instapayName, instapayPhone: s.instapayPhone,
  instapayLink: s.instapayLink, pickupBranch: s.pickupBranch, pickupHours: s.pickupHours,
  shipDays: s.shipDays, shippingFee: s.shippingFee, payWindowHours: s.payWindowHours
});

// 🚫 القطع المخفية: قائمة بيانات (acc-offline.js) + علم offline لو اتظبط من لوحة التحكم
const OFFLINE = (ACC_OFFLINE && ACC_OFFLINE.products) || {};
// 🙈 مخفية بسبب جودة الصورة (acc-photo-hide.js) — قرار صاحب الموقع، مش من اللوحة
const PHOTO_HIDDEN = (ACC_PHOTO_HIDDEN && ACC_PHOTO_HIDDEN.products) || {};
const LICENCE_BLOCKED = (ACC_LICENCE_BLOCKED && typeof ACC_LICENCE_BLOCKED === 'object') ? ACC_LICENCE_BLOCKED : {};
const offlineInfo = (p) => {
  // ✅ «الإذن وصل» من اللوحة: متسجل على القطعة نفسها وبيفتحها
  if (LICENCE_BLOCKED[p.id] && !(p.permission)) return { reason: 'licence', hidden: true, licence: LICENCE_BLOCKED[p.id] };
  const ph = PHOTO_HIDDEN[p.id] || PHOTO_HIDDEN[p.slug];
  if (ph) return { reason: (ph && ph.reason) || 'photo', hidden: true, photoHide: true };
  const entry = OFFLINE[p.id] || OFFLINE[p.slug];
  if (entry) {
    const hasPhoto = Boolean(entry.image || entry.carImage);
    // لو فيه صورة جديدة يبقى القطعة رجعت للموقع تاني
    if (hasPhoto) return { ...entry, hidden: false };
    return { ...entry, hidden: true };
  }
  return p.offline === true ? { reason: 'manual', hidden: true } : null;
};
// 🖼️ تطبيق صورة جديدة على القطعة (لو موجودة) قبل ما تطلع للعميل
const withPhoto = (p) => {
  const off = offlineInfo(p);
  if (!off || off.hidden) return p;
  const out = { ...p };
  if (off.solo) { out.imagePrinted = ''; out.imageInPlace = ''; }
  if (off.image) out.imagePrinted = off.image;
  if (off.carImage) out.imageInPlace = off.carImage;
  return out;
};

// ✂️ نصوص العميل: مفيش كلام عن «بديل» ولا مقارنة بالأصلي — القطعة بتتكلم عن نفسها
function plainCopy(str) {
  let t = String(str == null ? '' : str);
  if (!t) return '';
  const alt = /بديل|بدائل/;
  const orig = /أصلي|أصلية|للأصلي|للأصلية/;
  t = t.split(/(?<=[،,؛;.!؟\n])\s*/).filter((part) => !orig.test(part) && !(alt.test(part) && orig.test(part))).join(' ');
  t = t.replace(/(^|\s)(بديلة|بديل|بدائل)(?=[\s،,.;!؟:]|$)/g, ' ');
  t = t.replace(/\s{2,}/g, ' ').replace(/\s+([،,.!؟:])/g, '$1').replace(/^[\s،,.!؟:-]+/, '').replace(/[،,؛]\s*$/, '').trim();
  return t;
}
// 🤫 ملاحظات شغل داخلية ("المصدر مش محدد المكان"، "نتأكد قبل ما نكتبه للعميل") — العميل ميشوفهاش
const INTERNAL = /المصدر|نكتبه للعميل|محتاجين نتأكد|\bthe source\b|\bsource (?:page|does)\b|needs? confirming|goes live/i;
function noInternal(str) {
  const t = String(str == null ? '' : str);
  if (!INTERNAL.test(t)) return t;
  return t.split(/(?<=[.!؟\n;])\s+|\s+[-–—]\s+/).filter((x) => !INTERNAL.test(x)).join(' ').replace(/[;؛\s]+$/, '').trim();
}
// نسخة العميل من المنتج: نفس البيانات بالظبط، بس من غير نص بيقارن بالأصلي
export function publicProduct(p) {
  const out = { ...p };
  out.name = plainCopy(p.name) || p.name;
  delete out.sourceUrl; // 🚫 لينك صفحة المصدر مبيطلعش للعميل خالص
  out.description = noInternal(plainCopy(p.description));
  out.fitLocation = noInternal(plainCopy(p.fitLocation));
  // ❓ أي قيمة مجهولة مبتظهرش خالص: مفيش «غير مذكور» ولا شرطة ولا صف فاضي
  const unknown = (v) => {
    const t = String(v == null ? '' : v).trim();
    if (!t) return true;
    if (/غير مذكور|غير معروف|مش مذكور|not stated|unknown/i.test(t)) return true;
    return /^[—–-]$/.test(t);
  };
  if (unknown(out.fitLocation)) out.fitLocation = '';
  if (unknown(out.oem)) out.oem = '';
  if (unknown(out.material)) out.material = '';
  if (unknown(out.name)) out.name = p.name || '';
  // 📏 المقاس لازم يكون قياس حقيقي: أي صفر أو مقاس بديل قديم (١×١×٠) بيتشال والسطر يختفي
  const sizeOk = (v) => {
    const parts = String(v == null ? '' : v).split(/[×xX*]/).map((x) => Number(String(x).trim()));
    if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return false;
    if (parts.some((n) => n < 1)) return false;
    return Math.max.apply(null, parts) > 1;
  };
  if (!sizeOk(out.sizeMm)) out.sizeMm = '';
  // 🧭 اسم الموديل بالعربي (بيتحسب من carModel بعد تصحيحات الـ CSV)
  const modelAr = modelArFrom(out.carModel);
  if (modelAr) out.modelAr = modelAr; else delete out.modelAr;
  // 🖼️ نفس الصورة متتكررش في مكانين
  if (out.imagePrinted && out.imagePrinted === out.imageInPlace) out.imagePrinted = '';
  // 🧾 نَسب التصميم: الاسم والترخيص ولينك المصدر (شرط تراخيص CC BY / CC BY-SA)
  const cr = ACC_CREDIT[out.id];
  if (cr && cr.designer) {
    const lic = String(cr.license || '').trim();
    // 🚫 مفيش أي لينك خارجي (Printables / Thingiverse / MakerWorld) في أي صفحة:
    // بنعرض اسم المصمم والترخيص بس — ولو الترخيص CC0 مفيش نَسب مطلوب أصلاً فالسطر يختفي.
    if (!/cc0|public\s*domain/i.test(lic)) out.credit = { designer: cr.designer, license: lic };
  }
  // 🔀 نسخ القطعة (لو ليها نسخ، العميل لازم يختار واحدة قبل الطلب)
  const vr = ACC_VARIANTS[out.id];
  if (Array.isArray(vr) && vr.length) out.variants = vr.map((v) => ({ id: v.id, ar: v.ar, en: v.en, price: Number(v.price) > 0 ? Math.round(Number(v.price)) : 0 }));
  const vl = ACC_VARIANT_LABEL[out.id];
  if (vl && Array.isArray(vr) && vr.length) out.variantLabel = { ar: vl.ar || '', en: vl.en || '', hintAr: vl.hintAr || '', hintEn: vl.hintEn || '' };
  // 📝 الوصف الطويل + مكان التركيب بالتفصيل + الجاليري (لو موجودين للقطعة)
  const lst = LISTINGS[out.id];
  if (lst && typeof lst === 'object') {
    const put = (key, val) => { const v = noInternal(val).trim(); if (v) out[key] = v; };
    put('descriptionAr', lst.descriptionAr);
    put('descriptionEn', lst.descriptionEn);
    put('fitAr', lst.fitAr);
    put('fitEn', lst.fitEn);
    const gal = Array.isArray(lst.gallery) ? lst.gallery : [];
    const seen = new Set();
    const clean = [];
    for (const src of gal) {
      const s = urlOk(src);
      if (!s || seen.has(s)) continue; // نفس الصورة مرتين ممنوعة
      seen.add(s);
      clean.push(s);
      if (clean.length >= 4) break;    // أقصى ٤ صور
    }
    if (clean.length) out.gallery = clean;
    // 🏷️ ملاحظات تحت صور الجاليري (صورة توضيحية للتركيب مثلًا)
    if (lst.galleryNotes && typeof lst.galleryNotes === 'object') {
      const notes = {};
      for (const [k, v] of Object.entries(lst.galleryNotes)) {
        const u = urlOk(k); const t = txt(v, 60);
        if (u && t) notes[u] = t;
      }
      if (Object.keys(notes).length) out.galleryNotes = notes;
    }
    // 🎞️ اللفة الجزئية بتيجي من ملف الدفعات زي الجاليري
    if (lst.spin && Array.isArray(lst.spin.frames)) {
      const fr = lst.spin.frames.map(urlOk).filter(Boolean).slice(0, 24);
      if (fr.length > 1) out.spin = { frames: fr };
    }
  }
  delete out.condition;
  delete out.permission; // 🔒 للوحة بس
  return out;
}

function cleanProduct(b, before = {}) {
  // 🔢 أكواد الشاسيه: مصفوفة أو نص مفصول بفاصلة (بندعم models القديم كمان)
  const rawChassis = Array.isArray(b.chassis) ? b.chassis : String(b.chassis != null ? b.chassis : (b.models != null ? b.models : '')).split(/[,،]/);
  const chassis = [...new Set(rawChassis.map((m) => txt(m, 20).toUpperCase()).filter(Boolean))].slice(0, 12);
  const year = (v) => { const n = Math.round(num(v)); return n >= 1950 && n <= 2100 ? n : 0; };
  let yearFrom = year(b.yearFrom), yearTo = year(b.yearTo);
  if (yearFrom && yearTo && yearTo < yearFrom) { const t = yearFrom; yearFrom = yearTo; yearTo = t; }
  const out = {
    ...before,
    id: before.id || 'acc' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4),
    name: txt(b.name, 120) || before.name || '',
    nameEn: txt(b.nameEn, 120),
    carMake: b.carMake === 'MINI' ? 'MINI' : 'BMW',
    carModel: txt(b.carModel, 60),
    chassis,
    yearFrom,
    yearTo,
    oem: txt(b.oem, 40),
    fitLocation: txt(b.fitLocation, 180),
    material: txt(b.material, 60),
    colorAr: txt(b.colorAr, 40),
    sourceUrl: urlOk(b.sourceUrl),
    price: Math.max(0, Math.round(num(b.price))),
    description: txt(b.description, 1200),
    imageInPlace: urlOk(b.imageInPlace),
    imagePrinted: urlOk(b.imagePrinted),
    madeToOrder: b.madeToOrder !== false,
    active: b.active !== false,
    offline: b.offline === true,
    demo: before.demo === true ? b.demo === true : b.demo === true,
    sort: Math.round(num(b.sort)),
    // 🌟 تظهر في الصفحة الأولى؟ (الافتراضي: أيوه لكل قطعة معروضة)
    featured: b.featured !== false,
    createdAt: before.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  // 🎞️ اللفة الجزئية: مصفوفة صور بس، ومن غير تاريخ ولا نصوص زيادة
  if (b.spin && typeof b.spin === 'object' && Array.isArray(b.spin.frames)) {
    const frames = b.spin.frames.map(urlOk).filter(Boolean).slice(0, 24);
    if (frames.length > 1) out.spin = { frames };
  } else if (!before.spin) {
    delete out.spin;
  }
  delete out.models;
  return out;
}

// فحص سريع: هل الطلب جاي من لوحة التحكم؟ (عشان ?all=1 والمنتجات المخفية)
const admin = (req) => { try { return Boolean(adminIdentity(req)); } catch { return false; } };

// 🧾 حالة الطلب بالعربي — بتظهر للعميل وللإدارة
const STATUS_AR = {
  awaiting_payment: 'بانتظار الدفع', confirmed: 'اتأكد الدفع — جاري التنفيذ', in_production: 'جاري التجهيز',
  shipped: 'في الشحن', with_courier: 'مع المندوب', delivered: 'تم التسليم', cancelled: 'ملغي'
};

// 📤 نفس القايمة اللي العميل بيشوفها — لصفحات الـ SEO والسايت ماب (المخفي مابيطلعش)
export async function publicAccessories() {
  return (await loadProducts()).filter((p) => p && p.active !== false && !(offlineInfo(p) || {}).hidden).map((p) => publicProduct(withPhoto(p)));
}
// 🎯 عرض الاكسسوارات: الفلاش سيل أو «اختار عرضك» (لو الإعدادات ماتقرتش = السعر العادي)
async function currentOffer(grace = 0) {
  try { return siteAccOffer(await getSettings(), Date.now(), grace); } catch { return null; }
}
export const publicAccSettings = async () => publicSettings(await loadSettings());

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try { await ensureAccMigration(); } catch (e) { console.log('[acc-migrate]', e && e.message); }
  const action = String((req.query && req.query.action) || (req.body && req.body.action) || '');

  try {
    /* 🃏 كروت الاكسسوارات لصفحة «كل القطع» والبحث — شكل مختصر للعرض بس */
    if (action === 'cards' && req.method === 'GET') {
      const q = String((req.query && req.query.q) || '').trim().toLowerCase();
      // 🔤 نفس توحيد البحث العربي (ة/ه · أ/ا · ى/ي · تشكيل · أرقام عربي)
      const arq = (v) => String(v == null ? '' : v).replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/ة/g, 'ه').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).toLowerCase().replace(/\s+/g, ' ').trim();
      const deal = await currentOffer();
      const all = (await publicAccessories()).map((p) => withAccOffer(p, deal));
      const cards = all.map((p) => ({
        kind: 'accessory',
        id: p.id,
        name: p.name || '',
        nameEn: p.nameEn || '',
        price: Number(p.price) || 0,
        oldPrice: p.oldPrice, accDeal: p.accDeal, accSoon: p.accSoon,
        image: p.imageInPlace || p.imagePrinted || '',
        brand: p.carMake || '',
        models: [p.carModel, ...(p.chassis || [])].filter(Boolean),
        fits: (p.chassis || []).slice(),
        oem: p.oem || '',
        category: 'اكسسوارات وكلبس',
        condition: 'new',
        createdAt: ACC_ADDED[p.id] || p.createdAt || '',
        sort: p.sort || 0,
      })).filter((c) => c.image);
      const nq = arq(q);
      const hit = nq
        ? cards.filter((c) => { const hay = arq([c.name, c.nameEn, c.oem, c.brand, ...(c.models || [])].join(' ')); return nq.split(' ').filter(Boolean).every((w) => hay.includes(w)); })
        : cards;
      return res.status(200).json({ cards: hit, count: hit.length });
    }

    /* ================= المنتجات ================= */
    if (!action && req.method === 'GET') {
      const products = await loadProducts();
      if (req.query.id) {
        const p = products.find((x) => x.id === req.query.id);
        if (!p || (!p.active && !admin(req))) return res.status(404).json({ error: 'المنتج غير موجود' });
        const off = offlineInfo(p);
        if (off && off.hidden && !admin(req)) return res.status(404).json({ error: 'غير متاح مؤقتا', offline: true, reason: off.reason });
        const s = await loadSettings();
        return res.status(200).json({ product: admin(req) ? { ...p, offline: Boolean(off && off.hidden), offlineReason: off ? off.reason : '' } : withAccOffer(publicProduct(withPhoto(p)), await currentOffer()), settings: publicSettings(s) });
      }
      const isAdmin = admin(req);
      if (req.query.all && !isAdmin) return res.status(401).json({ error: 'للمالك بس' });
      // 🌟 اللي عليه سويتش «الصفحة الأولى» بييجي الأول، وبعدين ترتيب العرض (الأصغر الأول)
      const featRank = (p) => (p.featured === false ? 1 : 0);
      const list = (req.query.all ? products : products.filter((p) => p.active !== false && !(offlineInfo(p) || {}).hidden))
        .slice().sort((a, b) => featRank(a) - featRank(b) || (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(String(b.name)));
      const s = await loadSettings();
      // hiddenNow = مخفية عن العميل دلوقتي، و hiddenReason/hiddenPhoto = ليه — للعرض في اللوحة بس
      const pub = isAdmin ? list.map((q) => { const p = LICENCE_BLOCKED[q.id] ? { ...q, needsPermission: true } : q; const off = offlineInfo(p); return off && off.hidden ? { ...p, hiddenNow: true, hiddenReason: off.reason || '', hiddenPhoto: Boolean(off.photoHide || off.reason === 'bad-image' || off.reason === 'no-image') } : p; }) : ((deal) => list.map((p) => withAccOffer(publicProduct(withPhoto(p)), deal)))(await currentOffer());
      return res.status(200).json({ products: pub, settings: publicSettings(s), count: pub.length });
    }

    if (!action && req.method === 'POST') {
      if (!requireAdmin(req, res, 'products')) return;
      const b = req.body || {};
      const p = cleanProduct(b);
      if (!p.name) return res.status(400).json({ error: 'اسم القطعة مطلوب' });
      if (!p.imageInPlace && !p.imagePrinted) return res.status(400).json({ error: 'لازم صورة واحدة على الأقل — القطعة أو مكانها في العربية' });
      if (!p.carModel) return res.status(400).json({ error: 'اكتب موديل العربية (مثال: 3 Series)' });
      if (!p.chassis.length) return res.status(400).json({ error: 'اكتب كود الشاسيه على الأقل (مثال: F30)' });
      const products = await loadProducts();
      products.push(p);
      await setKV(KEY_PRODUCTS, products);
      await logActivity('product', `🧩 إضافة قطعة: ${p.name} (${p.price} ج.م)`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(201).json(p);
    }

    if (!action && req.method === 'PUT') {
      if (!requireAdmin(req, res, 'products')) return;
      const b = req.body || {};
      const products = await loadProducts();
      const i = products.findIndex((p) => p.id === b.id);
      if (i === -1) return res.status(404).json({ error: 'المنتج غير موجود' });
      delete b.needsPermission; delete b.permission; delete b.hiddenNow; delete b.hiddenReason; delete b.hiddenPhoto;
      products[i] = cleanProduct({ ...products[i], ...b }, products[i]);
      if (!products[i].imageInPlace && !products[i].imagePrinted) return res.status(400).json({ error: 'لازم صورة واحدة على الأقل' });
      if (('carModel' in b || 'chassis' in b || 'models' in b) && (!products[i].carModel || !products[i].chassis.length)) return res.status(400).json({ error: 'موديل العربية وكود الشاسيه مطلوبين' });
      await setKV(KEY_PRODUCTS, products);
      await logActivity('product', `🧩 تعديل قطعة: ${products[i].name} — ${products[i].price} ج.م`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(200).json(products[i]);
    }

    /* ✅ إذن المصمم: { id } بيفتح القطعة، و { id, revoke: true } بيخفيها تاني */
    if (action === 'permission' && req.method === 'PUT') {
      if (!requireAdmin(req, res, 'products')) return;
      const b = req.body || {};
      const products = await loadProducts();
      const p = products.find((x) => x && x.id === b.id);
      if (!p) return res.status(404).json({ error: 'المنتج غير موجود' });
      if (!LICENCE_BLOCKED[p.id]) return res.status(400).json({ error: 'القطعة دي مش محتاجة إذن' });
      const who = (req.adminWho && req.adminWho.name) || 'المالك';
      if (b.revoke === true) delete p.permission;
      else {
        p.permission = { ok: true, at: new Date().toISOString(), by: who };
      }
      await setKV(KEY_PRODUCTS, products);
      await logActivity('product', p.permission ? `✅ إذن المصمم وصل: ${p.name}` : `🔒 إلغاء إذن المصمم: ${p.name}`, who);
      const off = offlineInfo(p);
      return res.status(200).json({ ok: true, permission: p.permission || null, hiddenNow: Boolean(off && off.hidden), hiddenReason: (off && off.reason) || '' });
    }

    /* 🔀 ترتيب القطع بالسحب: بيتبعت الترتيب الجديد كله مرة واحدة، وكل قطعة تاخد رقم (١٠، ٢٠، ٣٠…) */
    if (action === 'reorder' && req.method === 'PUT') {
      if (!requireAdmin(req, res, 'products')) return;
      const ids = Array.isArray(req.body && req.body.ids) ? req.body.ids.map(String) : [];
      if (!ids.length) return res.status(400).json({ error: 'مفيش ترتيب' });
      const products = await loadProducts();
      // اللي اتبعت ترتيبه بياخد الأول (١٠، ٢٠، ٣٠…) والباقي بعدهم بنفس ترتيبه القديم — عشان السحب لفوق يطلع لفوق فعلاً
      const sent = new Set(ids);
      const rest = products.filter((p) => !sent.has(p.id)).sort((a, b) => (a.sort || 0) - (b.sort || 0) || String(a.name).localeCompare(String(b.name)));
      const pos = new Map();
      let v = 0;
      for (const id of ids) pos.set(id, (++v) * 10);
      for (const p of rest) pos.set(p.id, (++v) * 10);
      let n = 0;
      for (const p of products) {
        const v = pos.get(p.id);
        if (v == null) continue;
        if (Number(p.sort) !== v) { p.sort = v; n++; }
        if (p.featured === undefined) p.featured = true;
      }
      await setKV(KEY_PRODUCTS, products);
      await logActivity('product', `🔀 ترتيب ${ids.length} قطعة اكسسوار (${n} اتغيّروا)`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(200).json({ ok: true, changed: n, ordered: ids.length });
    }

    if (!action && req.method === 'DELETE') {
      if (!requireAdmin(req, res, 'products')) return;
      const products = await loadProducts();
      const i = products.findIndex((p) => p.id === req.query.id);
      if (i === -1) return res.status(404).json({ error: 'المنتج غير موجود' });
      const [gone] = products.splice(i, 1);
      await setKV(KEY_PRODUCTS, products);
      await logActivity('product', `🧩 حذف قطعة: ${gone.name}`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(200).json({ ok: true });
    }

    /* ================= الإعدادات ================= */
    if (action === 'settings') {
      if (!requireAdmin(req, res, 'settings')) return;
      if (req.method === 'GET') return res.status(200).json(await loadSettings());
      if (req.method === 'PUT') {
        const b = req.body || {};
        const s = await loadSettings();
        const next = {
          ...s,
          instapayHandle: txt(b.instapayHandle, 120),
          instapayName: txt(b.instapayName, 120),
          instapayPhone: txt(b.instapayPhone, 30),
          instapayLink: urlOk(b.instapayLink),
          pickupBranch: txt(b.pickupBranch, 120) || ACC_SETTINGS_DEFAULTS.pickupBranch,
          pickupHours: Math.min(240, Math.max(1, Math.round(num(b.pickupHours)) || 48)),
          shipDays: Math.min(30, Math.max(1, Math.round(num(b.shipDays)) || 3)),
          shippingFee: Math.max(0, Math.round(num(b.shippingFee))),
          payWindowHours: Math.min(168, Math.max(1, Math.round(num(b.payWindowHours)) || 24))
        };
        if (!next.instapayHandle && !next.instapayPhone) return res.status(400).json({ error: 'لازم عنوان أو رقم انستاباي واحد على الأقل' });
        await setKV(KEY_SETTINGS, next);
        await logActivity('settings', `🧩 تعديل إعدادات اكسسوارات وكلبس — الحساب: ${next.instapayHandle || next.instapayPhone}`, (req.adminWho && req.adminWho.name) || 'المالك');
        return res.status(200).json(next);
      }
      return res.status(405).json({ error: 'Method not allowed' });
    }

    /* ================= إنشاء طلب ================= */
    if (action === 'order' && req.method === 'POST') {
      if (!rateLimit(req, res, 'acc_order', 12)) return;
      const b = req.body || {};
      const products = await loadProducts();
      const settings = await loadSettings();

      // 🎯 سعر العرض بيتحسب هنا بس (بدقيقتين سماح للي كان بيأكد لما العداد خلص)
      const deal = await currentOffer(FLASH_GRACE_MS);
      if (deal && deal.state === 'soon' && (Array.isArray(b.items) ? b.items : []).some((i) => accFits(products.find((x) => x.id === i.id), deal))) {
        const mins = Math.max(1, Math.ceil((Date.parse(deal.startsAt) - Date.now()) / 6e4));
        return res.status(409).json({ error: `العرض بيبدأ بعد ${mins} دقيقة وهتاخد القطعة بخصم ${deal.pct}% — استنى العداد وأكّد طلبك 🎯` });
      }
      const items = [];
      for (const raw of (Array.isArray(b.items) ? b.items : []).slice(0, 20)) {
        const p = products.find((x) => x.id === raw.id);
        if (!p || p.active === false) return res.status(400).json({ error: 'قطعة من اللي في الطلب مش متاحة دلوقتي — حدّث الصفحة وجرّب تاني' });
        if (!(Number(p.price) > 0)) return res.status(400).json({ error: 'سعر «' + p.name + '» لسه ما اتحددش — كلّمنا على واتساب ونحدده ونكمّل الطلب' });
        const qty = Math.min(20, Math.max(1, Math.floor(num(raw.qty) || 1)));
        const item = { id: p.id, name: p.name, price: Math.max(0, Math.round(num(p.price))), qty, madeToOrder: p.madeToOrder !== false };
        const vlist = ACC_VARIANTS[p.id];
        if (Array.isArray(vlist) && vlist.length) {
          const want = String(raw.variant || '').trim();
          const v = vlist.find((x) => x.id === want);
          if (!v) { const lab = ACC_VARIANT_LABEL[p.id]; const what = (lab && lab.hintAr) ? lab.hintAr : 'اختار النسخة اللي على مقاس عربيتك قبل ما تطلب'; return res.status(400).json({ error: what + ' — «' + p.name + '» ليها أكتر من اختيار' }); }
          item.variant = v.id;
          item.variantAr = v.ar;
          item.variantEn = v.en;
          // 💰 كل اختيار ليه سعره (ألوان ٤٠٠ / أسود ١٢٥) — السعر بيتحدد من السيرفر مش من الصفحة
          if (Number(v.price) > 0) item.price = Math.max(0, Math.round(Number(v.price)));
        }
        if (deal && deal.state === 'live' && accFits(p, deal)) { item.fullPrice = item.price; item.price = accDealPrice(item.price, deal); item.offerPct = deal.pct; if (deal.flash) item.flash = deal.pct; }
        items.push(item);
      }
      if (!items.length) return res.status(400).json({ error: 'الطلب فاضي — اختار قطعة الأول' });

      const name = txt(b.name, 60);
      const phone = normPhone(b.phone);
      if (name.length < 3) return res.status(400).json({ error: 'اكتب اسمك بالكامل' });
      if (!validPhone(phone)) return res.status(400).json({ error: 'رقم الموبايل مش مظبوط — ١١ رقم يبدأ بـ ٠١' });
      const fulfillment = b.fulfillment === 'shipping' ? 'shipping' : 'pickup';
      const governorate = fulfillment === 'shipping' ? txt(b.governorate, 40) : '';
      const address = fulfillment === 'shipping' ? txt(b.address, 300) : '';
      if (fulfillment === 'shipping') {
        if (!GOVERNORATES.includes(governorate)) return res.status(400).json({ error: 'اختار المحافظة من القائمة' });
        if (address.length < 10) return res.status(400).json({ error: 'اكتب العنوان بالتفصيل (شارع، رقم عمارة، علامة مميزة)' });
      }
      const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
      // السعر اللي العميل شايفه أقل من الحقيقي (العرض خلص والصفحة مفتوحة) → نقوله قبل ما نسجّل
      if (Number(b.expect) > 0 && subtotal > Number(b.expect)) return res.status(409).json({ error: `العرض خلص والسعر بقى ${subtotal} ج.م — حدّث الصفحة وأكّد لو مناسبك`, priceChanged: true });
      const shipping = fulfillment === 'shipping' ? Math.max(0, Math.round(num(settings.shippingFee))) : 0;
      const total = subtotal + shipping;

      const orders = await loadOrders();
      let number = 'ACC-' + String(Date.now()).slice(-6);
      while (orders.some((o) => o.number === number)) number = 'ACC-' + String(Date.now() + Math.floor(Math.random() * 900)).slice(-6);

      const now = Date.now();
      const order = {
        id: 'aco' + now,
        number,
        createdAt: new Date(now).toISOString(),
        // 🔒 الطلب بيتسجل «بانتظار الدفع» — مش بيتأكد ومش بيدخل التنفيذ غير لما الفلوس تتأكد
        status: 'awaiting_payment',
        payment: 'instapay',
        paid: false,
        customer: { name, phone, governorate, address },
        fulfillment,
        items,
        subtotal,
        shipping,
        total,
        notes: txt(b.notes, 400),
        payBy: new Date(now + Math.max(1, num(settings.payWindowHours) || 24) * 36e5).toISOString(),
        payTo: { handle: settings.instapayHandle, phone: settings.instapayPhone },
        // 🔗 بقى عايش في قايمة الطلبات الموحدة مع المتجر
        kind: 'acc',
        source: 'accessories',
        channel: 'website',
        timeline: [{ s: 'created', at: new Date(now).toISOString(), by: name }]
      };
      orders.unshift(order);
      await saveOrders(orders);
      await logActivity('order', `🧩 طلب اكسسوار ${number} من ${name} — ${total} ج.م (بانتظار الدفع بانستاباي)`);
      try {
        await pushAdmins({
          kind: 'order', perm: 'orders',
          title: `🧩 طلب اكسسوار جديد — ${number}`,
          body: `${name} · ${total} ج.م · ${fulfillment === 'shipping' ? 'شحن ' + governorate : 'استلام من الفرع'} — بانتظار تحويل انستاباي`,
          url: '/admin.html#acc'
        });
      } catch { /* الإشعار مش شرط */ }
      try { await notifyOrder(order, 'acc_received'); } catch { /* لو واتساب مقفول أو القالب لسه ماوافقش */ }
      return res.status(201).json(order);
    }

    /* ================= سكرين التحويل + رقم العملية ================= */
    if (action === 'proof' && req.method === 'POST') {
      if (!rateLimit(req, res, 'acc_proof', 8)) return;
      const b = req.body || {};
      const img = String(b.image || '');
      if (!/^data:image\/(jpeg|png|webp);base64,/.test(img) || img.length > 900000) {
        return res.status(400).json({ error: 'السكرين مش مظبوط أو أكبر من اللازم — صوّر الشاشة تاني' });
      }
      const ref = txt(b.ref, 40);
      if (ref.length < 4) return res.status(400).json({ error: 'اكتب رقم عملية التحويل من تطبيق انستاباي (٤ حروف/أرقام على الأقل)' });
      const orders = await loadOrders();
      const order = orders.find((o) => o.number === normNo(b.number) && normPhone(o.customer.phone) === normPhone(b.phone));
      if (!order) return res.status(404).json({ error: 'مفيش طلب بالرقم والموبايل دول — اتأكد منهم' });
      if (order.status === 'cancelled') return res.status(400).json({ error: 'الطلب ده ملغي' });
      await setKV(PROOF_PREFIX + order.number, { image: img, at: new Date().toISOString(), ref });
      order.paymentRef = ref;
      order.proofAt = new Date().toISOString();
      order.proofSubmitted = true;
      order.timeline = (order.timeline || []).concat({ s: 'proof', at: order.proofAt, by: order.customer.name, amt: order.total }).slice(-30);
      await saveOrders(orders);
      await logActivity('order', `📸 سكرين تحويل اكسسوار ${order.number} — رقم العملية ${ref} — ${order.total} ج.م`);
      try {
        await pushAdmins({
          kind: 'order', perm: 'orders',
          title: `📸 تحويل اكسسوار — ${order.number}`,
          body: `${order.customer.name} حوّل ${order.total} ج.م · رقم العملية ${ref} — راجع انستاباي وأكّد`,
          url: '/admin.html#acc'
        });
      } catch { /* الإشعار مش شرط */ }
      return res.status(200).json({ ok: true, number: order.number, status: order.status, statusAr: STATUS_AR[order.status] });
    }

    /* ================= حالة طلب (للعميل) ================= */
    if (action === 'track' && req.method === 'GET') {
      if (!rateLimit(req, res, 'acc_track', 20)) return;
      const orders = await loadOrders();
      const order = orders.find((o) => o.number === normNo(req.query.number) && normPhone(o.customer.phone) === normPhone(req.query.phone));
      if (!order) return res.status(404).json({ error: 'مفيش طلب بالرقم والموبايل دول' });
      const s = await loadSettings();
      return res.status(200).json({
        number: order.number, status: order.status, statusAr: STATUS_AR[order.status],
        createdAt: order.createdAt, items: order.items, subtotal: order.subtotal, shipping: order.shipping, total: order.total,
        fulfillment: order.fulfillment, customer: { name: order.customer.name, governorate: order.customer.governorate },
        paid: Boolean(order.paid), paidAt: order.paidAt, proofAt: order.proofAt, payBy: order.payBy,
        paymentRef: order.paymentRef || '', notes: order.notes,
        settings: publicSettings(s), timeline: order.timeline || []
      });
    }

    /* ================= الطلبات (إدارة) ================= */
    // GET بتيجي ?action=orders، والتعديل بييجي ?action=order (نفس الاسم اللي اللوحة بتستخدمه)
    if (action === 'orders' || action === 'order') {
      if (!requireAdmin(req, res, 'orders')) return;
      if (req.method === 'GET') {
        if (req.query.proof) {
          const r = await getKV(PROOF_PREFIX + normNo(req.query.proof), null);
          return res.status(r ? 200 : 404).json(r || { error: 'مفيش سكرين للطلب ده' });
        }
        return res.status(200).json(await loadOrders());
      }
      if (req.method === 'PUT') {
        const b = req.body || {};
        const orders = await loadOrders();
        const order = orders.find((o) => o.id === b.id);
        if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
        const who = (req.adminWho && req.adminWho.name) || 'المالك';
        const at = new Date().toISOString();

        // ✅ «الفلوس وصلت» — بيقفل الدفع وبيبدأ التنفيذ
        if (b.markPaid) {
          if (order.paid) return res.status(200).json(order);
          order.paid = true; order.paidAt = at; order.paidBy = who; order.paidVia = 'instapay';
          order.paidAmount = num(order.total);
          if (order.status === 'awaiting_payment') order.status = 'confirmed';
          order.timeline = (order.timeline || []).concat({ s: 'paid', at, by: who, amt: order.paidAmount }).slice(-30);
          await saveOrders(orders);
          await logActivity('order', `✅ تأكيد دفع اكسسوار ${order.number} — ${order.paidAmount} ج.م بواسطة ${who}`, who);
          try { await notifyOrder(order, 'confirmed'); } catch {}
          return res.status(200).json(order);
        }
        if (b.unmarkPaid) {
          ['paid', 'paidAt', 'paidBy', 'paidVia', 'paidAmount'].forEach((k) => delete order[k]);
          if (order.status === 'confirmed') order.status = 'awaiting_payment';
          order.timeline = (order.timeline || []).concat({ s: 'unpaid', at, by: who }).slice(-30);
          await saveOrders(orders);
          await logActivity('order', `↩️ إلغاء تأكيد دفع اكسسوار ${order.number}`, who);
          return res.status(200).json(order);
        }
        if (b.status) {
          if (!STATUSES.includes(b.status)) return res.status(400).json({ error: 'حالة غير صحيحة' });
          // ممنوع نبدأ التنفيذ قبل تأكيد الفلوس
          if (['confirmed', 'in_production', 'shipped', 'with_courier', 'delivered'].includes(b.status) && !order.paid) {
            return res.status(400).json({ error: 'الطلب ده لسه مادفعش — أكّد استلام الفلوس الأول' });
          }
          order.status = b.status;
          order.timeline = (order.timeline || []).concat({ s: b.status, at, by: who }).slice(-30);
          await saveOrders(orders);
          await logActivity('order', `🧩 اكسسوار ${order.number}: ${STATUS_AR[b.status]} — ${who}`, who);
          if (['shipped', 'delivered', 'cancelled'].includes(b.status)) { try { await notifyOrder(order, b.status); } catch {} }
          return res.status(200).json(order);
        }
        if (b.notes !== undefined) {
          order.adminNotes = txt(b.notes, 600);
          await saveOrders(orders);
          return res.status(200).json(order);
        }
        return res.status(400).json({ error: 'مفيش عملية محددة' });
      }
      return res.status(405).json({ error: 'Method not allowed' });
    }

    return res.status(404).json({ error: 'المسار غير موجود' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
