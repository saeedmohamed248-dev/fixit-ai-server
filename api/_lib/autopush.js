// 🤖 إشعارات أوتوماتيك (من غير ما حد يكتبها): حالة الطلب، سلة متروكة، القطعة رجعت، نقاط هتخلص
// بتستخدم نفس اشتراكات العملاء (cust_push). كل رسالة شخصية بتتخزّن 3 أيام والـ SW بيجيبها بـ inbox.
// إعداداتها في settings.autoPush (تشغيل/إيقاف كل نوع) — والإحصائيات في push:auto.
import crypto from 'crypto';
import { getKV, kvPipeline, hasPersistence, getSettings, getUsers, saveUsers, getAbandonedCarts, saveAbandonedCarts, getOrders, saveOrders } from './db.js';
import { vapidKeys, vapidJwt, pushAdmins } from './push.js';

export const AUTO_KINDS = {
  order: 'حالة الطلب',
  cart: 'سلة متروكة',
  stock: 'القطعة رجعت',
  points: 'نقاط هتخلص',
  care: 'مندوبك في الورشة',
  cashback: 'تذكير برصيد الكاش باك',
};
const hash = (ep) => crypto.createHash('sha256').update(String(ep)).digest('base64url').slice(0, 22);
const mem = new Map();
export const pexec = (cmds) => (hasPersistence ? kvPipeline(cmds) : Promise.resolve(cmds.map(([op, key, f, v]) => {
  const h = mem.get(key) || new Map(); mem.set(key, h);
  if (op === 'HSET') { h.set(f, v); return 1; }
  if (op === 'HGET') return h.has(f) ? h.get(f) : null;
  if (op === 'HINCRBY') { h.set(f, (Number(h.get(f)) || 0) + Number(v)); return h.get(f); }
  if (op === 'HGETALL') return [...h].flat().map(String);
  if (op === 'SET') { h.set('v', f); return 'OK'; }
  if (op === 'GET') return h.get('v') ?? null;
  return 1;
})));

export async function autoEnabled(kind) {
  try { const s = await getSettings(); const a = s.autoPush || {}; return a[kind] !== false; } catch { return true; }
}

