// 💲 تسعير القطع اللي كانت من غير سعر («السعر عند الطلب») — نفس أسلوب parts-photos.js:
//    خريطة بيانات في price-fill-data.js + تطبيق واحد بيحط السعر في الصف المخزّن.
//
// 🚫 القاعدة الصارمة: أي صف ليه سعر أكبر من صفر مبنلمسوش خالص. ده متطبّق هنا في الكود نفسه
//    مش في القايمة بس: أي صف مسعّر بيتخطى وبيتسجل، حتى لو كان موجود في الخريطة بالغلط.
//
// ✅ التطبيق بيتم مرة واحدة: بعد ما السعر يتكتب، الصف بقى مسعّر، فالتشغيل اللي بعده بيلاقيه
//    ويتخطاه. مفيش كتابة متكررة ومفيش لمس لسعر اتغيّر من لوحة التحكم بعد كده.
//
// ✍️ بنكتب price + priceRule بس. مبنلمسش اسم ولا وصف ولا مخزون ولا فرع ولا أي حقل تاني.
import { getProducts, saveProducts, getKV, setKV, logActivity } from './db.js';
import { PARTS_PRICES, ACC_PRICES } from './price-fill-data.js';

const ACC_KEY = 'acc_products';
const RULE_TAG = 'rule-fill-1';

// بتحط السعر على الصفوف اللي سعرها صفر بس. بترجّع اللي اتطبّق واللي اتخطى (للّوج والتوثيق).
export function fill(list, map) {
  const applied = [];
  const skipped = [];
  for (const [key, raw] of Object.entries(map || {})) {
    const price = Math.round(Number(raw));
    if (!(price > 0)) { skipped.push([key, 'bad-price']); continue; }
    const row = (list || []).find((x) => String((x && x.id) || '') === String(key));
    if (!row) { skipped.push([key, 'not-found']); continue; }
    // 🚫 صف مسعّر = ممنوع يتغيّر
    if (Number(row.price) > 0) { skipped.push([key, 'already-priced:' + row.price]); continue; }
    row.price = price;
    row.priceRule = RULE_TAG;
    applied.push(key);
  }
  return { applied, skipped };
}

// قطع الغيار: بتتنادى من /api/products جانب applyPartsPhotos
export async function applyPartsPrices(loaded) {
  const map = PARTS_PRICES || {};
  if (!Object.keys(map).length) return { applied: 0 };
  const products = loaded || await getProducts();
  const { applied, skipped } = fill(products, map);
  if (applied.length) {
    await saveProducts(products);
    try { await logActivity('products', `💲 تسعير ${applied.length} قطعة كانت «السعر عند الطلب» (قاعدة تسعير، مش من اللوحة)`); } catch {}
    console.log('[price-fill] parts applied', applied.length, 'skipped', skipped.length);
  }
  return { applied: applied.length, skipped: skipped.length };
}

// الاكسسوارات: بتتنادى من loadProducts في routes/accessories.js بالليستة المقروءة
export async function applyAccPrices(list) {
  const map = ACC_PRICES || {};
  if (!Array.isArray(list) || !Object.keys(map).length) return { applied: 0 };
  const { applied, skipped } = fill(list, map);
  if (applied.length) {
    await setKV(ACC_KEY, list);
    try { await logActivity('accessories', `💲 تسعير ${applied.length} قطعة كانت «السعر عند الطلب» (قاعدة تسعير، مش من اللوحة)`); } catch {}
    console.log('[price-fill] accessories applied', applied.length, 'skipped', skipped.length);
  }
  return { applied: applied.length, skipped: skipped.length };
}
