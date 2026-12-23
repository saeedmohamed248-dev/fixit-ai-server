// 🧪 اختبار واتساب من الأول للآخر بسيرفر Meta وهمي — node scripts/test-whatsapp.mjs
import http from 'http';
import crypto from 'crypto';
import assert from 'assert/strict';

const sent = []; let tplStatus = 'PENDING', submitted = new Set(), failNext = null, aiReply = { reply: 'أيوة متاح بـ 100 ج.م' }, aiSeen = [];
const fake = http.createServer((req, res) => {
  let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => {
    const b = d && d[0] === '{' ? JSON.parse(d) : {}, j = (o, s = 200) => { res.statusCode = s; res.end(JSON.stringify(o)); };
    if (b.status === 'read') return j({ success: true });
    if (req.url.includes('/media') && req.method === 'POST') return j({ id: '777' });
    if (req.url.includes('/messages') && req.method === 'POST') { if (failNext) { const e = failNext; failNext = null; return j({ error: { code: e, message: 'x' } }, 400); } sent.push(b); return j({ messages: [{ id: 'wamid.' + sent.length }] }); }
    if (req.url.includes('/message_templates') && req.method === 'POST') { submitted.add(b.name); assert.ok(!/\{\{\d\}\}\s*$/.test(b.components[0].text), 'متغير في آخر القالب: ' + b.name); return j({ id: '1' }); }
    if (req.url.includes('/message_templates')) return j({ data: [...submitted].map((name) => ({ name, status: tplStatus, category: 'UTILITY', language: 'ar' })) });
    j({ display_phone_number: '+20 10 00000000', verified_name: 'FixIt', quality_rating: 'GREEN', status: 'CONNECTED' });
  });
}).listen(0); await new Promise((r) => fake.once('listening', r));
Object.assign(process.env, { ADMIN_TOKEN: 'owner-token', AUTH_SECRET: 'auth', GEMINI_API_KEY: 'k', WHATSAPP_GRAPH_BASE: 'http://127.0.0.1:' + fake.address().port, WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: '111', WHATSAPP_WABA_ID: '222', WHATSAPP_APP_SECRET: 'sec', WHATSAPP_VERIFY_TOKEN: 'vt' });
const realFetch = globalThis.fetch;
let aiUse = null; const aiUrls = [];
globalThis.fetch = (u, o) => { if (String(u).includes('generativelanguage')) { aiSeen.push(JSON.parse(o.body)); aiUrls.push(String(u).split('?')[0]); return Promise.resolve(new Response(JSON.stringify({ ...(aiUse ? { usageMetadata: aiUse } : {}), candidates: [{ content: { parts: [{ text: JSON.stringify(typeof aiReply === 'function' ? aiReply(JSON.parse(o.body)) : aiReply) }] } }] }))); } return realFetch(u, o); };

const { default: wa } = await import('../api/_lib/routes/whatsapp.js');
const { default: orders } = await import('../api/_lib/routes/orders.js');
const hook = await import('../api/whatsapp-webhook.js');
const { getProducts, getOrders } = await import('../api/_lib/db.js');
const { signToken } = await import('../api/_lib/auth.js');
const waLib = await import('../api/_lib/whatsapp.js'); const { waSettings } = waLib;
const { buildPrompt } = await import('../api/_lib/wabot.js');
const call = async (h, method, { q = {}, b = {}, tok = 'owner-token', url = '/api/whatsapp' } = {}) => {
  const r = { code: 200, headers: {}, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, end() { return this; } };
  await h({ method, query: q, body: b, headers: { authorization: tok ? 'Bearer ' + tok : '', 'x-forwarded-for': String(Math.random()) }, url }, r); return r;
};
const hit = (value, field = 'messages', sig) => { const raw = JSON.stringify({ entry: [{ changes: [{ field, value }] }] }); return hook.POST(new Request('https://x/api/whatsapp-webhook', { method: 'POST', body: raw, headers: { 'x-hub-signature-256': sig || 'sha256=' + crypto.createHmac('sha256', 'sec').update(raw).digest('hex') } })); };
(await getProducts()).unshift({ id: 'wt1', sku: 'WT1', name: 'تيل فرامل أمامي F30', price: 100, stock: 999, condition: 'new', models: ['F30'], category: 'فرامل' });
let n = 0; const msg = (text, extra = {}) => ({ metadata: { phone_number_id: '111' }, contacts: [{ wa_id: '201000000001', profile: { name: 'أحمد' } }], messages: [{ from: '201000000001', id: 'in' + ++n, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text }, ...extra }] });
const ok = (l) => console.log('✅ ' + l);
const newOrder = async () => { const p = (await getProducts())[0]; const r = await call(orders, 'POST', { url: '/api/orders', tok: '', b: { customer: { name: 'أحمد علي', phone: '01000000001', address: 'شارع 1', city: 'القاهرة' }, items: [{ id: p.id, qty: 1 }], payment: 'cod' } }); assert.equal(r.code, 201, JSON.stringify(r.body)); return r.body; };
const setStatus = (o, status) => call(orders, 'PUT', { url: '/api/orders', b: { id: o.id, status } });

