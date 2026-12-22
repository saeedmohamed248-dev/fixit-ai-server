// 💬 لوحة واتساب في الأدمن
// GET  ?view=overview | threads | thread&phone= | log | badge   ·  ?media=ID  (صلاحية whatsapp)
// GET  ?review=ORD-123.KEY → تحويل لصفحة التقييم (زرار رسالة التقييم)
// POST {action: reply | bot | done | template}                   (صلاحية whatsapp)
// POST {action: settings | submitTemplates | refreshTemplates | connect | register | test} (المالك بس)
import { getOrders, getSettings, logActivity } from '../db.js';
import { aiEnabled } from '../ai.js';
import { cors, requireAdmin } from '../util.js';
import {
  waConfig, waReady, waSettings, saveWaSettings, waPhone, localPhone, graph, phoneId, wabaId, getThread, patchThread, listThreads, getMessages, withStatus,
  sendText, sendTemplate, inWindow, TEMPLATES, templatePayload, templateStates, refreshTemplates, getLog, getStats, redis, SITE_URL, fill,
} from '../whatsapp.js';

const MEDIA_OK = /^(image\/(jpeg|png|webp)|audio\/|video\/mp4|application\/pdf)/;

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const q = req.query || {}, b = req.body || {};
    if (req.method === 'GET' && q.review) {
      const m = /^(ORD-\d{1,12})\.([\w-]{12})$/.exec(String(q.review));
      res.setHeader('Location', m ? `/review.html?o=${m[1]}&k=${m[2]}` : '/');
      return res.status(302).end();
    }
    if (!requireAdmin(req, res, 'whatsapp')) return;
    res.setHeader('Cache-Control', 'no-store');
    const who = req.adminWho;

    if (req.method === 'GET') {
      if (q.media) {
        if (!/^\d{5,30}$/.test(String(q.media))) return res.status(400).json({ error: 'ملف غير صالح' });
        const r = await graph(`${q.media}?phone_number_id=${phoneId()}`);
        if (!r.ok) return res.status(502).json({ error: r.error });
        const mime = String(r.data.mime_type || '').split(';')[0];
        if (!MEDIA_OK.test(mime)) return res.status(415).json({ error: 'نوع الملف ده مش بيتعرض هنا' });
        if (Number(r.data.file_size) > 3e6) return res.status(413).json({ error: 'الملف أكبر من 3 ميجا — مش بيتعرض هنا' });
        const f = await fetch(r.data.url, { headers: { Authorization: 'Bearer ' + process.env.WHATSAPP_TOKEN }, signal: AbortSignal.timeout(15000) });
        if (!f.ok) return res.status(502).json({ error: 'الملف مش متاح عند Meta (بيتمسح بعد فترة)' });
        return res.status(200).json({ mime, data: Buffer.from(await f.arrayBuffer()).toString('base64') });
      }
      if (q.view === 'badge') {
        const list = await listThreads();
        return res.status(200).json({ unread: list.filter((t) => t.unread || t.needs).length });
      }
      if (q.view === 'threads') return res.status(200).json(await listThreads());
      if (q.view === 'log') return res.status(200).json((await getLog()).map((x) => ({ ...x, label: (TEMPLATES[x.ev] || {}).label || x.ev })));
      if (q.view === 'thread') {
        const phone = waPhone(q.phone);
        const thread = phone && await getThread(phone);
        if (!thread) return res.status(404).json({ error: 'المحادثة مش موجودة' });
        const messages = await withStatus(await getMessages(phone, 150));
        if (q.read) await redis([['HDEL', 'wa:unread', phone]]);
        const orders = (await getOrders()).filter((o) => waPhone(o.customer && o.customer.phone) === phone).slice(0, 5).map((o) => ({ number: o.number, status: o.status, total: o.total, createdAt: o.createdAt }));
        return res.status(200).json({ thread: { ...thread, window: inWindow(thread) }, messages, orders });
      }
      // نظرة عامة
      const [settings, states, stats, threads, store] = [await waSettings(), await templateStates(), await getStats(30), await listThreads(), await getSettings()];
      let phone = null;
      if (waReady()) {
        const r = await graph(`${phoneId()}?fields=display_phone_number,verified_name,quality_rating,code_verification_status,status`);
        phone = r.ok ? r.data : { error: r.error };
      }
      return res.status(200).json({
        config: waConfig(), ready: waReady(), ai: aiEnabled(), owner: who.owner, settings, stats, phone, webhook: SITE_URL + '/api/whatsapp-webhook', storeNumber: store.whatsapp || '201125157767',
        waiting: threads.filter((t) => t.needs || t.unread).length,
        templates: Object.entries(TEMPLATES).map(([ev, t]) => ({ ev, label: t.label, text: fill(t, t.ex), button: t.url && t.url[0], ...(states[t.name] || { status: 'NONE' }) })),
      });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const phone = waPhone(b.phone);

    if (b.action === 'reply') {
      const t = phone && await getThread(phone);
      if (!t) return res.status(404).json({ error: 'المحادثة مش موجودة' });
      if (!String(b.text || '').trim()) return res.status(400).json({ error: 'اكتب الرد الأول' });
      if (!inWindow(t)) return res.status(409).json({ error: 'عدّى 24 ساعة على آخر رسالة من العميل — واتساب مابيسمحش برد عادي لحد ما يكتبلك تاني' });
      // البوت بيسكت الأول علشان مايردش مع الموظف في نفس اللحظة
      await patchThread(phone, { humanAt: Date.now(), needs: false });
      const r = await sendText(phone, b.text, who.name);
      if (!r.ok) return res.status(502).json({ error: r.error });
      await redis([['HDEL', 'wa:unread', phone]]);
      return res.status(200).json({ ok: true });
    }
    if (b.action === 'bot') { // تشغيل/إيقاف البوت في محادثة واحدة
      if (!phone || !(await getThread(phone))) return res.status(404).json({ error: 'المحادثة مش موجودة' });
      return res.status(200).json(await patchThread(phone, b.on === true ? { botOff: false, humanAt: 0, needs: false } : { botOff: true }));
    }
    if (b.action === 'done') {
      if (!phone || !(await getThread(phone))) return res.status(404).json({ error: 'المحادثة مش موجودة' });
      await redis([['HDEL', 'wa:unread', phone]]);
      return res.status(200).json(await patchThread(phone, { needs: false }));
    }
    if (b.action === 'template') { // إعادة إرسال إشعار لطلب بإيد الموظف
      const o = (await getOrders()).find((x) => x.number === String(b.order || ''));
      if (!o || !TEMPLATES[b.ev]) return res.status(404).json({ error: 'الطلب مش موجود' });
      const to = waPhone(o.customer && o.customer.phone);
      if (!to) return res.status(400).json({ error: 'رقم العميل مش مظبوط' });
      if (((await getThread(to)) || {}).optOut) return res.status(409).json({ error: 'العميل طلب إيقاف الإشعارات' });
      const r = await sendTemplate(to, b.ev, o, who.name);
      return r.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: r.error });
    }

    if (!who.owner) return res.status(403).json({ error: 'الإعدادات والربط للمالك بس' });
    if (b.action === 'settings') {
      const before = await waSettings();
      const s = await saveWaSettings(b);
      if (before.on !== s.on) await logActivity('settings', s.on ? '💬 تشغيل إشعارات واتساب' : '💬 إيقاف إشعارات واتساب', who.name);
      if (before.bot !== s.bot) await logActivity('settings', s.bot ? '🤖 تشغيل بوت واتساب' : '🤖 إيقاف بوت واتساب', who.name);
      return res.status(200).json(s);
    }
    if (b.action === 'test') {
      if (!waReady()) return res.status(503).json({ error: 'حط مفاتيح واتساب في Vercel الأول' });
      if (!phone) return res.status(400).json({ error: 'اكتب رقم موبايل صحيح' });
      const r = await sendTemplate(phone, 'received', { number: 'ORD-000000', total: 100, customer: { name: 'تجربة' } }, 'تجربة');
      return r.ok ? res.status(200).json({ ok: true, to: localPhone(phone) }) : res.status(502).json({ error: r.error });
    }
    if (b.action === 'register') {
      if (!waReady()) return res.status(503).json({ error: 'حط مفاتيح واتساب في Vercel الأول' });
      if (!/^\d{6}$/.test(String(b.pin || ''))) return res.status(400).json({ error: 'الرقم السري 6 أرقام' });
      const r = await graph(phoneId() + '/register', { method: 'POST', body: { messaging_product: 'whatsapp', pin: String(b.pin) }, timeout: 20000 });
      if (!r.ok) return res.status(502).json({ error: r.error });
      await logActivity('settings', '💬 تفعيل رقم واتساب على الـ API', who.name);
      return res.status(200).json({ ok: true });
    }
    if (!waReady() || !wabaId()) return res.status(503).json({ error: 'محتاج WHATSAPP_TOKEN و WHATSAPP_WABA_ID في Vercel الأول' });
    if (b.action === 'connect') {
      const r = await graph(wabaId() + '/subscribed_apps', { method: 'POST' });
      return r.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: r.error });
    }
    if (b.action === 'refreshTemplates') {
      const r = await refreshTemplates();
      return r.ok ? res.status(200).json(r) : res.status(502).json({ error: r.error });
    }
    if (b.action === 'submitTemplates') {
      const cur = await refreshTemplates();
      if (!cur.ok) return res.status(502).json({ error: cur.error });
      const todo = Object.keys(TEMPLATES).filter((ev) => !cur.states[TEMPLATES[ev].name]);
      const out = await Promise.all(todo.map(async (ev) => ({ label: TEMPLATES[ev].label, ...(await graph(wabaId() + '/message_templates', { method: 'POST', body: templatePayload(ev), timeout: 20000 })) })));
      await refreshTemplates();
      const failed = out.filter((x) => !x.ok);
      await logActivity('settings', `💬 تقديم ${out.length - failed.length} رسالة واتساب لموافقة Meta`, who.name);
      return res.status(200).json({ sent: out.length - failed.length, failed: failed.map((x) => `${x.label}: ${x.error}`) });
    }
    return res.status(400).json({ error: 'طلب غير معروف' });
  } catch (error) {
    console.error('[whatsapp]', error);
    return res.status(500).json({ error: error.message });
  }
}
