/* ↩️🛡️ الإرجاع والاستبدال والضمان لكل قطعة — في صفحة حساب العميل */
const RW = (() => {
  const DAY = 864e5;
  const L = (ar, en) => (LANG === 'en' ? en : ar);
  let prods = null;
  const fd = (t) => new Date(t).toLocaleDateString(LANG === 'en' ? 'en-GB' : 'ar-EG', { day: 'numeric', month: 'short', year: 'numeric' });

  function warrantyMonths(w) {
    w = String(w || '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
    if (!w.trim() || /بدون|مفيش|no warranty/i.test(w)) return 0;
    if (/سنتين/.test(w)) return 24;
    const n = Number((w.match(/\d+(\.\d+)?/) || [])[0]) || 1;
    if (/سن|year/i.test(w)) return n * 12;
    if (/يوم|day/i.test(w)) return n / 30.4;
    if (/اسبوع|أسبوع|week/i.test(w)) return n / 4.3;
    return n;
  }
  function returnedQty(o) {
    const out = {};
    for (const r of [...(o.returns || []), o.returnRequest].filter(Boolean)) {
      if (r.status === 'rejected' || !Array.isArray(r.items)) continue;
      for (const i of r.items) out[i.idx] = (out[i.idx] || 0) + (Number(i.qty) || 0);
    }
    return out;
  }
  // حالة القطعة: الضمان (باقي كام يوم) + الإرجاع (باقي كام يوم) + اللي اترجع منها
  function status(o, i, idx) {
    const wText = i.warranty || (prods && (prods.find((p) => p.id === i.id) || {}).warranty) || '';
    const wMonths = warrantyMonths(wText);
    const delivered = o.status === 'delivered';
    const D = Date.parse(o.deliveredAt || o.updatedAt || o.createdAt);
    const days = Number(SITE.returnDays) || 14;
    const st = { wText, wMonths, wWait: !delivered, delivered, D };
    if (wMonths && delivered) {
      st.wEnd = D + wMonths * 30.4 * DAY;
      st.wLeft = Math.ceil((st.wEnd - Date.now()) / DAY);
      st.wPct = Math.max(0, Math.min(100, Math.round((st.wEnd - Date.now()) / (st.wEnd - D) * 100)));
    }
    st.retEnd = delivered ? D + days * DAY : null;
    st.retLeft = delivered ? Math.ceil((st.retEnd - Date.now()) / DAY) : null;
    st.returned = returnedQty(o)[idx] || 0;
    st.left = Math.max(0, (Number(i.qty) || 0) - st.returned);
    st.canReturn = st.left > 0 && (['shipped', 'with_courier'].includes(o.status) || (delivered && st.retLeft > 0));
    st.canWarranty = st.left > 0 && wMonths > 0 && delivered && st.wLeft > 0;
    return st;
  }
  function warrantyChip(st, long) {
    if (!st.wMonths) return long ? '' : `<span class="oi-chip muted">${L('بدون ضمان', 'No warranty')}</span>`;
    if (st.wWait) return `<span class="oi-chip">🛡️ ${esc(st.wText)} — ${L('بيبدأ من يوم الاستلام', 'starts on delivery')}</span>`;
    if (st.wLeft <= 0) return `<span class="oi-chip over">🛡️ ${L('الضمان انتهى', 'Warranty ended')} ${fd(st.wEnd)}</span>`;
    const cls = st.wLeft <= 21 ? 'soon' : 'ok';
    return `<span class="oi-chip ${cls}">🛡️ ${L(`باقي <b>${st.wLeft}</b> يوم ضمان`, `<b>${st.wLeft}</b> days of warranty left`)}${long ? ` <small>(${L('لحد', 'until')} ${fd(st.wEnd)})</small>` : ''}<i class="oi-bar"><i style="width:${st.wPct}%"></i></i></span>`;
  }
  function itemRow(o, i, idx) {
    const st = status(o, i, idx);
    const ret = st.returned ? `<span class="oi-chip muted">↩️ ${L(`اترجع ${st.returned}`, `${st.returned} returned`)}</span>`
      : st.delivered && st.retLeft > 0 ? `<span class="oi-chip ${st.retLeft <= 3 ? 'soon' : ''}">↩️ ${L(`باقي ${st.retLeft} يوم للإرجاع`, `${st.retLeft} days to return`)}</span>` : '';
    return `<div class="oi-row"><span class="oi-name">${esc(i.name)} <small>×${i.qty}</small></span><span class="oi-chips">${warrantyChip(st)}${ret}</span></div>`;
  }
  const KAR = { refund: L('↩️ إرجاع', '↩️ Return'), exchange: L('🔄 استبدال', '🔄 Exchange'), warranty: L('🛡️ ضمان', '🛡️ Warranty') };
  function requestHtml(o) {
    const r = o.returnRequest;
    if (!r) return '';
    const what = Array.isArray(r.items) ? r.items.map((i) => esc(i.name) + (i.qty > 1 ? ' ×' + i.qty : '')).join('، ') : L('الطلب كله', 'whole order');
    const head = `${KAR[r.kind] || KAR.refund}: ${what}`;
    if (r.status === 'approved') return `<div class="rt-st ok">✅ ${head} — ${L('اتوافق عليه', 'approved')}${r.credit ? ` · ${L('رصيد', 'credit')} ${moneyEGP(r.credit)}` : ''}</div>`;
    if (r.status === 'rejected') return `<div class="rt-st bad">❌ ${head} — ${L('اترفض', 'rejected')}${r.note ? ' · ' + esc(r.note) : ''} <a target="_blank" rel="noopener" href="${waLink(L('عاوز أفهم سبب رفض طلب الإرجاع ', 'About my rejected return ') + o.number)}">${L('كلّمنا', 'Contact us')}</a></div>`;
    return `<div class="rt-st wait">⏳ ${head} — ${L('بنراجعه وهنكلمك', 'under review, we will call you')} <a target="_blank" rel="noopener" href="${waLink(L('صور القطعة لطلب الإرجاع ', 'Photos for my return ') + o.number)}">📸 ${L('ابعت صور', 'Send photos')}</a></div>`;
  }
  function actionsHtml(o) {
    if (o.returnRequest && o.returnRequest.status === 'pending') return '';
    const sts = (o.items || []).map((i, idx) => status(o, i, idx));
    if (sts.some((x) => x.canReturn)) return `<button class="btn btn-outline btn-sm" data-rt="${esc(o.id)}" data-kind="refund">↩️ ${L('إرجاع أو استبدال', 'Return / exchange')}</button>`;
    if (sts.some((x) => x.canWarranty)) return `<button class="btn btn-outline btn-sm" data-rt="${esc(o.id)}" data-kind="warranty">🛡️ ${L('استخدم الضمان', 'Warranty claim')}</button>`;
    return '';
  }

  // 🧾 الفورم: يختار القطعة + الكمية + نوع الطلب + السبب
  function open(o, kind, onlyIdx) {
    document.getElementById('rt-modal')?.remove();
    const sts = (o.items || []).map((i, idx) => status(o, i, idx));
    const anyRet = sts.some((x) => x.canReturn), anyW = sts.some((x) => x.canWarranty);
    if (kind !== 'warranty' && !anyRet) kind = 'warranty';
    if (kind === 'warranty' && !anyW) kind = 'refund';
    const days = Number(SITE.returnDays) || 14;
    const m = document.createElement('div');
    m.id = 'rt-modal'; m.className = 'rt-modal';
    const draw = () => {
      const ok = (st) => (kind === 'warranty' ? st.canWarranty : st.canReturn);
      const reasons = kind === 'warranty'
        ? [['defect', L('فيها عيب أو بطّلت تشتغل', 'Defect / stopped working')], ['other', L('سبب تاني', 'Other')]]
        : [['wrong', L('مش هي القطعة / مش مناسبة لعربيتي', 'Wrong part / does not fit')], ['defect', L('فيها عيب أو مش شغالة', 'Defective')], ['damaged', L('وصلت مكسورة أو متخبطة', 'Arrived damaged')], ['changed', L('غيّرت رأيي / مش محتاجها', 'Changed my mind')], ['other', L('سبب تاني', 'Other')]];
      m.innerHTML = `<div class="rt-card">
        <div class="rt-top"><h3>${L('طلب', 'Request for')} ${esc(o.number)}</h3><button type="button" class="rt-x" aria-label="close">✕</button></div>
        <div class="rt-kinds">
          ${anyRet ? `<label class="${kind === 'refund' ? 'on' : ''}"><input type="radio" name="rt-kind" value="refund" ${kind === 'refund' ? 'checked' : ''}> ↩️ ${L('إرجاع', 'Return')}</label>
          <label class="${kind === 'exchange' ? 'on' : ''}"><input type="radio" name="rt-kind" value="exchange" ${kind === 'exchange' ? 'checked' : ''}> 🔄 ${L('استبدال', 'Exchange')}</label>` : ''}
          ${anyW ? `<label class="${kind === 'warranty' ? 'on' : ''}"><input type="radio" name="rt-kind" value="warranty" ${kind === 'warranty' ? 'checked' : ''}> 🛡️ ${L('ضمان', 'Warranty')}</label>` : ''}
        </div>
        <div class="rt-hint">${kind === 'warranty' ? L('بنفحص القطعة، ولو العيب مشمول في الضمان بنستبدلها أو نرجعلك قيمتها.', 'We inspect the part; covered defects are replaced or refunded.')
          : L(`الإرجاع والاستبدال خلال ${days} يوم من الاستلام، والقطعة ترجع بحالتها من غير تركيب.`, `Returns within ${days} days of delivery, uninstalled and in original condition.`)}</div>
        <b class="rt-lbl">${L('اختار القطعة', 'Choose the part')}</b>
        <div class="rt-items">${(o.items || []).map((i, idx) => { const st = sts[idx]; const can = ok(st);
          return `<label class="rt-item ${can ? '' : 'off'}"><input type="checkbox" data-idx="${idx}" ${can ? '' : 'disabled'} ${can && (onlyIdx === idx || (onlyIdx == null && (o.items.length === 1))) ? 'checked' : ''}>
            <span><b>${esc(i.name)}</b><small>${warrantyChip(st)} ${!can ? (st.left <= 0 ? L('اترجعت', 'already returned') : kind === 'warranty' ? L('مش عليها ضمان شغال', 'no active warranty') : L('مدة الإرجاع خلصت', 'return window over')) : st.delivered && kind !== 'warranty' ? L(`باقي ${st.retLeft} يوم للإرجاع`, `${st.retLeft} days left to return`) : ''}</small></span>
            ${st.left > 1 && can ? `<select data-qty="${idx}">${Array.from({ length: st.left }, (_, k) => `<option>${k + 1}</option>`).join('')}</select>` : ''}</label>`; }).join('')}</div>
        <b class="rt-lbl">${L('السبب', 'Reason')}</b>
        <select id="rt-why">${reasons.map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
        <textarea id="rt-note" rows="2" maxlength="300" placeholder="${L('اكتب تفاصيل لو حابب (مثلاً العطل بيحصل إمتى)', 'Details (optional)')}"></textarea>
        <button class="btn btn-green" id="rt-send" type="button">${L('ابعت الطلب', 'Send request')}</button>
        <div class="rt-err"></div>
      </div>`;
      m.querySelector('.rt-x').onclick = () => m.remove();
      m.querySelectorAll('input[name="rt-kind"]').forEach((r) => r.addEventListener('change', () => { kind = r.value; draw(); }));
      m.querySelector('#rt-send').onclick = async (e) => {
        const items = [...m.querySelectorAll('.rt-items input[type="checkbox"]:checked')].map((c) => { const idx = Number(c.dataset.idx); const q = m.querySelector(`[data-qty="${idx}"]`); return { idx, qty: q ? Number(q.value) : 1 }; });
        const err = m.querySelector('.rt-err');
        if (!items.length) { err.textContent = L('اختار القطعة الأول', 'Pick a part first'); return; }
        e.target.disabled = true;
        try {
          await api('/orders', { method: 'POST', body: JSON.stringify({ action: 'return_request', number: o.number, phone: o.customer.phone, kind, items, reasonKind: m.querySelector('#rt-why').value, reason: m.querySelector('#rt-note').value }) });
          const names = items.map((x) => o.items[x.idx].name).join('، ');
          m.querySelector('.rt-card').innerHTML = `<div class="rt-done"><div style="font-size:40px;">✅</div><h3>${L('طلبك وصلنا', 'Request received')}</h3>
            <p>${L('هنراجعه ونكلمك على الواتساب في أقرب وقت. ابعتلنا صور القطعة علشان نخلّص أسرع.', 'We will review it and contact you on WhatsApp. Send photos to speed things up.')}</p>
            <a class="btn btn-green" target="_blank" rel="noopener" href="${waLink(`${KAR[kind]} — ${o.number}\n${names}\n` + L('دي صور القطعة 👇', 'Photos of the part 👇'))}">📸 ${L('ابعت صور على واتساب', 'Send photos on WhatsApp')}</a>
            <button class="btn btn-outline" type="button" id="rt-close">${L('تمام', 'OK')}</button></div>`;
          m.querySelector('#rt-close').onclick = () => { m.remove(); if (typeof showAccount === 'function') showAccount(); };
        } catch (ex) { err.textContent = '⚠️ ' + ex.message; e.target.disabled = false; }
      };
    };
    draw();
    m.addEventListener('click', (e) => { if (e.target === m) m.remove(); });
    document.body.appendChild(m);
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-rt], [data-wclaim]');
    if (!b) return;
    const id = b.dataset.rt || b.dataset.wclaim;
    const o = (window.__myOrders || []).find((x) => x.id === id);
    if (!o) return;
    open(o, b.dataset.wclaim ? 'warranty' : b.dataset.kind || 'refund', b.dataset.idx != null ? Number(b.dataset.idx) : null);
  });
  async function loadProducts(orders) {
    if (prods || !(orders || []).some((o) => (o.items || []).some((i) => i.warranty === undefined))) return;
    try { prods = await api('/products'); } catch {}
  }
  return { status, itemRow, warrantyChip, requestHtml, actionsHtml, open, loadProducts, setProducts: (p) => { prods = p; } };
})();
