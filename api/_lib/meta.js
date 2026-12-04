// 📣 Meta Conversions API — بنبعت «اشترى» من السيرفر كمان (مش من المتصفح بس)
// علشان الإعلانات تشوف المشتريات اللي البيكسل بيفوّتها (آيفون، مانع إعلانات...)
// المتغيرات: META_CAPI_TOKEN في Vercel + رقم البيكسل من الإعدادات (metaPixel)
// الحدث بيتبعت بنفس event_id اللي البيكسل بيبعته (رقم الطلب) → فيسبوك بيحسبه مرة واحدة
import crypto from 'crypto';

const sha = (v) => (v ? crypto.createHash('sha256').update(String(v).trim().toLowerCase()).digest('hex') : undefined);
const egPhone = (p) => { const d = String(p || '').replace(/\D/g, ''); return d.startsWith('20') ? d : d.startsWith('0') ? '2' + d : d ? '20' + d : ''; };

export function capiEnabled(pixel) { return Boolean(process.env.META_CAPI_TOKEN && pixel); }

export async function sendCapi(pixel, { name, eventId, url, value, currency = 'EGP', contents, customer = {}, req, fbp, fbc }) {
  if (!capiEnabled(pixel)) return { skipped: true };
  const [fn, ...rest] = String(customer.name || '').trim().split(/\s+/);
  const user_data = {
    ph: customer.phone ? [sha(egPhone(customer.phone))] : undefined,
    em: customer.email ? [sha(customer.email)] : undefined,
    fn: fn ? [sha(fn)] : undefined,
    ln: rest.length ? [sha(rest.join(' '))] : undefined,
    ct: customer.city ? [sha(String(customer.city).replace(/\s+/g, ''))] : undefined,
    country: [sha('eg')],
    external_id: customer.userId ? [sha(customer.userId)] : undefined,
    client_ip_address: req ? String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || undefined : undefined,
    client_user_agent: req ? req.headers['user-agent'] : undefined,
    fbp: fbp || undefined, fbc: fbc || undefined,
  };
  Object.keys(user_data).forEach((k) => user_data[k] === undefined && delete user_data[k]);
  const event = {
    event_name: name, event_time: Math.floor(Date.now() / 1000), event_id: eventId, action_source: 'website', event_source_url: url,
    user_data,
    custom_data: { value: Number(value) || 0, currency, contents, content_type: 'product', num_items: (contents || []).reduce((s, c) => s + (c.quantity || 1), 0) },
  };
  try {
    const r = await fetch(`https://graph.facebook.com/v19.0/${encodeURIComponent(pixel)}/events?access_token=${encodeURIComponent(process.env.META_CAPI_TOKEN)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: [event], ...(process.env.META_TEST_CODE ? { test_event_code: process.env.META_TEST_CODE } : {}) }),
      signal: AbortSignal.timeout(5000),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) console.warn('CAPI error', r.status, JSON.stringify(d).slice(0, 300));
    return { ok: r.ok, received: d.events_received };
  } catch (e) {
    console.warn('CAPI failed', e.message);
    return { ok: false };
  }
}
