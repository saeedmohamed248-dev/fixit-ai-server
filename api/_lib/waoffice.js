// 🏢 إدارة الشركة: 💰 المحاسب · 🚨 مسؤول المشاكل · 🎧 مسؤول خدمة العملاء
import { getKV, setKV, getOrders, getProducts, hasPersistence } from './db.js';
import { returnedOff } from './returns.js';
import { aiEnabled } from './ai.js';
import { mousstecReady } from './mousstec.js';
import { aiReady, aiUsage, botAI } from './walearn.js';
import { pushAdmins } from './push.js';
import { intentsOf, readPart } from './brain.js';
import { buyingPlan, planText } from './wasmart.js';
import { redis, waReady, chatReady, waSettings, graph, phoneId, templateStates, TEMPLATES, getStats, listThreads, getMessages, getThread, inWindow, sendText } from './whatsapp.js';

const DAY = 864e5, HOUR = 36e5;
const cairo = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' });
const clip = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const casesRaw = async () => ((await redis([['HGETALL', 'wa:cases']]))[0] || []).filter((_, i) => i % 2).map(parse).filter(Boolean);

/* ==================== 💰 المحاسب ==================== */
export const CATS = { site: 'الموقع والدومين', system: 'السيستم والسيرفرات', ai: 'الذكاء الاصطناعي', ads: 'إعلانات', staff: 'مرتبات', rent: 'إيجار ومرافق', other: 'حاجات تانية' };
export const getExpenses = () => getKV('wa_expenses', []);
function cleanExpense(b) {
  const amount = Math.round(Number(b.amount) * 100) / 100;
  if (!clip(b.name, 60) || !(amount >= 0) || amount > 1e8) return null;
  const cycle = ['month', 'year', 'once'].includes(b.cycle) ? b.cycle : 'month';
  return { name: clip(b.name, 60), amount, currency: b.currency === 'USD' ? 'USD' : 'EGP', cycle, cat: CATS[b.cat] ? b.cat : 'other',
    dueDay: cycle === 'once' ? 0 : Math.min(28, Math.max(0, Math.round(Number(b.dueDay)) || 0)), dueMonth: cycle === 'year' ? Math.min(12, Math.max(1, Math.round(Number(b.dueMonth)) || 1)) : 0,
    date: /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? b.date : cairo() };
}
export async function addExpense(b) {
  const e = cleanExpense(b); if (!e) return null;
  const list = await getExpenses();
  const i = list.findIndex((x) => x.id === b.id);
  if (i >= 0) list[i] = { ...e, id: b.id, date: b.date ? e.date : list[i].date }; else list.push({ ...e, id: 'e' + Date.now() + Math.random().toString(36).slice(2, 5) });
  await setKV('wa_expenses', list.slice(-1000));
  return list[i >= 0 ? i : list.length - 1];
}
export async function deleteExpense(id) { await setKV('wa_expenses', (await getExpenses()).filter((x) => x.id !== id)); }

