// 🧩 صفحات اكسسوارات وكلبس من السيرفر (SEO)
//   /accessories           → القايمة + روابط كل الموديلات
//   /accessories/bmw/f30   → إكسسوارات موديل معيّن
//   /accessories/:id       → صفحة القطعة (اسم، وصف، صور، سعر) مقروءة من غير جافاسكريبت
// بتحقن البيانات في نفس accessory.html / accessories.html فالتصميم والطلب زي ما هم.
import { publicAccessories, publicAccSettings } from './accessories.js';
import { CARS } from './car.js';
import { SITE_ORIGIN, selfOrigin, esc, abs, page, sendHtml, notFound, ASSET_V } from '../page.js';

const tpl = {};
async function template(req, file) {
  if (tpl[file]) return tpl[file];
  const r = await fetch(`${selfOrigin(req)}/${file}`);
  if (!r.ok) throw new Error('template ' + r.status);
  return (tpl[file] = await r.text());
}

export const accGallery = (p) => [...new Set([...(p.gallery || []), p.imagePrinted, p.imageInPlace].filter(Boolean))];
const isCode = (c) => /^[A-Z]\d{1,2}$/.test(String(c).toUpperCase());
// كل موديل ليه إكسسوارات: [الماركة, الكود, العدد] — الأكتر الأول
export function accModels(list) {
  const n = {};
  list.forEach((p) => new Set((p.chassis || []).map((c) => String(c).toUpperCase()).filter(isCode)).forEach((c) => { const k = (p.carMake || 'BMW') + '|' + c; n[k] = (n[k] || 0) + 1; }));
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => [...k.split('|'), v]);
}
const codesOf = (p) => (p.chassis || []).map((c) => String(c).trim()).filter(Boolean);
const accUrl = (p) => `/accessories/${encodeURIComponent(p.id)}`;
const priceOf = (p) => (Number(p.price) > 0 ? Number(p.price).toLocaleString('en') + ' ج.م' : 'السعر عند الطلب');
const shortDesc = (p) => String(p.descriptionAr || p.description || '').replace(/\s+/g, ' ').trim();

const card = (p) => { const g = accGallery(p)[0]; return `<a class="acc-card" href="${accUrl(p)}">
  <span class="acc-card-media">${g ? `<img class="main" src="${esc(g)}" alt="${esc(p.name)} ${esc(p.carMake || '')} ${esc(codesOf(p).slice(0, 3).join(' '))}" loading="lazy" decoding="async">` : '<span class="acc-noimg">📦</span>'}</span>
  <span class="acc-card-body"><span class="acc-carline"><bdi>${esc([p.carMake, p.modelAr || p.carModel].filter(Boolean).join(' · '))}</bdi></span><h3>${esc(p.name)}</h3>
  ${codesOf(p).length ? `<span class="acc-fits"><span class="acc-fitlbl">بتتركّب على</span><span class="acc-models">${codesOf(p).map((c) => `<span>${esc(c)}</span>`).join('')}</span></span>` : ''}
  <span class="acc-card-foot"><span class="acc-price">${Number(p.price) > 0 ? priceOf(p) : '<small>السعر عند الطلب</small>'}</span><span class="btn btn-sm">شوف التفاصيل</span></span></span></a>`; };

const listLd = (name, path, list) => ({ '@context': 'https://schema.org', '@type': 'CollectionPage', name, url: SITE_ORIGIN + path,
  mainEntity: { '@type': 'ItemList', numberOfItems: list.length, itemListElement: list.slice(0, 50).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE_ORIGIN + accUrl(p), name: p.name })) } });
const crumbLd = (rows) => ({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: rows.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE_ORIGIN + path })) });

