// 🧱 طبقة مشتركة لكل أقسام اللوحة: مقدمة القسم، أيقونات بدل الإيموجي، جداول تبقى كروت على الموبايل،
//    الصفحات الفاضية، نافذة التأكيد، إعدادات المتجر، سجل العمليات، وشرايح العملاء.
// بيشتغل فوق اللي الأقسام بترسمه من غير ما يغيّر منطقها (MutationObserver على الصفحة).

/* ==================== أيقونات زيادة ==================== */
Object.assign(ADM_IC, {
  down: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 20h14"/>', up: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 20h14"/>',
  phone: '<path d="M6 4h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16 16 0 0 1 4 6.2 2 2 0 0 1 6 4z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  eyeoff: '<path d="M4 4l16 16M9.5 5.9A9 9 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-3 3.6M6 8a16 16 0 0 0-3.5 4S6 18.5 12 18.500a9 9 0 0 0 3.5-.7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>', trash: '<path d="M5 7h14M10 4h4M7 7l1 13h8l1-13M10.5 11v5M13.5 11v5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>', check: '<path d="m5 12.5 4.5 4.500L19 7.5"/>', warn: '<path d="M12 4 2.8 19.500h18.400zM12 10v4.500M12 17h.01"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="m5 17 4.5-4 3 2.5 3-3 4 4"/>',
  doc: '<path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/>', link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.300l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.700l1-1"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.5"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.5"/>', stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/>', play: '<path d="M8 5.500v13l10.5-6.500z"/>',
  pause: '<path d="M9 6v12M15 6v12"/>', print: '<path d="M7 9V4h10v5M7 17H4.500v-6.500A1.5 1.5 0 0 1 6 9h12a1.5 1.5 0 0 1 1.5 1.500V17H17M7 14h10v6H7z"/>',
  gift: '<path d="M4 9h16v4H4zM5.5 13v7h13v-7M12 9v11M12 9S10.5 4 8 4.5 7 9 12 9zM12 9s1.5-5 4-4.500S17 9 12 9z"/>', truck: '<path d="M3 6.500h11v10H3zM14 10h4l3 3.500v3h-7z"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
  money: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6.5 12h.01M17.5 12h.01"/>', bank: '<path d="M4 10 12 5l8 5zM6 10v7M10 10v7M14 10v7M18 10v7M4 19.500h16"/>',
  tag: '<path d="M4 4h8l8 8-8 8-8-8z"/><path d="M8 8h.01"/>', fire: '<path d="M12 3s5 4 5 9.500A5 5 0 0 1 7 13c0-2 1-3 1-3s.5 2 2 2c2 0 0-4 2-9z"/>', cal: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/>',
  bulb: '<path d="M9 17.500h6M10 20.500h4M8.5 14.500a5.5 5.5 0 1 1 7 0c-.6.5-1 1.5-1 3h-5c0-1.5-.4-2.5-1-3z"/>', book: '<path d="M5 4.500h11a2 2 0 0 1 2 2V20H7a2 2 0 0 1-2-2zM5 17.500A2 2 0 0 1 7 16h11"/>',
  mic: '<rect x="9.5" y="3.5" width="5" height="10" rx="2.5"/><path d="M6 11.500a6 6 0 0 0 12 0M12 17.500v3"/>', car: '<path d="M4 16v-4l2-5h12l2 5v4zM4 12h16M7 16v2.500M17 16v2.500M7.5 14h.01M16.5 14h.01"/>', shield: '<path d="M12 3.5 5 6v5.500c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z"/>',
  pin: '<path d="M12 21s6.5-6 6.5-11a6.5 6.5 0 0 0-13 0C5.5 15 12 21 12 21z"/><circle cx="12" cy="10" r="2.3"/>', spark: '<path d="M12 4l1.8 5.200L19 11l-5.2 1.800L12 18l-1.8-5.200L5 11l5.2-1.800z"/>', medal: '<circle cx="12" cy="14.5" r="5"/><path d="M9 10 6.5 3.500h11L15 10"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-4"/>', globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.500c3 3 3 14 0 17M12 3.500c-3 3-3 14 0 17"/>', branch: '<path d="M4 20V9l8-5 8 5v11M4 20h16M9 20v-6h6v6"/>',
  sound: '<path d="M4 10v4h4l5 4V6L8 10zM16.5 9a4.5 4.5 0 0 1 0 6"/>', moon: '<path d="M19 14.500A8 8 0 0 1 9.5 5 8 8 0 1 0 19 14.500z"/>', send: '<path d="M20 4 4 11l6 2.500L12.5 20z"/><path d="m10 13.5 4-4"/>', note: '<path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8.5 9h7M8.5 12.500h4"/>', wrench: ADM_IC.care,
});
// كل إيموجي في اللوحة → الأيقونة بتاعته (اللي مش هنا بيفضل زي ما هو: أعلام الدول، ونجوم التقييم، وكلام العملاء)
const EMO = {};
Object.entries({
  warn: '⚠️ 🚨 🔻', check: '✅ ☑️ ✔️ ✔ 💾', x: '❌ ✖️ ✖ 🚫 ⛔', orders: '📦 📬 📭', money: '💰 💵 💸 🪙', carts: '🛒 🛍️', whatsapp: '💬 🗣️', activity: '⏳ ⏰ ⏱️ ⌛ 🕓',
  undo: '↩️ ↩', flash: '⚡', truck: '🚚', cashback: '💳', leads: '🧾', plus: '➕', photos: '📸 📷 🎬', alerts: '🔔 🔕', reviews: '⭐', wrench: '🔧 🛠️ 🔩', pwa: '📱 📲 📟 ☎️', bots: '🤖',
  gift: '🎁 🎉', tiers: '🎯', search: '🔍 🔎', edit: '✍️ ✏️', shield: '🛡️', acc: '🧩', staff: '👤 🙋 🧑‍🔧 👷 👨‍💼', customers: '👥 🤝', spark: '🆕 ✨ 🎨 💎 🌱', settings: '⚙️ 🎛️ ↕️ 🔀 ⚖️ 🧮',
  cal: '📅 📆 🗓️', sync: '🔄 🔁 ♻️', questions: '❓ ❔ 🤔', up: '📤 ⬆️', note: '📝 📒 🧹', trash: '🗑️ 🗑', analytics: '📊 📈 📉 📏', fire: '🔥', missing: '📋 🗂️', sound: '📣 🎧 🎓',
  link: '🔗', lock: '🔒', car: '🚗 🛣️', doc: '📄 📜 🩺 🧪 🔤 🔢', pin: '📍 📌 🧭 👣 🚪 🏁 🗺️', branch: '🏪 🏬 🏢 🏠 🪟', coupons: '🎟️ 🏷️', bulb: '💡 🧠', containers: '🚢 🛃 ✈️', down: '⬇️ 📥',
  stop: '⏹', play: '▶️ ▶', pause: '⏸ ⏭', book: '📚 📘', medal: '🏆 🥇 👑', send: '🚀 📨', eye: '👁️ 👁 👀', eyeoff: '🙈', globe: '🌐 🌍', phone: '📞', mic: '🎤', print: '🖨️', bank: '🏦', image: '🖼️', command: '💻 🍎', moon: '😴 💤 🌙 ❄️',
}).forEach(([k, v]) => v.split(' ').forEach((e) => { EMO[e.replace(/\uFE0F/g, '')] = k; }));
const DOTS = { '🟢': 'g', '🟠': 'o', '🟡': 'o', '🔴': 'r', '🔵': 'b', '⚪': 'n', '⬜': 'n' };
const FLUFF = /[👋💪👇👆👉🙏🧡💜❤🤷🏃✋🙂]\uFE0F?/gu; // زينة بس
const _alt = [...Object.keys(EMO), ...Object.keys(DOTS)].sort((a, b) => b.length - a.length).map((e) => [...e].join('\uFE0F?') + '\uFE0F?').join('|');
const EMO_RE = new RegExp(_alt, 'gu'), EMO_1 = new RegExp(_alt, 'u'), EMO_LEAD = new RegExp(`^\\s*(?:(?:${_alt})\\s*)+`, 'u'), KEYCAP = /([0-9])\uFE0F?\u20E3/gu;
// أماكن الإيموجي فيها جزء من الكلام نفسه (رسايل العملاء والقوالب) — مابنلمسهاش
const EMO_SKIP = 'textarea,script,style,pre,code,svg,[contenteditable],.wa-msgs,.wa-tpl,.bt-try,.wa-row,.no-ic,[data-raw]';
// هنا الإيموجي زينة قدّام العنوان: بتتشال من غير أيقونة
const EMO_STRIP = 'h1,h2,h3,h4,th,label,.label,.status-pill,.badge,.pf-chip,.act-msg,.toast,.cc-kp > small,.kp > small,.wa-tabs';
const ICON_NAMES = { trash: 'حذف', x: 'إلغاء', whatsapp: 'واتساب', eye: 'عرض', edit: 'تعديل', mic: 'تسجيل صوت', print: 'طباعة', phone: 'اتصال', sync: 'تحديث', check: 'تم' };