// التحقق والتوقيع
assert.equal((await hook.GET(new Request('https://x/?hub.mode=subscribe&hub.verify_token=vt&hub.challenge=42')).then((r) => r.text())), '42');
assert.equal((await hook.GET(new Request('https://x/?hub.mode=subscribe&hub.verify_token=no&hub.challenge=42'))).status, 403);
assert.equal((await hit(msg('x'), 'messages', 'sha256=00')).status, 401); ok('التوقيع وكلمة التحقق');
// الصلاحيات
assert.equal((await call(wa, 'GET', { q: { view: 'threads' }, tok: '' })).code, 401);
const staff = (perms) => signToken({ staff: 's1', name: 'مصطفى', perms }, 1);
assert.equal((await call(wa, 'GET', { q: { view: 'threads' }, tok: staff(['orders']) })).code, 403);
assert.equal((await call(wa, 'GET', { q: { view: 'threads' }, tok: staff(['whatsapp']) })).code, 200);
assert.equal((await call(wa, 'POST', { b: { action: 'settings', on: true }, tok: staff(['whatsapp']) })).code, 403); ok('الصلاحيات');
// مقفول = مفيش إرسال
await newOrder(); assert.equal(sent.length, 0); ok('مقفول افتراضياً');
await call(wa, 'POST', { b: { action: 'settings', on: true, brain: 'ai', team: { bargain: false } } });
const s1 = await call(wa, 'POST', { b: { action: 'submitTemplates' } }); assert.equal(s1.body.sent, 14);
assert.equal((await call(wa, 'POST', { b: { action: 'submitTemplates' } })).body.sent, 0);
await newOrder(); assert.equal(sent.length, 0); ok('من غير موافقة Meta مفيش إرسال');
tplStatus = 'APPROVED'; await call(wa, 'POST', { b: { action: 'refreshTemplates' } });
const o = await newOrder(); assert.equal(sent.length, 1); assert.equal(sent[0].to, '201000000001'); assert.equal(sent[0].template.name, 'fixit_order_received');
await setStatus(o, 'confirmed'); await setStatus(o, 'confirmed'); assert.equal(sent.length, 2);
await setStatus(o, 'shipped'); await setStatus(o, 'confirmed'); await setStatus(o, 'shipped'); assert.equal(sent.length, 3); ok('كل حالة مرة واحدة بس');
failNext = 131026; const o2 = await newOrder(); assert.ok(o2.number);
await hit({ metadata: { phone_number_id: '111' }, statuses: [{ id: 'wamid.1', status: 'read' }, { id: 'wamid.1', status: 'delivered' }, { id: 'wamid.1', status: 'delivered' }] });
const log = (await call(wa, 'GET', { q: { view: 'log' } })).body; assert.equal(log[0].status, 'failed'); assert.ok(log.some((x) => x.status === 'skipped' && x.error.includes('ماوافقتش'))); assert.equal(log.find((x) => x.id === 'wamid.1').status, 'read');
const st = (await call(wa, 'GET', { q: { view: 'overview' } })).body; assert.equal(st.stats.at(-1).delivered, 1); assert.equal(st.stats.at(-1).tpl, 3); assert.ok(!JSON.stringify(st).includes('"sec"')); ok('فشل الإرسال مابيوقفش الطلب، والحالات بتتحسب مرة');
// البوت
let c = sent.length; await hit(msg('عندكم تيل فرامل F30؟')); assert.equal(sent.length, c); ok('البوت مقفول = ساكت');
await call(wa, 'POST', { b: { action: 'settings', bot: true } });
const v = msg('عندكم تيل فرامل F30؟'); await hit(v); await hit(v); assert.equal(sent.length, c + 1); assert.equal(sent.at(-1).text.body, aiReply.reply); ok('البوت بيرد مرة واحدة حتى لو Meta كررت');
const sys = aiSeen.at(-1).systemInstruction.parts[0].text; assert.ok(sys.includes(o.number)); 
(await getProducts())[0].cost = 98765; assert.ok(!(await buildPrompt('201000000001', [{ dir: 'in', text: (await getProducts())[0].name }]  , await waSettings())).includes('98765'));
assert.ok(!(await buildPrompt('201099999999', [{ dir: 'in', text: 'طلبي فين' }]  , await waSettings())).includes(o.number)); ok('البوت بيشوف طلبات صاحب الرقم بس ومن غير التكلفة');
c = sent.length; await Promise.all([hit(msg('سؤال 1')), new Promise((r) => setTimeout(r, 300)).then(() => hit(msg('سؤال 2')))]); assert.equal(sent.length, c + 1); ok('رسايل ورا بعض = رد واحد');
aiReply = { reply: 'هخلي حد يكلمك', human: true }; await hit(msg('عايز ارجع القطعة')); assert.equal(sent.at(-1).text.body, 'هخلي حد يكلمك');
let th = (await call(wa, 'GET', { q: { view: 'thread', phone: '01000000001' } })).body; assert.equal(th.thread.needs, true); assert.ok(th.orders.length);
c = sent.length; await hit(msg('الو')); assert.equal(sent.length, c); ok('التحويل لموظف بيسكّت البوت');
assert.equal((await call(wa, 'POST', { b: { action: 'reply', phone: '201000000001', text: 'أهلاً' }, tok: staff(['whatsapp']) })).code, 200);
await hit(msg('شكراً')); assert.equal(sent.length, c + 1); ok('بعد رد الموظف البوت ساكت');
// إيقاف الإشعارات
await hit(msg('إيقاف')); c = sent.length; await newOrder(); assert.equal(sent.length, c); await hit(msg('تشغيل')); c = sent.length; await newOrder(); assert.equal(sent.length, c + 1); ok('إيقاف / تشغيل');
// نافذة 24 ساعة + رقم تاني + رابط التقييم
await hit({ ...msg('قديمة'), contacts: [], messages: [{ from: '201000000002', id: 'old', timestamp: String(Math.floor(Date.now() / 1000) - 90000), type: 'text', text: { body: 'x' } }] });
assert.equal((await call(wa, 'POST', { b: { action: 'reply', phone: '201000000002', text: 'x' } })).code, 409);
await hit({ ...msg('x'), metadata: { phone_number_id: '999' }, messages: [{ from: '201000000003', id: 'z', type: 'text', text: { body: 'x' } }] });
assert.equal((await call(wa, 'GET', { q: { view: 'thread', phone: '201000000003' } })).code, 404);
const rv = await call(wa, 'GET', { q: { review: o.number + '.abcdefghijkl' }, tok: '' }); assert.equal(rv.headers.Location, `/review.html?o=${o.number}&k=abcdefghijkl`);
assert.equal((await call(wa, 'GET', { q: { review: 'https://evil.com' }, tok: '' })).headers.Location, '/'); ok('24 ساعة، أرقام تانية، ورابط التقييم');
const { sendTemplate } = waLib; const { reviewKey } = await import('../api/_lib/routes/reviews.js');
await sendTemplate('201000000001', 'review', o); assert.equal(sent.at(-1).template.components[1].parameters[0].text, `${o.number}.${reviewKey(o.number)}`); ok('توقيع رابط التقييم مطابق للموقع');

