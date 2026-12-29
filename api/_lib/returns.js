// ↩️ حساب المرتجع على الطلب — نفس القاعدة في السيرفر والتحليلات ولوحة الإدارة (admin.html فيها نسخة من نفس المنطق)
//
// returnedAmount = الفلوس اللي رجعت للعميل فعلاً (كاش أو رصيد).
// لكن لو القطع رجعت والعميل ماخدش فلوس (رفضها عند الاستلام قبل ما يدفع، أو المرتجع اتسجّل «من غير فلوس» أو بمبلغ 0)
// قيمتها برضه لازم تتشال من الطلب — وإلا الإجمالي والمكسب يفضلوا زي ما هما كأن القطع اتباعت.
const num = (x) => Number(x) || 0;

// اللي العميل كان هيدفعه في البنود دي (بنسبتها من الفاتورة، من غير الشحن ورسوم الفيزا)
export function paidShareOf(order, itemsVal) {
  const base = (order.items || []).reduce((s, i) => s + num(i.price) * num(i.qty), 0) || 1;
  const paid = Math.max(0, num(order.total) - num(order.shipping) - num(order.cardFee));
  return Math.round(paid * Math.min(1, num(itemsVal) / base));
}

// قيمة القطع اللي رجعت من غير ما فلوس تطلع للعميل (إرجاع بس — الاستبدال والضمان العميل بياخد بداله)
export function returnedNoMoney(order) {
  let cut = 0;
  for (const r of [...(order.returns || []), order.returnRequest]) {
    if (!r || r.status !== 'approved') continue;
    if (r.kind && r.kind !== 'refund') continue;
    if (r.method === 'credit') continue; // الرصيد بيتحسب في returnedAmount حتى لو العميل مالوش حساب
    if (num(r.refunded) > 0 || num(r.offDue) > 0) continue;
    cut += paidShareOf(order, r.amount);
  }
  return cut;
}

// كل اللي اتشال من الطلب بسبب المرتجعات (فلوس رجعت + قطع رجعت من غير فلوس) — مايزيدش عن الإجمالي
export function returnedOff(order) {
  if (!order) return 0;
  return Math.min(num(order.total), num(order.returnedAmount) + returnedNoMoney(order));
}

// صافي الفاتورة بعد المرتجع
export const totalAfterReturns = (order) => Math.max(0, num(order && order.total) - returnedOff(order));