function icNode(k) { const t = document.createElement('template'); t.innerHTML = uic(k, 'e-ic'); return t.content.firstChild; }
function swapEmoji(t) {
  const s0 = t.nodeValue;
  if (!s0 || (!EMO_1.test(s0) && !/[\u20E3👋💪👇👆👉🙏🧡💜❤🤷🏃✋🙂]/u.test(s0))) return;
  const p = t.parentElement;
  if (!p || p.closest(EMO_SKIP)) return;
  if (p.tagName === 'OPTION') { if (p.hasAttribute('value')) t.nodeValue = s0.replace(EMO_RE, '').replace(/\s{2,}/g, ' ').trim(); return; }
  let s = s0.replace(FLUFF, '').replace(KEYCAP, '$1.');
  const strip = p.closest(EMO_STRIP), first = !t.previousSibling || !t.previousSibling.textContent.trim();
  if (strip && first && s.replace(EMO_LEAD, '').trim()) s = s.replace(EMO_LEAD, '');
  if (!EMO_1.test(s)) { t.nodeValue = s; return; }
  const f = document.createDocumentFragment(); let i = 0;
  s.replace(EMO_RE, (m, at) => {
    if (at > i) f.append(s.slice(i, at));
    const e = m.replace(/\uFE0F/g, '');
    if (DOTS[e]) { const d = document.createElement('i'); d.className = 'dot ' + DOTS[e]; f.append(d); } else f.append(icNode(EMO[e]));
    i = at + m.length; return m;
  });
  if (i < s.length) f.append(s.slice(i));
  const btn = p.closest('button,a');
  if (btn && !btn.textContent.replace(EMO_RE, '').trim() && !btn.title && !btn.getAttribute('aria-label')) {
    const n = ICON_NAMES[EMO[(s.match(EMO_1) || [''])[0].replace(/\uFE0F/g, '')]]; if (n) { btn.title = n; btn.setAttribute('aria-label', n); }
  }
  t.replaceWith(f);
}
// 📱 جدول → كروت على الموبايل: كل خانة بتشيل اسم العمود بتاعها
function labelTable(tb) {
  if (tb.matches('.ord-table,.prod-table,.cc-t')) return;
  const head = [...(tb.querySelector('tr')?.children || [])];
  if (!head.length || head[0].tagName !== 'TH') return;
  tb.classList.add('t-cards'); head[0].parentElement.classList.add('t-head');
  const names = head.map((h) => h.textContent.replace(EMO_RE, '').trim());
  tb.querySelectorAll('tr:not(.t-head)').forEach((r) => { if (r.children.length === names.length) [...r.children].forEach((c, i) => {
    if (names[i]) c.dataset.l = names[i];
    if (names[i] && i && c.childNodes.length > 1 && !c.querySelector(':scope > .tc')) { const w = document.createElement('span'); w.className = 'tc'; w.append(...c.childNodes); c.append(w); } // خانة فيها أكتر من حاجة تفضل متجمعة في الكارت
  }); });
}
function polish(root) {
  if (root.nodeType === 3) return swapEmoji(root);
  if (root.nodeType !== 1 || root.closest('svg')) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), list = [];
  while (w.nextNode()) list.push(w.currentNode);
  list.forEach(swapEmoji);
  const all = (q) => [...(root.matches(q) ? [root] : []), ...root.querySelectorAll(q)];
  all('[placeholder]').forEach((i) => { const p = i.getAttribute('placeholder'); if (EMO_LEAD.test(p)) { if (/^\s*[🔍🔎]/u.test(p)) i.classList.add('in-find'); if (i.id !== 's-topbarAr' && i.id !== 's-topbarEn') i.placeholder = p.replace(EMO_LEAD, ''); } });
  all('button.btn-danger').forEach((b) => { if (b.textContent.trim() === '✕') { b.innerHTML = uic('trash'); b.title = b.title || 'حذف'; b.setAttribute('aria-label', b.title); } });
  all('table.table').forEach(labelTable);
  if (root.tagName === 'TR' || root.tagName === 'TBODY') { const tb = root.closest('table.table'); if (tb) labelTable(tb); }
  all('.empty-state').forEach(fillEmpty);
}
new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => n.isConnected && polish(n)))).observe(document.body, { childList: true, subtree: true });

