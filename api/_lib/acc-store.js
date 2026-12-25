// 🔗 مخزن موحّد لطلبات «اكسوار وكلبس» — بقوا عايشين في نفس قايمة 'orders' بتاعة المتجر.
// - الترحيل نسخ مش نقل: 'acc_orders' بيفضل مكانه زي ما هو.
// - قبل الترحيل بناخد نسخة احتياطية بتاريخ في مفاتيح acc_backup_<التاريخ>_<الاسم>.
// - مفيش تكرار: التحقق بالـ id ورقم الطلب.
import { getKV, setKV, getOrders, saveOrders } from './db.js';

export const ACC_BACKUP_STAMP = '2026-12-25';
const BACKUP_DONE = 'acc_backup_done';
const MIGRATED = 'acc_migrated_to_orders_v1';

// أي صف جاي من اكسسوار وكلبس
export const isAccOrder = (o) => !!o && (o.kind === 'acc' || o.source === 'accessories');

const accNumber = (n) => /^ACC-/i.test(String(n || ''));

// 📦 نسخة احتياطية بتاريخ لكل مفاتيح الاكسسوار — مرة واحدة
export async function backupAccStore() {
  const done = await getKV(BACKUP_DONE, null);
  if (done && done.keys) return done;
  const info = { at: new Date().toISOString(), keys: {} };
  for (const [src, name] of [['acc_orders', 'orders'], ['acc_products', 'products'], ['acc_settings', 'settings']]) {
    const v = await getKV(src, null);
    if (v == null) continue;
    const bk = `acc_backup_${ACC_BACKUP_STAMP}_${name}`;
    await setKV(bk, v);
    info.keys[bk] = Array.isArray(v) ? v.length : 'object';
  }
  await setKV(BACKUP_DONE, info);
  return info;
}

// 🧾 تحويل صف اكسسوار قديم لشكل طلب المتجر — كل الحقول صريحة
export function mapAccOrder(a) {
  const cust = a.customer || {};
  const items = (Array.isArray(a.items) ? a.items : []).filter((i) => i && i.name).map((i) => ({
    id: i.id || '',
    name: i.name,
    price: Number(i.price) || 0,
    qty: Number(i.qty) || 1,
    madeToOrder: i.madeToOrder !== false,
    variant: i.variant || undefined,
    variantAr: i.variantAr || undefined,
    variantEn: i.variantEn || undefined,
  }));
  return {
    ...a,
    kind: 'acc',
    source: 'accessories',
    customer: {
      name: String(cust.name || ''),
      phone: String(cust.phone || ''),
      city: String(cust.governorate || ''),
      governorate: String(cust.governorate || ''),
      address: String(cust.address || ''),
    },
    items,
    payment: a.payment || 'instapay',
    subtotal: Number(a.subtotal) || 0,
    shipping: Number(a.shipping) || 0,
    total: Number(a.total) || 0,
    fulfillment: a.fulfillment === 'shipping' ? 'shipping' : 'pickup',
    payBy: a.payBy || undefined,
    payTo: a.payTo || undefined,
    // سكرين التحويل فضل في مفتاحه القديم accproof:<رقم الطلب>
    proofKey: a.proofKey || ('accproof:' + a.number),
    migratedAt: a.migratedAt || new Date().toISOString(),
  };
}

let running = null;
async function runMigration() {
  await backupAccStore();
  const legacy = await getKV('acc_orders', null);
  const all = await getOrders();
  const ids = new Set(all.map((o) => o && o.id).filter(Boolean));
  const nos = new Set(all.map((o) => o && o.number).filter(Boolean));
  const add = [];
  let skipped = 0;
  for (const a of (Array.isArray(legacy) ? legacy : [])) {
    if (!a || !a.number) { skipped++; continue; }
    if ((a.id && ids.has(a.id)) || nos.has(a.number)) { skipped++; continue; }
    const m = mapAccOrder(a);
    add.push(m);
    if (m.id) ids.add(m.id);
    nos.add(m.number);
  }
  if (add.length) {
    const merged = add.concat(all).sort((x, y) => (Date.parse(y.createdAt) || 0) - (Date.parse(x.createdAt) || 0));
    await saveOrders(merged);
  }
  const prev = (await getKV(MIGRATED, null)) || { added: 0 };
  await setKV(MIGRATED, { at: new Date().toISOString(), added: (Number(prev.added) || 0) + add.length, lastRunAdded: add.length, skipped });
  return { added: add.length, skipped };
}

// بتشتغل مرة واحدة فعليًا (لو مفيش صفوف جديدة بتخلص بسرعة)، وأي خطأ مش بيوقف الموقع
export function ensureAccMigration() {
  if (!running) {
    running = runMigration().catch((e) => { console.log('[acc-migrate]', e && e.message); running = null; return { added: 0, skipped: 0 }; });
  }
  return running;
}

export async function loadAccOrders() {
  await ensureAccMigration();
  return (await getOrders()).filter(isAccOrder);
}

// كتابة صفوف الاكسسوار جوه قايمة المتجر من غير ما نلمس أي صف تاني
export async function saveAccOrders(accRows) {
  const all = await getOrders();
  const byId = new Map((accRows || []).filter((o) => o && o.id).map((o) => [o.id, o]));
  const out = all.map((o) => (isAccOrder(o) && byId.has(o.id) ? byId.get(o.id) : o));
  const have = new Set(out.map((o) => o && o.id));
  for (const o of (accRows || [])) if (o && o.id && !have.has(o.id)) { out.unshift(o); have.add(o.id); }
  await saveOrders(out);
  return out;
}

export { accNumber };