function head({ title, desc, path, image, ld, type = 'website' }) {
  return `<title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${SITE_ORIGIN}${esc(path)}">
  <meta name="robots" content="index, follow, max-image-preview:large">
  <meta property="og:type" content="${type}">
  <meta property="og:site_name" content="FixIt">
  <meta property="og:locale" content="ar_EG">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${SITE_ORIGIN}${esc(path)}">
  <meta property="og:image" content="${esc(abs(image || '/assets/fixit-logo-square.png'))}">
  <meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
}
// بنشيل العنوان والوصف والـ canonical بتوع القالب ونحط بتوع الصفحة (دالة مش نص — علشان $ في الأسماء)
const inject = (html, h) => html.replace(/\s*<meta name="description"[^>]*>/, '').replace(/\s*<link rel="canonical"[^>]*>/, '').replace(/\s*<meta (?:property="og:|name="(?:twitter:|robots"))[^>]*>/g, '').replace(/<title>[\s\S]*?<\/title>/, () => h);

async function onePage(req, res, id) {
  const all = await publicAccessories();
  const p = all.find((x) => String(x.id) === id);
  if (!p) return notFound(res, { title: 'القطعة دي مش متاحة دلوقتي', path: '/accessories/' + encodeURIComponent(id) });
  const s = await publicAccSettings();
  const path = accUrl(p), codes = codesOf(p), gal = accGallery(p);
  const make = p.carMake || 'BMW';
  // الكود بيتضاف للعنوان لو مش موجود في الاسم — "كليبس تابلوه BMW E46" مش "كليبس تابلوه"
  const extra = [new RegExp(make, 'i').test(p.name) ? '' : make, ...codes.filter((c) => !p.name.toUpperCase().includes(c.toUpperCase())).slice(0, 3)].filter(Boolean).join(' ');
  const full = [p.name, extra].filter(Boolean).join(' ');
  const title = `${full} | اكسسوارات FixIt`;
  const fit = codes.length ? `بيركّب على ${make} ${codes.slice(0, 6).join(' و')}` : '';
  const desc = [shortDesc(p).slice(0, 170), fit, p.oem ? 'رقم القطعة ' + p.oem : '', Number(p.price) > 0 ? 'السعر ' + priceOf(p) : '', `استلام من مدينة نصر خلال ${Number(s.pickupHours) || 48} ساعة أو شحن لكل المحافظات.`].filter(Boolean).join(' · ').slice(0, 300);
  const first = codes.find(isCode);
  const modelPath = first ? `/accessories/${make.toLowerCase()}/${first.toLowerCase()}` : '';
  const crumbs = [['الرئيسية', '/'], ['اكسسوارات وكلبس', '/accessories'], ...(first ? [[`${make} ${first}`, modelPath]] : []), [p.name, path]];
  const ld = [crumbLd(crumbs)];
  // Product من غير سعر جوجل بيسجّله خطأ — بينزل بس للقطع اللي ليها سعر
  if (Number(p.price) > 0) ld.unshift({ '@context': 'https://schema.org', '@type': 'Product', name: full, sku: String(p.id), mpn: p.oem || undefined, url: SITE_ORIGIN + path,
    description: (shortDesc(p) || full).slice(0, 1000), image: gal.map(abs), material: p.material || undefined, category: 'اكسسوارات سيارات', brand: { '@type': 'Brand', name: 'FixIt' },
    isAccessoryOrSparePartFor: codes.slice(0, 10).map((c) => ({ '@type': 'Car', name: `${make} ${c}`, brand: { '@type': 'Brand', name: make } })),
    offers: { '@type': 'Offer', url: SITE_ORIGIN + path, priceCurrency: 'EGP', price: Number(p.price).toFixed(2), availability: 'https://schema.org/InStock', itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: 'FixIt', url: SITE_ORIGIN + '/' } } });
  const related = all.filter((x) => x.id !== p.id && (first ? codesOf(x).includes(first) : x.carMake === p.carMake)).slice(0, 8);
  const body = `<div class="acc-layout"><div>${gal[0] ? `<div class="acc-pair single"><figure class="acc-shot"><img src="${esc(gal[0])}" alt="${esc(full)}" fetchpriority="high"></figure></div>` : ''}</div>
        <aside class="acc-buy"><h1>${esc(p.name)}</h1><div class="acc-carline"><bdi>${esc([make, p.modelAr || p.carModel].filter(Boolean).join(' · '))}</bdi></div>
        ${fit ? `<p>${esc(fit)}</p>` : ''}${p.oem ? `<p>OEM: <b dir="ltr">${esc(p.oem)}</b></p>` : ''}<p class="acc-longdesc">${esc(shortDesc(p))}</p><div class="price-row"><b>${priceOf(p)}</b></div></aside></div>`;
  const rel = related.length ? `<section class="section" style="padding-bottom:0"><div class="section-head"><h2>${first ? `اكسسوارات تانية لـ ${make} ${first}` : 'قطع تانية ممكن تعجبك'}</h2><a href="${modelPath || '/accessories'}">عرض الكل ←</a></div><div class="acc-grid">${related.map(card).join('')}</div></section>` : '';
  let html = inject(await template(req, 'accessory.html'), head({ title, desc, path, image: gal[0], ld, type: Number(p.price) > 0 ? 'product' : 'website' }));
  html = html.replace(/<div id="acc-view">[\s\S]*?<\/div><\/div>/, () => `<div id="acc-view">${body}</div>\n      ${rel}`)
    .replace(/ ← <span id="bc-name">[^<]*<\/span>/, () => `${first ? ` ← <a href="${modelPath}">${make} ${esc(first)}</a>` : ''} ← <span id="bc-name">${esc(p.name)}</span>`);
  return sendHtml(res, html);
}

async function modelPage(res, brandRaw, codeRaw) {
  const brand = String(brandRaw).toUpperCase(), code = String(codeRaw).toUpperCase().replace(/[^A-Z0-9]/g, '');
  const all = await publicAccessories();
  const list = all.filter((p) => (p.carMake || 'BMW') === brand && codesOf(p).some((c) => c.toUpperCase() === code))
    .sort((a, b) => codesOf(a).length - codesOf(b).length);
  const models = accModels(all);
  if (!list.length) return notFound(res, { title: 'لسه مفيش اكسسوارات للموديل ده', path: '/accessories', q: `اكسسوارات ${brand} ${code}` });
  const car = (CARS[brand] || {})[code];
  const path = `/accessories/${brand.toLowerCase()}/${code.toLowerCase()}`;
  const title = `اكسسوارات وكلبس ${brand} ${code}${car ? ` (${car[0]} ${car[1]})` : ''} في مصر | FixIt`;
  const desc = `${list.length} قطعة اكسسوارات وكلبس لعربية ${brand} ${code}: ${[...new Set(list.map((p) => p.name))].slice(0, 4).join('، ')}. استلام من مدينة نصر أو شحن لكل المحافظات.`.slice(0, 300);
  const body = `
    <div class="car-hero"><h1>اكسسوارات وكلبس ${brand} ${code}${car ? ` <small>${esc(car[0])} · ${car[1]}</small>` : ''}</h1><p>${esc(desc)}</p>
      <div class="car-cats">${car ? `<a href="/${brand.toLowerCase()}/${code.toLowerCase()}">🔧 قطع غيار ${brand} ${code}</a>` : `<a href="/${brand.toLowerCase()}">🔧 قطع غيار ${brand}</a>`}<a href="/accessories">كل الاكسسوارات</a></div></div>
    <div class="acc-grid">${list.map(card).join('')}</div>
    <section class="car-others"><h2>اكسسوارات لموديلات تانية</h2><div>${models.filter(([b, c]) => !(b === brand && c === code)).map(([b, c]) => `<a href="/accessories/${b.toLowerCase()}/${c.toLowerCase()}">${b} ${c}</a>`).join(' ')}</div></section>`;
  return sendHtml(res, page({ path, title, desc, body, active: 'acc', css: `<link rel="stylesheet" href="/css/acc.css?${ASSET_V}">`, ogImage: accGallery(list[0])[0], noindex: list.length < 2,
    crumbs: [['اكسسوارات وكلبس', '/accessories'], [`${brand} ${code}`, null]], ld: [listLd(title, path, list)] }));
}

async function indexPage(req, res) {
  const all = await publicAccessories();
  const models = accModels(all);
  const title = 'اكسسوارات وكلبس BMW و MINI في مصر | FixIt';
  const desc = `${all.length} قطعة اكسسوارات وكلبس لعربيات BMW وميني كوبر: ${models.slice(0, 6).map((m) => m[1]).join(' و')} وغيرهم — استلام من فرع مدينة نصر خلال ٤٨ ساعة أو شحن لأي محافظة في ٣ أيام.`;
  const links = `<section class="section car-others" style="padding-top:0"><div class="container"><h2>اكسسوارات حسب موديل عربيتك</h2><div>${models.map(([b, c, n]) => `<a href="/accessories/${b.toLowerCase()}/${c.toLowerCase()}">${b} ${c} <b>${n}</b></a>`).join(' ')}</div></div></section>`;
  let html = inject(await template(req, 'accessories.html'), head({ title, desc, path: '/accessories', image: all[0] && accGallery(all[0])[0], ld: [crumbLd([['الرئيسية', '/'], ['اكسسوارات وكلبس', '/accessories']]), listLd(title, '/accessories', all)] }));
  html = html.replace(/(<div class="acc-grid" id="cards">)[\s\S]*?<\/div><\/div>/, (_, open) => `${open}${all.slice(0, 24).map(card).join('')}</div>`)
    .replace('</main>', () => links + '\n  </main>');
  return sendHtml(res, html);
}

export default async function handler(req, res) {
  const q = { ...(req.query || {}) };
  // على Vercel ممكن الرابط الأصلي يوصل زي ما هو من غير متغيرات الـ rewrite
  const [, a, b] = String(req.url || '').split('?')[0].match(/^\/accessories\/([^/]+)(?:\/([^/]+))?\/?$/) || [];
  if (a && b && !q.m) { q.b = a; q.m = b; } else if (a && !b && !q.id) q.id = a;
  try {
    if (q.b && q.m && /^(bmw|mini)$/i.test(q.b)) return await modelPage(res, q.b, q.m);
    if (q.id) return await onePage(req, res, decodeURIComponent(String(q.id)));
    return await indexPage(req, res);
  } catch (error) {
    // لو القالب ماتقراش نرجّع القايمة الثابتة بدل ما نكسر الزيارة
    if (q.id && !q.b) { res.statusCode = 302; res.setHeader('Location', '/accessory.html?id=' + encodeURIComponent(q.id)); return res.end(); }
    if (!q.id && !q.b) { res.statusCode = 302; res.setHeader('Location', '/accessories.html'); return res.end(); }
    return res.status(500).json({ error: error.message });
  }
}