/* ==================== 🧠 فريق البوتات ==================== */
const team = await import('../api/_lib/wateam.js'); const office = await import('../api/_lib/waoffice.js');
const act = (b, tok) => call(wa, 'POST', { b, tok }), view = (view, x = {}, tok) => call(wa, 'GET', { q: { view, ...x }, tok });
await act({ action: 'settings', bot: true, team: { manager: true, staff: true, buyer: true, follow: true, from: 0, to: 24, markup: 20, roundTo: 10, maxReminders: 1 } });
const C = '201200000001', ST = '201200000002', T1 = '201200000003', T2 = '201200000004', OW = '201200000005';
await act({ action: 'saveContacts', role: 'staff', name: 'مصطفى', phone: '01200000002' });
const imp = await act({ action: 'saveContacts', role: 'trader', rows: [{ name: 'محمود', phone: '٠١٢٠٠٠٠٠٠٠٣' }, { name: 'سيد', phone: '01200000004', cond: 'used' }, { name: 'غلط', phone: '12' }] }); assert.deepEqual([imp.body.saved, imp.body.bad.length], [2, 1]);
await act({ action: 'saveContacts', role: 'owner', name: 'سعيد', phone: '01200000005' });
for (const [v, code] of [['contacts', 403], ['money', 403], ['ops', 403], ['team', 403], ['cases', 200]]) assert.equal((await view(v, {}, staff(['whatsapp']))).code, code);
const from = (p, text, extra = {}) => ({ metadata: { phone_number_id: '111' }, contacts: [{ wa_id: p, profile: { name: 'خالد حسن' } }], messages: [{ from: p, id: 'in' + ++n, timestamp: String(Math.floor(Date.now() / 1000)), type: 'text', text: { body: text }, ...extra }] });
const press = (p, payload) => from(p, '', { type: 'interactive', text: undefined, interactive: { type: 'button_reply', button_reply: { id: payload, title: 'x' } } });
const since = (i) => sent.slice(i), to = (i, p) => since(i).filter((x) => x.to === p);
let m0 = sent.length;
aiReply = { reply: 'هدوّرلك عليها وأرجعلك بالسعر', request: { part: 'مساعد خلفي يمين', car: 'F10 2013', qty: 1, condition: 'any' } };
await hit(from(C, 'عايز مساعد خلفي يمين F10 2013')); await hit(from(C, 'الو؟'));
let cs = (await view('cases')).body.cases; assert.equal(cs.length, 1); const id = cs[0].id; assert.equal(cs[0].stage, 'staff');
const ask = to(m0, ST); assert.equal(ask.length, 1); assert.equal(ask[0].template.name, 'fixit_staff_stock_check'); assert.equal(ask[0].template.components[1].parameters[0].payload, `c:${id}:yes`); ok('القطعة مش عندنا → طلب واحد → سؤال الموظف');
m0 = sent.length; await hit(press(ST, `c:${id}:no`)); assert.equal((await team.getCase(id)).stage, 'traders'); assert.equal(to(m0, T1).length + to(m0, T2).length, 2); ok('مش عند الموظف → التجار');
assert.ok(!JSON.stringify(sent.filter((x) => [ST, T1, T2].includes(x.to))).match(/خالد|1200000001/)); ok('التاجر والموظف مابيشوفوش العميل');
await hit(press('201299999999', `c:${id}:yes`)); assert.equal((await team.getAsks(id)).length, 3); ok('رقم غريب مايقدرش يرد على الطلب');
aiReply = { results: [{ case: id, available: true, price: 1500, condition: 'new' }], reply: 'تمام تسلم' };
await hit(from(T1, 'موجودة بألف وخمسمية جديدة')); assert.equal((await team.getAsks(id)).find((a) => a.phone === T1).price, 1500); assert.equal((await team.getCase(id)).stage, 'traders');
aiReply = { results: [{ case: id, available: true, price: 900 }], reply: 'x' }; await hit(from(T2, 'موجودة يا باشا')); assert.equal((await team.getAsks(id)).find((a) => a.phone === T2).price, undefined); ok('سعر التاجر مابيقولوش = مابيتسجلش');
m0 = sent.length; aiReply = { results: [{ case: id, available: true, price: 1300 }], reply: 'تسلم' }; await hit(from(T2, 'ب 1300 استيراد'));
let c1 = await team.getCase(id); assert.equal(c1.stage, 'review'); assert.equal(c1.price, 1560); assert.equal(to(m0, C).length, 0); assert.equal(to(m0, OW)[0].template.name, 'fixit_price_approval'); ok('أقل سعر + 20% → مستني موافقة المالك ومفيش حاجة راحت للعميل');
const sv = (await view('case', { id }, staff(['whatsapp']))).body; assert.ok(!JSON.stringify(sv).match(/1300|1500|costFrom/)); assert.equal((await act({ action: 'approve', id, price: 1 }, staff(['whatsapp']))).code, 403); ok('الموظف مابيشوفش التكلفة ومابيوافقش على أسعار');
m0 = sent.length; await hit(press(OW, `c:${id}:ok:999`)); assert.equal((await team.getCase(id)).stage, 'review'); assert.equal(to(m0, C).length, 0);
await hit(press(T1, `c:${id}:ok:1560`)); assert.equal((await team.getCase(id)).stage, 'review'); ok('زرار قديم أو تاجر مايوافقش');
m0 = sent.length; await hit(from(OW, `${id} ١٧٠٠`)); assert.equal((await team.getCase(id)).stage, 'quoted'); assert.ok(to(m0, C)[0].text.body.includes('1700')); assert.ok(!to(m0, C)[0].text.body.match(/1300|سيد/)); ok('المالك كتب سعر تاني → راح للعميل');
const pr = await buildPrompt(C, [{ dir: 'in', text: 'تمام' }], await waSettings()); assert.ok(pr.includes('1700') && !pr.includes('1300') && !pr.includes('سيد'));
aiReply = { reply: 'تمام، ابعتلي الاسم والعنوان', accept: id }; await hit(from(C, 'ماشي احجزها')); assert.equal((await team.getCase(id)).stage, 'won');
aiReply = { reply: 'تمام', accept: id }; await hit(from('201200000099', 'اوافق على ' + id)); // حد تاني
aiReply = { reply: 'تمام كده', accept: id, name: 'خالد حسن', address: '5 ش النصر مدينة نصر', city: 'القاهرة' }; await hit(from(C, 'خالد حسن 5 ش النصر مدينة نصر'));
const mk = await act({ action: 'caseOrder', id }); assert.equal(mk.code, 200, JSON.stringify(mk.body)); const no = (await getOrders()).find((x) => x.number === mk.body.number); assert.equal(no.total, 1700); assert.equal(no.customer.phone, '01200000001'); assert.ok(!JSON.stringify(no).includes('1300'));
assert.equal((await act({ action: 'caseOrder', id })).body.number, no.number); ok('العميل وافق → طلب واحد بالسعر النهائي');
// متابعة ومواعيد
const c2 = await team.createCase({ phone: C, part: 'فانوس خلفي', car: 'E90', source: 'admin' }); await team.manage(c2.id);
const a2 = (await team.getAsks(c2.id))[0]; const back = async (cid, a, mins) => waLib.redis([['HSET', 'wa:asks:' + cid, a.phone, JSON.stringify({ ...a, at: Date.now() - mins * 6e4 })]]);
await back(c2.id, a2, 50); m0 = sent.length; let tk = await team.tick(); assert.equal(tk.reminders, 1); await waLib.redis([['DEL', 'wa:tick']]); tk = await team.tick(); assert.equal(tk.reminders, 0); assert.equal(to(m0, ST).length, 1); ok('تذكير واحد بس');
assert.equal((await team.tick()).skipped, true);
assert.equal(team.workMinutes({ from: 12, to: 23 }, Date.parse('2026-12-22T20:50:00Z'), Date.parse('2026-12-23T10:10:00Z')), 20); ok('الوقت بيتحسب جوه المواعيد');
await act({ action: 'settings', paused: true }); m0 = sent.length; await team.manage(c2.id, true); await hit(from(C, 'سؤال')); await hit(from(T1, 'سعر')); assert.equal(sent.length, m0); await act({ action: 'settings', paused: false }); ok('زرار الإيقاف بيوقف الكل');
const old = await team.createCase({ phone: C, part: 'رديتر مياه', car: 'E90', source: 'admin' }); await act({ action: 'settings', team: { dayCap: 1 } }); await team.manage(old.id); assert.match((await team.getCase(old.id)).log.at(-1).text, /حد الرسايل/); await act({ action: 'settings', team: { dayCap: 100 } }); ok('حد يومي للرسايل');
await Promise.all(Array.from({ length: 5 }, (_, i) => team.withCase(c2.id, (x) => { x['k' + i] = 1; }))); assert.equal(Object.keys(await team.getCase(c2.id)).filter((k) => /^k\d/.test(k)).length, 5); ok('تعديلات في نفس اللحظة مابتضيعش');
// 💰 المحاسب
await act({ action: 'settings', team: { accountant: true, usdRate: 50 } });
await act({ action: 'saveExpense', name: 'سيرفر', amount: '٢٤', currency: 'USD', cat: 'system' }); await act({ action: 'saveExpense', name: 'دومين', amount: 1200, cycle: 'year', cat: 'site', dueMonth: 3 }); await hit(from(OW, 'مصروف 500 إعلانات فيسبوك'));
let mo = (await view('money')).body; const byName = Object.fromEntries(mo.rows.map((x) => [x.name, x.monthly])); assert.deepEqual([byName['سيرفر'], byName['دومين'], byName['إعلانات فيسبوك']], [1200, 100, 500]);
await setStatus(no, 'delivered'); mo = (await view('money')).body; assert.equal(mo.sales, 1700); assert.equal(mo.goods, 1300); assert.equal(mo.net, mo.sales - mo.goods - mo.total); ok('حساب الشهر: مصاريف ومبيعات وتكلفة وصافي');
// 🚨 المشاكل + 🎧 خدمة العملاء
(await getOrders())[0].createdAt = new Date(Date.now() - 2 * 864e5).toISOString(); (await getOrders())[0].status = 'new';
await act({ action: 'settings', team: { ops: true, cs: true, csWait: 5 } }); await waLib.redis([['DEL', 'wa:tick']]); await waLib.patchThread(C, { needs: true, lastDir: 'in', lastAt: Date.now() - 10 * 6e4 });
tk = await team.tick(); assert.ok(tk.office.incidents >= 1); assert.equal(tk.office.escalated, 1); assert.ok((await view('ops')).body.now.some((x) => x.key === 'orders-new'));
await waLib.redis([['DEL', 'wa:tick'], ['DEL', 'wa:ops']]); tk = await team.tick(); assert.equal(tk.office.incidents, 0); assert.equal(tk.office.escalated, 0); ok('المشكلة والتصعيد بيتبلّغوا مرة واحدة');
// ⏰ المنبّه
process.env.SYNC_SECRET = 'sync'; const ping = async (h) => { const r = { status(c) { this.code = c; return this; }, json() { return this; }, setHeader() {}, end() {} }; await wa({ method: 'POST', query: {}, body: { action: 'tick' }, headers: h, url: '/api/whatsapp' }, r); return r.code; };
assert.equal(await ping({ 'x-sync-secret': 'no' }), 401); assert.equal(await ping({ 'x-sync-secret': 'sync' }), 200); ok('منبّه موس تك بالسر بس');
// 🔗 موس تك
let msRes = { ok: true, posted: true, invoice_id: 7 }, msSeen = []; const ms = http.createServer((q, r) => { let d = ''; q.on('data', (x) => (d += x)); q.on('end', () => { msSeen.push(JSON.parse(d)); r.statusCode = msRes.code || 200; r.end(JSON.stringify(msRes)); }); }).listen(0); await new Promise((r) => ms.once('listening', r));
Object.assign(process.env, { MOUSSTEC_WEBHOOK_URL: 'http://127.0.0.1:' + ms.address().port, MOUSSTEC_SECRET: 's' });
const o9 = await newOrder(); await setStatus(o9, 'confirmed'); await setStatus(o9, 'shipped'); await setStatus(o9, 'confirmed'); assert.deepEqual(msSeen.map((x) => x.event), ['new', 'confirmed']); assert.equal((await getOrders()).find((x) => x.id === o9.id).mousstec.posted, true);
msRes = { code: 500 }; await new Promise((r) => setTimeout(r, 5)); const o10 = await newOrder(); await setStatus(o10, 'confirmed'); const oo = (await getOrders()).find((x) => x.id === o10.id); assert.equal(oo.status, 'confirmed'); assert.equal(oo.mousstec.retry, 'confirmed');
oo.mousstec.at = new Date(Date.now() - 6e5).toISOString(); msRes = { ok: true, posted: true, invoice_id: 8 }; assert.equal(await (await import('../api/_lib/mousstec.js')).retryMousstec(), 1); assert.equal((await getOrders()).find((x) => x.id === o10.id).mousstec.posted, true); ok('التأكيد بيتسجّل في موس تك مرة واحدة، ولو وقع بيتعاد');
// 👨‍💼 الكلام مع المدير
const c5 = await team.createCase({ phone: '201200000077', part: 'طرمبة مياه', car: 'N20', source: 'admin' }); await team.withCase(c5.id, (x) => { x.stage = 'review'; x.cost = 1000; x.costFrom = 'محمود'; x.price = 1200; });
aiReply = { reply: 'جهّزتلك السعر، دوس على الزرار', actions: [{ type: 'approve', id: c5.id, price: 1250 }, { type: 'setting', key: 'markup', value: 25 }, { type: 'delete_all' }, { type: 'bot', key: 'cs', on: false }] };
assert.equal((await act({ action: 'ask', text: 'x' }, staff(['whatsapp']))).code, 403); assert.equal((await view('chat', {}, staff(['whatsapp']))).code, 403);
m0 = sent.length; let mg = (await act({ action: 'ask', text: 'ابعت سعر الطرمبة 1250 وخلي المكسب 25' })).body; assert.equal(mg.actions.length, 2); assert.ok(mg.actions[0].label.includes('1250') && mg.actions[0].label.includes('طرمبة'));
assert.equal(sent.length, m0); assert.equal((await waSettings()).team.markup, 20); assert.equal((await team.getCase(c5.id)).stage, 'review'); ok('المدير بيجهّز بس، ومفيش حاجة بتتنفّذ من غير زرار');
assert.equal((await act({ action: 'do', token: mg.actions[1].token }, staff(['whatsapp']))).code, 403); assert.equal((await act({ action: 'do', token: mg.actions[1].token })).body.ok, true); assert.equal((await waSettings()).team.markup, 25); assert.equal((await act({ action: 'do', token: mg.actions[1].token })).body.ok, false);
await waLib.redis([['HSET', 'wa:threads', '201200000077', JSON.stringify({ phone: '201200000077', lastIn: Date.now() })]]); assert.equal((await act({ action: 'do', token: mg.actions[0].token })).body.ok, true); assert.equal((await team.getCase(c5.id)).price, 1250); ok('الزرار بينفّذ مرة واحدة وللمالك بس');
aiReply = { reply: 'تمام', actions: [{ type: 'pause', on: true }] }; m0 = sent.length; await hit(from(OW, 'وقف كل البوتات')); const bt = to(m0, OW)[0].interactive.action.buttons[0].reply; assert.equal(bt.title, 'نفّذ'); assert.equal((await waSettings()).paused, false);
await hit(press(T1, bt.id)); assert.equal((await waSettings()).paused, false); await hit(press(OW, bt.id)); assert.equal((await waSettings()).paused, true); ok('نفس الكلام من واتساب المالك، والتاجر مايقدرش يدوس مكانه');
aiReply = { reply: 'ماشي', actions: [{ type: 'pause', on: false }] }; m0 = sent.length; await hit(from(OW, 'رجعهم')); await hit(press(OW, to(m0, OW)[0].interactive.action.buttons[0].reply.id)); assert.equal((await waSettings()).paused, false); await act({ action: 'settings', paused: false });
assert.ok((await view('ops')).body.now.some((x) => x.key === 'cfg-cron')); ok('المفاتيح الناقصة بتتكشف');

