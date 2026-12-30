// 👥 سجل العملاء + 📊 كسبنا ولا خسرنا
import { getOrders, getRequests, getUsers, getAbandonedCarts, getProducts } from './db.js';
import { returnedOff } from './returns.js';
import { isFb } from './messenger.js';
import { WHY } from './brain.js';
import { redis, waPhone, localPhone, listThreads, getStats } from './whatsapp.js';
import { listCases, listContacts } from './wateam.js';

const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
export const LABELS = { retail: 'تجزئة', workshop: 'ورشة', wholesale: 'جملة', trader: 'تاجر', vip: 'مميز' };
// منين جه؟ — إعلان واتساب، أو مصدر أول طلب على الموقع
const SRC = [[/^(fb|facebook|meta)/, 'فيسبوك'], [/^(ig|instagram)/, 'إنستجرام'], [/^(tiktok|tt)/, 'تيك توك'], [/^(google|gads|adwords|youtube|yt)/, 'جوجل'], [/^(wa|whatsapp)/, 'واتساب'], [/^(direct|none)?$/, 'مباشر']];
export function sourceOf(attr) {
  if (!attr || !attr.src) return null;
  const hit = SRC.find(([re]) => re.test(attr.src)), paid = /cpc|ppc|paid|ads?\b|cpm/.test(attr.med || '') || Boolean(attr.camp);
  return { name: hit ? hit[1] : attr.src, paid, camp: attr.camp || '' };
}
export async function saveCustomer(phone, b, by) {
  const cur = parse((await redis([['HGET', 'wa:crm', phone]]))[0]) || {};
  if ('label' in b) cur.label = LABELS[b.label] ? b.label : '';
  if ('why' in b) cur.why = WHY[b.why] ? b.why : '';
  if ('note' in b) cur.note = String(b.note || '').trim().slice(0, 600);
  Object.assign(cur, { by, at: Date.now() });
  await redis([['HSET', 'wa:crm', phone, JSON.stringify(cur)]]);
  return cur;
}
// عمل إيه لحد دلوقتي، والخطوة الجاية المقترحة
function journey(c, stage) {
  const days = (Date.now() - c.last) / 864e5, is = (state, next) => ({ state, next });
  if (c.open) return is('عنده طلب شغّال', '');
  if (stage === 'won') return is('وافق على السعر', 'اعمله الطلب');
  if (stage === 'quoted') return is('السعر عنده', 'تابعه: لسه محتاجها؟');
  if (['new', 'staff', 'traders', 'review', 'stuck'].includes(stage)) return is('مستني سعر', stage === 'stuck' ? 'الطلب واقف، ادخله' : '');
  if (c.carts) return is('ساب سلة على الموقع', 'فكّره بالسلة');
  if (c.orders > 1) return is('عميل دايم', days > 60 ? 'سكت من شهرين، كلّمه' : '');
  if (c.orders === 1) return is('اشترى مرة', days > 45 ? 'اسأله على عربيته' : '');
  if (c.cancelled) return is('طلب ولغى', 'اعرف ليه لغى');
  if (c.quoted) return is('خد سعر ومااشتراش', 'اعرف السعر كان غالي ولا لقاها بره');
  if (c.asks) return is('سأل بس', days < 14 ? 'لسه سخن، تابعه' : '');
  return is('سجّل على الموقع بس', '');
}
const RET = { wrong: 'مش مناسبة لعربيته', defect: 'فيها عيب', damaged: 'وصلت مكسورة', changed: 'غيّر رأيه', other: 'سبب تاني' };
const KIND = { refund: 'استرجاع', exchange: 'استبدال', warranty: 'ضمان' };
const num = (x) => Number(x) || 0, clip = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// المرتجعات على الطلب: كام، ليه، امتى، ورجعله كام
export const returnsOf = (o) => [...(o.returns || []), o.returnRequest].filter(Boolean).map((r) => ({
  order: o.number, at: Date.parse(r.at || r.decidedAt || o.createdAt), kind: KIND[r.kind] || 'استرجاع', items: clip((r.items || []).map((i) => `${i.name}${i.qty > 1 ? ' ×' + i.qty : ''}`).join('، '), 160) || 'الطلب كله',
  code: r.reasonKind || '', why: clip(r.reason || RET[r.reasonKind] || 'السبب مش متسجل', 160), status: r.status || 'pending', money: num(r.credit) + num(r.refunded), from: r.msRef ? 'موس تك' : '' }));
