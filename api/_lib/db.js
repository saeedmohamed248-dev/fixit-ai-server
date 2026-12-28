// طبقة البيانات: لو متغيرات Upstash Redis موجودة يتم الحفظ الدائم فيها،
// غير كده يشتغل الموقع ببيانات تجريبية في الذاكرة (تترجع لأصلها مع كل نشر جديد).
import { SEED_PRODUCTS, SEED_CONTAINERS } from './seed.js';

const KV_URL = process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN;
export const hasPersistence = Boolean(KV_URL && KV_TOKEN);

const memory = { products: null, orders: null, users: null, reviews: null, coupons: null, activity: null, settings: null };

async function kvGet(key) {
  const r = await fetch(`${KV_URL}/get/${key}`, {
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
  });
  if (!r.ok) throw new Error(`KV get failed: ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`);
  const data = await r.json();
  return data.result ? JSON.parse(data.result) : null;
}

async function kvSet(key, value) {
  const r = await fetch(`${KV_URL}/set/${key}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
    body: JSON.stringify(value),
  });
  if (!r.ok) throw new Error(`KV set failed: ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`);
}

// 🏷️ SKU مثبّت من صاحب المحل (product-sku.js) — بيتطبّق على القراءة، ومابيغيّرش أي حقل تاني
import { PRODUCT_SKU_OVERRIDE } from './product-sku.js';
const withSkuOverride = (list) => (Array.isArray(list) ? list.map((p) => {
  const v = p && PRODUCT_SKU_OVERRIDE[p.id];
  return v && p.sku !== v ? { ...p, sku: v } : p;
}) : list);

export async function getProducts() {
  if (hasPersistence) {
    const stored = await kvGet('products');
    if (stored) return withSkuOverride(stored);
    await kvSet('products', SEED_PRODUCTS);
    return withSkuOverride(structuredClone(SEED_PRODUCTS));
  }
  if (!memory.products) memory.products = structuredClone(SEED_PRODUCTS);
  return withSkuOverride(memory.products);
}

export async function saveProducts(products) {
  if (hasPersistence) await kvSet('products', products);
  else memory.products = products;
}

function makeCollection(key) {
  return {
    async get() {
      if (hasPersistence) return (await kvGet(key)) || [];
      if (!memory[key]) memory[key] = [];
      return memory[key];
    },
    async save(items) {
      if (hasPersistence) await kvSet(key, items);
      else memory[key] = items;
    },
  };
}

const ordersCol = makeCollection('orders');
// 💰 كاش باك: العروض + دفتر حركات العملاء
const cbCampaignsCol = makeCollection('cashback_campaigns');
const cbLedgerCol = makeCollection('cashback_ledger');
export const getCashbackCampaigns = cbCampaignsCol.get;
export const saveCashbackCampaigns = cbCampaignsCol.save;
export const getCashbackLedger = cbLedgerCol.get;
export const saveCashbackLedger = cbLedgerCol.save;
const usersCol = makeCollection('users');
const reviewsCol = makeCollection('reviews');
const couponsCol = makeCollection('coupons');

export const getOrders = ordersCol.get;
export const saveOrders = ordersCol.save;
export const getUsers = usersCol.get;
export const saveUsers = usersCol.save;
export const getReviews = reviewsCol.get;
export const saveReviews = reviewsCol.save;
export const getCoupons = couponsCol.get;
export const saveCoupons = couponsCol.save;

const requestsCol = makeCollection('requests');
export const getRequests = requestsCol.get;
export const saveRequests = requestsCol.save;

const questionsCol = makeCollection('questions');
export const getQuestions = questionsCol.get;
export const saveQuestions = questionsCol.save;

const notifyCol = makeCollection('notify');
export const getNotify = notifyCol.get;
export const saveNotify = notifyCol.save;

const maintenanceCol = makeCollection('maintenance');
export const getMaintenance = maintenanceCol.get;
export const saveMaintenance = maintenanceCol.save;

const abandonedCol = makeCollection('abandoned_carts');
export const getAbandonedCarts = abandonedCol.get;
export const saveAbandonedCarts = abandonedCol.save;

const alertsCol = makeCollection('alerts');
export const getAlerts = alertsCol.get;
export const saveAlerts = alertsCol.save;

// 🧾 طلبات حاسبة التوفير / تسعير المقايسات — بيانات العميل + صور + النتيجة
const savingsCol = makeCollection('savings_leads');
export const getSavingsLeads = savingsCol.get;
export const saveSavingsLeads = savingsCol.save;

const containersCol = makeCollection('containers');
// أول تشغيل: نزرع حاوية تجريبية (زي المنتجات) عشان قسم المشاركة مايبقاش فاضي
export async function getContainers() {
  if (hasPersistence) {
    const stored = await kvGet('containers');
    if (stored) return stored;
    await kvSet('containers', SEED_CONTAINERS);
    return structuredClone(SEED_CONTAINERS);
  }
  if (!memory.containers) memory.containers = structuredClone(SEED_CONTAINERS);
  return memory.containers;
}
export const saveContainers = containersCol.save;

const activityCol = makeCollection('activity');
export const getActivity = activityCol.get;

// سجل العمليات: كل حاجة بتحصل في المتجر بتتسجل هنا (آخر 300 عملية)
export async function logActivity(type, message, by) {
  try {
    const list = await activityCol.get();
    list.unshift({
      id: 'a' + Date.now() + Math.random().toString(36).slice(2, 5),
      at: new Date().toISOString(),
      type,
      message,
      by: by ? String(by).slice(0, 40) : undefined, // 👤 مين عمل كده (الموظف/المالك)
    });
    await activityCol.save(list.slice(0, 300));
  } catch { /* السجل ميوقفش العملية الأساسية أبداً */ }
}

// إعدادات المتجر (الألوان، الاسم، الأرقام...) — بتتغير من لوحة التحكم
export async function getSettings() {
  if (hasPersistence) return (await kvGet('settings')) || {};
  return memory.settings || {};
}
export async function saveSettings(settings) {
  if (hasPersistence) await kvSet('settings', settings);
  else memory.settings = settings;
}

// 📈 التحليلات (زيارات/نقرات/أكثر الصفحات) — كائن واحد مجمّع
const EMPTY_ANALYTICS = { totalViews: 0, totalVisitors: 0, days: {}, pages: {}, products: {}, events: {} };
export async function getAnalytics() {
  if (hasPersistence) return (await kvGet('analytics')) || structuredClone(EMPTY_ANALYTICS);
  if (!memory.analytics) memory.analytics = structuredClone(EMPTY_ANALYTICS);
  return memory.analytics;
}
export async function saveAnalytics(a) {
  if (hasPersistence) await kvSet('analytics', a);
  else memory.analytics = a;
}

// ⚡ أوامر Redis ذرّية دفعة واحدة (pipeline) — للتحليلات الحقيقية بدون فقد عدّات
export async function kvPipeline(cmds) {
  if (!hasPersistence || !cmds.length) return [];
  const r = await fetch(`${KV_URL}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${KV_TOKEN}` },
    body: JSON.stringify(cmds),
  });
  if (!r.ok) throw new Error(`KV pipeline failed: ${r.status} ${(await r.text().catch(() => '')).slice(0, 200)}`);
  return (await r.json()).map((x) => x.result);
}

// 👥 حسابات الموظفين (لوحة التحكم)
export async function getStaff() {
  if (hasPersistence) return (await kvGet('staff')) || [];
  return memory.staff || [];
}
export async function saveStaff(list) {
  if (hasPersistence) await kvSet('staff', list);
  else memory.staff = list;
}

// 🔔 إشعارات Push للوحة التحكم: مفاتيح VAPID (بتتعمل لوحدها أول مرة) + اشتراكات الأجهزة
export async function getKV(key, fallback) {
  if (hasPersistence) { const v = await kvGet(key); return v == null ? fallback : v; }
  return memory['kv_' + key] ?? fallback;
}
export async function setKV(key, value) {
  if (hasPersistence) await kvSet(key, value);
  else memory['kv_' + key] = value;
}