/* ==================== مقدمة كل قسم ==================== */
let pgTab = '';
const goUrl = (u) => () => window.open(u, '_blank', 'noopener');
// lead = القسم ده بيعمل إيه · act = أهم إجراء · empty = تعمل إيه لو لسه فاضي
const PAGES = {
  command: { lead: 'مكسبك الحقيقي بعد التكلفة والكاش باك، وحركة المخزون، وأداء الفريق.' },
  analytics: { lead: 'مين بيدخل الموقع، جاي منين، وبيقف عند أنهي خطوة.' },
  orders: { empty: ['أول طلب هيظهر هنا أول ما عميل يطلب من الموقع.', 'افتح المتجر', goUrl('/')] },
  carts: { lead: 'عملاء كتبوا رقمهم في السلة ومكمّلوش الطلب. لو اشتروا بعد كده بيتنقلوا لـ «اشتروا» لوحدهم، والسلة بتتمسح بعد 45 يوم.', empty: ['لما عميل يكتب رقمه ويسيب السلة، هتلاقيه هنا وتقدر تبعتله كود خصم.', 'شوف الطلبات', () => goTab('orders')] },
  requests: { lead: 'قطع العملاء طلبوها ومش موجودة في المتجر. وفّرها وكلّم صاحبها.', empty: ['العملاء بيبعتوا طلباتهم من صفحة «اطلب قطعتك».', 'افتح الصفحة', goUrl('/request.html')] },
  customers: { lead: 'كل العملاء المسجّلين، مترتبين حسب اللي اشتروه.' },
  questions: { lead: 'أسئلة العملاء على صفحات القطع. ردك بيظهر للكل وبيساعد في جوجل.', empty: ['مفيش أسئلة مستنية رد.', 'شوف المنتجات', () => goTab('products')] },
  reviews: { lead: 'المخفي مابيظهرش للزوار ومابيدخلش في المتوسط، والمحذوف تقدر ترجّعه. تقييم كتبه عميل تقدر تخفيه أو تحذفه أو ترد عليه، لكن كلامه ونجومه مابيتعدّلوش.' },
  leads: { lead: 'عملاء رفعوا فاتورة أو مقايسة وشافوا هيوفّروا كام معاك.', empty: ['العملاء بيرفعوا فواتيرهم من صفحة «احسب توفيرك».', 'افتح الحاسبة', goUrl('/savings.html')] },
  photos: { lead: 'كمّل الصور والوصف والتكلفة. القطعة اللي ليها صورة حقيقية بتتباع أسرع.' },
  missing: { lead: 'كل سطر عميل كان عايز يشتري ومشي. الأكتر طلبًا فوق، ولما القطعة تتوفّر بتتنقل لوحدها.' },
  sync: { lead: 'المخزون والأسعار بيتحدّثوا من موس تك لوحدهم.' },
  flash: { lead: 'خصم لوقت محدد على الموقع كله، بعدّاد تنازلي وحد أدنى للمكسب.' },
  tiers: { lead: 'العميل بيختار: يدفع أقل دلوقتي، أو ياخد رصيد أكبر للمرة الجاية. أي قطعة ليها تكلفة متسجلة مش هتنزل تحت التكلفة وهامشك.' },
  coupons: { lead: 'كود عام تنشره، أو هدية باسم عميل معيّن تتبعت على واتساب.' },
  cashback: { lead: 'العميل بيكسب رصيد لما الطلب يتسلّم، ويستخدمه في طلب جاي فاتورته تكون أضعاف الرصيد.' },
  pwa: { lead: 'مين مشترك في الإشعارات، وإيه اللي بيتبعت لوحده، وتبعت إشعار جديد.' },
  care: { lead: 'طلبات متابعة التركيب في الورشة، من أول المعاد لحد التقرير.' },
  maintenance: { lead: 'المواعيد بتتعمل لوحدها لما العميل يشتري قطعة ليها عمر (فلاتر، فرامل). وتقدر تضيف ميعاد بإيدك.', empty: ['أول ما حد يشتري فلتر أو تيل، ميعاد التغيير الجاي هيظهر هنا.'] },
  reports: { lead: 'رسالة شهرية جاهزة لكل عميل: عربيته، صرف كام، نقاطه، ومشاكله المفتوحة. اللي تبعتله بيتعلّم إنه اتبعت الشهر ده.' },
  ctreqs: { lead: 'تجار عايزين حاوية كاملة أو مساحة في حاوية.', empty: ['التجار بيبعتوا طلباتهم من مكتب التجارة.', 'افتح مكتب التجارة', goUrl('/trade.html')] },
  containers: { lead: 'حاويات مفتوحة للمشاركة، والتجار بيحجزوا مساحتهم فيها.', empty: ['اعمل أول حاوية من فوق، وهتظهر للتجار في مكتب التجارة.'] },
  alerts: { lead: 'تجار سابوا رقمهم علشان تبلغهم أول ما يوصل اللي بيدوّروا عليه.', empty: ['التجار بيشتركوا من مكتب التجارة.', 'افتح مكتب التجارة', goUrl('/trade.html')] },
  settings: { lead: 'أي تغيير هنا بيتطبّق على الموقع كله أول ما تحفظ.' },
  staff: { lead: 'كل موظف بيشوف الأقسام اللي ليه صلاحية عليها بس، وكل حاجة بيعملها بتتسجّل. الدخول بيقفل لوحده بعد 12 ساعة.', empty: ['ضيف أول موظف من فوق، واختار له صلاحياته.'] },
  activity: { lead: 'آخر 300 عملية في اللوحة: مين عمل إيه وإمتى.' },
};
function pageHead(tab) {
  const el = document.getElementById('pg-head'), P = PAGES[tab] || {};
  el.hidden = !P.lead; el.innerHTML = P.lead ? `<p>${esc(P.lead)}</p>` : '';
}
function fillEmpty(el) {
  if (el.dataset.f || el.closest('.modal')) return; el.dataset.f = '1';
  if (!el.querySelector('.icon')) el.insertAdjacentHTML('afterbegin', `<span class="icon">${uic(ADM_IC[pgTab] ? pgTab : 'search')}</span>`);
  const E = (PAGES[pgTab] || {}).empty;
  if (!E || !el.closest('#tab-content') || el.querySelector('.btn')) return;
  const txt = [...el.childNodes].find((n) => n.nodeType === 3 && n.nodeValue.trim());
  if (txt) { const b = document.createElement('b'); b.textContent = txt.nodeValue.split(' — ')[0].trim(); txt.replaceWith(b); }
  el.insertAdjacentHTML('beforeend', `<p>${esc(E[0])}</p>${E[1] ? `<button type="button" class="btn btn-sm btn-outline">${esc(E[1])}</button>` : ''}`);
  if (E[1]) el.querySelector('.btn').onclick = E[2];
}
// فورم «إضافة» مقفول، والقايمة هي اللي قدامك. بيتفتح لوحده لو القايمة فاضية
const foldForm = (id, title, body, open) => `<details class="fold panel" id="${id}" ${open ? 'open' : ''}><summary>${uic('plus')}<b>${title}</b>${uic('chev', 'fold-c')}</summary><div class="fold-in">${body}</div></details>`;

