// 📣 كتالوج المنتجات لفيسبوك/انستجرام (Meta Commerce Manager → Data feed)
// GET /api/feed → CSV بقطع فرع مصر المتاحة اللي ليها صورة وسعر (بالجنيه)
import { getProducts, getSettings } from '../db.js';
import { flashConfig, flashLive, flashEligible, withFlash } from '../flash.js';
import { productBrand, carCodes } from '../util.js';
import { stripPlaceholderLines } from '../clean-copy.js';
import { fixMediaUrl } from './sync.js';
import { SITE_ORIGIN } from '../page.js';

const UAE = /إمارات|امارات|uae|dubai|دبي|الشارقة|sharjah/i;
const isUae = (b) => UAE.test([b && b.name, b && b.location].filter(Boolean).join(' | '));
export function inEgypt(p) {
  const stocked = (p.branches || []).filter((b) => Number(b.stock) > 0);
  if (stocked.length) return stocked.some((b) => !isUae(b));
  const parts = [p.originBranch, p.originLocation, ...(p.branches || []).flatMap((b) => [b.name, b.location])];
  return !UAE.test(parts.filter(Boolean).join(' | '));
}
const priceBand = (n) => (n < 500 ? 'under-500' : n < 1500 ? '500-1500' : n < 5000 ? '1500-5000' : n < 15000 ? '5000-15000' : 'over-15000');
const cell = (v) => '"' + String(v ?? '').replace(/"/g, '""').replace(/\s+/g, ' ').trim() + '"';

export default async function handler(req, res) {
  try {
    const host = SITE_ORIGIN;
    const list = (await getProducts()).filter((p) =>
      Number(p.stock) > 0 && Number(p.price) > 0 && inEgypt(p) && (p.image || (p.images && p.images[0])));
    // ⚡ لو فيه مهرجان شغّال، سعره بيروح في sale_price بمواعيده (جوجل وفيسبوك بيعرضوه مشطوب)
    let fcfg = null, st = null;
    try { st = await getSettings(); fcfg = flashConfig(st); } catch {}
    const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, '+0000');
    const head = ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'sale_price_effective_date', 'link', 'image_link', 'additional_image_link',
      'brand', 'mpn', 'identifier_exists', 'google_product_category', 'product_type',
      // 🎯 تقسيم الإعلانات: 0 = الكتالوج (new/used) · 1 = أكواد الشاسيه · 2 = شريحة السعر
      // 3 = own-photo (صورة القطعة من عندنا) / ref-photo (صورة مرجعية من موقع تاني — ماتدخلش الإعلانات)
      'custom_label_0', 'custom_label_1', 'custom_label_2', 'custom_label_3'];
    const rows = list.map((p) => {
      const fits = carCodes(p);
      const title = (p.name || p.nameEn || p.sku || '').slice(0, 150);
      const desc = [stripPlaceholderLines(p.description || p.descriptionEn) || title, fits.length ? 'مناسبة لـ ' + fits.join(' / ') : '', p.oem ? 'OEM ' + p.oem : '']
        .filter(Boolean).join(' — ').slice(0, 4900);
      const imgs = [p.image, ...(p.images || [])].filter(Boolean).map(fixMediaUrl).filter((u, i, a) => a.indexOf(u) === i && !/\/video\/upload\//.test(u));
      // السعر الأصلي + سعر العرض (سعر قديم مشطوب أو مهرجان)
      let price = Number(p.price), sale = '', saleDates = '';
      if (Number(p.oldPrice) > price) { sale = price.toFixed(2) + ' EGP'; price = Number(p.oldPrice); }
      const f = fcfg && flashLive(fcfg) && flashEligible(p, fcfg) ? withFlash(p, fcfg) : null;
      if (f && f.flash) { sale = Number(f.price).toFixed(2) + ' EGP'; saleDates = fcfg.endsAt ? iso(fcfg.startsAt) + '/' + iso(fcfg.endsAt) : ''; price = Math.max(price, Number(p.price)); }
      return [
        p.id, title, desc, 'in stock', p.condition === 'used' ? 'used' : 'new',
        price.toFixed(2) + ' EGP', sale, saleDates, `${host}/p/${encodeURIComponent(p.id)}`,
        imgs[0] || '', imgs.slice(1, 10).join(','), productBrand(p) || 'BMW',
        // قطع الغيار مالهاش باركود GTIN — رقم OEM هو رقم القطعة عند المصنّع
        p.oem || p.sku || '', p.oem ? 'yes' : 'no',
        'Vehicles & Parts > Vehicle Parts & Accessories', [productBrand(p) || 'BMW', p.category].filter(Boolean).join(' > '),
        p.condition === 'used' ? 'used' : 'new', fits.join(' ').slice(0, 100), priceBand(Number(p.price)),
        /^https?:/i.test(p.imageSource || '') ? 'ref-photo' : 'own-photo',
      ].map(cell).join(',');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600');
    return res.status(200).send('﻿' + head.join(',') + '\n' + rows.join('\n'));
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
