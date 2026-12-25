// 💬 واتساب الرسمي (WhatsApp Cloud API) — الإرسال + التخزين + إشعارات الطلبات
// المتغيرات في Vercel (من غيرها كل حاجة هنا بتسكت والموقع شغّال عادي):
//   WHATSAPP_TOKEN         = التوكن الدائم (System User)
//   WHATSAPP_PHONE_ID      = Phone number ID
//   WHATSAPP_WABA_ID       = WhatsApp Business Account ID
//   WHATSAPP_APP_SECRET    = App Secret (بنتأكد بيه إن الرسالة جاية من Meta فعلاً)
//   WHATSAPP_VERIFY_TOKEN  = أي كلمة سر تختارها، ونفسها تتكتب في إعدادات الـ Webhook عند Meta
//
// المحادثات متخزّنة بأوامر Redis ذرّية (مش كائن واحد كبير) علشان رسالتين في نفس اللحظة مايمسحوش بعض.
import { isFb, fbReady, fbPost, fbImage, fbTyping, fbName, mediaKey, fbMediaUrl } from './messenger.js';
import crypto from 'crypto';
import { getKV, setKV, kvPipeline, hasPersistence } from './db.js';
import { pushAdmins } from './push.js';

const env = (k) => String(process.env[k] || '').trim();
const BASE = () => env('WHATSAPP_GRAPH_BASE') || 'https://graph.facebook.com';
const VER = () => env('WHATSAPP_GRAPH_VERSION') || 'v23.0';
export const DAY = 864e5;
export const SITE_URL = 'https://www.fixitauto.parts';

export function waConfig() {
  return {
    token: Boolean(env('WHATSAPP_TOKEN')), phoneId: Boolean(env('WHATSAPP_PHONE_ID')), wabaId: Boolean(env('WHATSAPP_WABA_ID')),
    appSecret: Boolean(env('WHATSAPP_APP_SECRET')), verifyToken: Boolean(env('WHATSAPP_VERIFY_TOKEN')),
  };
}
export const waReady = () => Boolean(env('WHATSAPP_TOKEN') && env('WHATSAPP_PHONE_ID'));
// 🐛 ماسنجر لوحده كفاية علشان الفريق يشتغل (كان بيستنى مفاتيح واتساب)
export const chatReady = () => waReady() || fbReady();

/* ---------- التخزين ---------- */
// من غير Redis (تشغيل محلي): نفس الأوامر على الذاكرة
const mem = new Map();
function memCmd([op, key, ...a]) {
  const hash = () => { if (!mem.has(key)) mem.set(key, {}); return mem.get(key); };
  const list = () => { if (!mem.has(key)) mem.set(key, []); return mem.get(key); };
  const cut = (l, s, e) => { const n = l.length, f = (i) => (i < 0 ? Math.max(0, n + i) : i); return l.slice(f(+s), f(+e) + 1); };
  switch (op) {
    case 'HSET': for (let i = 0; i < a.length; i += 2) hash()[a[i]] = String(a[i + 1]); return 1;
    case 'HSETNX': { const h = hash(); if (a[0] in h) return 0; h[a[0]] = String(a[1]); return 1; }
    case 'HGET': return (mem.get(key) || {})[a[0]] ?? null;
    case 'HGETALL': return Object.entries(mem.get(key) || {}).flat();
    case 'HDEL': delete hash()[a[0]]; return 1;
    case 'HINCRBY': { const h = hash(); h[a[0]] = String((+h[a[0]] || 0) + +a[1]); return +h[a[0]]; }
    case 'RPUSH': return list().push(String(a[0]));
    case 'LPUSH': return list().unshift(String(a[0]));
    case 'LTRIM': mem.set(key, cut(list(), a[0], a[1])); return 'OK';
    case 'LRANGE': return cut(mem.get(key) || [], a[0], a[1]);
    case 'SET': if (a.includes('NX') && mem.has(key)) return null; mem.set(key, String(a[0])); return 'OK';
    case 'GET': return mem.get(key) ?? null;
    case 'DEL': return mem.delete(key) ? 1 : 0;
    default: return 1; // EXPIRE
  }
}
export async function redis(cmds) {
  const list = cmds.map((c) => c.map(String));
  return hasPersistence ? kvPipeline(list) : list.map(memCmd);
}
const toObj = (flat) => { const o = {}; for (let i = 0; i < (flat || []).length; i += 2) o[flat[i]] = flat[i + 1]; return o; };
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const cairoDay = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const KEEP = 180 * 86400; // المحادثات بتتمسح لوحدها بعد 6 شهور من آخر رسالة
const count = (field, n = 1) => [['HINCRBY', 'wa:d:' + cairoDay(), field, n], ['EXPIRE', 'wa:d:' + cairoDay(), 100 * 86400]];

