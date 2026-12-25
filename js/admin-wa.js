// 💬 لوحة واتساب في الأدمن: محادثات · إشعارات الطلبات · أرقام · الرسايل · التشغيل · الربط (البوتات في admin-team.js)
// بتستخدم أدوات admin.html (api, esc, toast, authHeaders, can, setNavBadge, STATUS_AR, money)
/* global container, api, esc, toast, authHeaders, can, setNavBadge, STATUS_AR, money, ME */
let waTab = 'chats', waOpen = null, waTimer = null, waFilter = 'all', waQ = '';
const waGet = (q) => api('/whatsapp?' + q, { headers: authHeaders() });
const waPost = (b) => api('/whatsapp', { method: 'POST', headers: authHeaders(), body: JSON.stringify(b) });
const waFb = (p) => /^fb\d+$/.test(String(p || ''));
const waLocal = (p) => waFb(p) ? 'ماسنجر' : String(p || '').replace(/^20(1\d{9})$/, '0$1');
const waPh = (p) => waFb(p) ? '<span class="status-pill st-shipped">ماسنجر</span>' : `<span dir="ltr">${esc(waLocal(p))}</span>`;
const waTime = (t) => { const d = new Date(t), day = (x) => x.toDateString(); return `<span dir="ltr">${day(d) === day(new Date()) ? d.toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'numeric' })}</span>`; };
const WA_ST = { sent: '✓ اتبعتت', delivered: '✓✓ وصلت', read: '👁 اتقرت', failed: '⚠️ ماوصلتش', skipped: '⏭ مااتبعتش' };
const WA_TPL = { APPROVED: ['✅ متوافق عليها', 'st-confirmed'], PENDING: ['⏳ بتتراجع', 'st-new'], REJECTED: ['❌ مرفوضة', 'st-cancelled'], PAUSED: ['⏸ موقوفة مؤقتاً', 'st-cancelled'], DISABLED: ['⛔ متقفلة', 'st-cancelled'], NONE: ['لسه ماتقدمتش', 'st-delivered'] };

const WA_BY = { bot: '💬 بوت العملاء', auto: '📦 أوتوماتيك', manager: '👨‍💼 المدير', staffbot: '👷 بوت الموظفين', buyer: '🏪 المشتريات', follow: '⏰ المتابعة', stock: '🔔 القطعة وصلت', ship: '🚚 الشحن' };

function startWaPulse() {
  if (startWaPulse.t || !can('whatsapp')) return;
  const tick = async () => { if (document.hidden) return; try { setNavBadge('whatsapp', (await waGet('view=badge')).unread); } catch {} };
  tick(); startWaPulse.t = setInterval(tick, 60000);
}

function loadWhatsApp() {
  const box = document.getElementById('tab-content');
  const tabs = [['chats', '💬 المحادثات'], ['log', '📦 إشعارات الطلبات'], ['stats', '📊 الأرقام']].concat(ME.owner ? [['tpl', '📝 الرسايل'], ['bot', '⚙️ التشغيل'], ['link', '🔗 الربط']] : []);
  if (!tabs.some(([k]) => k === waTab)) waTab = 'chats';
  box.innerHTML = `<div class="wa-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-wt="${k}" aria-selected="${k === waTab}" class="${k === waTab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="wa-body"><div class="spinner">جاري التحميل...</div></div>`;
  box.querySelectorAll('[data-wt]').forEach((b) => { b.onclick = () => { waTab = b.dataset.wt; loadWhatsApp(); }; });
  box.querySelector('.wa-tabs .on').scrollIntoView({ block: 'nearest', inline: 'center' });
  clearInterval(waTimer);
  const body = document.getElementById('wa-body');
  const run = { chats: waChats, log: waLog, stats: waStats, tpl: waTemplates, bot: waBot, link: waLink }[waTab];
  run(body).catch((e) => { body.innerHTML = `<div class="note">${esc(e.message)}</div>`; });
}
// زرار بيشتغل مرة واحدة لحد ما السيرفر يرد
function waBtn(el, fn) {
  if (el) el.onclick = async () => { el.disabled = true; try { await fn(); } catch (e) { toast('⚠️ ' + e.message); } finally { el.disabled = false; } };
}

