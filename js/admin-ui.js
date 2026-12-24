// 🎛️ واجهة لوحة التحكم: الأيقونات، القائمة، البحث السريع (Ctrl+K)، جرس التنبيهات،
//    الصفحة الرئيسية (العداد + المبيعات) ومركز الـ SEO.
// بيشتغل مع admin.html — الدوال والمتغيرات المشتركة (api, esc, money, ordersCache...) متعرّفة هناك.

/* ==================== أيقونات ==================== */
const ADM_IC = {
  dashboard: '<path d="M4 18a8 8 0 1 1 16 0"/><path d="m12 18 4-6"/><path d="M4 18h16"/>',
  command: '<path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="1.5"/>',
  analytics: '<path d="M4 20V4M4 20h16"/><path d="m7 15 4-5 3 3 5-7"/>',
  pwa: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 18h2"/>',
  seo: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/><path d="m8.5 11.5 2 2 3.5-4"/>',
  orders: '<path d="M4 8.5 12 4l8 4.5v7L12 20l-8-4.5z"/><path d="m4 8.5 8 4.5 8-4.5M12 13v7"/>',
  whatsapp: '<path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9 11h6M9 14h4"/>',
  bots: '<rect x="4" y="8" width="16" height="11" rx="3"/><path d="M12 8V4M9 13h.01M15 13h.01M10 16h4"/>',
  care: '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.2L4 17v3h3l5.3-5.2a4 4 0 0 0 5.2-5.3L15 12l-3-3z"/>',
  carts: '<path d="M3 4h2l2.3 11h10.4L20 8H6.2"/><circle cx="9" cy="19" r="1.4"/><circle cx="16" cy="19" r="1.4"/>',
  requests: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5M11 8.5v5M8.5 11h5"/>',
  leads: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
  questions: '<circle cx="12" cy="12" r="8.5"/><path d="M9.7 9.5a2.4 2.4 0 1 1 3.4 2.3c-.8.4-1.1.9-1.1 1.7M12 16.5h.01"/>',
  reviews: '<path d="m12 4 2.4 5 5.6.7-4.1 3.8 1.1 5.5-5-2.8L7 19l1.1-5.5L4 9.7l5.6-.7z"/>',
  maintenance: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  reports: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M10 17v-3M13 17v-6"/>',
  ctreqs: '<path d="M4 7h16v10H4z"/><path d="M8 7v10M12 7v10M16 7v10"/>',
  containers: '<path d="M4 14h16l-2 5H6z"/><path d="M6 14V9h12v5M10 9V5h4v4"/>',
  alerts: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  products: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3M6 6l2.1 2.1M15.9 15.9 18 18M18 6l-2.1 2.1M8.1 15.9 6 18"/>',
  acc: '<path d="M9 4h6v4a2 2 0 1 0 4 0h1v12H4V8h1a2 2 0 1 0 4 0z"/>',
  photos: '<rect x="3.5" y="7" width="17" height="12" rx="2.5"/><path d="m8.5 7 1.5-2.5h4L15.5 7"/><circle cx="12" cy="13" r="3.2"/>',
  missing: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  customers: '<circle cx="9" cy="9" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M15.5 6.2a3 3 0 0 1 0 5.6M17 14.5a5 5 0 0 1 3.5 4.5"/>',
  flash: '<path d="M13 3 5 13.5h6L10 21l8-10.5h-6z"/>',
  tiers: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r=".8"/>',
  coupons: '<path d="M4 8V6h16v2a2.5 2.5 0 0 0 0 5v5H4v-5a2.5 2.5 0 0 0 0-5z"/><path d="M14 6v12"/>',
  cashback: '<rect x="3.5" y="6" width="17" height="12.5" rx="2.5"/><path d="M15 12.2h5.5M3.5 9.5h17"/>',
  sync: '<path d="M5 11a7 7 0 0 1 12-4l2 2M19 13a7 7 0 0 1-12 4l-2-2"/><path d="M19 5v4h-4M5 19v-4h4"/>',
  activity: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  settings: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  staff: '<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15zM10 20.5h4"/>',
  store: '<path d="M5 10v10h14V10M3.5 10 5.5 4h13l2 6a2.8 2.8 0 0 1-5.6 0 2.8 2.8 0 0 1-5.7 0 2.8 2.8 0 0 1-5.7 0z"/>',
  out: '<path d="M14 4H6v16h8M10 12h10M17 9l3 3-3 3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chev: '<path d="m8 10 4 4 4-4"/>',
  ok: '<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.3 2.3 4.7-5"/>',
  bad: '<circle cx="12" cy="12" r="8.5"/><path d="M12 8v4.5M12 15.8h.01"/>',
};
const uic = (k, c = '') => `<svg class="u-ic ${c}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ADM_IC[k] || ADM_IC.dashboard}</svg>`;

/* ==================== أدوات ==================== */
const uiGet = (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } };
const uiSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const uiNorm = (s) => String(s || '').toLowerCase().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/[ـً-ْ]/g, '')
  .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const stLabel = (k) => String(STATUS_AR[k] || '').replace(/^[^\u0621-\u064A]+/, '');
const goTab = (tab) => container.querySelector(`.sh-nav-item[data-tab="${tab}"]`)?.click();
const cntAr = (n, one, two, few, many) => (n === 1 ? one : n === 2 ? two : n <= 10 ? `${n} ${few}` : `${n} ${many}`);
function ago(d) {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(d)) / 6e4));
  if (m < 1) return 'دلوقتي';
  if (m < 60) return 'من ' + cntAr(m, 'دقيقة', 'دقيقتين', 'دقايق', 'دقيقة');
  if (m < 1440) return 'من ' + cntAr(Math.round(m / 60), 'ساعة', 'ساعتين', 'ساعات', 'ساعة');
  const dd = Math.round(m / 1440);
  return dd === 1 ? 'امبارح' : dd < 30 ? 'من ' + cntAr(dd, 'يوم', 'يومين', 'أيام', 'يوم') : new Date(d).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', year: 'numeric' });
}
// فتح الطلبات على حالة معيّنة
function goOrders(status) {
  goTab('orders');
  let n = 0;
  const t = setInterval(() => {
    const s = document.getElementById('orders-status');
    if (s && document.getElementById('orders-tbody')) {
      clearInterval(t);
      if (![...s.options].some((o) => o.value === status)) return;
      s.value = status; s.dispatchEvent(new Event('change'));
    } else if (++n > 60) clearInterval(t);
  }, 100);
}
// 📌 كل اللي مستني قرار — نفس القايمة في الرئيسية وفي الجرس
function adminTodo() {
  const O = ordersCache || [], live = O.filter((o) => o.status !== 'cancelled');
  const news = O.filter((o) => o.status === 'new');
  const stale = news.filter((o) => Date.now() - Date.parse(o.createdAt) > 2 * 36e5);
  const waits = live.filter((o) => o.proofAt && !o.paid);
  const rows = [
    [stale.length, 'طلبات مستنية تأكيد من أكتر من ساعتين', stale.length ? `بقيمة ${money(stale.reduce((s, o) => s + (Number(o.total) || 0), 0))}، وأقدمهم ${ago(stale.reduce((a, o) => (o.createdAt < a ? o.createdAt : a), stale[0].createdAt))}` : '', 'orders', 'hot', () => goOrders('new')],
    [news.length - stale.length, 'طلبات جديدة محتاجة تأكيد', '', 'orders', '', () => goOrders('new')],
    [waits.length, 'عملاء بعتوا سكرين الدفع', 'راجع التحويل وأكّد الطلب', 'cashback', 'hot', () => goOrders('__proof')],
    [O.filter((o) => o.returnRequest && !['approved', 'rejected'].includes(o.returnRequest.status)).length, 'طلبات إرجاع مستنية قرارك', '', 'sync', 'hot', () => goOrders('__return')],
    [(leadsCache || []).filter((l) => l.status === 'new').length, 'طلبات حاسبة التوفير', '', 'leads', '', () => goTab('leads')],
    [badgeCounts.requests, 'طلبات قطع مفتوحة', '', 'requests', '', () => goTab('requests')],
    [badgeCounts.carts, 'سلات متروكة محتاجة متابعة', '', 'carts', '', () => goTab('carts')],
    [badgeCounts.questions, 'أسئلة عملاء من غير رد', '', 'questions', '', () => goTab('questions')],
    [badgeCounts.ctreqs, 'طلبات حاويات جديدة', '', 'ctreqs', '', () => goTab('ctreqs')],
    [badgeCounts.maintenance, 'مواعيد صيانة فات ميعادها', '', 'maintenance', '', () => goTab('maintenance')],
  ];
  return rows.filter((r) => r[0] > 0).map(([n, title, sub, ic, lvl, go]) => ({ n, title, sub, ic, lvl, go }));
}
const todoHtml = (list) => list.map((x, i) => `<button type="button" class="td-row ${x.lvl}" data-td="${i}">${uic(x.ic)}<span><b>${x.title}</b>${x.sub ? `<small>${x.sub}</small>` : ''}</span><em>${x.n}</em></button>`).join('');
const bindTodo = (scope, list, after) => scope.querySelectorAll('[data-td]').forEach((b) => b.addEventListener('click', () => { list[b.dataset.td].go(); after && after(); }));