export const EVENTS = ['received', 'acc_received', 'confirmed', 'shipped', 'delivered', 'cancelled', 'review'];
// 🧠 فريق البوتات — كله مقفول لحد ما المالك يشغّله، وأي سعر محتاج موافقته افتراضياً
const TEAM = {
  manager: false, staff: false, buyer: false, follow: false, accountant: false, ops: false, cs: false, restock: false, planner: false, ship: false, // مين شغّال (بوت العملاء = bot)
  salesName: 'نور', staffNotes: '', buyerNotes: '',
  from: 12, to: 23,                       // مواعيد كلام البوتات مع التجار والموظفين (القاهرة)
  waitStaff: 20, waitTraders: 120, remind: 45, maxReminders: 1, perCase: 5, dayCap: 100,
  markup: 20, minProfit: 0, roundTo: 10, approval: 'owner', autoMax: 5000,
  fromSite: true, autoOrder: false, report: true, reportHour: 22,
  bargain: true, waitBargain: 30, shipDays: 3, // 🤝 الفصال مع التاجر · 🚚 نسأل العميل بعد كام يوم شحن
  csWait: 20, usdRate: 0, aiCap: 5,                 // دقايق قبل ما نصعّد عميل مستني · سعر الدولار للمصاريف (0 = لسه ماتحطش)
};
const LIMITS = { from: [0, 23], to: [1, 24], waitStaff: [5, 1440], waitTraders: [10, 4320], remind: [10, 1440], maxReminders: [0, 3], perCase: [1, 15], dayCap: [1, 1000], markup: [0, 300], minProfit: [0, 1e6], roundTo: [1, 1000], autoMax: [0, 1e7], reportHour: [0, 23], csWait: [5, 600], waitBargain: [5, 600], shipDays: [1, 14], usdRate: [0, 1000], aiCap: [0, 500] };
const DEFAULTS = { on: false, events: Object.fromEntries(EVENTS.map((e) => [e, true])), bot: false, botNotes: '', paused: false, autoInvoice: true, brain: 'mix', info: {}, team: TEAM };
export async function waSettings() {
  const s = (await getKV('wa_settings', null)) || {};
  return { ...DEFAULTS, ...s, events: { ...DEFAULTS.events, ...(s.events || {}) }, team: { ...TEAM, ...(s.team || {}) } };
}
export async function saveWaSettings(b) {
  const cur = await waSettings();
  if ('on' in b) cur.on = b.on === true;
  if ('bot' in b) cur.bot = b.bot === true;
  if ('brain' in b) cur.brain = ['own', 'mix', 'ai'].includes(b.brain) ? b.brain : 'mix'; // 🧠 mix = عقلنا الأول وبيتعلّم من جيميناي · own = عقلنا بس، ومفيش أي كلام بيروح لخدمة برّه
  if (b.info && typeof b.info === 'object') { cur.info = { ...(cur.info || {}) }; for (const k of ['address', 'hours', 'ship', 'pay', 'warranty', 'returns']) if (k in b.info) cur.info[k] = String(b.info[k] || '').trim().slice(0, 300); }
  if ('paused' in b) cur.paused = b.paused === true;
  if ('autoInvoice' in b) cur.autoInvoice = b.autoInvoice === true;
  if (b.team && typeof b.team === 'object') for (const [k, def] of Object.entries(TEAM)) {
    if (!(k in b.team)) continue;
    const v = b.team[k];
    if (typeof def === 'boolean') cur.team[k] = v === true;
    else if (LIMITS[k]) { const n = Math.round(Number(v)); if (v !== '' && Number.isFinite(n)) cur.team[k] = Math.min(LIMITS[k][1], Math.max(LIMITS[k][0], n)); }
    else if (k === 'approval') cur.team[k] = v === 'auto' ? 'auto' : 'owner';
    else cur.team[k] = String(v || '').trim().slice(0, k === 'salesName' ? 30 : 2000);
  }
  if ('botNotes' in b) cur.botNotes = String(b.botNotes || '').slice(0, 3000);
  if (b.events && typeof b.events === 'object') for (const e of EVENTS) if (e in b.events) cur.events[e] = b.events[e] === true;
  await setKV('wa_settings', cur);
  return cur;
}

/* ---------- الأرقام ---------- */
// 01012345678 / +2010... → 2010... (الصيغة اللي Meta عايزاها)
export function waPhone(p) {
  if (isFb(p)) return String(p); // عميل ماسنجر: مالوش رقم
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^01\d{9}$/.test(d)) d = '2' + d;
  return /^\d{8,15}$/.test(d) && !d.startsWith('0') ? d : '';
}
export const localPhone = (p) => String(p || '').replace(/^20(1\d{9})$/, '0$1');