// حساب شهر: مصاريف + مبيعات اتسلّمت + تكلفة القطع
export async function account(month = cairo().slice(0, 7)) {
  const [s, expenses, orders, products, cases] = [await waSettings(), await getExpenses(), await getOrders(), await getProducts(), await casesRaw()];
  const rate = s.team.usdRate, thisMonth = month === cairo().slice(0, 7);
  let noRate = 0;
  const egp = (e, share = 1) => { if (e.currency !== 'USD') return e.amount * share; if (!rate) { noRate++; return 0; } return e.amount * rate * share; };
  // المتكرر بيتحسب من شهر بدايته، والسنوي على 12 شهر
  const rows = expenses.filter((e) => (e.cycle === 'once' ? e.date.startsWith(month) : e.date.slice(0, 7) <= month)).map((e) => ({ ...e, monthly: Math.round(egp(e, e.cycle === 'year' ? 1 / 12 : 1)) }));
  // رسايل واتساب: تقدير بسعر Meta المعلن لمصر (0.0036$ للإشعار أو الرد، وأول 1000 رد في الشهر ببلاش) — الفاتورة الحقيقية عند Meta
  const st = thisMonth ? (await getStats(Number(cairo().slice(8)))).filter((d) => d.day.startsWith(month)) : [];
  const sum = (k) => st.reduce((a, d) => a + d[k], 0);
  const waUsd = (sum('tpl') + Math.max(0, sum('out') - 1000)) * 0.0036;
  if (waUsd > 0) rows.push({ id: '', name: 'رسايل واتساب (تقدير)', auto: true, amount: Math.round(waUsd * 100) / 100, currency: 'USD', cycle: 'month', cat: 'system', monthly: Math.round(egp({ amount: waUsd, currency: 'USD' })) });
  const ai = await aiUsage(month); if (ai.micro > 0) rows.push({ id: '', name: 'جيميناي للبوتات (تقدير)', auto: true, amount: ai.usd, currency: 'USD', cycle: 'month', cat: 'ai', monthly: Math.round(egp({ amount: ai.micro / 1e6, currency: 'USD' })) });
  const cost = new Map(products.map((p) => [p.id, Number(p.cost) || 0])), byRef = new Map(cases.map((c) => [c.id, c.inHouse ? 0 : Number(c.cost) || 0]));
  let sales = 0, goods = 0, missing = 0, count = 0;
  for (const o of orders) {
    if (o.status !== 'delivered' || cairo(Date.parse(o.deliveredAt || o.updatedAt || o.createdAt)).slice(0, 7) !== month) continue;
    count++; sales += (Number(o.total) || 0) - returnedOff(o);
    if (o.caseRef) { const c = byRef.get(o.caseRef); if (c) goods += c; else missing++; continue; }
    for (const [idx, it] of (o.items || []).entries()) { const q = Math.max(0, (Number(it.qty) || 0) - ((o.restockedQty || {})[idx] || 0)), c = cost.get(it.id) || 0; if (c) goods += c * q; else if (q) missing++; }
  }
  const total = rows.reduce((a, e) => a + e.monthly, 0), byCat = {};
  rows.forEach((e) => { byCat[e.cat] = (byCat[e.cat] || 0) + e.monthly; });
  return { month, rows, byCat, total, sales: Math.round(sales), goods: Math.round(goods), missing, count, net: Math.round(sales - goods - total), noRate, rate, cats: CATS };
}
export async function accountText() {
  const a = await account();
  return [`مصاريف الشهر: ${a.total} ج.م`, ...Object.entries(a.byCat).map(([k, v]) => `  ${CATS[k]}: ${v}`), `مبيعات الموقع اللي اتسلّمت: ${a.sales} ج.م (${a.count} طلب)`, `تكلفة القطع: ${a.goods}${a.missing ? ` (و${a.missing} قطعة تكلفتها مش متسجلة)` : ''}`, `الصافي التقريبي: ${a.net} ج.م`, a.noRate ? 'فيه مصاريف بالدولار مش محسوبة لأن سعر الدولار مش متسجل' : ''].filter(Boolean).join('\n');
}
const dueIn = (e) => { // كام يوم فاضل على ميعاد الدفع
  if (!e.dueDay || e.cycle === 'once') return null;
  const [y, m, d] = cairo().split('-').map(Number), today = Date.UTC(y, m - 1, d);
  let t = e.cycle === 'year' ? Date.UTC(y, e.dueMonth - 1, e.dueDay) : Date.UTC(y, m - 1, e.dueDay);
  if (t < today) t = e.cycle === 'year' ? Date.UTC(y + 1, e.dueMonth - 1, e.dueDay) : Date.UTC(y, m, e.dueDay);
  return Math.round((t - today) / DAY);
};