/* ==================== 🧠 عقلنا بس: ولا كلمة بتروح لأي ذكاء خارجي ==================== */
const { getNotify, getUsers, saveUsers } = await import('../api/_lib/db.js'); const smart = await import('../api/_lib/wasmart.js'); const crm = await import('../api/_lib/wacrm.js');
const ps = await getProducts(); ps.unshift({ id: 'wp1', sku: 'WP1', name: 'طرمبة مياه N20', price: 3200, stock: 0, condition: 'new', models: ['F30'], category: 'تبريد' });
await act({ action: 'settings', brain: 'own', bot: true, paused: false, team: { manager: true, staff: false, buyer: true, bargain: true, markup: 20, follow: true, restock: true, ship: true } });
const aiBefore = aiSeen.length, N1 = '201200000101', fresh = (p) => waLib.redis([['DEL', 'wa:tick'], ['HDEL', 'wa:x', p || 'x']]);
m0 = sent.length; await hit(from(N1, 'محتاج مقص أمامي شمال')); assert.ok(to(m0, N1)[0].text.body.includes('عربي')); await hit(from(N1, 'E90 2009'));
const oc = (await view('cases')).body.cases.find((x) => x.phone === N1); assert.equal(oc.part, 'مقص أمامي شمال'); assert.equal(oc.car, 'E90 2009'); assert.equal(oc.stage, 'traders'); ok('عقلنا فتح طلب القطعة من كلام عادي');
await hit(from(T1, 'المقص بألفين جنيه', { context: { id: sent.filter((x) => x.to === T1).length ? 'wamid.none' : '' } })); m0 = sent.length; await hit(from(T2, 'المقص موجود ب 1800'));
let bc = await team.getCase(oc.id); assert.equal(bc.stage, 'traders'); assert.ok(to(m0, T2).some((x) => x.text && x.text.body.includes('آخره'))); assert.ok(!to(m0, T2).some((x) => x.text && x.text.body.includes('2000')));
await hit(from(T2, 'خلاص المقص ب 1650 علشانك')); bc = await team.getCase(oc.id); assert.equal(bc.stage, 'review'); assert.equal(bc.cost, 1650); assert.equal(bc.saved, 150); assert.equal(bc.price, 1980); ok('🤝 الفصال نزّل السعر، ومن غير ما نقول لتاجر سعر التاني');
mg = (await act({ action: 'ask', text: 'إيه اللي محتاج مني؟' })).body; assert.ok(mg.reply.includes(oc.id)); assert.ok(mg.actions[0].label.includes('1980')); assert.equal((await act({ action: 'do', token: mg.actions[0].token })).body.ok, true); assert.equal((await team.getCase(oc.id)).stage, 'quoted');
await hit(from(N1, 'ماشي احجزها')); assert.equal((await team.getCase(oc.id)).stage, 'won'); await hit(from(N1, 'محمد سعيد\n5 شارع النصر مدينة نصر القاهرة')); assert.equal((await team.getCase(oc.id)).address.includes('شارع النصر'), true); assert.equal((await act({ action: 'caseOrder', id: oc.id })).code, 200); ok('من السؤال للطلب بعقلنا لوحده');
for (const [q, re] of [['وقف المشتريات', /وقّف المشتريات/], ['المكسب يبقى 30', /30/], ['مصروف 750 جنيه إعلانات فيسبوك', /750.*إعلانات/], ['ضيف تاجر حسن 01012345678', /حسن 01012345678/]]) { const x = (await act({ action: 'ask', text: q })).body; assert.equal(x.actions.length, 1, q); assert.match(x.actions[0].label, re); }
for (const [q, re] of [['المبيعات عاملة ايه', /24 ساعة/], ['صرفنا كام الشهر ده', /مصاريف الشهر/], ['اشتري ايه؟', /هات/], ['فيه مشاكل؟', /🔴|✅/], ['كسبنا ولا خسرنا', /اتبعتلهم سعر/], ['عندنا كام طرمبة مياه', /خلصانة/]]) assert.match((await act({ action: 'ask', text: q })).body.reply, re, q); ok('👨‍💼 المدير بيفهم الأوامر والأسئلة من غير ذكاء خارجي');
// 🔔
const N2 = '201200000102'; await hit(from(N2, 'بكام طرمبة مياه F30')); await hit(from(N2, 'بلغني لما توصل')); assert.ok((await getNotify()).some((x) => x.productId === 'wp1' && x.phone === '01200000102'));
await waLib.redis([['DEL', 'wa:tick']]); m0 = sent.length; await team.tick(); assert.equal(to(m0, N2).length, 0); ps.find((x) => x.id === 'wp1').stock = 4; await waLib.redis([['DEL', 'wa:tick']]); await team.tick(); await waLib.redis([['DEL', 'wa:tick']]); await team.tick(); assert.equal(to(m0, N2).filter((x) => JSON.stringify(x).includes('وصلت')).length, 1); ok('🔔 القطعة وصلت: مرة واحدة ولما تدخل المخزن فعلاً');
// 🚚
const so = await newOrder(); await setStatus(so, 'shipped'); { const x = (await getOrders()).find((y) => y.id === so.id); x.timeline.find((y) => y.s === 'shipped').at = new Date(Date.now() - 5 * 864e5).toISOString(); }
await waLib.redis([['DEL', 'wa:tick']]); m0 = sent.length; await team.tick(); assert.ok(JSON.stringify(since(m0)).includes(`s:${so.number}:ok`)); await hit(press(N2, `s:${so.number}:ok`)); assert.ok(!(await getOrders()).find((y) => y.id === so.id).customerSays); await waLib.patchThread('201000000001', { needs: false, botOff: false, humanAt: 0, optOut: false }); await hit({ ...press('201000000001', `s:${so.number}:late`) }); assert.equal((await getOrders()).find((y) => y.id === so.id).customerSays.received, false); ok('🚚 متابعة الشحن، وصاحب الطلب بس اللي يرد');
// 🔎 الشاسيه بيتعلّم
const V = (x) => 'WBA3B1C50EK' + x, us = await getUsers(); us.push({ id: 'v1', car: { vin: V('100001'), model: 'F30' } }); let vt = await smart.vinTable(); assert.equal(smart.vinModel(vt, V('999999')), ''); us.push({ id: 'v2', car: { vin: V('100002'), model: 'F30' } }); vt = await smart.vinTable(); assert.equal(smart.vinModel(vt, V('999999')), 'F30');
m0 = sent.length; await hit(from('201200000103', V('555555'))); assert.match(to(m0, '201200000103')[0].text.body, /غالباً عربيتك F30/); ok('🔎 الشاسيه: مابيقولش الموديل غير لما عربيتين يتفقوا');
// 🎓
const N4 = '201200000104'; m0 = sent.length; await hit(from(N4, 'بتعملوا فاتورة ضريبية؟')); await hit(from(N4, 'طب والفاتورة الضريبية؟')); assert.equal(to(m0, N4).length, 1); await hit(from(N4, 'عليه ضمان؟')); assert.equal(to(m0, N4).length, 2);
await act({ action: 'reply', phone: N4, text: 'أيوه بنطلع فاتورة ضريبية' }); const un = (await view('teach')).body.unknown.find((x) => x.text.includes('فاتورة')); assert.equal(un.suggest, 'أيوه بنطلع فاتورة ضريبية'); await act({ action: 'teach', q: [un.text], a: un.suggest }); assert.equal((await act({ action: 'try', text: 'بتعملوا فاتورة ضريبية؟' })).body.reply, 'أيوه بنطلع فاتورة ضريبية'); assert.ok(!(await view('teach')).body.unknown.some((x) => x.id === un.id)); assert.equal((await view('teach', {}, staff(['whatsapp']))).code, 403); ok('🎓 البوت اتعلّم من رد الموظف بعد موافقة المالك');
// 🧾 إعادة الإرسال
failNext = 130429; const ro = await newOrder(); await waLib.redis([['HSET', 'wa:retry', `${ro.number}:received`, JSON.stringify({ n: 0, at: Date.now() - 6e5 })]]); m0 = sent.length; assert.equal(await waLib.retryNotifications(getOrders), 1); assert.equal(await waLib.retryNotifications(getOrders), 0); assert.ok(JSON.stringify(since(m0)).includes(ro.number)); ok('🧾 اللي فشل بيتعاد مرة واحدة لحد ما يوصل');
// 📷 👥 📊
const px = 'data:image/png;base64,iVBORw0KGgo='; m0 = sent.length; assert.equal((await act({ action: 'reply', phone: N4, image: px, text: 'دي القطعة' }, staff(['whatsapp']))).code, 200); assert.equal(sent.at(-1).type, 'image'); assert.equal((await act({ action: 'reply', phone: N4, image: 'data:text/html;base64,PGI+' })).code, 502);
await act({ action: 'customer', phone: N1, label: 'workshop', note: 'ورشة في مدينة نصر' }); const cu = (await view('crm')).body.customers, me1 = cu.find((x) => x.phone === N1); assert.deepEqual([me1.label, me1.orders, me1.spent, me1.quoted], ['workshop', 1, 1980, 1]); assert.ok(!cu.some((x) => [T1, T2, ST].includes(x.phone)));
assert.equal((await view('crm', {}, staff(['whatsapp']))).code, 403); assert.equal((await view('crm', {}, staff(['whatsapp', 'customers']))).code, 200);
const AD = '201200000120'; await hit(from(AD, 'بكام المساعد؟', { referral: { source_type: 'ad', source_id: '1234', headline: 'عرض العفشة' } })); await hit(from(AD, 'الو'));
await waLib.patchThread(AD, { lastIn: Date.now() - 20 * 36e5 }); await hit(from(AD, 'لسه موجود؟')); (await getUsers()).push({ id: 'u9', name: 'تامر', phone: '01200000120', createdAt: new Date().toISOString() });
const ad1 = (await view('crm')).body.customers.find((x) => x.phone === AD); assert.deepEqual([ad1.talks, ad1.site, ad1.src.paid, ad1.src.camp, ad1.orders], [2, true, true, 'عرض العفشة', 0]); assert.ok(ad1.state && (await view('crm')).body.sources.some((x) => x.name === 'إعلان واتساب' && x.people === 1)); assert.equal(me1.state, 'عنده طلب شغّال');
assert.match((await act({ action: 'ask', text: 'العملاء جايين منين' })).body.reply, /إعلان واتساب: 1/); ok('👥 كل عميل: كلمنا كام مرة، مسجل ولا لأ، من إعلان ولا لأ، وعمل إيه');
const rs = await crm.results(30); assert.ok(rs.ordered >= 2 && rs.sales >= 1980 && rs.saved === 150 && rs.firstReply !== null); ok('📷 صور، 👥 سجل العميل، 📊 كسبنا ولا خسرنا');
assert.equal(aiSeen.length, aiBefore); ok('ولا نداء واحد لأي ذكاء خارجي في الوضع بتاعنا');