/* ==================== القشرة: قائمة + شريط علوي + شريط الموبايل ==================== */
function uiShell(navList, badges, me) {
  const shut = uiGet('adm_groups', {});
  let g = -1, html = '';
  navList.forEach((n) => {
    if (n.sep) {
      if (g >= 0) html += '</div></section>';
      g++;
      html += `<section class="sh-group ${shut[n.id] ? 'shut' : ''}" data-group="${n.id}"><button type="button" class="sh-nav-group" aria-expanded="${!shut[n.id]}">${esc(n.sep)}${uic('chev')}</button><div class="sh-group-in">`;
    } else {
      if (g < 0) { g = 0; html += '<section class="sh-group"><div class="sh-group-in">'; }
      html += `<button class="sh-nav-item" data-tab="${n.tab}" title="${esc(n.hint || n.label)}">${uic(n.tab)}<span>${esc(n.label)}</span>${badges(n.tab)}</button>`;
    }
  });
  if (g >= 0) html += '</div></section>';
  const mob = [['dashboard', 'الرئيسية'], ['orders', 'الطلبات'], ['__search', 'بحث'], ['products', 'المنتجات'], ['__menu', 'القائمة']].filter(([t]) => t.startsWith('__') || can(t));
  return `
  <div class="sh-admin" id="sh-admin">
    <div class="sh-scrim" id="sh-scrim"></div>
    <aside class="sh-sidebar" id="sh-sidebar">
      <div class="sh-brand"><img src="/assets/fixit-logo-square.png" alt=""><div><b>FixIt</b><small>${me.owner ? 'المالك' : esc(me.name || 'موظف')}</small></div></div>
      <nav class="sh-nav" id="sh-nav" aria-label="أقسام اللوحة">${html}</nav>
      <div class="sh-side-foot"><button id="logout">${uic('out')}تسجيل خروج</button></div>
    </aside>
    <div class="sh-main">
      <header class="sh-topbar">
        <button class="sh-menu-btn" id="sh-menu" aria-label="القائمة">${uic('menu')}</button>
        <h1 class="sh-topbar-title" id="sh-title"></h1>
        <button type="button" class="sh-find" id="sh-find">${uic('search')}<span>دوّر على طلب، قطعة، عميل، أو قسم</span><kbd>Ctrl K</kbd></button>
        <div class="sh-topbar-actions">
          <div class="bell-wrap"><button type="button" class="sh-icbtn" id="sh-bell" aria-label="التنبيهات" aria-expanded="false">${uic('bell')}<i id="bell-n" hidden></i></button>
            <div class="bell-pop" id="bell-pop" hidden></div></div>
          <a class="sh-icbtn" href="/" target="_blank" rel="noopener" aria-label="افتح الموقع" title="افتح الموقع">${uic('store')}</a>
        </div>
      </header>
      <main class="sh-content"><div class="pg-head" id="pg-head" hidden></div><div id="tab-content"></div></main>
    </div>
    <nav class="sh-dock" aria-label="تنقّل سريع">${mob.map(([t, l]) => `<button type="button" data-dock="${t}">${uic(t === '__search' ? 'search' : t === '__menu' ? 'menu' : t)}<span>${l}</span></button>`).join('')}</nav>
  </div>`;
}
function uiBind() {
  const root = document.getElementById('sh-admin');
  root.querySelectorAll('.sh-nav-group').forEach((b) => b.addEventListener('click', () => {
    const s = b.closest('.sh-group'), shut = s.classList.toggle('shut');
    b.setAttribute('aria-expanded', String(!shut));
    const m = uiGet('adm_groups', {}); m[s.dataset.group] = shut; uiSet('adm_groups', m);
  }));
  root.querySelectorAll('[data-dock]').forEach((b) => b.addEventListener('click', () => {
    const t = b.dataset.dock;
    if (t === '__search') openFinder(); else if (t === '__menu') root.classList.toggle('nav-open'); else goTab(t);
  }));
  document.getElementById('sh-find').addEventListener('click', () => openFinder());
  const bell = document.getElementById('sh-bell'), pop = document.getElementById('bell-pop');
  const close = () => { pop.hidden = true; bell.setAttribute('aria-expanded', 'false'); };
  pop.innerHTML = '<div class="bell-h">محتاج منك دلوقتي</div><div id="bell-list"></div><div class="bell-push" id="bell-push"></div>';
  bell.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!pop.hidden) return close();
    const list = adminTodo(), box = document.getElementById('bell-list');
    box.innerHTML = todoHtml(list) || '<p class="bell-empty">مفيش حاجة مستنياك دلوقتي.</p>';
    bindTodo(box, list, close);
    pop.hidden = false; bell.setAttribute('aria-expanded', 'true');
  });
  if (!uiBind.once) {
    uiBind.once = true;
    document.addEventListener('click', (e) => { const p = document.getElementById('bell-pop'); if (p && !p.hidden && !e.target.closest('.bell-wrap')) { p.hidden = true; document.getElementById('sh-bell').setAttribute('aria-expanded', 'false'); } });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && (e.key || '').toLowerCase() === 'k' && document.getElementById('sh-admin')) { e.preventDefault(); openFinder(); }
      if (e.key === 'Escape') { const p = document.getElementById('bell-pop'); if (p && !p.hidden) document.getElementById('sh-bell').click(); }
    });
    setInterval(uiBellCount, 15000);
  }
  uiBellCount();
}
function uiBellCount() {
  const el = document.getElementById('bell-n'); if (!el) return;
  const n = adminTodo().reduce((s, x) => s + x.n, 0);
  el.hidden = !n; el.textContent = n > 99 ? '99+' : n;
}
function uiTabChanged(tab) {
  pgTab = tab; pageHead(tab); setDirty = false; window.scrollTo(0, 0);
  document.querySelectorAll('[data-dock]').forEach((b) => b.classList.toggle('on', b.dataset.dock === tab));
  const it = container.querySelector('.sh-nav-item.active');
  if (it) { const g = it.closest('.sh-group'); if (g) g.classList.remove('shut'); it.scrollIntoView({ block: 'nearest' }); }
  window.scrollTo(0, 0);
}