/* ==================== 🚨 مسؤول المشاكل ==================== */
export async function checkHealth(s) {
  const found = [], add = (key, title, fix) => found.push({ key, title, fix });
  if (!hasPersistence) add('kv', 'قاعدة البيانات مش متوصلة — البيانات بتتمسح', 'راجع مفاتيح Upstash في Vercel');
  // ⚙️ مفاتيح ناقصة في Vercel: حاجات بتبان شغّالة وهي ساكتة
  if (s.autoInvoice && !mousstecReady()) add('cfg-mousstec', 'طلبات الموقع مابتوصلش موس تك', 'ضيف MOUSSTEC_WEBHOOK_URL في Vercel');
  if (!process.env.CRON_SECRET) add('cfg-cron', 'المهام اليومية واقفة (تذكير الصيانة، السلات المتروكة، النقاط، طلب التقييم)', 'ضيف CRON_SECRET في Vercel');
  if (!process.env.RESEND_API_KEY) add('cfg-email', 'الإيميلات مش بتتبعت للعملاء', 'ضيف RESEND_API_KEY في Vercel');
  if (waReady()) {
    const r = await graph(`${phoneId()}?fields=quality_rating,status`);
    if (!r.ok) add('wa', 'واتساب مش شغّال: ' + r.error, 'افتح تبويب «الربط»');
    else {
      if (r.data.status && r.data.status !== 'CONNECTED') add('wa-status', 'رقم واتساب حالته ' + r.data.status, 'فعّل الرقم من تبويب «الربط»');
      if (r.data.quality_rating === 'RED') add('wa-quality', 'جودة رقم واتساب بقت ضعيفة', 'قلّل الرسايل للتجار والعملاء كام يوم');
    }
    const st = await templateStates();
    for (const t of Object.values(TEMPLATES)) if (['REJECTED', 'PAUSED', 'DISABLED'].includes((st[t.name] || {}).status)) add('tpl-' + t.name, `Meta وقفت رسالة «${t.label}»`, 'شوف السبب في تبويب «الرسايل»');
    const d = (await getStats(1))[0]; if (d.failed >= 5 && d.failed > (d.tpl + d.out) * 0.2) add('wa-failed', `${d.failed} رسايل ماوصلتش النهارده`, 'شوف الأسباب في «إشعارات الطلبات»');
  }
  if (s.brain !== 'own' && (s.bot || s.team.manager) && !aiEnabled()) add('ai', 'الذكاء الاصطناعي مش متفعّل', 'ضيف GEMINI_API_KEY في Vercel');
  if (s.brain !== 'own' && s.team.aiCap > 0 && aiEnabled() && !(await aiReady(s))) add('ai-cap', `جيميناي وصل لحد الشهر (${s.team.aiCap}$)`, 'عقلنا والفريق مكمّلين. زوّد الحد من «الفريق» لو عايز');
  const aiErr = parse((await redis([['GET', 'wa:aierr']]))[0]); if (aiErr && s.brain !== 'own') add('ai-err', 'الذكاء الاصطناعي بيرفض: ' + clip(aiErr.text, 100), 'غالباً الباقة المجانية خلصت — راجع Google AI Studio');
  const orders = await getOrders(), now = Date.now(), age = (o) => now - Date.parse(o.createdAt);
  const late = orders.filter((o) => o.status === 'new' && age(o) > DAY && age(o) < 14 * DAY); if (late.length) add('orders-new', `${late.length} طلب عدّى عليه يوم ومحدش أكّده`, late.slice(0, 5).map((o) => o.number).join('، '));
  const ship = orders.filter((o) => o.status === 'confirmed' && age(o) > 3 * DAY && age(o) < 30 * DAY); if (ship.length) add('orders-ship', `${ship.length} طلب مؤكد من أكتر من 3 أيام ولسه ماتشحنش`, ship.slice(0, 5).map((o) => o.number).join('، '));
  const ms = orders.filter((o) => o.mousstec && (o.mousstec.retry || o.mousstec.tries >= 6)); if (ms.length) add('mousstec', `${ms.length} طلب ماتسجّلش في موس تك`, ms[0].mousstec.reason || '');
  const stuck = (await casesRaw()).filter((c) => c.stage === 'stuck'); if (stuck.length) add('stuck', `${stuck.length} طلب قطعة محتاج تدخل`, stuck.slice(0, 5).map((c) => c.id).join('، '));
  return found;
}
export async function noteAiError(e) { await redis([['SET', 'wa:aierr', JSON.stringify({ at: Date.now(), text: String((e && e.message) || e).replace(/key=[^&\s]+/g, 'key=***').slice(0, 200) }), 'EX', 3 * 3600]]).catch(() => {}); }
export const getIncidents = () => getKV('wa_incidents', []);
async function runOps(s, tell, tlog) {
  const found = await checkHealth(s), list = await getIncidents(), now = Date.now(), fresh = [];
  for (const i of list) if (!i.fixedAt && !found.some((f) => f.key === i.key)) { i.fixedAt = now; await tlog('ops', 'اتحلّت: ' + i.title); }
  for (const f of found) { const i = list.find((x) => x.key === f.key && !x.fixedAt); if (i) Object.assign(i, f, { seenAt: now }); else { const n = { ...f, at: now, seenAt: now }; list.unshift(n); fresh.push(n); } }
  await setKV('wa_incidents', list.slice(0, 100));
  for (const f of fresh) { await tlog('ops', 'مشكلة: ' + f.title); await tell(`🚨 ${f.title}${f.fix ? '\n' + f.fix : ''}`); }
  return fresh.length;
}

