// 🛡️ حارس النشر: لو نسخة قديمة من ملف اترفعت فوق الشغل الجديد، النشر بيقف والموقع بيفضل على آخر نسخة سليمة.
// Vercel (ignoreCommand): خروج 0 = ماتنشرش · خروج 1 = انشر. أي خطأ في الحارس نفسه = انشر عادي.
// شلت ميزة من دول بقصد؟ امسح سطرها من هنا في نفس التعديل.
import fs from 'fs';
const MIN_SEED = 93; // رقم بذرة الاكسسوارات المتخزن على الموقع — مابينزلش
const MUST = {
  'api/_lib/routes/accessories.js': ["'with_courier'", 'siteAccOffer', "action === 'permission'", 'accDealPrice'],
  'api/_lib/tiers.js': ['flashAccOffer', 'withAccOffer'],
  'admin.html': ['accStatusOptions', 'fl-accdisc', "getElementById('aom-paid')"],
  'acc-order.html': ["'with_courier'"],
  'accessories.html': ['accDealTag(p)', "get('code')"],
  'accessory.html': ['accDeal', 'expect:'],
  'js/app.js': ['function cartNudge', 'function accPanel', 'function accDealTag'],
};
const bad = [];
try {
  for (const [f, marks] of Object.entries(MUST)) {
    const s = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
    for (const m of marks) if (!s.includes(m)) bad.push(`${f}: ناقص ${m}`);
  }
  const v = Number((fs.readFileSync('api/_lib/routes/accessories.js', 'utf8').match(/SEED_VERSION = (\d+)/) || [])[1]);
  if (!(v >= MIN_SEED)) bad.push(`accessories.js: SEED_VERSION = ${v} أقل من ${MIN_SEED}`);
} catch (e) { console.log('guard error (بننشر عادي):', e.message); process.exit(1); }
if (bad.length) { console.log('⛔ النشر وقف — فيه شغل اتمسح (غالبًا نسخة قديمة اترفعت):\n- ' + bad.join('\n- ') + '\nالحل: git pull، وحط تعديلك فوق آخر نسخة.'); process.exit(0); }
console.log('✅ guard: كل حاجة في مكانها'); process.exit(1);
