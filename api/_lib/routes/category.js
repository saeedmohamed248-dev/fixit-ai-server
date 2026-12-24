// 🧩 صفحة لكل قسم (SEO): /parts/brakes ، /parts/engine … صفحة HTML كاملة من السيرفر
import { getProducts } from '../db.js';
import { carCodes, productCategory } from '../util.js';
import { inEgypt } from './feed.js';
import { CARS } from './car.js';
import { SITE_ORIGIN, esc, img, page, sendHtml, notFound, cardsHtml, itemListLd } from '../page.js';

export const CATS = {
  brakes: ['فرامل', 'Brakes', 'تيل فرامل، طنابير، ديسكات، حساسات وكل قطع الفرامل'],
  filters: ['فلاتر وصيانة', 'Filters & Service', 'فلاتر زيت وهوا وبنزين وتكييف وقطع الصيانة الدورية'],
  suspension: ['عفشة وتعليق', 'Suspension', 'مساعدين، مقصات، جلب، بلي عجل، دركسيون وكل قطع العفشة'],
  electrical: ['كهرباء وإشعال', 'Electrical & Ignition', 'بوجيهات، موبينات، حساسات، دينامو، مارش وكمبيوترات'],
  cooling: ['تبريد', 'Cooling', 'طرمبة مياه، رادياتير، ترموستات، مراوح وخراطيم التبريد'],
  fuel: ['وقود', 'Fuel', 'طرمبة بنزين، رشاشات، حساسات وقطع منظومة الوقود'],
  engine: ['محرك', 'Engine', 'جوانات، كاتينة، قواعد، طرمبة زيت وكل قطع الموتور'],
  body: ['هيكل وإكسسوارات', 'Body & Accessories', 'فوانيس، مرايات، أكصدامات، كبوت وإكسسوارات'],
};
export const catList = (products, ar) => products.filter((p) => Number(p.stock) > 0 && inEgypt(p) && productCategory(p) === ar);

export default async function handler(req, res) {
  try {
    const segs = String(req.url || '').split('?')[0].split('/').filter(Boolean);
    const slug = String((req.query && req.query.c) || segs[segs.indexOf('parts') + 1] || segs.pop() || '').toLowerCase();
    if (req.query && !req.query.m && segs[0] === 'parts' && segs[2]) req.query.m = segs[2];
    if (!CATS[slug]) return notFound(res, { title: 'القسم ده مش موجود', path: '/shop.html' });
    const [ar, en, blurb] = CATS[slug];
    const m = String((req.query && req.query.m) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (m) return await combo(req, res, slug, m);
    const list = catList(await getProducts(), ar).sort((a, b) => (img(b) ? 1 : 0) - (img(a) ? 1 : 0));
    const models = {};
    list.forEach((p) => carCodes(p).forEach((c) => { models[c] = (models[c] || 0) + 1; }));
    const brandOf = (c) => Object.keys(CARS).find((b) => CARS[b][c]);
    const title = `قطع غيار ${ar} BMW و MINI في مصر | FixIt`;
    const desc = `${list.length} قطعة ${ar} لعربيات BMW وميني كوبر — ${blurb}. جديد ومستعمل وارد بضمان وشحن لكل المحافظات.`.slice(0, 300);
    const others = Object.entries(CATS).filter(([k]) => k !== slug).map(([k, [a]]) => `<a href="/parts/${k}">${esc(a)}</a>`).join(' ');
    const body = `
    <div class="car-hero">
      <h1>قطع غيار ${esc(ar)} BMW و MINI <small>${en}</small></h1>
      <p>${esc(desc)}</p>
      <div class="car-hero-btns"><a class="btn btn-outline" href="/request.html?q=${encodeURIComponent(ar)}">🔎 مش لاقي قطعتك؟ اطلبها</a></div>
      ${Object.keys(models).length ? `<div class="car-cats">${Object.entries(models).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([c, n]) => brandOf(c) ? `<a href="/parts/${slug}/${c.toLowerCase()}">${esc(ar)} ${brandOf(c)} ${c} <b>${n}</b></a>` : '').join('')}</div>` : ''}
    </div>
    <div class="products-grid" id="products-grid">${cardsHtml(list.slice(0, 48)) || '<div class="empty-state" style="grid-column:1/-1;">لسه مفيش قطع متاحة في القسم ده — اطلب قطعتك وهنوفّرها 🔎</div>'}</div>
    ${list.length > 48 ? `<p style="text-align:center;margin:18px 0;"><a class="btn" href="/shop.html?category=${encodeURIComponent(ar)}">شوف كل الـ ${list.length} قطعة ←</a></p>` : ''}
    <section class="car-others"><h2>أقسام تانية</h2><div>${others}</div></section>`;
    const script = `
    api('/products?category=${encodeURIComponent(ar)}').then((l) => {
      l = wsCatalogFilter(l);
      if (l.length) document.getElementById('products-grid').innerHTML = l.slice(0, 48).map(productCard).join('');
    }).catch(() => {});`;
    return sendHtml(res, page({ path: '/parts/' + slug, title, desc, crumbs: [[ar, null]], body, script, noindex: !list.length, ogImage: list[0] && img(list[0]),
      ld: list.length ? [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: `${SITE_ORIGIN}/parts/${slug}`, mainEntity: itemListLd(SITE_ORIGIN, list) }] : [] }));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}