/* ---------- الاتصال بـ Meta ---------- */
const ERR_AR = {
  190: 'التوكن غلط أو انتهى — اعمل توكن دائم جديد وحطه في Vercel',
  10: 'التوكن مالوش صلاحية واتساب', 200: 'التوكن مالوش صلاحية واتساب',
  131026: 'الرقم ده مش على واتساب أو مش قابل للاستقبال', 131047: 'عدّى 24 ساعة على آخر رسالة من العميل — لازم قالب متوافق عليه',
  131049: 'واتساب وقف الرسالة دي علشان العميل ماتزعجش كتير', 131042: 'مشكلة في الدفع عند Meta — راجع كارت الدفع',
  131030: 'الرقم ده مش في قائمة أرقام التجربة عند Meta', 132001: 'القالب لسه مش متوافق عليه', 132015: 'القالب موقوف من Meta', 132016: 'القالب اتقفل من Meta',
  133010: 'الرقم لسه مش متفعّل — فعّله من تبويب «الربط»', 130429: 'رسايل كتير في وقت قصير — استنى شوية', 131048: 'واتساب حدّد الإرسال من الرقم مؤقتاً',
};
export const errText = (e) => (e ? ERR_AR[e.code] || String((e.error_data && e.error_data.details) || e.message || e.title || 'خطأ من Meta').slice(0, 200) : 'خطأ من Meta');
export async function graph(path, { method = 'GET', body, timeout = 8000 } = {}) {
  if (!env('WHATSAPP_TOKEN')) return { ok: false, error: 'واتساب لسه مش مربوط' };
  try {
    const r = await fetch(`${BASE()}/${VER()}/${path}`, {
      method, headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN'), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout),
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok || data.error) { console.warn('[wa]', r.status, data.error && data.error.code, data.error && data.error.message); return { ok: false, error: errText(data.error), code: data.error && data.error.code }; }
    return { ok: true, data };
  } catch (e) { return { ok: false, error: e.name === 'TimeoutError' ? 'Meta اتأخرت في الرد' : 'مشكلة في الاتصال بـ Meta' }; }
}
export const phoneId = () => env('WHATSAPP_PHONE_ID');
export const wabaId = () => env('WHATSAPP_WABA_ID');
const post = (to, payload) => (isFb(to) ? fbPost(to, payload) : graph(phoneId() + '/messages', { method: 'POST', body: { messaging_product: 'whatsapp', recipient_type: 'individual', to, ...payload } }));

/* ---------- المحادثات ---------- */
export async function getThread(phone) { return parse((await redis([['HGET', 'wa:threads', phone]]))[0]); }
export async function patchThread(phone, patch) {
  const t = { phone, createdAt: Date.now(), ...((await getThread(phone)) || {}), ...patch };
  await redis([['HSET', 'wa:threads', phone, JSON.stringify(t)]]);
  return t;
}
const PREVIEW = { image: '📷 صورة', audio: '🎤 رسالة صوتية', video: '🎬 فيديو', document: '📄 ملف', sticker: 'ستيكر', location: '📍 مكان', contacts: '👤 جهة اتصال' };
export const preview = (m) => String(m.text || PREVIEW[m.type] || 'رسالة').replace(/\s+/g, ' ').slice(0, 90);
// m = { id, dir:'in'|'out', by, type, text, media, at }
export async function addMessage(phone, m, patch = {}) {
  await redis([['RPUSH', 'wa:m:' + phone, JSON.stringify(m)], ['LTRIM', 'wa:m:' + phone, -300, -1], ['EXPIRE', 'wa:m:' + phone, KEEP]]);
  const t = await getThread(phone);
  if (m.dir === 'in') { if (!(t && t.waitFrom)) patch.waitFrom = m.at; }
  else if (m.by !== 'auto' && t && t.waitFrom) { patch.waitFrom = 0; const sec = Math.round((m.at - t.waitFrom) / 1000); if (sec >= 0 && sec < 3 * 86400) await redis([...count('frSum', sec), ...count('frN')]); }
  return patchThread(phone, { last: preview(m), lastDir: m.dir, lastAt: m.at, ...patch });
}
const statusOf = (h) => (h.failed ? 'failed' : h.read ? 'read' : h.delivered ? 'delivered' : 'sent');
export async function withStatus(msgs) {
  msgs.forEach((m) => { if (m.error) m.status = 'failed'; }); // اتبعت غلط من الأول (مالوش رقم رسالة)
  const out = msgs.filter((m) => m.id && !m.error && m.dir !== 'in');
  if (!out.length) return msgs;
  const rs = await redis(out.map((m) => ['HGETALL', 'wa:s:' + m.id]));
  out.forEach((m, i) => { const h = toObj(rs[i]); m.status = statusOf(h); if (h.failed) m.error = h.failed; });
  return msgs;
}
export async function getMessages(phone, n = 100) {
  const [list, heard] = await redis([['LRANGE', 'wa:m:' + phone, -n, -1], ['HGETALL', 'wa:heard:' + phone]]);
  const h = toObj(heard);
  return (list || []).map(parse).filter(Boolean).map((m) => (h[m.id] ? { ...m, heard: h[m.id] } : m));
}
// الكلام اللي في الرسالة الصوتية أو الصورة
export const saveHeard = (phone, id, text) => redis([['HSET', 'wa:heard:' + phone, id, text], ['EXPIRE', 'wa:heard:' + phone, KEEP]]);
export async function listThreads() {
  const [all, unread] = (await redis([['HGETALL', 'wa:threads'], ['HGETALL', 'wa:unread']])).map(toObj);
  const now = Date.now();
  const list = Object.values(all).map(parse).filter(Boolean);
  const old = list.filter((t) => now - (t.lastAt || 0) > KEEP * 1000);
  if (old.length) await redis(old.flatMap((t) => [['HDEL', 'wa:threads', t.phone], ['HDEL', 'wa:unread', t.phone]]));
  return list.filter((t) => !old.includes(t)).map((t) => ({ ...t, unread: Number(unread[t.phone]) || 0 })).sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
}
export const BOTS = ['bot', 'manager', 'staffbot', 'buyer', 'follow', 'stock', 'ship'];
export const inWindow = (t) => Boolean(t && t.lastIn && Date.now() - t.lastIn < DAY);

export async function sendText(to, text, by = 'bot') {
  const body = String(text || '').trim().slice(0, 4000);
  const r = await post(to, { type: 'text', text: { preview_url: true, body } });
  if (!r.ok) return r;
  const id = r.data.messages && r.data.messages[0] && r.data.messages[0].id;
  await addMessage(to, { id, dir: 'out', by, type: 'text', text: body, at: Date.now() });
  await redis(count('out').concat(BOTS.includes(by) ? count('bot') : []));
  return { ok: true, id };
}
// رسالة بزراير (لحد 3) — جوه نافذة الـ 24 ساعة بس. buttons = [[id, title]]
export async function sendButtons(to, text, buttons, by) {
  const r = await post(to, { type: 'interactive', interactive: { type: 'button', body: { text: String(text).slice(0, 1000) }, action: { buttons: buttons.slice(0, 3).map(([id, title]) => ({ type: 'reply', reply: { id, title: title.slice(0, 20) } })) } } });
  if (!r.ok) return r;
  const id = r.data.messages && r.data.messages[0] && r.data.messages[0].id;
  await addMessage(to, { id, dir: 'out', by, type: 'text', text: String(text).slice(0, 1000), buttons: buttons.map((x) => x[1]), at: Date.now() });
  await redis(count('out').concat(count('bot')));
  return { ok: true, id };
}
// 📷 صورة من اللوحة (data URL — بتتصغّر في المتصفح الأول)
export async function sendImage(to, dataUrl, caption, by) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl || ''); if (!m) return { ok: false, error: 'الصورة مش مظبوطة' };
  const buf = Buffer.from(m[2], 'base64'); if (buf.length > 3.2e6) return { ok: false, error: 'الصورة كبيرة' };
  // WebP عند واتساب للملصقات بس
  if (m[1] === 'image/webp') return { ok: false, error: 'ابعتها JPG أو PNG' };
  if (isFb(to)) { const text = String(caption || '').trim().slice(0, 1000), r = await fbImage(to, buf, m[1], text); if (!r.ok) return r; await addMessage(to, { id: r.id, dir: 'out', by, type: 'image', text, at: Date.now() }); await redis(count('out')); return r; }
  const form = new FormData(); form.append('messaging_product', 'whatsapp'); form.append('type', m[1]); form.append('file', new Blob([buf], { type: m[1] }), 'photo.' + (m[1] === 'image/png' ? 'png' : 'jpg'));
  let up; try { const r = await fetch(`${BASE()}/${VER()}/${phoneId()}/media`, { method: 'POST', headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN') }, body: form, signal: AbortSignal.timeout(25000) }); up = await r.json().catch(() => ({})); if (!r.ok || !up.id) return { ok: false, error: errText(up.error) }; } catch { return { ok: false, error: 'مشكلة في رفع الصورة لـ Meta' }; }
  const text = String(caption || '').trim().slice(0, 1000), r = await post(to, { type: 'image', image: { id: up.id, ...(text ? { caption: text } : {}) } });
  if (!r.ok) return r;
  const id = r.data.messages && r.data.messages[0] && r.data.messages[0].id;
  await addMessage(to, { id, dir: 'out', by, type: 'image', text, media: { id: String(up.id), mime: m[1] }, at: Date.now() });
  await redis(count('out'));
  return { ok: true, id };
}
// علامة «اتقرت» + «بيكتب…» وإحنا بنجهّز الرد
export const markTyping = (id, phone) => (isFb(phone) ? fbTyping(phone) : graph(phoneId() + '/messages', { method: 'POST', body: { messaging_product: 'whatsapp', status: 'read', message_id: id, typing_indicator: { type: 'text' } }, timeout: 4000 })).catch(() => {});
export async function fetchMedia(id, max = 3e6) {
  if (/^f[0-9a-f]{16}$/.test(id)) {
    const url = fbMediaUrl((await redis([['GET', 'wa:fbm:' + id]]))[0] || ''); if (!url) return { ok: false, error: 'الملف مش متاح' };
    const f = await fetch(url, { signal: AbortSignal.timeout(15000), redirect: 'error' }).catch(() => null); if (!f || !f.ok) return { ok: false, error: 'الملف مش متاح عند Meta (بيتمسح بعد فترة)' };
    if (Number(f.headers.get('content-length')) > max) return { ok: false, big: true, error: 'الملف كبير' };
    const buf = Buffer.from(await f.arrayBuffer()); return buf.length > max ? { ok: false, big: true, error: 'الملف كبير' } : { ok: true, mime: String(f.headers.get('content-type') || '').split(';')[0], data: buf.toString('base64') };
  }
  const r = await graph(`${id}?phone_number_id=${phoneId()}`);
  if (!r.ok) return r;
  const mime = String(r.data.mime_type || '').split(';')[0];
  if (Number(r.data.file_size) > max) return { ok: false, big: true, mime, error: 'الملف كبير' };
  const f = await fetch(r.data.url, { headers: { Authorization: 'Bearer ' + env('WHATSAPP_TOKEN') }, signal: AbortSignal.timeout(15000) });
  if (!f.ok) return { ok: false, error: 'الملف مش متاح عند Meta (بيتمسح بعد فترة)' };
  return { ok: true, mime, data: Buffer.from(await f.arrayBuffer()).toString('base64') };
}

/* ---------- القوالب (رسايل Meta لازم توافق عليها) ---------- */
export const TEMPLATES = {
  received: { name: 'fixit_order_received', label: '🛒 استلمنا طلبك', category: 'UTILITY',
    body: 'أهلاً {{1}} 👋\nاستلمنا طلبك رقم {{2}} من FixIt بإجمالي {{3}} جنيه.\nهنراجعه ونأكّده معاك في أقرب وقت.', ex: ['أحمد', 'ORD-335193', '4500'],
    url: ['تابع طلبك', SITE_URL + '/track.html?number='] },
  confirmed: { name: 'fixit_order_confirmed', label: '✅ طلبك اتأكد', category: 'UTILITY',
    body: 'أهلاً {{1}}، طلبك رقم {{2}} من FixIt اتأكد ✅\nبنجهّزه دلوقتي وهنبلّغك أول ما يخرج للشحن.', ex: ['أحمد', 'ORD-335193'], url: ['تابع طلبك', SITE_URL + '/track.html?number='] },
  shipped: { name: 'fixit_order_shipped', label: '🚚 طلبك اتشحن', category: 'UTILITY',
    body: 'أهلاً {{1}}، طلبك رقم {{2}} من FixIt خرج للشحن 🚚\nبيانات الشحنة: {{3}}\nخلي موبايلك قريب علشان المندوب يوصلك.', ex: ['أحمد', 'ORD-335193', 'بوسطة 12345678'], url: ['تابع طلبك', SITE_URL + '/track.html?number='] },
  delivered: { name: 'fixit_order_delivered', label: '📦 طلبك اتسلّم', category: 'UTILITY',
    body: 'أهلاً {{1}}، طلبك رقم {{2}} من FixIt اتسلّم 📦\nلو فيه أي مشكلة في القطعة رد علينا هنا وهنحلّها.', ex: ['أحمد', 'ORD-335193'] },
  cancelled: { name: 'fixit_order_cancelled', label: '❌ طلبك اتلغى', category: 'UTILITY',
    body: 'أهلاً {{1}}، طلبك رقم {{2}} من FixIt اتلغى.\nلو عندك أي استفسار رد علينا هنا.', ex: ['أحمد', 'ORD-335193'] },
  acc_received: { name: 'fixit_acc_order_received', label: '🧩 استلمنا طلب اكسسوار', category: 'UTILITY',
    body: 'أهلاً {{1}} 👋\nاستلمنا طلبك رقم {{2}} من FixIt — اكسسوار وكلبس.\nالقطعة: {{3}}\nالإجمالي: {{4}} جنيه\n{{5}}\nحوّل على انستاباي {{6}} وابعتلنا سكرين التحويل هنا، وأول ما نتأكد هنبدأ التجهيز.',
    ex: ['أحمد', 'ACC-573116', 'طبة إكصدام أمامي — البري فيس ليفت × 1', '475', 'شحن للقاهرة خلال ٣ أيام', 'fixit@instapay'] },
  review: { name: 'fixit_order_review', label: '⭐ قيّم طلبك (بعد التسليم بـ 3 أيام)', category: 'UTILITY',
    body: 'أهلاً {{1}}، نتمنى طلبك رقم {{2}} من FixIt يكون ركب تمام 🚗\nقولنا رأيك في القطع اللي استلمتها — دقيقة واحدة بس.', ex: ['أحمد', 'ORD-335193'], url: ['قيّم طلبك', SITE_URL + '/api/whatsapp?review='] },
  // 🧠 رسايل الفريق (أول رسالة لتاجر أو موظف لازم تبقى قالب متوافق عليه)
  t_rfq: { team: true, name: 'fixit_trader_price_request', label: '🏪 طلب سعر من تاجر', category: 'UTILITY',
    body: 'السلام عليكم {{1}}، مع حضرتك المشتريات في FixIt لقطع غيار BMW وMINI.\nمحتاجين سعر القطعة دي: {{2}}\nالعربية: {{3}}\nلو متوفرة ياريت تبعتلنا السعر وحالتها جديدة ولا مستعملة.', ex: ['أستاذ محمود', 'مساعد أمامي يمين (1)', 'BMW F30 2015'], qr: ['متوفرة', 'مش متوفرة'] },
  t_staff: { team: true, name: 'fixit_staff_stock_check', label: '👷 سؤال موظف عن قطعة', category: 'UTILITY',
    body: 'أهلاً {{1}}، فيه عميل بيسأل على قطعة مش ظاهرة على الموقع: {{2}}\nالعربية: {{3}}\nمتوفرة عندنا في الفرع؟', ex: ['مصطفى', 'مساعد أمامي يمين (1)', 'BMW F30 2015'], qr: ['متوفرة', 'مش متوفرة'] },
  t_remind: { team: true, name: 'fixit_request_reminder', label: '⏰ تذكير بطلب مستني رد', category: 'UTILITY',
    body: 'أهلاً {{1}}، لسه مستنيين رد حضرتك على القطعة دي: {{2}}\nالعربية: {{3}}\nمتوفرة ولا نقفل الطلب؟', ex: ['أستاذ محمود', 'مساعد أمامي يمين (1)', 'BMW F30 2015'], qr: ['متوفرة', 'مش متوفرة'] },
  t_approve: { team: true, name: 'fixit_price_approval', label: '👑 موافقة المالك على سعر', category: 'UTILITY',
    body: 'طلب قطعة رقم {{1}} مستني موافقتك.\nالقطعة: {{2}}\nأحسن تكلفة: {{3}}\nالسعر المقترح للعميل: {{4}} جنيه\nتوافق نبعته للعميل؟', ex: ['Q-1001', 'مساعد أمامي يمين — BMW F30', '1500 من محمود', '1800'], qr: ['موافق', 'ارفض'] },
  t_quote: { team: true, name: 'fixit_part_quote', label: '💰 سعر القطعة جاهز للعميل', category: 'UTILITY',
    body: 'أهلاً {{1}}، القطعة اللي طلبتها من FixIt متوفرة: {{2}}\nالسعر: {{3}} جنيه.\nرد علينا هنا لو تحب نحجزهالك.', ex: ['أحمد', 'مساعد أمامي يمين — BMW F30', '1800'] },
  t_restock: { team: true, name: 'fixit_back_in_stock', label: '🔔 القطعة وصلت', category: 'UTILITY',
    body: 'أهلاً {{1}}، القطعة اللي طلبت نبلّغك بيها وصلت FixIt: {{2}}\nالسعر: {{3}} جنيه.\nالكمية محدودة.', ex: ['أحمد', 'طرمبة مياه N20', '3200'], url: ['شوف القطعة', SITE_URL + '/p/'] },
  t_ship: { team: true, name: 'fixit_delivery_check', label: '🚚 طلبك وصل؟', category: 'UTILITY',
    body: 'أهلاً {{1}}، طلبك رقم {{2}} من FixIt خرج للشحن من كام يوم.\nوصلك ولا لسه؟', ex: ['أحمد', 'ORD-335193'], qr: ['وصل', 'لسه ماوصلش'] },
  t_report: { team: true, name: 'fixit_daily_report', label: '📊 تقرير المالك اليومي', category: 'UTILITY',
    body: 'تقرير FixIt ليوم {{1}}:\n{{2}}\nرد على الرسالة دي لو عايز تفاصيل.', ex: ['23 ديسمبر', '4 طلبات قطع • 2 اتسعّروا • 1 اتباع'] },
};
export const fill = (tpl, params) => tpl.body.replace(/\{\{(\d)\}\}/g, (_, i) => params[i - 1] ?? '');
export function templatePayload(ev) {
  const t = TEMPLATES[ev];
  const components = [{ type: 'BODY', text: t.body, example: { body_text: [t.ex] } }];
  if (t.url) components.push({ type: 'BUTTONS', buttons: [{ type: 'URL', text: t.url[0], url: t.url[1] + '{{1}}', example: [t.url[1] + 'ORD-335193'] }] });
  if (t.qr) components.push({ type: 'BUTTONS', buttons: t.qr.map((text) => ({ type: 'QUICK_REPLY', text })) });
  return { name: t.name, language: 'ar', category: t.category, components };
}
// حالة القوالب عند Meta: { fixit_order_received: { status, reason, category } }
export const templateStates = () => getKV('wa_templates', {});
// 📤 تقديم قالب جديد لميتا (مرة واحدة لكل قالب) — بياخد نص القالب من TEMPLATES
export async function createTemplate(ev) {
  const t = TEMPLATES[ev];
  if (!t) return { ok: false, error: 'قالب غير معروف' };
  const r = await graph(`${wabaId()}/message_templates`, { method: 'POST', body: templatePayload(ev) });
  if (!r.ok) return r;
  await refreshTemplates().catch(() => {});
  return { ok: true, id: r.data && r.data.id, status: r.data && r.data.status, name: t.name };
}
export async function refreshTemplates() {
  const r = await graph(`${wabaId()}/message_templates?fields=name,status,category,language,rejected_reason&limit=200`);
  if (!r.ok) return r;
  const names = new Set(Object.values(TEMPLATES).map((t) => t.name));
  const states = {};
  for (const x of r.data.data || []) if (names.has(x.name) && x.language === 'ar') states[x.name] = { status: x.status, category: x.category, reason: x.rejected_reason && x.rejected_reason !== 'NONE' ? x.rejected_reason : '' };
  await setKV('wa_templates', states);
  return { ok: true, states };
}

const reviewSig = (number) => {
  const secret = process.env.AUTH_SECRET || process.env.ADMIN_TOKEN || '';
  return secret ? crypto.createHmac('sha256', secret).update('review:' + String(number).toUpperCase()).digest('base64url').slice(0, 12) : '';
};
export function templateParams(ev, order) {
  const first = String((order.customer && order.customer.name) || '').trim().split(/\s+/)[0].slice(0, 30) || 'صديقنا';
  const p = [first, order.number];
  if (ev === 'acc_received') {
    const items = (order.items || []).map((i) => `${i.name}${i.variantAr ? ' — ' + i.variantAr : ''} × ${Number(i.qty) || 1}`).join(' + ').slice(0, 300) || 'قطعة اكسسوار';
    const gov = (order.customer && order.customer.governorate) || '';
    const del = order.fulfillment === 'shipping' ? `شحن${gov ? ' لـ' + gov : ''} خلال ٣ أيام` : 'استلام من فرع مدينة نصر خلال ٤٨ ساعة';
    const handle = (order.payTo && (order.payTo.handle || order.payTo.phone)) || 'حساب انستاباي بتاعنا';
    return [first, order.number, items, String(Math.round(Number(order.total) || 0)), del, handle];
  }
  if (ev === 'received') p.push(String(Math.round(Number(order.total) || 0)));
  if (ev === 'shipped') p.push([order.tracking && order.tracking.courier, order.tracking && order.tracking.code].filter(Boolean).join(' ').replace(/\s+/g, ' ') || 'المندوب هيكلمك قبل التوصيل');
  return p;
}
export async function sendTemplate(to, ev, order, by = 'auto') {
  const t = TEMPLATES[ev];
  const params = templateParams(ev, order);
  const components = [{ type: 'body', parameters: params.map((x) => ({ type: 'text', text: x })) }];
  if (t.url) components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: ev === 'review' ? `${order.number}.${reviewSig(order.number)}` : order.number }] });
  const r = await post(to, { type: 'template', template: { name: t.name, language: { code: 'ar' }, components } });
  const id = r.ok && r.data.messages && r.data.messages[0] && r.data.messages[0].id;
  const at = Date.now();
  const log = { id: id || '', to, ev, order: order.number, name: (order.customer && order.customer.name) || '', at, by, error: r.ok ? undefined : r.error };
  await redis([['LPUSH', 'wa:log', JSON.stringify(log)], ['LTRIM', 'wa:log', 0, 499], ...count(r.ok ? 'tpl' : 'failed')]);
  if (r.ok) await addMessage(to, { id, dir: 'out', by, type: 'template', text: fill(t, params), at }, { name: (await getThread(to))?.name || log.name });
  return r.ok ? { ok: true, id } : r;
}

