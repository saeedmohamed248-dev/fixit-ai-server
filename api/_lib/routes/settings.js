// إعدادات المتجر — بتتغير من لوحة التحكم وبتنطبق على الموقع كله
// GET /api/settings → الإعدادات الحالية (عام — الموقع بيقراها)
// PUT /api/settings → تعديل (إدارة)
import { getSettings, saveSettings, logActivity, getKV, setKV } from '../db.js';
import { cors, requireAdmin, adminIdentity } from '../util.js';
import { loyaltyConfig } from '../points.js';
import { flashConfig, flashLive } from '../flash.js';
import { tierConfig, tierLive } from '../tiers.js';
import { pushCustomers } from '../push.js';
import { capiEnabled } from '../meta.js';
import { waReady, chatReady, waSettings } from '../whatsapp.js';
import { tick, background } from '../wateam.js';
let lastTick = 0;

// 🕒 عرض (فلاش أو «اختار عرضك») شغال دلوقتي أو هيبدأ/خلص من قريب → كاش قصير
export function offerNear(s, now = Date.now()) {
  const fl = flashConfig(s || {}), tc = tierConfig(s || {});
  const near = (live, cfg) => cfg && cfg.active && [0, 15 * 60e3, -10 * 60e3].some((d) => live(cfg, now + d));
  return near(flashLive, fl) || near(tierLive, tc);
}

// المفاتيح المسموح تعديلها من اللوحة
const KEYS = [
  'storeName', 'accent', 'whatsapp', 'phoneDisplay',
  'instapay', 'instapayLink', 'instapayPct', 'cardFeePct', 'returnDays', 'monthGoal', 'wallet', 'depositPct', 'depositMin', 'freeShippingOver', 'topbarAr', 'topbarEn', 'metaPixel', 'gaId', 'heroProducts', 'heroRotate',
  'freeShipOff', 'freeShipOffUntil', 'depositOff', 'depositOffUntil', 'pickupBranch', 'pickupOn',
];

