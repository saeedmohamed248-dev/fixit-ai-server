// 🧪 اختبار واتساب من الأول للآخر بسيرفر Meta وهمي — node scripts/test-whatsapp.mjs
import http from 'http';
import crypto from 'crypto';
import assert from 'assert/strict';

const sent = []; let tplStatus = 'PENDING', submitted = new Set(), failNext = null, aiReply = 'أيوة متاح بـ 100 ج.م', aiSeen = [];
const fake = http.createServer((req, res) => {
  let d = ''; req.on('data', (c) => (d += c)); req.on('end', () => {
    const b = d ? JSON.parse(d) : {}, j = (o, s = 200) => { res.statusCode = s; res.end(JSON.stringify(o)); };
    if (req.url.includes('/messages') && req.method === 'POST') { if (failNext) { const e = failNext; failNext = null; return j({ error: { code: e, message: 'x' } }, 400); } sent.push(b); return j({ messages: [{ id: 'wamid.' + sent.length }] }); }
    if (req.url.includes('/message_templates') && req.method === 'POST') { submitted.add(b.name); return j({ id: '1' }); }
    if (req.url.includes('/message_templates')) return j({ data: [...submitted].map((name) => ({ name, status: tplStatus, category: 'UTILITY', language: 'ar' })) });
    j({ display_phone_number: '+20 10 00000000', verified_name: 'FixIt', quality_rating: 'GREEN', status: 'CONNECTED' });
  });
}).listen(0); await new Promise((r) => fake.once('listening', r));
Object.assign(process.env, { ADMIN_TOKEN: 'owner-token', AUTH_SECRET: 'auth', GEMINI_API_KEY: 'k', WHATSAPP_GRAPH_BASE: 'http://127.0.0.1:' + fake.address().port, WHATSAPP_TOKEN: 't', WHATSAPP_PHONE_ID: '111', WHATSAPP_WABA_ID: '222', WHATSAPP_APP_SECRET: 'sec', WHATSAPP_VERIFY_TOKEN: 'vt' });
const realFetch = globalThis.fetch;
globalThis.fetch = (u, o) => { if (String(u).includes('generativelanguage')) { aiSeen.push(JSON.parse(o.body)); return Promise.resolve(new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: aiReply }] } }] }))); } return realFetch(u, o); };

const { default: wa } = await import('../api/_lib/routes/whatsapp.js');
const { default: orders } = await import('../api/_lib/routes/orders.js');
const hook = await import('../api/whatsapp-webhook.js');
const { getProducts } = await import('../api/_lib/db.js');
const { signToken } = await import('../api/_lib/auth.js');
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
const s1 = await call(wa, 'POST', { b: { action: 'submitTemplates' } }); assert.equal(s1.body.sent, 6);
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
const v = msg('عندكم تيل فرامل F30؟'); await hit(v); await hit(v); assert.equal(sent.length, c + 1); assert.equal(sent.at(-1).text.body, aiReply); ok('البوت بيرد مرة واحدة حتى لو Meta كررت');
const sys = aiSeen.at(-1).systemInstruction.parts[0].text; assert.ok(sys.includes(o.number)); 
(await getProducts())[0].cost = 98765; assert.ok(!(await buildPrompt('201000000001', [{ dir: 'in', text: (await getProducts())[0].name }], '')).includes('98765'));
assert.ok(!(await buildPrompt('201099999999', [{ dir: 'in', text: 'طلبي فين' }], '')).includes(o.number)); ok('البوت بيشوف طلبات صاحب الرقم بس ومن غير التكلفة');
c = sent.length; await Promise.all([hit(msg('سؤال 1')), new Promise((r) => setTimeout(r, 300)).then(() => hit(msg('سؤال 2')))]); assert.equal(sent.length, c + 1); ok('رسايل ورا بعض = رد واحد');
aiReply = 'هخلي حد يكلمك [[HANDOFF]]'; await hit(msg('عايز ارجع القطعة')); assert.equal(sent.at(-1).text.body, 'هخلي حد يكلمك');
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
const { sendTemplate } = await import('../api/_lib/whatsapp.js'); const { reviewKey } = await import('../api/_lib/routes/reviews.js');
await sendTemplate('201000000001', 'review', o); assert.equal(sent.at(-1).template.components[1].parameters[0].text, `${o.number}.${reviewKey(o.number)}`); ok('توقيع رابط التقييم مطابق للموقع');
console.log('🎉 كله تمام'); process.exit(0);