// قالب من قوالب الفريق. payloads = اللي بيرجعلنا لما يدوس كل زرار
export async function sendTeamTemplate(to, key, params, payloads = [], by = 'manager', urlTail = '') {
  if (isFb(to)) return fbPost(to, { type: 'template' });
  const t = TEMPLATES[key];
  if (((await templateStates())[t.name] || {}).status !== 'APPROVED') return { ok: false, error: `رسالة «${t.label}» لسه Meta ماوافقتش عليها`, waiting: true };
  // Meta بترفض السطور الجديدة والمسافات الكتير جوه المتغيرات
  const clean = params.map((x) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 500) || '—');
  const components = [{ type: 'body', parameters: clean.map((text) => ({ type: 'text', text })) }, ...payloads.map((payload, i) => ({ type: 'button', sub_type: 'quick_reply', index: String(i), parameters: [{ type: 'payload', payload }] }))];
  if (t.url) components.push({ type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: urlTail }] });
  const r = await post(to, { type: 'template', template: { name: t.name, language: { code: 'ar' }, components } });
  if (!r.ok) { await redis(count('failed')); return r; }
  const id = r.data.messages && r.data.messages[0] && r.data.messages[0].id;
  await addMessage(to, { id, dir: 'out', by, type: 'template', text: fill(t, clean), buttons: t.qr, at: Date.now() });
  await redis(count('tpl'));
  return { ok: true, id };
}