// 📷 نصغّر الصورة قبل ما تتبعت (كاميرا الموبايل بتطلع 5 ميجا وأكتر)
async function waShrink(f) {
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => { throw new Error('الملف ده مش صورة'); }), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

/* ---------- المحادثات ---------- */
async function waChats(body) {
  let threads = await waGet('view=threads');
  body.innerHTML = `<div class="wa-box"><div class="wa-side"><div class="wa-find"><input id="wa-q" type="search" placeholder="دوّر بالاسم أو الرقم" aria-label="بحث" value="${esc(waQ)}"><select id="wa-f" aria-label="فلتر"><option value="all">كل المحادثات</option><option value="need">محتاجة رد</option></select></div><div class="wa-list"></div></div><div class="wa-chat"><div class="wa-empty">اختار محادثة من القائمة</div></div></div>`;
  const root = body.querySelector('.wa-box'), chat = body.querySelector('.wa-chat');
  body.querySelector('#wa-f').value = waFilter;
  const draw = () => {
    const q = waQ.trim().toLowerCase(), qd = q.replace(/\D/g, '');
    const list = threads.filter((t) => (waFilter === 'all' || t.needs || t.unread) && (!q || String(t.name || '').toLowerCase().includes(q) || (qd && (t.phone.includes(qd) || waLocal(t.phone).includes(qd)))));
    body.querySelector('.wa-list').innerHTML = list.map((t) => `<button class="wa-row ${t.phone === waOpen ? 'on' : ''}" data-p="${esc(t.phone)}"><span><b>${t.name ? esc(t.name) : waPh(t.phone)}</b><small class="t">${waTime(t.lastAt)}</small></span><span><small>${t.lastDir === 'out' ? '↩ ' : ''}${esc(t.last || '')}</small>${t.needs ? '<i class="wa-need" style="font-style:normal">محتاج رد</i>' : t.unread ? `<i class="wa-n" style="font-style:normal">${t.unread}</i>` : ''}</span></button>`).join('')
      || `<div class="wa-empty">${threads.length ? 'مفيش نتيجة' : 'لسه مفيش محادثات.<br>أول ما عميل يكتب على الرقم هتظهر هنا.'}</div>`;
    body.querySelectorAll('[data-p]').forEach((b) => { b.onclick = () => { waOpen = b.dataset.p; open(true); }; });
    setNavBadge('whatsapp', threads.filter((t) => t.unread || t.needs).length);
  };
  let sig = '';
  const open = async (first) => {
    const p = waOpen; if (!p) return;
    if (first) { root.classList.add('open'); chat.innerHTML = '<div class="spinner">جاري التحميل...</div>'; sig = ''; }
    let d;
    try { d = await waGet('view=thread&read=1&phone=' + p); } catch (e) { if (first) chat.innerHTML = `<div class="wa-empty">${esc(e.message)}</div>`; return; }
    if (p !== waOpen || !chat.isConnected) return;
    const t0 = threads.find((x) => x.phone === p); if (t0) { t0.unread = 0; t0.needs = d.thread.needs; } draw();
    const s = JSON.stringify([d.messages.map((m) => [m.id, m.status]), d.thread]); if (s === sig) return; // مفيش جديد — مانمسحش اللي الموظف بيكتبه
    sig = s;
    const t = d.thread, typed = chat.querySelector('#wa-text')?.value || '', focus = document.activeElement && document.activeElement.id === 'wa-text';
    const scr = chat.querySelector('.wa-msgs'), atEnd = !scr || scr.scrollHeight - scr.scrollTop - scr.clientHeight < 80, top = scr && scr.scrollTop;
    const paused = t.botOff || t.needs || (t.humanAt && Date.now() - t.humanAt < 12 * 36e5);
    chat.innerHTML = `<div class="wa-head"><button class="btn btn-sm btn-outline wa-back">→ رجوع</button><div><b>${t.name ? esc(t.name) : waPh(t.phone)}</b><small>${waPh(t.phone)}${t.optOut ? ' · 🔕 موقّف الإشعارات' : ''}</small></div>
        ${t.needs ? '<button class="btn btn-sm btn-green" id="wa-done">✓ خلصت</button>' : ''}<button class="btn btn-sm btn-outline" id="wa-bot">${paused ? '🤖 رجّع البوت' : '✋ وقّف البوت هنا'}</button></div>
      ${d.orders.length ? `<div class="wa-orders">${d.orders.map((o) => `<span class="status-pill st-${esc(o.status)}"><span dir="ltr">${esc(o.number)}</span> · ${STATUS_AR[o.status] || ''} · ${money(o.total)}</span>`).join('')}</div>` : ''}
      <div class="wa-msgs">${d.messages.map((m) => `<div class="wa-m ${m.dir === 'in' ? '' : 'out'}">${m.media ? `<button class="btn btn-sm btn-outline" data-media="${esc(m.media.id)}">${{ image: '📷 اعرض الصورة', audio: '🎤 شغّل الصوت', video: '🎬 اعرض الفيديو' }[m.type] || '📄 افتح الملف'}</button>` : ''}${m.text ? esc(m.text) : m.media || m.payload ? (m.payload ? '👆 داس زرار' : '') : 'رسالة من نوع مش مدعوم'}${m.heard ? `<small>${m.type === 'audio' ? '🎤' : '👁'} ${esc(m.heard)}</small>` : ''}${m.buttons ? `<small>${m.buttons.map((x) => `[ ${esc(x)} ]`).join(' ')}</small>` : ''}<small class="${m.status === 'failed' ? 'bad' : ''}">${waTime(m.at)}${m.dir === 'in' ? '' : ` · ${WA_BY[m.by] || '👤 ' + esc(m.by || '')} · ${WA_ST[m.status] || ''}${m.error ? ': ' + esc(m.error) : ''}`}</small></div>`).join('')}</div>
      ${t.window ? '<div class="wa-send"><button class="btn btn-outline" id="wa-img" type="button" aria-label="ابعت صورة">📷</button><input type="file" id="wa-file" accept="image/*" hidden><textarea id="wa-text" aria-label="الرد" placeholder="اكتب ردك..." maxlength="4000"></textarea><button class="btn btn-green" id="wa-go">ابعت</button></div>' : '<div class="note" style="border-radius:0">عدّى 24 ساعة على آخر رسالة من العميل. واتساب مابيسمحش برد عادي لحد ما يكتبلك تاني.</div>'}`;
    const ms = chat.querySelector('.wa-msgs'); ms.scrollTop = atEnd ? ms.scrollHeight : top;
    const ta = chat.querySelector('#wa-text'); if (ta) { ta.value = typed; if (focus) ta.focus(); }
    chat.querySelector('.wa-back').onclick = () => { waOpen = null; root.classList.remove('open'); draw(); };
    const again = async () => { sig = ''; await open(); };
    waBtn(chat.querySelector('#wa-go'), async () => { if (!ta.value.trim()) return; await waPost({ action: 'reply', phone: p, text: ta.value }); ta.value = ''; await again(); });
    const file = chat.querySelector('#wa-file'), img = chat.querySelector('#wa-img');
    if (img) { img.onclick = () => file.click(); file.onchange = async () => {
      const f = file.files[0]; file.value = ''; if (!f) return; img.disabled = true;
      try { const image = await waShrink(f); await waPost({ action: 'reply', phone: p, image, text: ta.value }); ta.value = ''; await again(); } catch (e) { toast('⚠️ ' + e.message); } finally { img.disabled = false; }
    }; }
    waBtn(chat.querySelector('#wa-bot'), async () => { await waPost({ action: 'bot', phone: p, on: Boolean(paused) }); await again(); });
    waBtn(chat.querySelector('#wa-done'), async () => { await waPost({ action: 'done', phone: p }); await again(); });
    chat.querySelectorAll('[data-media]').forEach((b) => waBtn(b, async () => {
      const f = await waGet('media=' + b.dataset.media), src = `data:${f.mime};base64,${f.data}`;
      const el = document.createElement(f.mime.startsWith('image/') ? 'img' : f.mime.startsWith('audio/') ? 'audio' : f.mime.startsWith('video/') ? 'video' : 'a');
      if (el.tagName === 'A') { el.href = src; el.download = 'whatsapp.pdf'; el.textContent = '⬇️ نزّل الملف'; } else { el.src = src; el.controls = true; el.alt = 'صورة من العميل'; }
      b.replaceWith(el);
    }));
  };
  body.querySelector('#wa-q').oninput = (e) => { waQ = e.target.value; draw(); };
  body.querySelector('#wa-f').onchange = (e) => { waFilter = e.target.value; draw(); };
  draw(); if (waOpen) open(true);
  waTimer = setInterval(async () => {
    if (!body.isConnected) return clearInterval(waTimer);
    if (document.hidden) return;
    try { threads = await waGet('view=threads'); if (!body.isConnected) return; draw(); await open(); } catch {}
  }, 10000);
}