/* ==================== نافذة تأكيد بدل نافذة المتصفح ==================== */
// uiAsk('سؤال') → true/false ، uiAsk('عنوان', { fields: [{ label, value, type }] }) → القيم أو null
function uiAsk(msg, o = {}) {
  return new Promise((done) => {
    const [head, ...rest] = String(msg).split('\n').filter((x) => x.trim());
    const bad = o.danger ?? /(تمسح|حذف|تحذف|تصفّر|توقف|تلغي|تشيل)/.test(head);
    const d = document.createElement('dialog'); d.className = 'ask';
    d.innerHTML = `<form method="dialog"><h3>${esc(head)}</h3>${rest.map((x) => `<p>${esc(x)}</p>`).join('')}
      ${(o.fields || []).map((f, i) => `<label for="ask-${i}">${esc(f.label)}</label>${f.type === 'area' ? `<textarea id="ask-${i}" rows="4">${esc(f.value ?? '')}</textarea>` : `<input id="ask-${i}" type="${f.type || 'text'}" ${f.attrs || ''} value="${esc(f.value ?? '')}">`}`).join('')}
      <div class="ask-b"><button class="btn ${bad ? 'btn-bad' : ''}" value="ok">${esc(o.ok || (o.fields ? 'حفظ' : bad ? 'أيوه، نفّذ' : 'تمام'))}</button><button class="btn btn-outline" value="" formnovalidate>${esc(o.no || 'رجوع')}</button></div></form>`;
    document.body.appendChild(d);
    d.addEventListener('close', () => {
      const ok = d.returnValue === 'ok', v = (o.fields || []).map((_, i) => d.querySelector('#ask-' + i).value);
      d.remove(); done(o.fields ? (ok ? v : null) : ok);
    });
    d.addEventListener('click', (e) => { if (e.target === d) d.close(''); });
    d.showModal();
    if (bad) d.querySelector('[value=""]').focus();
  });
}
// رقم واتساب دولي: 010… → 2010… ، والأرقام اللي فيها كود دولة بتفضل زي ما هي
const waTel = (p) => { const d = String(p || '').replace(/[٠-٩]/g, (c) => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/\D/g, '').replace(/^00/, ''); return /^01\d{9}$/.test(d) ? '2' + d : /^1\d{9}$/.test(d) ? '20' + d : /^05\d{8}$/.test(d) ? '971' + d.slice(1) : d; };