// 🧾 مفيش رسالة بتضيع من غير أثر: اللي اتخطّى بيتسجّل بسببه، واللي فشل بيتبلّغ وبيتعاد
const RETRY = new Set([0, 1, 2, 4, 130429, 131000, 131016, 131048, 131056, 133004]); // مشاكل مؤقتة (شبكة، زحمة، عطل عند Meta)
const alertMiss = (order, ev, why) => pushAdmins({ kind: 'whatsapp', perm: 'orders', title: `⚠️ إشعار ${order.number} ماوصلش`, body: `${TEMPLATES[ev].label}: ${why}`, url: '/admin.html#whatsapp' }).catch(() => {});
async function missed(order, ev, to, code, why) {
  // نفس السبب لنفس الطلب بيتسجّل مرة
  if ((await redis([['SET', `wa:miss:${order.number}:${ev}:${code}`, 1, 'NX', 'EX', KEEP]]))[0] !== 'OK') return { skipped: code };
  await redis([['LPUSH', 'wa:log', JSON.stringify({ id: '', to, ev, order: order.number, name: (order.customer && order.customer.name) || '', at: Date.now(), by: 'auto', skipped: true, error: why })], ['LTRIM', 'wa:log', 0, 499], ...count('skipped')]);
  if (code !== 'optout') await alertMiss(order, ev, why);
  return { skipped: code };
}
export async function retryNotifications(getOrders) {
  const [flat] = await redis([['HGETALL', 'wa:retry']]), h = toObj(flat); let done = 0;
  for (const [k, raw] of Object.entries(h).slice(0, 10)) {
    const x = parse(raw) || {}, wait = [5, 20, 60][x.n] || 60; if (Date.now() - x.at < wait * 6e4) continue;
    const [no, ev] = k.split(':'), o = (await getOrders()).find((y) => y.number === no);
    // حالة قديمة مالهاش لازمة تتبعت (مثلاً «اتأكد» بعد ما اتسلّم)
    const stale = !o || (['confirmed', 'shipped', 'delivered', 'cancelled'].includes(ev) && o.status !== ev);
    await redis([['HDEL', 'wa:retry', k]]);
    if (stale) continue;
    const key = `wa:sent:${no}:${ev}`; if ((await redis([['SET', key, 1, 'NX', 'EX', KEEP]]))[0] !== 'OK') continue;
    const r = await sendTemplate(waPhone(o.customer.phone), ev, o, 'auto');
    if (r.ok) { done++; continue; }
    await redis([['DEL', key]]);
    if (x.n < 2 && RETRY.has(r.code ?? 0)) await redis([['HSET', 'wa:retry', k, JSON.stringify({ n: x.n + 1, at: Date.now() })]]);
  }
  return done;
}