export default async function handler(req, res) {
  if (cors(req, res)) return;

  try {
    if (req.method === 'GET' && req.query.tiersMap) {
      if (!requireAdmin(req, res, 'marketing')) return;
      return res.status(200).json(tierConfig(await getSettings()));
    }
    if (req.method === 'GET') {
      // ⏰ زيارة الموقع بتصحّي فريق البوتات (كل دقيقتين بالكتير، ومن غير ما تأخّر الزائر على Vercel)
      if (chatReady() && Date.now() - lastTick > 12e4 && globalThis[Symbol.for('@vercel/request-context')]) { lastTick = Date.now(); background(tick()); }
      const s = await getSettings();
      const fl = flashConfig(s);
      // 🔔 أول زيارة بعد بداية المهرجان → إشعار لكل اللي داسوا «فكّرني» (مرة واحدة)
      if (flashLive(fl) && fl.boost.notify && (!fl.notifiedAt || Date.parse(fl.notifiedAt) < Date.parse(fl.startsAt))) {
        s.flash = { ...(s.flash || {}), notifiedAt: new Date().toISOString() };
        try { await saveSettings(s); } catch {}
        await pushCustomers(fl.mode === 'cashback' ? { title: `💰 ${fl.title || 'الكاش باك الجبار'} بدأ — ${fl.pct}% رصيد`, body: `اشتري بأي مبلغ وخد ${fl.pct}% منه رصيد — العرض لفترة محدودة`, url: '/sale.html' } : { title: `⚡ ${fl.title || 'المهرجان'} بدأ — خصم ${fl.pct}%`, body: fl.endsAt ? 'العرض لفترة محدودة — الحق القطع قبل ما تخلص' : 'الحق القطع قبل ما تخلص', url: '/sale.html' }).catch(() => {});
      }
      // وقت السيرفر علشان العداد التنازلي عند العميل يبقى مظبوط حتى لو ساعة موبايله غلط
      const out = { pickupBranch: s.pickupBranch || 'مدينة نصر', pickupOn: s.pickupOn !== false, ...s, waUpdates: waReady() && (await waSettings()).on, loyalty: loyaltyConfig(s), flash: fl, flashLive: flashLive(fl), tiers: (() => { const tc = tierConfig(s); return { ...tc, map: undefined, live: tierLive(tc) }; })(), serverNow: Date.now(), capi: capiEnabled(s.metaPixel) };
      // 🔒 هدف الشهر وأقل هامش مكسب أرقام داخلية — للّوحة بس، مش لأي حد يفتح اللينك
      const isAdm = Boolean(adminIdentity(req));
      if (!isAdm) { delete out.monthGoal; out.flash = { ...out.flash, minMargin: undefined }; out.tiers = { ...out.tiers, minMargin: undefined }; }
      // ⚡ كاش على Vercel CDN للزوار (بوت إعلانات Meta كان بيشغّل السيرفر مع كل فتحة صفحة).
      //    الإدارة (توكن أو أي query غير path بتاع الراوتر وبارامترات Vercel) مابتتكاشش أبداً. وقت عرض شغال أو قرّب الكاش ١٠ ثواني بس.
      //    الموقع بيصحّح serverNow بهيدر Age علشان العداد التنازلي يفضل مظبوط.
      res.setHeader('Vary', 'Authorization');
      if (isAdm || req.headers.authorization || Object.keys(req.query || {}).some((k) => !/^(\.\.\.)?path$|^_vercel/.test(k))) res.setHeader('Cache-Control', 'private, no-store');
      else res.setHeader('Cache-Control', offerNear(s) ? 'public, max-age=0, s-maxage=10, stale-while-revalidate=20' : 'public, max-age=0, s-maxage=60, stale-while-revalidate=300');
      return res.status(200).json(out);
    }

    if (req.method === 'PUT') {
      const body = req.body || {};
      // ⚡ الفلاش سيل بيتحكم فيه موظف التسويق كمان (مش لازم صلاحية الإعدادات)
      const onlyFlash = Object.keys(body).length === 1 && ('flash' in body || 'tiers' in body);
      if (!requireAdmin(req, res, onlyFlash ? 'marketing' : undefined)) return;
      const current = await getSettings();
      // 🎯 مستويات «اختار عرضك» (map = توزيع القطع على المستويات)
      if ('tiers' in body) {
        const prevT = tierConfig(current);
        const nb = body.tiers || {};
        current.tiers = tierConfig({ tiers: { ...nb, map: nb.map || prevT.map } });
        await saveSettings(current);
        const t = current.tiers;
        try {
          const hist = await getKV('flash_history', []);
          const last = [...hist].reverse().find((h) => h.mode === 'tiers');
          const snap = { mode: 'tiers', title: t.title, levels: t.levels.map((l) => ({ ...l, n: Object.values(t.map).filter((v) => v === l.id).length })), cashDays: t.cashDays, cashSplit: t.cashSplit, cashMult: t.cashMult, maxCash: t.maxCash, useOn: t.useOn, startsAt: t.startsAt, endsAt: t.endsAt };
          if (t.active && last && last.startsAt === t.startsAt && !last.stoppedAt) Object.assign(last, snap);
          else if (t.active) hist.push({ id: 'tx' + Date.now(), ...snap, by: (req.adminWho && req.adminWho.name) || 'المالك', createdAt: new Date().toISOString() });
          else if (prevT.active && last && !last.stoppedAt) last.stoppedAt = new Date().toISOString();
          await setKV('flash_history', hist.slice(-200));
        } catch {}
        await logActivity('settings', t.active ? `🎯 «اختار عرضك» ${t.levels.map((l) => `${l.id}: ${l.disc}% أو ${l.cash}% كاش`).join(' · ')}` : '⏹ إيقاف «اختار عرضك»');
        if (onlyFlash) return res.status(200).json({ ok: true, tiers: t });
      }
      if ('flash' in body) {
        const prevF = flashConfig(current);
        current.flash = flashConfig({ flash: body.flash });
        await saveSettings(current);
        const f = current.flash;
        // 📚 سجل العروض: كل مرة مهرجان يشتغل بيتسجل بكل تفاصيله (علشان نقارن العروض ببعض)
        try {
          const hist = await getKV('flash_history', []);
          const last = hist[hist.length - 1];
          const snap = { mode: f.mode, pct: f.pct, title: f.title, conditions: f.conditions, market: f.market, categories: f.categories, brands: f.brands,
            minPrice: f.minPrice, maxOff: f.maxOff, cashDays: f.cashDays, cashSplit: f.cashSplit, cashOrderPct: f.cashOrderPct, cashBigAt: f.cashBigAt, cashBigSplit: f.cashBigSplit, cashUseOn: f.cashUseOn,
            startsAt: f.startsAt, endsAt: f.endsAt };
          if (f.active && last && last.startsAt === f.startsAt && !last.stoppedAt) Object.assign(last, snap); // تمديد/تعديل لنفس العرض
          else if (f.active) hist.push({ id: 'fx' + Date.now(), ...snap, by: (req.adminWho && req.adminWho.name) || 'المالك', createdAt: new Date().toISOString() });
          else if (prevF.active && last && !last.stoppedAt) last.stoppedAt = new Date().toISOString();
          await setKV('flash_history', hist.slice(-200));
        } catch {}
        await logActivity('settings', f.active ? `⚡ فلاش سيل ${f.pct}% «${f.title || ''}» لحد ${f.endsAt ? new Date(f.endsAt).toLocaleString('ar-EG', { timeZone: 'Africa/Cairo' }) : '—'}${req.adminWho && !req.adminWho.owner ? ' — بواسطة ' + req.adminWho.name : ''}` : '⏹ إيقاف الفلاش سيل');
        if (onlyFlash) return res.status(200).json({ ...current, flashLive: flashLive(current.flash), serverNow: Date.now() });
      }
      for (const key of KEYS) {
        if (key in body) current[key] = body[key];
      }
      if ('gaId' in body) current.gaId = String(body.gaId || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 20);
      if ('metaPixel' in body) current.metaPixel = String(body.metaPixel || '').replace(/\D/g, '').slice(0, 20);
      if ('heroProducts' in body) current.heroProducts = (Array.isArray(body.heroProducts) ? body.heroProducts : []).map(String).slice(0, 40);
      // 🗂️ منتجات كتالوجات الرئيسية: { new, used, acc: [ids بالترتيب], only: اختياراتي بس, rotate }
      if (body.homeCats && typeof body.homeCats === 'object') {
        const ids = (v) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x).slice(0, 80)))].slice(0, 24);
        const h = body.homeCats;
        current.homeCats = { new: ids(h.new), used: ids(h.used), acc: ids(h.acc), only: h.only === true, rotate: h.rotate !== false };
      }
      if (body.heroRotate && typeof body.heroRotate === 'object') current.heroRotate = { on: body.heroRotate.on !== false, secs: Math.min(60, Math.max(2, Number(body.heroRotate.secs) || 4)), mode: body.heroRotate.mode === 'picked' ? 'picked' : 'all' };
      if ('loyalty' in body) current.loyalty = loyaltyConfig({ loyalty: body.loyalty });
      // 📱 تطبيق أندرويد على Google Play بدل الـ PWA (على أندرويد بس — الآيفون بيفضل على الـ PWA)
      //    stage: test = اختبار مغلق (العميل يدخل مجموعة جوجل ← يفعّل التجربة ← ينزّل) · public = لينك المتجر مباشرة
      if (body.androidApp && typeof body.androidApp === 'object') {
        const a = body.androidApp;
        const g = String(a.groupUrl || '').trim();
        current.androidApp = {
          on: a.on === true || a.on === 'true',
          stage: a.stage === 'public' ? 'public' : 'test',
          groupUrl: /^https:\/\/groups\.google\.com\/[^\s"'<>]{1,180}$/.test(g) ? g : '',
        };
      }
      // 🚗 جدول تحويل الموديل+السنة للشاسيه — سطر لكل قاعدة: «320, 2005-2011, E90»
      if (typeof body.carMapText === 'string') {
        const rules = [];
        for (const line of body.carMapText.split(/\n+/).slice(0, 500)) {
          const parts = line.split(/[,;\t]/).map((x) => x.trim()).filter(Boolean);
          if (parts.length < 3) continue;
          const model = parts[0].toLowerCase().slice(0, 20);
          const ym = parts[1].match(/(\d{4})\s*[-–]\s*(\d{4})?/);
          const chassis = parts[2].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
          if (!model || !/^[A-Z0-9]{2,5}$/.test(chassis)) continue;
          rules.push({ model, from: ym ? Number(ym[1]) : 0, to: ym ? Number(ym[2] || 2100) : 2100, chassis });
        }
        current.carMap = rules;
      }
      // 🚚 أسعار الشحن لكل محافظة — الفاضي معناه «بيتحدد بعدين» (مش صفر وهمي)
      if ('shippingRates' in body && body.shippingRates && typeof body.shippingRates === 'object') {
        const rates = {};
        for (const [g, v] of Object.entries(body.shippingRates)) {
          const name = String(g || '').trim().slice(0, 40);
          if (!name) continue;
          if (v === '' || v === null || v === undefined) continue;
          const n = Number(v);
          if (!Number.isFinite(n) || n < 0) continue;
          rates[name] = Math.round(n);
        }
        current.shippingRates = rates;
      }
      // 🏬 فرع الاستلام: اسمه بيتغيّر من الإعدادات (مدينة نصر افتراضي) والتشغيل/الإيقاف
      if ('pickupBranch' in body) current.pickupBranch = String(body.pickupBranch || '').trim().slice(0, 40) || 'مدينة نصر';
      if ('pickupOn' in body) current.pickupOn = body.pickupOn === true || body.pickupOn === 'true';
      for (const k of ['freeShipOff', 'depositOff']) if (k in body) current[k] = body[k] === true || body[k] === 'true';
      for (const k of ['freeShipOffUntil', 'depositOffUntil']) if (k in body) current[k] = /^\d{4}-\d{2}-\d{2}$/.test(body[k] || '') ? body[k] : '';
      await saveSettings(current);
      await logActivity('settings', 'تعديل إعدادات المتجر (الاسم/الألوان/الأرقام)');
      return res.status(200).json(current);
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
