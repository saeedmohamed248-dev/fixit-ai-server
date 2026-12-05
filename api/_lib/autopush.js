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