/* ==================== 💸🎓 جيميناي في الصعب بس، وعقلنا بيتعلّم ==================== */
const learn = await import('../api/_lib/walearn.js'); aiUse = { promptTokenCount: 1000, candidatesTokenCount: 100 };
await act({ action: 'settings', brain: 'mix' }); let k = aiSeen.length; const M = (i) => '2012000002' + String(i).padStart(2, '0');
await hit(from(M(1), 'بكام طرمبة مياه F30')); await hit(from(M(1), 'فين مكانكم؟')); assert.equal(aiSeen.length, k); ok('💸 اللي عقلنا عارفه مابيروحش لجيميناي');
aiReply = { reply: 'أيوه يا باشا، القطعة الـ OEM من نفس مصنع الأصلي بس من غير علامة BMW', human: false, teach: { q: 'إيه الفرق بين الأصلي والـ OEM', a: 'الاتنين من نفس المصنع، بس الأصلي عليه علامة الشركة' }, words: [] };
m0 = sent.length; await hit(from(M(2), 'ايه الفرق بين الوكالة والبديل الالماني')); assert.equal(aiSeen.length, k + 1); assert.ok(aiUrls.at(-1).includes('flash-lite')); assert.match(to(m0, M(2))[0].text.body, /OEM/); assert.equal((await learn.getLearning()).filter((x) => x.kind === 'qa').length, 1);
await hit(from(M(2), 'طب ايه الفرق بين الوكالة والبديل الالماني تاني')); assert.equal((await learn.getLearning()).filter((x) => x.kind === 'qa').length, 1); // نفس العميل مايكفيش
await hit(from(M(3), 'ايه الفرق بين الوكالة والبديل الالماني')); k = aiSeen.length; m0 = sent.length; await hit(from(M(4), 'ايه الفرق بين الوكالة والبديل الالماني؟')); assert.equal(aiSeen.length, k); assert.match(to(m0, M(4))[0].text.body, /نفس المصنع/); ok('🎓 اتكرر مع عميلين → عقلنا رد عليه لوحده من غير جيميناي');
aiReply = { reply: 'السعر 500', teach: { q: 'سعر التوصيل للمنصورة', a: 'التوصيل بـ 500 جنيه' }, words: [{ said: 'السلام', means: 'مساعد' }, { said: 'زمبلك', means: 'مساعد' }] };
for (const i of [5, 6]) await hit(from(M(i), 'عاوز زمبلك')); assert.ok(!(await smart.getLessons()).some((l) => /500/.test(l.a))); assert.deepEqual(await learn.getWords(), { زمبلك: 'مساعد' });
k = aiSeen.length; m0 = sent.length; await hit(from(M(7), 'عاوز زمبلك')); assert.equal(aiSeen.length, k); assert.match(to(m0, M(7))[0].text.body, /مساعد/); ok('🗣️ كلمة السوق اتعلّمها، والأسعار مابتتحفظش أبداً');
// صعبة على الخفيف → الأكبر مرة واحدة · والرقم والعنوان مايطلعوش
let c0 = 0; aiReply = () => (c0++ ? { reply: 'فهمتك، ابعتلي الشاسيه' } : { reply: 'مش متأكد', hard: true }); m0 = sent.length; await hit(from(M(8), 'رقمي 01098765432 كلمني عليه بالليل')); assert.ok(!aiUrls.at(-1).includes('lite')); assert.ok(!JSON.stringify(aiSeen.at(-1).contents).includes('01098765432')); await waLib.patchThread(M(8), { needs: false }); await hit(from(M(8), 'العربية بتزن لما بلف شمال وساعات بترعش كمان بعد ما غيرت العفشة عند واحد صاحبي الشهر اللي فات')); assert.ok(!JSON.stringify(aiSeen.at(-1).contents).includes('01098765432')); assert.match(to(m0, M(8)).at(-1).text.body, /فهمتك/); ok('🧠 الصعب بيروح للموديل الأكبر، ورقم العميل مابيطلعش');
const us1 = await learn.aiUsage(); assert.ok(us1.usd >= 0 && us1.micro > 0 && us1.own >= 3 && us1.big >= 1); await waLib.redis([['HINCRBY', 'wa:ai:' + new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }).slice(0, 7), 'micro', 6e6]]); k = aiSeen.length; m0 = sent.length; await hit(from(M(9), 'هو الزيت ده بيتصنع في انهي بلد اساسا')); assert.equal(aiSeen.length, k); assert.equal(to(m0, M(9)).length, 1); assert.ok((await view('ops')).body.now.some((x) => x.key === 'ai-cap')); assert.ok((await view('money')).body.rows.some((x) => /جيميناي/.test(x.name))); ok('⛔ الحد الشهري بيقف عنده، والعميل برضو بيترد عليه');
await act({ action: 'settings', brain: 'own' });

