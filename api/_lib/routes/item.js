// 🔎 صفحة منتج مولّدة من السيرفر (SEO): /p/:id
// بتاخد نفس product.html وتحقن فيها العنوان والوصف وبيانات Product المنظّمة
// ونسخة HTML من بيانات القطعة — عشان جوجل يقرأ الاسم والسعر من غير جافاسكريبت.
import { getProducts, getSettings } from '../db.js';
import { productBrand, carCodes, productCategory } from '../util.js';
import { flashConfig, flashLive, withFlash } from '../flash.js';
import { fixMediaUrl } from './sync.js';
import { nameEnOf } from '../name-en.js';
import { stripPlaceholderLines, isPlaceholder } from '../clean-copy.js';
import { SITE_ORIGIN, htmlTemplate, esc, sized, notFound } from '../page.js';

export default async function handler(req, res) {
  try {
    const fromPath = decodeURIComponent(String(req.url || '').split('?')[0].split('/').filter(Boolean).pop() || '');
    const id = String((req.query && req.query.id) || fromPath);
    const host = SITE_ORIGIN;
    const en = String((req.query && req.query.lang) || '') === 'en' || /^\/en\//.test(String(req.url || ''));
    const raw = (await getProducts()).find((x) => String(x.id) === id);
    if (!raw) return notFound(res, { title: 'القطعة دي مش موجودة دلوقتي', path: '/p/' + encodeURIComponent(id) });
    // ⚡ وقت المهرجان: السعر اللي جوجل بيقراه لازم يبقى نفس اللي العميل بيشوفه
    let p = raw, saleEnds = '';
    try { const f = flashConfig(await getSettings()); if (flashLive(f)) { p = withFlash(raw, f); if (p.flash) saleEnds = String(f.endsAt || '').slice(0, 10); } } catch {}

    const arUrl = `${host}/p/${encodeURIComponent(p.id)}`;
    const enUrl = `${host}/en/p/${encodeURIComponent(p.id)}`;
    const url = en ? enUrl : arUrl;
    const brand = productBrand(p) || 'BMW';
    const fits = carCodes(p);
    const images = [...new Set([p.image, ...(p.images || [])].filter(Boolean).map(fixMediaUrl))].filter((u) => !/\/video\/upload\/|\.(mp4|webm|mov)(\?|$)|youtu/i.test(u));
    const cat = productCategory(p);
    const name = (en ? nameEnOf(p) || p.name : p.name || p.nameEn) || p.sku || (en ? 'Spare part' : 'قطعة غيار');
    const L = en
      ? { cond: p.condition === 'used' ? 'Used (imported, inspected)' : 'New', fits: 'Fits', pn: 'Part number', price: 'Price', cur: 'EGP', ship: 'Warranty & shipping across Egypt.', parts: 'Parts', home: 'Home', condL: 'Condition' }
      : { cond: p.condition === 'used' ? 'مستعمل وارد' : 'جديد', fits: 'مناسبة لـ', pn: 'رقم القطعة', price: 'السعر', cur: 'ج.م', ship: 'ضمان وشحن لكل المحافظات.', parts: 'قطع غيار', home: 'الرئيسية', condL: 'الحالة' };
    const cond = L.cond;
    const title = (en ? `${name}${p.oem ? ' ' + p.oem : ''} | ${brand} Parts — FixIt` : `${name}${p.oem ? ' ' + p.oem : ''} | قطع غيار ${brand} — FixIt`).slice(0, 120);
    const desc = [`${name} — ${cond}`, fits.length ? `${L.fits} ${brand} ${fits.join(' / ')}` : '', p.oem ? `${L.pn} ${p.oem}` : '',
      Number(p.price) ? `${L.price} ${Number(p.price).toLocaleString('en')} ${L.cur}` : '', L.ship].filter(Boolean).join(' · ').slice(0, 300);
    const pdesc = stripPlaceholderLines(en ? p.descriptionEn || desc : p.description || desc);
    const inStock = Number(p.stock) > 0;
    // جوجل بيرفض Product من غير سعر أو تقييم — القطعة اللي سعرها لسه ماتحددش مابننزّلهاش كـ Product
    const ld = [...(Number(p.price) || p.ratingCount ? [{
      '@context': 'https://schema.org', '@type': 'Product', name, alternateName: (en ? p.name : nameEnOf(p)) || undefined, sku: p.sku || String(p.id), mpn: p.oem || undefined,
      description: pdesc.slice(0, 1000), image: images.length ? images.slice(0, 8) : undefined, url,
      brand: { '@type': 'Brand', name: brand }, category: cat || undefined,
      isAccessoryOrSparePartFor: fits.length ? fits.slice(0, 10).map((c) => ({ '@type': 'Car', name: `${brand} ${c}`, brand: { '@type': 'Brand', name: brand } })) : undefined,
      itemCondition: p.condition === 'used' ? 'https://schema.org/UsedCondition' : 'https://schema.org/NewCondition',
      offers: Number(p.price) ? { '@type': 'Offer', url, priceCurrency: 'EGP', price: Number(p.price).toFixed(2), priceValidUntil: saleEnds || undefined,
        availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        itemCondition: p.condition === 'used' ? 'https://schema.org/UsedCondition' : 'https://schema.org/NewCondition',
        seller: { '@type': 'Organization', name: 'FixIt', url: host + '/' } } : undefined,
      aggregateRating: p.ratingCount ? { '@type': 'AggregateRating', ratingValue: p.ratingAvg, reviewCount: p.ratingCount } : undefined,
    }] : []), {
      '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: L.home, item: host + '/' },
        { '@type': 'ListItem', position: 2, name: brand, item: `${host}/${brand === 'MINI' ? 'mini' : 'bmw'}` },
        ...(fits[0] ? [{ '@type': 'ListItem', position: 3, name: `${brand} ${fits[0]}`, item: `${host}/${brand.toLowerCase()}/${fits[0].toLowerCase()}` }] : []),
        { '@type': 'ListItem', position: fits[0] ? 4 : 3, name, item: url },
      ],
    }];

    const head = `<title>${esc(title)}</title>
  <meta name="description" content="${esc(desc)}">
  <link rel="canonical" href="${esc(url)}">
  <link rel="alternate" hreflang="ar" href="${esc(arUrl)}">
  <link rel="alternate" hreflang="en" href="${esc(enUrl)}">
  <link rel="alternate" hreflang="x-default" href="${esc(arUrl)}">
  ${images[0] ? `<link rel="preload" as="image" href="${esc(sized(images[0], 900))}" fetchpriority="high">` : ''}
  ${en ? '<script>window.__LANG="en";</script>' : ''}
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="FixIt">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:url" content="${esc(url)}">
  ${images[0] ? `<meta property="og:image" content="${esc(images[0])}">` : ''}
  <meta property="og:locale" content="${en ? 'en_US' : 'ar_EG'}">
  ${Number(p.price) ? `<meta property="product:price:amount" content="${Number(p.price).toFixed(2)}"><meta property="product:price:currency" content="EGP">` : ''}
  <meta property="product:availability" content="${inStock ? 'in stock' : 'out of stock'}">
  <meta property="product:condition" content="${p.condition === 'used' ? 'used' : 'new'}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="robots" content="${inStock ? 'index, follow, max-image-preview:large' : 'noindex, follow'}">
  <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;

    // محتوى مقروء بيظهر لحد ما الجافاسكريبت يرسم الصفحة الكاملة (وجوجل بيقراه)
    const body = `<nav class="breadcrumbs"><a href="/">${L.home}</a><span>←</span><a href="/${brand === 'MINI' ? 'mini' : 'bmw'}">${brand}</a><span>←</span>${fits[0] ? `<a href="/${brand.toLowerCase()}/${fits[0].toLowerCase()}">${brand} ${fits[0]}</a><span>←</span>` : ''}${esc(name)}</nav>
      <div class="product-layout">
        ${images[0] ? `<div class="product-img-box"><img class="card-img" src="${esc(sized(images[0], 900))}" alt="${esc(name)}" fetchpriority="high" decoding="async"></div>` : ''}
        <div class="product-info"><h1>${esc(name)}</h1>
          ${Number(p.price) ? `<div class="price">${Number(p.price).toLocaleString('en')} ${L.cur}</div>` : ''}
          <p>${esc(pdesc)}</p>
          <table class="meta-table">
            ${p.oem && !isPlaceholder(p.oem) ? `<tr><td>OEM</td><td dir="ltr"><a href="/oem/${esc(String(p.oem).toUpperCase().replace(/[^A-Z0-9]/g, ''))}">${esc(p.oem)}</a></td></tr>` : ''}
            <tr><td>${L.condL}</td><td>${cond}</td></tr>
            ${fits.length ? `<tr><td>${L.fits}</td><td>${fits.map((c) => `<a class="model-chip" href="/${brand.toLowerCase()}/${c.toLowerCase()}">${brand} ${c}</a>`).join(' ')}</td></tr>` : ''}
          </table></div></div>`;

    let html = await htmlTemplate(req, 'product.html', 'id="product-container"');
    html = html.replace(/<meta name="description"[^>]*>\s*/, "").replace(/<title>[\s\S]*?<\/title>/, head)
      .replace('<html lang="ar" dir="rtl">', en ? '<html lang="en" dir="ltr">' : '<html lang="ar" dir="rtl">')
      .replace(/(<div class="container" id="product-container">)[\s\S]*?(<\/div>)/, `$1${body}$2`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(html);
  } catch (error) {
    // لو حصل أي خطأ نرجّع الصفحة العادية بدل ما نكسر الزيارة
    res.statusCode = 302;
    res.setHeader('Location', '/product.html?id=' + encodeURIComponent(String((req.query && req.query.id) || '')));
    return res.end();
  }
}
