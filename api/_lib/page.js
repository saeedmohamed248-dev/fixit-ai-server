// 🧱 قالب مشترك لصفحات الـ SEO المولّدة من السيرفر (رقم قطعة، موديل+قسم، مقالات)
import { readFile } from 'fs/promises';
import { join } from 'path';
import { fixMediaUrl } from './routes/sync.js';

// 🌐 العنوان الرسمي الوحيد للموقع. الدومين من غير www بيحوّل 308 لـ www، فأي canonical أو سايت ماب
//    لازم يقول www — غير كده جوجل بياخد إشارتين عكس بعض ويأجّل الأرشفة.
export const SITE_ORIGIN = 'https://www.fixitauto.parts';
// عنوان السيرفر نفسه (لقراءة قوالب الـ HTML) — مختلف في الـ preview والتشغيل المحلي
export const selfOrigin = (req) => process.env.SELF_ORIGIN || 'https://' + ((req.headers && req.headers.host) || 'www.fixitauto.parts');
// 📄 قالب HTML من ملفات السيرفر نفسها (متضافة في vercel.json ← includeFiles).
// قبل كده كان بيتجاب بـ fetch من الموقع — ولو الطلب جه على رابط Vercel محمي كان بيخزّن صفحة تسجيل الدخول بدل القالب!
const tplCache = {};
export async function htmlTemplate(req, file, marker) {
  if (tplCache[file]) return tplCache[file];
  let html = '';
  try { html = await readFile(join(process.cwd(), file), 'utf8'); } catch {}
  if (!html.includes(marker)) { const r = await fetch(`${selfOrigin(req)}/${file}`, { redirect: 'manual' }); html = r.ok ? await r.text() : ''; }
  if (!html.includes(marker)) throw new Error('template ' + file);
  return (tplCache[file] = html);
}
export const ASSET_V = 'v=202612251922';

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const isImg = (u) => u && !/\/video\/upload\/|\.(mp4|webm|mov)(\?|$)|youtu/i.test(u);
// صور Cloudinary بتتطلب بالمقاس المناسب (WebP/AVIF) — نفس منطق imgSized في js/app.js
export const sized = (u, w = 480) => (/^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//.test(u) && !/\/upload\/[^/]*(?:w_|f_auto|q_auto)/.test(u)
  ? u.replace('/image/upload/', `/image/upload/f_auto,q_auto,c_limit,w_${w}/`) : u);
export const img = (p) => fixMediaUrl([p.image, ...(p.images || [])].map((u) => String(u || '')).find(isImg) || '');
export const abs = (u) => (String(u || '').startsWith('/') ? SITE_ORIGIN + u : String(u || ''));
export const hostOf = () => SITE_ORIGIN;
export const priceTxt = (p) => (Number(p.price) ? Number(p.price).toLocaleString('en') + ' ج.م' : '');

export function cardsHtml(list) {
  return list.map((p) => `
      <a class="card" href="/p/${encodeURIComponent(p.id)}">
        <div class="card-img-wrap">${img(p) ? `<img class="card-img" src="${esc(sized(img(p)))}" alt="${esc(p.name)}${p.oem ? ' ' + esc(p.oem) : ''}" loading="lazy" decoding="async">` : '<div class="card-img img-placeholder"><span>🔧</span></div>'}</div>
        <div class="card-body"><h3 class="card-title">${esc(p.name)}</h3>
        <div class="card-footer"><div class="card-price"><span class="price">${priceTxt(p)}</span></div></div></div>
      </a>`).join('');
}

export function itemListLd(host, list) {
  return { '@type': 'ItemList', itemListElement: list.slice(0, 30).map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: `${host}/p/${encodeURIComponent(p.id)}`, name: p.name })) };
}

// crumbs: [[name, path|null], ...]
export function page({ host = SITE_ORIGIN, path, title, desc, crumbs = [], body, ld = [], ogImage, noindex, script = '', ogType = 'website', active = 'shop', css = '' }) {
  const url = host + path;
  const bc = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['الرئيسية', '/'], ...crumbs].map(([n, p], i) => ({ '@type': 'ListItem', position: i + 1, name: n, item: host + (p || path) })) };
  return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${esc(url)}">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(url)}">
  <meta property="og:type" content="${ogType}">
  <meta property="og:site_name" content="FixIt">
  <meta property="og:locale" content="ar_EG">
  <meta property="og:image" content="${esc(abs(ogImage || '/assets/fixit-logo-square.png'))}">
  <meta name="twitter:card" content="${ogImage ? 'summary_large_image' : 'summary'}">
  <meta name="robots" content="${noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large'}">
  <link rel="preconnect" href="https://res.cloudinary.com">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
  <link rel="icon" type="image/svg+xml" href="/favicon.svg">
  <meta name="theme-color" content="#101828">
  <link rel="stylesheet" href="/css/style.css?${ASSET_V}">${css}
  <script type="application/ld+json">${JSON.stringify([bc, ...ld]).replace(/</g, '\\u003c')}</script>
<link rel="manifest" href="/manifest.json"><link rel="apple-touch-icon" href="/assets/app-icon-180.png?v=2"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="FixIt">
</head>
<body>
  <div id="site-header"></div>
  <main class="section"><div class="container">
    <nav class="crumbs" style="font-size:13px;color:var(--muted);margin-bottom:10px;"><a href="/">الرئيسية</a>${crumbs.map(([n, p]) => ' › ' + (p && p !== path ? `<a href="${esc(p)}">${esc(n)}</a>` : esc(n))).join('')}</nav>
    ${body}
  </div></main>
  <div id="site-footer"></div>
  <script src="/js/config.js?${ASSET_V}"></script>
  <script src="/js/i18n.js?${ASSET_V}"></script>
  <script src="/js/app.js?${ASSET_V}"></script>
  <script>renderLayout('${active}');${script}</script>
</body>
</html>`;
}

// 🚧 صفحة مش موجودة: كود 404 حقيقي (مش تحويل للمتجر — جوجل بيعتبر التحويل ده soft 404) + طريق للعميل يكمّل منه
export function notFound(res, { title = 'الصفحة مش موجودة', text = 'يمكن القطعة اتباعت أو الرابط قديم — دوّر في الأقسام أو اطلبها وهنوفّرها لك.', path = '/', q = '' } = {}) {
  const cats = [['brakes', 'فرامل'], ['suspension', 'عفشة وتعليق'], ['engine', 'محرك'], ['electrical', 'كهرباء وإشعال'], ['cooling', 'تبريد'], ['fuel', 'وقود'], ['filters', 'فلاتر وصيانة'], ['body', 'هيكل وإكسسوارات']];
  const body = `<div class="car-hero"><h1>${esc(title)}</h1><p>${esc(text)}</p>
      <div class="car-hero-btns"><a class="btn" href="/request.html${q ? '?q=' + encodeURIComponent(q) : ''}">🔎 اطلب قطعتك</a> <a class="btn btn-outline" href="/shop.html">تصفّح المتجر</a></div>
      <div class="car-cats">${cats.map(([k, n]) => `<a href="/parts/${k}">${n}</a>`).join('')}<a href="/bmw">كل موديلات BMW</a><a href="/mini">كل موديلات MINI</a><a href="/accessories">اكسسوارات وكلبس</a></div></div>`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=300');
  return res.status(404).send(page({ path, title: title + ' | FixIt', desc: text, crumbs: [[title, null]], body, noindex: true }));
}

export function sendHtml(res, html) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
  return res.status(200).send(html);
}
