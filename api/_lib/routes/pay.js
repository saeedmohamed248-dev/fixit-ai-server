// 💳 الدفع الأونلاين بالبطاقة عبر Paymob
//
// GET  /api/pay                     → { enabled } هل الدفع بالكارت مفعّل؟
// POST /api/pay { number, phone }   → إنشاء جلسة دفع وإرجاع رابط صفحة الكارت
// GET  /api/pay?hmac=...&success=.. → رجوع العميل من صفحة الدفع (redirect)
// POST /api/pay (من Paymob)         → إشعار نتيجة العملية (webhook) وتعليم الطلب مدفوع
//
// المتغيرات المطلوبة في Vercel:
//   PAYMOB_API_KEY, PAYMOB_INTEGRATION_ID, PAYMOB_IFRAME_ID, PAYMOB_HMAC_SECRET
import { normOrderNo, normPhoneIn } from './orders.js';
import crypto from 'crypto';
import { getOrders, saveOrders, logActivity } from '../db.js';
import { cors, requireAdmin } from '../util.js';
import { pushAdmins } from '../push.js';

const PAYMOB = 'https://accept.paymob.com/api';

export function config() {
  const { PAYMOB_API_KEY, PAYMOB_INTEGRATION_ID, PAYMOB_IFRAME_ID, PAYMOB_HMAC_SECRET,
    PAYMOB_INSTALLMENT_INTEGRATION_ID, PAYMOB_INSTALLMENT_IFRAME_ID, PAYMOB_INSTALLMENT_MIN } = process.env;
  if (!PAYMOB_API_KEY || !PAYMOB_INTEGRATION_ID || !PAYMOB_IFRAME_ID) return null;
  return {
    apiKey: PAYMOB_API_KEY, integrationId: PAYMOB_INTEGRATION_ID, iframeId: PAYMOB_IFRAME_ID, hmacSecret: PAYMOB_HMAC_SECRET || '',
    // 🧾 التقسيط (valU / Souhoola / Sympl ...) — Integration ID تاني من Paymob، اختياري
    installmentIntegrationId: PAYMOB_INSTALLMENT_INTEGRATION_ID || '',
    installmentIframeId: PAYMOB_INSTALLMENT_IFRAME_ID || PAYMOB_IFRAME_ID,
    installmentMin: Number(PAYMOB_INSTALLMENT_MIN) || 1000,
  };
}

// التحقق من توقيع Paymob (HMAC-SHA512 على الحقول بترتيبها الرسمي)
const HMAC_FIELDS = [
  'amount_cents', 'created_at', 'currency', 'error_occured', 'has_parent_transaction',
  'id', 'integration_id', 'is_3d_secure', 'is_auth', 'is_capture', 'is_refunded',
  'is_standalone_payment', 'is_voided', 'order', 'owner', 'pending',
  'source_data.pan', 'source_data.sub_type', 'source_data.type', 'success',
];

function verifyHmacQuery(query, secret) {
  if (!secret) return true; // لو مش مضبوط نكمل (يفضل ضبطه للإنتاج)
  const data = HMAC_FIELDS.map((f) => query[f] ?? '').join('');
  const digest = crypto.createHmac('sha512', secret).update(data).digest('hex');
  return digest === query.hmac;
}

function verifyHmacWebhook(obj, hmac, secret) {
  if (!secret) return true;
  const pick = (path) => path.split('.').reduce((acc, k) => acc?.[k], obj);
  const map = {
    'order': obj.order?.id,
    'source_data.pan': obj.source_data?.pan,
    'source_data.sub_type': obj.source_data?.sub_type,
    'source_data.type': obj.source_data?.type,
  };
  const data = HMAC_FIELDS.map((f) => {
    const v = f in map ? map[f] : pick(f);
    return v === undefined || v === null ? '' : String(v);
  }).join('');
  const digest = crypto.createHmac('sha512', secret).update(data).digest('hex');
  return digest === hmac;
}