/* ==================== 👤 ملف العميل ==================== */
const B1 = '01200000301', B1w = '201200000301', mkO = (o) => ({ id: 'z' + Math.random(), createdAt: new Date(Date.now() - 9 * 864e5).toISOString(), customer: { name: 'سامح', phone: B1, city: 'طنطا', address: 'x' }, payment: 'cod', shipping: 50, discount: 0, creditUsed: 0, ...o });
ps.unshift({ id: 'cp1', sku: 'CP1', name: 'رديتر F30', price: 1000, cost: 700, stock: 5, condition: 'new', models: ['F30'], category: 'تبريد' });
const all1 = await getOrders(); all1.unshift(mkO({ number: 'ORD-900001', status: 'delivered', total: 2050, items: [{ id: 'cp1', sku: 'CP1', name: 'رديتر F30', price: 1000, qty: 2 }] }), mkO({ number: 'ORD-900002', status: 'confirmed', total: 1050, items: [{ id: 'cp1', sku: 'CP1', name: 'رديتر F30', price: 1000, qty: 1 }] }));
const crm1 = async (p, tok) => (await view('crm', { phone: p }, tok)).body; let s1c = await crm1(B1w); assert.deepEqual([s1c.paid, s1c.profit, s1c.orders, s1c.level, s1c.worth.k], [2050, 600, 2, 'serious', 'win']);
const zz = (id) => all1.find((o) => o.number === id), msRef0 = msSeen.length; msRes = { ok: true, return_id: 77, posted: true };
assert.equal((await call(orders, 'PUT', { url: '/api/orders', b: { id: zz('ORD-900001').id, adminReturn: { items: [{ idx: 0, qty: 1 }], method: 'cash', note: 'مش راكبة على عربيته' } } })).code, 200);
s1c = await crm1(B1w); assert.deepEqual([s1c.paid, s1c.returned, s1c.profit, s1c.rets.length], [1050, 1000, 300, 1]); assert.match(s1c.rets[0].why, /مش راكبة/); const stf = await crm1(B1w, staff(['whatsapp', 'customers'])); assert.ok(!('profit' in stf) && !('worth' in stf) && !JSON.stringify(stf).includes('profit')); ok('💰 دفع كام، رجّع إيه وليه وامتى، والمكسب للمالك بس');
// ليه مااشتراش: قاله هو
await act({ action: 'settings', team: { buyer: false } }); const W1 = M(20); await team.createCase({ phone: W1, name: 'هاني', part: 'كمبروسر', car: 'F10 2013', source: 'wa' }); const wc = (await view('cases')).body.cases.find((x) => x.phone === W1); await hit(from(W1, 'الو')); await act({ action: 'approve', id: wc.id, price: 9000 }); await hit(from(W1, 'لا مش عايز')); await hit(from(W1, 'السعر كان غالي')); assert.equal((await team.getCase(wc.id)).lostWhy, 'price'); const w1 = await crm1(W1); assert.deepEqual([w1.why.code, w1.why.said, w1.cars[0]], ['price', true, 'F10 2013']);
for (const [q, re] of [['مين بيرجع كتير', /سامح: رجّع 1/], ['ليه مابيشتروش', /السعر غالي/], ['مين احسن العملاء', /سامح/], [B1, /دفع 1050/], ['جيميناي كلفنا كام', /%/]]) assert.match((await act({ action: 'ask', text: q })).body.reply, re, q); ok('🤔 العميل قال ليه مااشتراش، والمدير بيجاوب على كل ده');

