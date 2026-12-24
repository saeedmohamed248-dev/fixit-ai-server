// 🗺️ خريطة الموقع لمحركات البحث — بتتولد تلقائياً وتشمل كل المنتجات والإكسسوارات مع صورها
// متاحة على /sitemap.xml (عبر إعادة التوجيه في vercel.json)
import { getProducts } from '../db.js';
import { CARS, carPartsCount } from './car.js';
import { CATS, catList, comboList } from './category.js';
import { oemIndex } from './oem.js';
import { publicAccessories } from './accessories.js';
import { accGallery, accModels } from './accpage.js';
import { ARTICLES } from '../articles.js';
import { SITE_ORIGIN as host, img, abs, esc } from '../page.js';

const day = (v) => { const d = new Date(v || 0); return d.getTime() > 0 ? `<lastmod>${d.toISOString().slice(0, 10)}</lastmod>` : ''; };
const image = (u) => (u ? `<image:image><image:loc>${esc(abs(u))}</image:loc></image:image>` : '');
const url = (path, extra = '') => `<url><loc>${host}${path}</loc>${extra}</url>`;

export default async function handler(req, res) {
  try {
    const staticPages = ['/', '/shop.html', '/bmw', '/mini', '/accessories', '/sale.html', '/request.html', '/care.html', '/assistant.html', '/savings.html', '/guide', '/policies.html', '/app.html', '/trade.html', '/container.html', '/about.html', '/trade-terms.html', '/privacy.html'];
    // 🚫 نعرض المتاح في المخزون بس — المنتجات مخزون-صفر مخفية عن العملاء
    //    ومحركات البحث كمان (متجهش لصفحة "غير متوفر").
    const products = (await getProducts()).filter((p) => Number(p.stock) > 0);
    // 🧩 المعروض للعميل فعلاً بس — القطع المخفية (من غير صورة) كانت بتنزل هنا وتطلّع صفحة غلط
    const acc = await publicAccessories().catch(() => []);
    const lm = (p) => day(p.updatedAt || p.createdAt);

    const urls = [
      ...staticPages.map((p) => url(p)),
      ...Object.entries(CARS).flatMap(([b, m]) => Object.keys(m).filter((c) => carPartsCount(products, c) > 0).map((c) => url(`/${b.toLowerCase()}/${c.toLowerCase()}`))),
      ...Object.entries(CATS).filter(([, [ar]]) => catList(products, ar).length).map(([s]) => url(`/parts/${s}`)),
      ...ARTICLES.map((a) => url(`/guide/${a.slug}`, day(a.date))),
      ...Object.entries(CATS).flatMap(([s, [ar]]) => Object.values(CARS).flatMap((m) => Object.keys(m)).filter((c) => comboList(products, ar, c).length).map((c) => url(`/parts/${s}/${c.toLowerCase()}`))),
      // أرقام القطع الحقيقية بس (الأكواد القصيرة زي 11405 مش رقم OEM حد بيدوّر عليه)
      ...Object.keys(oemIndex(products)).filter((n) => n.length >= 7).map((n) => url(`/oem/${n}`)),
      ...accModels(acc).filter(([, , n]) => n > 1).map(([b, c]) => url(`/accessories/${b.toLowerCase()}/${c.toLowerCase()}`)),
      ...acc.map((a) => url(`/accessories/${encodeURIComponent(a.id)}`, day(a.updatedAt || a.createdAt) + accGallery(a).slice(0, 4).map(image).join(''))),
      ...products.map((p) => {
        const id = encodeURIComponent(p.id);
        const alt = `<xhtml:link rel="alternate" hreflang="ar" href="${host}/p/${id}"/><xhtml:link rel="alternate" hreflang="en" href="${host}/en/p/${id}"/>`;
        return url(`/p/${id}`, lm(p) + alt + image(img(p))) + '\n' + url(`/en/p/${id}`, lm(p) + alt);
      }),
    ].join('\n');

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate=86400');
    return res.status(200).send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${urls}\n</urlset>`
    );
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