// 📦 إشعار طلب أوتوماتيك — بيرجّع سبب لو مابعتش، وعمره ما بيوقّف الطلب نفسه
export async function notifyOrder(order, ev) {
  try {
    if (!waReady() || !TEMPLATES[ev]) return { skipped: 'off' };
    const s = await waSettings();
    if (!s.on || !s.events[ev]) return { skipped: 'off' };
    const to = waPhone(order.customer && order.customer.phone);
    if (!to) return missed(order, ev, '', 'phone', 'رقم العميل مش مظبوط');
    if (((await templateStates())[TEMPLATES[ev].name] || {}).status !== 'APPROVED') return missed(order, ev, to, 'template', 'الرسالة لسه Meta ماوافقتش عليها');
    const t = await getThread(to);
    if (t && t.optOut) return missed(order, ev, to, 'optout', 'العميل موقّف الإشعارات');
    // مرة واحدة لكل حالة في كل طلب (حتى لو الموظف غيّر الحالة ورجّعها)
    const key = `wa:sent:${order.number}:${ev}`;
    if ((await redis([['SET', key, 1, 'NX', 'EX', KEEP]]))[0] !== 'OK') return { skipped: 'dup' };
    const r = await sendTemplate(to, ev, order);
    if (!r.ok) { await redis([['DEL', key]]); if (order.status !== 'cancelled' && RETRY.has(r.code ?? 0)) await redis([['HSET', 'wa:retry', `${order.number}:${ev}`, JSON.stringify({ n: 0, at: Date.now() })]]); await alertMiss(order, ev, r.error); }
    return r;
  } catch (e) { console.warn('[wa] notify', e.message); return { ok: false, error: e.message }; }
}
export async function getLog(n = 200) {
  const list = ((await redis([['LRANGE', 'wa:log', 0, n - 1]]))[0] || []).map(parse).filter(Boolean).map((m) => ({ ...m, dir: 'out' }));
  return (await withStatus(list)).map((m) => (m.skipped ? { ...m, status: 'skipped' } : m));
}
export async function getStats(days = 30) {
  const ds = Array.from({ length: days }, (_, i) => cairoDay(Date.now() - (days - 1 - i) * DAY));
  const rs = await redis(ds.map((d) => ['HGETALL', 'wa:d:' + d]));
  return ds.map((d, i) => { const h = toObj(rs[i]); return { day: d, ...Object.fromEntries(['in', 'out', 'bot', 'tpl', 'delivered', 'read', 'failed', 'skipped', 'frSum', 'frN'].map((k) => [k, Number(h[k]) || 0])) }; });
}

