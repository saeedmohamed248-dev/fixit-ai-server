// 🖼️ صور القطع اللي ملهاش صورة — بتتطبق وقت النشر، مفتاحها الـ SKU بالظبط.
// القاعدة: بنكتب image و imageSource (+ photoTypeKey للتوثيق في دفعات النوع) بس.
// مبنلمسش اسم ولا سعر ولا وصف ولا مخزون ولا فرع.
// لو الـ SKU مش موجود، أو موجود أكتر من مرة، القطعة بتتخطى وبتتسجل في اللوج — مفيش تخمين.
// الملف parts-photos-data.js هو اللي بيتولّد من دفعات المصادر (scripts/build-parts-photos.mjs).
// مفيش رقم نسخة ثابت: أي مفتاح جديد في الملف بيتطبق تلقائيًا أول مرة، والقديم مش بيتكرر.
// 🔁 replace: true = السطر ده بيستبدل صورة موجودة (قرار صاحب الموقع إن الصورة القديمة غلط). من غيره أي صف عنده صورة بيتخطى.
// 🧹 parts-photos-removals.js فيه الصور اللي اتطبقت واترفضت بعد الفحص — بتمسح الصورة بس لو هي نفسها المسجلة.
import { getProducts, saveProducts, logActivity } from './db.js';
import { PARTS_PHOTOS as PHOTOS } from './parts-photos-data.js';
import { PARTS_PHOTO_REMOVALS as REMOVALS } from './parts-photos-removals.js';
import { PARTS_PHOTOS_BY_ID as PHOTOS_BY_ID } from './parts-photos-by-id.js';

const norm = (v) => String(v == null ? '' : v).trim().toLowerCase();
// 🏷️ قاعدة البراند: الصورة لازم تكون نفس براند القطعة.
// exact = مفيش أي لبس. oem-only/none = بتتطبق بس لو صف المتجر نفسه مش كاتب براند.
// أي صف من غير brand_match = مش متأكد → مبيتطبقش.
const brandOk = (rec, p) => {
  const bm = norm(rec && rec.brandMatch);
  // type-match = نفس نوع القطعة والصورة من غير أي اسم براند أو لوجو أو علامة (اتأكد منها يدويًا)
  if (bm === 'exact' || bm === 'type-match') return true;
  if (bm === 'oem-only' || bm === 'none') return !String((p && p.brand) || '').trim();
  return false;
};

// loaded: قايمة القطع لو مقروءة خلاص — علشان مانقراش نفس الداتا من Redis تاني
export async function applyPartsPhotos(loaded) {
  const entries = Object.entries(PHOTOS || {});
  if (!entries.length) return { applied: 0, skipped: 0 };
  const products = loaded || await getProducts();
  const counts = new Map();
  for (const p of products) {
    const k = norm(p && p.sku);
    if (k) counts.set(k, (counts.get(k) || 0) + 1);
  }
  const applied = [];
  const skipped = [];
  for (const [sku, rec] of entries) {
    const k = norm(sku);
    const n = counts.get(k) || 0;
    if (n !== 1) { skipped.push([sku, n ? 'duplicate-sku' : 'no-sku']); continue; }
    const p = products.find((x) => norm(x && x.sku) === k);
    if (!p || !rec || !rec.image) { skipped.push([sku, 'no-record']); continue; }
    if (String(p.image || '').trim() && !rec.replace) { skipped.push([sku, 'already-has-image']); continue; }
    if (!brandOk(rec, p)) { skipped.push([sku, 'brand-mismatch:' + norm(rec.brandMatch)]); continue; }
    p.image = String(rec.image);
    p.imageSource = String(rec.imageSource || '');
    // 🏷️ نوع القطعة اللي الصورة اتاخدت منه (دفعات النوع) — للتوثيق بس، مش بيتعرض للعميل
    if (rec.typeKey) p.photoTypeKey = String(rec.typeKey);
    applied.push(sku);
  }
  // 🆔 القطع اللي ملهاش SKU: بتتطبق بمفتاح id القطعة، بنفس قواعد الفحص
  for (const [id, rec] of Object.entries(PHOTOS_BY_ID || {})) {
    const p = products.find((x) => String((x && x.id) || '') === String(id));
    if (!p || !rec || !rec.image) { skipped.push([id, 'id:no-record']); continue; }
    if (String(p.image || '').trim() && !rec.replace) { skipped.push([id, 'id:already-has-image']); continue; }
    if (!brandOk(rec, p)) { skipped.push([id, 'id:brand-mismatch:' + norm(rec.brandMatch)]); continue; }
    p.image = String(rec.image);
    p.imageSource = String(rec.imageSource || '');
    if (rec.typeKey) p.photoTypeKey = String(rec.typeKey);
    applied.push('id:' + id);
  }
  // 🧹 مسح الصور المرفوضة: بس لو الصورة اللي على الصف هي نفسها اللي في السجل
  const removed = [];
  for (const r of (REMOVALS || [])) {
    const k = norm(r && r.sku);
    if (!k || (counts.get(k) || 0) !== 1) { skipped.push([(r && r.sku) || '(no sku)', 'remove:no-sku']); continue; }
    const p = products.find((x) => norm(x && x.sku) === k);
    if (!p) { skipped.push([r.sku, 'remove:no-record']); continue; }
    if (String(p.image || '').trim() !== String(r.image || '').trim()) { skipped.push([r.sku, 'remove:image-changed']); continue; }
    p.image = '';
    p.imageSource = '';
    delete p.photoTypeKey;
    removed.push(r.sku);
  }
  if (applied.length || removed.length) {
    await saveProducts(products);
    if (applied.length) { try { await logActivity('products', `🖼️ صور لـ ${applied.length} قطعة: ${applied.slice(0, 10).join(' · ')}${applied.length > 10 ? ' …' : ''}`); } catch {} }
    if (removed.length) { try { await logActivity('products', `🧹 مسح صورة ${removed.length} قطعة (صورة مرفوضة): ${removed.slice(0, 10).join(' · ')}${removed.length > 10 ? ' …' : ''}`); } catch {} }
  }
  if (skipped.length) console.log('[parts-photos] skipped', JSON.stringify(skipped));
  return { applied: applied.length, removed: removed.length, skipped: skipped.length };
}