/* ==================== 🔎 البحث السريع (Ctrl+K) ==================== */
let finderData = { products: null, customers: null };
function openFinder(q0 = '') {
  if (document.getElementById('finder')) return;
  const back = document.activeElement;
  const wrap = document.createElement('div');
  wrap.id = 'finder'; wrap.className = 'finder';
  wrap.innerHTML = `<div class="finder-box" role="dialog" aria-modal="true" aria-label="بحث سريع">
    <div class="finder-in">${uic('search')}<input id="finder-q" placeholder="رقم طلب، اسم عميل، موبايل، قطعة، OEM، أو اسم قسم" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="finder-list"><button type="button" class="finder-x">إغلاق</button></div>
    <div class="finder-list" id="finder-list" role="listbox"></div></div>`;
  document.body.appendChild(wrap);
  const inp = wrap.querySelector('#finder-q'), listEl = wrap.querySelector('#finder-list');
  let rows = [], at = 0;
  const close = () => { wrap.remove(); try { back && back.focus && back.focus(); } catch {} };
  const run = (r) => { close(); r.go(); };
  const acts = [
    can('products') && { ic: 'plus', t: 'إضافة منتج جديد', k: 'اضافه منتج قطعه جديده', go: () => { goTab('products'); setTimeout(() => openModal(null), 300); } },
    { ic: 'store', t: 'افتح الموقع', k: 'عرض المتجر الموقع', go: () => window.open('/', '_blank', 'noopener') },
  ].filter(Boolean);
  const draw = () => {
    const q = uiNorm(inp.value).trim(), words = q.split(/\s+/).filter(Boolean);
    const hit = (hay) => { const h = uiNorm(hay); return words.every((w) => h.includes(w)); };
    const groups = [];
    const tabs = NAV.filter((n) => n.tab && can(n.tab)).filter((n) => !q || hit([n.label, n.hint, n.k].join(' '))).map((n) => ({ ic: n.tab, t: n.label, s: n.hint, go: () => goTab(n.tab) }));
    if (q) {
      const ords = (ordersCache || []).filter((o) => hit([o.number, o.customer?.name, o.customer?.phone, o.customer?.city].join(' '))).slice(0, 6)
        .map((o) => ({ ic: 'orders', t: `${o.number} · ${o.customer?.name || ''}`, s: `${money(o.total)}، ${ago(o.createdAt)}`, pill: o.status, go: () => openOrder(o.id) }));
      const prods = (finderData.products || []).filter((p) => hit([p.name, p.nameEn, p.sku, p.oem, ...(p.partNumbers || []), ...(p.models || [])].join(' '))).slice(0, 7)
        .map((p) => ({ ic: 'products', img: firstImage(p), t: p.name, s: `${money(p.price)}، ${p.stock > 0 ? 'المخزون ' + p.stock : 'خلصت'}${p.oem ? '، OEM ' + p.oem : ''}`, go: () => { products = finderData.products; openModal(p); } }));
      const custs = (finderData.customers || []).filter((c) => hit([c.name, c.phone].join(' '))).slice(0, 5)
        .map((c) => ({ ic: 'customers', t: c.name || c.phone, s: c.phone, go: () => { goTab('customers'); setTimeout(() => openCustomer(c.id), 500); } }));
      groups.push(['الطلبات', ords], ['القطع', prods], ['العملاء', custs]);
    }
    groups.push(['إجراءات', q ? acts.filter((a) => hit(a.t + ' ' + a.k)) : acts], ['الأقسام', q ? tabs.slice(0, 8) : tabs]);
    rows = groups.flatMap(([, r]) => r); at = 0;
    let i = 0;
    listEl.innerHTML = groups.filter(([, r]) => r.length).map(([g, r]) => `<div class="finder-g">${g}</div>${r.map((x) => `<button type="button" role="option" class="finder-r" data-i="${i++}">${x.img ? `<img src="${esc(x.img)}" alt="">` : uic(x.ic)}<span><b>${esc(x.t)}</b>${x.s ? `<small>${esc(x.s)}</small>` : ''}</span>${x.pill ? `<span class="status-pill st-${esc(x.pill)}">${stLabel(x.pill)}</span>` : ''}</button>`).join('')}`).join('')
      || `<p class="finder-none">مفيش نتيجة لـ «${esc(inp.value)}». جرّب رقم الموبايل أو جزء من اسم القطعة.</p>`;
    mark();
  };
  const mark = () => listEl.querySelectorAll('.finder-r').forEach((b) => { const on = Number(b.dataset.i) === at; b.classList.toggle('on', on); b.setAttribute('aria-selected', String(on)); if (on) b.scrollIntoView({ block: 'nearest' }); });
  inp.addEventListener('input', draw);
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(rows.length - 1, at + 1); mark(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(0, at - 1); mark(); }
    else if (e.key === 'Enter' && rows[at] && e.target === inp) { e.preventDefault(); run(rows[at]); }
  });
  wrap.addEventListener('click', (e) => { const r = e.target.closest('[data-i]'); if (r) run(rows[r.dataset.i]); else if (e.target === wrap || e.target.closest('.finder-x')) close(); });
  inp.value = q0; draw(); inp.focus();
  if (can('products')) api('/products?all=1', { headers: authHeaders() }).then((l) => { finderData.products = l; if (wrap.isConnected && inp.value) draw(); }).catch(() => {});
  if (!finderData.customers && can('customers')) api('/auth?action=customers', { headers: authHeaders() }).then((l) => { finderData.customers = l; if (wrap.isConnected && inp.value) draw(); }).catch(() => {});
}

/* ==================== 🏁 الرئيسية ==================== */
const DASH_R = [['today', 'النهارده'], [7, '7 أيام'], [30, '30 يوم'], [90, '90 يوم']];
let dashR = uiGet('adm_dash_r', 7);
let dashSeq = 0;

