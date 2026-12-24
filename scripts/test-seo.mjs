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

const acc = await publicAccessories();
const accId = acc.find((a) => (a.chassis || []).includes('F30')).id;
const pages = [['/bmw', '/bmw'], ['/mini', '/mini'], ['/bmw/f30', '/bmw/f30'], ['/parts/brakes', '/parts/brakes'], ['/parts/cooling/f30', '/parts/cooling/f30'],
  ['/p/a1', '/p/a1'], ['/en/p/a1', '/en/p/a1'], ['/oem/11518635089', '/oem/11518635089'], ['/guide', '/guide'], ['/guide/bmw-overheating', '/guide/bmw-overheating'],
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
tpl.close();
console.log(bad ? `\n${bad} مشكلة · ${ok} تمام` : `✅ كل فحوصات الـ SEO نجحت (${ok})`);
process.exit(bad ? 1 : 0);