// who = { uid, vid } — بنبعت لكل أجهزة العميل (بحسابه) أو للجهاز اللي عمل الحاجة
export async function autoPush(kind, who, msg) {
  try {
    if (!(await autoEnabled(kind))) return 0;
    const subs = await getKV('cust_push', []);
    const targets = subs.filter((s) => (who.uid && s.uid === who.uid) || (who.vid && s.vid === who.vid));
    if (!targets.length) return 0;
    const cid = 'pa' + Date.now() + Math.random().toString(36).slice(2, 6);
    const rec = { id: cid, kind, title: String(msg.title).slice(0, 80), body: String(msg.body || '').slice(0, 200), url: msg.url || '/', at: Date.now() };
    const cmds = [['HSET', 'push:msg', cid, JSON.stringify(rec)], ['HINCRBY', 'push:auto', kind + ':sent', targets.length]];
    targets.forEach((s) => cmds.push(['HSET', 'push:pending', hash(s.endpoint), cid]));
    await pexec(cmds);
    const k = await vapidKeys();
    await Promise.all(targets.map(async (s) => {
      try { await fetch(s.endpoint, { method: 'POST', headers: { TTL: '86400', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(s.endpoint, k)}, k=${k.publicKey}` }, signal: AbortSignal.timeout(6000) }); } catch {}
    }));
    return targets.length;
  } catch (e) { console.warn('autopush', e.message); return 0; }
}

export async function autoMsg(cid) {
  const [raw] = await pexec([['HGET', 'push:msg', cid]]);
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}

const ORDER_TXT = {
  confirmed: ['✅ طلبك اتأكد', 'طلب {n} اتأكد وبنجهّزه دلوقتي'],
  processing: ['📦 طلبك بيتجهّز', 'بنجهّز طلب {n} للشحن'],
  shipped: ['🚚 طلبك في الطريق', 'طلب {n} خرج للشحن — هيوصلك قريب'],
  delivered: ['🎉 طلبك وصل', 'نتمنى القطعة تعجبك — قيّمها وخد نقاط 📸'],
  cancelled: ['طلبك اتلغى', 'طلب {n} اتلغى — لو ده غلط كلّمنا على واتساب'],
};
export async function pushOrderStatus(order, status) {
  const t = ORDER_TXT[status];
  if (!t || (!order.userId && !order.vid)) return 0;
  const url = `/track.html?number=${encodeURIComponent(order.number)}&phone=${encodeURIComponent(order.customer?.phone || '')}`;
  return autoPush('order', { uid: order.userId, vid: order.vid }, { title: t[0], body: t[1].replace('{n}', order.number), url });
}

// ⏰ مهام دورية خفيفة — بتشتغل مع زيارات الموقع (مرة كل 10 دقايق بالكتير) بدل Cron (خطة Hobby بتسمح بمرة في اليوم بس)
export async function runAutoJobs() {
  const [last] = await pexec([['GET', 'autopush:last']]);
  if (last && Date.now() - Number(last) < 10 * 60e3) return;
  await pexec([['SET', 'autopush:last', String(Date.now())]]);
  const now = Date.now(), H = 36e5, DAY = 864e5;
  // 🌙 التقرير اليومي للإدارة: مرة واحدة كل يوم بعد الساعة 11 بالليل بتوقيت القاهرة
  try {
    const hr = Number(new Date().toLocaleString('en-US', { timeZone: 'Africa/Cairo', hour: 'numeric', hour12: false }));
    const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
    if (hr >= 23) {
      const [sent] = await pexec([['GET', 'daily_report:' + day]]);
      if (!sent) {
        await pexec([['SET', 'daily_report:' + day, '1', 'EX', String(3 * 86400)]]);
        const { dailySummary } = await import('./insights.js');
        await pushAdmins({ ...(await dailySummary()), perm: 'analytics' });
      }
    }
  } catch (e) { console.warn('daily report', e.message); }
  // 💳 طلب فيزا ماتدفعش بعد 10 دقايق → نسأل Paymob: لو اتدفع نعلّمه، ولو علّق (كود البنك/OTP) نبلّغ الإدارة تكلّم العميل
  try {
    const orders = await getOrders();
    const stuck = orders.filter((o) => (o.payment === 'card' || o.payment === 'installments') && !o.paid && o.status !== 'cancelled' && !o.cardWatchAt
      && o.paymob && (o.paymob.tries || []).length && now - Date.parse(o.createdAt) > 10 * 60e3 && now - Date.parse(o.createdAt) < 2 * DAY).slice(0, 3);
    if (stuck.length) {
      const { config, inquireOrder, markPaid } = await import('./routes/pay.js');
      const cfg = config();
      for (const o of stuck) {
        const r = cfg ? await inquireOrder(cfg, o) : {};
        const tries = (r.tries || []).filter((t) => t && t.id);
        const ok = tries.find((t) => t.success && !t.voided && !t.refunded);
        const fresh = await getOrders(); const fo = fresh.find((x) => x.id === o.id); if (!fo) continue;
        fo.cardWatchAt = new Date().toISOString();
        if (ok) { await saveOrders(fresh); await markPaid(fo.number + '_w', ok.id); continue; }
        const last = tries[tries.length - 1];
        const why = last ? (last.pending ? `علّق عند كود البنك (${last.message || 'OTP'})` : `اترفض: ${last.message || last.code || ''}`) : 'فتح صفحة الدفع وماكمّلش';
        fo.cardFail = fo.cardFail || { at: fo.cardWatchAt, why };
        fo.timeline = (fo.timeline || []).concat({ s: 'card_fail', at: fo.cardWatchAt, by: why }).slice(-20);
        await saveOrders(fresh);
        await pushAdmins({ kind: 'order', perm: 'orders', title: `💳 عميل ماعرفش يدفع فيزا — ${fo.number}`, body: `${fo.customer.name} ${fo.customer.phone} · ${fo.total} ج.م — ${why}. كلّمه وابعتله لينك انستاباي`, url: '/admin.html#orders' });
      }
    }
  } catch (e) { console.warn('card watch', e.message); }
  // ⚠️ طلبات «جديد» من أكتر من ساعتين ومحدش أكّدها → إشعار للإدارة (مرة كل 3 ساعات للطلب)
  try {
    const orders = await getOrders();
    const stale = orders.filter((o) => o.status === 'new' && now - Date.parse(o.createdAt) > 2 * H && (!o.staleAlertAt || now - Date.parse(o.staleAlertAt) > 3 * H));
    if (stale.length) {
      stale.forEach((o) => { o.staleAlertAt = new Date().toISOString(); });
      await saveOrders(orders);
      const allNew = orders.filter((o) => o.status === 'new' && now - Date.parse(o.createdAt) > 2 * H);
      await pushAdmins({ title: `⚠️ ${allNew.length} طلب مستني تأكيد`, body: `${allNew.slice(0, 3).map((o) => (o.customer && o.customer.name) || o.number).join('، ')}${allNew.length > 3 ? ' وغيرهم' : ''} — كلّمهم قبل ما يلغوا`, url: '/admin.html#orders' });
    }
  } catch (e) { console.warn('stale job', e.message); }
  // 🛒 سلة متروكة: بعد ساعة، مرة واحدة، لحد 48 ساعة
  try {
    if (await autoEnabled('cart')) {
      const carts = await getAbandonedCarts();
      let changed = false;
      for (const c of carts) {
        const age = now - Date.parse(c.updatedAt);
        if (c.status === 'ordered' || c.pushedAt || age < H || age > 48 * H || (!c.vid && !c.uid)) continue;
        c.pushedAt = new Date().toISOString(); changed = true;
        const first = (c.items && c.items[0] && c.items[0].name) || 'القطع';
        await autoPush('cart', { uid: c.uid, vid: c.vid }, { title: '🛒 القطع لسه مستنياك', body: `${first}${c.items.length > 1 ? ` و${c.items.length - 1} قطعة كمان` : ''} لسه في سلتك — كمّل طلبك قبل ما تخلص`, url: '/cart.html' });
      }
      if (changed) await saveAbandonedCarts(carts);
    }
  } catch (e) { console.warn('cart job', e.message); }
  // 💰 رصيد الكاش باك: تذكير بعد أسبوع من تفعيله + تحذير قبل ما يخلص بأسبوع
  try {
    if (await autoEnabled('cashback')) {
      const { getLedger, saveLedgerExt } = await import('./routes/cashback.js');
      const ledger = await getLedger();
      const users = await getUsers();
      const np = (x) => String(x || '').replace(/\D/g, '').replace(/^20(?=1\d{9}$)/, '0');
      const uidOf = {}; users.forEach((u) => { if (u.phone) uidOf[np(u.phone)] = u.id; });
      let changed = false;
      const lots = ledger.filter((l) => l.kind === 'lot' && l.status === 'active' && l.remaining > 0 && (!l.validUntil || Date.parse(l.validUntil) > now));
      const byPhone = {};
      for (const l of lots) {
        const nudge = !l.nudgedAt && l.activatedAt && now - Date.parse(l.activatedAt) > 7 * DAY;
        const warn = !l.warnedAt && l.validUntil && Date.parse(l.validUntil) - now < 7 * DAY;
        if (!nudge && !warn) continue;
        if (nudge) l.nudgedAt = new Date().toISOString();
        if (warn) l.warnedAt = new Date().toISOString();
        changed = true;
        const b = byPhone[l.phone] = byPhone[l.phone] || { warn: false, amt: 0, per: 0 };
        b.warn = b.warn || warn;
      }
      for (const [ph, b] of Object.entries(byPhone)) {
        const uid = uidOf[ph]; if (!uid) continue;
        const mine = lots.filter((l) => l.phone === ph);
        const bal = mine.reduce((s, l) => s + l.remaining, 0);
        const per = mine.reduce((s, l) => s + Math.min(l.remaining, Number(l.split) > 1 ? Math.ceil(l.amount / l.split) : l.remaining), 0);
        if (bal < 20) continue;
        await autoPush('cashback', { uid }, b.warn
          ? { title: `⏰ رصيدك ${bal} ج.م هيخلص قريب`, body: `استخدمه قبل ما ينتهي — لحد ${per} ج.م خصم في طلبك الجاي`, url: '/shop.html' }
          : { title: `💰 عندك ${bal} ج.م رصيد كاش باك`, body: `يعني لحد ${per} ج.م خصم في طلبك الجاي — عربيتك محتاجة حاجة؟`, url: '/shop.html' });
      }
      if (changed) await saveLedgerExt(ledger);
    }
  } catch (e) { console.warn('cashback job', e.message); }
  // ⭐ نقاط هتخلص خلال 7 أيام — مرة لكل دفعة نقاط
  try {
    if (await autoEnabled('points')) {
      const users = await getUsers();
      let changed = false;
      for (const u of users) {
        const soon = (u.pointLots || []).filter((l) => l.remaining > 0 && !l.warned && Date.parse(l.expiresAt) - now < 7 * DAY && Date.parse(l.expiresAt) > now);
        if (!soon.length) continue;
        const pts = soon.reduce((s, l) => s + l.remaining, 0);
        soon.forEach((l) => { l.warned = true; }); changed = true;
        if (pts >= 10) await autoPush('points', { uid: u.id }, { title: `⭐ عندك ${pts} نقطة هتخلص`, body: `يعني ${pts} ج.م خصم — استخدمها في طلبك الجاي قبل ما تنتهي`, url: '/shop.html' });
      }
      if (changed) await saveUsers(users);
    }
  } catch (e) { console.warn('points job', e.message); }
}
