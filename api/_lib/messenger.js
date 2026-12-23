// 💬 ماسنجر صفحة فيكست — نفس البوتات والمحادثات واللوحة بتاعة واتساب
//   العميل هنا رقمه «fb» + المعرّف بتاعه عند الصفحة (PSID)، مش رقم موبايل. فمابنقولش تفاصيل طلبات غير لما نتأكد منه.
//   مفيش قوالب: الرد جوه 24 ساعة من آخر رسالة بس.
//   المفاتيح في Vercel: MESSENGER_PAGE_ID · MESSENGER_PAGE_TOKEN (وMESSENGER_APP_SECRET لو تطبيق Meta غير بتاع واتساب)
import crypto from 'crypto';

const env = (k) => String(process.env[k] || '').trim();
export const FB = /^fb\d{5,20}$/;
export const isFb = (p) => FB.test(String(p || ''));
export const pageId = () => env('MESSENGER_PAGE_ID');
export const fbReady = () => Boolean(pageId() && env('MESSENGER_PAGE_TOKEN'));
const BASE = () => `${env('WHATSAPP_GRAPH_BASE') || 'https://graph.facebook.com'}/${env('WHATSAPP_API_VERSION') || 'v23.0'}`;
const ERR = { 190: 'توكن الصفحة غلط أو انتهى — اعمل واحد جديد وحطه في Vercel', 10: 'عدّى 24 ساعة على آخر رسالة من العميل، أو التوكن مالوش صلاحية pages_messaging', 200: 'التوكن مالوش صلاحية على رسايل الصفحة', 551: 'العميل مش متاح دلوقتي على ماسنجر', 613: 'رسايل كتير في وقت قصير — استنى شوية' };
export async function fb(path, { method = 'GET', body, form, timeout = 9000 } = {}) {
  if (!fbReady()) return { ok: false, error: 'ماسنجر لسه مش مربوط' };
  try {
    const r = await fetch(`${BASE()}/${path}`, { method, headers: { Authorization: 'Bearer ' + env('MESSENGER_PAGE_TOKEN'), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: form || (body ? JSON.stringify(body) : undefined), signal: AbortSignal.timeout(timeout) });
    const data = await r.json().catch(() => ({})), e = data.error;
    if (!r.ok || e) { console.warn('[fb]', r.status, e && e.code, e && e.message); return { ok: false, code: e && e.code, error: (e && (ERR[e.code] || String(e.message || '').slice(0, 200))) || 'خطأ من Meta' }; }
    return { ok: true, data };
  } catch (e) { return { ok: false, error: e.name === 'TimeoutError' ? 'Meta اتأخرت في الرد' : 'مشكلة في الاتصال بـ Meta' }; }
}
// metadata بترجعلنا في الصدى، فنعرف إن الرسالة بتاعتنا مش بتاعة موظف
const OURS = 'fixit-bot';
const send = async (to, message) => { const r = await fb(pageId() + '/messages', { method: 'POST', body: { recipient: { id: to.slice(2) }, messaging_type: 'RESPONSE', message: { ...message, metadata: OURS } } }); return r.ok ? { ok: true, data: { messages: [{ id: r.data.message_id }] } } : r; };
// نفس شكل رسايل واتساب → شكل ماسنجر
export async function fbPost(to, p) {
  if (p.type === 'text') { // حد ماسنجر 2000 حرف
    const parts = String(p.text.body).match(/[\s\S]{1,1900}(?=\n|$)|[\s\S]{1,1900}/g) || ['']; let r;
    for (const text of parts.map((x) => x.trim()).filter(Boolean)) { r = await send(to, { text }); if (!r.ok) return r; }
    return r || { ok: false, error: 'رسالة فاضية' };
  }
  if (p.type === 'interactive') return send(to, { attachment: { type: 'template', payload: { template_type: 'button', text: p.interactive.body.text.slice(0, 640), buttons: p.interactive.action.buttons.map((b) => ({ type: 'postback', title: b.reply.title.slice(0, 20), payload: b.reply.id })) } } });
  return { ok: false, error: 'عدّى 24 ساعة على آخر رسالة من العميل على ماسنجر — كلّمه على موبايله' }; // مفيش قوالب هنا
}
export async function fbImage(to, buf, mime, caption) {
  const form = new FormData(); form.append('recipient', JSON.stringify({ id: to.slice(2) })); form.append('messaging_type', 'RESPONSE'); form.append('message', JSON.stringify({ attachment: { type: 'image', payload: { is_reusable: false } }, metadata: OURS })); form.append('filedata', new Blob([buf], { type: mime }), 'photo.' + (mime === 'image/png' ? 'png' : 'jpg'));
  const r = await fb(pageId() + '/messages', { method: 'POST', form, timeout: 25000 }); if (!r.ok) return r;
  if (caption) await send(to, { text: caption });
  return { ok: true, id: r.data.message_id };
}
export const fbTyping = (to) => fb(pageId() + '/messages', { method: 'POST', body: { recipient: { id: to.slice(2) }, sender_action: 'typing_on' }, timeout: 4000 });
export async function fbName(psid) { const r = await fb(`${psid}?fields=first_name,last_name`, { timeout: 4000 }); return r.ok ? [r.data.first_name, r.data.last_name].filter(Boolean).join(' ').slice(0, 60) : ''; }
export const FIELDS = 'messages,messaging_postbacks,messaging_referrals,message_echoes';
export const fbSubscribe = () => fb(`${pageId()}/subscribed_apps?subscribed_fields=${FIELDS}`, { method: 'POST' });
export async function fbStatus() {
  if (!fbReady()) return { ready: false, pageId: Boolean(pageId()), token: Boolean(env('MESSENGER_PAGE_TOKEN')) };
  const [p, a] = await Promise.all([fb(pageId() + '?fields=name'), fb(pageId() + '/subscribed_apps')]);
  const apps = a.ok ? a.data.data || [] : [];
  return { ready: true, ok: p.ok, error: p.error || '', name: p.ok ? p.data.name : '', subscribed: apps.some((x) => FIELDS.split(',').every((f) => (x.subscribed_fields || []).includes(f))), apps: apps.length };
}
// 📎 لينكات الملفات من فيسبوك نفسه بس (مانفتحش أي لينك غريب من السيرفر)
export const fbMediaUrl = (u) => { try { const x = new URL(u); return x.protocol === 'https:' && /(^|\.)(fbcdn\.net|fbsbx\.com)$/.test(x.hostname) ? x.href : ''; } catch { return ''; } };
export const mediaKey = (url) => 'f' + crypto.createHash('sha256').update(url).digest('hex').slice(0, 16);

const TYPE = { image: ['image', 'image/jpeg'], audio: ['audio', 'audio/mp4'], video: ['video', 'video/mp4'], file: ['document', 'application/octet-stream'] };
// حدث ماسنجر → رسالة بشكل واتساب. echo = رسالة طلعت من الصفحة
export function readFb(e) {
  const m = e.message || {}, pb = e.postback, ref = e.referral || (pb && pb.referral) || m.referral, at = String(Math.floor((Number(e.timestamp) || Date.now()) / 1000));
  if (m.is_echo) return m.metadata === OURS || !(e.recipient && e.recipient.id) ? null : { echo: true, phone: 'fb' + e.recipient.id, id: m.mid, text: String(m.text || '').slice(0, 4000), at: Number(at) * 1000 };
  const psid = e.sender && e.sender.id; if (!/^\d{5,20}$/.test(String(psid || '')) || String(psid) === pageId()) return null;
  const base = { from: 'fb' + psid, timestamp: at, ...(ref ? { referral: { source_type: ref.source === 'ADS' || ref.ad_id ? 'ad' : 'post', source_id: String(ref.ad_id || ref.ref || 'm.me'), headline: (ref.ads_context_data && ref.ads_context_data.ad_title) || ref.ref || '' } } : {}) };
  if (pb) return { ...base, id: pb.mid || `pb${psid}-${e.timestamp}`, type: 'button', button: { text: pb.title || 'ابدأ', payload: pb.payload } };
  if (!m.mid) return null;
  if (m.quick_reply) return { ...base, id: m.mid, type: 'button', button: { text: m.text || '', payload: m.quick_reply.payload } };
  const a = (m.attachments || []).find((x) => TYPE[x.type] && x.payload && fbMediaUrl(x.payload.url)), sticker = a && a.payload.sticker_id;
  if (sticker) return { ...base, id: m.mid, type: 'text', text: { body: '👍' } };
  if (a) { const [type, mime] = TYPE[a.type], url = fbMediaUrl(a.payload.url); return { ...base, id: m.mid, type, [type]: { id: mediaKey(url), mime_type: mime, caption: m.text || '' }, _url: url }; }
  return m.text ? { ...base, id: m.mid, type: 'text', text: { body: m.text } } : null;
}
