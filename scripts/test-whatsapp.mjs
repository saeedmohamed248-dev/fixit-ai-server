// 🧪 اختبار واتساب من الأول للآخر بسيرفر Meta وهمي — node scripts/test-whatsapp.mjs
import http from 'http';
import crypto from 'crypto';
import assert from 'assert/strict';

const sent = []; let tplStatus = 'PENDING', submitted = new Set(), failNext = null, aiReply = { reply: 'أيوة متاح بـ 100 ج.م' }, aiSeen = [];
const fake = http.createServer((req, res) => {
  let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => {
    const b = d ? JSON.parse(d) : {}, j = (o, s = 200) => { res.statusCode = s; res.end(JSON.stringify(o)); };
    if (b.status === 'read') return j({ success: true });
    if (req.url.includes('/messages') && req.method === 'POST') { if (failNext) { const e = failNext; failNext = null; return j({ error: { code: e, message: 'x' } }, 400); } sent.push(b); return j({ messages: [{ id: 'wamid.' + sent.length }] }); }
    if (req.url.includes('/message_templates') && req.method === 'POST') { submitted.add(b.name); assert.ok(!/\{\{\d\}\}\s*$/.test(b.components[0].text), 'متغير في آخر القالب: ' + b.name); return j({ id: '1' }); }
    if (req.url.includes('/message_templates')) return j({ data: [...submitted].map((name) => ({ name, status: tplStatus, category: 'UTILITY', language: 'ar' })) });
    j({ display_phone_number: '+20 10 00000000', verified_name: 'FixIt', quality_rating: 'GREEN', status: 'CONNECTED' });
  });
}).listen(0); await new Promise((r) => fake.once('listening', r));
Object.assign(process.env, { ADMIN_TOKEN: 'owner-token', AUTH_SECRET: 'auth', GEMINI_API_KEY: 'k', WHATSAPP_GRAPH_BASE: 'http://127.0.0.1:' + fake.address().port, WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: '111', WHATSAPP_WABA_ID: '222', WHATSAPP_APP_SECRET: 'sec', WHATSAPP_VERIFY_TOKEN: 'vt' });
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o) => { if (String(u).includes('generativelanguage')) { aiSeen.push(JSON.parse(o.body)); return Promise.resolve(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(typeof aiReply === 'function' ? aiReply(JSON.parse(o.body)) : aiReply) }] } }] }))); } return realFetch(u, o); };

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
await call(wa, 'POST', { b: { action: 'settings', on: true } });
const s1 = await call(wa, 'POST', { b: { action: 'submitTemplates' } }); assert.equal(s1.body.sent, 12);
assert.equal((await call(wa, 'POST', { b: { action: 'submitTemplates' } })).body.sent, 0);
await newOrder(); assert.equal(sent.length, 0); ok('من غير موافقة Meta مفيش إرسال');
tplStatus = 'APPROVED'; await call(wa, 'POST', { b: { action: 'refreshTemplates' } });
const o = await newOrder(); assert.equal(sent.length, 1); assert.equal(sent[0].to, '201000000001'); assert.equal(sent[0].template.name, 'fixit_order_received');
await setStatus(o, 'confirmed'); await setStatus(o, 'confirmed'); assert.equal(sent.length, 2);
await setStatus(o, 'shipped'); await setStatus(o, 'confirmed'); await setStatus(o, 'shipped'); assert.equal(sent.length, 3); ok('كل حالة مرة واحدة بس');
failNext = 131026; const o2 = await newOrder(); assert.ok(o2.number);
await hit({ metadata: { phone_number_id: '111' }, statuses: [{ id: 'wamid.1', status: 'read' }, { id: 'wamid.1', status: 'delivered' }, { id: 'wamid.1', status: 'delivered' }] });
const log = (await call(wa, 'GET', { q: { view: 'log' } })).body; assert.equal(log[0].status, 'failed'); assert.equal(log.find((x) => x.id === 'wamid.1').status, 'read');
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
m0 = sent.length; await hit(from(T1, 'بألف وخمسمية جديدة')); assert.equal((await team.getAsks(id)).find((a) => a.phone === T1).price, undefined); // مكتوب بالحروف → نأكّد
assert.ok(to(m0, T1)[0].text.body.includes('اكتبهالي')); await hit(from(T1, 'موجودة بـ ١٬٥٠٠ جديدة')); assert.equal((await team.getAsks(id)).find((a) => a.phone === T1).price, 1500); assert.equal((await team.getCase(id)).stage, 'traders');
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
console.log('🎉 كله تمام'); process.exit(0);
