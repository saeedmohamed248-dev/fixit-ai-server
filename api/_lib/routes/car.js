// 🚗 صفحة لكل ماركة وموديل (SEO): /bmw ، /bmw/f30 ، /mini/r56 → صفحة HTML كاملة من السيرفر
// عشان جوجل يلاقي "قطع غيار BMW F30" ويجيب زيارات مجانية.
import { getProducts } from '../db.js';
import { carCodes, productBrand, productCategory } from '../util.js';
import { inEgypt } from './feed.js';
import { SITE_ORIGIN, esc, img, page, sendHtml, notFound, cardsHtml, itemListLd } from '../page.js';
import { publicAccessories } from './accessories.js';

export const CARS = {
  BMW: {
    E36: ['الفئة 3', '1990-2000'], E46: ['الفئة 3', '1998-2006'], E90: ['الفئة 3', '2005-2012'], E92: ['الفئة 3 كوبيه', '2006-2013'],
    F30: ['الفئة 3', '2012-2019'], G20: ['الفئة 3', '2019+'], E87: ['الفئة 1', '2004-2011'], F20: ['الفئة 1', '2011-2019'],
    E39: ['الفئة 5', '1995-2004'], E60: ['الفئة 5', '2003-2010'], F10: ['الفئة 5', '2010-2017'], G30: ['الفئة 5', '2017+'],
    E65: ['الفئة 7', '2001-2008'], F01: ['الفئة 7', '2008-2015'], F02: ['الفئة 7 L', '2008-2015'],
    E84: ['X1', '2009-2015'], F48: ['X1', '2015-2022'], E83: ['X3', '2003-2010'], F25: ['X3', '2010-2017'], G01: ['X3', '2017+'],
    E70: ['X5', '2006-2013'], F15: ['X5', '2013-2018'], G05: ['X5', '2018+'], F16: ['X6', '2014-2019'],
  },
  MINI: {
    R56: ['Hatch', '2006-2013'], R55: ['Clubman', '2007-2014'], R60: ['Countryman', '2010-2016'],
    F56: ['Hatch', '2014+'], F55: ['5-door', '2014+'], F54: ['Clubman', '2015+'], F60: ['Countryman', '2017+'],
  },
};
// 📱 موديلات متجرّبة بشاشة NBT الأصلية → لينك دليل CarPlay
const NBT_CARS = ['F30', 'F20', 'F10', 'F01', 'F02', 'F25', 'F15', 'F16', 'F56'];
const CAT_SLUG = { 'فرامل': 'brakes', 'فلاتر وصيانة': 'filters', 'عفشة وتعليق': 'suspension', 'كهرباء وإشعال': 'electrical', 'تبريد': 'cooling', 'وقود': 'fuel', 'محرك': 'engine', 'هيكل وإكسسوارات': 'body' };
export function carPartsCount(products, code) {
  return products.filter((p) => Number(p.stock) > 0 && inEgypt(p) && carCodes(p).includes(code)).length;
}

const sellable = (p) => Number(p.stock) > 0 && inEgypt(p);
const imgFirst = (a, b) => (img(b) ? 1 : 0) - (img(a) ? 1 : 0);
// عدد إكسسوارات الموديل (لو القسم وقع لأي سبب الصفحة تكمّل عادي)
const accCodes = async () => { try { const o = {}; (await publicAccessories()).forEach((a) => (a.chassis || []).forEach((c) => { const k = `${a.carMake}|${String(c).toUpperCase()}`; o[k] = (o[k] || 0) + 1; })); return o; } catch { return {}; } };

