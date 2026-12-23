// 🎓 اللي البوتات بتتعلمه + 🔔 القطعة وصلت + 🛍️ المشتريات الذكي + 🚚 متابع الشحن
import { getKV, setKV, getOrders, saveOrders, getProducts, getNotify, saveNotify, getRequests, getUsers, logActivity } from './db.js';
import { carCodes } from './util.js';
import { pushAdmins } from './push.js';
import { inEgypt } from './routes/feed.js';
import { INFO, vinKey, readCar, readPart, similar } from './brain.js';
import { redis, waReady, waPhone, localPhone, getThread, patchThread, inWindow, sendText, sendButtons, sendTeamTemplate, SITE_URL } from './whatsapp.js';

const DAY = 864e5, clip = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };

/* ---------- 🎓 الدروس: سؤال ← رد، صاحب المتجر بس اللي بيعتمدها ---------- */
export const getLessons = () => getKV('wa_lessons', []);
export async function saveLesson(b) {
  const q = (Array.isArray(b.q) ? b.q : String(b.q || '').split('\n')).map((x) => clip(x, 200)).filter(Boolean).slice(0, 12), a = String(b.a || '').trim().slice(0, 900);
  if (!q.length || !a) return null;
  const list = await getLessons(), i = list.findIndex((l) => l.id === b.id);
  const l = { id: i >= 0 ? b.id : 'l' + Date.now() + Math.random().toString(36).slice(2, 5), q, a, at: Date.now(), ...(b.auto ? { auto: true } : {}) };
  if (i >= 0) list[i] = l; else list.unshift(l);
  await setKV('wa_lessons', list.slice(0, 500));
  // الأسئلة اللي اتعلّمت تتشال من قايمة «مافهمتهاش»
  await setKV('wa_unknown', (await getUnknown()).filter((u) => !q.some((x) => similar(u.text, x) >= 0.7)));
  return l;
}
export async function deleteLesson(id) { await setKV('wa_lessons', (await getLessons()).filter((l) => l.id !== id)); }
export const getUnknown = () => getKV('wa_unknown', []);
export async function noteUnknown(text, phone) {
  const list = await getUnknown(), same = list.find((u) => similar(u.text, text) >= 0.8);
  if (same) { same.n = (same.n || 1) + 1; same.at = Date.now(); } else list.unshift({ id: 'u' + Date.now() + Math.random().toString(36).slice(2, 5), text: clip(text, 300), n: 1, at: Date.now() });
  await setKV('wa_unknown', list.slice(0, 100));
  await patchThread(phone, { unk: clip(text, 300), unkAt: Date.now() });
}
// موظف رد على سؤال البوت مافهموش → نقترح رده كدرس (المالك يعتمده بضغطة)
export async function suggestFromStaff(thread, reply) {
  if (!thread.unk || Date.now() - (thread.unkAt || 0) > DAY) return;
  const list = await getUnknown(), u = list.find((x) => similar(x.text, thread.unk) >= 0.8);
  if (u && !u.suggest) { u.suggest = String(reply).trim().slice(0, 900); await setKV('wa_unknown', list); }
}
export async function dropUnknown(id) { await setKV('wa_unknown', (await getUnknown()).filter((u) => u.id !== id)); }
export const storeInfo = (s) => ({ ...INFO, ...Object.fromEntries(Object.entries(s.info || {}).filter(([k, v]) => k in INFO && v)) });

/* ---------- 🔎 الشاسيه: كود النوع (الحروف 4-7) معناه بيتعلّم من العربيات اللي نعرفها ---------- */
export async function vinTable() {
  const t = {}, add = (vin, code, w) => { const k = vinKey(vin); if (!/^[A-Z0-9]{4}$/.test(k) || !/^([EFGRU]\d{2})$/.test(code)) return; (t[k] = t[k] || {})[code] = (t[k][code] || 0) + w; };
  for (const u of await getUsers()) if (u.car && String(u.car.vin || '').length === 17) add(u.car.vin, String(u.car.model || '').toUpperCase(), 1);
  const [flat] = await redis([['HGETALL', 'wa:vt']]);
  for (let i = 0; i < (flat || []).length; i += 2) { const [k, code] = flat[i].split(':'); add('XXX' + k, code, Number(flat[i + 1]) || 0); }
  return t;
}
// مابنقولش «غالباً» غير لما عربيتين على الأقل يتفقوا وماحدش يعارضهم بنسبة تفرق
export function vinModel(table, vin) { const e = Object.entries(table[vinKey(vin)] || {}).sort((a, b) => b[1] - a[1]); const sum = e.reduce((a, x) => a + x[1], 0); return e.length && e[0][1] >= 2 && e[0][1] / sum >= 0.8 ? e[0][0] : ''; }
export async function learnVin(vin, code) {
  if (String(vin || '').length !== 17 || !/^[EFGRU]\d{2}$/.test(code || '')) return;
  if ((await redis([['SET', 'wa:vs:' + vin, code, 'NX', 'EX', 2 * 365 * 86400]]))[0] === 'OK') await redis([['HINCRBY', 'wa:vt', vinKey(vin) + ':' + code, 1]]); // كل عربية بتتعد مرة
}