/* ---------- إشعارات الطلبات ---------- */
async function waLog(body) {
  const list = await waGet('view=log');
  body.innerHTML = list.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>الطلب</th><th>العميل</th><th>الرسالة</th><th>الحالة</th><th>الوقت</th><th></th></tr></thead><tbody>${list.map((x) => `<tr><td dir="ltr">${esc(x.order)}</td><td>${esc(x.name)}<br><small class="muted">${waPh(x.to)}</small></td><td>${esc(x.label)}</td><td><span class="status-pill ${{ failed: 'st-cancelled', skipped: 'st-new', read: 'st-confirmed', delivered: 'st-confirmed' }[x.status] || 'st-delivered'}">${WA_ST[x.status]}</span>${x.error ? `<br><small class="muted">${esc(x.error)}</small>` : ''}</td><td>${waTime(x.at)}</td><td>${['failed', 'skipped'].includes(x.status) && x.order !== 'ORD-000000' ? `<button class="btn btn-sm btn-outline" data-re="${esc(x.order)}" data-ev="${esc(x.ev)}">🔁 تاني</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`
    : '<div class="empty-state"><span class="icon">📦</span>لسه مفيش إشعارات. أول ما تشغّلها، كل رسالة طلب هتظهر هنا: وصلت ولا اتقرت ولا فشلت.</div>';
  body.querySelectorAll('[data-re]').forEach((b) => waBtn(b, async () => { await waPost({ action: 'template', order: b.dataset.re, ev: b.dataset.ev }); toast('✓ اتبعتت'); loadWhatsApp(); }));
}

/* ---------- الأرقام ---------- */
async function waStats(body) {
  const d = await waGet('view=overview'), s = d.stats, sum = (k) => s.reduce((a, x) => a + x[k], 0);
  const sent = sum('out') + sum('tpl'), max = Math.max(1, ...s.map((x) => x.in + x.out + x.tpl));
  const card = (l, v) => `<div class="stat-card"><div class="label">${l}</div><div class="value">${v}</div></div>`;
  body.innerHTML = `<div class="stats-grid wa-stats">${card('محادثات محتاجة رد', d.waiting)}${card('رسايل من العملاء', sum('in'))}${card('ردود البوت', sum('bot'))}${card('ردود الموظفين', Math.max(0, sum('out') - sum('bot')))}${card('إشعارات طلبات', sum('tpl'))}${card('رسايل ماوصلتش', sum('failed'))}</div>
    <div class="panel"><h3>كل الرسايل يوم بيوم (آخر 30 يوم)</h3><div class="wa-bars" style="margin-top:12px">${s.map((x) => { const n = x.in + x.out + x.tpl; return `<i style="height:${n / max * 100}%" title="${x.day}: ${n}"></i>`; }).join('')}</div>
    <p class="muted" style="font-size:13px;margin-top:10px">بعتنا ${sent} رسالة، ووصل منها ${sum('delivered')}، واتقرى ${sum('read')}. العميل اللي قافل علامة القراءة بيتحسب «وصلت» بس. تكلفة الرسايل الفعلية بتظهر في حساب Meta.</p></div>`;
}

/* ---------- الرسايل (القوالب) ---------- */
async function waTemplates(body) {
  const d = await waGet('view=overview');
  body.innerHTML = `<div class="sh-toolbar"><p class="muted" style="font-size:14px;margin:0;max-width:60ch">دي الرسايل اللي بتتبعت لوحدها. Meta لازم توافق على كل واحدة الأول، واللي لسه ماتوافقش عليها مش بتتبعت.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn btn-sm btn-outline" id="wa-ref">🔄 حدّث الحالة</button><button class="btn btn-sm btn-green" id="wa-sub">📤 قدّم الرسايل لـ Meta</button></div></div>
    ${d.templates.map((t) => { const [l, c] = WA_TPL[t.status] || [t.status, 'st-delivered']; return `<div class="panel"><div class="wa-sw" style="padding:0;border:0;justify-content:space-between">${t.team ? `<b>${t.label}</b>` : `<label style="display:flex;gap:10px"><input type="checkbox" data-ev="${t.ev}" ${d.settings.events[t.ev] ? 'checked' : ''}><b>${t.label}</b></label>`}<span class="status-pill ${c}">${esc(l)}</span></div><div class="wa-tpl">${esc(t.text)}${t.button ? `\n\n🔗 ${esc(t.button)}` : ''}</div>${t.reason ? `<small class="muted">سبب Meta: ${esc(t.reason)}</small>` : ''}${t.category === 'MARKETING' ? '<small class="muted">Meta حسبتها رسالة إعلانية، فسعرها أعلى من إشعارات الطلبات. </small>' : ''}${t.status !== 'APPROVED' ? `<div style="margin-top:6px;"><button class="btn btn-sm btn-outline" data-tpl-submit="${esc(t.ev)}">📤 قدّمه لميتا</button></div>` : ''}</div>`; }).join('')}`;
  waBtn(body.querySelector('#wa-ref'), async () => { await waPost({ action: 'refreshTemplates' }); loadWhatsApp(); });
  waBtn(body.querySelector('#wa-sub'), async () => { const r = await waPost({ action: 'submitTemplates' }); toast(r.failed.length ? '⚠️ ' + r.failed.join(' | ') : r.sent ? `✓ اتقدم ${r.sent} رسايل` : 'كل الرسايل متقدمة قبل كده'); loadWhatsApp(); });
  body.querySelectorAll('[data-ev]').forEach((c) => { c.onchange = async () => { try { await waPost({ action: 'settings', events: { [c.dataset.ev]: c.checked } }); toast('✓ اتحفظ'); } catch (e) { c.checked = !c.checked; toast('⚠️ ' + e.message); } }; });
}

/* ---------- التشغيل ---------- */
async function waBot(body) {
  const d = await waGet('view=overview'), s = d.settings, tp = d.templates.filter((t) => !t.team), ok = tp.filter((t) => t.status === 'APPROVED').length;
  body.innerHTML = `<div class="panel">
      <div class="wa-sw"><input type="checkbox" id="wa-on" ${s.on ? 'checked' : ''}><label for="wa-on">📦 إشعارات الطلبات للعملاء<small>${ok ? `${ok} من ${tp.length} رسايل متوافق عليها.` : 'لسه مفيش رسايل متوافق عليها من Meta، فمش هيتبعت حاجة حتى لو شغّلتها.'}</small></label></div>
      <div class="wa-sw" style="border:0"><input type="checkbox" id="wa-inv" ${s.autoInvoice ? 'checked' : ''}><label for="wa-inv">🔗 تسجيل الطلب المؤكد في موس تك لوحده<small>أول ما تأكّد طلب الموقع، فاتورته تتعتمد في موس تك: المخزون يتخصم والمبلغ يتسجّل على العميل. التحصيل بتسجّله هناك. لو فيه نقص أو قطعة مش متسجلة بتفضل مسودة ويوصلك إشعار.</small></label></div></div>
    <p class="muted" style="font-size:14px">تشغيل البوتات وتعليماتها في قسم <a href="#bots" id="wa-gob">🏢 شركة البوتات</a>.</p>`;
  const sw = (id, k) => { const c = body.querySelector(id); c.onchange = async () => { try { await waPost({ action: 'settings', [k]: c.checked }); toast(c.checked ? '✓ اشتغل' : '✓ وقف'); } catch (e) { c.checked = !c.checked; toast('⚠️ ' + e.message); } }; };
  sw('#wa-on', 'on'); sw('#wa-inv', 'autoInvoice');
  body.querySelector('#wa-gob').onclick = (e) => { e.preventDefault(); container.querySelector('.sh-nav-item[data-tab="bots"]')?.click(); };
}

/* ---------- الربط ---------- */
async function waLink(body) {
  const d = await waGet('view=overview'), c = d.config, p = d.phone || {};
  const keys = [['WHATSAPP_TOKEN', c.token, 'التوكن الدائم من System Users'], ['WHATSAPP_PHONE_ID', c.phoneId, 'Phone number ID من صفحة API Setup'], ['WHATSAPP_WABA_ID', c.wabaId, 'WhatsApp Business Account ID من نفس الصفحة'], ['WHATSAPP_APP_SECRET', c.appSecret, 'App Secret من App settings ← Basic'], ['WHATSAPP_VERIFY_TOKEN', c.verifyToken, 'كلمة سر من اختيارك، هتكتبها عند Meta كمان']];
  const Q = { GREEN: '🟢 ممتازة', YELLOW: '🟡 متوسطة', RED: '🔴 ضعيفة — قلّل الإرسال' };
  body.innerHTML = `
    <div class="note" style="margin-bottom:14px">⚠️ ماتستخدمش رقم المتجر الأساسي (${waPh(d.storeNumber)}) هنا وهو شغّال على تطبيق واتساب. اربط خط تاني.</div>
    <div class="panel"><h3>1. المفاتيح في Vercel</h3><p class="muted" style="font-size:13px;margin:6px 0 12px">Settings ← Environment Variables، وبعدها Redeploy. المفاتيح مابتظهرش هنا.</p><div class="wa-steps">${keys.map(([k, ok, h]) => `<div><span>${ok ? '✅' : '⬜'}</span><span><code dir="ltr">${k}</code><br><small class="muted">${h}</small></span></div>`).join('')}</div></div>
    <div class="panel"><h3>2. استقبال الرسايل (Webhook)</h3><p style="font-size:14px;margin:8px 0">في تطبيقك عند Meta: WhatsApp ← Configuration، حط الرابط ده ونفس كلمة <code dir="ltr">WHATSAPP_VERIFY_TOKEN</code>، وفعّل <code dir="ltr">messages</code> و <code dir="ltr">message_template_status_update</code>.</p><div style="display:flex;gap:8px"><input dir="ltr" readonly value="${esc(d.webhook)}" aria-label="رابط الويب هوك"><button class="btn btn-outline" id="wa-copy">نسخ</button></div><button class="btn btn-sm btn-outline" id="wa-con" style="margin-top:10px">🔗 اربط الحساب بالتطبيق</button></div>
    <div class="panel"><h3>3. الرقم</h3>${!d.ready ? '<p class="muted" style="font-size:14px;margin-top:8px">هيظهر هنا بعد ما تحط المفاتيح.</p>' : p.error ? `<div class="note" style="margin-top:8px">${esc(p.error)}</div>` : `<p style="font-size:14px;margin:8px 0"><b dir="ltr">${esc(p.display_phone_number || '')}</b> — ${esc(p.verified_name || '')}<br>الجودة: ${Q[p.quality_rating] || 'لسه مفيش تقييم'} · الحالة: <span dir="ltr">${esc(p.status || '—')}</span></p>`}
      ${d.ready ? '<label for="wa-pin" style="margin-top:10px">لو الحالة مش CONNECTED: اختار رقم سري من 6 أرقام واحفظه عندك (ده بيقفل رقمك بالتحقق بخطوتين)</label><div style="display:flex;gap:8px"><input id="wa-pin" inputmode="numeric" maxlength="6" dir="ltr" autocomplete="off"><button class="btn btn-outline" id="wa-reg">فعّل الرقم</button></div>' : ''}</div>
    <div class="panel"><h3>4. تجربة</h3><p class="muted" style="font-size:13px;margin:6px 0 10px">بيبعت رسالة «استلمنا طلبك» وهمية لرقمك، بعد ما Meta توافق عليها.</p><div style="display:flex;gap:8px"><input id="wa-tp" type="tel" dir="ltr" placeholder="01xxxxxxxxx" aria-label="رقم التجربة"><button class="btn btn-green" id="wa-test">ابعت تجربة</button></div></div>
    <div class="panel"><h3>5. ماسنجر صفحة فيسبوك</h3><div id="wa-fb"><p class="muted" style="font-size:14px;margin-top:8px">بيتأكد…</p></div></div>`;
  const $ = (q) => body.querySelector(q);
  waBtn($('#wa-copy'), async () => { await navigator.clipboard.writeText(d.webhook); toast('✓ اتنسخ'); });
  waGet('view=messenger').then((f) => {
    const box = $('#wa-fb'); if (!box) return;
    box.innerHTML = `<div class="wa-steps" style="margin-top:10px">${[['MESSENGER_PAGE_ID', f.ready || f.pageId, 'رقم صفحة فيسبوك'], ['MESSENGER_PAGE_TOKEN', f.ready || f.token, 'توكن الصفحة الدائم، وفيه صلاحية pages_messaging']].map(([k, ok, h]) => `<div><span>${ok ? '✅' : '⬜'}</span><span><code dir="ltr">${k}</code><br><small class="muted">${h}</small></span></div>`).join('')}</div>
      <p style="font-size:14px;margin:10px 0">في تطبيقك عند Meta: Messenger ← Webhooks، نفس الرابط ونفس كلمة التحقق اللي فوق، وبعدها اربط الصفحة من هنا.</p>
      ${!f.ready ? '' : f.error ? `<div class="note">${esc(f.error)}</div>` : `<p style="font-size:14px;margin:8px 0"><b>${esc(f.name)}</b> — ${f.subscribed ? '✅ مربوطة وبتستقبل' : '⬜ لسه مش مربوطة بالكامل'}</p>`}
      ${f.apps > 1 ? '<div class="note">⚠️ فيه تطبيق تاني مربوط بالصفحة. لو بيرد لوحده (زي بوت موس تك)، اقفل واحد منهم علشان العميل مايجيلوش ردين.</div>' : ''}
      ${f.ready && !f.error && !f.subscribed ? '<button class="btn btn-outline" id="wa-fbc">🔗 اربط الصفحة</button>' : ''}`;
    const c = $('#wa-fbc'); if (c) waBtn(c, async () => { await waPost({ action: 'connectFb' }); toast('✓ اتربطت'); loadWhatsApp(); });
  }).catch(() => {});
  waBtn($('#wa-con'), async () => { await waPost({ action: 'connect' }); toast('✓ اتربط'); });
  waBtn($('#wa-reg'), async () => { await waPost({ action: 'register', pin: $('#wa-pin').value.trim() }); toast('✓ الرقم اتفعّل'); loadWhatsApp(); });
  waBtn($('#wa-test'), async () => { const r = await waPost({ action: 'test', phone: $('#wa-tp').value }); toast('✓ اتبعتت لـ ' + r.to); });
}


// 📤 تقديم قالب جديد لميتا من شاشة الرسايل (مرة واحدة)
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-tpl-submit]');
  if (!b) return;
  e.preventDefault();
  const ev = b.dataset.tplSubmit;
  b.disabled = true;
  const old = b.textContent;
  b.textContent = '⏳ بنقدّم...';
  try {
    const r = await waPost({ action: 'submitTemplate', ev });
    toast(`اتقدّم لميتا ✓${r && r.status ? ' — الحالة: ' + r.status : ''}`);
    if (typeof loadWhatsApp === 'function') loadWhatsApp();
  } catch (err) {
    toast('⚠️ ' + err.message);
    b.disabled = false; b.textContent = old;
  }
});