// 🏁 صفحة الماركة: /bmw و /mini → "قطع غيار BMW" (أهم كلمة بحث) + كل الموديلات والأقسام
async function hub(res, brand) {
  const b = brand.toLowerCase();
  const all = (await getProducts()).filter((p) => sellable(p) && (productBrand(p) || 'BMW') === brand).sort((x, y) => imgFirst(x, y) || (y.sold || 0) - (x.sold || 0));
  const ar = brand === 'MINI' ? 'ميني كوبر' : 'بي إم دبليو';
  const cats = {};
  all.forEach((p) => { const c = productCategory(p); if (CAT_SLUG[c]) cats[c] = (cats[c] || 0) + 1; });
  const title = `قطع غيار ${brand} (${ar}) في مصر — جديد ومستعمل وارد بضمان | FixIt`;
  const desc = `${all.length} قطعة غيار ${ar} متاحة دلوقتي لكل موديلات ${brand}: ${Object.keys(CARS[brand]).slice(0, 8).join(' و')} وغيرها. جديد ومستعمل وارد بضمان، وتوصيل لكل المحافظات أو استلام من مدينة نصر.`;
  const bySeries = {};
  Object.entries(CARS[brand]).forEach(([c, [series, years]]) => { (bySeries[series.replace(/ (كوبيه|L)$/, '')] ||= []).push([c, years, carPartsCount(all, c)]); });
  const acc = await accCodes();
  const accLinks = Object.entries(acc).filter(([k]) => k.startsWith(brand + '|') && /^[A-Z]\d{2}$/.test(k.split('|')[1])).sort((x, y) => y[1] - x[1]).slice(0, 16)
    .map(([k, n]) => { const c = k.split('|')[1]; return `<a href="/accessories/${b}/${c.toLowerCase()}">${c} <b>${n}</b></a>`; }).join('');
  const body = `
    <div class="car-hero"><h1>قطع غيار ${brand} <small>${ar}</small></h1><p>${esc(desc)}</p>
      <div class="car-hero-btns"><a class="btn" href="/shop.html?brand=${brand}">تصفّح كل قطع ${brand}</a> <a class="btn btn-outline" href="/request.html?q=${brand}">🔎 مش لاقي قطعتك؟ اطلبها</a></div>
      <div class="car-cats">${Object.entries(cats).sort((x, y) => y[1] - x[1]).map(([c, n]) => `<a href="/parts/${CAT_SLUG[c]}">${esc(c)} <b>${n}</b></a>`).join('')}</div></div>
    <section class="car-others"><h2>اختار موديل عربيتك</h2>${Object.entries(bySeries).map(([series, list]) => `<h3 style="font-size:14px;margin:12px 0 6px;color:var(--muted)">${esc(series)}</h3><div>${list.map(([c, y, n]) => `<a href="/${b}/${c.toLowerCase()}">${brand} ${c} <small><bdi dir="ltr">(${y})</bdi></small>${n ? ` <b>${n}</b>` : ''}</a>`).join(' ')}</div>`).join('')}</section>
    ${all.length ? `<section class="section" style="padding-bottom:0"><div class="section-head"><h2>قطع ${brand} متاحة دلوقتي</h2><a href="/shop.html?brand=${brand}">عرض الكل ←</a></div><div class="products-grid">${cardsHtml(all.slice(0, 24))}</div></section>` : ''}
    ${accLinks ? `<section class="car-others"><h2>اكسسوارات وكلبس ${brand}</h2><div>${accLinks}</div></section>` : ''}`;
  return sendHtml(res, page({ path: '/' + b, title, desc, crumbs: [[`قطع غيار ${brand}`, null]], body, ogImage: all[0] && img(all[0]),
    ld: [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: `${SITE_ORIGIN}/${b}`, mainEntity: itemListLd(SITE_ORIGIN, all) }] }));
}

