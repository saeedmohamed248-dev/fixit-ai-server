// 🔔 إشعارات تطبيق العملاء (زي الشركات الكبيرة): اشتراكات + حملات + تحليلات
// POST {action:'sub', sub, vid, os, standalone}   → العميل وافق على الإشعارات (عام)
// POST {action:'unsub', ep}                        → العميل قفلها من الموقع (عام)
// POST {action:'inbox', ep}                        → الـ Service Worker بيسأل «إيه الإشعار بتاعي؟» (عام)
// POST {action:'click', cid}                       → العميل داس على الإشعار (عام)
// GET                                              → المشتركين + الحملات (إدارة/تسويق)
// POST {action:'send', title, body, url, audience} → إرسال حملة (إدارة/تسويق)
import crypto from 'crypto';
import { getKV, setKV, kvPipeline, hasPersistence } from '../db.js';
import { verifyToken } from '../auth.js';
import { cors, rateLimit, requireAdmin, adminIdentity } from '../util.js';
import { vapidKeys, vapidJwt } from '../push.js';
import { autoMsg, AUTO_KINDS, pexec } from '../autopush.js';

const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const hash = (ep) => crypto.createHash('sha256').update(String(ep)).digest('base64url').slice(0, 22);
const exec = pexec;
const toObj = (flat) => { const o = {}; for (let i = 0; i < (flat || []).length; i += 2) o[flat[i]] = Number(flat[i + 1]) || 0; return o; };
const subsKey = 'cust_push';

function audienceOf(subs, a = {}) {
  const t = a.type || 'all';
  if (t === 'app') return subs.filter((s) => s.standalone);
  if (t === 'customers') return subs.filter((s) => s.uid);
  if (t === 'guests') return subs.filter((s) => !s.uid);
  if (t === 'ios' || t === 'android') return subs.filter((s) => s.os === t);
  if (t === 'user') return subs.filter((s) => s.uid && s.uid === a.uid);
  if (t === 'device') return subs.filter((s) => hash(s.endpoint) === a.id);
  return subs;
}