// 🎯 موديل + قسم: /parts/brakes/f30 → "فرامل BMW F30"
export const comboList = (products, ar, code) => catList(products, ar).filter((p) => carCodes(p).includes(code));
async function combo(req, res, slug, code) {
  const [ar, en] = CATS[slug];
  const brand = Object.keys(CARS).find((b) => CARS[b][code]);
  if (!brand) return notFound(res, { title: 'الموديل ده لسه مش عندنا في القايمة', path: '/parts/' + slug, q: ar + ' ' + code });
  const [series, years] = CARS[brand][code];
  const list = comboList(await getProducts(), ar, code);
  const title = `قطع غيار ${ar} ${brand} ${code} (${series} ${years}) | FixIt`;
  const desc = `${list.length || 'كل'} قطع ${ar} لعربية ${brand} ${code} ${series} موديلات ${years} — جديد ومستعمل وارد بضمان، شحن لكل المحافظات أو استلام من مدينة نصر.`;
  const body = `
    <div class="car-hero">
      <h1>${esc(ar)} ${brand} ${code} <small>${esc(series)} · ${years} · ${en}</small></h1>
      <p>${esc(desc)}</p>
      <div class="car-cats"><a href="/${brand.toLowerCase()}/${code.toLowerCase()}">كل قطع ${brand} ${code}</a><a href="/parts/${slug}">كل قطع ${esc(ar)}</a>
      ${Object.entries(CATS).filter(([s2]) => s2 !== slug).map(([s2, [a2]]) => `<a href="/parts/${s2}/${code.toLowerCase()}">${esc(a2)} ${code}</a>`).join('')}</div>
      <div class="car-hero-btns"><a class="btn btn-outline" href="/request.html?q=${encodeURIComponent(ar + ' ' + brand + ' ' + code)}">🔎 مش لاقي قطعتك؟ اطلبها</a></div>
    </div>
    <div class="products-grid">${cardsHtml(list.slice(0, 48)) || '<div class="empty-state" style="grid-column:1/-1;">لسه مفيش قطع متاحة هنا — اطلب قطعتك وهنوفّرها 🔎</div>'}</div>`;
  return sendHtml(res, page({ path: `/parts/${slug}/${code.toLowerCase()}`, title, desc,
    crumbs: [[ar, '/parts/' + slug], [`${brand} ${code}`, null]], body,
    ld: list.length ? [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, mainEntity: itemListLd(SITE_ORIGIN, list) }] : [],
    ogImage: list[0] && img(list[0]), noindex: !list.length }));
}