/* ==================== الطلبات: أرقام فوق الجدول ==================== */
function orderKpis(L) {
  const live = L.filter((o) => o.status !== 'cancelled'), sum = (a) => a.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const news = L.filter((o) => o.status === 'new'), ship = L.filter((o) => o.status === 'confirmed');
  const unpaid = live.filter((o) => ['instapay', 'wallet', 'deposit'].includes(o.payment) && !o.paid && !(o.payment === 'deposit' && o.depositPaidAt));
  const month = localDay(new Date()).slice(0, 7), mo = live.filter((o) => localDay(o.createdAt).startsWith(month));
  const old = news.reduce((a, o) => (!a || o.createdAt < a ? o.createdAt : a), '');
  const k = (v, l, n, sub, hot) => `<button type="button" class="kpi ${hot ? 'hot' : ''}" data-ok="${v}"><small>${l}</small><b>${n}</b><span>${sub}</span></button>`;
  return `<div class="kpis">${k('new', 'مستنية تأكيد', news.length, news.length ? 'أقدمهم ' + ago(old) : 'مفيش حاجة متأخرة', news.length && Date.now() - Date.parse(old) > 2 * 36e5)}
    ${k('__unpaid', 'فلوس لسه ماوصلتش', unpaid.length, money(sum(unpaid)))}${k('confirmed', 'جاهزة تتشحن', ship.length, money(sum(ship)))}
    <div class="kpi"><small>مبيعات الشهر ده</small><b>${money(sum(mo))}</b><span>${mo.length} طلب</span></div></div>`;
}