export async function markPaid(merchantOrderId, transactionId) {
  const number = String(merchantOrderId || '').split('_')[0];
  const orders = await getOrders();
  const order = orders.find((o) => o.number === number);
  if (!order || order.paid) return order;
  order.paid = true;
  order.paidAt = new Date().toISOString();
  order.payVia = 'card';
  order.paymentRef = String(transactionId || '');
  order.timeline = (order.timeline || []).concat({ s: 'paid', at: order.paidAt, by: 'Paymob', amt: order.total }).slice(-20);
  if (order.status === 'new') order.status = 'confirmed';
  await saveOrders(orders);
  await logActivity('order', `💳 الطلب ${order.number} اتدفع أونلاين بالبطاقة بنجاح (عملية ${transactionId})`);
  order.paidNow = true;
  return order;
}


async function paymobToken(cfg) {
  const r = await fetch(`${PAYMOB}/auth/tokens`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ api_key: cfg.apiKey }) });
  const j = await r.json().catch(() => ({}));
  return j.token || null;
}
// ملخّص عملية Paymob من غير أي بيانات كارت/عميل
function txnBrief(t) {
  if (!t || typeof t !== 'object') return null;
  const d = t.data || {};
  return {
    id: t.id, at: t.created_at, amount: (Number(t.amount_cents) || 0) / 100, success: t.success === true, pending: t.pending === true,
    voided: t.is_voided === true, refunded: t.is_refunded === true, is3ds: t.is_3d_secure === true,
    integration: t.integration_id, live: t.is_live, type: (t.source_data && t.source_data.type) || '',
    code: d.txn_response_code || d.acq_response_code || '', message: String(d.message || t.data_message || '').slice(0, 160),
    gateway: String(d.gateway_integration_pk || ''), merchantOrderId: t.order && t.order.merchant_order_id || '',
  };
}
// 🔍 نسأل Paymob عن آخر محاولة دفع لطلب عندنا — ولو اتدفع فعلاً ومحدش بلّغنا نعلّمه مدفوع
export async function inquireOrder(cfg, order) {
  const token = await paymobToken(cfg);
  if (!token) return { error: 'فشل الاتصال بـ Paymob — راجع PAYMOB_API_KEY' };
  const ids = ((order.paymob && order.paymob.tries) || []).map((x) => x.orderId).filter(Boolean);
  if (!ids.length) return { error: 'مفيش محاولة دفع متسجّلة للطلب ده (الطلبات القديمة قبل التحديث ده مش متسجّل ليها رقم عند Paymob)' };
  const out = [];
  for (const id of ids.slice(-5)) {
    try {
      const r = await fetch(`${PAYMOB}/ecommerce/orders/transaction_inquiry`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ auth_token: token, order_id: id }) });
      const j = await r.json().catch(() => ({}));
      out.push(j && j.id ? txnBrief(j) : { orderId: id, none: true, detail: paymobDetail(j) });
    } catch (e) { out.push({ orderId: id, error: e.message }); }
  }
  return { tries: out };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  const cfg = config();

  try {
    if (req.method === 'GET') {
      // رجوع العميل من صفحة الدفع
      if (req.query.hmac || req.query.success !== undefined) {
        const ok = req.query.success === 'true' && verifyHmacQuery(req.query, cfg?.hmacSecret);
        let orderNumber = String(req.query.merchant_order_id || '').split('_')[0];
        if (ok) await markPaid(req.query.merchant_order_id, req.query.id);
        else {
          // ❌ الدفع اترفض → نسجّل السبب على الطلب ونبلّغ الأدمن علشان يكلّم العميل ويحوّله انستاباي
          try {
            const why = String(req.query['data.message'] || req.query.txn_response_code || '').slice(0, 120);
            const orders = await getOrders();
            const o = orders.find((x) => x.number === orderNumber);
            if (o && !o.paid) {
              o.cardFail = { at: new Date().toISOString(), why, code: String(req.query.txn_response_code || '').slice(0, 20) };
              o.timeline = (o.timeline || []).concat({ s: 'card_fail', at: o.cardFail.at, by: why || 'Paymob' }).slice(-20);
              await saveOrders(orders);
              await logActivity('order', `❌ دفع الفيزا اترفض — ${o.number}${why ? ` (${why})` : ''}`);
              await pushAdmins({ kind: 'order', perm: 'orders', title: `❌ الفيزا اترفضت — ${o.number}`, body: `${o.customer.name} ${o.customer.phone} — ${o.total} ج.م${why ? ` · ${why}` : ''} — كلّمه وحوّله انستاباي`, url: '/admin.html#orders' });
            }
          } catch {}
        }
        res.statusCode = 302;
        res.setHeader('Location', `/track.html?number=${encodeURIComponent(orderNumber)}&paid=${ok ? '1' : '0'}`);
        return res.end();
      }
      // 🩺 فحص الفيزا (للأدمن): الحساب live ولا تجريبي + آخر العمليات وسبب الرفض
      if (req.query.diag) {
        if (!requireAdmin(req, res, 'settings')) return;
        if (!cfg) return res.status(200).json({ ok: false, error: 'متغيرات Paymob مش موجودة على Vercel' });
        const token = await paymobToken(cfg);
        if (!token) return res.status(200).json({ ok: false, error: 'PAYMOB_API_KEY مرفوض من Paymob' });
        const H = { Authorization: `Bearer ${token}` };
        const integ = async (id) => {
          if (!id) return null;
          try {
            const r = await fetch(`${PAYMOB}/ecommerce/integrations/${id}`, { headers: H });
            const j = await r.json().catch(() => ({}));
            if (!j || !j.id) return { id, error: paymobDetail(j) || ('HTTP ' + r.status) };
            return { id: j.id, live: j.is_live, type: j.gateway_type || j.integration_type || '', currency: j.currency, name: String(j.integration_name || j.name || '').slice(0, 60), disabled: j.is_deleted || j.disabled || false };
          } catch (e) { return { id, error: e.message }; }
        };
        let txns = [];
        try {
          const r = await fetch(`${PAYMOB}/acceptance/transactions?page=1&page_size=15`, { headers: H });
          const j = await r.json().catch(() => ({}));
          txns = (j.results || []).map(txnBrief).filter(Boolean);
        } catch {}
        // لو فيه طلب عندنا اتدفع عند Paymob ومتعلّمش → نعلّمه دلوقتي
        const fixed = [];
        for (const t of txns) if (t.success && !t.voided && !t.refunded && t.merchantOrderId) { const o = await markPaid(t.merchantOrderId, t.id); if (o && o.paidNow) fixed.push(o.number); }
        return res.status(200).json({ ok: true, card: await integ(cfg.integrationId), installments: await integ(cfg.installmentIntegrationId), hmac: Boolean(cfg.hmacSecret), callback: 'https://www.fixitauto.parts/api/pay', txns, fixed });
      }
      // 🔍 حالة دفع طلب معيّن عند Paymob (للأدمن)
      if (req.query.inquire) {
        if (!requireAdmin(req, res, 'orders')) return;
        if (!cfg) return res.status(200).json({ error: 'الفيزا مش مفعّلة' });
        const orders = await getOrders();
        const order = orders.find((o) => o.id === String(req.query.inquire) || o.number === normOrderNo(req.query.inquire));
        if (!order) return res.status(404).json({ error: 'الطلب مش موجود' });
        const r = await inquireOrder(cfg, order);
        const ok = (r.tries || []).find((t) => t && t.success && !t.voided && !t.refunded);
        if (ok && !order.paid) { await markPaid(order.number + '_x', ok.id); r.markedPaid = true; }
        return res.status(200).json(r);
      }
      // فحص التفعيل للواجهة
      return res.status(200).json({
        enabled: Boolean(cfg),
        installments: Boolean(cfg && cfg.installmentIntegrationId),
        installmentMin: cfg ? cfg.installmentMin : 0,
      });
    }

    if (req.method === 'POST') {
      const body = req.body || {};

      // إشعار Paymob (webhook) — الجسم فيه obj
      if (body.obj && body.type === 'TRANSACTION') {
        const obj = body.obj;
        if (!verifyHmacWebhook(obj, req.query.hmac, cfg?.hmacSecret)) {
          return res.status(401).json({ error: 'bad hmac' });
        }
        if (obj.success === true) {
          await markPaid(obj.order?.merchant_order_id, obj.id);
        }
        return res.status(200).json({ ok: true });
      }

      // إنشاء جلسة دفع من صفحة السلة
      if (!cfg) return res.status(503).json({ error: 'الدفع بالبطاقة غير مفعّل حالياً' });
      const { number, phone } = body;
      const orders = await getOrders();
      const order = orders.find((o) => o.number === normOrderNo(number) && normPhoneIn(o.customer.phone) === normPhoneIn(phone));
      if (!order) return res.status(404).json({ error: 'الطلب غير موجود' });
      if (order.paid) return res.status(400).json({ error: 'الطلب ده مدفوع بالفعل ✓' });
      const installments = order.payment === 'installments';
      if (installments && !cfg.installmentIntegrationId) return res.status(503).json({ error: 'التقسيط غير مفعّل حالياً' });

      // 1) توكن الدخول
      const authRes = await fetch(`${PAYMOB}/auth/tokens`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ api_key: cfg.apiKey }),
      });
      const { token } = await authRes.json();
      if (!token) return res.status(502).json({ error: 'فشل الاتصال بـ Paymob — راجع PAYMOB_API_KEY' });

      // 2) تسجيل الطلب عند Paymob (برقم مميز لكل محاولة)
      const merchantOrderId = `${order.number}_${Date.now()}`;
      const amountCents = Math.round(order.total * 100);
      const orderRes = await fetch(`${PAYMOB}/ecommerce/orders`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: token,
          delivery_needed: 'false',
          amount_cents: amountCents,
          currency: 'EGP',
          merchant_order_id: merchantOrderId,
          // سطر واحد بنفس المبلغ بالظبط (الشحن/الخصومات/رسوم الفيزا مش بتبان في القطع فكان المجموع مختلف عن المبلغ)
          items: [{ name: `FixIt ${order.number}`.slice(0, 50), amount_cents: amountCents, quantity: 1, description: order.items.map((i) => i.name).join(' + ').slice(0, 200) }],
        }),
      });
      const paymobOrder = await orderRes.json();
      if (!paymobOrder.id) return res.status(502).json({ error: 'فشل تسجيل الطلب عند Paymob', detail: paymobDetail(paymobOrder) });
      // نسجّل رقم الطلب عند Paymob علشان نقدر نسأل عن نتيجة الدفع بعدين
      try {
        order.paymob = order.paymob || {};
        order.paymob.tries = (order.paymob.tries || []).concat({ orderId: paymobOrder.id, at: new Date().toISOString(), amount: order.total }).slice(-8);
        await saveOrders(orders);
      } catch {}

      // 3) مفتاح الدفع
      const nameParts = order.customer.name.trim().split(/\s+/);
      const keyRes = await fetch(`${PAYMOB}/acceptance/payment_keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          auth_token: token,
          amount_cents: amountCents,
          expiration: 3600,
          order_id: paymobOrder.id,
          currency: 'EGP',
          integration_id: Number(installments ? cfg.installmentIntegrationId : cfg.integrationId),
          billing_data: {
            first_name: nameParts[0] || 'NA',
            last_name: nameParts.slice(1).join(' ') || 'NA',
            phone_number: '+2' + order.customer.phone,
            email: 'customer@fixit.eg',
            street: order.customer.address?.slice(0, 100) || 'NA',
            city: order.customer.city || 'Cairo',
            country: 'EG',
            apartment: 'NA', floor: 'NA', building: 'NA',
            shipping_method: 'NA', postal_code: 'NA', state: 'NA',
          },
        }),
      });
      const paymentKey = await keyRes.json();
      if (!paymentKey.token) {
        console.error('Paymob payment_keys failed', JSON.stringify(paymentKey).slice(0, 500));
        return res.status(502).json({
          error: 'فشل إنشاء مفتاح الدفع — راجع ' + (installments ? 'PAYMOB_INSTALLMENT_INTEGRATION_ID' : 'PAYMOB_INTEGRATION_ID'),
          detail: paymobDetail(paymentKey),
        });
      }

      return res.status(200).json({
        iframe_url: `https://accept.paymob.com/api/acceptance/iframes/${installments ? cfg.installmentIframeId : cfg.iframeId}?payment_token=${paymentKey.token}`,
      });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}

// رسالة Paymob المختصرة (من غير أي مفاتيح) عشان نعرف سبب الرفض
function paymobDetail(r) {
  try { return JSON.stringify(r).replace(/"token"\s*:\s*"[^"]*"/g, '').slice(0, 300); } catch { return ''; }
}
