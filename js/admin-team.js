// 🏢 شركة البوتات: الفريق · طلبات القطع · التجار والموظفين · المحاسب · المشاكل والجودة
/* global can, api, esc, toast, money, ME, waGet, waPost, waBtn, waPh, waTime, waLocal, waOpen:writable, waTab:writable */
let btTab = 'chat', btStage = 'open', btMonth = '';
const BOTS = [
  ['manager', '👨‍💼', 'المدير', 'بيحرّك كل طلب للخطوة اللي بعدها، يختار أحسن سعر، ياخد موافقتك، ويبعتلك تقرير كل يوم. ابعتله من رقمك أي سؤال يرد عليك.'],
  ['bot', '💬', 'خدمة العملاء', 'بيكلم العميل بالمصري العادي، يفهم القطعة والعربية ورقم الشاسيه، يقول السعر، ولو القطعة مش عندنا يفتح طلب.'],
  ['staff', '👷', 'متابع الموظفين', 'أول ما قطعة تتطلب ومش على الموقع، يسأل موظفينك هي في الفرع ولا لأ.'],
  ['buyer', '🏪', 'المشتريات', 'ياخد أسعار من تجارك، يفهم ردهم حتى «ألف ونص»، ويفاصل. مابيقولهمش اسم العميل.'],
  ['follow', '⏰', 'المتابعة', 'يفكّر التاجر أو الموظف اللي مردّش، ويسأل العميل اللي خد السعر وسكت.'],
  ['accountant', '💰', 'المحاسب', 'تكاليفك الشهرية كلها قصاد المبيعات، وبيفكّرك قبل ميعاد كل دفعة.'],
  ['ops', '🚨', 'مسؤول المشاكل', 'كل ساعة يراجع واتساب وموس تك والطلبات المتأخرة، ويبلّغك أول ما حاجة تقف.'],
  ['cs', '🎧', 'مسؤول خدمة العملاء', 'يصعّد أي عميل مستني رد، ويراجع محادثات اليوم ويطلع بملاحظات.'],
  ['restock', '🔔', 'القطعة وصلت', 'أول ما قطعة تدخل المخزن، يبلّغ كل اللي كانوا مستنيينها. مرة واحدة لكل واحد.'],
  ['planner', '🛍️', 'المشتريات الذكي', 'كل سبت يقولك تشتري إيه: من اللي بيخلص ومن اللي الناس بتطلبه ومش عندك.'],
  ['ship', '🚚', 'متابع الشحن', 'يسأل العميل طلبه وصل ولا لسه، ولو متأخر يبلّغكم على طول.'],
];
const BOT_NAME = { ...Object.fromEntries(BOTS.map(([k, i, n]) => [k, `${i} ${n}`])), staffbot: '👷 متابع الموظفين', stock: '🔔 القطعة وصلت' };
const ST_PILL = { new: 'st-new', staff: 'st-shipped', traders: 'st-shipped', review: 'st-new', quoted: 'st-confirmed', won: 'st-confirmed', ordered: 'st-delivered', stuck: 'st-cancelled', closed: 'st-delivered' };