/* ==================== العملاء: شرايح حسب الشراء ==================== */
// كل عميل في شريحة واحدة، من طلباته الفعلية
function custSeg(s) {
  if (!s.count) return 'none';
  const days = (Date.now() - Date.parse(s.last)) / 864e5;
  return days > 90 ? 'sleep' : s.count >= 3 ? 'loyal' : s.count === 1 ? 'once' : 'active';
}
const CUST_SEG = { loyal: ['أوفياء', '3 طلبات أو أكتر، وآخرهم في 90 يوم'], active: ['راجعين', 'اشتروا مرتين'], once: ['أول طلب', 'اشتروا مرة واحدة قريب'], sleep: ['بعيد عنك', 'بقالهم أكتر من 90 يوم'], none: ['ماشتروش', 'سجّلوا بس'] };
function custSegHtml(rows) {
  const g = Object.fromEntries(Object.keys(CUST_SEG).map((k) => [k, rows.filter((r) => r.s.seg === k)]));
  return `<div class="kpis k5" role="group" aria-label="شرايح العملاء">${Object.entries(CUST_SEG).map(([k, [l, h]]) => `<button type="button" class="kpi" data-seg="${k}" aria-pressed="false" title="${h}"><small>${l}</small><b>${g[k].length}</b><span>${k === 'none' ? h : money(g[k].reduce((a, r) => a + r.s.total, 0))}</span></button>`).join('')}</div>`;
}