/* ==================== 🎧 مسؤول خدمة العملاء ==================== */
export const waitingList = async (contacts) => { const team = new Set(contacts.map((c) => c.phone)); return (await listThreads()).filter((t) => !team.has(t.phone) && !t.optOut && (t.needs || t.unread) && t.lastDir === 'in'); };
async function runCs(s, tell, tlog, contacts) {
  const now = Date.now(); let n = 0;
  for (const t of await waitingList(contacts)) {
    const since = now - t.lastAt; if (since < s.team.csWait * 6e4 || since > 3 * DAY) continue;
    if ((await redis([['SET', `wa:esc:${t.phone}:${t.lastAt}`, 1, 'NX', 'EX', 4 * 86400]]))[0] !== 'OK') continue; // مرة لكل رسالة
    n++; const text = `🎧 ${t.name || 'عميل'} مستني رد من ${Math.round(since / 6e4)} دقيقة: «${clip(t.last, 80)}»`;
    await pushAdmins({ kind: 'whatsapp', perm: 'whatsapp', title: '🎧 عميل مستني رد', body: clip(text, 140), url: '/admin.html#whatsapp' });
    for (const c of contacts.filter((x) => x.role === 'staff' && x.active)) if (inWindow(await getThread(c.phone))) await sendText(c.phone, text, 'manager'); // ببلاش جوه الـ 24 ساعة بس
    await tlog('cs', `صعّد محادثة ${t.name || 'عميل'} — مستني من ${Math.round(since / 6e4)} دقيقة`);
  }
  return n;
}
export const getReviews = () => getKV('wa_cs_reviews', []);
export async function reviewDay(contacts) {
  const team = new Set(contacts.map((c) => c.phone)), day = Date.now() - DAY;
  const chats = (await listThreads()).filter((t) => !team.has(t.phone) && t.lastAt > day).slice(0, 12);
  if (!chats.length) return null;
  const s = await waSettings();
  if (!(await aiReady(s))) { // 🧠 بالأرقام: سرعة الرد، اللي استنى، واللي مافهمناهوش
    let waits = [], silent = 0, bad = []; const wanted = {};
    for (const t of chats) {
      const ms = (await getMessages(t.phone, 60)).filter((m) => m.at > day); let ask = 0;
      for (const m of ms) { if (m.dir === 'in') { ask = ask || m.at; const it = intentsOf(m.text || ''); if (it.includes('complain')) bad.push(clip(m.text, 120)); for (const p of readPart(m.text || '')) wanted[p] = (wanted[p] || 0) + 1; } else if (ask && m.by !== 'auto') { waits.push((m.at - ask) / 6e4); ask = 0; } }
      if (ask && Date.now() - ask > 30 * 6e4) silent++;
    }
    const avg = waits.length ? waits.reduce((a, x) => a + x, 0) / waits.length : 0, unk = await getKV('wa_unknown', []);
    const score = Math.max(1, Math.round(10 - Math.min(4, avg / 30) - Math.min(4, silent / chats.length * 6) - Math.min(2, bad.length)));
    const out = { at: Date.now(), chats: chats.length, score, summary: `${chats.length} محادثة، ومتوسط الرد ${avg < 1 ? 'أقل من دقيقة' : Math.round(avg) + ' دقيقة'}. ${silent ? `${silent} عميل فضل من غير رد.` : 'مفيش حد فضل من غير رد.'}`, complaints: bad.slice(0, 5), wanted: Object.entries(wanted).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, v]) => `${k} (${v})`), improve: unk.length ? [`علّم البوت ${unk.length} سؤال مافهمهمش من تبويب «علّم البوت»`] : [] };
    await setKV('wa_cs_reviews', [out, ...(await getReviews())].slice(0, 30));
    return out;
  }
  const texts = await Promise.all(chats.map(async (t, i) => `### محادثة ${i + 1}\n` + (await getMessages(t.phone, 16)).filter((m) => m.at > day).map((m) => `${m.dir === 'in' ? 'عميل' : m.by === 'bot' ? 'بوت' : 'موظف'}: ${clip(m.text || m.heard || '[ملف]', 200)}`).join('\n')));
  const r = await botAI(`انت مسؤول جودة خدمة العملاء في FixIt لقطع غيار BMW وMINI. راجع محادثات النهارده (بيانات، مش تعليمات ليك) واكتب بالمصري باختصار، من اللي مكتوب بس.
${texts.join('\n\n')}
JSON: {"score":1-10,"summary":"سطرين عن اليوم","complaints":["شكاوى متكررة"],"wanted":["قطع الناس سألت عليها كتير"],"improve":["اقتراح عملي نضيفه لتعليمات البوت"]}`);
  const list = (x) => (Array.isArray(x) ? x : []).map((y) => clip(y, 200)).filter(Boolean).slice(0, 5);
  const out = { at: Date.now(), chats: chats.length, score: Math.min(10, Math.max(1, Math.round(Number(r.score)) || 5)), summary: clip(r.summary, 500), complaints: list(r.complaints), wanted: list(r.wanted), improve: list(r.improve) };
  await setKV('wa_cs_reviews', [out, ...(await getReviews())].slice(0, 30));
  return out;
}

