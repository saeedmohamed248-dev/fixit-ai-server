// 🔗 إرسال طلبات الموقع لموس تك
// event = 'new'       → فاتورة مسودة (عرض سعر)
//         'confirmed' → الفاتورة تتعتمد: المخزون يتخصم والمبلغ يتسجّل على العميل (التحصيل بيتسجّل هناك)
//         'cancelled' → المسودة تتعلّم ملغية، ولو كانت معتمدة موس تك بيقول محتاجة مرتجع
import { getOrders, saveOrders, logActivity } from './db.js';
import { pushAdmins } from './push.js';
import { waSettings } from './whatsapp.js';

export const mousstecReady = () => Boolean(process.env.MOUSSTEC_WEBHOOK_URL && process.env.MOUSSTEC_SECRET);
async function post(order, event) {
  try {
    const r = await fetch(process.env.MOUSSTEC_WEBHOOK_URL, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Sync-Secret': process.env.MOUSSTEC_SECRET },
      body: JSON.stringify({ ...order, event }), signal: AbortSignal.timeout(event === 'new' ? 6000 : 12000),
    });
    const d = await r.json().catch(() => ({}));
    return r.ok ? { ok: true, ...d } : { ok: false, reason: d.error || 'موس تك رد بـ ' + r.status };
  } catch { return { ok: false, reason: 'موس تك مش بيرد' }; }
}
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
// اللي فشل بسبب الشبكة — بينادي عليها المدير كل كام دقيقة
export async function retryMousstec() {
  if (!mousstecReady()) return 0;
  const due = (await getOrders()).filter((o) => o.mousstec && o.mousstec.retry && o.mousstec.retry === o.status && Date.now() - Date.parse(o.mousstec.at) > 4 * 6e4).slice(0, 5);
  for (const o of due) await syncOrderStatus(o, o.mousstec.retry);
  return due.length;
}
