// إرسال الإيميلات عبر Resend — يعمل فقط لو RESEND_API_KEY مضبوط
// المتغيرات في Vercel:
//   RESEND_API_KEY  = مفتاح Resend
//   EMAIL_FROM      = العنوان المرسِل، مثلاً "FixIt <orders@fixitauto.parts>"
//                     (لو مش مضبوط بيستخدم دومين Resend التجريبي)
const FROM = process.env.EMAIL_FROM || 'FixIt <onboarding@resend.dev>';
const KEY = process.env.RESEND_API_KEY;

export function emailEnabled() {
  return Boolean(KEY);
}

// قالب موحّد بهوية FixIt (متجاوب وبسيط عشان يظهر في كل برامج الإيميل)
function wrap(title, bodyHtml, accent = '#f97316') {
  return `<!DOCTYPE html><html dir="rtl" lang="ar"><body style="margin:0;background:#f4f5f7;font-family:Tahoma,Arial,sans-serif;color:#101828;">
  <div style="max-width:560px;margin:0 auto;padding:24px;">
    <div style="background:${accent};color:#fff;padding:18px 22px;border-radius:14px 14px 0 0;font-size:22px;font-weight:bold;">🔧 FixIt</div>
    <div style="background:#fff;padding:24px 22px;border-radius:0 0 14px 14px;border:1px solid #e4e7ec;border-top:none;">
      <h2 style="margin:0 0 14px;font-size:19px;">${title}</h2>
      ${bodyHtml}
    </div>
    <p style="text-align:center;color:#98a2b3;font-size:12px;margin-top:16px;">
      FixIt — قطع غيار BMW & MINI · <a href="https://fixitauto.parts" style="color:${accent};">fixitauto.parts</a>
    </p>
  </div></body></html>`;
}

async function send(to, subject, html) {
  if (!KEY || !to) return;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: FROM, to: [to], subject, html }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) console.warn('Resend error', res.status, await res.text().catch(() => ''));
  } catch (e) {
    console.warn('Email send failed (non-blocking):', e.message);
  }
}

const money = (n) => new Intl.NumberFormat('ar-EG').format(n) + ' ج.م';

/* ---------- الإيميلات الجاهزة ---------- */

export function sendWelcome(user) {
  if (!user.email) return;
  const html = wrap('أهلاً بيك في FixIt 🧡', `
    <p>يا هلا ${escapeHtml(user.name)}، حسابك اتفعّل بنجاح!</p>
    <p>من دلوقتي هتقدر تتابع طلباتك، تجمّع نقاط مع كل شراء، وتوصلك تذكيرات صيانة عربيتك.</p>
    <p style="margin-top:18px;"><a href="https://fixitauto.parts/shop.html" style="background:#f97316;color:#fff;padding:11px 22px;border-radius:10px;text-decoration:none;display:inline-block;">ابدأ التسوق 🚗</a></p>`);
  return send(user.email, 'أهلاً بيك في FixIt 🔧', html);
}

export function sendOrderConfirm(order, email) {
  if (!email) return;
  const rows = order.items.map((i) =>
    `<tr><td style="padding:6px 0;border-bottom:1px solid #eee;">${escapeHtml(i.name)} × ${i.qty}</td>
     <td style="padding:6px 0;border-bottom:1px solid #eee;text-align:left;">${money(i.price * i.qty)}</td></tr>`).join('');
  const html = wrap('استلمنا طلبك بنجاح ✅', `
    <p>شكراً ${escapeHtml(order.customer.name)}! طلبك رقم <b>${escapeHtml(order.number)}</b> اتسجّل.</p>
    <table style="width:100%;border-collapse:collapse;font-size:14px;margin:14px 0;">${rows}
      <tr><td style="padding:10px 0;font-weight:bold;">الإجمالي</td>
          <td style="padding:10px 0;text-align:left;font-weight:bold;color:#ea580c;">${money(order.total)}</td></tr>
    </table>
    <p>هنتواصل معاك على ${escapeHtml(order.customer.phone)} لتأكيد الطلب وتحديد الشحن.</p>
    <p><a href="https://fixitauto.parts/track.html?number=${encodeURIComponent(order.number)}&phone=${encodeURIComponent(order.customer.phone)}" style="color:#ea580c;">تابع حالة طلبك ←</a></p>`);
  return send(email, `تأكيد طلبك ${order.number} — FixIt`, html);
}