function loadBots() {
  const box = document.getElementById('tab-content');
  const tabs = ME.owner ? [['chat', '👨‍💼 كلّم المدير'], ['team', '🧠 الفريق'], ['cases', '🔩 طلبات القطع'], ['teach', '🎓 علّم البوت'], ['people', '📒 التجار والموظفين'], ['crm', '👥 العملاء'], ['results', '📊 كسبنا؟'], ['plan', '🛍️ نشتري إيه'], ['money', '💰 المحاسب'], ['ops', '🚨 المشاكل والجودة']] : [['cases', '🔩 طلبات القطع']].concat(can('customers') ? [['crm', '👥 العملاء']] : []);
  if (!tabs.some(([k]) => k === btTab)) btTab = tabs[0][0];
  box.innerHTML = `<div class="wa-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" data-bt="${k}" aria-selected="${k === btTab}" class="${k === btTab ? 'on' : ''}">${l}</button>`).join('')}</div><div id="bt-body"><div class="spinner">جاري التحميل...</div></div>`;
  box.querySelectorAll('[data-bt]').forEach((b) => { b.onclick = () => { btTab = b.dataset.bt; loadBots(); }; });
  box.querySelector('.wa-tabs .on').scrollIntoView({ block: 'nearest', inline: 'center' });
  const body = document.getElementById('bt-body');
  ({ chat: btChat, teach: btTeach, crm: btCrm, results: btResults, plan: btPlan, team: btTeam, cases: btCases, people: btPeople, money: btMoney, ops: btOps }[btTab])(body).catch((e) => { body.innerHTML = `<div class="note">${esc(e.message)}</div>`; });
}

/* ---------- 👨‍💼 كلّم المدير ---------- */
async function btChat(body) {
  const d = await waGet('view=chat'), SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const ASK = ['إيه اللي محتاج مني دلوقتي؟', 'النهارده عامل إيه؟', 'اقترح فكرة تزوّد البيع', 'صرفنا كام الشهر ده؟'];
  body.innerHTML = `<div class="bt-chat"><div class="wa-msgs" aria-live="polite"></div><div class="bt-chips bt-ask">${ASK.map((x) => `<button class="btn btn-sm btn-outline" type="button" data-q>${x}</button>`).join('')}</div>
    <div class="wa-send"><textarea id="bt-t" aria-label="رسالتك للمدير" placeholder="اكتب للمدير..." maxlength="1500"></textarea>${SR ? '<button class="btn btn-outline" id="bt-mic" type="button" aria-label="اتكلم">🎤</button>' : ''}<button class="btn btn-green" id="bt-go" type="button">ابعت</button></div></div>`;
  const box = body.querySelector('.wa-msgs'), ta = body.querySelector('#bt-t'), go = body.querySelector('#bt-go');
  const add = (who, text, at) => { const m = document.createElement('div'); m.className = 'wa-m' + (who === 'owner' ? ' out' : ''); m.textContent = text; if (at) m.insertAdjacentHTML('beforeend', `<small>${waTime(at)}</small>`); box.append(m); box.scrollTop = box.scrollHeight; return m; };
  if (!d.messages.length) add('manager', 'أهلاً 👋 أنا مدير الفريق. اسألني عن المبيعات والطلبات والمصاريف، أو قولي أعمل إيه وأنا أجهّزهولك بزرار.');
  d.messages.forEach((m) => add(m.who, m.text, m.at));
  let busy = false;
  const send = async (text, spoken) => {
    text = text.trim(); if (!text || busy) return;
    busy = true; go.disabled = true; ta.value = ''; add('owner', text, Date.now());
    const wait = add('manager', 'بيكتب...');
    try {
      const r = await waPost({ action: 'ask', text }); wait.remove();
      const m = add('manager', r.reply, Date.now());
      if (r.actions.length) {
        const acts = document.createElement('div'); acts.className = 'bt-acts';
        r.actions.forEach((a) => { const b = document.createElement('button'); b.className = 'btn btn-sm btn-green'; b.type = 'button'; b.textContent = a.label; b.onclick = async () => { b.disabled = true; try { const x = await waPost({ action: 'do', token: a.token }); add('manager', x.text, Date.now()); } catch (e) { b.disabled = false; toast('⚠️ ' + e.message); } }; acts.append(b); });
        m.append(acts); box.scrollTop = box.scrollHeight;
      }
      if (spoken && window.speechSynthesis) { const u = new SpeechSynthesisUtterance(r.reply); u.lang = 'ar-EG-u-nu-latn'; speechSynthesis.cancel(); speechSynthesis.speak(u); } // كلمته بصوتك → يرد بصوته
    } catch (e) { wait.remove(); ta.value = text; toast('⚠️ ' + e.message); }
    busy = false; go.disabled = false;
  };
  go.onclick = () => send(ta.value);
  ta.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches) { e.preventDefault(); send(ta.value); } };
  body.querySelectorAll('[data-q]').forEach((b) => { b.onclick = () => send(b.textContent); });
  const mic = body.querySelector('#bt-mic');
  if (mic) mic.onclick = () => {
    if (mic.rec) return mic.rec.stop();
    const rec = mic.rec = new SR(); rec.lang = 'ar-EG-u-nu-latn'; mic.textContent = '⏹';
    rec.onresult = (e) => send(e.results[0][0].transcript, true);
    rec.onerror = (e) => toast(e.error === 'not-allowed' ? 'اسمح للمتصفح يستخدم المايك' : 'ماسمعتكش، جرّب تاني');
    rec.onend = () => { mic.rec = null; mic.textContent = '🎤'; };
    rec.start();
  };
}

/* ---------- 🧠 الفريق ---------- */
async function btTeam(body) {
  const d = await waGet('view=team'), s = d.settings, t = s.team;
  const num = (k, l, u) => `<div><label for="t-${k}">${l}</label><div class="bt-num"><input id="t-${k}" data-k="${k}" type="number" inputmode="numeric" value="${t[k]}"><span>${u}</span></div></div>`;
  const chk = (k, l) => `<label class="full bt-chk"><input type="checkbox" data-k="${k}" ${t[k] ? 'checked' : ''}> ${l}</label>`;
  const area = (k, l, v, ph) => `<div class="full"><label for="t-${k}">${l}</label><textarea id="t-${k}" data-k="${k}" rows="3" maxlength="${k === 'botNotes' ? 3000 : 2000}" placeholder="${ph}">${esc(v)}</textarea></div>`;
  const opts = {
    manager: `<div class="full"><label for="t-approval">السعر يروح للعميل إزاي؟</label><select id="t-approval" data-k="approval"><option value="owner" ${t.approval === 'owner' ? 'selected' : ''}>بعد موافقتي على كل سعر</option><option value="auto" ${t.approval === 'auto' ? 'selected' : ''}>لوحده لحد مبلغ معيّن</option></select></div>${num('autoMax', 'أقصى سعر يتبعت لوحده', 'ج.م')}${num('markup', 'مكسبك فوق سعر التاجر', '%')}${num('minProfit', 'أقل مكسب في القطعة', 'ج.م')}${num('roundTo', 'قرّب السعر لأقرب', 'ج.م')}${num('from', 'الفريق يكلم الناس من الساعة', '(24)')}${num('to', 'لحد الساعة', '(24)')}${num('dayCap', 'أقصى رسايل يبدأها في اليوم', 'رسالة')}${num('reportHour', 'ميعاد التقرير اليومي', '(24)')}${chk('report', 'ابعتلي تقرير كل يوم')}${chk('fromSite', 'يشتغل كمان على «اطلب قطعة» من الموقع')}${chk('autoOrder', 'لما العميل يوافق ويبعت عنوانه، اعمل الطلب لوحدك')}`,
    bot: `<div class="full"><label for="t-salesName">اسمه</label><input id="t-salesName" data-k="salesName" maxlength="30" value="${esc(t.salesName)}"></div>${area('botNotes', 'تعليمات ليه', s.botNotes, 'مثال: بنشتغل من 12 الضهر لـ 11 بالليل. الشحن للقاهرة خلال يومين.')}<p class="full muted" style="font-size:13px;margin:0">لو العميل سأله «انت بوت؟» بيقول الحقيقة. ده شرط أمان مابيتقفلش.</p>`,
    staff: `${num('waitStaff', 'يستنى رد الموظفين', 'دقيقة')}${area('staffNotes', 'تعليمات ليه', t.staffNotes, 'مثال: اسألهم على المخزن كمان.')}`,
    buyer: `${num('perCase', 'يسأل كام تاجر في المرة', 'تاجر')}${num('waitTraders', 'يستنى الأسعار', 'دقيقة')}${chk('bargain', '🤝 يفاصل صاحب أحسن سعر قبل ما يعرضه عليك')}${num('waitBargain', 'يستنى رد الفصال', 'دقيقة')}${area('buyerNotes', 'تعليمات ليه', t.buyerNotes, 'مثال: اسأل دايماً على الضمان.')}`,
    follow: `${num('remind', 'يفكّر بعد', 'دقيقة')}${num('maxReminders', 'كام مرة', 'مرة')}`,
    accountant: num('usdRate', 'سعر الدولار للمصاريف', 'ج.م'), ops: '', cs: num('csWait', 'يصعّد العميل بعد', 'دقيقة'), ship: num('shipDays', 'يسأل بعد الشحن بـ', 'يوم'),
  };
  const on = (k) => (k === 'bot' ? s.bot : t[k]);
  const need = [[!d.ready, 'اربط واتساب أو ماسنجر الأول من قسم «واتساب» ← «الربط».'], [s.brain !== 'own' && !d.ai, 'الوضع ده محتاج نموذج ذكاء، ومفيش واحد متظبط. لحد ما يتظبط، عقلنا بيرد لوحده.'], [!d.contacts.includes('owner'), 'ضيف رقمك كـ «مالك» علشان توصلك الموافقات.'], [!d.contacts.includes('trader'), 'ضيف أرقام التجار.'], [!d.contacts.includes('staff'), 'ضيف أرقام الموظفين.'], [d.needTpl.length, `${d.needTpl.length} رسايل للفريق مستنية موافقة Meta (قسم «واتساب» ← «الرسايل»).`]].filter((x) => x[0]);
  body.innerHTML = `${need.length ? `<div class="note" style="margin-bottom:14px"><b>ناقص علشان الفريق يشتغل كامل:</b>${need.map((x) => `<div>⬜ ${x[1]}</div>`).join('')}</div>` : ''}
    <div class="panel bt-top"><div><h3>${s.paused ? '⛔ كل البوتات واقفة' : `${BOTS.filter(([k]) => on(k)).length} من ${BOTS.length} شغّالين`}</h3><pre>${esc(d.report)}</pre></div><button class="btn ${s.paused ? 'btn-green' : 'btn-danger'}" id="bt-pause">${s.paused ? '▶️ رجّع الشغل' : '⛔ وقّف الكل'}</button></div>
    <div class="panel"><h3>🧠 البوتات بتفكّر بإيه؟</h3><div class="bt-brain">${[['mix', `عقلنا الأول، و${esc(d.aiName || 'جيميناي')} في الصعب (الأنسب)`, 'عقلنا يرد على اللي متأكد منه ببلاش، والباقي والصوت والصور لجيميناي. وكل إجابة عامة أو اسم سوق يتكرر مع عميلين، عقلنا بيتعلّمه ويرد بيه لوحده.'], ['ai', `${esc(d.aiName || 'جيميناي')} في كل حاجة`, 'كل رسالة بتعدّي عليه، ودي الأغلى.'], ['own', 'عقلنا بس', 'مفيش أي كلام بيروح برّه ومفيش تكلفة. الصوت والصور والأسئلة الصعبة بيروحوا لموظف.']].map(([k, l, w]) => `<label><input type="radio" name="bt-br" value="${k}" ${s.brain === k ? 'checked' : ''} ${k !== 'own' && !d.ai ? 'disabled' : ''}><span><b>${l}</b><small>${w}</small></span></label>`).join('')}</div>${s.brain === 'own' ? '' : `<div class="bt-facts"><span><small>عقلنا رد لوحده الشهر ده</small><b>${d.usage.pct === null ? '—' : d.usage.pct + '%'}</b></span><span><small>رسايل ساعد فيها جيميناي</small><b>${d.usage.ai}</b></span><span><small>التكلفة (تقدير)</small><b dir="ltr">$${d.usage.usd}</b></span><span><label for="bt-cap"><small>حد الشهر بالدولار (0 = من غير حد)</small></label><input id="bt-cap" type="number" min="0" max="500" value="${t.aiCap}"></span></div><p class="muted" style="font-size:13px;margin-top:8px">لو الحد خلص، عقلنا والفريق بيكمّلوا لحد أول الشهر.</p>`}</div>
    <div class="bt-grid">${BOTS.map(([k, ic, n, w]) => `<div class="panel bt-card ${on(k) && !s.paused ? 'on' : ''}"><div class="bt-h"><span class="bt-ic">${ic}</span><b>${n}</b><label class="bt-tg"><input type="checkbox" role="switch" data-on="${k}" ${on(k) ? 'checked' : ''} aria-label="تشغيل ${n}"><i></i></label></div><p>${w}</p>${opts[k] ? `<details><summary>⚙️ الإعدادات</summary><div class="form-grid" data-form="${k}">${opts[k]}</div><button class="btn btn-sm btn-green" data-save="${k}">💾 حفظ</button></details>` : ''}</div>`).join('')}</div>
    <div class="panel"><h3>📜 الفريق عمل إيه</h3><div class="bt-log">${d.log.length ? d.log.slice(0, 60).map((x) => `<div><small>${waTime(x.at)}</small><span><b>${BOT_NAME[x.bot] || esc(x.bot)}</b> ${esc(x.text)}${x.ref ? ` <small dir="ltr">${esc(x.ref)}</small>` : ''}</span></div>`).join('') : '<p class="muted">لسه مفيش شغل. أول ما بوت يعمل حاجة هتتسجّل هنا.</p>'}</div></div>`;
  waBtn(body.querySelector('#bt-pause'), async () => { await waPost({ action: 'settings', paused: !s.paused }); loadBots(); });
  const cap = body.querySelector('#bt-cap'); if (cap) cap.onchange = async () => { try { await waPost({ action: 'settings', team: { aiCap: cap.value } }); toast('✓ اتحفظ'); } catch (e) { toast('⚠️ ' + e.message); } };
  body.querySelectorAll('[name=bt-br]').forEach((r) => { r.onchange = async () => { try { await waPost({ action: 'settings', brain: r.value }); toast('✓ اتحفظ'); loadBots(); } catch (e) { toast('⚠️ ' + e.message); loadBots(); } }; });
  body.querySelectorAll('[data-on]').forEach((c) => { c.onchange = async () => {
    const k = c.dataset.on;
    try { await waPost({ action: 'settings', ...(k === 'bot' ? { bot: c.checked } : { team: { [k]: c.checked } }) }); toast(c.checked ? '✓ اشتغل' : '✓ وقف'); if (['staff', 'buyer', 'follow'].includes(k) && c.checked && !t.manager) toast('شغّل المدير كمان — هو اللي بيوزّع الشغل'); c.closest('.bt-card').classList.toggle('on', c.checked && !s.paused); if (k !== 'bot') t[k] = c.checked; } catch (e) { c.checked = !c.checked; toast('⚠️ ' + e.message); }
  }; });
  body.querySelectorAll('[data-save]').forEach((b) => waBtn(b, async () => {
    const team = {}, top = {};
    body.querySelectorAll(`[data-form="${b.dataset.save}"] [data-k]`).forEach((i) => { const v = i.type === 'checkbox' ? i.checked : i.value; if (i.dataset.k === 'botNotes') top.botNotes = v; else team[i.dataset.k] = v; });
    const r = await waPost({ action: 'settings', ...top, team });
    body.querySelectorAll(`[data-form="${b.dataset.save}"] input[type=number]`).forEach((i) => { i.value = r.team[i.dataset.k]; }); // السيرفر بيظبط الحدود
    toast('✓ اتحفظ');
  }));
}

/* ---------- 🔩 طلبات القطع ---------- */
async function btCases(body) {
  const d = await waGet('view=cases'), F = { open: ['المفتوحة', (c) => !['ordered', 'closed'].includes(c.stage)], act: ['محتاجة منك', (c) => ['review', 'stuck', 'won'].includes(c.stage)], done: ['اتباعت', (c) => c.stage === 'ordered'], closed: ['اتقفلت', (c) => c.stage === 'closed'] };
  const list = d.cases.filter(F[btStage][1]);
  body.innerHTML = `<div class="sh-toolbar"><div class="bt-chips">${Object.entries(F).map(([k, [l, f]]) => `<button class="btn btn-sm ${k === btStage ? '' : 'btn-outline'}" data-f="${k}">${l} (${d.cases.filter(f).length})</button>`).join('')}</div><button class="btn btn-sm btn-green" id="bt-new">➕ طلب جديد</button></div>
    <form class="panel" id="bt-form" hidden><div class="form-grid"><div><label for="n-phone">رقم العميل *</label><input id="n-phone" type="tel" dir="ltr" placeholder="01xxxxxxxxx"></div><div><label for="n-name">اسمه</label><input id="n-name"></div><div class="full"><label for="n-part">القطعة *</label><input id="n-part" placeholder="مثال: مساعد خلفي يمين"></div><div><label for="n-car">العربية</label><input id="n-car" placeholder="F10 2013"></div><div><label for="n-vin">رقم الشاسيه</label><input id="n-vin" dir="ltr" maxlength="17"></div><div><label for="n-qty">الكمية</label><input id="n-qty" type="number" min="1" value="1"></div><div><label for="n-cond">الحالة</label><select id="n-cond"><option value="any">أي حالة</option><option value="new">جديد</option><option value="used">مستعمل</option></select></div></div><button class="btn btn-green" style="margin-top:12px" id="n-go" type="button">ابدأ التدوير</button></form>
    <div class="bt-cases">${list.map((c) => `<details class="panel bt-case" data-id="${esc(c.id)}"><summary><span><b>${esc(c.part)}${c.qty > 1 ? ` ×${c.qty}` : ''}</b><small>${esc(c.car || 'العربية مش محددة')} · ${esc(c.name || '')} ${waPh(c.phone)}</small></span><span class="bt-side"><span class="status-pill ${ST_PILL[c.stage]}">${esc(d.stages[c.stage])}</span><small><span dir="ltr">${esc(c.id)}</span> · ${waTime(c.createdAt)}${c.price ? ` · ${money(c.price)}` : ''}</small></span></summary><div class="bt-in"><div class="spinner">...</div></div></details>`).join('') || '<div class="empty-state"><span class="icon">🔩</span>مفيش طلبات هنا.</div>'}</div>`;
  body.querySelectorAll('[data-f]').forEach((b) => { b.onclick = () => { btStage = b.dataset.f; btCases(body); }; });
  const form = body.querySelector('#bt-form'), v = (id) => form.querySelector('#n-' + id).value;
  body.querySelector('#bt-new').onclick = () => { form.hidden = !form.hidden; if (!form.hidden) form.querySelector('#n-phone').focus(); };
  waBtn(form.querySelector('#n-go'), async () => { await waPost({ action: 'newCase', ...Object.fromEntries(['phone', 'name', 'part', 'car', 'vin', 'qty', 'cond'].map((k) => [k, v(k)])) }); toast('✓ اتفتح'); btStage = 'open'; btCases(body); });
  body.querySelectorAll('.bt-case').forEach((el) => { el.ontoggle = () => { if (el.open) btCase(el, body).catch((e) => { el.querySelector('.bt-in').innerHTML = `<div class="note">${esc(e.message)}</div>`; }); }; });
}
async function btCase(el, body) {
  const d = await waGet('view=case&id=' + encodeURIComponent(el.dataset.id)), c = d.case, box = el.querySelector('.bt-in'), live = !['ordered', 'closed'].includes(c.stage);
  const A = { asked: '⏳ مستنيين رده', yes: '✅ متوفرة', no: '❌ مش متوفرة', failed: '⚠️ ماوصلتش' };
  box.innerHTML = `${c.vin ? `<p style="font-size:14px">شاسيه: <span dir="ltr">${esc(c.vin)}</span></p>` : ''}
    ${d.asks.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>مين</th>${d.owner ? '<th>سعره</th><th>للعميل</th>' : ''}<th>رده</th></tr></thead><tbody>${d.asks.map((a) => `<tr><td>${esc(a.name)}<br><small class="muted">${a.role === 'staff' ? 'موظف' : 'تاجر'}</small></td>${d.owner ? `<td>${a.price ? money(a.price) : '—'}</td><td>${a.sell ? `<button class="btn btn-sm btn-outline" type="button" data-use="${a.sell}">${money(a.sell)}</button>` : '—'}</td>` : ''}<td>${A[a.status]}${a.cond ? `<br><small class="muted">${a.cond === 'new' ? 'جديدة' : 'مستعملة'}</small>` : ''}${a.error ? `<br><small class="muted">${esc(a.error)}</small>` : ''}${a.note ? `<br><small class="muted">${esc(a.note)}</small>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted" style="font-size:14px">لسه ماسألناش حد.</p>'}
    ${d.owner && live && c.stage !== 'won' ? `<div class="bt-act"><label for="p-${c.id}">السعر للعميل</label><div class="bt-num"><input id="p-${c.id}" type="number" inputmode="numeric" value="${c.price || ''}"><button class="btn btn-green" type="button" data-ok>✓ وافق وابعت</button></div></div>` : ''}
    ${['won', 'quoted'].includes(c.stage) ? `<div class="form-grid" style="margin-top:12px"><div><label>اسم العميل</label><input data-o="name" value="${esc(c.name || '')}"></div><div><label>المحافظة</label><input data-o="city" value="${esc(c.city || '')}"></div><div class="full"><label>العنوان</label><input data-o="address" value="${esc(c.address || '')}"></div></div><button class="btn btn-green" type="button" data-order style="margin-top:10px">📦 اعمل الطلب</button>` : ''}
    ${c.order ? `<p style="font-size:14px">الطلب: <b dir="ltr">${esc(c.order)}</b></p>` : ''}
    ${c.log ? `<div class="bt-log" style="margin-top:12px">${c.log.map((x) => `<div><small>${waTime(x.at)}</small><span>${esc(x.text)}</span></div>`).join('')}</div>` : ''}
    ${live ? `<div class="bt-chips" style="margin-top:12px">${['new', 'staff', 'traders', 'stuck'].includes(c.stage) ? `<button class="btn btn-sm btn-outline" type="button" data-next>⏭ ${c.stage === 'stuck' ? 'دوّر تاني' : 'كمّل من غير ما تستنى'}</button>` : ''}<button class="btn btn-sm btn-outline" type="button" data-close>✖ اقفل الطلب</button></div>` : ''}`;
  const q = (x) => box.querySelector(x), done = (m) => { toast(m); btCases(body); };
  box.querySelectorAll('[data-use]').forEach((b) => { b.onclick = () => { const i = document.getElementById('p-' + c.id); if (i) i.value = b.dataset.use; }; });
  waBtn(q('[data-ok]'), async () => { const p = document.getElementById('p-' + c.id).value; await waPost({ action: 'approve', id: c.id, price: p }); done('✓ السعر اتبعت للعميل'); });
  waBtn(q('[data-order]'), async () => { const r = await waPost({ action: 'caseOrder', id: c.id, ...Object.fromEntries([...box.querySelectorAll('[data-o]')].map((i) => [i.dataset.o, i.value])) }); done('✓ اتعمل طلب ' + r.number); });
  waBtn(q('[data-next]'), async () => { await waPost({ action: 'nextStep', id: c.id }); done('✓ تمام'); });
  waBtn(q('[data-close]'), async () => { if (!(await uiAsk('تقفل الطلب ده؟ البوتات هتبطّل تدوّر عليه.'))) return; await waPost({ action: 'closeCase', id: c.id }); done('✓ اتقفل'); });
}

/* ---------- 📒 التجار والموظفين ---------- */
async function btPeople(body) {
  const d = await waGet('view=contacts'), G = [['trader', '🏪 التجار'], ['staff', '👷 الموظفين'], ['owner', '👑 المالك']], CN = { any: 'جديد ومستعمل', new: 'جديد بس', used: 'مستعمل بس' };
  body.innerHTML = `<div class="panel"><h3>➕ ضيف أرقام</h3><p class="muted" style="font-size:13px;margin:6px 0 10px">كل واحد في سطر: الاسم وبعده الرقم. تقدر تلصق لستة كاملة. ضيف الناس اللي بتتعامل معاهم وموافقين يوصلهم رسايل.</p>
      <div class="form-grid"><div><label for="c-role">دول مين؟</label><select id="c-role">${G.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div><label for="c-cond">بيبيعوا إيه؟ (للتجار)</label><select id="c-cond">${Object.entries(CN).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div class="full"><label for="c-rows">الأسامي والأرقام</label><textarea id="c-rows" rows="4" placeholder="أستاذ محمود 01012345678&#10;سيد التوكيل 01112345678"></textarea></div></div><button class="btn btn-green" id="c-add" style="margin-top:10px">ضيفهم</button></div>
    ${G.map(([k, l]) => { const list = d.contacts.filter((c) => c.role === k); return `<div class="panel"><h3>${l} (${list.length})</h3>${list.length ? `<div class="bt-people">${list.map((c) => `<div><span><b>${esc(c.name)}</b><small>${waPh(c.phone)}${k === 'trader' ? ` · ${CN[c.cond]}` : ''}${k !== 'owner' && c.asked ? ` · رد على ${c.replied} من ${c.asked}${c.won ? ` · اشترينا ${c.won}` : ''}` : ''}</small></span><label class="bt-tg"><input type="checkbox" role="switch" data-act="${c.phone}" ${c.active ? 'checked' : ''} aria-label="تشغيل ${esc(c.name)}"><i></i></label><button class="btn btn-sm btn-outline" data-del="${c.phone}" aria-label="امسح ${esc(c.name)}">🗑</button></div>${k === 'staff' ? `<div class="bt-can"><small>يقدر من واتساب (كتابة أو صوت):</small>${Object.entries(d.can).map(([x, w]) => `<label><input type="checkbox" data-can="${c.phone}" value="${x}" ${(c.can || []).includes(x) ? 'checked' : ''}> ${w}</label>`).join('')}</div>` : ''}`).join('')}</div>` : '<p class="muted" style="font-size:14px;margin-top:8px">لسه مفيش.</p>'}</div>`; }).join('')}`;
  waBtn(body.querySelector('#c-add'), async () => {
    const west = (x) => x.replace(/[٠-٩]/g, (n) => '٠١٢٣٤٥٦٧٨٩'.indexOf(n)), role = body.querySelector('#c-role').value, cond = body.querySelector('#c-cond').value;
    const rows = body.querySelector('#c-rows').value.split('\n').map(west).filter((x) => x.trim()).map((x) => { const m = /\+?\d[\d\s-]{7,}\d/.exec(x); return { name: m ? x.replace(m[0], ' ').replace(/[-–:،,|]+/g, ' ').trim() : x, phone: m ? m[0] : '', role, cond }; });
    if (!rows.length) return toast('اكتب رقم واحد على الأقل');
    const r = await waPost({ action: 'saveContacts', rows }); toast(`✓ اتضاف ${r.saved}${r.bad.length ? ` — ${r.bad.length} رقمهم غلط: ${r.bad.join('، ')}` : ''}`); btPeople(body);
  });
  body.querySelectorAll('[data-act]').forEach((x) => { x.onchange = async () => { const c = d.contacts.find((y) => y.phone === x.dataset.act); try { await waPost({ action: 'saveContacts', ...c, active: x.checked }); } catch (e) { x.checked = !x.checked; toast('⚠️ ' + e.message); } }; });
  body.querySelectorAll('[data-can]').forEach((x) => { x.onchange = async () => { const c = d.contacts.find((y) => y.phone === x.dataset.can), can = [...body.querySelectorAll(`[data-can="${c.phone}"]:checked`)].map((y) => y.value); try { await waPost({ action: 'saveContacts', ...c, can }); c.can = can; toast('✓ اتحفظ'); } catch (e) { x.checked = !x.checked; toast('⚠️ ' + e.message); } }; });
  body.querySelectorAll('[data-del]').forEach((b) => waBtn(b, async () => { if (!(await uiAsk('تمسح الرقم ده من الدفتر؟'))) return; await waPost({ action: 'deleteContact', phone: b.dataset.del }); btPeople(body); }));
}

/* ---------- 💰 المحاسب ---------- */
async function btMoney(body) {
  const d = await waGet('view=money' + (btMonth ? '&month=' + btMonth : '')), CY = { month: 'كل شهر', year: 'كل سنة', once: 'مرة واحدة' };
  const card = (l, v, c) => `<div class="stat-card"><div class="label">${l}</div><div class="value" ${c ? `style="color:var(${c})"` : ''}>${money(v)}</div></div>`;
  const SUG = [['Vercel (الموقع)', 'site', 'USD', 'month'], ['دومين fixitauto.parts', 'site', 'USD', 'year'], ['سيرفر موس تك (DigitalOcean)', 'system', 'USD', 'month'], ['Upstash (قاعدة البيانات)', 'system', 'USD', 'month'], ['Claude', 'ai', 'USD', 'month'], ['Gemini', 'ai', 'USD', 'month'], ['مرتبات', 'staff', 'EGP', 'month'], ['إيجار', 'rent', 'EGP', 'month']].filter(([n]) => !d.all.some((e) => e.name === n));
  body.innerHTML = `<div class="sh-toolbar"><input type="month" id="m-month" value="${d.month}" style="max-width:190px" aria-label="الشهر"><button class="btn btn-sm btn-green" id="m-new">➕ مصروف</button></div>
    <div class="stats-grid wa-stats">${card('مصاريف الشهر', d.total)}${card(`مبيعات الموقع (${d.count})`, d.sales)}${card('تكلفة القطع', d.goods)}${card('الصافي التقريبي', d.net, d.net < 0 ? '--sh-red' : '--sh-green')}</div>
    ${d.noRate ? '<div class="note" style="margin-bottom:14px">فيه مصاريف بالدولار مش محسوبة. اكتب سعر الدولار في إعدادات المحاسب من تبويب «الفريق».</div>' : ''}${d.missing ? `<div class="note" style="margin-bottom:14px">${d.missing} قطعة اتباعت وتكلفتها مش متسجلة، فالصافي الحقيقي أقل من اللي ظاهر.</div>` : ''}
    <form class="panel" id="m-form" hidden><div class="form-grid"><div class="full"><label for="e-name">المصروف</label><input id="e-name" list="e-sug" maxlength="60"><datalist id="e-sug">${SUG.map(([n]) => `<option value="${esc(n)}">`).join('')}</datalist></div><div><label for="e-amount">المبلغ</label><input id="e-amount" type="number" step="0.01" min="0" inputmode="decimal"></div><div><label for="e-currency">العملة</label><select id="e-currency"><option value="EGP">جنيه</option><option value="USD">دولار</option></select></div><div><label for="e-cycle">بيتكرر؟</label><select id="e-cycle">${Object.entries(CY).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div><label for="e-cat">النوع</label><select id="e-cat">${Object.entries(d.cats).map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></div><div><label for="e-dueDay">يوم الدفع (1-28)</label><input id="e-dueDay" type="number" min="0" max="28"></div><div><label for="e-dueMonth">شهر الدفع (للسنوي)</label><input id="e-dueMonth" type="number" min="1" max="12"></div><div><label for="e-date">من تاريخ</label><input id="e-date" type="date"></div></div><button class="btn btn-green" type="button" id="e-save" style="margin-top:12px">💾 حفظ</button></form>
    ${!d.all.length ? `<div class="panel"><h3>ابدأ من هنا</h3><p class="muted" style="font-size:14px;margin:6px 0 10px">دوس على كل حاجة بتدفعها واكتب مبلغها.</p><div class="bt-chips">${SUG.map(([n], i) => `<button class="btn btn-sm btn-outline" data-sug="${i}">${esc(n)}</button>`).join('')}</div></div>` : ''}
    ${Object.entries(d.byCat).length ? `<div class="panel"><h3>الفلوس رايحة فين</h3>${Object.entries(d.byCat).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bt-bar"><span>${esc(d.cats[k])}</span><b>${money(v)}</b><i style="width:${d.total ? Math.max(1, v / d.total * 100) : 0}%"></i></div>`).join('')}</div>` : ''}
    ${d.rows.length ? `<div class="panel"><h3>كل المصاريف</h3><div class="bt-people">${d.rows.map((e) => `<div><span><b>${esc(e.name)}</b><small>${e.amount} ${e.currency === 'USD' ? 'دولار' : 'جنيه'} · ${e.auto ? 'محسوبة من الرسايل' : CY[e.cycle]}${e.dueDay ? ` · يوم ${e.dueDay}${e.dueMonth ? '/' + e.dueMonth : ''}` : ''}</small></span><b>${money(e.monthly)}</b>${e.id ? `<button class="btn btn-sm btn-outline" data-ed="${e.id}" aria-label="عدّل ${esc(e.name)}">✏️</button><button class="btn btn-sm btn-outline" data-rm="${e.id}" aria-label="امسح ${esc(e.name)}">🗑</button>` : ''}</div>`).join('')}</div></div>` : ''}
    <p class="muted" style="font-size:13px">المبيعات هنا طلبات الموقع اللي اتسلّمت بس. بيع المحل بيتحسب في موس تك.</p>`;
  const f = body.querySelector('#m-form'), g = (k) => f.querySelector('#e-' + k); let edit = '';
  const open = (e = {}) => { edit = e.id || ''; f.hidden = false; for (const k of ['name', 'amount', 'currency', 'cycle', 'cat', 'dueDay', 'dueMonth', 'date']) g(k).value = e[k] || ({ currency: 'EGP', cycle: 'month', cat: 'other' }[k] || ''); (e.name ? g('amount') : g('name')).focus(); };
  const sug = (i) => { const [name, cat, currency, cycle] = SUG[i]; return { name, cat, currency, cycle }; };
  body.querySelector('#m-month').onchange = (e) => { btMonth = e.target.value; btMoney(body); };
  body.querySelector('#m-new').onclick = () => open();
  g('name').onchange = () => { const i = SUG.findIndex(([n]) => n === g('name').value); if (i >= 0 && !edit) { const x = sug(i); g('cat').value = x.cat; g('currency').value = x.currency; g('cycle').value = x.cycle; } };
  body.querySelectorAll('[data-sug]').forEach((b) => { b.onclick = () => open(sug(b.dataset.sug)); });
  body.querySelectorAll('[data-ed]').forEach((b) => { b.onclick = () => open(d.all.find((e) => e.id === b.dataset.ed)); });
  body.querySelectorAll('[data-rm]').forEach((b) => waBtn(b, async () => { if (!(await uiAsk('تمسح المصروف ده؟'))) return; await waPost({ action: 'deleteExpense', id: b.dataset.rm }); btMoney(body); }));
  waBtn(g('save'), async () => { await waPost({ action: 'saveExpense', id: edit || undefined, ...Object.fromEntries(['name', 'amount', 'currency', 'cycle', 'cat', 'dueDay', 'dueMonth', 'date'].map((k) => [k, g(k).value])) }); toast('✓ اتسجّل'); btMoney(body); });
}

/* ---------- 🚨 المشاكل والجودة ---------- */
async function btOps(body) {
  const d = await waGet('view=ops'), li = (t, a) => (a.length ? `<div style="margin-top:8px"><b style="font-size:13px">${t}</b>${a.map((x) => `<div style="font-size:14px">• ${esc(x)}</div>`).join('')}</div>` : '');
  body.innerHTML = `<div class="panel"><h3>${d.now.length ? `🚨 ${d.now.length} مشاكل دلوقتي` : '✅ كله شغّال'}</h3>${d.now.map((x) => `<div class="wa-sw"><span>🔴</span><label>${esc(x.title)}<small>${esc(x.fix || '')}</small></label></div>`).join('')}${!d.team.ops ? '<p class="muted" style="font-size:13px;margin-top:10px">مسؤول المشاكل مقفول، فمش هيوصلك تنبيه لوحده. شغّله من تبويب «الفريق».</p>' : ''}</div>
    <div class="panel"><div class="sh-toolbar" style="margin:0"><h3>🎧 خدمة العملاء</h3><button class="btn btn-sm btn-outline" id="o-rev" ${d.ai ? '' : 'disabled'}>راجع محادثات النهارده</button></div><p style="font-size:14px">${d.waiting ? `${d.waiting} عميل مستني رد.` : 'مفيش حد مستني رد.'}</p>${d.reviews.map((r) => `<div class="bt-rev"><b>${r.score}/10</b> <small>${waTime(r.at)} · ${r.chats} محادثة</small><p>${esc(r.summary)}</p>${li('شكاوى', r.complaints)}${li('قطع مطلوبة', r.wanted)}${li('اقتراحات', r.improve)}</div>`).join('')}</div>
    ${d.history.length ? `<div class="panel"><h3>سجل المشاكل</h3><div class="bt-log">${d.history.map((x) => `<div><small>${waTime(x.at)}</small><span>${x.fixedAt ? '✅' : '🔴'} ${esc(x.title)}</span></div>`).join('')}</div></div>` : ''}`;
  waBtn(body.querySelector('#o-rev'), async () => { toast('بيراجع...'); await waPost({ action: 'reviewNow' }); btOps(body); });
}

/* ---------- 🎓 علّم البوت ---------- */
async function btTeach(body) {
  const d = await waGet('view=teach'), IN = { address: 'العنوان', hours: 'المواعيد', ship: 'الشحن', pay: 'الدفع', warranty: 'الضمان', returns: 'الاسترجاع' };
  body.innerHTML = `<div class="panel"><h3>🧪 جرّب البوت</h3><p class="muted" style="font-size:13px;margin:6px 0 10px">اكتب زي ما العميل بيكتب. مفيش حاجة بتتبعت لحد.</p><div class="bt-try" id="t-out"></div><div style="display:flex;gap:8px"><input id="t-in" aria-label="رسالة تجربة" placeholder="مثال: عايز مساعد خلفي F10 2013"><button class="btn btn-green" id="t-go">جرّب</button></div></div>
    <div class="panel"><h3>🤷 أسئلة البوت مافهمهاش (${d.unknown.length})</h3>${d.unknown.length ? d.unknown.map((u) => `<div class="bt-q" data-u="${esc(u.id)}"><b>${esc(u.text)}</b>${u.n > 1 ? ` <small class="muted">اتسأل ${u.n} مرات</small>` : ''}<textarea rows="2" aria-label="الرد" placeholder="الرد يبقى إيه؟">${esc(u.suggest || '')}</textarea>${u.suggest ? '<small class="muted">ده رد الموظف عليه. راجعه واعتمده.</small>' : ''}<div class="bt-chips"><button class="btn btn-sm btn-green" data-learn>🎓 علّمه</button><button class="btn btn-sm btn-outline" data-skip>تجاهل</button></div></div>`).join('') : '<p class="muted" style="font-size:14px;margin-top:8px">مفيش. أي سؤال مايفهموش هيظهر هنا تعلّمه رده.</p>'}</div>
    <div class="panel"><h3>👀 بيتعلّمهم من جيميناي (${d.learning.length})</h3><p class="muted" style="font-size:13px;margin:6px 0 10px">بيستخدمهم لوحده لما يتكرروا مع عميلين. تقدر تعتمد أو تمسح من دلوقتي.</p><div class="bt-people">${d.learning.slice(0, 40).map((l) => `<div><span><b>${l.kind === 'word' ? `«${esc(l.q)}» يعني ${esc(l.a)}` : esc(l.q)}</b>${l.kind === 'word' ? '' : `<small>${esc(l.a)}</small>`}</span><button class="btn btn-sm btn-green" data-gy="${esc(l.id)}">اعتمد</button><button class="btn btn-sm btn-outline" data-gn="${esc(l.id)}" aria-label="امسح">🗑</button></div>`).join('') || '<p class="muted" style="font-size:14px">لسه مفيش.</p>'}</div>${Object.keys(d.words).length ? `<h3 style="margin-top:14px">🗣️ كلام السوق اللي عرفه</h3><div class="bt-chips">${Object.entries(d.words).map(([k, v]) => `<button class="btn btn-sm btn-outline" data-wd="${esc(k)}" aria-label="امسح ${esc(k)}">${esc(k)} = ${esc(v)} ✕</button>`).join('')}</div>` : ''}</div>
    <div class="panel"><h3>📚 اللي اتعلّمه (${d.lessons.length})</h3><div class="form-grid" style="margin-top:10px"><div class="full"><label for="l-q">السؤال (كل صيغة في سطر)</label><textarea id="l-q" rows="2" placeholder="عندكم تركيب؟&#10;بتركبوا القطع؟"></textarea></div><div class="full"><label for="l-a">الرد</label><textarea id="l-a" rows="2"></textarea></div></div><button class="btn btn-green" id="l-add" style="margin:10px 0">➕ ضيف درس</button><div class="bt-people">${d.lessons.map((l) => `<div><span><b>${l.auto ? '🤖 ' : ''}${esc(l.q.join(' / '))}</b><small>${esc(l.a)}</small></span><button class="btn btn-sm btn-outline" data-le="${esc(l.id)}" aria-label="عدّل">✏️</button><button class="btn btn-sm btn-outline" data-ld="${esc(l.id)}" aria-label="امسح">🗑</button></div>`).join('')}</div></div>
    <div class="panel"><h3>🏪 معلومات المحل</h3><p class="muted" style="font-size:13px;margin:6px 0 10px">البوت بيرد منها. راجعها وخليها دايماً مظبوطة.</p><div class="form-grid">${Object.entries(IN).map(([k, l]) => `<div class="full"><label for="i-${k}">${l}</label><input id="i-${k}" data-i="${k}" maxlength="300" value="${esc(d.info[k])}"></div>`).join('')}</div><button class="btn btn-green" id="i-save" style="margin-top:10px">💾 حفظ</button></div>`;
  const $ = (q) => body.querySelector(q); let slot = {}, edit = '';
  const go = async () => { const i = $('#t-in'), text = i.value.trim(); if (!text) return; const r = await waPost({ action: 'try', text, slot }); slot = r.slot; i.value = ''; for (const [c, x] of [['out', text], ['', r.reply]]) { const m = document.createElement('div'); m.className = 'wa-m ' + c; m.textContent = x; if (!c && r.note) { const n = document.createElement('small'); n.textContent = '⚙️ ' + r.note; m.append(n); } $('#t-out').append(m); } $('#t-out').scrollTop = 1e6; };
  waBtn($('#t-go'), go); $('#t-in').onkeydown = (e) => { if (e.key === 'Enter') $('#t-go').click(); };
  body.querySelectorAll('.bt-q').forEach((x) => { const u = d.unknown.find((y) => y.id === x.dataset.u); waBtn(x.querySelector('[data-learn]'), async () => { await waPost({ action: 'teach', q: [u.text], a: x.querySelector('textarea').value }); toast('✓ اتعلّمه'); btTeach(body); }); waBtn(x.querySelector('[data-skip]'), async () => { await waPost({ action: 'forget', unknown: true, id: u.id }); x.remove(); }); });
  waBtn($('#l-add'), async () => { await waPost({ action: 'teach', id: edit || undefined, q: $('#l-q').value.split('\n'), a: $('#l-a').value }); toast('✓ اتحفظ'); btTeach(body); });
  body.querySelectorAll('[data-le]').forEach((b) => { b.onclick = () => { const l = d.lessons.find((y) => y.id === b.dataset.le); edit = l.id; $('#l-q').value = l.q.join('\n'); $('#l-a').value = l.a; $('#l-add').textContent = '💾 حفظ التعديل'; $('#l-q').focus(); }; });
  body.querySelectorAll('[data-ld]').forEach((b) => waBtn(b, async () => { if (!(await uiAsk('تمسح الدرس ده؟'))) return; await waPost({ action: 'forget', id: b.dataset.ld }); btTeach(body); }));
  body.querySelectorAll('[data-gy],[data-gn]').forEach((b) => waBtn(b, async () => { await waPost({ action: 'learned', id: b.dataset.gy || b.dataset.gn, ok: Boolean(b.dataset.gy) }); toast('✓'); btTeach(body); }));
  body.querySelectorAll('[data-wd]').forEach((b) => waBtn(b, async () => { if (!(await uiAsk('تمسح الكلمة دي؟'))) return; await waPost({ action: 'forget', word: true, id: b.dataset.wd }); btTeach(body); }));
  waBtn($('#i-save'), async () => { await waPost({ action: 'settings', info: Object.fromEntries([...body.querySelectorAll('[data-i]')].map((i) => [i.dataset.i, i.value])) }); toast('✓ اتحفظ'); });
}

/* ---------- 👥 العملاء ---------- */
async function btCrm(body) {
  const d = await waGet('view=crm'); let q = '', f = 'all', n = 50, by = 'last';
  const src = (c) => (c.src ? c.src.name + (c.src.camp ? ` — ${c.src.camp}` : '') : 'مش معروف'), dt = (x) => (x ? new Date(x).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
  const F = { all: ['الكل', () => true], todo: ['محتاجين متابعة', (c) => Boolean(c.next)], serious: ['جاد وبيدفع', (c) => c.level === 'serious'], asker: ['بيسأل كتير ومابيشتريش', (c) => c.level === 'asker'], cancels: ['بيطلب ويلغي', (c) => c.level === 'cancels'], rets: ['رجّع قبل كده', (c) => c.returns > 0], why: ['مااشتراش ومعروف ليه', (c) => Boolean(c.why && c.why.code)], repeat: ['اشترى أكتر من مرة', (c) => c.orders > 1], quiet: ['اشترى وسكت شهرين', (c) => c.orders > 0 && Date.now() - c.last > 60 * 864e5], ads: ['جايين من إعلانات', (c) => Boolean(c.src && c.src.paid)], site: ['مسجلين على الموقع', (c) => c.site], nosite: ['مش مسجلين على الموقع', (c) => !c.site] };
  if (d.owner) { F.win = ['بيكسبنا', (c) => c.worth.k === 'win']; F.lose = ['بنخسر معاه', (c) => c.worth.k === 'lose']; }
  Object.entries(d.labels).forEach(([k, l]) => { F['l_' + k] = [l, (c) => c.label === k]; });
  const S = { last: ['الأحدث', (c) => c.last], paid: ['دفع أكتر', (c) => c.paid], ...(d.owner ? { profit: ['كسّبنا أكتر', (c) => c.profit] } : {}), asks: ['سأل أكتر', (c) => c.asks], returns: ['رجّع أكتر', (c) => c.returns] };
  const rows = (l) => (l.length ? l.map((x) => `<div><span><b>${esc(x.name)}</b></span><b>${x.n}</b></div>`).join('') : '<p class="muted" style="font-size:14px">لسه مفيش بيانات.</p>');
  body.innerHTML = `<div class="sh-toolbar"><div style="display:flex;gap:8px;flex:1;min-width:240px;flex-wrap:wrap"><input id="k-q" type="search" aria-label="بحث" placeholder="اسم أو رقم أو عربية أو قطعة" style="flex:1 1 100%"><select id="k-f" aria-label="فلتر" style="flex:1">${Object.entries(F).map(([k, [l, fn]]) => `<option value="${k}">${esc(l)} (${d.customers.filter(fn).length})</option>`).join('')}</select><select id="k-s" aria-label="ترتيب" style="flex:1">${Object.entries(S).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join('')}</select></div><button class="btn btn-sm btn-outline" id="k-x">⬇️ تصدير</button></div>
    <details class="panel bt-case"><summary><span><b>📊 الصورة كلها</b><small>جايين منين، مين جاد، ليه مابيشتروش، وليه بيرجّعوا</small></span></summary><div class="bt-in"><h3 style="margin-top:12px">📣 جايين منين</h3><div class="bt-people">${d.sources.map((x) => `<div><span><b>${esc(x.name)}</b><small>${x.people} عميل · اشترى منهم ${x.buyers}</small></span><b>${money(x.sales)}</b></div>`).join('')}</div><h3 style="margin-top:12px">🎯 جاد ولا بيسأل بس</h3><div class="bt-people">${rows(d.reasons.levels)}</div><h3 style="margin-top:12px">🤔 ليه مااشتروش</h3><div class="bt-people">${rows(d.reasons.why)}</div><h3 style="margin-top:12px">↩️ ليه بيرجّعوا</h3><div class="bt-people">${rows(d.reasons.returns)}</div><p class="muted" style="font-size:13px;margin-top:8px">الأرقام من الموقع وواتساب. بيع المحل نفسه في موس تك.</p></div></details><div id="k-l"></div>`;
  const list = () => { const x = q.trim().toLowerCase(), sd = x.replace(/\D/g, ''); return d.customers.filter((c) => F[f][1](c) && (!x || `${c.name} ${c.cars.join(' ')} ${c.city} ${c.askTxt}`.toLowerCase().includes(x) || (sd && waLocal(c.phone).includes(sd)))).sort((a, b) => S[by][1](b) - S[by][1](a)); };
  const box = (l, v, w) => `<span${w ? ' class="w"' : ''}><small>${l}</small><b>${v}</b></span>`;
  const ST = { new: 'جديد', confirmed: 'مؤكد', shipped: 'في الشحن', delivered: 'اتسلّم', cancelled: 'ملغي' }, RS = { pending: 'مستني قرارك', approved: '', rejected: 'اترفض' }, AS = { found: 'كانت موجودة', oos: 'كانت خلصانة', search: 'بندوّر عليها', asked: 'سأل بس', new: 'جديد', staff: 'بنسأل عليها', traders: 'بنجمع أسعار', review: 'مستني موافقتك', quoted: 'السعر عنده', won: 'وافق', ordered: 'اشتراها', stuck: 'واقفة', closed: 'مااشتراهاش' };
  const sec = (t, l) => (l.length ? `<h3 style="margin-top:16px">${t}</h3><div class="bt-people">${l.join('')}</div>` : ''), line = (a, w, r) => `<div><span><b>${a}</b><small>${w}</small></span>${r ? `<b>${r}</b>` : ''}</div>`;
  const full = (c) => `${c.next ? `<div class="note" style="margin-top:10px">👉 ${esc(c.next)}</div>` : ''}<div class="bt-facts">${box('الحكم', `${esc(c.levelName)}<br><small>${esc(c.levelWhy)}</small>`, 1)}${box('دفع من أول تعامل', money(c.paid))}${c.worth ? box('بيكسبنا؟', `${esc(c.worth.t)}${['win', 'lose'].includes(c.worth.k) ? `<br>${money(c.profit)}` : ''}`) : ''}${box('اشترى', c.orders ? c.orders + ' مرة' : 'لأ')}${box('رجّع', c.returns ? `${c.rets.filter((r) => r.status !== 'rejected').length} مرة · ${money(c.returned)}` : 'لأ')}${box('كلمنا', c.talks ? `${c.talks} مرة${c.on.length ? ' · ' + c.on.join(' و') : ''}` : 'لأ')}${box('سأل على', c.asks + ' قطعة')}${box('عربيته', esc(c.cars.join('، ') || 'مش معروفة'), 1)}${box('أول تعامل', dt(c.first))}${box('آخر تعامل', dt(c.last))}${box('حساب على الموقع', c.site ? '✅ عنده' : '❌ لأ')}${box('جاي منين', esc(src(c)) + (c.src && c.src.paid ? ' 📣' : ''))}${c.why ? box('مااشتراش ليه', `${esc(c.why.text)}<br><small>${c.why.said ? 'قال بنفسه' : 'استنتاج مننا'}</small>`, 1) : ''}</div>
    ${sec('🔩 بيسأل على إيه', c.asked.map((a) => line(esc(a.part), `${dt(a.at)}${a.car ? ' · ' + esc(a.car) : ''} · ${AS[a.state] || ''}`, a.price ? money(a.price) : '')))}
    ${sec('🧾 طلباته', c.hist.map((o) => line(`${esc(o.number)} · ${ST[o.status] || ''}`, `${dt(o.at)} · ${esc(o.items)}${o.profit === null ? ' · التكلفة مش متسجلة' : o.profit ? ` · مكسب ${money(o.profit)}` : ''}`, money(o.total))))}
    ${sec('↩️ مرتجعاته', c.rets.map((r) => line(`${esc(r.kind)}: ${esc(r.items)}`, `${dt(r.at)} · ${esc(r.order)} · ${esc(r.why)}${RS[r.status] ? ' · ' + RS[r.status] : ''}${r.from ? ' · من ' + r.from : ''}`, r.money ? money(r.money) : '')))}
    ${sec('🤔 قطع مااشتراهاش', c.lost.map((l) => line(esc(l.part), `${dt(l.at)} · ${esc(l.text)}${l.note ? ` (${esc(l.note)})` : ''}${l.said ? '' : ' · استنتاج'}`)))}
    <p style="font-size:14px;margin:12px 0">${[c.city && esc(c.city), c.quoted && `اتبعتله سعر ${c.quoted} مرة`, c.cancelled && `لغى ${c.cancelled}`, c.optOut && '🔕 موقّف الرسايل'].filter(Boolean).join(' · ')}</p>
    <div class="form-grid"><div><label>التصنيف<select data-lb><option value="">من غير</option>${Object.entries(d.labels).map(([k, x]) => `<option value="${k}" ${c.label === k ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>${c.orders ? '' : `<div><label>مااشتراش ليه؟<select data-wy><option value="">زي ما هو</option>${Object.entries(d.whys).map(([k, x]) => `<option value="${k}" ${c.whySaid === k ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div>`}<div><label>ملاحظة<input data-nt maxlength="600" value="${esc(c.note)}"></label></div></div><div class="bt-chips" style="margin-top:10px"><button class="btn btn-sm btn-green" data-sv>💾 حفظ</button>${c.chat ? '<button class="btn btn-sm btn-outline" data-ch>💬 المحادثة</button>' : ''}</div>`;
  const open = async (el, c) => {
    const box2 = el.querySelector('.bt-in'); if (!el.open || box2.dataset.ok) return; box2.dataset.ok = 1;
    try { box2.innerHTML = full(await waGet('view=crm&phone=' + c.phone)); } catch (e) { delete box2.dataset.ok; box2.textContent = '⚠️ ' + e.message; return; }
    waBtn(el.querySelector('[data-sv]'), async () => { const w = el.querySelector('[data-wy]'), r = await waPost({ action: 'customer', phone: c.phone, label: el.querySelector('[data-lb]').value, note: el.querySelector('[data-nt]').value, ...(w ? { why: w.value } : {}) }); c.label = r.label; c.note = r.note; toast('✓ اتحفظ'); });
    const ch = el.querySelector('[data-ch]'); if (ch) ch.onclick = () => { waOpen = c.chatId || c.phone; waTab = 'chats'; document.querySelector('.sh-nav-item[data-tab="whatsapp"]')?.click(); };
  };
  const draw = () => {
    const l = list(), P = { serious: 'st-confirmed', asker: 'st-new', cancels: 'st-cancelled', returns: 'st-cancelled', early: 'st-delivered' };
    body.querySelector('#k-l').innerHTML = l.slice(0, n).map((c) => `<details class="panel bt-case" data-p="${esc(c.phone)}"><summary><span><b>${esc(c.name || waLocal(c.phone))}</b><small>${waPh(c.phone)}${c.cars.length ? ' · ' + esc(c.cars.join('، ')) : ''}</small><small>${esc(c.state)}${c.askTxt ? ' · ' + esc(c.askTxt) : ''}</small></span><span class="bt-side"><span class="status-pill ${P[c.level]}">${esc(c.levelName)}</span><small>${c.paid ? `دفع ${money(c.paid)}` : c.orders ? 'لسه مادفعش' : 'مااشتراش لسه'}${c.returns ? ` · ↩️ ${c.returns}` : ''}</small></span></summary><div class="bt-in"><p class="muted" style="padding:12px 0">بيحمّل…</p></div></details>`).join('') + (l.length > n ? `<button class="btn btn-outline" id="k-m">كمان ${l.length - n}</button>` : '') || '<div class="empty-state"><span class="icon">👥</span>مفيش عملاء هنا.</div>';
    const m = body.querySelector('#k-m'); if (m) m.onclick = () => { n += 100; draw(); };
    body.querySelectorAll('[data-p]').forEach((el) => { const c = d.customers.find((x) => x.phone === el.dataset.p); el.ontoggle = () => open(el, c); });
  };
  body.querySelector('#k-q').oninput = (e) => { q = e.target.value; n = 50; draw(); }; body.querySelector('#k-f').onchange = (e) => { f = e.target.value; n = 50; draw(); }; body.querySelector('#k-s').onchange = (e) => { by = e.target.value; n = 50; draw(); };
  body.querySelector('#k-x').onclick = () => {
    // خلية بتبدأ بـ = + - @ ممكن إكسيل ينفّذها كمعادلة
    const cell = (v) => `"${String(v ?? '').replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`, day = (x) => (x ? new Date(x).toISOString().slice(0, 10) : ''), yes = (x) => (x ? 'أيوه' : 'لأ');
    const C = [['الاسم', (c) => c.name], ['الموبايل', (c) => waLocal(c.phone)], ['الحكم', (c) => c.levelName], ['ليه', (c) => c.levelWhy], ['التصنيف', (c) => d.labels[c.label] || ''], ['المدينة', (c) => c.city], ['العربية', (c) => c.cars.join(' / ')], ['بيسأل على', (c) => c.askTxt], ['الحالة', (c) => c.state], ['الخطوة الجاية', (c) => c.next], ['دفع كام', (c) => c.paid], ...(d.owner ? [['المكسب', (c) => c.profit], ['بيكسبنا؟', (c) => c.worth.t]] : []), ['طلبات', (c) => c.orders], ['لغى', (c) => c.cancelled], ['رجّع', (c) => c.returns], ['قيمة المرتجع', (c) => c.returned], ['سبب المرتجع', (c) => c.retTxt], ['آخر مرتجع', (c) => day(c.retAt)], ['مااشتراش ليه', (c) => (c.why ? c.why.text + (c.why.said ? '' : ' (استنتاج)') : '')], ['كلمنا كام مرة', (c) => c.talks], ['كلمنا على', (c) => c.on.join(' و')], ['أسئلة', (c) => c.asks], ['عروض أسعار', (c) => c.quoted], ['مسجل على الموقع', (c) => yes(c.site)], ['جاي منين', src], ['من إعلان', (c) => yes(c.src && c.src.paid)], ['أول تعامل', (c) => day(c.first)], ['آخر تعامل', (c) => day(c.last)], ['ملاحظة', (c) => c.note]];
    const out = [C.map((x) => x[0]), ...list().map((c) => C.map((x) => x[1](c)))];
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + out.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' })); a.download = 'fixit-customers.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  draw();
}

/* ---------- 📊 كسبنا ولا خسرنا ---------- */
async function btResults(body) {
  const r = await waGet('view=results'), card = (l, v) => `<div class="stat-card"><div class="label">${l}</div><div class="value">${v}</div></div>`, pc = (a, b) => (b ? Math.round(a / b * 100) + '%' : '—');
  const step = (l, v) => `<div class="bt-bar"><span>${l}</span><b>${v} <small class="muted">${pc(v, r.asked)}</small></b><i style="width:${r.asked ? Math.max(1, v / r.asked * 100) : 0}%"></i></div>`;
  body.innerHTML = `<div class="stats-grid wa-stats">${card('مبيعات جت من واتساب', money(r.sales))}${card('مكسب تقريبي', money(r.profit))}${card('الفصال وفّر', money(r.saved))}${card('متوسط أول رد', r.firstReply === null ? '—' : r.firstReply < 90 ? r.firstReply + ' ث' : Math.round(r.firstReply / 60) + ' د')}</div>
    <div class="panel"><h3>رحلة طلب القطعة (آخر ${r.days} يوم)</h3>${step('سألوا على قطعة', r.asked)}${step('اتبعتلهم سعر', r.quoted)}${step('وافقوا', r.won)}${step('اتعملهم طلب', r.ordered)}<p class="muted" style="font-size:14px;margin-top:14px">بنكسب ${pc(r.won, r.quoted)} من الأسعار اللي بنبعتها. ${r.lost} خدوا السعر ومااشتروش، و${r.stuck} واقفين محتاجين تدخل.</p></div>
    ${r.skipped ? `<div class="note">${r.skipped} إشعار طلب مااتبعتش. الأسباب في «واتساب» ← «إشعارات الطلبات».</div>` : ''}`;
}

/* ---------- 🛍️ نشتري إيه ---------- */
async function btPlan(body) {
  const d = await waGet('view=plan');
  body.innerHTML = d.rows.length ? `<p class="muted" style="font-size:14px;margin-bottom:12px">محسوبة من مبيعات الموقع في 30 يوم، واللي العملاء طلبوه، والمخزون دلوقتي. بيع المحل مش داخل.</p>${d.rows.map((r) => `<div class="panel bt-plan"><span><b>${esc(r.name)}</b><small>${r.car ? esc(r.car) + ' · ' : ''}${esc(r.why)}</small></span><span class="bt-side"><b>هات ${r.qty}</b><small>${r.cost ? 'آخر تكلفة ' + money(r.cost) : 'التكلفة مش متسجلة'}</small></span></div>`).join('')}` : '<div class="empty-state"><span class="icon">🛍️</span>مفيش نواقص واضحة دلوقتي.</div>';
}
