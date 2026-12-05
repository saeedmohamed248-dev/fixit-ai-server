// 🔔 Web Push للوحة التحكم — من غير مكتبات خارجية
// بنبعت "push" فاضي (من غير محتوى مشفّر) موقّع بـ VAPID، والـ Service Worker بتاع الأدمن
// بيصحى ويسأل السيرفر بنفسه عن آخر حدث (بتوكن الأدمن المحفوظ عنده) ويعرض الإشعار.
// ده بيشتغل والموبايل/المتصفح مقفول، طالما الجهاز وافق على الإشعارات.
import crypto from 'crypto';
import { getKV, setKV } from './db.js';

const b64u = (buf) => Buffer.from(buf).toString('base64url');

export async function vapidKeys() {
  let k = await getKV('vapid', null);
  if (!k) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const jwk = publicKey.export({ format: 'jwk' });
    k = {
      publicKey: b64u(Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])),
      privateJwk: privateKey.export({ format: 'jwk' }),
    };
    await setKV('vapid', k);
  }
  return k;
}

export function vapidJwt(endpoint, k) {
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const body = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:admin@fixitauto.parts' }));
  const key = crypto.createPrivateKey({ key: k.privateJwk, format: 'jwk' });
  const sig = crypto.sign('sha256', Buffer.from(header + '.' + body), { key, dsaEncoding: 'ieee-p1363' });
  return header + '.' + body + '.' + b64u(sig);
}

export async function getSubs() { return getKV('push_subs', []); }
export async function saveSubs(list) { return setKV('push_subs', list); }

// event = { kind, title, body, url, perm } — بيتحفظ كآخر حدث والـ SW بيجيبه
export async function pushAdmins(event) {
  try {
    const subs = await getSubs();
    const targets = subs.filter((s) => s.owner || (s.perms || []).includes(event.perm || 'orders'));
    if (!targets.length) return 0;
    const events = (await getKV('push_events', [])).slice(-19);
    events.push({ ...event, id: 'ev' + Date.now(), at: new Date().toISOString() });
    await setKV('push_events', events);
    const k = await vapidKeys();
    const dead = new Set();
    await Promise.all(targets.map(async (s) => {
      try {
        const r = await fetch(s.endpoint, {
          method: 'POST',
          headers: { TTL: '3600', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(s.endpoint, k)}, k=${k.publicKey}` },
          signal: AbortSignal.timeout(6000),
        });
        if (r.status === 404 || r.status === 410) dead.add(s.endpoint);
      } catch {}
    }));
    if (dead.size) await saveSubs(subs.filter((s) => !dead.has(s.endpoint)));
    return targets.length - dead.size;
  } catch (e) {
    console.warn('push failed', e.message);
    return 0;
  }
}

// 🔔 إشعار لكل العملاء اللي داسوا «فكّرني» (مثلاً: المهرجان بدأ)
export async function pushCustomers(event) {
  try {
    const subs = await getKV('cust_push', []);
    if (!subs.length) return 0;
    await setKV('cust_push_event', { ...event, id: 'ce' + Date.now(), at: new Date().toISOString() });
    const k = await vapidKeys();
    const dead = new Set();
    // على دفعات علشان مانضربش الشبكة مرة واحدة
    for (let i = 0; i < subs.length; i += 50) {
      await Promise.all(subs.slice(i, i + 50).map(async (s) => {
        try {
          const r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: '1800', Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(s.endpoint, k)}, k=${k.publicKey}` }, signal: AbortSignal.timeout(6000) });
          if (r.status === 404 || r.status === 410) dead.add(s.endpoint);
        } catch {}
      }));
    }
    if (dead.size) await setKV('cust_push', subs.filter((s) => !dead.has(s.endpoint)));
    return subs.length - dead.size;
  } catch (e) { console.warn('cust push failed', e.message); return 0; }
}