/* ==================== سجل العمليات ==================== */
const ACT_KIND = { order: ['الطلبات', 'orders'], status: ['الطلبات', 'orders'], product: ['المنتجات', 'products'], coupon: ['العروض', 'coupons'], gift: ['العروض', 'gift'], credit: ['العروض', 'cashback'], sync: ['المزامنة', 'sync'], settings: ['الإعدادات', 'settings'], request: ['العملاء', 'requests'], question: ['العملاء', 'questions'], notify: ['العملاء', 'alerts'], maintenance: ['العملاء', 'maintenance'], savings: ['العملاء', 'leads'] };
function drawActivity(box, list) {
  list = list.slice().sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const kinds = ['الكل', ...new Set(list.map((a) => (ACT_KIND[a.type] || ['غير كده'])[0]))];
  let k = 'الكل', q = '', shown = 60;
  box.innerHTML = `<div class="bar"><input id="ac-q" class="in-find" type="search" placeholder="دوّر في السجل: اسم موظف، قطعة، رقم طلب" aria-label="بحث في السجل"><div class="ord-chips">${kinds.map((x, i) => `<button type="button" data-k="${esc(x)}" class="${i ? '' : 'on'}">${esc(x)}</button>`).join('')}</div></div><div id="ac-l"></div>`;
  const out = document.getElementById('ac-l');
  const day = (d) => { const a = localDay(d), t = new Date(), y = new Date(); y.setDate(y.getDate() - 1); return a === localDay(t) ? 'النهارده' : a === localDay(y) ? 'امبارح' : new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); };
  const draw = () => {
    const L = list.filter((a) => (k === 'الكل' || (ACT_KIND[a.type] || ['غير كده'])[0] === k) && (!q || uiNorm(a.message + ' ' + (a.by || '')).includes(q)));
    let last = '';
    out.innerHTML = L.slice(0, shown).map((a) => { const d = day(a.at), h = d !== last ? `${last ? '</div></section>' : ''}<section class="panel ac-day"><h3>${d}</h3><div>` : ''; last = d;
      return `${h}<div class="ac-r">${uic((ACT_KIND[a.type] || ['', 'activity'])[1])}<span class="act-msg">${esc(a.message)}</span>${a.by ? `<em>${esc(a.by)}</em>` : ''}<time datetime="${esc(a.at)}">${new Date(a.at).toLocaleTimeString('ar-EG-u-nu-latn', { hour: 'numeric', minute: '2-digit' })}</time></div>`; }).join('') + (last ? '</div></section>' : '')
      + (L.length > shown ? '<button type="button" class="btn btn-outline" id="ac-more">اعرض أقدم</button>' : '') || '<div class="empty-state">مفيش عمليات بالبحث ده</div>';
    document.getElementById('ac-more')?.addEventListener('click', () => { shown += 100; draw(); });
  };
  document.getElementById('ac-q').addEventListener('input', (e) => { q = uiNorm(e.target.value.trim()); draw(); });
  box.querySelectorAll('[data-k]').forEach((b) => b.addEventListener('click', () => { k = b.dataset.k; box.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x === b)); draw(); }));
  draw();
}

