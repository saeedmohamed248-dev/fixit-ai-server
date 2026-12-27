// 🚗 صفحات الدليل المتفصّلة على عربية العميل: بيختار عربيته → حكم مخصوص ليه + إعلان قطع بتركب عليها
// بيشتغل على أي مقال فيه <div data-guide-car>: قيمته "nbt" = حكم الشاشة (دليل CarPlay)، غير كده = وضع المقالات العادية
// (guide.js بيحط الشريط والإعلان في كل المقالات لوحده). الإعلان بيظهر في كل <div data-guide-ad></div>.
// العربية بتتحفظ في نفس مكان «عربيتي» (localStorage: garage) فالموقع كله بيستفيد منها.
(function () {
  const AD_SECONDS = 3;   // ⏱️ كل كام ثانية القطعة تتغير
  const AD_MAX = 12;      // أقصى عدد قطع في اللفّة
  const root = document.querySelector('[data-guide-car]');
  if (!root) return;
  const NBT = root.dataset.guideCar === 'nbt';
  const json = (k, d) => { try { return JSON.parse(root.dataset[k]) || d; } catch { return d; } };
  const KW = json('kw', []).map((x) => String(x).toLowerCase()), CARS_IN = json('cars', []), CAR_GUIDES = json('guides', {});
  const rest = document.querySelector('[data-guide-rest]');
  const ads = [...document.querySelectorAll('[data-guide-ad]')];
  const ev = (name, x) => { try { trackEvent(name, x || {}); } catch {} };

  const css = document.createElement('style');
  css.textContent = `
  .gc{background:var(--dark,#0b1030);color:#fff;border-radius:18px;padding:20px 18px;margin:16px 0}
  .gc h2{color:#fff;font-size:21px;margin:0 0 4px!important;line-height:1.5}.gc p{color:#c3c9e0;font-size:14px;margin:0 0 12px;line-height:1.7}
  .gc-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px}.gc-bar p{margin:0;color:#fff;font-size:15px;flex:1 1 180px}.gc .gc-go{background:#fff;color:#0b1030;font-weight:700}
  .gc-tabs{display:flex;gap:8px;margin-bottom:10px}
  .gc button{font:inherit;color:#fff;background:#1b2350;border:1.5px solid transparent;border-radius:12px;cursor:pointer;min-height:46px;padding:6px 12px}
  .gc button:hover{border-color:#8f9bd6}.gc button:focus-visible{outline:3px solid #fff;outline-offset:2px}
  .gc-tabs button[aria-pressed=true]{background:#fff;color:#0b1030;font-weight:700}
  .gc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(86px,1fr));gap:8px;max-height:264px;overflow-y:auto}
  .gc-grid b{display:block;font-size:17px;line-height:1.3}.gc-grid small{display:block;font-size:11.5px;color:#c3c9e0;line-height:1.4}
  .gc .gc-link{background:none;text-decoration:underline;color:#c3c9e0;padding:6px 2px;font-size:14px}
  .gc-res{border-radius:18px;padding:16px 18px;margin:16px 0;background:#eef0ff;color:#0d1230}
  .gc-res.ok{background:#e9f8f0}.gc-res.mid{background:#fff6e5}.gc-res.no{background:#fff1f0}
  .gc-res h2{font-size:19px;margin:0 0 4px!important;line-height:1.5}.gc-res p{margin:0;font-size:15px;line-height:1.8}
  .gc-res button{font:inherit;font-size:14px;background:none;border:0;text-decoration:underline;cursor:pointer;color:inherit;padding:8px 0;min-height:44px}
  .gc-shut{max-height:230px;overflow:hidden;position:relative}
  .gc-shut::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent,#fff 88%)}
  .ga{border:1px solid var(--line,#e4e8f2);border-radius:18px;overflow:hidden;background:#fff;margin:18px 0}
  .ga-top{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px 14px;font-size:13px;color:#59627d}
  .ga-top b{color:#0d1230;font-size:14.5px}
  .ga-top button{font:inherit;font-size:13px;border:1px solid var(--line,#e4e8f2);background:#fff;color:#0d1230;border-radius:10px;min-height:44px;padding:0 12px;cursor:pointer;flex:none}
  .ga a.ga-item{display:grid;grid-template-columns:118px minmax(0,1fr);gap:14px;align-items:center;padding:6px 14px 14px;color:#0d1230;text-decoration:none;min-height:138px;transition:opacity .22s}
  .ga a.ga-item.out{opacity:0}
  .ga-item img{width:118px;height:118px;object-fit:contain;border-radius:12px;background:#f5f7fc}
  .ga-n{font-weight:700;font-size:15.5px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .ga-p{font-size:18px;font-weight:700;margin-top:4px}.ga-p s{font-size:13px;color:#59627d;font-weight:400;margin-inline-start:6px}
  .ga-go{color:#2f33bf;font-weight:700;font-size:14px}
  .ga-bar{height:3px;background:#e4e8f2}.ga-bar i{display:block;height:100%;width:0;background:#2f33bf}
  .ga-bar.run i{animation:gaRun ${AD_SECONDS}s linear forwards}@keyframes gaRun{to{width:100%}}
  .ga-all{display:block;text-align:center;padding:11px;border-top:1px solid var(--line,#e4e8f2);font-weight:700;font-size:14.5px;color:#2f33bf!important;text-decoration:none}
  @media(prefers-reduced-motion:reduce){.ga-bar{display:none}.ga a.ga-item{transition:none}}`;
  document.head.appendChild(css);

  const brandOfCar = (m) => (Object.entries(CAR_GROUPS).find(([, l]) => l.some((x) => x[0] === m)) || [CARS_IN.length && CAR_GROUPS.MINI.some((x) => x[0] === CARS_IN[0]) ? 'MINI' : 'BMW'])[0];
  const rowOf = (m) => Object.values(CAR_GROUPS).flat().find((x) => x[0] === m);

  // 🧠 الحكم: «غالبًا» دايمًا — الشاشة بتتحدد من صفحة الإصدار جوه العربية، مش من الموديل
  const NBT_CARS = ['F30', 'F20', 'F10', 'F01', 'F02', 'F25', 'F15', 'F16', 'F56'];
  const OLD_CARS = ['E90', 'E92', 'E87', 'E60', 'E84', 'E70', 'R55', 'R56', 'R60'];
  const NEW_CARS = ['G20', 'G30', 'G01', 'G05', 'F48', 'F54', 'F55', 'F60'];
  function verdict(m, y) {
    const chk = '<a href="#check">اتأكد من شاشتك في دقيقة</a>';
    if (NBT_CARS.includes(m)) {
      if (y && y <= 2011) return ['no', 'غالبًا شاشتك CIC مش NBT', `فلاشة NBT مش بتاعتها. ${chk}، وبعدها شوف <a href="#old">قسم العربيات قبل 2012</a>.`];
      if (y === 2012) return ['mid', 'سنة 2012 محتاجة تأكيد', `ممكن تكون CIC أو أول إصدار من NBT، ودعمه جزئي. ${chk} قبل أي خطوة.`];
      if (y && y >= 2017) return ['no', 'غالبًا شاشتك أحدث من NBT', `من 2017 أغلب الشاشات NBT Evo أو EntryNav، والمشروع مش بيدعمهم. ${chk}.`];
      if (y === 2016) return ['mid', 'ممكن تنفع، بس اتأكد الأول', `سنة 2016 فيها NBT الأصلية وفيها NBT Evo. ${chk}.`];
      if (y) return ['ok', 'عربيتك من المرشحين', `الموديل ده متجرّب بشاشة NBT الأصلية. بس الموديل لوحده مش كفاية: ${chk}، واقرا <a href="#risks">المخاطر</a>.`];
      return ['mid', 'ممكن تنفع، حسب الشاشة', `الموديل ده نزل بأكتر من نظام شاشة. ${chk}.`];
    }
    if (OLD_CARS.includes(m)) return ['no', 'فلاشة NBT مش بتاعت عربيتك', 'موديلك نزل بنظام شاشة أقدم. شوف <a href="#old">قسم العربيات قبل 2012</a>.'];
    if (NEW_CARS.includes(m)) return ['no', 'غالبًا المشروع ده مش لعربيتك', `الموديل ده مش في قايمة العربيات اللي المشروع اتجرّب عليها، وشاشته غالبًا أحدث من NBT. ${chk}.`];
    return ['no', 'المشروع ده مش لعربيتك', 'موديلك أقدم من نظام NBT. تقدر تكمّل قراية للمعرفة، وتحت قطع مناسبة لعربيتك.'];
  }

  // 📚 المقالات العادية: هل المقال بيتكلم عن موديل العميل؟ + دليل أعطال موديله لو موجود
  function articleNote(m) {
    const own = CAR_GUIDES[m], here = own && location.pathname.endsWith(own[0]);
    const more = own && !here ? ` اقرا كمان: <a href="/guide/${esc(own[0])}">${esc(own[1])}</a>.` : '';
    if (CARS_IN.includes(m)) return ['ok', 'المقال ده بيخص موديلك', `القطع المعروضة تحت من المتاح عندنا دلوقتي.${more}`];
    if (!CARS_IN.length) return ['', 'مقال عام لأصحاب BMW و MINI', `التفاصيل ممكن تختلف حسب الموديل والموتور.${more}`];
    return ['mid', 'المقال مكتوب أساسًا عن موديلات تانية', `بيتكلم عن ${CARS_IN.map((c) => `<bdi>${esc(c)}</bdi>`).join(' و ')}، فالتفاصيل ممكن تختلف على عربيتك.${more}`];
  }
  function bar() {
    root.innerHTML = `<div class="gc gc-bar"><p>عربيتك إيه؟ نعرضلك القطع اللي تخصها.</p><button type="button" class="gc-go">اختار عربيتي</button></div>`;
    root.querySelector('button').addEventListener('click', () => pickCar(brandOfCar()));
  }

  const open = () => { if (rest) rest.classList.remove('gc-shut'); };
  function showResult(g) {
    open();
    if (!g && !NBT) bar();
    else if (!g) { root.innerHTML = `<div class="gc-res mid"><h2>كمّل القراية براحتك</h2><p>لما تختار عربيتك هنقولك الشرح ده يخصها ولا لأ.</p><button type="button">اختار عربيتي</button></div>`; }
    else {
      const [k, h, p] = NBT ? verdict(g.model, Number(g.year) || 0) : articleNote(g.model);
      root.innerHTML = `<div class="gc-res ${k}"><h2>${esc(brandOfCar(g.model))} ${esc(g.model)}${g.year ? ' · ' + esc(g.year) : ''}: ${h}</h2><p>${p}</p><button type="button">مش دي عربيتي؟ غيّرها</button></div>`;
    }
    if (g || NBT) root.querySelector('button').addEventListener('click', () => pickCar(brandOfCar(g && g.model)));
    if (NBT || g) loadAds(g); else lazyAds();
  }

  function pickCar(brand = 'BMW') {
    root.innerHTML = `<div class="gc"><h2>${NBT ? 'قبل ما نبدأ: عربيتك إيه؟' : 'عربيتك إيه؟'}</h2><p>${NBT ? 'ضغطتين بس، وهنقولك الشرح ده يخص عربيتك ولا لأ.' : 'ضغطتين بس، ونعرضلك القطع اللي تخصها.'}</p>
      <div class="gc-tabs">${Object.keys(CAR_GROUPS).map((b) => `<button type="button" data-b="${b}" aria-pressed="${b === brand}">${b}</button>`).join('')}</div>
      <div class="gc-grid">${CAR_GROUPS[brand].map(([c, d]) => `<button type="button" data-c="${c}"><b dir="ltr">${c}</b><small>${esc(d.split(' · ')[0].replace(/^(\d)(?= |$)/, 'الفئة $1'))}</small><small dir="ltr">${esc(d.split(' · ')[1] || '')}</small></button>`).join('')}</div>
      <button type="button" class="gc-link" data-skip>موديلي مش هنا، أو عايز أقرا على طول</button></div>`;
    root.querySelectorAll('[data-b]').forEach((b) => b.addEventListener('click', () => pickCar(b.dataset.b)));
    root.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => pickYear(b.dataset.c)));
    root.querySelector('[data-skip]').addEventListener('click', () => { ev('guide_car_skip'); showResult(null); });
  }
  function pickYear(m) {
    const r = ((rowOf(m) || [])[1] || '').match(/(\d{4})(?:-(\d{4}))?/);
    const from = r ? +r[1] : 2005, to = r && r[2] ? +r[2] : new Date().getFullYear();
    const ys = Array.from({ length: to - from + 1 }, (_, i) => from + i);
    root.innerHTML = `<div class="gc"><h2><span dir="ltr">${m}</span> سنة كام؟</h2><p>${NBT ? 'السنة بتفرق، لأن نفس الموديل نزل بأكتر من شاشة.' : 'السنة بتساعدنا نحدد القطعة الصح.'}</p>
      <div class="gc-grid">${ys.map((y) => `<button type="button" data-y="${y}"><b>${y}</b></button>`).join('')}</div>
      <button type="button" class="gc-link" data-y="">مش متأكد</button> &nbsp; <button type="button" class="gc-link" data-back>رجوع</button></div>`;
    root.querySelector('[data-back]').addEventListener('click', () => pickCar(brandOfCar(m)));
    root.querySelectorAll('[data-y]').forEach((b) => b.addEventListener('click', () => {
      const g = { model: m, year: b.dataset.y };
      try { localStorage.setItem('garage', JSON.stringify(g)); } catch {}
      const chip = document.querySelector('.hdr-car small'); if (chip) chip.textContent = m;
      ev('guide_car', { q: m + (g.year ? ' ' + g.year : '') });
      showResult(g);
      root.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }));
  }

  // 📣 الإعلان المتغيّر: قطع متاحة فعلًا، بصورة وسعر. لو قطع العربية قليلة بنكمّل بالأكثر مبيعًا ونقول كده صراحة
  let timers = [], run = 0, lazy = null;
  // من غير عربية: القايمة كبيرة، فمانحمّلهاش غير لما القارئ يقرّب من الإعلان
  function lazyAds() {
    if (lazy) lazy.disconnect();
    lazy = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { lazy.disconnect(); loadAds(null); } }, { rootMargin: '500px' });
    ads.forEach((b) => lazy.observe(b));
  }
  async function loadAds(g) {
    if (lazy) lazy.disconnect();
    const my = ++run;
    timers.forEach(clearInterval); timers = [];
    const good = (l) => wsCatalogFilter(l || []).filter((p) => Number(p.stock) > 0 && Number(p.price) > 0 && firstImage(p));
    // القطع اللي ليها علاقة بموضوع المقال الأول، وبعدها اللي عليها خصم، وبعدها الأكثر مبيعًا
    const hits = (p) => { const h = [p.name, p.nameEn].join(' ').toLowerCase(); return KW.filter((w) => h.includes(w)).length; };
    const rank = (l) => [...l].sort((a, b) => hits(b) - hits(a) || (Number(b.oldPrice) > Number(b.price)) - (Number(a.oldPrice) > Number(a.price)) || (b.sold || 0) - (a.sold || 0));
    let list = [], mine = false;
    try {
      if (g) { list = rank(good(await api('/products?model=' + encodeURIComponent(g.model)))); mine = list.length >= 3; }
      if (!mine) list = rank(good(await api('/products?sort=best&brand=' + brandOfCar(g && g.model))));
    } catch { list = []; }
    if (my !== run) return;
    list = list.slice(0, AD_MAX);
    ads.forEach((box, i) => mountAd(box, list, i, mine ? g : null, g));
  }
  function mountAd(box, list, n, fit, g) {
    if (!list.length) { box.innerHTML = ''; return; }
    const all = fit ? `/shop.html?brand=${brandOfCar(fit.model)}&model=${encodeURIComponent(fit.model)}` : `/shop.html?brand=${brandOfCar(g && g.model)}&sort=best`;
    let i = Math.floor(n * list.length / Math.max(1, ads.length)) % list.length, paused = matchMedia('(prefers-reduced-motion: reduce)').matches, hold = false, seen = false;
    box.innerHTML = `<aside class="ga" aria-label="إعلان من FixIt"><div class="ga-top"><span><b>${fit ? 'قطع لـ ' + esc(fit.model) + ' متاحة عندنا' : (NBT ? 'الأكثر طلبًا عندنا' : 'قطع متاحة عندنا')}</b><br>إعلان من FixIt</span>
      ${list.length > 1 ? '<button type="button"></button>' : ''}</div><a class="ga-item"></a><div class="ga-bar"><i></i></div><a class="ga-all" href="${all}">${fit ? 'شوف كل قطع عربيتك' : 'شوف كل القطع'}</a></aside>`;
    const a = box.querySelector('.ga-item'), bar = box.querySelector('.ga-bar'), btn = box.querySelector('.ga-top button'), card = box.firstElementChild;
    const draw = () => {
      const p = list[i], old = Number(p.oldPrice) > Number(p.price) ? `<s>${money(p.oldPrice)}</s>` : '';
      a.href = productUrl(p); a.dataset.id = p.id;
      a.innerHTML = `<img src="${esc(imgSized(firstImage(p), 300))}" alt="" width="118" height="118"><span><span class="ga-n">${esc(pname(p))}</span><span class="ga-p">${money(p.price)}${old}</span><br><span class="ga-go">شوف القطعة</span></span>`;
      const nx = new Image(); nx.src = imgSized(firstImage(list[(i + 1) % list.length]), 300);
    };
    const tick = () => { bar.classList.remove('run'); if (!paused && !hold && seen) { void bar.offsetWidth; bar.classList.add('run'); } };
    const step = () => { if (paused || hold || !seen || document.hidden) return; a.classList.add('out'); setTimeout(() => { i = (i + 1) % list.length; draw(); a.classList.remove('out'); tick(); }, 220); };
    const label = () => { if (btn) btn.textContent = paused ? 'شغّل' : 'وقّف'; };
    draw(); label();
    if (list.length < 2) return;
    btn.addEventListener('click', () => { paused = !paused; label(); tick(); });
    // العميل بيبص أو بيلمس القطعة → نستنى عليه
    ['pointerenter', 'focusin', 'touchstart'].forEach((e) => card.addEventListener(e, () => { hold = true; tick(); }, { passive: true }));
    ['pointerleave', 'focusout'].forEach((e) => card.addEventListener(e, () => { hold = false; tick(); }));
    card.addEventListener('touchend', () => setTimeout(() => { hold = false; tick(); }, 2500), { passive: true });
    a.addEventListener('click', () => ev('guide_ad_click', { pid: a.dataset.id }));
    new IntersectionObserver((es) => { seen = es[0].isIntersecting; tick(); }, { threshold: 0.4 }).observe(card);
    timers.push(setInterval(step, AD_SECONDS * 1000 + 220));
  }

  // لينك جوه الصفحة (#risks مثلًا) لازم يفتح الشرح الأول
  document.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) open(); });
  window.onGarageChange = () => { const g = getGarage(); const chip = document.querySelector('.hdr-car small'); if (chip) chip.textContent = g ? g.model : 'عربيتي'; g ? showResult(g) : NBT ? pickCar() : showResult(null); };
  const g0 = getGarage();
  if (g0 && rowOf(g0.model)) showResult(g0);
  else if (!NBT) showResult(null);
  else { if (rest && !location.hash) rest.classList.add('gc-shut'); pickCar(); }
})();