const STATUS_MSG = {
  confirmed: ['تم تأكيد طلبك ✅', 'طلبك اتأكد وجاري تجهيزه.'],
  shipped: ['طلبك في الطريق 🚚', 'طلبك اتشحن ودلوقتي في الطريق ليك.'],
  delivered: ['تم تسليم طلبك 📦', 'اتسلّم طلبك — شكراً لتعاملك مع FixIt 🧡'],
  cancelled: ['تم إلغاء طلبك', 'للأسف اتلغى طلبك. لو عندك استفسار كلمنا.'],
};

export function sendStatusUpdate(order, email) {
  if (!email || !STATUS_MSG[order.status]) return;
  const [subject, line] = STATUS_MSG[order.status];
  const html = wrap(subject, `
    <p>${escapeHtml(line)}</p>
    <p>طلب رقم <b>${escapeHtml(order.number)}</b> — الإجمالي ${money(order.total)}</p>
    <p><a href="https://fixitauto.parts/track.html?number=${encodeURIComponent(order.number)}&phone=${encodeURIComponent(order.customer.phone)}" style="color:#ea580c;">تفاصيل الطلب ←</a></p>
    ${order.status === 'delivered' && Array.isArray(order.items) && order.items.length ? `
    <hr style="border:none;border-top:1px solid #eee;margin:16px 0">
    <p><b>رأيك يهمنا ⭐</b> قيّم القطع اللي اشتريتها في دقيقة — تقييمك بيساعد عملاء تانيين يختاروا صح:</p>
    <ul>${order.items.slice(0, 10).map((i) => `<li><a href="https://fixitauto.parts/p/${encodeURIComponent(i.id)}#reviews-section" style="color:#ea580c;">${escapeHtml(i.name)}</a></li>`).join('')}</ul>` : ''}`);
  return send(email, `${subject} — ${order.number}`, html);
}

export function sendMaintenanceReminder(entry, email) {
  if (!email) return;
  const html = wrap('تذكير صيانة عربيتك 🔧', `
    <p>يا ${escapeHtml(entry.customerName || 'صديقنا')}، فاكر إن ميعاد <b>${escapeHtml(entry.title)}</b> قرّب؟</p>
    <p>الموعد: <b>${escapeHtml(entry.dueDate)}</b></p>
    <p>حافظ على عربيتك في أفضل حالة — احجز صيانتك دلوقتي.</p>
    <p><a href="https://wa.me/201125157767" style="background:#16a34a;color:#fff;padding:11px 22px;border-radius:10px;text-decoration:none;display:inline-block;">احجز واتساب 💬</a></p>`);
  return send(email, 'تذكير صيانة عربيتك — FixIt', html);
}

