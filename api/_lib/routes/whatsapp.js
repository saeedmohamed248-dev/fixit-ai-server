// 💬 لوحة واتساب في الأدمن
// GET  ?view=overview | threads | thread&phone= | log | badge   ·  ?media=ID  (صلاحية whatsapp)
// GET  ?review=ORD-123.KEY → تحويل لصفحة التقييم (زرار رسالة التقييم)
// POST {action: reply | bot | done | template}                   (صلاحية whatsapp)
// POST {action: settings | submitTemplates | refreshTemplates | connect | register | test} (المالك بس)
import { getOrders, getSettings, logActivity } from '../db.js';
import { aiEnabled } from '../ai.js';
import { cors, requireAdmin, rateLimit } from '../util.js';
import {
  waConfig, waReady, chatReady, waSettings, saveWaSettings, waPhone, localPhone, graph, phoneId, wabaId, getThread, patchThread, listThreads, getMessages, withStatus,
  sendText, sendTemplate, inWindow, TEMPLATES, createTemplate, templatePayload, templateStates, refreshTemplates, getLog, getStats, redis, SITE_URL, fill, fetchMedia, sendImage,
} from '../whatsapp.js';
import { STAGES, ROLES, listCases, getCase, getAsks, teamLog, listContacts, saveContact, deleteContact, createCase, manage, approve, closeCase, orderFromCase, withCase, tick, background, latin, customerPrice, reportText } from '../wateam.js';
import { account, addExpense, deleteExpense, getExpenses, getIncidents, getReviews, reviewDay, waitingList, checkHealth } from '../waoffice.js';
import { askManager, runAction, managerHistory, saveTurn } from '../wamanager.js';
import { CAN } from '../wastore.js';
import { fbStatus, fbSubscribe } from '../messenger.js';
import { think, WHY } from '../brain.js';
import { aiUsage, getLearning, getWords, applyWords, decideLearning, forgetWord } from '../walearn.js';
import { getLessons, saveLesson, deleteLesson, getUnknown, dropUnknown, suggestFromStaff, storeInfo, vinTable, vinModel, buyingPlan } from '../wasmart.js';
import { customers, saveCustomer, results, bySource, reasons, slim, detail, LABELS } from '../wacrm.js';
import { aiName } from '../ai.js';
import { getProducts } from '../db.js';
import crypto from 'crypto';

const same = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y); };
// الموظف بيشوف حالة الطلب والسعر النهائي — التكلفة وأسعار التجار للمالك بس
const staffCase = ({ cost, costFrom, costPhone, log, ...c }) => c;
const MEDIA_OK = /^(image\/(jpeg|png|webp)|audio\/|video\/mp4|application\/pdf)/;