/* ==================== ↩️ المرتجع في الاتجاهين ==================== */
const retSent = msSeen.slice(msRef0); assert.equal(retSent.length, 1); assert.deepEqual([retSent[0].event, retSent[0].ret.amount, retSent[0].ret.items[0].sku, retSent[0].ret.items[0].qty, retSent[0].ret.method, retSent[0].ret.restock], ['returned', 1000, 'CP1', 1, 'cash', true]); assert.deepEqual([zz('ORD-900001').returns[0].ms.id, zz('ORD-900001').returns[0].ms.posted], [77, true]);
const { default: syncH } = await import('../api/_lib/routes/sync.js'); process.env.SYNC_SECRET = 'syn'; const syn = (b, sec = 'syn') => { const r = { code: 200, setHeader() {}, status(c) { this.code = c; return this; }, json(o) { this.body = o; return this; }, end() { return this; } }; return syncH({ method: 'POST', query: {}, body: { action: 'return', ...b }, headers: { 'x-sync-secret': sec } }, r).then(() => r); };
const st0 = ps.find((x) => x.id === 'cp1').stock; assert.equal((await syn({ order: 'ORD-900002', ref: 5 }, 'no')).code, 401);
assert.equal((await syn({ order: 'ORD-900001', ref: 88, items: [{ sku: 'CP1', qty: 1 }], amount: 1000, refund: 0, reason: 'عيب صناعة' })).body.applied, true); assert.equal((await syn({ order: 'ORD-900001', ref: 88, items: [{ sku: 'CP1', qty: 1 }], amount: 1000 })).body.duplicate, true); assert.equal((await syn({ order: 'ORD-900001', ref: 89, items: [{ sku: 'CP1', qty: 1 }], amount: 1000 })).code, 409);
const zo = zz('ORD-900001'); assert.deepEqual([zo.returnedAmount, zo.fullyReturned, zo.returns.length, ps.find((x) => x.id === 'cp1').stock, msSeen.length], [2000, true, 2, st0, msRef0 + 1]); assert.equal((await crm1(B1w)).rets.length, 2);
// مسودة عند موس تك والمحاسب اعتمدها، والقديم/الواقع بيتعاد
zz('ORD-900002').status = 'delivered'; msRes = { ok: true, return_id: 90, posted: false, reason: 'محتاج خزنة' }; await call(orders, 'PUT', { url: '/api/orders', b: { id: zz('ORD-900002').id, adminReturn: { items: [{ idx: 0, qty: 1 }], method: 'credit' } } }); const re2 = zz('ORD-900002').returns[0]; assert.equal(re2.ms.posted, false); assert.equal((await syn({ order: 'ORD-900002', ref: 90, rid: re2.rid, items: [{ sku: 'CP1', qty: 1 }], amount: 1000 })).body.linked, true); assert.deepEqual([re2.ms.posted, zz('ORD-900002').returns.length], [true, 1]);
re2.ms = { retry: true, tries: 1, at: new Date(Date.now() - 6e5).toISOString() }; msRes = { ok: true, invoice_id: 4 }; const msLib = await import('../api/_lib/mousstec.js'); await msLib.retryMousstec(); assert.equal(re2.ms.retry, true); assert.match(re2.ms.reason, /يتحدّث/); re2.ms.at = new Date(Date.now() - 6e5).toISOString(); msRes = { ok: true, return_id: 90, posted: true }; await msLib.retryMousstec(); assert.equal(re2.ms.posted, true); ok('↩️ المرتجع بيروح لموس تك وبيرجع منه مرة واحدة، ومن غير مخزون زيادة');

/* ==================== 💬 ماسنجر ==================== */
const F1 = 'fb7001122334455', psid = F1.slice(2), fbHook = (e, id = '9001') => { const raw = JSON.stringify({ object: 'page', entry: [{ id, messaging: [{ sender: { id: psid }, recipient: { id: '9001' }, timestamp: Date.now(), ...e }] }] }); return hook.POST(new Request('https://x/api/whatsapp-webhook', { method: 'POST', body: raw, headers: { 'x-hub-signature-256': 'sha256=' + crypto.createHmac('sha256', 'sec').update(raw).digest('hex') } })); };
let fk = 0; const fbSay = (text, x = {}) => fbHook({ message: { mid: 'm_' + ++fk, text }, ...x }), fbOut = (i) => sent.slice(i).filter((x) => x.recipient && x.recipient.id === psid && x.message);
await act({ action: 'settings', brain: 'own', team: { buyer: true } }); m0 = sent.length; await fbSay('مساء الخير'); assert.equal((await view('threads')).body.length > 0 && Boolean(await waLib.getThread(F1)), false); // لسه مش مربوط
Object.assign(process.env, { MESSENGER_PAGE_ID: '9001', MESSENGER_PAGE_TOKEN: 'pt' }); await fbSay('مساء الخير', { message: { mid: 'm_ad', text: 'مساء الخير', referral: undefined }, referral: { source: 'ADS', ad_id: '55', ads_context_data: { ad_title: 'إعلان المساعدين' } } });
assert.equal(fbOut(m0).length, 1); assert.equal(fbOut(m0)[0].messaging_type, 'RESPONSE'); await fbHook({ message: { mid: 'm_ad', text: 'مساء الخير' } }); assert.equal(fbOut(m0).length, 1); await fbSay('x', {}); ok('💬 ماسنجر: نفس البوت بيرد، ومرة واحدة');
await waLib.patchThread(F1, { needs: false, soft: false }); m0 = sent.length; await fbSay('محتاج مقص خلفي يمين'); await fbSay('F30 2014'); const fc = (await view('cases')).body.cases.find((x) => x.phone === F1); assert.equal(fc.part, 'مقص خلفي يمين'); assert.ok(fbOut(m0).some((x) => /رقم موبايلك/.test(x.message.text)));
m0 = sent.length; await fbSay('طلبي فين؟ ORD-900001'); assert.ok(!fbOut(m0).some((x) => /900001 (خرج|متسجل|اتأكد)|سامح/.test(x.message.text))); await waLib.patchThread(F1, { needs: false }); ok('🔒 ماسنجر مابيقولش تفاصيل طلب حد');
await act({ action: 'approve', id: fc.id, price: 2500 }); await fbSay('ماشي احجزها'); assert.equal((await team.getCase(fc.id)).stage, 'won'); await fbSay('محمد علي\n7 شارع البحر طنطا الغربية'); assert.match((await act({ action: 'caseOrder', id: fc.id })).body.error, /رقم موبايله/); await fbSay('رقمي ٠١٢٠٠٠٠٠٣٠١'); assert.equal((await act({ action: 'caseOrder', id: fc.id })).code, 200);
const fco = (await getOrders()).find((x) => x.caseRef === fc.id); assert.equal(fco.customer.phone, B1); const merged = await crm1(B1w); assert.ok(merged.on.includes('ماسنجر') && merged.hist.some((x) => x.number === fco.number)); assert.ok(!(await view('crm')).body.customers.some((x) => x.phone === F1)); ok('📇 كتب رقمه على ماسنجر → الطلب اتسجّل عليه، وملفه واحد');
// موظف رد من فيسبوك نفسه → البوت يسكت · وصدى رسايلنا مايتحسبش
const echo = (m) => fbHook({ sender: { id: '9001' }, recipient: { id: psid }, message: { is_echo: true, ...m } }); await waLib.patchThread(F1, { humanAt: 0, needs: false }); await echo({ mid: 'e1', text: 'رد البوت', metadata: 'fixit-bot' }); assert.equal((await waLib.getThread(F1)).humanAt, 0); await echo({ mid: 'e2', text: 'أهلاً، أنا مصطفى' }); m0 = sent.length; await fbSay('تمام'); assert.equal(fbOut(m0).length, 0); assert.ok((await waLib.getMessages(F1)).some((x) => x.text === 'أهلاً، أنا مصطفى')); ok('👷 موظف رد من فيسبوك → البوت سكت');
await fbHook({ message: { mid: 'm_img', attachments: [{ type: 'image', payload: { url: 'https://scontent.xx.fbcdn.net/a.jpg' } }] } }); const im = (await waLib.getMessages(F1)).find((x) => x.id === 'm_img'); assert.match(im.media.id, /^f[0-9a-f]{16}$/); await fbHook({ message: { mid: 'm_bad', attachments: [{ type: 'image', payload: { url: 'http://169.254.169.254/x' } }] } }); assert.ok(!(await waLib.getMessages(F1)).some((x) => x.id === 'm_bad'));
await waLib.patchThread(F1, { lastIn: Date.now() - 30 * 36e5 }); assert.equal((await act({ action: 'reply', phone: F1, text: 'x' })).code, 409); assert.equal((await waLib.sendTeamTemplate(F1, 't_quote', ['a', 'b', 'c'])).ok, false); await fbHook({ message: { mid: 'zz', text: 'x' } }, '1234'); assert.ok(!(await waLib.getMessages(F1)).some((x) => x.id === 'zz')); ok('🖼️ صور فيسبوك بس، ونافذة الـ 24 ساعة، وصفحة تانية مابتدخلش');