/* ---------- الـ Webhook ---------- */
export function validSignature(raw, header) {
  if (!String(header || '').startsWith('sha256=')) return false;
  const b = Buffer.from(String(header).slice(7));
  return [env('WHATSAPP_APP_SECRET'), env('MESSENGER_APP_SECRET')].filter(Boolean).some((secret) => { const a = Buffer.from(crypto.createHmac('sha256', secret).update(raw).digest('hex')); return a.length === b.length && crypto.timingSafeEqual(a, b); });
}
export function validVerifyToken(t) {
  const a = Buffer.from(env('WHATSAPP_VERIFY_TOKEN')), b = Buffer.from(String(t || ''));
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}
export async function saveStatus(st) {
  if (!st || !st.id || !['delivered', 'read', 'failed'].includes(st.status)) return;
  if (st.status === 'read') await saveStatus({ id: st.id, status: 'delivered' }); // اتقرت = وصلت، حتى لو إشعار الوصول ماجاش
  const val = st.status === 'failed' ? errText((st.errors || [])[0]) : 1;
  const [fresh] = await redis([['HSETNX', 'wa:s:' + st.id, st.status, val], ['EXPIRE', 'wa:s:' + st.id, KEEP]]);
  if (Number(fresh) === 1) await redis(count(st.status)); // Meta ممكن تبعت نفس الحالة مرتين
}
export function readInbound(m) {
  const type = m.type || 'unknown';
  const media = m[type] && m[type].id ? { id: String(m[type].id), mime: m[type].mime_type || '', name: m[type].filename || '' } : undefined;
  let text = '';
  if (type === 'text') text = (m.text && m.text.body) || '';
  else if (type === 'button') text = (m.button && m.button.text) || '';
  else if (type === 'interactive') { const i = m.interactive || {}; text = (i.button_reply && i.button_reply.title) || (i.list_reply && i.list_reply.title) || ''; }
  else if (type === 'location' && m.location) text = `📍 https://maps.google.com/?q=${Number(m.location.latitude)},${Number(m.location.longitude)}`;
  else if (m[type] && m[type].caption) text = m[type].caption;
  const payload = (m.button && m.button.payload) || (m.interactive && m.interactive.button_reply && m.interactive.button_reply.id) || undefined;
  return { id: m.id, dir: 'in', type, text: String(text).slice(0, 4000), media, payload: payload && String(payload).slice(0, 100), ctx: (m.context && m.context.id) || undefined, at: (Number(m.timestamp) || 0) * 1000 || Date.now() };
}
// موظف (أو تطبيق تاني) رد من صفحة فيسبوك نفسها: نسجّل الرد والبوت يسكت في المحادثة دي
export async function saveEcho(x) {
  if ((await redis([['SET', 'wa:seen:' + x.id, 1, 'NX', 'EX', 7 * 86400]]))[0] !== 'OK') return;
  await addMessage(x.phone, { id: x.id, dir: 'out', by: 'من فيسبوك', type: 'text', text: x.text, at: x.at }, { humanAt: Date.now(), needs: false });
}
export async function saveInbound(m, name) {
  const phone = isFb(m.from) ? m.from : String(m.from || '').replace(/\D/g, '');
  if (!phone || !m.id) return null;
  // Meta بتعيد نفس الرسالة لو اتأخرنا — مانسجّلهاش مرتين
  if ((await redis([['SET', 'wa:seen:' + m.id, 1, 'NX', 'EX', 7 * 86400]]))[0] !== 'OK') return null;
  try {
    const msg = readInbound(m);
    const word = msg.text.trim().toLowerCase().replace(/[أإ]/g, 'ا');
    const patch = { lastIn: msg.at }, old = await getThread(phone);
    // كلمنا كام مرة: كل محادثة جديدة بعد سكوت 12 ساعة
    if (!old || !old.lastIn || msg.at - old.lastIn > 12 * 36e5) patch.talks = ((old && old.talks) || (old ? 1 : 0)) + 1;
    // 📣 جاي من إعلان «ابعت رسالة»: Meta بتبعت بيانات الإعلان مع أول رسالة — بنحفظ أول وآخر إعلان
    if (m.referral && (m.referral.source_id || m.referral.source_url)) {
      const ad = { type: m.referral.source_type === 'post' ? 'post' : 'ad', id: String(m.referral.source_id || '').slice(0, 40), title: String(m.referral.headline || m.referral.body || '').replace(/\s+/g, ' ').slice(0, 80), at: msg.at };
      if (!(old && old.ad)) patch.ad = ad; patch.lastAd = ad;
    }
    if (m._url) await redis([['SET', 'wa:fbm:' + mediaKey(m._url), m._url, 'EX', 30 * 86400]]);
    if (isFb(phone)) {
      if (!name && !(old && old.name)) name = await fbName(phone.slice(2));
      const tel = (msg.text.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[\s-]/g, '').match(/(?:^|\D)(?:\+?2)?(01[0125]\d{8})(?!\d)/) || [])[1]; if (tel) patch.tel = tel; // كتب رقمه بنفسه
    }
    if (name) patch.name = String(name).slice(0, 60);
    if (['ايقاف', 'stop', 'unsubscribe', 'الغاء الاشتراك'].includes(word)) patch.optOut = true;
    if (['تشغيل', 'start'].includes(word)) patch.optOut = false;
    const thread = await addMessage(phone, msg, patch);
    await redis([['HINCRBY', 'wa:unread', phone, 1], ...count('in')]);
    return { phone, msg, thread, optWord: 'optOut' in patch };
  } catch (e) { await redis([['DEL', 'wa:seen:' + m.id]]).catch(() => {}); throw e; }
}
