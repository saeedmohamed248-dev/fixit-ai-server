// 🧠 عقل فيكست — بتاعنا بالكامل: مفيش جيميناي ولا أي خدمة برّه، ومفيش تكلفة على الرسالة
// بيفهم العامية المصرية بقواعد وقاموس قطع غيار، وبيرد من منتجاتنا، وبيتعلّم من ردود صاحب المتجر (الدروس).
// مابيخمّنش: لو مش فاهم بيرجّع sure = false، والسؤال بيتسجّل علشان نعلّمهوله.
import { normalizeAr, searchScore, carCodes } from './util.js';
import { CARS } from './routes/car.js';
import { inEgypt } from './routes/feed.js';

export const N = (s) => normalizeAr(latin(s));
export const latin = (x) => String(x ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const set = (s) => new Set(s.split(/\s+/).filter(Boolean).map(N));
const pick = (list, seed) => list[[...String(seed || '')].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % list.length];
// «والمساعد» → مساعد ، «للفرامل» → فرامل
const bare = (w) => { for (const p of ['وال', 'بال', 'فال', 'كال', 'لل', 'ال']) if (w.startsWith(p) && w.length - p.length >= 3) return w.slice(p.length); return w; };

/* ==================== 🔢 الأسعار بالكلام ==================== */
const UNITS = { واحد: 1, اتنين: 2, اثنين: 2, تلاته: 3, ثلاثه: 3, تلات: 3, تلت: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, تمانيه: 8, ثمانيه: 8, تمن: 8, تمان: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10, حداشر: 11, اتناشر: 12, تلتاشر: 13, اربعتاشر: 14, خمستاشر: 15, ستاشر: 16, سبعتاشر: 17, تمنتاشر: 18, تسعتاشر: 19, عشرين: 20, تلاتين: 30, ثلاثين: 30, اربعين: 40, خمسين: 50, ستين: 60, سبعين: 70, تمانين: 80, ثمانين: 80, تسعين: 90, ميه: 100, مايه: 100, ميتين: 200, مئتين: 200, تلتميه: 300, تلتمايه: 300, ربعميه: 400, ربعمايه: 400, اربعميه: 400, خمسميه: 500, خمسمايه: 500, ستميه: 600, ستمايه: 600, سبعميه: 700, سبعمايه: 700, تمنميه: 800, تمنمايه: 800, تمانميه: 800, تسعميه: 900, تسعمايه: 900 };
const K = new Set(['الف', 'الاف', 'تلاف', 'تالاف', 'k']);
const MONEY = set('جنيه جنيها ج جم egp le'), NOT_PRICE = set('شهر شهور شهرين يوم ايام ساعه ساعات سنه سنين دقيقه دقايق قطعه قطع حبه كيلو كم مللي سنتي لتر');
const word = (t) => (t in UNITS ? UNITS[t] : t.startsWith('و') && t.slice(1) in UNITS ? UNITS[t.slice(1)] : t.startsWith('ب') && t.slice(1) in UNITS ? UNITS[t.slice(1)] : null);
// كل المبالغ اللي في الجملة: [{ n, marked, at }] — marked = جنبها «جنيه» أو «ب»
export function amounts(text) {
  const src = latin(text).toLowerCase().replace(/(\d)[,،٬](?=\d{3}(?!\d))/g, '$1').replace(/(\d)[٫,](\d)/g, '$1.$2').replace(/(\d)\s*k\b/g, '$1 k').replace(/([^\d.\s])(\d)/g, '$1 $2').replace(/(\d)([^\d.\s])/g, '$1 $2');
  const toks = src.replace(/[^\p{L}\p{N}.%\s]/gu, ' ').split(/\s+/).filter(Boolean).map((t) => (/^\d+(\.\d+)?$/.test(t) ? t : t === '%' ? t : normalizeAr(t.replace(/\./g, ' ')))).filter(Boolean);
  const out = []; let total = 0, cur = null, big = false, mark = false, start = -1, less = false;
  const end = (i) => { if (cur !== null || total) { const n = total + (cur || 0), nx = toks[i]; if (n > 0 && !(nx && (NOT_PRICE.has(nx) || nx === '%'))) out.push({ n: Math.round(n * 100) / 100, marked: mark || Boolean(nx && MONEY.has(nx)), at: start }); } total = 0; cur = null; big = false; mark = false; start = -1; less = false; };
  toks.forEach((t, i) => {
    const w = t.startsWith('و') && t.length > 1 ? t.slice(1) : t, b = t.startsWith('ب') ? t.slice(1) : null;
    const num = /^\d+(\.\d+)?$/.test(t) ? Number(t) : null, begin = () => { if (start < 0) { start = i; mark = toks[i - 1] === 'ب' || toks[i - 1] === 'بـ' || (b !== null && (b in UNITS || K.has(b) || b === 'الفين')); } };
    if (num !== null) { if (cur !== null && !/^و$/.test(toks[i - 1] || '')) end(i); if (total && num >= 1000) end(i); begin(); cur = (cur || 0) + num; }
    else if (K.has(w) || (b && K.has(b))) { begin(); total += (cur === null ? 1 : cur) * 1000; cur = null; big = true; }
    else if (w === 'الفين' || b === 'الفين') { if (total) end(i); begin(); total += 2000; big = true; }
    else if (word(t) !== null) { begin(); const v = word(t); cur = cur !== null && cur < 10 && v === 100 ? cur * 100 : (cur || 0) + v; }
    else if (big && w === 'الا') less = true;
    else if (big && (w === 'نص' || w === 'ربع')) { total += (less ? -1 : 1) * (w === 'نص' ? 500 : 250); less = false; }
    else if (t === 'و') { /* الف و 500 */ }
    else end(i);
  });
  end(toks.length);
  return out;
}

// «4 قطع» / «اربع حتت» / «كمية 4» / «عدد عشرة» → الكمية
const QTY_AFTER = /^(قطع|قطعه|قطعتين|حته|حتت|حبه|حبات|وحده|وحدات|طقم|اطقم|علبه|علب|جوز|اجواز)$/;
export function inventoryNumber(text) {
  const w = N(text).split(' ').filter(Boolean); if (w.includes('قطعتين') || w.includes('حتتين') || w.includes('طقمين')) return 2;
  const v = (x) => (/^\d{1,4}$/.test(x || '') ? Number(x) : x && word(x) !== null ? word(x) : 0);
  for (let i = 0; i < w.length; i++) { if (QTY_AFTER.test(w[i]) && v(w[i - 1])) return v(w[i - 1]); if (i && HEADS.has(bare(w[i])) && v(w[i - 1]) && v(w[i - 1]) < 100) return v(w[i - 1]); if (/^(كميه|الكميه|بكميه|عدد|عددهم|العدد)$/.test(w[i]) && v(w[i + 1])) return v(w[i + 1]); }
  return 0;
}

/* ==================== 🚗 العربية والشاسيه ==================== */
const AR_CODE = { اف: 'F', اي: 'E', جي: 'G', اكس: 'X', ار: 'R' };
const SERIES = { اولي: 1, تانيه: 2, تالته: 3, ثالثه: 3, رابعه: 4, خامسه: 5, سادسه: 6, سابعه: 7 };
const WMI = /^(WBA|WBS|WBY|WBX|WB1|WMW|WMZ|4US|5US|5UX|5UM|5YM|3MW|3MF|3AV|LBV|LBE|X4X|NC0|PL9|MMF)/;
export function readCar(text) {
  const raw = latin(text), up = raw.toUpperCase(), n = N(raw), codes = new Set();
  const vin = (up.replace(/[\s-]/g, ' ').match(/[A-HJ-NPR-Z0-9]{17}/) || [])[0] || '';
  const rest = up.replace(vin || /$^/, ' ');
  for (const m of rest.matchAll(/(?:^|[^A-Z0-9])([EFGRU]\s?-?\d{2}|X[1-7])(?![A-Z0-9])/g)) codes.add(m[1].replace(/[\s-]/g, ''));
  for (const m of n.matchAll(/(?:^|\s)(?:ال|لل|ل)?(اف|اي|جي|اكس|ار)\s?(\d{1,2})(?!\d)/g)) { const c = AR_CODE[m[1]] + m[2]; if (/^(X[1-7]|[EFGR]\d{2})$/.test(c)) codes.add(c); }
  const model = (rest.match(/(?:^|[^A-Z0-9])([1-8][1-6]\d(?:LI|XI|I|D|E)|M[1-8]|M\d{3}I)(?![A-Z0-9])/) || rest.match(/(?:BMW|بي ام|بيام|موديل|الفئة)\s*([1-8][1-6][058])(?!\d)/) || [])[1] || '';
  const mini = /\bmini\b|cooper|ميني|كوبر/i.test(raw);
  const hasCar = codes.size || model || mini || /الفيه|موديل|سنه|bmw|بي ام|عربيتي/i.test(n + raw);
  const year = hasCar ? ((raw.replace(vin || /$^/, ' ').match(/(?:^|\D)((?:19[89]|20[0-3])\d)(?!\d)/) || [])[1] || '') : '';
  const sm = n.match(/الفيه (?:ال)?(\S+)/), series = sm ? (/^[1-8]$/.test(sm[1]) ? Number(sm[1]) : SERIES[bare(sm[1])] || 0) : model && /^\d/.test(model) ? Number(model[0]) : 0;
  // «الفئة التالتة 2013» → الأكواد اللي كانت بتنزل في السنة دي
  let maybe = [];
  if (!codes.size && series && year) maybe = Object.values(CARS).flatMap((g) => Object.entries(g || {})).filter(([c, v]) => /^[EFG]\d{2}$/.test(c) && Array.isArray(v) && new RegExp('الفئة ' + series + '(\\s|$)').test(v[0]) && (([a, b]) => year >= a && year <= (b || 2035))(String(v[1]).match(/\d{4}/g) || [9999])).map(([c]) => c);
  const label = [...codes, mini && !codes.size ? 'MINI Cooper' : '', model, !codes.size && !model && series ? `الفئة ${series}` : '', year].filter(Boolean).join(' ');
  return { vin, codes: [...codes], maybe, model, year, mini, label, vinOk: vin ? WMI.test(vin) : false };
}
export const vinKey = (vin) => String(vin || '').toUpperCase().slice(3, 7); // كود النوع عند BMW — بنتعلّم معناه من العربيات اللي عدّت علينا

/* ==================== 🔩 اسم القطعة ==================== */
const HEADS = set(`مساعد مساعدين مقص مقصات فانوس فوانيس كشاف كشافات اسطب اسطبات استوب شبوره طرمبه طرمبات طلمبه طلمبات تيل فحمات طنبوره طنابير ديسك ديسكات دسك دسكات كاليبر
رديتر ردياتير رادياتير مروحه ثرموستات ترموستات بلف كولر انتركولر قربه خرطوم خراطيم كوع ماسك شبكه مرايا مرايه مرايات اكصدام اكسدام صدام صدادات رفرف رفارف كبوت شنطه باب ابواب زجاج ازاز بربريز
موتور محرك ماتور فتيس جيربوكس جربوكس كلتش دبرياج فولان كاتينه سير سيور شداد بلي بليه جوان جوانات وش غطا غطاء كرتيره كارتيره كرتيل بستم شنبر صباب صبابات كامه تيربو توربو سوبر
حساس حساسات سنسور كويل كويلات بوبينه موبينه موبينات بوجيه بوجيهات شمعه شمعات دينامو مارش بطاريه كنترول كمبيوتر ضفيره ريلاي فيوز فيشه موزع
فلتر فلاتر زيت فاكيوم رشاش رشاشات انجكتور انجكتورات بخاخ بخاخات جلبه جلب قاعده قواعد كاوتشه عمود عمدان كوبلن كردان كرونه كرونا ترس دريكسيون طاره بارات بيضه ميزان وصله وصلات كباس كمبروسر كمبريسور تكييف
كرسي كراسي تابلوه شاشه شاشات راديو سماعه سماعات زرار زراير مقبض اكره كالون قفل لمبه لمبات زينون ليد جنط جنوط كاوتش اطار شكمان علبه دبه انتيك مساحات مساحه لوجو علامه سبويلر هوايه هوايات عداد
headlight taillight bumper mirror radiator pump filter sensor coil brake pads disc rotor shock strut arm bushing gasket thermostat turbo injector alternator starter compressor grille hood door fender`);
const STOP = set(`عايز عاوز عايزه عاوزه محتاج محتاجه بدور ادور اسال سؤال سعر سعره سعرها بكام بكم كام موجود موجوده متوفر متوفره متاح متاحه عندكم عندك عندكو فيه في هل لو سمحت سمحتو من علي عن مع ممكن يا باشا كابتن حضرتك حضرتكم
السلام عليكم سلام وعليكم مساء صباح الخير النور اهلا هاي هلو ازيك ازيكم انا احنا انت هي هو دي ده دا دول اللي عربيه عربيتي العربيه بتاعتي بتاع بتاعه موديل سنه شاسيه رقم bmw بي ام دبليو ميني كوبر mini cooper فئه
جديد جديده مستعمل مستعمله استيراد وارد اصلي اصليه كسر زيرو شكرا تمام طيب ايوه اه لا مش كمان برضو بس وكمان لل ل ب و او كل حاجه قطعه قطع غيار اشتري اطلب ابعت ابعتلي ابعتولي صوره صورتها عشان علشان لانها لاني خربت اتكسرت اتكسر باظ باظت the for i need want price of do you have and a my`);
const COND = [[/(^|\s)(?:ال|وال|و)?(جديد|جديده|زيرو|new)(\s|$)/, 'new'], [/(^|\s)(?:ال|وال|و)?(مستعمل|مستعمله|استيراد|وارد|كسر|used)(\s|$)/, 'used']];
export const readCond = (text) => { const n = N(text), hit = COND.filter(([re]) => re.test(n)).map((x) => x[1]); return hit.length === 1 ? hit[0] : 'any'; };
export function readPart(text) {
  const raw = latin(text).replace(/https?:\S+/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean), out = [];
  for (let i = 0; i < raw.length && out.length < 3; i++) {
    const t = N(raw[i]); if (!(HEADS.has(t) || HEADS.has(bare(t)) || (t.startsWith('و') && HEADS.has(bare(t.slice(1)))))) continue;
    const words = [raw[i].replace(/^(وال|لل|ال)/, '')];
    let j = i + 1;
    for (; j < raw.length && words.length < 5; j++) { const w = N(raw[j]); if (STOP.has(w) || STOP.has(bare(w)) || /^\d+$/.test(w) || /^[efgrux]\d{1,2}$/i.test(w) || /^[1-8]\d\d(li|xi|i|d|e)$/i.test(w) || /^(ال|لل|ل)?(اف|اي|جي|اكس)$/.test(w) || /^(ال)?فيه$/.test(w) || HEADS.has(w.replace(/^و/, '')) && w.startsWith('و')) break; words.push(raw[j]); }
    out.push(words.join(' ')); i = j - 1;
  }
  return out;
}
export function findProducts(products, part, codes = [], cond = 'any') {
  if (!part) return [];
  const fits = (p) => { const c = carCodes(p); return !codes.length || !c.length || c.some((x) => codes.includes(x)); };
  return products.filter((p) => inEgypt(p) && fits(p) && (cond === 'any' || p.condition === cond)).map((p) => [p, searchScore(p, part)]).filter(([, s]) => s >= 100)
    .sort((a, b) => (b[0].stock > 0) - (a[0].stock > 0) || (carCodes(b[0]).length > 0) - (carCodes(a[0]).length > 0) || b[1] - a[1]).map(([p]) => p);
}

/* ==================== 🎓 الدروس ==================== */
const FILL = set('في فيه فيها من علي عن يا هو هي ده دي ايه اي انا انت لو سمحت ممكن هل و او بس طيب طب باشا عايز عاوز اعرف عندكم عندكو حضرتك بتعملو بتعمل يعني كمان برضو بقي');
const keys = (s) => [...new Set(N(s).split(' ').map(bare).filter((w) => w.length > 1 && !FILL.has(w)))];
const near = (a, b) => a === b || (a.length > 3 && b.length > 3 && (a.startsWith(b.slice(0, -1)) || b.startsWith(a.slice(0, -1))));
export function similar(a, b) { const x = keys(a), y = keys(b); if (!x.length || !y.length) return 0; return (2 * x.filter((w) => y.some((v) => near(w, v))).length) / (x.length + y.length); }
export function lesson(text, lessons) { let best = null, top = 0; for (const l of lessons || []) for (const q of l.q || []) { const s = similar(text, q); if (s > top) { top = s; best = l; } } return top >= 0.7 ? best : null; }

/* ==================== 💬 فهم العميل ==================== */
const has = (n, ...ws) => ws.some((w) => new RegExp('(^|\\s)' + w + '(\\s|$)').test(n));
export const isNo = (n) => has(n, 'لا', 'لاء', 'لاا+', 'خلاص مش عايز', 'مش عايز', 'مش عاوز', 'مش محتاج', 'مش محتاجه', 'الغي', 'الغيها', 'مش دلوقتي', 'شكرا مش', 'no');
export const isYes = (n) => !isNo(n) && has(n, 'اه', 'ايوه', 'ايوا', 'اها', 'نعم', 'تمام', 'ماشي', 'موافق', 'موافقه', 'اوك', 'اوكي', 'ok', 'okay', 'yes', 'تمم', 'احجز', 'احجزها', 'احجزهالي', 'احجزه', 'خلاص ماشي', 'يلا', 'ابعتها', 'ابعتهالي', 'هاخدها', 'عايزها', 'عاوزها', 'اكيد', 'توكلنا', 'علي بركه الله');
const INTENTS = [
  ['bot', /انت (بوت|روبوت|انسان|بني ادم|حقيقي|الي)|بكلم (بوت|روبوت|انسان|حد حقيقي)|ده بوت|are you (a )?(bot|human)/],
  ['human', /(اكلم|كلمني|يكلمني|اتكلم مع|عايز|عاوز) (حد|موظف|مسوول|مدير|انسان|بني ادم|خدمه)|كلموني|اتصلو بيا|رقم المدير/],
  ['complain', /شكوي|نصب|نصابين|حراميه|اتاخر|متاخر|محدش بيرد|زعلان|وحش|سيء|سييء|زفت|غلط القطعه|القطعه غلط|مكسور|مكسوره|عطلانه|مش شغاله|بايظ|هشتكي/],
  ['return', /ارجع|ارجاع|استرجاع|استبدال|ابدل|ابدلها|رجعت|مرتجع/],
  ['order', /طلبي|الاوردر|اوردري|طلبيه|وصل فين|فين الطلب|شحنتي|الشحنه فين|اتبع|تتبع|هيوصل امتي|هتوصل امتي|ord \d|ord\d/],
  ['fit', /(تركب|يركب|راكبه|مناسب|مناسبه|ينفع|تنفع) (علي|عربيتي|ل|مع)|هتركب|بتركب/],
  ['warranty', /ضمان/], ['pay', /ادفع|الدفع|انستاباي|فودافون كاش|فيزا|تقسيط|قسط|كاش|عند الاستلام|تحويل|محفظه/],
  ['ship', /شحن|توصيل|توصل|بتوصلو|التوصيل|المحافظات|دليفري/], ['where', /فين المحل|عنوان|العنوان|مكانكم|مكانكو|فين مكان|لوكيشن|location|فروع|الفرع فين|انتو فين/],
  ['hours', /مواعيد|بتفتحو|فاتحين|بتقفلو|شغالين امتي|النهارده شغالين|اجازه/], ['discount', /خصم|تخفيض|اخر سعر|اخره كام|غالي|ارخص|نزل شويه|عرض|عروض|كوبون/],
  ['original', /اصلي|تقليد|صيني|هاي كوبي|بلد المنشا|ماركه ايه/],
  ['thanks', /^(شكرا|تسلم|متشكر|الف شكر|ميرسي|حبيبي|تمام شكرا|thanks|thank you)/], ['hello', /^(السلام عليكم|سلام|اهلا|هاي|هلو|مساء الخير|صباح الخير|ازيك|ازيكم|hello|hi|hey|الو|ابدا|get started)/],
];
export const intentsOf = (text) => { const n = N(text); return INTENTS.filter(([, re]) => re.test(n)).map((x) => x[0]); };
const GOVS = ['القاهرة', 'الجيزة', 'القليوبية', 'الإسكندرية', 'اسكندرية', 'البحيرة', 'الدقهلية', 'المنصورة', 'الغربية', 'طنطا', 'المنوفية', 'الشرقية', 'الزقازيق', 'كفر الشيخ', 'دمياط', 'بورسعيد', 'الإسماعيلية', 'السويس', 'الفيوم', 'بني سويف', 'المنيا', 'أسيوط', 'سوهاج', 'قنا', 'الأقصر', 'أسوان', 'البحر الأحمر', 'الغردقة', 'مطروح', 'الوادي الجديد', 'شمال سيناء', 'جنوب سيناء', 'شرم الشيخ'];
export const readGov = (text) => { const n = ' ' + N(text) + ' '; return GOVS.find((g) => n.includes(' ' + N(g) + ' ') || n.includes(' ' + bare(N(g)) + ' ')) || ''; };
export const looksAddress = (text) => { const n = N(text); return n.split(' ').length >= 4 && (/شارع|ش |عماره|برج|شقه|الدور|ميدان|حي |مدينه|قريه|مركز|بجوار|جنب|امام|كمبوند|مساكن|منطقه|تجمع/.test(n + ' ') || Boolean(readGov(text))); };

// 🩺 بيوصف عطل («بتزن لما بلف»): ده تشخيص مش اسم قطعة — «بلف» هنا مش البلف
const SYMPTOM = /بتزن|بيزن|زنه|بترعش|بيرعش|رعشه|بتهز|بيهز|بتسحب|بتسخن|بيسخن|سخنت|بتفوت|بتطفي|بتقطع|مابتدورش|مش بتدور|مش راضيه تدور|بتطلع دخان|صوت غريب|بتخبط|بيخبط|بتزيق|بيزيق|بتنقص|بتسرب|بيسرب|لمبه .*(منوره|نورت|ولعت)/;
export const isSymptom = (text) => SYMPTOM.test(N(text));

// 🤔 ليه مااشتراش؟ من كلامه هو
export const WHY = { price: 'السعر غالي عليه', elsewhere: 'لقاها في مكان تاني', late: 'اتأخرنا عليه', later: 'أجّلها', noneed: 'مابقاش محتاجها', fit: 'مش مناسبة لعربيته', trust: 'مش مطمّن للحالة أو الضمان', missing: 'ماعندناش القطعة', other: 'سبب تاني' };
const WHY_RE = [['elsewhere', /لقيتها|لقيت|اشتريتها|اشتريت|جبتها|جبت|من بره|مكان تاني|محل تاني|حد تاني/], ['late', /اتاخرت|اتاخرتو|استنيت|مستني من|بعد ايه/], ['price', /غالي|غاليه|السعر|سعرها|سعركم|ارخص|كتير عليا|مش معايا|الميزانيه|عالي/], ['later', /بعدين|مش دلوقتي|اجلت|اجلتها|اجل|الشهر الجاي|لما اقبض|وقت تاني|لسه بفكر/], ['fit', /مش راكبه|مش مناسبه|مش نفس|مش هي|مش بتاعت/], ['trust', /مستعمل|مش اصلي|ضمان|مضمون|قلقان|مش مطمن/], ['noneed', /مش محتاج|صلحت|صلحتها|اتصلحت|بعت العربيه|القديمه اشتغلت|مابقيتش/]];
export const readWhyNot = (text) => { const n = N(text), h = WHY_RE.find(([, re]) => re.test(n)); return h ? h[0] : ''; };

export const INFO = {
  address: 'الحي العاشر، مدينة نصر، القاهرة', hours: 'كل يوم من 12 الضهر لـ 11 بالليل، والحد إجازة',
  ship: 'بنشحن لكل المحافظات، وتكلفة الشحن بتتحدد حسب المحافظة وبنأكدها معاك قبل ما الطلب يخرج', pay: 'عند الاستلام، أو انستاباي، أو محفظة، أو فيزا من الموقع',
  warranty: 'الجديد ضمان سنة ضد عيوب الصناعة، والمستعمل الوارد ضمان شهر ضد أي عيب فني', returns: 'خلال 14 يوم من الاستلام لو القطعة مش مطابقة أو فيها عيب، بشرط ماتكونش اتركبت',
};
const ORDER_AR = { new: 'لسه بيتراجع وهنأكده معاك', confirmed: 'اتأكد وبيتجهّز', shipped: 'خرج للشحن وفي الطريق', with_courier: 'مع المندوب وفي الطريق ليك', delivered: 'متسجل عندنا إنه اتسلّم', cancelled: 'ملغي' };

// ctx: { text, id, name, slot, products, orders, cases, lessons, info, settings, vinModel(vin)→'F30'|'' , site }
// بيرجّع نفس شكل رد الذكاء الخارجي + slot الجديد + sure
export function think(ctx) {
  const { text, products, cases = [], info = INFO, site = '' } = ctx, n = N(text), t = ctx.settings.team, seed = ctx.id || text;
  const slot = { ...(ctx.slot || {}) }, ask = slot.ask || ''; delete slot.ask;
  const out = { reply: '', human: false, request: null, accept: '', decline: '', name: '', address: '', city: '', restock: '', whyNot: '', whyId: '', offer: null, sure: true, slot, why: '' };
  const say = (why, ...v) => { out.reply = pick(v, seed); out.why = why; return out; };
  const human = (why, ...v) => { say(why, ...v); out.human = true; return out; };
  const it = intentsOf(text), quoted = cases.find((c) => c.stage === 'quoted'), won = cases.find((c) => c.stage === 'won');

  // 🚨 اللي لازم بني آدم
  if (it.includes('bot')) return say('bot', 'أيوه أنا المساعد الآلي بتاع FixIt 😄 بس ورايا فريق حقيقي. تحب حد منهم يكلمك؟', 'بصراحة أنا مساعد آلي، والفريق معايا أول بأول. لو تحب تكلم حد منهم قولي.');
  if (it.includes('complain')) return human('complain', 'حقك عليا، هخلي حد من الفريق يتابع معاك الموضوع ده حالاً.', 'معلش على اللي حصل، بحوّلك دلوقتي لحد يحلها معاك.');
  if (it.includes('human')) return human('human', 'حاضر، هخلي حد من الفريق يكلمك في أقرب وقت.', 'تمام، بلّغتهم وحد هيرد عليك هنا.');

  const car = readCar(text), parts = readPart(text), short = n.split(' ').length <= 6;
  if (car.vin) { slot.vin = car.vin; const m = ctx.vinModel ? ctx.vinModel(car.vin) : ''; if (m && !car.codes.length) { car.codes = [m]; car.label = m; car.learned = true; } }
  if (car.label) { slot.car = car.label; slot.codes = car.codes.length ? car.codes : car.maybe; }
  const cond = readCond(text); if (cond !== 'any') slot.cond = cond;

  // 🤔 سألناه ليه مش عايزها
  if (ask === 'why' && slot.whyId) {
    const id = slot.whyId, w = readWhyNot(text); delete slot.whyId;
    if (!parts.length && (w || short)) { out.whyId = id; out.whyNot = w || 'other'; return say('why', 'تسلم إنك قلتلي 🙏 ولو احتجت أي حاجة أنا موجود.', 'مفهوم، شكراً ليك. تحت أمرك في أي وقت.'); }
  }
  // 📦 العنوان بعد الموافقة
  if (won && !won.address) {
    if (looksAddress(text)) { const nm = (n.match(/اسمي/) ? text.replace(/.*اسمي\s*/, '').split(/[،,\n]| و| عنوان/)[0] : text.split(/[\n،,]/).length > 1 && !/\d/.test(text.split(/[\n،,]/)[0]) ? text.split(/[\n،,]/)[0] : won.name || ctx.name || '').trim(); Object.assign(out, { accept: won.id, name: nm.split(' ').length <= 5 ? nm : won.name || ctx.name || '', address: text.replace(/\s+/g, ' ').trim(), city: readGov(text) }); return say('address', 'وصل العنوان 👌 هنأكد معاك الطلب والشحن.', 'تمام كده، سجّلت العنوان وهنأكد عليك.'); }
    if (ask === 'address' && !parts.length && !it.length) { slot.ask = 'address'; return say('address?', 'ابعتلي العنوان بالتفصيل: المحافظة والمنطقة والشارع ورقم العمارة.'); }
  }
  // 💰 رد على سعر بعتناه
  if (quoted && !parts.length && (short || isNo(n))) {
    if (it.includes('discount')) return human('discount', 'هشوفلك لو نقدر ننزل فيها حاجة وأرد عليك.', 'سيبني أسأل على أحسن سعر وأرجعلك.');
    if (isNo(n)) { out.decline = quoted.id; out.whyNot = /^(لا )?(شكرا )?(مش (عايز|عاوز|محتاج)\S*)( شكرا)?$/.test(n) ? '' : readWhyNot(text); if (!out.whyNot) { slot.ask = 'why'; slot.whyId = quoted.id; return say('decline', 'ولا يهمك 🙏 بس علشان نتحسن: كان السعر، ولا لقيتها في مكان تاني، ولا أجّلتها؟'); } return say('decline', 'ولا يهمك، لو احتجت أي حاجة أنا موجود 🙏', 'تمام مفيش مشكلة، تحت أمرك في أي وقت.'); }
    if (isYes(n)) { out.accept = quoted.id; slot.ask = 'address'; return say('accept', `حلو أوي 👌 ابعتلي اسمك ${ctx.needTel ? 'ورقم موبايلك ' : ''}والعنوان بالتفصيل والمحافظة علشان نحجزهالك.`, `تمام، حجزتهالك مبدئياً. محتاج اسمك ${ctx.needTel ? 'ورقم موبايلك ' : ''}وعنوانك والمحافظة.`); }
  }
  // 🔔 «أبلّغك لما توصل ولا أدوّرلك؟»
  if (ask === 'oos' && slot.oos && !parts.length) {
    const find = /دور|دورلي|بره|شوفلي|هاتها|اطلبها/.test(n), tell = /بلغ|بلغني|توصل|عرفني|ابعتلي|نبه/.test(n);
    if (tell || (isYes(n) && !find)) { out.restock = slot.oos; if (find && t.manager) out.request = { part: slot.part, car: slot.car, vin: slot.vin, qty: 1, condition: slot.cond }; delete slot.oos; return say('restock', 'تمام، أول ما توصل هبعتلك على طول 🔔', 'حاضر، سجّلتك وهبلّغك أول ما تدخل المخزن.'); }
    if (find) { if (!slot.car && !slot.vin) { slot.ask = 'car'; return say('car?', 'عربيتك موديل إيه وسنة كام؟ أو ابعتلي رقم الشاسيه.'); } out.request = { part: slot.part, car: slot.car, vin: slot.vin, qty: 1, condition: slot.cond }; delete slot.oos; return say('search', 'تمام، هدوّرلك عليها وأرجعلك بالسعر.', 'ماشي، بسأل عليها وأول ما ألاقي سعر كويس أبعتهولك.'); }
    if (isNo(n)) { delete slot.oos; return say('no', 'تمام، تحت أمرك.'); }
  }
  // 🎓 اللي صاحب المتجر علّمهولنا بيكسب على كلامنا الجاهز
  const l = !parts.length && !car.vin && lesson(text, ctx.lessons); if (l) { out.lesson = l.id; return say('lesson', l.a); }

  // 🧾 طلب على الموقع
  const no = (latin(text).match(/ORD\s*-?\s*(\d{4,})/i) || [])[1];
  if (!parts.length && (no || it.includes('order'))) {
    const o = (ctx.orders || []).find((x) => (no ? x.number === 'ORD-' + no : x.status !== 'cancelled')); // الطلبات هنا بتاعة صاحب الرقم بس
    if (!o) return no ? human('order?', 'مش لاقي الطلب ده على رقمك، هخلي حد يراجعه ويرد عليك.') : cases.length ? say('case', `لسه بنشتغل على ${cases[0].part}، وأول ما يبقى فيه سعر هبعتلك.`) : say('order?', 'مش لاقي طلب على الرقم ده. ابعتلي رقم الطلب اللي بيبدأ بـ ORD.');
    return say('order', `طلبك ${o.number} ${ORDER_AR[o.status] || o.status}.${o.status === 'shipped' && o.tracking && o.tracking.code ? `\nالتتبع: ${[o.tracking.courier, o.tracking.code].filter(Boolean).join(' ')}` : ''}`);
  }
  if (isSymptom(text) && !it.includes('fit') && !(/(بكام|سعر|عايز|عاوز|محتاج) /.test(n) && parts.length && n.split(' ').length <= 10)) { human('symptom', 'فاهمك. هخلي حد فني من الفريق يشوف الوصف ده ويقولك المشكلة غالباً في إيه. عربيتك موديل إيه وسنة كام؟'); out.sure = false; return out; }
  // 🔩 قطعة
  const part = parts[0] || ((ask === 'part' || (!it.length && !car.label && !car.vin && !isYes(n) && !isNo(n))) && findProducts(products, text).length ? text.trim().slice(0, 100) : '');
  if (part) { slot.part = part; delete slot.oos; if (!car.label && !car.vin && parts.length && slot.partAt && Date.now() - slot.partAt > 6 * 36e5) { delete slot.car; delete slot.codes; delete slot.vin; } slot.partAt = Date.now(); }
  if (!part && it.includes('return')) return human('return', `الاسترجاع ${info.returns}. هخلي حد من الفريق يكمّل معاك.`);
  if (!part && it.includes('discount') && !cases.length) return human('discount', 'العروض الحالية على الموقع، وهشوفلك لو فيه حاجة أحسن وأرد عليك.');
  const talkCar = Boolean(car.label || car.vin);
  if (part || (talkCar && slot.part) || (ask === 'car' && slot.part && talkCar)) {
    const codes = slot.codes || [], found = findProducts(products, slot.part, codes, slot.cond || 'any'), stock = found.filter((p) => p.stock > 0), same = cases.find((c) => N(c.part) === N(slot.part));
    if (stock.length) {
      if (stock.length > 3 && !codes.length && !slot.vin) { slot.ask = 'car'; return say('car?', `عندنا كذا ${slot.part}. عربيتك موديل إيه وسنة كام؟`, `${slot.part} موجود منها أكتر من نوع، عربيتك إيه بالظبط؟`); }
      const show = stock.slice(0, 3).map((p) => `${p.name}${p.condition === 'used' ? ' (استيراد)' : ' (جديد)'} — ${Number(p.price) > 0 ? p.price + ' جنيه' : 'السعر عند الطلب'}\n${site}/p/${encodeURIComponent(p.id)}`).join('\n\n');
      out.offer = { name: show ? stock[0].name : '', price: Number(stock[0].price) || 0, state: 'found' };
      const sure = slot.vin ? 'والفريق هيراجعها على الشاسيه قبل ما تتبعت.' : 'ولو عايز تتأكد إنها راكبة ابعتلي رقم الشاسيه.';
      if (it.includes('fit') && slot.vin) out.human = true;
      return say('found', `موجودة 👌\n\n${show}\n\nتقدر تطلبها من اللينك، ${sure}`, `أيوه عندنا:\n\n${show}\n\nاطلبها من اللينك على طول، ${sure}`);
    }
    if (same) return say('case', `بدوّرلك على ${same.part} دلوقتي، وأول ما ألاقي سعر هبعتلك.`);
    if (found.length) { slot.ask = 'oos'; slot.oos = found[0].id; out.offer = { name: found[0].name, price: Number(found[0].price) || 0, state: 'oos' }; return say('oos', `${found[0].name} خلصانة دلوقتي. أبلّغك أول ما توصل${t.manager ? '، ولا أدوّرلك عليها عند حد تاني' : ''}؟`); }
    if (!t.manager) return human('missing', 'مش ظاهرة عندي، هخلي حد من الفريق يدوّرلك عليها ويرد.');
    if (!slot.car && !slot.vin) { slot.ask = 'car'; return say('car?', `تمام، ${slot.part}. عربيتك موديل إيه وسنة كام؟ ولو معاك رقم الشاسيه يبقى أحسن.`, `ماشي، ${slot.part} لعربية إيه وسنة كام؟`); }
    out.request = { part: slot.part, car: slot.car, vin: slot.vin, qty: 1, condition: slot.cond || 'any' };
    return say('search', `مش موجودة قدامي دلوقتي، بس هدوّرلك على ${slot.part} للـ ${slot.car || 'عربية'} وأرجعلك بالسعر.`, `هسألك على ${slot.part} للـ ${slot.car || 'عربية'} وأول ما ألاقي سعر كويس أبعتهولك.`);
  }
  // 🚗 بوت الشاسيه: العربية من غير قطعة → اللي عندنا ليها
  if (talkCar) {
    if (car.vin && !car.vinOk) { delete slot.vin; return say('vin?', 'الرقم ده مش باين إنه شاسيه BMW أو MINI. بص عليه تاني في الرخصة، 17 حرف ورقم.'); }
    const codes = slot.codes || [];
    if (codes.length) {
      const mine = products.filter((p) => p.stock > 0 && inEgypt(p) && carCodes(p).some((c) => codes.includes(c)));
      const cats = {}; mine.forEach((p) => { cats[p.category || 'أخرى'] = (cats[p.category || 'أخرى'] || 0) + 1; });
      const top = Object.entries(cats).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} (${v})`).join('، ');
      slot.ask = 'part';
      return say('car', `${car.learned ? `غالباً عربيتك ${codes[0]}، ولو مش هي قولي. ` : ''}${mine.length ? `عندنا ${mine.length} قطعة للـ ${codes[0]}: ${top}.\n${site}/bmw/${codes[0]}\n` : ''}محتاج أنهي قطعة؟`);
    }
    slot.ask = 'part'; return say(car.vin ? 'vin' : 'car', car.vin ? 'وصل الشاسيه 👌 عربيتك موديل إيه، ومحتاج أنهي قطعة؟' : `تمام، ${slot.car}. محتاج أنهي قطعة؟`);
  }
  if (it.includes('fit')) { slot.ask = 'car'; return say('fit', 'ابعتلي رقم الشاسيه واسم القطعة والفريق يتأكدلك إنها راكبة.'); }
  const FAQ = { warranty: `الضمان: ${info.warranty}.`, pay: `الدفع: ${info.pay}.`, ship: `${info.ship}.`, where: `إحنا في ${info.address}.`, hours: `شغالين ${info.hours}.`, original: 'القطع يا جديدة أصلية وOEM، يا استيراد أصلي مفكوك ومتفحوص، ومكتوب على كل قطعة نوعها.' };
  const faq = it.filter((k) => FAQ[k]).slice(0, 2); if (faq.length) return say('faq:' + faq[0], faq.map((k) => FAQ[k]).join('\n'));
  if (it.includes('discount')) return human('discount', 'هسألك وأرد عليك.');
  if (it.includes('thanks')) return say('thanks', 'العفو، تحت أمرك في أي وقت 🙏', 'حبيبي، نورتنا.', 'ولا يهمك، أنا موجود.');
  if (it.includes('hello') && short) { slot.ask = 'part'; return say('hello', `أهلاً بيك 👋 معاك ${t.salesName || 'FixIt'}. محتاج قطعة إيه ولعربية إيه؟`, 'أهلاً وسهلاً، قولي محتاج أنهي قطعة وعربيتك موديل إيه.'); }
  if (isYes(n) && short) { slot.ask = 'part'; return say('yes', 'تمام 👍 محتاج حاجة تانية؟'); }
  if (isNo(n) && short) return say('no', 'تمام، تحت أمرك 🙏');
  // 🤷 مش فاهم: مانخترعش
  human('unknown', 'ثانية واحدة، هتأكدلك من الفريق وأرد عليك.', 'هسألك على دي وأرد عليك على طول.'); out.sure = false;
  return out;
}

/* ==================== 🏪 فهم التاجر والموظف ==================== */
// mine: [{ c, a }] — ctxId: الطلب اللي بيرد على رسالته
export function thinkPartner({ text, mine, ctxId, trader, seed }) {
  const n = N(text), out = { results: [], reply: '', human: false, sure: true }, car = readCar(text);
  const no = /(^|\s)(مش|مو|مافيش|مفيش|معنديش|ماعنديش|للاسف|خلص|خلصت|خلصان|خلصانه|لا|لاء|مش موجود\S*|ناقص\S*)(\s|$)/.test(n) && !/مش (عارف|فاهم|متاكد|غالي)/.test(n);
  const yes = /(^|\s)(موجود\S*|متوفر\S*|متاح\S*|عندي|عندنا|ايوه|اه|تمام|حاضر|لقيتها|جاهز\S*)(\s|$)/.test(n);
  const later = /(^|\s)(لحظه|ثواني|ثانيه|دقيقه|هشوف|هسال|هرد|بكره|بعد شويه|استني|اصبر|هكلمك|هتاكد)(\s|$)/.test(n);
  const nums = amounts(text).filter((x) => x.n >= 20 && x.n < 1e7 && !(car.year && x.n === Number(car.year) && !x.marked) && !(String(x.n).length >= 8));
  const marked = nums.filter((x) => x.marked), prices = marked.length ? marked : nums;
  // أنهي قطعة؟
  let hit = ctxId ? mine.filter((m) => m.c.id === ctxId) : [];
  if (!hit.length) hit = mine.length === 1 ? mine : (() => { const w = keys(text), sc = mine.map((m) => keys(m.c.part).filter((k) => k.length > 2 && w.some((v) => near(v, k))).length), top = Math.max(...sc); return top ? mine.filter((_, i) => sc[i] === top) : []; })();
  const ans = no || yes || prices.length || (mine.some((m) => m.a.bargain) && /اخر|مينفعش|ماينفعش|ثابت|صعب/.test(n));
  if (/شاسيه|رقم الهيكل|vin/.test(n) && !prices.length) { const m = hit[0] || mine[0]; out.reply = m.c.vin ? `الشاسيه: ${m.c.vin}` : 'الشاسيه لسه مش معايا، بس العربية ' + (m.c.car || 'مش محددة') + '.'; return out; }
  if (later && !prices.length) { out.reply = pick(['تمام، مستنيك 🙏', 'خد راحتك، في انتظارك.'], seed); out.wait = hit.map((m) => m.c.id); return out; }
  if (!ans) { if (/^(شكرا|تسلم|العفو|تمام|حبيبي|صباح|مساء|السلام|سلام|اهلا)/.test(n)) { out.reply = pick(['تسلم يا غالي 🙏', 'منور.'], seed); return out; } out.sure = false; out.human = true; return out; }
  if (hit.length !== 1) { out.reply = `تقصد أنهي واحدة؟\n${mine.slice(0, 6).map((m) => '- ' + m.c.part + (m.c.car ? ' — ' + m.c.car : '')).join('\n')}\nرد على رسالتها نفسها علشان ماتلخبطش.`; return out; }
  const { c, a } = hit[0], base = { case: c.id, note: '' };
  // 🤝 بنفاصله وقال ده آخر سعر: السعر القديم زي ما هو
  if (a.bargain && !prices.length && (no || /اخر|مينفعش|ماينفعش|ثابت|صعب/.test(n)) && !/خلص|مش موجود|مش متوفر/.test(n)) { out.results = [{ ...base, available: true }]; out.reply = 'تمام يا غالي، مفهوم 🙏'; return out; }
  if (no && !prices.length) { out.results = [{ ...base, available: false }]; out.reply = pick(['ولا يهمك، تسلم 🙏', 'تمام، شكراً ليك.'], seed); return out; }
  // «الجديد 3000 والمستعمل 1500» → سعرين لنفس القطعة
  const toks = n, iNew = toks.search(/(^|\s)(ال|وال)?جديد/), iUsed = toks.search(/(^|\s)(ال|وال)?(مستعمل|استيراد)/);
  let price = 0, cd = readCond(text);
  if (cd === 'any' && iNew >= 0 && iUsed >= 0) cd = iNew > iUsed ? 'new' : 'used'; // «مش موجود جديد، المستعمل ب 700»
  if (prices.length === 1) price = prices[0].n;
  else if (prices.length === 2 && iNew >= 0 && iUsed >= 0) { const [first, second] = prices.sort((x, y) => x.at - y.at), byCond = iNew < iUsed ? { new: first.n, used: second.n } : { used: first.n, new: second.n }; cd = c.cond === 'any' || !c.cond ? 'used' : c.cond; price = byCond[cd]; base.note = `جديد ${byCond.new} — مستعمل ${byCond.used}`; }
  else if (prices.length > 1) { out.reply = `معلش، آخر سعر في ${c.part} كام بالظبط؟`; out.results = [{ ...base, available: true, condition: cd === 'any' ? '' : cd }]; return out; }
  out.results = [{ ...base, available: true, price: price || undefined, condition: cd === 'any' ? '' : cd }];
  out.reply = price ? pick([`تمام، ${price} جنيه. تسلم 🙏`, `وصل، ${price}. هرد عليك.`], seed) : a.price ? 'تمام 👌' : trader ? `حلو 👌 بكام ${c.part}؟ وجديدة ولا مستعملة؟` : `تمام 👌 هنبيعها بكام؟`;
  return out;
}