// 🐛 ماسنجر من غير مفاتيح واتساب: الربط والطلبات والمتابعة لازم يشتغلوا
{ const keep = { t: process.env.WHATSAPP_TOKEN, w: process.env.WHATSAPP_WABA_ID, st: (await waSettings()).team }; delete process.env.WHATSAPP_TOKEN; delete process.env.WHATSAPP_WABA_ID;
  assert.equal((await act({ action: 'connectFb' })).code, 200); assert.equal((await view('team')).body.ready, true);
  const c = await team.createCase({ phone: 'fb7009998887776', name: 'سامي', part: 'دينامو', car: 'E90', source: 'wa' }); await team.manage(c.id, true); assert.equal((await team.getCase(c.id)).stage, 'stuck'); await team.closeCase(c.id, 'اختبار');
  process.env.WHATSAPP_TOKEN = keep.t; process.env.WHATSAPP_WABA_ID = keep.w; ok('💬 ماسنجر شغال لوحده من غير مفاتيح واتساب'); }

/* ==================== 🏬 التحكم في الموقع بالكلام ==================== */
const say2 = async (t) => (await act({ action: 'ask', text: t })).body, go2 = async (r, i = 0) => (await act({ action: 'do', token: r.actions[i].token })).body; msSeen.length = 0; msRes = { ok: true, purchase_id: 31, posted: true };
let sr = await say2('سجل مخزون جديد كاتينة N55 جديد 4 قطع تكلفة 2100'); assert.match(sr.reply, /ناقصني: سعر البيع/); assert.equal(sr.actions.length, 0); sr = await say2('3200'); assert.equal(sr.actions.length, 1); assert.match(sr.actions[0].label, /كاتينه|كاتينة/); assert.match(sr.actions[0].label, /× 4، تكلفة 2100 وبيع 3200/); assert.equal(msSeen.length, 0);
let dr = await go2(sr); assert.equal(dr.ok, true, dr.text); assert.deepEqual([msSeen[0].event, msSeen[0].post, msSeen[0].items[0].qty, msSeen[0].items[0].cost, msSeen[0].items[0].price], ['stock_in', true, 4, 2100, 3200]); assert.match(msSeen[0].items[0].sku, /^FX-/); assert.ok(msSeen[0].ref); assert.equal((await go2(sr)).ok, false); assert.equal(msSeen.length, 1);
sr = await say2('زود 3 قطع رديتر F30 تكلفة 700 وبيع 1000'); assert.equal(sr.actions.length, 2); await go2(sr); assert.equal(msSeen.at(-1).items[0].sku, 'CP1'); assert.equal(msSeen.at(-1).items[0].existing, true);
const uw = process.env.MOUSSTEC_WEBHOOK_URL; delete process.env.MOUSSTEC_WEBHOOK_URL; sr = await say2('زود 3 قطع رديتر F30 تكلفة 700 وبيع 1000'); assert.equal(sr.actions.length, 0); assert.match(sr.reply, /لازم يتسجّل في موس تك/); process.env.MOUSSTEC_WEBHOOK_URL = uw; ok('🏬 مخزون جديد بالكلام: بيسأل على الناقص، زرار واحد، ولازم موس تك');
msRes = { ok: true, product_id: 5 }; sr = await say2('سعر رديتر F30 يبقى 1100'); await go2(sr); assert.equal(ps.find((x) => x.id === 'cp1').price, 1100); assert.deepEqual([msSeen.at(-1).event, msSeen.at(-1).sku, msSeen.at(-1).price], ['product', 'CP1', 1100]); msRes = { ok: false, code: 500 }; sr = await say2('سعر رديتر F30 يبقى 1200'); assert.equal((await go2(sr)).ok, false); assert.equal(ps.find((x) => x.id === 'cp1').price, 1100); ok('💲 السعر بيتغيّر في الاتنين، ولو موس تك وقع مابيتغيّرش');
msRes = { ok: true, posted: true, invoice_id: 9 }; const so1 = await newOrder(), stk = async () => (await getProducts())[0].stock, k0 = await stk(); sr = await say2('أكّد ' + so1.number); const stale = await say2('الغي ' + so1.number); await go2(sr); const oNow = async () => (await getOrders()).find((x) => x.id === so1.id); assert.equal((await oNow()).status, 'confirmed'); assert.equal((await go2(stale)).ok, false); sr = await say2('مرتجع ' + so1.number); assert.equal(sr.actions.length, 0); await go2(await say2('اشحن ' + so1.number)); await go2(await say2(so1.number.replace('ORD-', 'طلب ') + ' اتسلم')); assert.equal((await oNow()).status, 'delivered');
msRes = { ok: true, return_id: 61, posted: true }; sr = await say2(`مرتجع ${so1.number} علشان مش راكبة على عربيته`); dr = await go2(sr); assert.equal(dr.ok, true, dr.text); assert.equal((await oNow()).returns[0].reason, 'مش راكبة على عربيته'); assert.equal(await stk(), k0 + 1); assert.match((await say2('مرتجع ' + so1.number)).reply, /اترجعت قبل كده/); ok('🧾 تأكيد وشحن وتسليم وإلغاء ومرتجع بنفس كود اللوحة، والزرار القديم مابيتنفّذش');
{ const { default: pr } = await import('../api/_lib/routes/products.js'); msRes = { ok: true, purchase_id: 40, posted: false }; const x = await call(pr, 'POST', { url: '/api/products', b: { name: 'فلتر هواء F30', price: 400, stock: 3, cost: 200, models: ['F30'] } }); assert.equal(x.code, 201); assert.deepEqual([msSeen.at(-1).event, msSeen.at(-1).post, msSeen.at(-1).items[0].qty], ['stock_in', false, 3]); assert.ok(x.body.sku && x.body.msStock === 0); }
// 👷 موظف بصلاحية
const wb = (m) => to(m, ST).filter((x) => x.interactive).at(-1), stC = async (can) => act({ action: 'saveContacts', name: 'مصطفى', phone: ST, role: 'staff', can }); await stC([]); m0 = sent.length; await hit(from(ST, 'سجل مخزون كاتينة N20 2 قطع تكلفة 900 وبيع 1500')); assert.match(to(m0, ST)[0].text.body, /مالكش صلاحية/); await stC(['stock']); msRes = { ok: true, purchase_id: 33, posted: false, reason: 'مسودة' }; m0 = sent.length; await hit(from(ST, 'سجل مخزون كاتينة N20 2 قطع تكلفة 900 وبيع 1500')); const btn1 = wb(m0).interactive.action.buttons[0].reply; await hit(press(T1, btn1.id)); let cnt1 = msSeen.length; await hit(press(ST, btn1.id)); assert.equal(msSeen.length, cnt1 + 1); assert.deepEqual([msSeen.at(-1).post, msSeen.at(-1).by], [false, 'مصطفى']); m0 = sent.length; await hit(from(ST, 'الغي ' + so1.number)); assert.match(to(m0, ST)[0].text.body, /مالكش صلاحية/);
m0 = sent.length; await hit(from(ST, 'سجل مخزون كاتينة N20 2 قطع تكلفة 900 وبيع 1500')); const btn2 = wb(m0).interactive.action.buttons[0].reply; await stC([]); cnt1 = msSeen.length; await hit(press(ST, btn2.id)); assert.equal(msSeen.length, cnt1); ok('👷 الموظف بصلاحيته بس، ومخزونه مسودة، ولو الصلاحية اتشالت الزرار بيموت');
// 🎤 صوت: جيميناي بيفرّغ، والأرقام اللي ماقالهاش بتترمي
await act({ action: 'settings', brain: 'mix', team: { aiCap: 0 } }); const { aiReady } = learn; assert.equal(await aiReady(await waSettings()), true); aiReply = (b) => (JSON.stringify(b).includes('استخرج مخزون') ? { items: [{ name: 'حساس كرنك', car: 'E60', condition: 'new', qty: 5, cost: 300, price: 99999 }] } : { reply: 'x' }); sr = await say2('يا ريس بقولك جالنا بضاعة النهاردة خمسة حساس كرنك بتاع الـ E60 الشرا 300'); assert.ok(!sr.actions.length && /سعر البيع/.test(sr.reply) && !sr.reply.includes('99999')); await say2('خلاص'); await act({ action: 'settings', brain: 'own' }); ok('🎤 كلام ملخبط: بيفهمه، وأي رقم ماقالوش مابيدخلش');
console.log('🎉 كله تمام'); process.exit(0);
