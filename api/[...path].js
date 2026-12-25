// 🔀 نقطة دخول موحّدة لكل الـ APIs
// على خطة Vercel المجانية مسموح بـ 12 وظيفة فقط لكل نشر — فبنجمّع كل
// المسارات في وظيفة واحدة (catch-all) بدل ملف منفصل لكل مسار.
// المسارات تفضل نفسها بالظبط: /api/products، /api/orders ... إلخ.
import products from './_lib/routes/products.js';
import orders from './_lib/routes/orders.js';
import sync from './_lib/routes/sync.js';
import diagnose from './_lib/routes/diagnose.js';
import auth from './_lib/routes/auth.js';
import reviews from './_lib/routes/reviews.js';
import coupons from './_lib/routes/coupons.js';
import settings from './_lib/routes/settings.js';
import activity from './_lib/routes/activity.js';
import insights from './_lib/routes/insights.js';
import requests from './_lib/routes/requests.js';
import sitemap from './_lib/routes/sitemap.js';
import questions from './_lib/routes/questions.js';
import notify from './_lib/routes/notify.js';
import pay from './_lib/routes/pay.js';
import maintenance from './_lib/routes/maintenance.js';
import containers from './_lib/routes/containers.js';
import estimate from './_lib/routes/estimate.js';
import leadtime from './_lib/routes/leadtime.js';
import track from './_lib/routes/track.js';
import pushRoute from './_lib/routes/push.js';
import care from './_lib/routes/care.js';
import describe from './_lib/routes/describe.js';
import alerts from './_lib/routes/alerts.js';
import savings from './_lib/routes/savings.js';
import feed from './_lib/routes/feed.js';
import car from './_lib/routes/car.js';
import item from './_lib/routes/item.js';
import category from './_lib/routes/category.js';
import oem from './_lib/routes/oem.js';
import guide from './_lib/routes/guide.js';
import cashback from './_lib/routes/cashback.js';
import carts from './_lib/routes/carts.js';
import mycar from './_lib/routes/mycar.js';
import staff from './_lib/routes/staff.js';
import flash from './_lib/routes/flash.js';
import whatsapp from './_lib/routes/whatsapp.js';
import accessories from './_lib/routes/accessories.js';
import accpage from './_lib/routes/accpage.js';
import reports from './_lib/routes/reports.js';
import cars from './_lib/routes/cars.js';

const ROUTES = {
  whatsapp,
  products, orders, sync, diagnose, auth, reviews, coupons,
  settings, activity, insights, requests, sitemap, questions, notify, pay, maintenance, containers, estimate, leadtime, track, describe, alerts, savings, feed, car, bmw: car, mini: car, item, p: item, en: item, category, parts: category, oem, guide, cashback, carts, mycar, staff, flash, push: pushRoute, care,
  accessories, acc: accessories, accpage, reports, cars,
};

export default async function handler(req, res) {
  // نحدد اسم المسار: نجرّب req.query.path (مصفوفة أو نص)، ولو مش متاح
  // نستخرجه من رابط الطلب مباشرة (أضمن طريقة على كل البيئات)
  let name;
  const segs = req.query && req.query.path;
  if (Array.isArray(segs)) name = segs[0];
  else if (typeof segs === 'string' && segs) name = segs;
  if (!name) {
    const pathname = (req.url || '').split('?')[0];
    name = pathname
      .replace(/^\/+/, '')       // شيل السلاش من الأول
      .replace(/^api\//, '')     // شيل بادئة api/
      .split('/')[0]             // أول مقطع
      .replace(/\.xml$/, '');    // sitemap.xml → sitemap
  }
  // 🧩 /accessories/... صفحات للعميل (مش نفس مسار الـ API /api/accessories)
  if (/^\/accessories(\/|\?|$)/.test(req.url || '')) name = 'accpage';
  const route = ROUTES[name];
  if (!route) {
    res.status(404).json({ error: 'المسار غير موجود: ' + name });
    return;
  }
  // 🛡️ لو الطلب وصل من غير Content-Type: application/json، الجسم بيوصل نص — نحوّله JSON
  if (typeof req.body === 'string' && req.body.trim().startsWith('{')) {
    try { req.body = JSON.parse(req.body); } catch {}
  }
  return route(req, res);
}