/* ---------- 🔔 القطعة وصلت ---------- */
export async function addRestock(productId, phone, name) {
  const p = (await getProducts()).find((x) => x.id === productId); if (!p) return false;
  const list = await getNotify(), ph = localPhone(phone);
  if (list.some((n) => n.productId === productId && waPhone(n.phone) === phone && !n.waAt)) return true;
  list.unshift({ id: 'n' + Date.now(), productId, productName: p.name, sku: p.sku, name: clip(name, 60), phone: ph, createdAt: new Date().toISOString(), source: 'whatsapp' });
  await saveNotify(list); await logActivity('notify', `🔔 عميل واتساب مستني توفر "${p.name}" — ${ph}`);
  return true;
}
export async function restockTick(capped, tlog) {
  const list = await getNotify(); if (!list.some((n) => !n.waAt)) return 0;
  const byId = new Map((await getProducts()).map((p) => [p.id, p])), sent = [];
  // اللي سجّل الأول يتبلّغ الأول
  for (const n of [...list].reverse().filter((x) => !x.waAt && !(x.waTry >= 3))) {
    const p = byId.get(n.productId), to = waPhone(n.phone);
    if (!p || !(p.stock > 0) || !(Number(p.price) > 0) || !inEgypt(p) || !to || sent.length >= 20) continue;
    const th = await getThread(to); if (th && th.optOut) { sent.push([n.id, 'opt']); continue; }
    if (await capped()) break;
    const first = clip(n.name || (th && th.name), 40).split(' ')[0] || 'يا فندم', url = `${SITE_URL}/p/${encodeURIComponent(p.id)}`;
    const r = inWindow(th) ? await sendText(to, `${first}، القطعة اللي كنت مستنيها وصلت 🔔\n${p.name} — ${p.price} جنيه\n${url}\nالكمية محدودة، اطلبها من اللينك أو قولي هنا.`, 'stock') : await sendTeamTemplate(to, 't_restock', [first, p.name, p.price], [], 'stock', p.id);
    if (r.waiting) break; // القالب لسه مش متوافق عليه
    sent.push([n.id, r.ok ? 'ok' : 'try']);
    if (r.ok) await tlog('restock', `بلّغ ${n.name || localPhone(to)} إن ${p.name} وصلت`);
  }
  if (sent.length) { const fresh = await getNotify(); for (const [id, st] of sent) { const n = fresh.find((x) => x.id === id); if (n) { if (st === 'try') n.waTry = (n.waTry || 0) + 1; else n.waAt = new Date().toISOString(); } } await saveNotify(fresh); }
  return sent.filter((x) => x[1] === 'ok').length;
}

/* ---------- 🛍️ المشتريات الذكي ---------- */
export async function buyingPlan() {
  const [orders, products, requests, notify] = [await getOrders(), await getProducts(), await getRequests(), await getNotify()];
  const cases = ((await redis([['HGETALL', 'wa:cases']]))[0] || []).filter((_, i) => i % 2).map(parse).filter(Boolean);
  const now = Date.now(), within = (t, d) => now - (typeof t === 'number' ? t : Date.parse(t)) < d * DAY, rows = [];
  // 1) بيتباع وقرّب يخلص
  const sold = {}; orders.filter((o) => o.status !== 'cancelled' && within(o.createdAt, 30)).forEach((o) => (o.items || []).forEach((i) => { if (i.id) sold[i.id] = (sold[i.id] || 0) + (Number(i.qty) || 0); }));
  const wait = {}; notify.filter((n) => !n.waAt && within(n.createdAt, 90)).forEach((n) => { (wait[n.productId] = wait[n.productId] || new Set()).add(waPhone(n.phone) || n.phone); });
  for (const p of products.filter(inEgypt)) {
    const s = sold[p.id] || 0, w = wait[p.id] ? wait[p.id].size : 0, stock = Number(p.stock) || 0, need = Math.ceil(Math.max(s * 1.5, 0) + w - stock);
    if (need > 0 && (s > 0 || w > 0)) rows.push({ name: p.name, car: carCodes(p).slice(0, 3).join('، '), qty: need, stock, sold: s, people: w, cost: Number(p.cost) || 0, score: s * 2 + w * 3, why: [s && `اتباع ${s} في 30 يوم`, w && `${w} مستنيينها`, `باقي ${stock}`].filter(Boolean).join(' · ') });
  }
  // 2) الناس بتطلبه ومش عندنا أصلاً
  const groups = [];
  const ask = (part, car, phone, cost) => { part = clip(part, 80); if (part.length < 3) return; const code = readCar(car || '').codes[0] || ''; let g = groups.find((x) => x.code === code && similar(x.name, part) >= 0.75); if (!g) groups.push(g = { name: part, code, who: new Set(), costs: [] }); g.who.add(waPhone(phone) || phone); if (cost > 0) g.costs.push(cost); };
  cases.filter((c) => within(c.createdAt, 60)).forEach((c) => ask(c.part, c.car, c.phone, c.inHouse ? 0 : Number(c.cost) / (c.qty || 1)));
  requests.filter((r) => !['container', 'rfq'].includes(r.type) && within(r.createdAt, 60)).forEach((r) => ask(readPart(r.partName)[0] || r.partName, `${r.car || ''} ${r.partName}`, r.phone));
  for (const g of groups) rows.push({ name: g.name, car: g.code, qty: Math.max(1, Math.ceil(g.who.size * 0.7)), stock: 0, sold: 0, people: g.who.size, cost: g.costs.length ? Math.round(Math.min(...g.costs)) : 0, score: g.who.size * 3, fresh: true, why: `${g.who.size} ${g.who.size > 2 ? 'عملاء طلبوها' : g.who.size === 2 ? 'عميلين طلبوها' : 'عميل طلبها'} ومش عندنا` });
  return rows.sort((a, b) => b.score - a.score).slice(0, 40);
}
export const planText = (rows, n = 5) => rows.slice(0, n).map((r, i) => `${i + 1}. ${r.name}${r.car ? ` (${r.car})` : ''} — هات ${r.qty}${r.cost ? `، آخر تكلفة ${r.cost}` : ''}\n   ${r.why}`).join('\n');