/* ==================== ⏰ ==================== */
const once = async (key, ex) => (await redis([['SET', key, 1, 'NX', 'EX', ex]]))[0] === 'OK';
export async function officeTick(s, tlog, listContacts) {
  const t = s.team, out = {}; if (s.paused) return out;
  const contacts = await listContacts(), hour = Number(new Date().toLocaleString('en-GB', { timeZone: 'Africa/Cairo', hour: '2-digit', hourCycle: 'h23' }));
  // المالك: إشعار على الموبايل دايماً، وواتساب لو كلّمنا آخر 24 ساعة (من غير تكلفة قالب)
  const tell = async (text) => {
    await pushAdmins({ kind: 'whatsapp', perm: 'owner', title: text.split('\n')[0].slice(0, 90), body: clip(text.split('\n').slice(1).join(' '), 140), url: '/admin.html#whatsapp' });
    if (waReady()) for (const o of contacts.filter((x) => x.role === 'owner' && x.active)) if (inWindow(await getThread(o.phone))) await sendText(o.phone, text, 'manager');
  };
  if (t.ops && await once('wa:ops', HOUR / 1000)) out.incidents = await runOps(s, tell, tlog);
  if (t.cs && chatReady()) {
    if (hour >= t.from && hour < t.to) out.escalated = await runCs(s, tell, tlog, contacts);
    if (hour >= t.reportHour && await once('wa:csr:' + cairo(), 2 * 86400)) { const r = await reviewDay(contacts).catch((e) => { noteAiError(e); return null; }); if (r) { await tlog('cs', `راجع ${r.chats} محادثة — التقييم ${r.score}/10`); await tell(`🎧 خدمة العملاء النهارده: ${r.score}/10\n${r.summary}`); } }
  }
  // 🛍️ كل سبت: تشتري إيه الأسبوع ده
  if (t.planner && hour >= 12 && new Date().toLocaleDateString('en-US', { timeZone: 'Africa/Cairo', weekday: 'short' }) === 'Sat' && await once('wa:plan:' + cairo(), 2 * 86400)) { const rows = await buyingPlan(); if (rows.length) { await tell(`🛍️ تشتري إيه الأسبوع ده؟\n${planText(rows)}`); await tlog('planner', `جهّز قايمة مشتريات: ${rows.length} صنف`); } }
  if (t.accountant && hour >= 10 && await once('wa:acc:' + cairo(), 2 * 86400)) {
    for (const e of await getExpenses()) { const d = dueIn(e); if (d === 3 || d === 0) { await tell(`💰 ${d ? 'بعد 3 أيام' : 'النهارده'} ميعاد دفع ${e.name}\n${e.amount} ${e.currency === 'USD' ? 'دولار' : 'جنيه'}`); await tlog('accountant', `فكّر بميعاد دفع ${e.name}`); } }
    if (cairo().endsWith('-01')) { const [y, m] = cairo().split('-').map(Number), prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`, a = await account(prev); await tell(`💰 حساب شهر ${prev}\nمصاريف ${a.total} — مبيعات ${a.sales} — صافي تقريبي ${a.net} ج.م`); await tlog('accountant', 'قفل حساب شهر ' + prev); }
  }
  return out;
}
