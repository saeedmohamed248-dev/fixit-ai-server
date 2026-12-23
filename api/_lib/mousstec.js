// 🔗 إرسال طلبات الموقع لموس تك
// event = 'new'       → فاتورة مسودة (عرض سعر)
//         'confirmed' → الفاتورة تتعتمد: المخزون يتخصم والمبلغ يتسجّل على العميل (التحصيل بيتسجّل هناك)
//         'returned'  → مرتجع بنفس القطع. موس تك بيعتمده لوحده لو مفيش فلوس هتطلع من خزنة، وإلا مسودة للمحاسب
//         'cancelled' → المسودة تتعلّم ملغية، ولو كانت معتمدة موس تك بيقول محتاجة مرتجع
import { getOrders, saveOrders, logActivity } from './db.js';
import { pushAdmins } from './push.js';
import { waSettings } from './whatsapp.js';

// نفس السر في الاتجاهين (FIXIT_SYNC_SECRET هناك = SYNC_SECRET هنا)، فمش لازم يتكتب مرتين
const secret = () => process.env.MOUSSTEC_SECRET || String(process.env.SYNC_SECRET || '').trim();
export const mousstecReady = () => Boolean(process.env.MOUSSTEC_WEBHOOK_URL && secret());
async function post(order, event, extra) {
  try {
    const r = await fetch(process.env.MOUSSTEC_WEBHOOK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': secret() },
      body: JSON.stringify({ ...order, event, ...extra }), signal: AbortSignal.timeout(event === 'new' ? 6000 : 12000),
    });
    const d = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, ...d } : { ok: false, reason: d.error || 'موس تك رد بـ ' + r.status };
  } catch { return { ok: false, down: true, reason: 'موس تك مش بيرد' }; }
}
// 🏬 أوامر مش مربوطة بطلب: 'stock_in' مخزون جديد · 'product' تعديل سعر (نفس الرابط والسر)
export const sendToMousstec = (event, body) => (mousstecReady() ? post({}, event, body) : { ok: false, reason: 'موس تك مش مربوط' });
async function remember(id, patch) {
  const orders = await getOrders();
  const o = orders.find((x) => x.id === id);
  if (o) { o.mousstec = { ...(o.mousstec || {}), ...patch, at: new Date().toISOString() }; await saveOrders(orders); return o; }
}
export async function sendNewOrder(order) {
  if (!mousstecReady()) return;
  const r = await post(order, 'new');
  await logActivity('sync', r.ok ? `📤 الطلب ${order.number} اتبعت لموس تك كفاتورة مسودة` : `⚠️ فشل إرسال الطلب ${order.number} لموس تك — هيتبعت تاني لما يتأكد`);
}
export async function syncOrderStatus(order, status) {
  try {
    if (!mousstecReady() || !['confirmed', 'cancelled'].includes(status)) return;
    if (status === 'confirmed' && !(await waSettings()).autoInvoice) return;
    if (status === 'confirmed' && order.mousstec && order.mousstec.posted) return;
    const r = await post(order, status);
    const tries = ((order.mousstec && order.mousstec.tries) || 0) + 1;
    const alert = (title, body) => pushAdmins({ kind: 'order', perm: 'orders', title, body, url: '/admin.html#orders' });
    if (!r.ok) {
      await remember(order.id, { retry: tries < 6 ? status : '', tries, reason: r.reason });
      if (tries === 1 || tries === 6) { await logActivity('sync', `⚠️ ${order.number}: ${r.reason}${tries < 6 ? ' — هنجرّب تاني لوحدنا' : ' — سجّله بإيدك'}`); }
      if (tries === 6) await alert(`⚠️ ${order.number} ماتسجّلش في موس تك`, r.reason);
      return;
    }
    if (status === 'cancelled') {
      await remember(order.id, { retry: '', tries: 0, needsReturn: Boolean(r.needs_return) });
      if (r.needs_return) { await logActivity('sync', `↩️ ${order.number} اتلغى بعد ما فاتورته اتعتمدت (#${r.invoice_id}) — اعمل مرتجع في موس تك`); await alert(`↩️ ${order.number} محتاج مرتجع في موس تك`, `الفاتورة #${r.invoice_id} كانت معتمدة`); }
      return;
    }
    if (!('posted' in r)) return void (await remember(order.id, { retry: '', tries: 0, invoiceId: r.invoice_id })); // نسخة موس تك القديمة
    await remember(order.id, { retry: '', tries: 0, invoiceId: r.invoice_id, posted: r.posted === true, reason: r.posted ? '' : String(r.reason || '').slice(0, 300) });
    if (r.posted) await logActivity('sync', `✅ ${order.number} اتسجّل في موس تك — فاتورة #${r.invoice_id}`);
    else { await logActivity('sync', `📝 ${order.number} فضل مسودة في موس تك (#${r.invoice_id}): ${r.reason}`); await alert(`📝 ${order.number} محتاج مراجعة في موس تك`, String(r.reason || '')); }
  } catch (e) { console.warn('[mousstec]', e.message); }
}
// ↩️ مرتجع اتوافق عليه على الموقع → فاتورة مرتجع في موس تك (مرة واحدة: entry.rid هو المفتاح)
export async function syncReturn(orderId, rid) {
  try {
    if (!mousstecReady()) return;
    const order = (await getOrders()).find((o) => o.id === orderId), find = (o) => [...(o.returns || []), o.returnRequest].find((r) => r && r.rid === rid), r = order && find(order);
    if (!r || r.msRef || r.status !== 'approved' || (r.ms && r.ms.id)) return;
    const tries = ((r.ms && r.ms.tries) || 0) + 1;
    const d = await post(order, 'returned', { ret: { id: rid, kind: r.kind, method: r.method, amount: (Number(r.credit) || 0) + (Number(r.refunded) || 0), restock: Boolean(r.restocked), reason: String(r.reason || '').slice(0, 200), items: (r.items || []).map((i) => ({ sku: ((order.items || [])[i.idx] || {}).sku || '', name: i.name, qty: i.qty })) } });
    const old = d.ok && !('return_id' in d); // نسخة موس تك القديمة مابتفهمش المرتجع
    const reason = old ? 'موس تك محتاج يتحدّث علشان يستقبل المرتجعات' : String(d.reason || '').slice(0, 300), failed = !d.ok || old;
    const orders = await getOrders(), o = orders.find((x) => x.id === orderId), e = o && find(o); if (!e) return;
    e.ms = failed ? { retry: tries < 12, tries, reason, at: new Date().toISOString() } : { id: d.return_id || 0, posted: d.posted === true, reason, tries, at: new Date().toISOString() };
    await saveOrders(orders);
    if (failed ? tries === 1 || tries === 12 : !d.posted) await pushAdmins({ kind: 'order', perm: 'orders', title: failed ? `⚠️ مرتجع ${o.number} لسه ماوصلش موس تك` : d.return_id ? `📝 مرتجع ${o.number} مسودة في موس تك ومحتاج اعتماد` : `⚠️ مرتجع ${o.number} محتاج يتسجّل بإيدك في موس تك`, body: reason, url: '/admin.html#orders' });
    await logActivity('sync', failed ? `⚠️ مرتجع ${o.number}: ${reason}${tries < 12 ? ' — هنجرّب تاني لوحدنا' : ''}` : `↩️ مرتجع ${o.number} ${d.posted ? 'اتسجّل في موس تك' : d.return_id ? 'مسودة في موس تك' : 'ماتسجّلش في موس تك'}${d.return_id ? ` (#${d.return_id})` : ''}${reason ? ': ' + reason : ''}`);
  } catch (e) { console.warn('[mousstec] return', e.message); }
}
// اللي فشل بسبب الشبكة — بينادي عليها المدير كل كام دقيقة
export async function retryMousstec() {
  if (!mousstecReady()) return 0;
  const due = (await getOrders()).filter((o) => o.mousstec && o.mousstec.retry && o.mousstec.retry === o.status && Date.now() - Date.parse(o.mousstec.at) > 4 * 6e4).slice(0, 5);
  for (const o of due) await syncOrderStatus(o, o.mousstec.retry);
  const rets = (await getOrders()).flatMap((o) => [...(o.returns || []), o.returnRequest].filter((r) => r && r.rid && r.ms && r.ms.retry && Date.now() - Date.parse(r.ms.at) > 4 * 6e4).map((r) => [o.id, r.rid])).slice(0, 5);
  for (const [id, rid] of rets) await syncReturn(id, rid);
  return due.length + rets.length;
}
