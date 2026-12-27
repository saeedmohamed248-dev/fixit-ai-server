// 🔎 فحص SEO: بيشغّل صفحات السيرفر على بيانات تجريبية ويتأكد من العنوان والـ canonical والسكيما وأكواد 404
// التشغيل: npm run test:seo
import { readFile, readdir } from 'fs/promises';
import http from 'http';
delete process.env.UPSTASH_REDIS_REST_URL; delete process.env.UPSTASH_REDIS_REST_TOKEN; // عمره ما يلمس البيانات الحقيقية
process.env.ADMIN_TOKEN = 'test';
const root = new URL('..', import.meta.url);
const W = 'https://www.fixitauto.parts';
let bad = 0, ok = 0;
const check = (name, cond, extra = '') => { if (cond) ok++; else { bad++; console.log('❌', name, extra); } };

// سيرفر صغير بيقدّم قوالب الـ HTML لصفحات السيرفر
const tpl = http.createServer(async (q, r) => { try { r.end(await readFile(new URL('.' + q.url.split('?')[0], root))); } catch { r.statusCode = 404; r.end(); } });
await new Promise((f) => tpl.listen(0, f));
process.env.SELF_ORIGIN = 'http://localhost:' + tpl.address().port;

const db = await import('../api/_lib/db.js');
const { publicAccessories } = await import('../api/_lib/routes/accessories.js');
const { default: api } = await import('../api/[...path].js');
const base = { brand: 'BMW', condition: 'used', stock: 2, branches: [], images: ['https://res.cloudinary.com/x/image/upload/v1/a.png'], description: 'وصف "تجريبي" <b> $1', cost: 777 };
await db.saveProducts([
  { ...base, id: 'a1', name: 'طرمبة مياه BMW F30', nameEn: 'Water pump F30', price: 1500, oem: '11 51 8 635 089', models: ['F30'], category: 'تبريد' },
  { ...base, id: 'a2', name: 'تيل فرامل BMW F30', price: 0, oem: '12345', models: ['F30'], category: 'فرامل' },
  { ...base, id: 'a3', name: 'فانوس ميني R56', brand: 'MINI', price: 900, stock: 0, models: ['R56'], category: 'هيكل وإكسسوارات' },
]);
await db.saveReviews([{ id: 'r1', productId: 'a1', rating: 5, name: 'س', comment: 'ممتازة', userId: 'u1', orderNumber: 'ORD-1' }]);

// شكلين للطلب: بمتغيرات الـ rewrite، وبالرابط الأصلي بس (زي Vercel)
async function get(url, query = {}) {
  const out = { status: 200, headers: {}, body: '' };
  await new Promise((done, fail) => {
    const res = { setHeader(k, v) { out.headers[k] = v; }, status(c) { out.status = c; return res; }, set statusCode(c) { out.status = c; }, json(o) { out.body = JSON.stringify(o); done(); }, send(b) { out.body = b; done(); }, end(b) { out.body = b || ''; done(); } };
    api({ method: 'GET', url, query, headers: { host: 'fixit-preview.vercel.app' } }, res).catch(fail);
  });
  return out;
}
const lds = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1]));

const { ARTICLES: GUIDES } = await import('../api/_lib/articles.js');
for (const g of GUIDES) {
  const { status, body } = await get('/guide/' + g.slug, { s: g.slug });
  const n = (re) => (body.match(re) || []).length;
  check('guide-car ' + g.slug, status === 200 && n(/<div data-guide-car/g) === 1 && n(/<div data-guide-ad>/g) >= 1 && n(/guide-car\.js/g) === 1 && body.includes("__MODE='retail'"));
}
const acc = await publicAccessories();
const accId = acc.find((a) => (a.chassis || []).includes('F30')).id;
const pages = [['/bmw', '/bmw'], ['/mini', '/mini'], ['/bmw/f30', '/bmw/f30'], ['/parts/brakes', '/parts/brakes'], ['/parts/cooling/f30', '/parts/cooling/f30'],
  ['/p/a1', '/p/a1'], ['/en/p/a1', '/en/p/a1'], ['/oem/11518635089', '/oem/11518635089'], ['/guide', '/guide'], ['/guide/bmw-overheating', '/guide/bmw-overheating'], ['/guide/bmw-nbt-carplay-android-auto', '/guide/bmw-nbt-carplay-android-auto'],
  ['/accessories', '/accessories'], ['/accessories/bmw/f30', '/accessories/bmw/f30'], ['/accessories/' + accId, '/accessories/' + accId]];