// دفع كام فعلاً: اتسلّم أو اتأكد دفعه، والعربون لوحده لو لسه
const paidOf = (o) => (o.status === 'cancelled' ? 0 : o.paid || o.status === 'delivered' ? num(o.total) - returnedOff(o) : o.depositPaidAt ? num(o.deposit) : 0);
// مكسب الطلب من غير الشحن ورسوم الفيزا — null = التكلفة مش متسجلة
function profitOf(o, cost, caseCost) {
  if (!(o.paid || o.status === 'delivered') || o.status === 'cancelled') return 0;
  const net = num(o.total) + num(o.creditUsed) - num(o.shipping) - num(o.cardFee) - returnedOff(o);
  if (o.caseRef) { const c = caseCost.get(o.caseRef); if (!c) return null; const q = num((o.items || [])[0] && o.items[0].qty) || 1, back = num((o.restockedQty || {})[0]); return net - c * Math.max(0, q - back) / q; }
  let t = 0; for (const [i, it] of (o.items || []).entries()) { const q = Math.max(0, num(it.qty) - num((o.restockedQty || {})[i])); if (!q) continue; const c = num(it.cost) || cost.get(it.id) || 0; if (!c) return null; t += c * q; }
  return net - t;
}
// 🎯 جاد ولا بيسأل بس؟ — حكم بأسباب مكتوبة، مش إحساس. والمالك يقدر يغيّر التصنيف بإيده
function serious(c, live) {
  const is = (k, l, ...why) => ({ level: k, levelName: l, levelWhy: why.filter(Boolean).join('، ') }), rate = c.orders ? c.returns / c.orders : 0;
  if (c.cancelled >= 2 && c.cancelled > c.orders) return is('cancels', 'بيطلب ويلغي', `لغى ${c.cancelled} طلب`, c.orders && `وكمّل ${c.orders}`);
  if (c.orders && c.returns >= 2 && rate >= 0.5) return is('returns', 'بيشتري وبيرجّع كتير', `رجّع ${c.returns} من ${c.orders} طلب`);
  if (c.orders) return is('serious', 'جاد وبيدفع', `اشترى ${c.orders} مرة`, c.cancelled && `ولغى ${c.cancelled}`);
  if (live) return is('serious', 'جاد', 'وافق على سعر');
  if (c.quoted >= 2) return is('asker', 'بيسأل كتير ومابيشتريش', `خد ${c.quoted} أسعار ومااشتراش`);
  if (c.asks >= 4) return is('asker', 'بيسأل كتير ومابيشتريش', `سأل على ${c.asks} قطع ومااشتراش`);
  if (c.cancelled) return is('cancels', 'طلب ولغى', 'لغى طلبه الوحيد');
  return is('early', 'لسه بدري نحكم', c.quoted ? 'خد سعر واحد' : c.asks ? `سأل ${c.asks === 1 ? 'مرة' : c.asks + ' مرات'}` : 'ماسألش على حاجة لسه');
}
// 🤔 ليه مااشتراش: كلامه هو الأول، وبعده استنتاج من اللي حصل (ومكتوب إنه استنتاج)
function whyNotCase(x) {
  if (x.stage !== 'closed' && x.stage !== 'stuck') return null;
  const base = { part: x.part, at: x.closedAt || x.stageAt || x.createdAt };
  if (x.lostWhy) return { ...base, code: x.lostWhy, said: true };
  if (x.stage === 'stuck' || !x.quotedAt) return { ...base, code: 'missing', said: false };
  if (x.quotedAt - x.createdAt > 864e5) return { ...base, code: 'late', said: false, note: `السعر راحله بعد ${Math.round((x.quotedAt - x.createdAt) / 36e5)} ساعة` };
  return { ...base, code: '', said: false };
}
// كل رقم سطر واحد: الموقع + واتساب + طلبات القطع
export async function customers() {
  const [orders, requests, threads, cases, contacts, crm, users, carts, products] = [await getOrders(), await getRequests(), await listThreads(), await listCases(), await listContacts(), (await redis([['HGETALL', 'wa:crm']]))[0] || [], await getUsers(), await getAbandonedCarts(), await getProducts()];
  const team = new Set(contacts.map((c) => c.phone)), map = new Map(), cost = new Map(products.map((p) => [p.id, num(p.cost)])), caseCost = new Map(cases.map((c) => [c.id, c.inHouse ? 0 : num(c.cost)]));
  const link = new Map(threads.filter((t) => isFb(t.phone) && t.tel).map((t) => [t.phone, waPhone(t.tel)]));
  const get = (p, name) => { p = link.get(p) || p; if (!p || team.has(p)) return null; if (!map.has(p)) map.set(p, { phone: p, name: '', label: '', note: '', orders: 0, spent: 0, paid: 0, profit: 0, noCost: 0, cancelled: 0, asks: 0, quoted: 0, last: 0, first: Infinity, city: '', cars: [], site: false, talks: 0, src: null, open: '', carts: 0, returns: 0, returned: 0, hist: [], rets: [], asked: [], lost: [], on: [], chatId: '' }); const c = map.get(p); if (name && !c.name) c.name = String(name).slice(0, 60); return c; };
  const seen = (c, t) => { if (t) { c.last = Math.max(c.last, t); c.first = Math.min(c.first, t); } };
  const car = (c, x) => { x = clip(x, 40); if (x && !c.cars.some((y) => y.toLowerCase().includes(x.toLowerCase()))) c.cars = [...c.cars.filter((y) => !x.toLowerCase().includes(y.toLowerCase())), x]; };
  const ask = (c, part, carName, at, state, price) => { part = clip(part, 80); if (part && !c.asked.some((y) => y.part === part && Math.abs(y.at - at) < 2 * 864e5)) c.asked.push({ part, car: clip(carName, 40), at, state, price: num(price) }); };
  const cs = new Map(); // آخر طلب قطعة لكل رقم
  for (const o of [...orders].reverse()) {
    const c = get(waPhone(o.customer && o.customer.phone), o.customer && o.customer.name); if (!c) continue; seen(c, Date.parse(o.createdAt)); if (!c.src) c.src = sourceOf(o.attr);
    const rs = returnsOf(o); c.rets.push(...rs); if (rs.some((r) => r.status !== 'rejected')) c.returns++; c.returned += returnedOff(o);
    if (['new', 'confirmed', 'shipped', 'with_courier'].includes(o.status)) c.open = o.number; c.city = c.city || o.customer.city || '';
    if (o.status === 'cancelled') c.cancelled++; else { c.orders++; c.spent += num(o.total) - returnedOff(o); }
    const pay = paidOf(o), p = profitOf(o, cost, caseCost); c.paid += pay; if (p === null) c.noCost++; else c.profit += p;
    c.hist.push({ number: o.number, at: Date.parse(o.createdAt), status: o.status, total: num(o.total), paid: Math.round(pay), profit: p === null ? null : Math.round(p), items: clip((o.items || []).map((i) => `${i.name}${i.qty > 1 ? ' ×' + i.qty : ''}`).join('، '), 200) });
  }
  // سجّل وجاي من بوت الواتساب؟ الطلب ده وطلب القطعة نفس الحاجة، فبنعدّه مرة
  for (const x of cases) { const c = get(x.phone, x.name); if (c) { ask(c, x.part, x.car, x.createdAt, x.stage, x.price); if (x.quotedAt) c.quoted++; if (!cs.has(c.phone)) cs.set(c.phone, x.stage); seen(c, x.createdAt); car(c, x.car); const w = whyNotCase(x); if (w) c.lost.push(w); } }
  for (const r of requests) { if (r.type === 'container') continue; const c = get(waPhone(r.phone), r.name); if (c) { ask(c, r.partName, r.car, Date.parse(r.createdAt), 'search', 0); seen(c, Date.parse(r.createdAt)); car(c, r.car); } }
  for (const t of threads) { const c = get(t.phone, t.name); if (c) { seen(c, t.lastAt); c.chat = true; c.chatId = c.chatId || t.phone; const ch = isFb(t.phone) ? 'ماسنجر' : 'واتساب'; if (!c.on.includes(ch)) c.on.push(ch); c.talks += t.talks || 1; c.optOut = Boolean(t.optOut); if (t.ad) c.src = { name: t.ad.type === 'post' ? 'بوست فيسبوك' : isFb(t.phone) ? 'إعلان ماسنجر' : 'إعلان واتساب', paid: t.ad.type !== 'post', camp: t.ad.title || t.ad.id }; for (const x of t.asked || []) { ask(c, x.part, x.car, x.at, x.state, x.price); car(c, x.car); } } }
  // عنده حساب على الموقع؟ (اللي سجّل ولسه ماكلمناش بيظهر برضو)
  for (const u of users) { const c = get(waPhone(u.phone), u.name); if (c) { c.site = true; seen(c, Date.parse(u.createdAt)); if (u.car && u.car.model) car(c, `${u.car.model}${u.car.year ? ' ' + u.car.year : ''}`); } }
  for (const k of carts) { const p = waPhone(k.phone), c = p && map.get(p); if (c && k.status === 'new') c.carts++; }
  for (let i = 0; i < crm.length; i += 2) { const c = map.get(crm[i]), x = parse(crm[i + 1]); if (c && x) { c.label = x.label || ''; c.note = x.note || ''; c.whySaid = x.why || ''; } }
  return [...map.values()].map((c) => {
    c.asked.sort((a, b) => b.at - a.at); c.asks = c.asked.length || (c.chat && !c.orders ? 1 : 0); c.hist.sort((a, b) => b.at - a.at); c.rets.sort((a, b) => b.at - a.at); c.lost.sort((a, b) => b.at - a.at);
    // سأل ولقاها عندنا ومااشتراهاش، أو كانت خلصانة
    if (!c.orders && !c.lost.length && c.asked[0] && !cs.has(c.phone)) { const x = c.asked[0]; if (x.state === 'oos') c.lost.push({ part: x.part, at: x.at, code: 'missing', said: false, note: 'كانت خلصانة' }); else if (x.state === 'found' && Date.now() - x.at > 2 * 864e5) c.lost.push({ part: x.part, at: x.at, code: '', said: false, note: x.price ? `كانت موجودة بـ ${x.price}` : '' }); }
    const w = c.whySaid ? { code: c.whySaid, said: true } : c.lost.find((x) => x.said) || c.lost[0] || null;
    return { ...c, ...journey(c, cs.get(c.phone)), ...serious(c, cs.get(c.phone) === 'won'), spent: Math.round(c.spent), paid: Math.round(c.paid), returned: Math.round(c.returned), profit: Math.round(c.profit), worth: worth(c), why: !c.orders && w ? { code: w.code, text: (WHY[w.code] || 'مارجعش، والسبب مش معروف') + (w.note ? ` (${w.note})` : ''), said: Boolean(w.said) } : null, first: c.first === Infinity ? 0 : c.first, cars: c.cars.slice(0, 5) };
  }).sort((a, b) => b.last - a.last);
}
// 💰 بيكسبنا ولا لأ
function worth(c) {
  if (!c.paid && !c.profit) return c.returned ? { k: 'zero', t: 'اشترى ورجّع كله' } : { k: 'none', t: 'لسه مادفعش' };
  if (c.noCost && !c.profit) return { k: 'unknown', t: 'مش معروف: تكلفة القطع مش متسجلة' };
  const more = c.noCost ? ` (و${c.noCost} طلب تكلفته مش متسجلة)` : '';
  return c.profit > 0 ? { k: 'win', t: 'بيكسبنا' + more } : { k: 'lose', t: 'بنخسر معاه' + more };
}
// القايمة خفيفة، والتفاصيل بتيجي لما تفتح العميل. المكسب للمالك بس
const noMoney = ({ profit, worth: _w, noCost, ...c }) => c;
export const slim = ({ hist, rets, asked, lost, ...c }, owner) => { const x = { ...c, askTxt: asked.slice(0, 4).map((a) => a.part).join('، '), retTxt: rets.filter((r) => r.status !== 'rejected').slice(0, 3).map((r) => r.why).join(' | '), retAt: rets.length ? rets[0].at : 0 }; return owner ? x : noMoney(x); };
export const detail = (c, owner) => { const x = { ...c, hist: c.hist.slice(0, 30), rets: c.rets.slice(0, 20), asked: c.asked.slice(0, 20), lost: c.lost.slice(0, 10).map((l) => ({ ...l, text: WHY[l.code] || 'السبب مش معروف' })) }; return owner ? x : { ...noMoney(x), hist: x.hist.map(({ profit, ...h }) => h) }; };
// 🤔 الأسباب مجمّعة: ليه مابيشتروش، وليه بيرجّعوا
export function reasons(list) {
  const cnt = (l, name) => { const m = {}; l.forEach((x) => { const k = name(x); m[k] = (m[k] || 0) + 1; }); return Object.entries(m).map(([name2, n]) => ({ name: name2, n })).sort((a, b) => b.n - a.n).slice(0, 8); };
  return { why: cnt(list.filter((c) => c.why), (c) => WHY[c.why.code] || 'مش معروف'), returns: cnt(list.flatMap((c) => c.rets).filter((r) => r.status !== 'rejected'), (r) => RET[r.code] || (r.code ? 'سبب تاني' : r.why)), levels: cnt(list, (c) => c.levelName) };
}
// 📇 ملف العميل كلام (للمدير)
const day = (t) => (t ? new Date(t).toLocaleDateString('ar-EG', { timeZone: 'Africa/Cairo', day: 'numeric', month: 'long', year: 'numeric' }) : '—');
export function cardText(c) {
  return [`👤 ${c.name || localPhone(c.phone)} — ${c.levelName} (${c.levelWhy})`, `عربيته: ${c.cars.join('، ') || 'مش معروفة'}`, `دفع ${c.paid} ج.م من أول تعامل (${day(c.first)})، في ${c.orders} طلب`, `${c.worth.t}${['win', 'lose'].includes(c.worth.k) ? `: ${c.profit} ج.م تقريباً` : ''}`,
    c.asked.length && `بيسأل على: ${c.asked.slice(0, 5).map((a) => a.part).join('، ')}`, ...c.rets.filter((r) => r.status !== 'rejected').slice(0, 4).map((r) => `↩️ ${day(r.at)}: ${r.items} — ${r.why}`), c.why && `مااشتراش: ${c.why.text}${c.why.said ? '' : ' (استنتاج)'}`, `جاي منين: ${c.src ? c.src.name : 'مش معروف'} · ${c.site ? 'عنده حساب على الموقع' : 'مالوش حساب على الموقع'}`, c.next && `👉 ${c.next}`].filter(Boolean).join('\n');
}
// 📣 كل مصدر جاب كام عميل، وكام واحد اشترى، وبكام
export function bySource(list) {
  const m = {};
  for (const c of list) { const k = c.src ? c.src.name + (c.src.paid && !c.src.name.includes('إعلان') ? ' (إعلان)' : '') : 'مش معروف', x = (m[k] = m[k] || { name: k, people: 0, buyers: 0, sales: 0 }); x.people++; if (c.orders) x.buyers++; x.sales += c.spent; }
  return Object.values(m).sort((a, b) => b.sales - a.sales || b.people - a.people);
}
export async function results(days = 30) {
  const since = Date.now() - days * 864e5, list = (await listCases()).filter((c) => c.createdAt > since), orders = await getOrders();
  const sold = list.filter((c) => c.stage === 'ordered'), quoted = list.filter((c) => c.quotedAt || ['quoted', 'won', 'ordered'].includes(c.stage)), won = list.filter((c) => ['won', 'ordered'].includes(c.stage)), lost = quoted.filter((c) => c.stage === 'closed');
  // المبيعات = الطلبات اللي اتعملت من واتساب ومااتلغتش
  const made = orders.filter((o) => o.caseRef && o.status !== 'cancelled' && Date.parse(o.createdAt) > since), sum = made.reduce((a, o) => a + (Number(o.total) || 0) - returnedOff(o), 0);
  const cost = new Map(list.map((c) => [c.id, c.inHouse ? 0 : Number(c.cost) || 0])), profit = made.reduce((a, o) => a + (cost.get(o.caseRef) ? (Number(o.total) || 0) - cost.get(o.caseRef) : 0), 0);
  const st = await getStats(days), frN = st.reduce((a, d) => a + d.frN, 0), frS = st.reduce((a, d) => a + d.frSum, 0);
  return { days, asked: list.length, quoted: quoted.length, won: won.length, ordered: sold.length, lost: lost.length, stuck: list.filter((c) => c.stage === 'stuck').length, sales: Math.round(sum), profit: Math.round(profit), saved: list.reduce((a, c) => a + (c.saved || 0), 0), firstReply: frN ? Math.round(frS / frN) : null, skipped: st.reduce((a, d) => a + d.skipped, 0) };
}