// السلسلة الزمنية للفترة + نفس الطول اللي قبلها
function dashSeries(orders, r) {
  const ok = orders.filter((o) => o.status !== 'cancelled');
  if (r === 'today') {
    const d0 = localDay(new Date()), y = new Date(); y.setDate(y.getDate() - 1); const d1 = localDay(y), now = new Date().getHours();
    const mk = (day, max) => { const a = Array(24).fill(0), n = Array(24).fill(0); ok.forEach((o) => { if (localDay(o.createdAt) !== day) return; const h = new Date(o.createdAt).getHours(); a[h] += Number(o.total) || 0; n[h]++; }); return { v: a.map((x, i) => (i > max ? null : x)), n }; };
    const c = mk(d0, now), p = mk(d1, 23);
    // مقارنة عادلة: امبارح لحد نفس الساعة
    const cut = (s) => ({ v: s.v.slice(0, now + 1), n: s.n.slice(0, now + 1) });
    const lab = (h) => (h === 0 ? '12 ص' : h < 12 ? h + ' ص' : h === 12 ? '12 ظ' : h - 12 + ' م');
    return { cur: c, prev: p, sumPrev: cut(p), labels: c.v.map((_, i) => lab(i)), vs: 'بامبارح لحد نفس الساعة', from: (() => { const t = new Date(); t.setHours(0, 0, 0, 0); return +t; })() };
  }
  const keys = Array.from({ length: r * 2 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - (r * 2 - 1 - i)); return d; });
  const map = {}; ok.forEach((o) => { const k = localDay(o.createdAt); (map[k] ||= [0, 0]); map[k][0] += Number(o.total) || 0; map[k][1]++; });
  const pick = (ds) => ({ v: ds.map((d) => (map[localDay(d)] || [0])[0]), n: ds.map((d) => (map[localDay(d)] || [0, 0])[1]) });
  const prev = pick(keys.slice(0, r)), cur = pick(keys.slice(r));
  const from = new Date(keys[r]); from.setHours(0, 0, 0, 0);
  return { cur, prev, sumPrev: prev, vs: `${r === 7 ? 'بالسبع أيام' : `بالـ ${r} يوم`} اللي قبلهم`, from: +from,
    labels: keys.slice(r).map((d) => d.toLocaleDateString('ar-EG-u-nu-latn', r === 7 ? { weekday: 'long', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short' })) };
}
const uiSum = (a) => a.reduce((x, y) => x + (y || 0), 0);
function dashDelta(a, b, dark) {
  if (!b) return a ? `<span class="dl up">جديد</span>` : '<span class="dl">من غير تغيير</span>';
  const d = Math.round((a - b) / b * 100);
  return d === 0 ? '<span class="dl">زي ما هو</span>' : `<span class="dl ${d > 0 ? 'up' : 'dn'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)}%</span>`;
}
// 📈 رسم خطي (SVG) — الزمن من اليمين للشمال زي القراية العربي
function dashChart(s) {
  const W = 720, H = 190, pt = 14, pb = 26, pl = 6, pr = 50;
  const max = Math.max(1, ...s.cur.v.map((x) => x || 0), ...s.prev.v.map((x) => x || 0));
  const step = (() => { const raw = max / 3, m = 10 ** Math.floor(Math.log10(raw)); return [1, 2, 2.5, 5, 10].map((k) => k * m).find((k) => k >= raw) || raw; })();
  const top = Math.ceil(max / step) * step, n = s.cur.v.length;
  const x = (i) => W - pr - i * ((W - pl - pr) / Math.max(1, n - 1)), y = (v) => H - pb - v / top * (H - pt - pb);
  const line = (a) => a.map((v, i) => (v == null ? '' : `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`)).join('');
  const last = s.cur.v.reduce((m, v, i) => (v == null ? m : i), 0);
  const short = (v) => (v >= 1000 ? +(v / 1000).toFixed(1) + ' ألف' : v);
  const ticks = []; for (let v = 0; v <= top + 1; v += step) ticks.push(v);
  const every = Math.max(1, Math.ceil(n / 6));
  return `<svg viewBox="0 0 ${W} ${H}" class="dc" role="img" aria-label="المبيعات في الفترة المختارة مقارنة بالفترة اللي قبلها">
    ${ticks.map((v) => `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" class="dc-g"/><text x="${W - pr + 8}" y="${y(v) + 4}" class="dc-t" direction="rtl" text-anchor="end">${short(v)}</text>`).join('')}
    ${s.labels.map((l, i) => (i % every === 0 && (n - 1 - i >= every / 2 || i === n - 1) ? `<text x="${x(i)}" y="${H - 6}" class="dc-t" text-anchor="${i === 0 ? 'start' : 'middle'}">${n === 7 ? l.split(/[،\s]/)[0] : l}</text>` : '')).join('')}
    <path d="${line(s.prev.v)}" class="dc-p"/>
    <path d="${line(s.cur.v)} L${x(last)} ${y(0)} L${x(0)} ${y(0)}Z" class="dc-a"/><path d="${line(s.cur.v)}" class="dc-l"/>
    <line class="dc-x" y1="${pt}" y2="${H - pb}" hidden/><circle class="dc-d" r="4.5" cx="${x(last)}" cy="${y(s.cur.v[last] || 0)}"/>
    <rect x="0" y="0" width="${W}" height="${H}" fill="transparent" class="dc-hit" data-n="${n}" data-pl="${pl}" data-pr="${pr}"/></svg><div class="dc-tip" hidden></div>`;
}
function bindChart(box, s) {
  const svg = box.querySelector('.dc'), tip = box.querySelector('.dc-tip'), hit = box.querySelector('.dc-hit'), vx = svg.querySelector('.dc-x'), dot = svg.querySelector('.dc-d');
  const W = 720, n = s.cur.v.length, pl = 6, pr = 50, home = [dot.getAttribute('cx'), dot.getAttribute('cy')];
  const show = (e) => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((W - pr - px) / ((W - pl - pr) / Math.max(1, n - 1)))));
    const x = W - pr - i * ((W - pl - pr) / Math.max(1, n - 1));
    vx.removeAttribute('hidden'); vx.setAttribute('x1', x); vx.setAttribute('x2', x);
    const v = s.cur.v[i];
    if (v != null) { const pts = svg.querySelector('.dc-l').getAttribute('d').split(/[ML]/).filter(Boolean).map((p) => p.split(' ')); if (pts[i]) { dot.setAttribute('cx', pts[i][0]); dot.setAttribute('cy', pts[i][1]); } }
    tip.hidden = false;
    tip.innerHTML = `<b>${esc(s.labels[i])}</b><span><i class="c"></i>${v == null ? 'لسه' : `${money(v)}، ${s.cur.n[i]} طلب`}</span><span><i class="p"></i>قبلها ${money(s.prev.v[i] || 0)}</span>`;
    const bx = box.getBoundingClientRect(), tx = r.left - bx.left + x / W * r.width;
    tip.style.left = Math.max(0, Math.min(bx.width - tip.offsetWidth, tx - tip.offsetWidth / 2)) + 'px';
  };
  const off = () => { tip.hidden = true; vx.setAttribute('hidden', ''); dot.setAttribute('cx', home[0]); dot.setAttribute('cy', home[1]); };
  hit.addEventListener('pointermove', show); hit.addEventListener('pointerdown', show); hit.addEventListener('pointerleave', off);
}
// 🎯 عداد هدف الشهر — زي عداد السرعة: الإبرة = النسبة، والعلامة = المفروض تكون فين النهارده
function goalGauge(G) {
  const cx = 110, cy = 108, R = 84, A0 = 210, SW = 240;
  const pt = (f, r) => { const a = (A0 - f * SW) * Math.PI / 180; return [(cx + r * Math.cos(a)).toFixed(1), (cy - r * Math.sin(a)).toFixed(1)]; };
  const arc = (f0, f1, r) => { const [a, b] = pt(f0, r), [c, d] = pt(f1, r); return `M${a} ${b}A${r} ${r} 0 ${(f1 - f0) * SW > 180 ? 1 : 0} 1 ${c} ${d}`; };
  const f = Math.min(1, (G.pct || 0) / 100);
  const now = new Date(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate(), due = now.getDate() / dim;
  const ticks = Array.from({ length: 11 }, (_, i) => { const [a, b] = pt(i / 10, R - 10), [c, d] = pt(i / 10, R - (i % 5 ? 15 : 20)); return `<line x1="${a}" y1="${b}" x2="${c}" y2="${d}" class="gg-k${i % 5 ? '' : ' m'}"/>`; }).join('');
  const [n1, n2] = pt(f, R - 24), [d1, d2] = pt(due, R + 9), [e1, e2] = pt(due, R - 6);
  return `<svg viewBox="0 0 220 168" class="gg" role="img" aria-label="وصلت ${G.pct}% من هدف الشهر"><path d="${arc(0, 1, R)}" class="gg-b"/>${f > 0.004 ? `<path d="${arc(0, f, R)}" class="gg-f"/>` : ''}${ticks}
    <line x1="${d1}" y1="${d2}" x2="${e1}" y2="${e2}" class="gg-due"/><line x1="${cx}" y1="${cy}" x2="${n1}" y2="${n2}" class="gg-n"/><circle cx="${cx}" cy="${cy}" r="6" class="gg-c"/>
    <text x="${cx}" y="150" text-anchor="middle" class="gg-v">${G.pct}%</text></svg>`;
}
async function drawGoal() {
  const el = document.getElementById('dash-goal'); if (!el) return;
  let G;
  try { G = (await api('/insights', { headers: authHeaders() })).goal; } catch { el.remove(); return; }
  if (!document.body.contains(el)) return;
  el.onclick = null; el.classList.remove('can-edit');
  const form = (v) => `<form class="gg-form"><label for="gg-t">هدف مبيعات الشهر بالجنيه</label><div><input id="gg-t" type="number" min="0" step="1000" inputmode="numeric" value="${v || ''}" placeholder="300000"><button class="btn btn-sm">احفظ الهدف</button></div></form>`;
  const bind = () => el.querySelector('.gg-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try { await api('/settings', { method: 'PUT', headers: authHeaders(), body: JSON.stringify({ monthGoal: Number(document.getElementById('gg-t').value) || 0 }) }); toast('اتحفظ الهدف'); drawGoal(); }
    catch (er) { toast('⚠️ ' + er.message); }
  });
  if (!G || !G.target) {
    el.innerHTML = `<h2>هدف الشهر</h2>${ME.owner ? `<p>حط رقم للشهر، والعداد هيوريك ماشي بالسرعة الصح ولا لأ.</p>${form()}` : '<p>المالك لسه ماحددش هدف للشهر.</p>'}`;
    return bind();
  }
  const edit = () => { if (el.querySelector('.gg-form')) return; el.innerHTML = `<h2>هدف الشهر</h2>${form(G.target)}`; bind(); document.getElementById('gg-t').focus(); };
  const on = G.pace >= G.target;
  el.innerHTML = `<h2>هدف الشهر</h2>${goalGauge(G)}
    <p class="gg-s"><b>${money(G.revenue)}</b> من ${money(G.target)}</p>
    <p class="gg-m">${G.pct >= 100 ? 'وصلت للهدف. اللي جاي كله زيادة.' : on ? `ماشي صح. لو كملت كده هتقفل على ${money(G.pace)}.` : `محتاج ${money(G.perDayNeeded)} في اليوم في الـ ${G.daysLeft} يوم اللي فاضلين.`}</p>
    ${ME.owner ? '<button type="button" class="gg-e">غيّر الهدف</button>' : ''}`;
  // الضغط على أي حتة في كارت الهدف بيفتح تعديله في مكانه
  if (ME.owner) { el.classList.add('can-edit'); el.onclick = edit; }
}

async function loadDashboard() {
  const box = document.getElementById('tab-content'), seq = ++dashSeq;
  if (!box.querySelector('.ds-hi')) box.innerHTML = '<div class="dash"><div class="sk" style="height:330px"></div><div class="sk" style="height:96px"></div><div class="sk" style="height:240px"></div></div>';
  let orders, prods, customers;
  try {
    [orders, prods, customers] = await Promise.all([
      can('orders') ? api('/orders', { headers: authHeaders() }) : [],
      api('/products?all=1', { headers: authHeaders() }),
      can('customers') ? api('/auth?action=customers', { headers: authHeaders() }).catch(() => []) : [],
    ]);
  } catch (e) { box.innerHTML = `<div class="note">مقدرناش نجيب البيانات: ${esc(e.message)}</div>`; return; }
  if (seq !== dashSeq || !box.isConnected) return;
  ordersCache = orders; finderData.products = prods; uiBellCount();
  setNavBadge('orders', orders.filter((o) => o.status === 'new').length);
  drawDash(box, orders, prods, customers);
}
function drawDash(box, orders, prods, customers) {
  const r = DASH_R.some(([k]) => k === dashR) ? dashR : 7;
  const s = dashSeries(orders, r), seeO = can('orders');
  const cur = uiSum(s.cur.v), prev = uiSum(s.sumPrev.v), nC = uiSum(s.cur.n), nP = uiSum(s.sumPrev.n);
  const h = new Date().getHours(), hi = h >= 4 && h < 12 ? 'صباح الخير' : 'مساء الخير';
  const active = orders.filter((o) => o.status !== 'cancelled');
  // عملاء رجعوا: من اللي طلبوا في الفترة، كام واحد كان ليه طلب قبلها
  const who = (o) => o.userId || o.customer?.phone || o.id, first = {};
  active.forEach((o) => { const k = who(o), t = Date.parse(o.createdAt); if (!first[k] || t < first[k]) first[k] = t; });
  const inR = [...new Set(active.filter((o) => Date.parse(o.createdAt) >= s.from).map(who))];
  const back = inR.length ? Math.round(inR.filter((k) => first[k] < s.from).length / inR.length * 100) : 0;
  const todo = adminTodo();
  const flow = [['new', 'مستني تأكيد'], ['confirmed', 'بيتجهّز'], ['shipped', 'في الطريق']].map(([k, l]) => { const a = orders.filter((o) => o.status === k); return [k, l, a.length, a.reduce((x, o) => x + (Number(o.total) || 0), 0)]; });
  const top = [...prods].filter((p) => p.sold > 0).sort((a, b) => b.sold - a.sold).slice(0, 5);
  const low = prods.filter((p) => p.stock <= 2 && p.sold > 0).sort((a, b) => a.stock - b.stock || b.sold - a.sold).slice(0, 5);
  const out = prods.filter((p) => p.stock <= 0).length;
  const prodRow = (p, end) => `<button type="button" class="ls-row" data-prod="${esc(p.id)}">${firstImage(p) ? `<img src="${esc(imgSized(firstImage(p), 96))}" alt="" loading="lazy">` : `<span class="ls-noimg">${uic('photos')}</span>`}<span><b>${esc(p.name)}</b><small>${money(p.price)}</small></span>${end}</button>`;
  box.innerHTML = `<div class="dash">
    <div class="ds-hi"><div><h2>${hi}${ME.name && !ME.owner ? ' يا ' + esc(ME.name.split(' ')[0]) : ''}</h2><p>${new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      ${can('products') ? `<button type="button" class="btn" id="ds-add">${uic('plus')}إضافة منتج</button>` : ''}</div>
    ${seeO ? `<section class="cluster"><div class="cl-main">
        <div class="cl-top"><div><h2>المبيعات</h2><p class="cl-v">${money(cur)}</p><p class="cl-d">${dashDelta(cur, prev)} <span>مقارنة ${s.vs} (${money(prev)})</span></p></div>
          <div class="seg" role="group" aria-label="الفترة">${DASH_R.map(([k, l]) => `<button type="button" data-r="${k}" class="${k === r ? 'on' : ''}" aria-pressed="${k === r}">${l}</button>`).join('')}</div></div>
        <div class="cl-chart" id="dash-chart">${dashChart(s)}</div>
        <div class="cl-leg"><span><i class="c"></i>الفترة دي</span><span><i class="p"></i>الفترة اللي قبلها</span></div></div>
      ${can('analytics') ? '<aside class="cl-goal" id="dash-goal"><h2>هدف الشهر</h2></aside>' : ''}</section>
    <section class="tiles" id="dash-tiles">
      <div><small>الطلبات</small><b>${nC}</b>${dashDelta(nC, nP)}</div>
      <div><small>متوسط الطلب</small><b>${money(nC ? Math.round(cur / nC) : 0)}</b>${dashDelta(nC ? cur / nC : 0, nP ? prev / nP : 0)}</div>
      <div><small>عملاء رجعوا اشتروا</small><b>${back}%</b><span class="dl">من ${inR.length} عميل في الفترة</span></div>
      <div data-tr="sessions" ${can('analytics') ? '' : 'hidden'}><small>زيارات الموقع</small><b>…</b></div>
      <div data-tr="conversion" ${can('analytics') ? '' : 'hidden'}><small>زيارة بتتحوّل لطلب</small><b>…</b></div>
    </section>` : ''}
    <div class="ds-2"><div class="ds-col">
      <section class="panel o1"><h3>محتاج منك دلوقتي</h3><div class="td-list" id="dash-todo">${todoHtml(todo) || '<p class="empty-l">مفيش حاجة مستنياك. كل الطلبات متابَعة.</p>'}</div></section>
      <section class="panel o3"><h3>الأكتر مبيعًا</h3><div class="ls">${top.map((p) => prodRow(p, `<em>${p.sold} اتباع</em>`)).join('') || '<p class="empty-l">لسه مفيش مبيعات كفاية.</p>'}</div></section></div>
      <div class="ds-col"><section class="panel o2"><h3>الطلبات المفتوحة</h3>${seeO ? `<div class="flow">${flow.map(([k, l, n, v]) => `<button type="button" data-flow="${k}"><small>${l}</small><b>${n}</b><span>${money(v)}</span></button>`).join('')}</div>` : ''}
        <h3 class="mt">أحدث الطلبات</h3><div class="ls">${orders.slice().sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 5).map((o) => `<div class="ls-row order-row" role="button" tabindex="0" data-open-order="${esc(o.id)}"><span><b>${esc(o.customer?.name || '')}</b><small>${esc(o.number)}، ${ago(o.createdAt)}</small></span><b class="ls-m">${money(o.total)}</b><span class="status-pill st-${esc(o.status)}">${stLabel(o.status)}</span></div>`).join('') || '<p class="empty-l">أول طلب هيظهر هنا.</p>'}</div></section>
      <section class="panel o4"><h3>بتتباع وقربت تخلص ${out ? `<button type="button" class="h-link" id="ds-out">${out} قطعة خلصت خالص</button>` : ''}</h3><div class="ls">${low.map((p) => prodRow(p, `<em class="${p.stock <= 0 ? 'z' : 'w'}">${p.stock <= 0 ? 'خلصت' : 'باقي ' + p.stock}</em>`)).join('') || '<p class="empty-l">مخزون القطع اللي بتتباع كويس.</p>'}</div></section></div>
    </div>
    <p class="ds-foot">من أول ما الموقع بدأ: <b>${money(active.reduce((x, o) => x + (Number(o.total) || 0), 0))}</b> مبيعات، <b>${orders.length}</b> طلب، <b>${customers.length}</b> عميل مسجّل، <b>${prods.length}</b> منتج.</p>
  </div>`;
  bindTodo(document.getElementById('dash-todo'), todo);
  bindOrderRows(box);
  box.querySelectorAll('.order-row[tabindex]').forEach((x) => x.addEventListener('keydown', (e) => { if (e.key === 'Enter') x.click(); }));
  box.querySelectorAll('[data-flow]').forEach((b) => b.addEventListener('click', () => goOrders(b.dataset.flow)));
  box.querySelectorAll('[data-prod]').forEach((b) => b.addEventListener('click', () => { products = prods; openModal(prods.find((p) => String(p.id) === b.dataset.prod)); }));
  document.getElementById('ds-add')?.addEventListener('click', () => { products = prods; openModal(null); });
  document.getElementById('ds-out')?.addEventListener('click', () => { const f = uiGet('prod_filters', {}); uiSet('prod_filters', { ...f, cond: '', br: '', cat: '', min: '', max: '', q: [], st: 'out' }); goTab('products'); });
  if (!seeO) return;
  bindChart(document.getElementById('dash-chart'), s);
  box.querySelectorAll('[data-r]').forEach((b) => b.addEventListener('click', () => { dashR = b.dataset.r === 'today' ? 'today' : Number(b.dataset.r); uiSet('adm_dash_r', dashR); drawDash(box, orders, prods, customers); }));
  if (can('analytics')) {
    drawGoal();
    const mine = r;
    api('/track?days=' + (r === 'today' ? 1 : r), { headers: authHeaders() }).then((tr) => {
      if (mine !== (DASH_R.some(([k]) => k === dashR) ? dashR : 7)) return;
      const put = (k, f) => { const el = document.querySelector(`[data-tr="${k}"]`); if (el) { el.querySelector('b').textContent = f(tr.totals[k] || 0); el.insertAdjacentHTML('beforeend', dashDelta(tr.totals[k] || 0, tr.prev ? tr.prev[k] || 0 : 0)); } };
      put('sessions', nf); put('conversion', (v) => v + '%');
    }).catch(() => document.querySelectorAll('[data-tr]').forEach((x) => x.remove()));
  }
}

/* ==================== 📦 شرايح الحالة فوق جدول الطلبات ==================== */
function mountOrderChips() {
  const sel = document.getElementById('orders-status'); if (!sel || document.getElementById('ord-chips')) return;
  const bar = document.createElement('div'); bar.id = 'ord-chips'; bar.className = 'ord-chips'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'حالة الطلب');
  const strip = (t) => t.replace(/^[^\u0621-\u064A]+/, '');
  bar.innerHTML = [...sel.options].map((o) => { const m = strip(o.textContent).match(/^(.*?)(?:\s*\((\d+)\))?$/); return `<button type="button" data-v="${esc(o.value)}">${esc(m[1])}${m[2] ? ` <b>${m[2]}</b>` : ''}</button>`; }).join('');
  const sync = () => bar.querySelectorAll('button').forEach((b) => { const on = b.dataset.v === sel.value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sel.value = b.dataset.v; sel.dispatchEvent(new Event('change')); });
  sel.addEventListener('change', sync); sel.hidden = true;
  document.querySelector('#orders-tbody').closest('.table-wrap').before(bar); sync();
}

// 🎛️ على الموبايل فلاتر المنتجات مقفولة لحد ما تدوس عليها
function mountFilterToggle() {
  const bar = document.querySelector('.pf-bar'); if (!bar || document.getElementById('pf-toggle')) return;
  const b = document.createElement('button'); b.type = 'button'; b.id = 'pf-toggle'; b.className = 'btn btn-outline btn-sm pf-toggle'; b.setAttribute('aria-expanded', 'false'); b.textContent = 'الفلاتر والترتيب';
  b.addEventListener('click', () => { const o = bar.classList.toggle('open'); b.setAttribute('aria-expanded', String(o)); b.textContent = o ? 'اقفل الفلاتر' : 'الفلاتر والترتيب'; });
  bar.before(b);
}

/* ==================== 🔎 مركز الـ SEO ==================== */
const SEO_ORIGIN = 'https://www.fixitauto.parts';
// درجة كل قطعة من 100 — على اللي بيفرق فعلاً في الظهور والضغط من جوجل
const SEO_RULES = [
  ['img', 'صورة', 30, (p) => Boolean(firstImage(p))],
  ['desc', 'وصف كفاية', 20, (p) => String(p.description || '').trim().length >= 80],
  ['oem', 'رقم OEM', 15, (p) => Boolean(p.oem || (p.partNumbers || []).length)],
  ['model', 'موديل العربية', 15, (p) => (p.models || []).length > 0 || /\b[efgr]\d{2}\b/i.test(p.name || '')],
  ['price', 'سعر', 10, (p) => Number(p.price) > 0],
  ['en', 'اسم إنجليزي', 10, (p) => String(p.nameEn || '').trim().length > 2],
];
let seoState = { rule: '', shown: 30, tab: 'parts' };
const seoScore = (p) => SEO_RULES.reduce((s, [, , w, f]) => s + (f(p) ? w : 0), 0);
const seoMiss = (p) => SEO_RULES.filter(([, , , f]) => !f(p));

async function loadSeo() {
  const box = document.getElementById('tab-content');
  box.innerHTML = '<div class="dash"><div class="sk" style="height:180px"></div><div class="sk" style="height:320px"></div></div>';
  let all, acc;
  try {
    [all, acc] = await Promise.all([api('/products?all=1', { headers: authHeaders() }), api('/accessories?all=1', { headers: authHeaders() }).then((d) => d.products).catch(() => [])]);
  } catch (e) { box.innerHTML = `<div class="note">مقدرناش نجيب المنتجات: ${esc(e.message)}</div>`; return; }
  products = all;
  drawSeo(box, all.filter((p) => p.stock > 0), acc.filter((a) => a.active !== false && !a.hiddenNow));
}
function drawSeo(box, list, acc) {
  const avg = list.length ? Math.round(list.reduce((s, p) => s + seoScore(p), 0) / list.length) : 0;
  const noPrice = acc.filter((a) => !(Number(a.price) > 0));
  const cnt = SEO_RULES.map(([k, l, w, f]) => [k, l, list.filter((p) => !f(p)).length, w]);
  const rows = list.filter((p) => seoMiss(p).length && (!seoState.rule || !SEO_RULES.find(([k]) => k === seoState.rule)[3](p)))
    .sort((a, b) => (b.views || 0) - (a.views || 0) || seoScore(a) - seoScore(b));
  box.innerHTML = `<div class="dash">
    <section class="panel seo-top">
      <div class="seo-score"><b>${avg}</b><span>من 100</span></div>
      <div><h2>جاهزية ${list.length} قطعة لجوجل</h2><p>الدرجة محسوبة من بيانات القطع المتوفرة: الصورة والوصف ورقم القطعة والموديل والسعر والاسم الإنجليزي. مش ترتيبك الفعلي في جوجل؛ ده بتشوفه في Search Console.</p>
        <div class="seo-links"><a class="btn btn-sm btn-outline" href="https://search.google.com/search-console?resource_id=${encodeURIComponent('sc-domain:fixitauto.parts')}" target="_blank" rel="noopener">Search Console</a><a class="btn btn-sm btn-outline" href="https://pagespeed.web.dev/analysis?url=${encodeURIComponent(SEO_ORIGIN + '/')}" target="_blank" rel="noopener">سرعة الموقع</a><a class="btn btn-sm btn-outline" href="/sitemap.xml" target="_blank" rel="noopener">خريطة الموقع</a></div></div>
    </section>
    <section class="panel"><h3>فحص الموقع <button type="button" class="btn btn-sm" id="seo-run">افحص دلوقتي</button></h3><div class="seo-checks" id="seo-checks"><p class="empty-l">بيتأكد إن جوجل يقدر يدخل ويقرا الموقع: ملف robots، خريطة الموقع، والعناوين والبيانات المنظمة في الصفحات.</p></div></section>
    <div class="seg light" role="group" aria-label="نوع القطع"><button type="button" data-seo-tab="parts" class="${seoState.tab === 'parts' ? 'on' : ''}">قطع الغيار (${rows.length})</button><button type="button" data-seo-tab="acc" class="${seoState.tab === 'acc' ? 'on' : ''}">اكسسوارات من غير سعر (${noPrice.length})</button></div>
    ${seoState.tab === 'parts' ? `<section class="panel"><h3>قطع محتاجة تكملة</h3>
      <div class="ord-chips">${[['', 'الكل', list.filter((p) => seoMiss(p).length).length], ...cnt.map(([k, l, n]) => [k, 'ناقص ' + l, n])].filter((x) => !x[0] || x[2]).map(([k, l, n]) => `<button type="button" data-rule="${k}" class="${seoState.rule === k ? 'on' : ''}">${l} <b>${n}</b></button>`).join('')}</div>
      <div class="seo-list">${rows.slice(0, seoState.shown).map((p) => { const m = seoMiss(p), ai = m.some(([k]) => k === 'desc' || k === 'en'); return `<article class="seo-row" data-seo="${esc(p.id)}">
        <span class="seo-s ${seoScore(p) >= 80 ? 'g' : seoScore(p) >= 55 ? 'w' : 'z'}">${seoScore(p)}</span>
        <div class="seo-i"><b>${esc(p.name)}</b><small>ناقص: ${m.map(([, l]) => l).join('، ')}</small></div>
        <div class="seo-a">${ai ? '<button type="button" class="btn btn-sm" data-ai>اكتب الناقص</button>' : ''}<button type="button" class="btn btn-sm btn-outline" data-prev>شكلها في جوجل</button><button type="button" class="btn btn-sm btn-outline" data-edit>تعديل</button></div><div class="seo-x"></div></article>`; }).join('') || '<p class="empty-l">كل القطع في الفلتر ده مكتملة.</p>'}</div>
      ${rows.length > seoState.shown ? `<button type="button" class="btn btn-outline" id="seo-more">اعرض ${Math.min(30, rows.length - seoState.shown)} كمان</button>` : ''}</section>`
    : `<section class="panel"><h3>سعّر الاكسسوارات</h3><p class="empty-l">القطعة اللي من غير سعر العميل ميقدرش يطلبها من الموقع، وجوجل مابيعرضش سعرها. اكتب السعر واضغط Enter — بيتحفظ وينقلك للي بعدها.</p>
      <div class="seo-list">${noPrice.slice(0, seoState.shown).map((a) => `<label class="seo-row acc-p" data-acc="${esc(a.id)}">${(a.imagePrinted || a.imageInPlace) ? `<img src="${esc(a.imagePrinted || a.imageInPlace)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : `<span class="ls-noimg">${uic('photos')}</span>`}<span class="seo-i"><b>${esc(a.name)}</b><small>${esc([a.carMake, (a.chassis || []).join('، ')].filter(Boolean).join(' '))}</small></span><input type="number" min="0" inputmode="numeric" placeholder="السعر" aria-label="سعر ${esc(a.name)}"></label>`).join('') || '<p class="empty-l">كل الاكسسوارات ليها سعر.</p>'}</div>
      ${noPrice.length > seoState.shown ? `<button type="button" class="btn btn-outline" id="seo-more">اعرض ${Math.min(30, noPrice.length - seoState.shown)} كمان</button>` : ''}</section>`}
  </div>`;
  const again = () => drawSeo(box, list, acc);
  box.querySelectorAll('[data-rule]').forEach((b) => b.addEventListener('click', () => { seoState.rule = b.dataset.rule; seoState.shown = 30; again(); }));
  box.querySelectorAll('[data-seo-tab]').forEach((b) => b.addEventListener('click', () => { seoState.tab = b.dataset.seoTab; seoState.shown = 30; again(); }));
  document.getElementById('seo-more')?.addEventListener('click', () => { const y = window.scrollY; seoState.shown += 30; again(); window.scrollTo(0, y); });
  document.getElementById('seo-run').addEventListener('click', (e) => runSeoChecks(e.currentTarget, list, acc));
  box.querySelectorAll('[data-seo]').forEach((row) => {
    const p = list.find((x) => String(x.id) === row.dataset.seo), x = row.querySelector('.seo-x');
    row.querySelector('[data-edit]').addEventListener('click', () => openModal(p));
    row.querySelector('[data-prev]').addEventListener('click', async (e) => {
      if (x.dataset.k === 'prev') { x.innerHTML = ''; x.dataset.k = ''; return; }
      x.dataset.k = 'prev'; x.innerHTML = '<p class="empty-l">بنقرا الصفحة زي جوجل…</p>';
      try {
        const d = new DOMParser().parseFromString(await (await fetch('/p/' + encodeURIComponent(p.id))).text(), 'text/html');
        const t = d.title, m = d.querySelector('meta[name=description]')?.content || '';
        x.innerHTML = `<div class="gprev"><small dir="ltr">www.fixitauto.parts › p › ${esc(p.id)}</small><b>${esc(t.length > 62 ? t.slice(0, 60) + '…' : t)}</b><p>${esc(m.length > 158 ? m.slice(0, 156) + '…' : m)}</p></div><small class="empty-l">شكل تقريبي. جوجل ممكن يغيّر العنوان أو الوصف حسب بحث العميل.</small>`;
      } catch { x.innerHTML = '<p class="empty-l">الصفحة ماتفتحتش. جرّب تاني.</p>'; }
    });
    row.querySelector('[data-ai]')?.addEventListener('click', async (e) => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'بيكتب…';
      try {
        const r = await api('/describe', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ name: p.name, brand: p.brand, models: p.models, category: p.category, condition: p.condition }) });
        const needD = String(p.description || '').trim().length < 80;
        x.dataset.k = 'ai';
        x.innerHTML = `<div class="seo-ai"><label>الاسم الإنجليزي<input dir="ltr" data-f="nameEn" value="${esc(p.nameEn || r.nameEn)}"></label><label>الوصف${needD ? '' : ' (وصفك الحالي زي ما هو)'}<textarea rows="3" data-f="description">${esc(needD ? r.description : p.description)}</textarea></label><label>الوصف بالإنجليزي<textarea rows="3" dir="ltr" data-f="descriptionEn">${esc(p.descriptionEn || r.descriptionEn)}</textarea></label><div><button type="button" class="btn btn-sm btn-green" data-ok>احفظ</button> <small>راجع الكلام قبل الحفظ — الذكاء الاصطناعي ممكن يغلط.</small></div></div>`;
        x.querySelector('[data-ok]').addEventListener('click', async () => {
          const body = { id: p.id }; x.querySelectorAll('[data-f]').forEach((i) => { body[i.dataset.f] = i.value.trim(); });
          try { await api('/products', { method: 'PUT', headers: authHeaders(), body: JSON.stringify(body) }); Object.assign(p, body); toast('اتحفظ'); const y = window.scrollY; again(); window.scrollTo(0, y); } catch (er) { toast('⚠️ ' + er.message); }
        });
      } catch (er) { toast('⚠️ ' + er.message); }
      b.disabled = false; b.textContent = 'اكتب الناقص';
    });
  });
  const inputs = [...box.querySelectorAll('.acc-p input')];
  inputs.forEach((inp, i) => {
    const save = async () => {
      const v = Math.round(Number(inp.value)); if (!(v > 0) || inp.dataset.saved === String(v)) return;
      const row = inp.closest('.acc-p'), a = acc.find((z) => z.id === row.dataset.acc);
      inp.dataset.saved = String(v); row.classList.add('busy');
      try { await seoAccSave({ id: a.id, price: v }); a.price = v; row.classList.add('ok'); }
      catch (e) { inp.dataset.saved = ''; toast('⚠️ ' + e.message); }
      row.classList.remove('busy');
    };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); if (inputs[i + 1]) inputs[i + 1].focus(); else inp.blur(); } });
    inp.addEventListener('blur', save);
  });
}
// الحفظ واحد ورا التاني — كل القطع في ملف واحد، ولو اتبعتوا مع بعض حفظ بيمسح التاني
let seoSaveQ = Promise.resolve();
function seoAccSave(body) {
  const p = seoSaveQ.then(() => api('/accessories', { method: 'PUT', headers: authHeaders(), body: JSON.stringify(body) }));
  seoSaveQ = p.catch(() => {});
  return p;
}
async function runSeoChecks(btn, list, acc) {
  const out = document.getElementById('seo-checks'); btn.disabled = true; btn.textContent = 'بيفحص…';
  const res = []; const add = (ok, t, why) => { res.push([ok, t, why]); out.innerHTML = res.map(([o, a, b]) => `<div class="sc ${o ? 'g' : 'z'}">${uic(o ? 'ok' : 'bad')}<span><b>${a}</b>${b ? `<small>${b}</small>` : ''}</span></div>`).join(''); };
  const txt = async (u) => { const r = await fetch(u, { cache: 'no-store' }); return { s: r.status, t: await r.text() }; };
  try {
    const rb = await txt('/robots.txt');
    add(/Allow: \/api\/products/.test(rb.t), 'جوجل يقدر يشوف المنتجات', 'ملف robots.txt بيسمح بقراءة بيانات المتجر.');
    const sm = await txt('/sitemap.xml'), locs = (sm.t.match(/<loc>/g) || []).length;
    add(sm.s === 200 && locs > 20, `خريطة الموقع فيها ${locs} صفحة`, sm.t.includes('<loc>https://fixitauto.parts') ? 'فيها روابط من غير www.' : 'كل الروابط على العنوان الرسمي www.');
    const page = async (name, u, prod) => {
      const r = await txt(u), d = new DOMParser().parseFromString(r.t, 'text/html');
      const c = d.querySelector('link[rel=canonical]')?.href || '', ld = [...d.querySelectorAll('script[type="application/ld+json"]')].map((x) => x.textContent).join('');
      const bad = [r.status, r.s !== 200 && 'الصفحة رجعت كود ' + r.s, !c.startsWith(SEO_ORIGIN) && 'العنوان الرسمي مش مظبوط', !d.querySelector('meta[name=description]') && 'مفيش وصف', !d.querySelector('h1') && 'مفيش عنوان رئيسي', prod && !/"Product"/.test(ld) && 'مفيش بيانات منتج'].slice(1).filter(Boolean);
      add(!bad.length, name, bad.join('، ') || esc(d.title));
    };
    await page('الصفحة الرئيسية', '/');
    await page('صفحة قطع BMW', '/bmw');
    const p = list.find((x) => Number(x.price) > 0); if (p) await page('صفحة منتج', '/p/' + encodeURIComponent(p.id), true);
    const a = acc.find((x) => (x.imagePrinted || x.imageInPlace)); if (a) await page('صفحة اكسسوار', '/accessories/' + encodeURIComponent(a.id));
    const nf4 = await txt('/p/seo-check-none'); add(nf4.s === 404, 'الصفحات المحذوفة بترجع 404', nf4.s === 404 ? 'جوجل بيشيلها من النتايج لوحده.' : 'رجعت كود ' + nf4.s);
  } catch (e) { add(false, 'الفحص وقف', esc(e.message)); }
  btn.disabled = false; btn.textContent = 'افحص تاني';
}