const titles = new Set();
for (const [u, canon] of pages) {
  const r = await get(u), h = r.body.replace(/<script>[\s\S]*?<\/script>/g, '');
  check(u + ' 200', r.status === 200, r.status);
  const one = (rx) => (h.match(rx) || []).length === 1;
  check(u + ' عنوان واحد', one(/<title>/g)); check(u + ' وصف واحد', one(/<meta name="description"/g)); check(u + ' canonical واحد', one(/rel="canonical"/g)); check(u + ' h1 واحد', one(/<h1[\s>]/g), (h.match(/<h1[\s>]/g) || []).length);
  check(u + ' canonical = www', h.includes(`rel="canonical" href="${W}${canon}"`), (h.match(/rel="canonical" href="[^"]*/) || [])[0]);
  check(u + ' مفيش دومين غلط', !/https:\/\/fixitauto\.parts|vercel\.app/.test(h));
  check(u + ' متأرشفة', /name="robots" content="index/.test(h));
  check(u + ' سكيما', lds(h).length > 0);
  const t = h.match(/<title>([^<]*)/)[1]; check(u + ' عنوان مش مكرر', !titles.has(t), t); titles.add(t);
  check(u + ' التكلفة سرية', !h.includes('777'));
}
for (const u of ['/p/none', '/bmw/zz9', '/parts/none', '/accessories/none', '/accessories/bmw/q99']) { const r = await get(u); check(u + ' 404 + noindex', r.status === 404 && /content="noindex/.test(r.body), r.status); }
{ const p = lds((await get('/p/a1')).body).find((x) => x['@type'] === 'Product'); check('Product بسعر صح', p && p.offers.price === '1500.00' && p.offers.url === W + '/p/a1'); }
check('من غير سعر = من غير Product', !lds((await get('/p/a2')).body).some((x) => x['@type'] === 'Product'));
check('خلصانة = noindex', /content="noindex/.test((await get('/p/a3')).body));
{ const x = (await get('/sitemap.xml')).body; const locs = [...x.matchAll(/<loc>([^<]*)/g)].map((m) => m[1]);
  check('السايت ماب كله www', locs.every((l) => l.startsWith(W + '/'))); check('السايت ماب من غير تكرار', new Set(locs).size === locs.length); check('مفيش أكواد قصيرة', !locs.some((l) => l.endsWith('/oem/12345')));
  check('الإكسسوارات المعروضة بس', locs.filter((l) => /\/accessories\/[^/]+$/.test(l)).length === acc.length);
  for (const l of locs.filter((x2, i) => (i % 97 === 0 || x2.includes('/en/p/')) && !x2.endsWith('.html') && x2 !== W + '/')) { const r = await get(l.slice(W.length)); check('سايت ماب ← ' + l, r.status === 200, r.status); } }
check('ملاحظات داخلية مش ظاهرة', !acc.some((a) => /المصدر|نكتبه للعميل|the source|goes live/i.test([a.descriptionAr, a.descriptionEn, a.fitAr, a.fitEn, a.description].join(' '))));
{ const r = JSON.parse((await get('/api/reviews', { path: ['reviews'] })).body); check('التقييمات من غير بيانات العميل', r.length === 1 && !('userId' in r[0]) && !('orderNumber' in r[0])); }
{ const j = await get('/api/accessories', { path: ['accessories'] }); check('/api/accessories لسه JSON', j.body.startsWith('{"products"')); }
// الصفحات الثابتة
for (const f of (await readdir(root)).filter((x) => x.endsWith('.html'))) {
  const h = await readFile(new URL(f, root), 'utf8'), head = h.split('</head>')[0];
  check(f + ' مفيش canonical من غير www', !head.includes('https://fixitauto.parts'));
  if (!/noindex/.test(head) && !['product.html', 'accessory.html', 'accessories.html'].includes(f)) for (const t of ['og:title', 'og:url', 'og:image', 'twitter:card', 'rel="canonical"', 'name="description"']) check(`${f} ${t}`, head.includes(t));
  lds(h); // لازم JSON سليم
}
const rb = await readFile(new URL('robots.txt', root), 'utf8');
check('robots بيسمح بالمنتجات', /Allow: \/api\/products/.test(rb) && rb.includes(W + '/sitemap.xml'));
// 🔤 الاسم الإنجليزي التلقائي
const { translateName, nameEnOf } = await import('../api/_lib/name-en.js');
for (const [ar, en] of [['طقم تيل امامي - E60 4 كلبس - ATE', 'Front Brake Pad Set - E60 4 Clip - ATE'], ['شداد دينامو - B38 - AVROTEX', 'Belt Tensioner - B38 - AVROTEX'], ['شداد امامي - E90 - JP', 'Front Tension Strut - E90 - JP'],
  ['شداد كتينه الكبير e90 n46', 'Timing Chain Tensioner (Large) - E90 N46'], ['مساعد شنطة - F10 - AVROTEX', 'Trunk Gas Strut - F10 - AVROTEX'], ['جوان وش سلندر - DPH - E90', 'Cylinder Head Gasket - DPH - E90'],
  ['فانوس خلفي يمين رفرف f30', 'Right Outer (Fender) Tail Light - F30'], ['اسكترا e60', 'Steering Rack - E60'], ['ايرماس e90 320 n46 ٤ بن', 'Mass Air Flow Sensor - E90 320 N46 4-Pin'], ['كنترول باب (السائق)', 'Door Control Module - (Driver Side)'], ['حاجة مش معروفة E90', '']])
  check('ترجمة: ' + ar, translateName(ar) === en, translateName(ar));
check('اسمين من غير ربط = فاضي', translateName('حساس باب e90') === '');
check('الاسم اللي كتبته بإيدك بيفضل', nameEnOf({ name: 'تيل فرامل', nameEn: 'My pads' }) === 'My pads');
check('/en/p اسم إنجليزي', /<h1>Brake Pads BMW F30|<h1>Brake Pads - BMW F30/.test((await get('/en/p/a2')).body), ((await get('/en/p/a2')).body.match(/<h1>[^<]*/) || [])[0]);
{ const send = (method, body) => new Promise((done, fail) => { const res = { setHeader() {}, status() { return res; }, json: done, send: done, end: done }; api({ method, url: '/api/products', query: { path: ['products'] }, headers: { host: 'x', authorization: 'Bearer test', 'x-admin-token': 'test' }, body }, res).catch(fail); });
  const auto = nameEnOf({ name: 'تيل فرامل BMW F30' });
  await send('PUT', { id: 'a2', nameEn: auto, price: 5 }); const s1 = (await db.getProducts()).find((p) => p.id === 'a2');
  check('الاسم التلقائي مابيتخزنش', s1.price === 5 && !s1.nameEn && !('nameEnAuto' in s1), JSON.stringify([s1.price, s1.nameEn]));
  await send('PUT', { id: 'a2', nameEn: 'Brembo pads' }); check('الاسم اليدوي بيتخزن', (await db.getProducts()).find((p) => p.id === 'a2').nameEn === 'Brembo pads'); }
{ const st = (await import('../api/_lib/routes/settings.js')).default, t0 = process.env.ADMIN_TOKEN; process.env.ADMIN_TOKEN = 'tt'; await db.saveSettings({ ...(await db.getSettings()), monthGoal: 777 });
  const rd = async (h) => { let o; const r = { status() { return r; }, json(x) { o = JSON.parse(JSON.stringify(x)); return r; }, setHeader() {}, end() {} }; await st({ method: 'GET', query: {}, headers: h, url: '/api/settings' }, r); return o; };
  const pub = await rd({}), adm = await rd({ authorization: 'Bearer tt' }); if (t0 === undefined) delete process.env.ADMIN_TOKEN; else process.env.ADMIN_TOKEN = t0;
  check('هدف الشهر وهامش المكسب للأدمن بس', !/monthGoal|minMargin/.test(JSON.stringify(pub)) && pub.loyalty !== undefined && adm.monthGoal === 777 && 'minMargin' in adm.flash, JSON.stringify([pub.monthGoal, adm.monthGoal])); }
check('كود داخلي مش OEM', !/11417095944649/.test((await import('../api/_lib/clean-copy.js')).stripPlaceholderLines('🔢 رقم القطعة (OEM): 11417095944649 — ابعتلنا رقم الشاسيه.')) && /34116850568/.test((await import('../api/_lib/clean-copy.js')).stripPlaceholderLines('🔢 رقم القطعة (OEM): 34116850568 / NEW-4979D596 — ابعتلنا.')));
tpl.close();
console.log(bad ? `\n${bad} مشكلة · ${ok} تمام` : `✅ كل فحوصات الـ SEO نجحت (${ok})`);
process.exit(bad ? 1 : 0);