const missingTpl = async () => { const st = await templateStates(); return Object.values(TEMPLATES).filter((t) => t.team && (st[t.name] || {}).status !== 'APPROVED').map((t) => t.label); };

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const q = req.query || {}, b = req.body || {};
    if (req.method === 'GET' && q.review) {
      const m = /^(ORD-\d{1,12})\.([\w-]{12})$/.exec(String(q.review));
      res.setHeader('Location', m ? `/review.html?o=${m[1]}&k=${m[2]}` : '/');
      return res.status(302).end();
    }
    // ⏰ منبّه سيرفر موس تك (كل 5 دقايق) — بنفس سر المزامنة
    if (req.method === 'POST' && b.action === 'tick' && req.headers['x-sync-secret']) {
      if (!same(req.headers['x-sync-secret'], process.env.SYNC_SECRET)) return res.status(401).json({ error: 'unauthorized' });
      return res.status(200).json(await tick());
    }
    if (!requireAdmin(req, res, 'whatsapp')) return;
    res.setHeader('Cache-Control', 'no-store');
    const who = req.adminWho;

    if (req.method === 'GET') {
      if (q.media) {
        if (!/^(\d{5,30}|f[0-9a-f]{16})$/.test(String(q.media))) return res.status(400).json({ error: 'ملف غير صالح' });
        const f = await fetchMedia(q.media);
        if (!f.ok) return res.status(f.big ? 413 : 502).json({ error: f.big ? 'الملف أكبر من 3 ميجا — مش بيتعرض هنا' : f.error });
        if (!MEDIA_OK.test(f.mime)) return res.status(415).json({ error: 'نوع الملف ده مش بيتعرض هنا' });
        return res.status(200).json({ mime: f.mime, data: f.data });
      }
      if (q.view === 'badge') {
        background(tick()); // احتياطي لو منبّه موس تك واقف
        const list = await listThreads();
        return res.status(200).json({ unread: list.filter((t) => t.unread || t.needs).length });
      }
      if (q.view === 'threads') return res.status(200).json(await listThreads());
      if (q.view === 'log') return res.status(200).json((await getLog()).map((x) => ({ ...x, label: (TEMPLATES[x.ev] || {}).label || x.ev })));
      // قايمة العملاء كلها (والتصدير) محتاجة صلاحية العملاء كمان
      if (q.view === 'crm' && !who.owner && !who.perms.includes('customers')) return res.status(403).json({ error: 'محتاج صلاحية «العملاء»' });
      if (q.view === 'crm') {
        const l = await customers();
        if (q.phone) { const c = l.find((x) => x.phone === String(q.phone)); return c ? res.status(200).json(detail(c, who.owner)) : res.status(404).json({ error: 'العميل مش موجود' }); }
        return res.status(200).json({ owner: who.owner, labels: LABELS, whys: WHY, sources: bySource(l), reasons: reasons(l), total: l.length, customers: l.slice(0, 3000).map((c) => slim(c, who.owner)) });
      }
      if (q.view === 'cases') return res.status(200).json({ owner: who.owner, stages: STAGES, cases: (await listCases()).slice(0, 300).map((c) => (who.owner ? c : staffCase(c))) });
      if (q.view === 'case') {
        const c = await getCase(String(q.id || ''));
        if (!c) return res.status(404).json({ error: 'الطلب مش موجود' });
        const asks = (await getAsks(c.id)).sort((x, y) => (x.price || 1e9) - (y.price || 1e9));
        const t = (await waSettings()).team;
        return res.status(200).json({ owner: who.owner, case: who.owner ? c : staffCase(c), asks: who.owner ? asks.map((a) => ({ ...a, sell: a.price ? (a.role === 'staff' ? a.price : customerPrice(a.price, t)) : 0 })) : asks.map(({ price, note, ...a }) => a) });
      }
      if (q.view === 'messenger') return who.owner ? res.status(200).json(await fbStatus()) : res.status(403).json({ error: 'للمالك بس' });
      if (['team', 'contacts', 'money', 'ops', 'chat', 'teach', 'plan', 'results'].includes(q.view) && !who.owner) return res.status(403).json({ error: 'القسم ده للمالك بس' });
      if (q.view === 'team') { const s = await waSettings(); return res.status(200).json({ settings: s, ai: aiEnabled(), aiName: aiName(), usage: await aiUsage(), ready: chatReady(), log: await teamLog(), report: await reportText(s, true), contacts: (await listContacts()).map((c) => c.role), needTpl: await missingTpl() }); }
      if (q.view === 'chat') return res.status(200).json({ messages: await managerHistory() });
      if (q.view === 'teach') return res.status(200).json({ lessons: await getLessons(), unknown: await getUnknown(), learning: await getLearning(), words: await getWords(), usage: await aiUsage(), info: storeInfo(await waSettings()) });
      if (q.view === 'plan') return res.status(200).json({ rows: await buyingPlan() });
      if (q.view === 'results') return res.status(200).json(await results(30));
      if (q.view === 'contacts') return res.status(200).json({ roles: ROLES, can: CAN, contacts: await listContacts() });
      if (q.view === 'money') return res.status(200).json({ ...(await account(/^\d{4}-\d{2}$/.test(q.month || '') ? q.month : undefined)), all: await getExpenses(), on: (await waSettings()).team.accountant });
      if (q.view === 'ops') { const s = await waSettings(); return res.status(200).json({ now: await checkHealth(s), history: (await getIncidents()).slice(0, 30), reviews: (await getReviews()).slice(0, 7), waiting: (await waitingList(await listContacts())).length, team: s.team, ai: aiEnabled() }); }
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
        templates: Object.entries(TEMPLATES).map(([ev, t]) => ({ ev, team: t.team, label: t.label, text: fill(t, t.ex), button: t.url ? t.url[0] : t.qr && t.qr.join('  |  '), ...(states[t.name] || { status: 'NONE' }) })),
      });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
    const phone = waPhone(b.phone);

    if (b.action === 'reply') {
      const t = phone && await getThread(phone);
      if (!t) return res.status(404).json({ error: 'المحادثة مش موجودة' });
      if (!b.image && !String(b.text || '').trim()) return res.status(400).json({ error: 'اكتب الرد الأول' });
      if (!inWindow(t)) return res.status(409).json({ error: 'عدّى 24 ساعة على آخر رسالة من العميل — واتساب مابيسمحش برد عادي لحد ما يكتبلك تاني' });
      // البوت بيسكت الأول علشان مايردش مع الموظف في نفس اللحظة
      await patchThread(phone, { humanAt: Date.now(), needs: false });
      const r = b.image ? await sendImage(phone, b.image, b.text, who.name) : await sendText(phone, b.text, who.name);
      if (!r.ok) return res.status(502).json({ error: r.error });
      if (!b.image) await suggestFromStaff(t, b.text); // 🎓 البوت يتعلّم من رد الموظف (بعد موافقة المالك)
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
    if (b.action === 'customer') { // 👥 تصنيف وملاحظة
      if (!phone) return res.status(400).json({ error: 'الرقم مش مظبوط' });
      return res.status(200).json(await saveCustomer(phone, b, who.name));
    }
    if (b.action === 'submitTemplate') { // 📤 تقديم قالب جديد لميتا (المالك بس)
      const r = await createTemplate(String(b.ev || 'acc_received'));
      return r.ok ? res.status(200).json(r) : res.status(400).json({ error: r.error || 'ماتقدّمش' });
    }
    if (b.action === 'template') { // إعادة إرسال إشعار لطلب بإيد الموظف
      const o = (await getOrders()).find((x) => x.number === String(b.order || ''));
      if (!o || !TEMPLATES[b.ev] || TEMPLATES[b.ev].team) return res.status(404).json({ error: 'الطلب مش موجود' });
      const to = waPhone(o.customer && o.customer.phone);
      if (!to) return res.status(400).json({ error: 'رقم العميل مش مظبوط' });
      if (((await getThread(to)) || {}).optOut) return res.status(409).json({ error: 'العميل طلب إيقاف الإشعارات' });
      const r = await sendTemplate(to, b.ev, o, who.name);
      return r.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: r.error });
    }

    // 🧠 طلبات القطع (الموظف والمالك)
    if (b.action === 'newCase') {
      const c = await createCase({ phone: latin(b.phone), name: b.name, part: b.part, car: b.car, vin: b.vin, qty: b.qty, cond: b.cond, source: 'admin' });
      if (!c) return res.status(400).json({ error: 'اكتب رقم العميل واسم القطعة (ولو عنده 5 طلبات مفتوحة اقفل واحد)' });
      if (c.stage === 'new') await manage(c.id);
      return res.status(200).json(await getCase(c.id));
    }
    if (b.action === 'closeCase') { const c = await closeCase(String(b.id || ''), `${who.name} قفله${b.why ? ': ' + String(b.why).slice(0, 100) : ''}`); return c ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'الطلب مش موجود' }); }
    if (b.action === 'caseOrder') { const r = await orderFromCase(String(b.id || ''), b); return r.ok ? res.status(200).json(r) : res.status(400).json({ error: r.error }); }
    if (b.action === 'nextStep') { // نكمّل من غير ما نستنى باقي الردود — ولو واقف نبدأ من الأول مع ناس جديدة
      const id = String(b.id || '');
      await withCase(id, (c) => { if (c.stage !== 'stuck') return false; c.stage = 'new'; c.stageAt = Date.now(); });
      const c = await manage(id, true);
      return c ? res.status(200).json({ ok: true, stage: c.stage }) : res.status(409).json({ error: 'الفريق متوقف أو واتساب مش مربوط' });
    }

    if (!who.owner) return res.status(403).json({ error: 'الإعدادات والربط للمالك بس' });
    if (b.action === 'ask') {
      if (!String(b.text || '').trim()) return res.status(400).json({ error: 'اكتب للمدير حاجة' });
      if (!rateLimit(req, res, 'manager', 20)) return;
      return res.status(200).json(await askManager(b.text));
    }
    if (b.action === 'do') { const r = await runAction(b.token, who.name); await saveTurn('manager', r.text); return res.status(200).json(r); }
    if (b.action === 'teach') { const l = await saveLesson(b); return l ? res.status(200).json(l) : res.status(400).json({ error: 'اكتب السؤال والرد' }); }
    if (b.action === 'forget') { await (b.word ? forgetWord : b.unknown ? dropUnknown : deleteLesson)(String(b.id || '')); return res.status(200).json({ ok: true }); }
    if (b.action === 'learned') return (await decideLearning(String(b.id || ''), b.ok === true)) ? res.status(200).json({ ok: true }) : res.status(404).json({ error: 'مش موجود' });
    if (b.action === 'try') { // 🧪 جرّب البوت من غير ما يتبعت أو يتسجّل أي حاجة
      const s = await waSettings(), text = String(b.text || '').slice(0, 1000), table = await vinTable(); if (!text.trim()) return res.status(400).json({ error: 'اكتب رسالة' });
      const r = think({ text: applyWords(text, await getWords()), id: text, name: 'أحمد', slot: b.slot && typeof b.slot === 'object' ? b.slot : {}, products: await getProducts(), cases: [], orders: [], lessons: await getLessons(), info: storeInfo(s), settings: s, site: SITE_URL, vinModel: (v) => vinModel(table, v) });
      return res.status(200).json({ reply: r.reply, slot: r.slot, note: !r.sure ? (s.brain === 'mix' ? 'عقلنا مافهمهاش — جيميناي هيرد عليها' : 'مافهمهاش — هيتحوّل لموظف') : r.human ? 'هيتحوّل لموظف' : r.request ? 'هيفتح طلب قطعة' : r.restock ? 'هيسجّله يتبلّغ لما توصل' : '' });
    }
    if (b.action === 'approve') { const r = await approve(String(b.id || ''), latin(b.price)); return r.ok ? res.status(200).json({ ok: true }) : res.status(400).json({ error: r.error }); }
    if (b.action === 'saveContacts') { // واحد أو لستة: كل سطر «الاسم 01012345678»
      const rows = Array.isArray(b.rows) ? b.rows.slice(0, 200) : [b], bad = [];
      let n = 0;
      for (const x of rows) { if (await saveContact({ ...x, role: x.role || b.role })) n++; else bad.push(String(x.phone || x.name || '؟').slice(0, 40)); }
      return n ? res.status(200).json({ saved: n, bad }) : res.status(400).json({ error: 'الرقم مش مظبوط' });
    }
    if (b.action === 'deleteContact') { await deleteContact(waPhone(latin(b.phone))); return res.status(200).json({ ok: true }); }
    if (b.action === 'saveExpense') { const e = await addExpense({ ...b, amount: latin(b.amount) }); return e ? res.status(200).json(e) : res.status(400).json({ error: 'اكتب الاسم والمبلغ' }); }
    if (b.action === 'deleteExpense') { await deleteExpense(String(b.id || '')); return res.status(200).json({ ok: true }); }
    if (b.action === 'reviewNow') { const r = await reviewDay(await listContacts()); return r ? res.status(200).json(r) : res.status(400).json({ error: 'مفيش محادثات في آخر 24 ساعة' }); }
    if (b.action === 'settings') {
      const before = await waSettings();
      const s = await saveWaSettings(b);
      if (before.on !== s.on) await logActivity('settings', s.on ? '💬 تشغيل إشعارات واتساب' : '💬 إيقاف إشعارات واتساب', who.name);
      if (before.paused !== s.paused) await logActivity('settings', s.paused ? '⛔ إيقاف كل بوتات واتساب' : '▶️ تشغيل بوتات واتساب', who.name);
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
    if (b.action === 'connectFb') { const r = await fbSubscribe(); return r.ok ? res.status(200).json({ ok: true }) : res.status(502).json({ error: r.error }); }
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
