// 📥 استقبال رسايل واتساب من Meta — https://www.fixitauto.parts/api/whatsapp-webhook
// ملف لوحده (مش في الـ catch-all) لأن التوقيع بيتحسب على النص الخام للطلب قبل ما يتحوّل JSON.
import { readFb, pageId } from './_lib/messenger.js';
import { phoneId, saveInbound, saveEcho, saveStatus, sendText, validSignature, validVerifyToken } from './_lib/whatsapp.js';
import { getKV, setKV } from './_lib/db.js';
import { botReply } from './_lib/wabot.js';

export async function GET(request) {
  const q = new URL(request.url).searchParams;
  if (q.get('hub.mode') === 'subscribe' && validVerifyToken(q.get('hub.verify_token'))) {
    return new Response(q.get('hub.challenge') || '', { status: 200, headers: { 'Content-Type': 'text/plain' } });
  }
  return new Response('forbidden', { status: 403 });
}

export async function POST(request) {
  const raw = Buffer.from(await request.arrayBuffer());
  if (!validSignature(raw, request.headers.get('x-hub-signature-256'))) return new Response('bad signature', { status: 401 });
  let body;
  try { body = JSON.parse(raw.toString('utf8')); } catch { return new Response('bad json', { status: 400 }); }

  const fresh = [];
  try {
    // 💬 ماسنجر: نفس الرابط، والنوع page
    if (body.object === 'page') for (const entry of body.entry || []) {
      if (String(entry.id) !== pageId()) continue;
      for (const e of entry.messaging || []) {
        const m = readFb(e); if (!m) continue;
        if (m.echo) { await saveEcho(m); continue; }
        const got = await saveInbound(m); if (got) fresh.push(got);
      }
    }
    else for (const entry of body.entry || []) for (const ch of entry.changes || []) {
      const v = ch.value || {};
      // ✅ Meta وافقت/رفضت قالب
      if (ch.field === 'message_template_status_update' && v.message_template_name) {
        if (String(v.message_template_language || 'ar') !== 'ar') continue;
        const st = await getKV('wa_templates', {});
        st[v.message_template_name] = { ...(st[v.message_template_name] || {}), status: v.event, reason: v.reason && v.reason !== 'NONE' ? v.reason : '' };
        await setKV('wa_templates', st);
        continue;
      }
      if (ch.field !== 'messages' || String((v.metadata || {}).phone_number_id) !== phoneId()) continue;
      for (const s of v.statuses || []) await saveStatus(s);
      for (const m of v.messages || []) {
        if (['reaction', 'system', 'unsupported'].includes(m.type)) continue;
        const c = (v.contacts || []).find((x) => x.wa_id === m.from);
        const got = await saveInbound(m, c && c.profile && c.profile.name);
        if (got) fresh.push(got);
      }
    }
  } catch (e) {
    console.error('[wa webhook]', e.message);
    return new Response('retry', { status: 500 }); // Meta هتبعتها تاني
  }
  await Promise.all(fresh.map(async (x) => {
    try {
      if (x.optWord) return void (await sendText(x.phone, x.thread.optOut ? 'تمام، مش هنبعتلك إشعارات تاني. لو حبيت ترجّعها ابعت «تشغيل».' : 'تمام ✅ إشعارات طلباتك رجعت تشتغل.', 'bot'));
      if (x.msg.type === 'button' && !x.msg.payload && !x.msg.text) return;
      await botReply(x);
    } catch (e) { console.error('[wabot]', e.message); }
  }));
  return new Response('ok', { status: 200 });
}
