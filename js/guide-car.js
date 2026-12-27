// 🚗 صفحات الدليل المتفصّلة على عربية العميل: بيختار عربيته → حكم مخصوص ليه + إعلان قطع بتركب عليها
// بيشتغل على أي مقال فيه <div data-guide-car>: قيمته "nbt" = حكم الشاشة (دليل CarPlay)، غير كده = وضع المقالات العادية
// (guide.js بيحط الشريط والإعلان في كل المقالات لوحده). الإعلان بيظهر في كل <div data-guide-ad></div>.
// العربية بتتحفظ في نفس مكان «عربيتي» (localStorage: garage) فالموقع كله بيستفيد منها.
(function () {
  const AD_SECONDS = 3;   // ⏱️ كل كام ثانية الكروت تتحرك
  const DOCK_SECONDS = 4; // ⏱️ الكارت الصغير الثابت
  const AD_MAX = 18;      // أقصى عدد قطع في اللفّة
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
  .gr{background:linear-gradient(160deg,#0b1030,#1b2360);border-radius:20px;padding:16px 0 14px;margin:20px 0;color:#fff;overflow:hidden}
  .gr-top{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:0 16px 10px}
  .gr-top b{display:block;font-size:18px;line-height:1.5}.gr-top small{color:#aeb7dc;font-size:13px}
  .gr-top button{flex:none;width:44px;height:44px;border-radius:50%;border:1px solid #46508f;background:transparent;color:#fff;cursor:pointer;display:grid;place-items:center}
  .guide-article .gr-top button svg{width:16px;height:16px;margin:0;border-radius:0;display:block}
  .gr button:focus-visible,.gr a:focus-visible,.gd a:focus-visible,.gd button:focus-visible{outline:3px solid #8f9bd6;outline-offset:2px}
  .gr-rail{display:flex;gap:12px;overflow-x:auto;scroll-snap-type:x proximity;padding:8px 16px 14px;scrollbar-width:none}.gr-rail::-webkit-scrollbar{display:none}
  .gr a.gr-c{flex:0 0 min(214px,60vw);scroll-snap-align:start;scroll-margin-inline:16px;background:#fff;color:#0d1230;border-radius:16px;overflow:hidden;text-decoration:none;display:flex;flex-direction:column;position:relative;opacity:.72;transform:scale(.96);transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .45s}
  .gr a.gr-c.on{opacity:1;transform:none;box-shadow:0 14px 30px rgba(0,0,0,.35)}
  .gr-c .im{height:150px;background:radial-gradient(circle at 50% 42%,#fff 30%,#e9edf9);display:grid;place-items:center}.gr-c img{width:100%;height:150px;object-fit:contain;padding:10px;mix-blend-mode:multiply}
  .gr-c .tg{position:absolute;top:10px;inset-inline-start:10px;background:#2f33bf;color:#fff;border-radius:99px;font-size:12px;font-weight:700;padding:3px 10px;line-height:1.6}.gr-c .tg.off{background:#d92d20}
  .gr-c .bd{padding:10px 12px 12px;display:flex;flex-direction:column;gap:4px;flex:1}
  .gr-n{font-weight:700;font-size:14.5px;line-height:1.55;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:45px}
  .gr-p{font-size:18px;font-weight:700;margin-top:auto}.gr-p s{font-size:13px;color:#59627d;font-weight:400;margin-inline-start:6px}
  .gr-go{display:block;text-align:center;background:#eef0ff;color:#2f33bf;font-weight:700;font-size:14px;border-radius:10px;padding:7px;margin-top:4px}.gr-c.on .gr-go{background:#2f33bf;color:#fff}
  .gr a.gr-all{display:block;text-align:center;color:#fff;font-weight:700;font-size:14.5px;text-decoration:underline;padding:8px}
  .gv{position:relative}.gv-end{position:absolute;inset:0;border-radius:16px;background:rgba(5,8,25,.93);color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:10px}
  .gv-end b{font-size:16px}.gv-row{display:flex;gap:8px;width:100%;max-width:560px;justify-content:center}
  .gv-row a{flex:1 1 0;min-width:0;background:#fff;color:#0d1230!important;border-radius:12px;padding:6px;text-decoration:none;text-align:center;font-size:13px;font-weight:700;line-height:1.5}.gv-row img{width:100%;height:clamp(48px,14vw,110px);object-fit:contain}
  .gv-end button{font:inherit;font-size:14px;color:#fff;background:none;border:1px solid #8f9bd6;border-radius:99px;min-height:40px;padding:0 18px;cursor:pointer}
  .gd{position:fixed;z-index:59;left:12px;right:80px;bottom:calc(14px + var(--safe-bottom,0px));background:#fff;color:#0d1230;border-radius:18px;box-shadow:0 12px 38px rgba(11,16,48,.3);display:flex;align-items:center;transform:translateY(160%);opacity:0;visibility:hidden;transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .3s,visibility .45s;overflow:hidden}
  .gd.up{transform:none;opacity:1;visibility:visible}body.has-cartbar .gd{bottom:calc(84px + var(--safe-bottom,0px))}
  .gd a{flex:1;min-width:0;display:flex;align-items:center;gap:10px;padding:8px;color:inherit;text-decoration:none;transition:opacity .25s,transform .25s}.gd a.out{opacity:0;transform:translateY(8px)}
  .gd img{width:60px;height:60px;object-fit:contain;border-radius:12px;background:#f1f4fc;flex:none}.gd span{min-width:0}
  .gd .n{display:block;font-size:13.5px;font-weight:700;line-height:1.5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.gd .p{font-size:16px;font-weight:700;color:#2f33bf}.gd small{display:block;font-size:12px;color:#59627d;line-height:1.4}
  .gd button{flex:none;width:44px;height:60px;border:0;background:none;color:#59627d;font-size:18px;cursor:pointer}
  @media(min-width:900px){.gd{left:22px;right:auto;width:230px;display:block}.gd a{display:block;padding:12px}.gd img{width:100%;height:150px;margin-bottom:8px}.gd .n{white-space:normal}.gd button{position:absolute;top:4px;left:4px;width:44px;height:44px;z-index:1}}
  @media print{.gd,.gr{display:none}}
  @media(prefers-reduced-motion:reduce){.gr a.gr-c,.gd,.gd a{transition:none}.gr a.gr-c{opacity:1;transform:none}}`;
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
  let timers = [], seers = [], run = 0, lazy = null;
  // من غير عربية: القايمة كبيرة، فمانحمّلهاش غير لما القارئ يقرّب من الإعلان
  function lazyAds() {
    if (lazy) lazy.disconnect();
    lazy = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { lazy.disconnect(); loadAds(null); } }, { rootMargin: '500px' });
    [...ads, document.querySelector('.nbt video')].forEach((b) => b && lazy.observe(b));
  }
  async function loadAds(g) {
    if (lazy) lazy.disconnect();
    inView.clear();
    const my = ++run;
    timers.forEach(clearInterval); timers = []; seers.forEach((o) => o.disconnect()); seers = [];
    const good = (l) => wsCatalogFilter(l || []).filter((p) => Number(p.stock) > 0 && Number(p.price) > 0 && firstImage(p));
    // القطع اللي ليها علاقة بموضوع المقال الأول، وبعدها اللي عليها خصم، وبعدها الأكثر مبيعًا
    const hits = (p) => { const h = [p.name, p.nameEn].join(' ').toLowerCase(); return KW.filter((w) => h.includes(w)).length; };
    const off = (p) => (Number(p.oldPrice) > Number(p.price) ? 1 : 0);
    // تنويع: مانعرضش 5 جوانات ورا بعض — قطعة من كل قسم بالدور، والترتيب بيتغيّر من زيارة للتانية
    const mix = (l) => { const by = {}; l.forEach((p) => (by[p.category || ''] ||= []).push(p)); const q = Object.values(by), out = []; while (out.length < l.length) q.forEach((x) => { if (x.length) out.push(x.shift()); }); return out; };
    const rank = (l) => {
      const L = l.map((p) => [Math.random(), p]).sort((a, b) => hits(b[1]) - hits(a[1]) || off(b[1]) - off(a[1]) || (b[1].sold || 0) - (a[1].sold || 0) || (b[1].ratingAvg || 0) - (a[1].ratingAvg || 0) || a[0] - b[0]).map((x) => x[1]);
      const top = L.filter((p) => hits(p) > 0); return [...mix(top), ...mix(L.filter((p) => !top.includes(p)))];
    };
    let list = [], mine = false;
    try {
      if (g) { list = rank(good(await api('/products?model=' + encodeURIComponent(g.model)))); mine = list.length >= 3; }
      if (!mine) list = rank(good(await api('/products?sort=best&brand=' + brandOfCar(g && g.model))));
    } catch { list = []; }
    if (my !== run) return;
    list = list.slice(0, AD_MAX);
    const fit = mine ? g : null, all = `/shop.html?brand=${brandOfCar(g && g.model)}${fit ? '&model=' + encodeURIComponent(fit.model) : '&sort=best'}`;
    const turn = (n) => { const k = list.length ? Math.floor(n * list.length / 3) % list.length : 0; return [...list.slice(k), ...list.slice(0, k)]; };
    ads.forEach((box, i) => mountRail(box, turn(i), fit ? `مختارات لعربيتك ${fit.model}` : 'مختارات من متجرنا', 'إعلان من FixIt', all, 'rail'));
    mountVideo(turn(2), fit, all);
    mountDock(turn(1), fit);
  }
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const pic = (p, w) => `<img src="${esc(imgSized(firstImage(p), w))}" alt="" loading="lazy" decoding="async" onerror="this.style.visibility='hidden'">`;
  const cost = (p) => `${money(p.price)}${Number(p.oldPrice) > Number(p.price) ? `<s>${money(p.oldPrice)}</s>` : ''}`;
  const tag = (p) => { const d = Number(p.oldPrice) > Number(p.price) ? Math.round((1 - p.price / p.oldPrice) * 100) : 0; return d >= 1 ? `<span class="tg off">خصم ${d}%</span>` : `<span class="tg">${p.condition === 'used' ? 'مستعمل وارد' : 'جديد'}</span>`; };
  const watch = (el, fn, th = 0.35) => { const o = new IntersectionObserver((es) => fn(es[es.length - 1].isIntersecting), { threshold: th }); o.observe(el); seers.push(o); };
  const clicks = (box, where) => { box.onclick = (e) => { const a = e.target.closest('a[data-id]'); if (a) ev('guide_ad_click', { pid: a.dataset.id, q: where }); }; };

  // 🎞️ رف الكروت: بيتحرك لوحده كارت كارت، والعميل يقدر يسحبه بإيده
  function mountRail(box, list, title, sub, all, where) {
    if (!list.length) { box.innerHTML = ''; return null; }
    box.innerHTML = `<aside class="gr" aria-label="إعلان من FixIt"><div class="gr-top"><span><b>${esc(title)}</b><small>${esc(sub)}</small></span>${list.length > 2 ? '<button type="button"></button>' : ''}</div>
      <div class="gr-rail">${list.map((p) => `<a class="gr-c" data-id="${esc(p.id)}" href="${productUrl(p)}">${tag(p)}<span class="im">${pic(p, 400)}</span><span class="bd"><span class="gr-n">${esc(pname(p))}</span><span class="gr-p">${cost(p)}</span><span class="gr-go">شوف القطعة</span></span></a>`).join('')}</div>
      <a class="gr-all" href="${all}">شوف كل القطع</a></aside>`;
    const rail = box.querySelector('.gr-rail'), cards = [...rail.children], btn = box.querySelector('.gr-top button');
    let i = 0, paused = still, seen = false, holdTill = 0;
    const mark = () => cards.forEach((c, k) => c.classList.toggle('on', k === i));
    const go = (k) => { i = k % cards.length; const c = cards[i].getBoundingClientRect(), v = rail.getBoundingClientRect(); rail.scrollBy({ left: c.right - v.right + 16, behavior: still ? 'auto' : 'smooth' }); mark(); };
    mark(); clicks(box, where);
    if (!btn) return null;
    const label = () => { btn.setAttribute('aria-label', paused ? 'شغّل حركة الكروت' : 'وقّف حركة الكروت'); btn.innerHTML = paused ? '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M4 2l10 6-10 6z"/></svg>' : '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor"><path d="M3 2h4v12H3zM9 2h4v12H9z"/></svg>'; };
    label(); btn.addEventListener('click', () => { paused = !paused; holdTill = 0; label(); });
    // لمس أو سحب → نستنى 5 ثواني، ونكمّل من الكارت اللي العميل واقف عنده
    const hold = () => { holdTill = Date.now() + 5000; };
    ['touchstart', 'touchmove', 'wheel', 'focusin'].forEach((e) => rail.addEventListener(e, hold, { passive: true }));
    rail.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') holdTill = Infinity; });
    rail.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') holdTill = Date.now() + 1200; });
    rail.addEventListener('scroll', () => { if (Date.now() > holdTill) return; const v = rail.getBoundingClientRect(); let best = 0, d = 1e9; cards.forEach((c, k) => { const x = Math.abs(c.getBoundingClientRect().right - v.right + 16); if (x < d) { d = x; best = k; } }); if (best !== i) { i = best; mark(); } }, { passive: true });
    watch(box, (v) => { seen = v; shown(box, v); });
    timers.push(setInterval(() => { if (!paused && seen && !document.hidden && Date.now() > holdTill) go(i + 1); }, AD_SECONDS * 1000));
    return true;
  }

  // 🎬 مع الفيديو: رف تحته، ولما يخلص تظهر 3 قطع فوقه
  function mountVideo(list, fit, all) {
    const v = document.querySelector('.guide-article video, .nbt video');
    if (!v || !list.length) return;
    let wrap = v.parentElement;
    if (!wrap.classList.contains('gv')) {
      wrap = document.createElement('div'); wrap.className = 'gv'; v.before(wrap); wrap.append(v);
      const cap = wrap.nextElementSibling, shelf = document.createElement('div'); shelf.id = 'gv-shelf';
      (cap && cap.classList.contains('cap') ? cap : wrap).after(shelf);
      v.addEventListener('play', () => { wrap.querySelector('.gv-end')?.remove(); ev('guide_video_play'); });
    }
    mountRail(document.getElementById('gv-shelf'), list, 'وانت بتتفرج', fit ? `قطع لعربيتك ${fit.model} · إعلان من FixIt` : 'قطع من متجرنا · إعلان من FixIt', all, 'video');
    watch(wrap, (x) => shown(wrap, x));
    v.onended = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      wrap.querySelector('.gv-end')?.remove();
      const o = document.createElement('div'); o.className = 'gv-end';
      o.innerHTML = `<b>${fit ? 'قطع لعربيتك ' + esc(fit.model) : 'قطع من متجرنا'}</b><div class="gv-row">${list.slice(0, 3).map((p) => `<a data-id="${esc(p.id)}" href="${productUrl(p)}">${pic(p, 240)}<br>${money(p.price)}</a>`).join('')}</div><button type="button">شاهد الفيديو تاني</button>`;
      clicks(o, 'video_end'); o.querySelector('button').addEventListener('click', () => { o.remove(); v.currentTime = 0; v.play(); });
      wrap.append(o);
    };
  }

  // 📌 الكارت الصغير الثابت: بيظهر طول ما العميل بيقرا، وبيستخبى لما رف أو الفيديو يكون قدامه
  let dock = null, dockOff = false;
  const inView = new Set();
  try { dockOff = sessionStorage.getItem('gd_off') === '1'; } catch {}
  function shown(el, v) { v ? inView.add(el) : inView.delete(el); dockState(); }
  const past = () => { const a = document.getElementById('gv-shelf') || ads[0]; return !!a && a.getBoundingClientRect().bottom < 0; };
  function dockState() { if (dock) dock.classList.toggle('up', !dockOff && !inView.size && past() && !document.querySelector('.modal-overlay.open')); }
  addEventListener('scroll', dockState, { passive: true });
  function mountDock(list, fit) {
    dock?.remove(); dock = null;
    if (dockOff || !list.length) return;
    dock = document.createElement('aside'); dock.className = 'gd'; dock.setAttribute('aria-label', 'إعلان من FixIt');
    dock.innerHTML = '<a></a><button type="button" aria-label="اقفل الإعلان">✕</button>';
    const a = dock.querySelector('a'); let i = 0, hold = false;
    const draw = () => { const p = list[i]; a.href = productUrl(p); a.dataset.id = p.id; a.innerHTML = `${pic(p, 300)}<span><small>${fit ? 'لعربيتك ' + esc(fit.model) : 'من متجرنا'} · إعلان</small><span class="n">${esc(pname(p))}</span><span class="p">${money(p.price)}</span></span>`; };
    draw(); clicks(dock, 'dock');
    dock.querySelector('button').addEventListener('click', () => { dockOff = true; try { sessionStorage.setItem('gd_off', '1'); } catch {} dockState(); ev('guide_dock_close'); });
    ['pointerenter', 'focusin', 'touchstart'].forEach((e) => dock.addEventListener(e, () => { hold = true; }, { passive: true }));
    ['pointerleave', 'focusout'].forEach((e) => dock.addEventListener(e, () => { hold = false; }));
    dock.addEventListener('touchend', () => setTimeout(() => { hold = false; }, 2500), { passive: true });
    document.body.append(dock);
    const foot = document.getElementById('site-footer'); if (foot) watch(foot, (v) => shown(foot, v), 0);
    timers.push(setInterval(() => { if (still || hold || document.hidden || !dock || !dock.classList.contains('up')) return; a.classList.add('out'); setTimeout(() => { i = (i + 1) % list.length; draw(); a.classList.remove('out'); }, 250); }, DOCK_SECONDS * 1000));
    dockState();
  }

  // لينك جوه الصفحة (#risks مثلًا) لازم يفتح الشرح الأول
  document.addEventListener('click', (e) => { if (e.target.closest('a[href^="#"]')) open(); });
  window.onGarageChange = () => { const g = getGarage(); const chip = document.querySelector('.hdr-car small'); if (chip) chip.textContent = g ? g.model : 'عربيتي'; g ? showResult(g) : NBT ? pickCar() : showResult(null); };
  const g0 = getGarage();
  if (g0 && rowOf(g0.model)) showResult(g0);
  else if (!NBT) showResult(null);
  else { if (rest && !location.hash) rest.classList.add('gc-shut'); pickCar(); lazyAds(); } // الكروت بتظهر حتى قبل اختيار العربية
})();