async function sendCampaign(c, targets) {
  const k = await vapidKeys();
  // كل مشترك بيتسجّل له الحملة اللي مستنياه — والـ SW بيسأل عنها لما الإشعار يوصل
  const pend = targets.map((s) => ['HSET', 'push:pending', hash(s.endpoint), c.id]);
  for (let i = 0; i < pend.length; i += 200) await exec(pend.slice(i, i + 200));
  const dead = new Set(); let ok = 0;
  for (let i = 0; i < targets.length; i += 50) {
    await Promise.all(targets.slice(i, i + 50).map(async (s) => {
      try {
        const r = await fetch(s.endpoint, { method: 'POST', headers: { TTL: String(c.ttl || 86400), Urgency: 'high', 'Content-Length': '0', Authorization: `vapid t=${vapidJwt(s.endpoint, k)}, k=${k.publicKey}` }, signal: AbortSignal.timeout(6000) });
        if (r.status === 404 || r.status === 410) dead.add(s.endpoint); else if (r.ok) ok++;
      } catch {}
    }));
  }
  await exec([['HINCRBY', 'push:c:' + c.id, 'sent', ok], ['HINCRBY', 'push:c:' + c.id, 'failed', targets.length - ok - dead.size], ['HINCRBY', 'push:c:' + c.id, 'gone', dead.size]]);
  if (dead.size) {
    const all = await getKV(subsKey, []);
    const goneLog = await getKV('push_gone', 0);
    await setKV(subsKey, all.filter((s) => !dead.has(s.endpoint)));
    await setKV('push_gone', goneLog + dead.size);
  }
  return { ok, gone: dead.size };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const b = req.body || {};
    if (req.method === 'POST' && b.action === 'sub') {
      if (!rateLimit(req, res, 'push_sub', 10)) return;
      const sub = b.sub || {};
      if (!/^https:\/\//.test(sub.endpoint || '')) return res.status(400).json({ error: 'اشتراك غير صالح' });
      let uid = '', uname = '';
      try { const tok = verifyToken(String(req.headers.authorization || '').replace(/^Bearer\s+/, '')); if (tok && tok.uid) { uid = tok.uid; uname = clean(tok.name, 60); } } catch {}
      const list = await getKV(subsKey, []);
      const old = list.find((s) => s.endpoint === sub.endpoint) || {};
      const rec = { ...old, endpoint: sub.endpoint, at: old.at || new Date().toISOString(), last: new Date().toISOString(),
        vid: clean(b.vid, 40) || old.vid || '', os: clean(b.os, 10) || old.os || '', standalone: Boolean(b.standalone) || Boolean(old.standalone),
        uid: uid || old.uid || '', uname: uname || old.uname || '' };
      await setKV(subsKey, [...list.filter((s) => s.endpoint !== sub.endpoint), rec].slice(-20000));
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'POST' && b.action === 'unsub') {
      const list = await getKV(subsKey, []);
      await setKV(subsKey, list.filter((s) => s.endpoint !== b.ep));
      await setKV('push_gone', (await getKV('push_gone', 0)) + 1);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'POST' && b.action === 'inbox') {
      const [cid] = await exec([['HGET', 'push:pending', hash(b.ep || '')]]);
      if (!cid) return res.status(200).json(null);
      if (String(cid).startsWith('pa')) {
        const m = await autoMsg(cid);
        if (!m) return res.status(200).json(null);
        await exec([['HINCRBY', 'push:auto', m.kind + ':delivered', 1]]);
        return res.status(200).json({ id: m.id, title: m.title, body: m.body, url: m.url + (m.url.includes('?') ? '&' : '?') + 'utm_source=push&utm_campaign=auto_' + m.kind });
      }
      const camps = await getKV('push_campaigns', []);
      const c = camps.find((x) => x.id === cid);
      if (!c) return res.status(200).json(null);
      await exec([['HINCRBY', 'push:c:' + cid, 'delivered', 1]]);
      return res.status(200).json({ id: c.id, title: c.title, body: c.body, url: c.url + (c.url.includes('?') ? '&' : '?') + 'utm_source=push&utm_campaign=' + c.id, image: c.image || '' });
    }
    if (req.method === 'POST' && b.action === 'click') {
      if (/^pc\d+$/.test(String(b.cid || ''))) await exec([['HINCRBY', 'push:c:' + b.cid, 'clicks', 1]]);
      else if (/^pa\w+$/.test(String(b.cid || ''))) { const m = await autoMsg(b.cid); if (m) await exec([['HINCRBY', 'push:auto', m.kind + ':clicks', 1]]); }
      return res.status(200).json({ ok: true });
    }

    if (!requireAdmin(req, res, 'marketing')) return;

    if (req.method === 'GET') {
      const subs = await getKV(subsKey, []);
      const camps = (await getKV('push_campaigns', [])).slice(-60).reverse();
      const stats = camps.length ? await exec(camps.map((c) => ['HGETALL', 'push:c:' + c.id])) : [];
      const DAY = 864e5, now = Date.now();
      return res.status(200).json({
        subs: {
          total: subs.length,
          app: subs.filter((s) => s.standalone).length,
          customers: subs.filter((s) => s.uid).length,
          ios: subs.filter((s) => s.os === 'ios').length,
          android: subs.filter((s) => s.os === 'android').length,
          new7: subs.filter((s) => now - Date.parse(s.at || 0) < 7 * DAY).length,
          gone: await getKV('push_gone', 0),
        },
        people: subs.filter((s) => s.uid).map((s) => ({ uid: s.uid, name: s.uname, os: s.os })).filter((p, i, a) => a.findIndex((x) => x.uid === p.uid) === i).slice(0, 500),
        devices: subs.slice(-200).reverse().map((s) => ({ id: hash(s.endpoint), name: s.uname || '', os: s.os || '', app: Boolean(s.standalone), at: s.at })),
        campaigns: camps.map((c, i) => ({ ...c, stats: toObj(stats[i]) })),
        auto: await (async () => {
          const [flat] = await exec([['HGETALL', 'push:auto']]);
          const o = toObj(flat);
          const st = (await import('../db.js')).getSettings;
          let cfg = {}; try { cfg = (await st()).autoPush || {}; } catch {}
          return Object.entries(AUTO_KINDS).map(([k, label]) => ({ kind: k, label, on: cfg[k] !== false, sent: o[k + ':sent'] || 0, delivered: o[k + ':delivered'] || 0, clicks: o[k + ':clicks'] || 0 }));
        })(),
      });
    }
    if (req.method === 'POST' && b.action === 'autoToggle') {
      const { getSettings, saveSettings } = await import('../db.js');
      const st = await getSettings();
      st.autoPush = { ...(st.autoPush || {}), [clean(b.kind, 12)]: Boolean(b.on) };
      await saveSettings(st);
      return res.status(200).json({ ok: true, autoPush: st.autoPush });
    }
    if (req.method === 'POST' && b.action === 'send') {
      const title = clean(b.title, 70), body = clean(b.body, 200);
      let url = clean(b.url, 300) || '/';
      if (!title) return res.status(400).json({ error: 'اكتب عنوان الإشعار' });
      if (!/^\/(?!\/)/.test(url)) { try { const u = new URL(url); if (!/fixitauto\.parts$/.test(u.hostname)) throw 0; url = u.pathname + u.search; } catch { return res.status(400).json({ error: 'اللينك لازم يكون صفحة من الموقع (يبدأ بـ /)' }); } }
      const subs = await getKV(subsKey, []);
      const a = { type: clean(b.audience?.type, 12) || 'all', uid: clean(b.audience?.uid, 40), id: clean(b.audience?.id, 30) };
      const targets = audienceOf(subs, a);
      if (!targets.length) return res.status(400).json({ error: 'مفيش حد مشترك في الفئة دي' });
      const who = adminIdentity(req) || {};
      const c = { id: 'pc' + Date.now(), title, body, url, image: clean(b.image, 300), audience: a, label: clean(b.label, 60), targets: targets.length, by: who.name || (who.owner ? 'المالك' : ''), at: new Date().toISOString() };
      const camps = await getKV('push_campaigns', []);
      await setKV('push_campaigns', [...camps, c].slice(-200));
      const r = await sendCampaign(c, targets);
      return res.status(200).json({ ok: true, id: c.id, targets: targets.length, sent: r.ok, gone: r.gone });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }
}