// 🧾 إشعار للإدارة بطلب حاسبة توفير / تسعير مقايسة جديد
export function sendSavingsLeadEmail(lead, to) {
  const dest = to || process.env.NOTIFY_EMAIL || process.env.ADMIN_EMAIL;
  if (!dest) return;
  const modeLabel = lead.mode === 'quote' ? 'تسعير مقايسة' : 'حساب توفير من فاتورة';
  const t = lead.totals || {};
  const needs = (lead.unsure?.length || 0) + (lead.unmatched?.length || 0);
  const html = wrap(`طلب جديد: ${modeLabel} 🧾`, `
    <p><b>العميل:</b> ${escapeHtml(lead.name)} — <b>الموبايل:</b> ${escapeHtml(lead.phone)}</p>
    <p><b>العربية:</b> ${escapeHtml(lead.car || '—')}</p>
    <p><b>قطع تم تسعيرها:</b> ${t.matchedCount || 0} · <b>محتاجة مراجعة موظف:</b> ${needs}</p>
    ${lead.mode !== 'quote' && t.saving ? `<p><b>التوفير المقدّر:</b> ${money(t.saving)} (${t.savingPct}%)</p>` : ''}
    <p>الصور والتفاصيل الكاملة في لوحة التحكم:</p>
    <p><a href="https://fixitauto.parts/admin.html#leads" style="background:#f97316;color:#fff;padding:11px 22px;border-radius:10px;text-decoration:none;display:inline-block;">افتح لوحة التحكم ←</a></p>`);
  return send(dest, `طلب ${modeLabel} — ${lead.name}`, html);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------- ✉️ إيميلات أوتوماتيك (بتتبعت من المهمة اليومية) ---------- */
const SITE_URL = 'https://fixitauto.parts';
const btn = (href, label, color = '#f97316') => `<p><a href="${href}" style="background:${color};color:#fff;padding:12px 24px;border-radius:10px;text-decoration:none;display:inline-block;font-weight:bold;">${label}</a></p>`;

// 🛒 سلة متروكة — برابط بيرجّع السلة كاملة
export function sendAbandonedCart(cart, email) {
  if (!email) return;
  const link = SITE_URL + '/cart.html?r=' + (cart.items || []).map((i) => encodeURIComponent(i.id) + ':' + (i.qty || 1)).join(',');
  const rows = (cart.items || []).map((i) => `<li>${escapeHtml(i.name)}${i.qty > 1 ? ' ×' + i.qty : ''}</li>`).join('');
  const html = wrap('سلتك لسه مستنياك 🛒', `
    <p>يا ${escapeHtml(cart.name || 'صديقنا')}، سبت القطع دي في السلة:</p><ul>${rows}</ul>
    <p>الكميات محدودة — كمّل طلبك قبل ما تخلص.</p>
    ${btn(link, 'كمّل طلبك ←')}
    <p style="color:#667085;font-size:13px;">محتاج تتأكد إن القطعة بتركب على عربيتك؟ ابعتلنا رقم الشاسيه على الواتساب وإحنا نأكدلك.</p>`);
  return send(email, 'نسيت حاجة في سلتك؟ 🛒 — FixIt', html);
}

// ⏰ نقاط هتنتهي قريب
export function sendPointsExpiring(user, amount, date) {
  if (!user || !user.email) return;
  const d = new Date(date).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' });
  const html = wrap(`⭐ ${amount} نقطة هتنتهي يوم ${d}`, `
    <p>يا ${escapeHtml(user.name || 'صديقنا')}، عندك <b>${amount} نقطة</b> = <b>${money(amount)}</b> خصم بتنتهي يوم <b>${d}</b>.</p>
    <p>استخدمها في أي طلب قبل الميعاد — بتتخصم لوحدها من السلة.</p>
    ${btn(SITE_URL + '/shop.html', 'استخدم نقاطك دلوقتي ←')}`);
  return send(user.email, `⏰ ${amount} نقطة هتضيع يوم ${d} — FixIt`, html);
}

// ⭐ طلب تقييم بعد التسليم
export function sendReviewRequest(order, email) {
  if (!email) return;
  const rows = (order.items || []).filter((i) => i.id).map((i) => `<li><a href="${SITE_URL}/product.html?id=${encodeURIComponent(i.id)}#reviews-section" style="color:#f97316;">${escapeHtml(i.name)}</a></li>`).join('');
  const html = wrap('القطعة ركبت تمام؟ ⭐', `
    <p>يا ${escapeHtml((order.customer && order.customer.name) || 'صديقنا')}، نتمنى طلبك <b>${escapeHtml(order.number)}</b> يكون وصلك وركب تمام.</p>
    <p>رأيك بيفرق معانا وبيساعد غيرك يختار صح — دقيقة واحدة:</p><ul>${rows}</ul>
    <p style="color:#667085;font-size:13px;">لو فيه أي مشكلة في القطعة، رد على الإيميل ده أو كلمنا واتساب وهنحلّها.</p>`);
  return send(email, 'إيه رأيك في طلبك من FixIt؟ ⭐', html);
}