/* ---------- 🚚 متابع الشحن ---------- */
export const shippedAt = (o) => { const t = [...(o.timeline || [])].reverse().find((x) => x.s === 'shipped'); return t ? Date.parse(t.at) : 0; };
export async function shippingTick(t, capped, tlog) {
  const now = Date.now(), due = (await getOrders()).filter((o) => o.status === 'shipped' && !o.shipAskAt && shippedAt(o) && now - shippedAt(o) > t.shipDays * DAY && now - shippedAt(o) < 21 * DAY).slice(0, 15);
  const done = [];
  for (const o of due) {
    const to = waPhone(o.customer && o.customer.phone), th = to && await getThread(to); if (!to || (th && th.optOut)) { done.push(o.id); continue; }
    if (await capped()) break;
    const first = clip(o.customer.name, 40).split(' ')[0] || 'يا فندم', btn = [[`s:${o.number}:ok`, 'وصل'], [`s:${o.number}:late`, 'لسه ماوصلش']];
    const r = inWindow(th) ? await sendButtons(to, `${first}، طلبك ${o.number} وصلك ولا لسه؟`, btn, 'ship') : await sendTeamTemplate(to, 't_ship', [first, o.number], btn.map((b) => b[0]), 'ship');
    if (r.waiting) break;
    done.push(o.id); if (r.ok) await tlog('ship', `سأل ${first} عن ${o.number}`);
  }
  if (done.length) { const all = await getOrders(); all.forEach((o) => { if (done.includes(o.id)) o.shipAskAt = new Date().toISOString(); }); await saveOrders(all); }
  return done.length;
}
// العميل داس «وصل» أو «لسه ماوصلش» — لازم الطلب يبقى بتاع نفس الرقم
export async function shippingAnswer(payload, phone, tlog) {
  const m = /^s:(ORD-\d+):(ok|late)$/.exec(payload || ''); if (!m) return null;
  const all = await getOrders(), o = all.find((x) => x.number === m[1] && waPhone(x.customer && x.customer.phone) === phone); if (!o) return null;
  const ok = m[2] === 'ok';
  o.customerSays = { received: ok, at: new Date().toISOString() }; await saveOrders(all);
  await logActivity('status', ok ? `📦 العميل أكّد إن ${o.number} وصله` : `🚚 العميل بيقول ${o.number} لسه ماوصلش`);
  await tlog('ship', ok ? `${o.number} وصل — علّمه «اتسلّم»` : `${o.number} متأخر — راجع شركة الشحن`);
  await pushAdmins({ kind: 'order', perm: 'orders', title: ok ? `📦 ${o.number} وصل للعميل` : `🚚 ${o.number} متأخر`, body: ok ? 'علّمه «اتسلّم» من صفحة الطلبات' : 'العميل بيقول لسه ماوصلش — راجع شركة الشحن', url: '/admin.html#orders' });
  await sendText(phone, ok ? 'حمد الله على السلامة 🙏 لو فيه أي حاجة في القطعة كلمني هنا.' : 'حقك علينا، هراجع شركة الشحن دلوقتي وأرد عليك.', 'ship');
  if (!ok) await patchThread(phone, { needs: true, soft: true, needsAt: Date.now() });
  return ok ? 'received' : 'late';
}