export default async function handler(req, res) {
  try {
    const last = String(req.url || '').split('?')[0].split('/').filter(Boolean).pop() || '';
    const hubOf = String((req.query && req.query.b) || (/^(bmw|mini)$/i.test(last) ? last : '')).toUpperCase();
    if (CARS[hubOf] && !(req.query && req.query.m)) return await hub(res, hubOf);
    const code = String((req.query && req.query.m) || last || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const brand = Object.keys(CARS).find((b) => CARS[b][code]);
    if (!brand) return notFound(res, { title: 'الموديل ده لسه مش عندنا في القايمة', text: 'اختار موديلك من القايمة، أو ابعتلنا اللي محتاجه وهنوفّرهولك.', path: '/bmw', q: code });
    const [series, years] = CARS[brand][code];
    const path = `/${brand.toLowerCase()}/${code.toLowerCase()}`;
    const list = (await getProducts()).filter((p) => sellable(p) && carCodes(p).includes(code)).sort(imgFirst);
    const cats = {};
    list.forEach((p) => { const c = productCategory(p); if (c) cats[c] = (cats[c] || 0) + 1; });
    const title = `قطع غيار ${brand} ${code} (${series} ${years}) في مصر | FixIt`;
    const desc = `${list.length ? list.length + ' قطعة غيار متاحة' : 'قطع غيار'} لعربية ${brand} ${code} ${series} موديلات ${years} — جديد ومستعمل وارد بضمان، شحن لكل المحافظات أو استلام من المحل في الحي العاشر بمدينة نصر.`;
    const others = Object.entries(CARS).flatMap(([b, m]) => Object.keys(m).filter((c) => c !== code).map((c) => `<a href="/${b.toLowerCase()}/${c.toLowerCase()}">${b} ${c}</a>`)).join(' ');
    const accN = (await accCodes())[`${brand}|${code}`] || 0;
    const body = `
    <div class="car-hero">
      <h1>قطع غيار ${brand} ${code} <small>${esc(series)} · ${years}</small></h1>
      <p>${esc(desc)}</p>
      <div class="car-hero-btns">
        <button class="btn" type="button" id="save-car">🚗 دي عربيتي — احفظها</button>
        <a class="btn btn-outline" href="/request.html?q=${encodeURIComponent(brand + ' ' + code)}">🔎 مش لاقي قطعتك؟ اطلبها</a>
        ${NBT_CARS.includes(code) ? '<a class="btn btn-outline" href="/guide/bmw-nbt-carplay-android-auto">📱 CarPlay على شاشتك الأصلية؟</a>' : ''}
      </div>
      <div class="car-cats">${Object.entries(cats).sort((a, b) => b[1] - a[1]).map(([c, n]) => `<a href="${CAT_SLUG[c] ? `/parts/${CAT_SLUG[c]}/${code.toLowerCase()}` : `/shop.html?model=${code}&category=${encodeURIComponent(c)}`}">${esc(c)} <b>${n}</b></a>`).join('')}${accN ? `<a href="/accessories/${brand.toLowerCase()}/${code.toLowerCase()}">🧩 اكسسوارات وكلبس <b>${accN}</b></a>` : ''}</div>
    </div>
    <div class="products-grid" id="products-grid">${cardsHtml(list.slice(0, 48)) || '<div class="empty-state" style="grid-column:1/-1;">لسه مفيش قطع متاحة للموديل ده — اطلب قطعتك وهنوفّرها 🔎</div>'}</div>
    ${list.length > 48 ? `<p style="text-align:center;margin:18px 0;"><a class="btn" href="/shop.html?model=${code}">شوف كل الـ ${list.length} قطعة ←</a></p>` : ''}
    <section class="car-others"><h2>موديلات تانية</h2><div>${others}</div></section>`;
    const script = `
    document.getElementById('save-car').addEventListener('click', () => {
      localStorage.setItem('garage', JSON.stringify({ model: '${code}', year: '' }));
      toast(t('garage_saved'));
      renderLayout('shop');
    });
    // نفس كروت المتجر (السعر حسب الفرع، زرار السلة، الشارات)
    api('/products?model=${code}').then((l) => {
      l = wsCatalogFilter(l);
      if (l.length) document.getElementById('products-grid').innerHTML = l.slice(0, 48).map(productCard).join('');
    }).catch(() => {});`;
    return sendHtml(res, page({ path, title, desc, body, script, ogImage: list[0] && img(list[0]),
      crumbs: [[`قطع غيار ${brand}`, '/' + brand.toLowerCase()], [`${brand} ${code}`, null]], noindex: !list.length && !accN,
      ld: list.length ? [{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: title, url: SITE_ORIGIN + path, mainEntity: itemListLd(SITE_ORIGIN, list) }] : [] }));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