/* ==================== الإعدادات: فهرس جنبي، بحث، وشريط حفظ ==================== */
let setDirty = false;
const leaveOk = async () => { if (!setDirty) return true; const ok = await uiAsk('عندك تعديلات في الإعدادات لسه ماتحفظتش\nلو كملت هتضيع.', { ok: 'كمّل من غير حفظ', no: 'ارجع أحفظ', danger: true }); if (ok) setDirty = false; return ok; };
window.addEventListener('beforeunload', (e) => { if (setDirty) { e.preventDefault(); e.returnValue = ''; } });
function mountSettings(box) {
  const secs = [...box.querySelectorAll('.set-sec')], nav = box.querySelector('.set-nav'), bar = box.querySelector('.set-save');
  const mark = (on) => { setDirty = on; bar.classList.toggle('on', on); bar.querySelector('span').textContent = on ? 'عندك تعديلات لسه ماتحفظتش' : 'كل حاجة محفوظة'; bar.querySelector('#s-undo').hidden = !on; };
  nav.innerHTML = `<input type="search" class="in-find" id="set-q" placeholder="دوّر في الإعدادات" aria-label="دوّر في الإعدادات">${secs.map((s) => `<a href="#settings" data-s="${s.id}">${uic(s.dataset.ic)}${esc(s.querySelector('h3').textContent)}</a>`).join('')}`;
  const on = (id) => nav.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.s === id));
  nav.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); document.getElementById(a.dataset.s).scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); on(a.dataset.s); }));
  on(secs[0].id);
  const io = new IntersectionObserver((es) => { const v = es.filter((x) => x.isIntersecting)[0]; if (v) on(v.target.id); }, { rootMargin: '-90px 0px -65% 0px' });
  secs.forEach((s) => io.observe(s));
  document.getElementById('set-q').addEventListener('input', (e) => {
    const q = uiNorm(e.target.value.trim());
    secs.forEach((s) => {
      const whole = uiNorm(s.querySelector('h3').textContent + ' ' + (s.dataset.k || '')).includes(q); let any = whole;
      s.querySelectorAll('.form-grid > div').forEach((f) => { const m = !q || whole || uiNorm(f.textContent).includes(q); f.classList.toggle('dim', !m); any = any || m; });
      s.hidden = Boolean(q) && !any; nav.querySelector(`[data-s="${s.id}"]`).hidden = s.hidden;
    });
  });
  const touched = (e) => { if (!e.target.closest('.set-nav,#hp-q,#set-cats') && !e.target.readOnly) mark(true); };
  box.querySelector('.set-body').addEventListener('input', touched); box.querySelector('.set-body').addEventListener('change', touched);
  box.querySelector('.set-body').addEventListener('click', (e) => { if (e.target.closest('.swatch,#hp-list button')) mark(true); });
  bar.querySelector('#s-undo').addEventListener('click', () => { setDirty = false; loadSettings(); });
  mark(false);
  return mark;
}

/* ==================== نافذة المنتج: 40 خانة متقسمة أقسام بدل عمود واحد طويل ==================== */
(function groupProductForm() {
  const box = document.querySelector('#product-modal .modal'), grid = box && box.querySelector('.form-grid');
  if (!grid) return;
  const SEC = [
    ['doc', 'الأساسيات', '', 1, ['name', 'nameEn', 'sku', 'oem', 'brand', 'condition', 'category', 'models', 'estimate']],
    ['tag', 'السعر', '', 1, ['price', 'oldPrice', 'cost', 'wholesalePrice']],
    ['products', 'المخزون والفرع', '', 1, ['stock', 'originBranch', 'leadDays', 'incEta']],
    ['image', 'الصور والفيديو', 'أول صورة هي الرئيسية', 1, ['media-btn']],
    ['edit', 'الوصف والضمان', '', 0, ['description', 'descriptionEn', 'warranty', 'warrantyEn']],
    ['truck', 'المقاسات والشحن', '', 0, ['lengthCm', 'widthCm', 'heightCm', 'weightKg', 'customsPct', 'deliveryNote', 'deliveryNoteEn']],
    ['settings', 'اختيارات القطعة', 'ألوان، أرقام بارت، يمين وشمال، طقم', 0, ['varLabel', 'partNumbers', 'positions', 'bundle']],
  ];
  const pf = document.createElement('div'); pf.className = 'pf'; grid.before(pf);
  const folds = [];
  SEC.forEach(([ic, t, d, open, ids]) => {
    const el = document.createElement('details'), g = document.createElement('div'); el.open = !!open; g.className = 'form-grid';
    el.innerHTML = `<summary>${uic(ic)}${t}<small>${d}</small></summary>`;
    ids.forEach((id) => { const f = document.getElementById('m-' + id); const c = f && [...grid.children].find((x) => x.contains(f)); if (c) g.append(c); });
    el.append(g); pf.append(el); if (!open) folds.push(el);
  });
  if (!grid.children.length) grid.remove(); else pf.after(grid); // خانة جديدة مش متسجلة هنا تفضل ظاهرة تحت
  document.getElementById('modal-save').parentElement.classList.add('pf-save');
  polish(box);
  // المقفول يتفتح لوحده لو فيه بيانات متسجلة
  const ov = document.getElementById('product-modal'); let was = false;
  new MutationObserver(() => {
    const on = ov.classList.contains('open'); if (on === was) return; was = on;
    if (on) { box.scrollTop = 0; folds.forEach((f) => { f.open = [...f.querySelectorAll('input,textarea')].some((i) => (i.type === 'checkbox' ? i.checked : i.value.trim())); }); }
  }).observe(ov, { attributes: true, attributeFilter: ['class'] });
})();
