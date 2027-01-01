// GET    /api/products            → قائمة المنتجات (المتاح في المخزون فقط)
// GET    /api/products?all=1       → كل المنتجات بما فيها اللي مخزونها صفر (إدارة)
// GET    /api/products?id=p1      → منتج واحد (بيرجع حتى لو مخزونه صفر)
// POST   /api/products            → إضافة منتج (إدارة)
// PUT    /api/products            → تعديل منتج (إدارة)
// DELETE /api/products?id=p1      → حذف منتج (إدارة)
import { mousstecReady, sendToMousstec } from '../mousstec.js';
import { flashConfig, withFlash, flashLive } from '../flash.js';
import { tierConfig, withTier, tierLive } from '../tiers.js';
import { getSettings, getProducts, saveProducts, logActivity, getNotify, getUsers, getOrders } from '../db.js';
import { autoPush } from '../autopush.js';
import { adminIdentity, cors, requireAdmin, productCategory, productBrand, productSupplier, searchScore, carCodes, PRIORITY_MAKES, isInternalCode } from '../util.js';
import { nameEnOf } from '../name-en.js';
import { stripPlaceholderLines, cleanModels } from '../clean-copy.js';
import { applyPartsPhotos } from '../parts-photos.js';
import { applyPartsPrices } from '../price-fill.js';

// نضمن حقول العرض المشتقّة (فئة + نوع عربية + مورّد) للمنتجات الجاية من موس تك
function withDerived(p) {
  return { ...p, nameEn: nameEnOf(p), nameEnAuto: !String(p.nameEn || '').trim() || undefined, category: productCategory(p), brand: productBrand(p), supplier: productSupplier(p), fits: carCodes(p),
    // 🧹 مفيش سطر «بتركب على: —» ولا موديل علامة فاضية بيطلع للعميل
    models: cleanModels(p.models), description: stripPlaceholderLines(p.description), descriptionEn: stripPlaceholderLines(p.descriptionEn) };
}

// حساب الحجم بالمتر المكعب من الأبعاد (سم): الطول×العرض×الارتفاع ÷ مليون
function cbmFromDims(o) {
  const l = Number(o.lengthCm) || 0, w = Number(o.widthCm) || 0, h = Number(o.heightCm) || 0;
  return +((l * w * h) / 1e6).toFixed(4);
}

export default async function handler(req, res) {
  if (cors(req, res)) return;

  try {
    // ⚡ قراية واحدة من Redis بدل ٣: الصور والتسعير بيشتغلوا على نفس القايمة المقروءة.
    //    الإعدادات بتتقرا بالتوازي (للـ GET بس) بدل ما تستنى القطع.
    const settingsP = req.method === 'GET' ? getSettings().catch(() => null) : null;
    const products = await getProducts();
    // 🖼️ صور القطع الناقصة (دفعات المصادر) — بتتطبق مرة واحدة لكل SKU جديد، وبتكتب image/imageSource بس
    try { await applyPartsPhotos(products); } catch (e) { console.log('[parts-photos] failed', e && e.message); }
    // 💲 تسعير القطع اللي كانت من غير سعر — بيحط سعر للصفوف اللي سعرها صفر بس
    try { await applyPartsPrices(products); } catch (e) { console.log('[price-fill] failed', e && e.message); }

    if (req.method === 'GET') {
      const { id, q, brand, category, condition, model, sort, all } = req.query;
      // ⚡ الفلاش سيل: السعر المخفّض بيتحسب هنا (مش بيتحفظ) — والإدارة (?all=1) بتشوف السعر الأصلي
      let fcfg = null;
      let tcfg = null;
      try { const st0 = await settingsP; if (st0) { fcfg = flashConfig(st0); tcfg = tierConfig(st0); } } catch {}
      // 🔒 تكلفة القطعة سرّية — بتظهر للإدارة بس
      const isAdm = (() => { try { return Boolean(adminIdentity(req)); } catch { return false; } })();
      // 🕒 عرض شغال أو هيبدأ/خلص من قريب (مش مجرد «مفعّل» — «اختار عرضك» بيفضل active بعد ما يخلص)
      const tNow = Date.now();
      const near = (live, cfg) => Boolean(cfg && cfg.active && [0, 15 * 60e3, -10 * 60e3].some((d) => live(cfg, tNow + d)));
      const offerNear = near(flashLive, fcfg) || near(tierLive, tcfg);
      const fx = (p) => { const q = fcfg && !all ? withTier(withFlash(p, fcfg), tcfg) : p; if (isAdm || !('cost' in q)) return q; const { cost, ...rest } = q; return rest; };

      if (id) {
        const product = products.find((p) => p.id === id);
        if (!product) return res.status(404).json({ error: 'المنتج غير موجود' });
        // نضمن الحقول المشتقّة (منتجات موس تك بتوصل من غير فئة ونوع عربية صحيح)
        if (offerNear) res.setHeader('Cache-Control', 'no-store');
        else if (!isAdm && !req.headers.authorization) res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
        return res.status(200).json(fx(withDerived(product)));
      }

      // 🗂️ نضمن فئة + نوع عربية (BMW/MINI) + مورّد لكل منتج قبل الفلترة عشان
      //    الفلاتر والتنظيم يشتغلوا حتى على المنتجات اللي اتزامنت من موس تك.
      let list = products.map(withDerived).map(fx);
      // 📦 ?oos=1&q=... → القطع اللي في كتالوجنا وبتطابق البحث بس مخزونها خلص.
      //    الواجهة بتعرضها جوه خانة "اطلبها" (اسم + آخر سعر) بدل "مفيش نتايج" — عشان العميل
      //    يعرف إننا بنتعامل في القطعة دي ويسيب طلبه، مش يمشي. مابتظهرش ككروت شرا.
      if (req.query.oos && q) {
        const hits = list.filter((p) => !(Number(p.stock) > 0))
          .map((p) => [p, searchScore(p, q)]).filter(([, sc]) => sc >= 100)
          .sort((a, b) => b[1] - a[1]).slice(0, 20)
          // الفرع بيتبعت عشان الواجهة تفلتر بنفس wsCatalogFilter: قطع الإمارات ماتظهرش لعملاء مصر والعكس
          .map(([p]) => ({ id: p.id, name: p.name, nameEn: p.nameEn, price: Number(p.price) || 0, image: (p.images && p.images[0]) || p.image || '',
            originBranch: p.originBranch || '', originLocation: p.originLocation || '',
            branches: (p.branches || []).map((b) => ({ name: b.name, location: b.location, stock: Number(b.stock) || 0 })) }));
        return res.status(200).json(hits);
      }
      // 🚫 إخفاء المنتجات اللي مخزونها صفر من المتجر تلقائياً (المتجر يعرض المتاح بس).
      //    ?all=1 بيرجّع الكل (للإدارة/الأدوات). المنتج بيفضل محفوظ — بس مش بيظهر
      //    في القوايم، ويرجع لوحده أول ما مخزونه يزيد من مزامنة موس تك.
      // 🚚 القطعة اللي خلصت بس عليها شحنة جاية متاح منها حجز بتفضل ظاهرة (للحجز)
      const preOk = (p) => p.incoming && Number(p.incoming.qty) > (Number(p.incoming.reserved) || 0) && Date.parse(p.incoming.eta);
      if (!all) list = list.filter((p) => Number(p.stock) > 0 || preOk(p));
      if (brand === 'OTHER') list = list.filter((p) => !PRIORITY_MAKES.includes(p.brand));
      else if (brand) list = list.filter((p) => p.brand === brand);
      if (category) list = list.filter((p) => p.category === category);
      if (condition) list = list.filter((p) => p.condition === condition);
      // 🏷️ ?sale=1 → المنتجات اللي عليها خصم بس (فلاش أو سعر قديم مشطوب)
      if (req.query.incoming) list = list.filter((p) => p.incoming && p.incoming.qty > (p.incoming.reserved || 0) && Date.parse(p.incoming.eta) > Date.now() - 864e5);
      if (req.query.sale) list = list.filter((p) => p.flash || p.flashSoon || p.cashFest || p.cashSoon || p.tier || p.tierSoon || Number(p.oldPrice) > Number(p.price));
      if (model) { const M = String(model).toUpperCase(); list = list.filter((p) => p.fits.includes(M)); }
      if (q) {
        // 🔎 بحث ذكي: يوحّد الحروف العربي ويفهم الجمع/المرادفات، ويرتّب الأقرب الأول
        const scored = list.map((p) => [p, searchScore(p, q)]).filter(([, sc]) => sc > 0);
        const strong = scored.filter(([, sc]) => sc >= 100);
        list = (strong.length ? strong : scored).sort((a, b) => b[1] - a[1]).map(([p]) => p);
        // مفيش تطابق كامل → دي "أقرب نتايج" والواجهة بتعرض "اطلبها" فوقها
        if (!strong.length) list = list.map((p) => ({ ...p, _near: true }));
      }
      // ⭐ الترتيب الافتراضي: BMW و MINI الأول (أولوية المحل)، وبعدهم باقي الماركات
      if (!sort && !q) list = [...list].sort((a, b) => (PRIORITY_MAKES.includes(b.brand) ? 1 : 0) - (PRIORITY_MAKES.includes(a.brand) ? 1 : 0));
      if (sort === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
      else if (sort === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);
      else if (sort === 'best') list = [...list].sort((a, b) => (b.sold || 0) - (a.sold || 0));
      else if (sort === 'rating') list = [...list].sort((a, b) => (b.ratingAvg || 0) - (a.ratingAvg || 0));

      // ⚡ القائمة العامة بتتكاش على Vercel Edge دقيقة (وبتتقدّم قديمة لحد نص ساعة وهي بتتحدّث في الخلفية — السعر والمخزون بيتراجعوا وقت الطلب)
      //    بدل ما كل زيارة تستنى السيرفر + Redis. لوحة التحكم (?all=1) مش بتتكاش.
      // وقت الفلاش سيل الكاش بيبقى قصير جداً علشان البداية والنهاية تظهر في ثواني
      //    (القائمة العادية دقيقتين بدل دقيقة: بوت إعلانات Meta كان بيلف على فروع الكاش ويشغّل السيرفر)
      if (!all) res.setHeader('Cache-Control', offerNear || (fcfg && fcfg.active) ? 'public, max-age=0, s-maxage=10, stale-while-revalidate=15' : 'public, max-age=0, s-maxage=120, stale-while-revalidate=1800');
      return res.status(200).json(list);
    }

    if (req.method === 'POST') {
      if (!requireAdmin(req, res)) return;
      const body = req.body || {};
      if (!body.name || !body.price) {
        return res.status(400).json({ error: 'اسم المنتج والسعر مطلوبان' });
      }
      const product = {
        id: 'p' + Date.now(),
        sku: body.sku || '',
        cost: Math.max(0, Number(body.cost) || 0),
        name: body.name,
        nameEn: body.nameEn || '',
        descriptionEn: body.descriptionEn || '',
        // 🛡️ الضمان بيتكتب لكل قطعة (من اللوحة أو من مزامنة موس تك) — مثال: «٦ شهور»
        warranty: String(body.warranty || '').trim().slice(0, 60),
        warrantyEn: String(body.warrantyEn || '').trim().slice(0, 60),
        deliveryNote: body.deliveryNote || '',
        leadDays: Math.min(60, Math.max(0, Math.floor(Number(body.leadDays) || 0))), // 🛠️ أيام تجهيز/تصنيع قبل الشحن
        deliveryNoteEn: body.deliveryNoteEn || '',
        brand: body.brand || 'BMW',
        models: Array.isArray(body.models) ? body.models : [],
        category: body.category || 'أخرى',
        condition: body.condition === 'used' ? 'used' : 'new',
        price: Number(body.price) || 0,
        oldPrice: Number(body.oldPrice) || 0,
        wholesalePrice: Number(body.wholesalePrice) || 0,
        customsPct: Number(body.customsPct) || 0,
        lengthCm: Number(body.lengthCm) || 0,
        widthCm: Number(body.widthCm) || 0,
        heightCm: Number(body.heightCm) || 0,
        weightKg: Number(body.weightKg) || 0,
        cbm: cbmFromDims(body),
        stock: Number(body.stock) || 0,
        oem: body.oem || '',
        image: body.image || '',
        images: Array.isArray(body.images) ? body.images : [],
        media: cleanMedia(body.media),
        bundle: cleanBundle(body.bundle),
        positions: cleanPositions(body.positions),
        positionStock: cleanPosStock(body.positionStock, body.positions),
        partNumbers: cleanBundle(body.partNumbers),
        variants: cleanVariants(body.variants), variantLabel: String(body.variantLabel || '').slice(0, 30),
        incoming: cleanIncoming(body.incoming, null),
        description: body.description || '',
        // 🏬 توزيع الفروع + الفرع الافتراضي للشحن (بيتملّي من مزامنة موس تك)
        branches: Array.isArray(body.branches) ? body.branches : [],
        originBranchId: body.originBranchId ?? null,
        originBranch: body.originBranch || '',
        originLocation: body.originLocation || '',
        createdAt: new Date().toISOString(),
        sold: 0,
        ratingAvg: 0,
        ratingCount: 0,
      };
      if (product.positionStock && Object.keys(product.positionStock).length) product.stock = Object.values(product.positionStock).reduce((x, y) => x + y, 0);
      // 🔗 مخزون جديد من اللوحة لازم يبقى في موس تك كمان: بيتبعت فاتورة شراء مسودة تتراجع وتتعتمد هناك
      const toMs = mousstecReady() && product.stock > 0;
      if (toMs) { product.sku = String(product.sku || '').trim() || 'FX-' + Date.now().toString(36).toUpperCase(); product.msStock = 0; } // 0 = موس تك لسه مابعتش كمية، فمايصفّرش اللي هنا
      products.push(product);
      await saveProducts(products);
      if (toMs) {
        const who = (req.adminWho && req.adminWho.name) || 'المالك', r = await sendToMousstec('stock_in', { ref: product.id, by: who, post: false, items: [{ sku: product.sku, existing: false, name: product.name, models: product.models, car: product.models.join('، '), condition: product.condition, category: product.category, qty: product.stock, cost: product.cost, price: product.price, vendor: '' }] });
        await logActivity('sync', r.ok && r.purchase_id ? `📥 «${product.name}» اتسجّلت في موس تك — فاتورة شراء مسودة #${r.purchase_id}، اعتمدها هناك` : `⚠️ «${product.name}» ماتسجّلتش في موس تك (${r.reason || 'محتاج يتحدّث'}) — سجّلها بإيدك`, who);
      }
      await logActivity('product', `🔧 إضافة منتج جديد: ${product.name} (مخزون ${product.stock})`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(201).json(product);
    }

    if (req.method === 'PUT') {
      if (!requireAdmin(req, res)) return;
      const body = req.body || {};
      const index = products.findIndex((p) => p.id === body.id);
      if (index === -1) return res.status(404).json({ error: 'المنتج غير موجود' });
      const before = products[index];
      const updated = { ...before, ...body, id: before.id };
      // الاسم الإنجليزي التلقائي مابيتخزنش: لو رجع زي ما هو من فورم التعديل يفضل تلقائي ويتغيّر مع الاسم العربي
      if ('nameEn' in body && !String(before.nameEn || '').trim() && [before.name, updated.name].some((name) => nameEnOf({ name }) === String(body.nameEn || '').trim())) updated.nameEn = '';
      delete updated.nameEnAuto;
      if ('media' in body) updated.media = cleanMedia(body.media);
      if ('bundle' in body) updated.bundle = cleanBundle(body.bundle);
      if ('positions' in body) updated.positions = cleanPositions(body.positions);
      if ('positionStock' in body || 'positions' in body) updated.positionStock = cleanPosStock(updated.positionStock, updated.positions);
      // لو فيه مخزون لكل جهة، المخزون الكلي = مجموعهم
      if (updated.positionStock && Object.keys(updated.positionStock).length) updated.stock = Object.values(updated.positionStock).reduce((a, b) => a + b, 0);
      if ('partNumbers' in body) updated.partNumbers = cleanBundle(body.partNumbers);
      if ('variants' in body) updated.variants = cleanVariants(body.variants);
      if ('leadDays' in body) updated.leadDays = Math.min(60, Math.max(0, Math.floor(Number(body.leadDays) || 0)));
      if ('incoming' in body) updated.incoming = cleanIncoming(body.incoming, before.incoming);
      // 🚚 الشحنة وصلت: اللي مش محجوز ينزل في المخزون، والمحجوز خلاص متباع لأصحاب الحجوزات
      if (body.arrived && before.incoming) {
        const free = Math.max(0, (Number(before.incoming.qty) || 0) - (Number(before.incoming.reserved) || 0));
        updated.stock = (Number(before.stock) || 0) + free;
        updated.incoming = null;
        updated.arrivedAt = new Date().toISOString();
        delete updated.arrived;
        // 🔔 إشعار لكل عميل حاجز القطعة دي إنها وصلت
        try {
          const uids = [...new Set((await getOrders()).filter((o) => o.status !== 'cancelled' && o.userId && (o.items || []).some((i) => i.id === before.id && i.preorder)).map((o) => o.userId))];
          await Promise.all(uids.map((uid) => autoPush('stock', { uid }, { title: '🎉 القطعة اللي حجزتها وصلت!', body: `${before.name} وصلت — بنجهز طلبك ونبعتهولك`, url: '/account.html' })));
        } catch {}
        await logActivity('product', `🚚 وصلت شحنة "${before.name}": ${before.incoming.qty} قطعة (${before.incoming.reserved || 0} محجوزة + ${free} للمخزون)`, (req.adminWho && req.adminWho.name) || 'المالك');
      }
      delete updated.arrived;
      if ('variantLabel' in body) updated.variantLabel = String(body.variantLabel || '').slice(0, 30);
      updated.price = Number(updated.price) || 0;
      updated.oldPrice = Number(updated.oldPrice) || 0;
      updated.wholesalePrice = Number(updated.wholesalePrice) || 0;
      updated.customsPct = Number(updated.customsPct) || 0;
      updated.lengthCm = Number(updated.lengthCm) || 0;
      updated.widthCm = Number(updated.widthCm) || 0;
      updated.heightCm = Number(updated.heightCm) || 0;
      updated.weightKg = Number(updated.weightKg) || 0;
      updated.cbm = cbmFromDims(updated);
      updated.stock = Number(updated.stock) || 0;
      if ('cost' in body) updated.cost = Math.max(0, Number(body.cost) || 0);
      const stockChanged = updated.stock !== before.stock;
      // 🔔 القطعة رجعت: إشعار لكل عميل كان داس «نبهني لما توفر» وعنده حساب ومشترك في الإشعارات
      if (!(Number(before.stock) > 0) && updated.stock > 0) {
        try {
          const waits = (await getNotify()).filter((n) => n.productId === updated.id);
          if (waits.length) {
            const users = await getUsers();
            const uids = [...new Set(waits.map((n) => (users.find((u) => u.phone === n.phone) || {}).id).filter(Boolean))];
            await Promise.all(uids.map((uid) => autoPush('stock', { uid }, { title: '🎉 القطعة اللي مستنيها رجعت', body: `${updated.name} متوفرة دلوقتي — الحقها قبل ما تخلص`, url: '/p/' + encodeURIComponent(updated.id) })));
          }
        } catch {}
      }
      products[index] = updated;
      await saveProducts(products);
      const priceChanged = Number(before.price) !== Number(updated.price);
      await logActivity('product', priceChanged
        ? `💲 تعديل سعر "${updated.name}": من ${before.price} إلى ${updated.price}${stockChanged ? ` · مخزون ${before.stock} ← ${updated.stock}` : ''}`
        : stockChanged
          ? `📊 تعديل مخزون "${updated.name}": من ${before.stock} إلى ${updated.stock}`
          : `✏️ تعديل بيانات المنتج: ${updated.name}`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(200).json(updated);
    }

    // 🛠️ عمليات جماعية: وصف أوتوماتيك + تكلفة جماعية
    if (req.method === 'PATCH') {
      if (!requireAdmin(req, res, 'products')) return;
      const b = req.body || {};
      const only = Array.isArray(b.ids) ? new Set(b.ids.map(String)) : null; // 🇪🇬/🇦🇪 القطع اللي في السوق المختار بس
      const inScope = (p) => !only || only.has(String(p.id));
      if (b.action === 'autoDesc') {
        const targets = products.filter((p) => inScope(p) && Number(p.stock) > 0 && String(p.description || '').trim().length < 40);
        const make = (p) => autoDescription(p);
        if (b.dry) return res.status(200).json({ count: targets.length, sample: targets.slice(0, 3).map((p) => ({ name: p.name, description: make(p) })) });
        targets.forEach((p) => { p.description = make(p); p.descAuto = true; });
        await saveProducts(products);
        try { await logActivity('products', `✍️ وصف أوتوماتيك لـ ${targets.length} قطعة`); } catch {}
        return res.status(200).json({ updated: targets.length });
      }
      if (b.action === 'costPct') {
        const pct = Math.min(100, Math.max(1, Number(b.pct) || 0)) / 100;
        let n = 0;
        products.forEach((p) => {
          const ok = inScope(p) && (b.scope === 'all' || (b.scope === 'missing' && !(Number(p.cost) > 0)) || (b.scope === 'used' && p.condition === 'used') || (b.scope === 'new' && p.condition !== 'used'));
          if (ok && Number(p.price) > 0) { p.cost = Math.round(Number(p.price) * pct); n++; }
        });
        await saveProducts(products);
        try { await logActivity('products', `💰 تكلفة ${Math.round(pct * 100)}% لـ ${n} قطعة`); } catch {}
        return res.status(200).json({ updated: n });
      }
      if (b.action === 'costCsv') {
        let n = 0, missing = 0;
        (Array.isArray(b.rows) ? b.rows : []).slice(0, 5000).forEach(([key, cost]) => {
          const k = String(key || '').trim().toLowerCase();
          const p = products.find((x) => String(x.sku || '').toLowerCase() === k || String(x.id).toLowerCase() === k);
          if (p && Number(cost) > 0) { p.cost = Math.round(Number(cost)); n++; } else missing++;
        });
        await saveProducts(products);
        return res.status(200).json({ updated: n, missing });
      }
      return res.status(400).json({ error: 'عملية غير معروفة' });
    }

    if (req.method === 'DELETE') {
      if (!requireAdmin(req, res)) return;
      const { id } = req.query;
      const index = products.findIndex((p) => p.id === id);
      if (index === -1) return res.status(404).json({ error: 'المنتج غير موجود' });
      const [removed] = products.splice(index, 1);
      await saveProducts(products);
      await logActivity('product', `🗑️ حذف المنتج: ${removed.name}`, (req.adminWho && req.adminWho.name) || 'المالك');
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}

// 🎬 تنظيف قائمة الصور/الفيديوهات: روابط http(s) بس، نوع صحيح، وحد أقصى 30 عنصر
function cleanMedia(list) {
  if (!Array.isArray(list)) return [];
  return list
    .map((m) => (typeof m === 'string' ? { url: m } : m || {}))
    .map((m) => ({ type: m.type === 'video' ? 'video' : 'image', url: String(m.url || '').trim().slice(0, 1000) }))
    .filter((m) => /^https?:\/\//i.test(m.url))
    .slice(0, 30);
}

// 🧩 القطع اللي بتتشري مع المنتج (SKU/OEM) — حد أقصى 6
function cleanBundle(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((x) => String(x || '').trim().slice(0, 40)).filter(Boolean))].slice(0, 6);
}

// ↔️ أماكن التركيب المسموحة
const POSITION_KEYS = ['right', 'left', 'front', 'rear', 'front-right', 'front-left', 'rear-right', 'rear-left'];
function cleanPositions(list) {
  if (!Array.isArray(list)) return [];
  return POSITION_KEYS.filter((k) => list.includes(k));
}
// 📦 مخزون كل جهة: {right: 2, left: 5} — بس للجهات المختارة. فاضي = مخزون واحد للمنتج
function cleanPosStock(m, positions) {
  const keys = cleanPositions(positions);
  if (!m || typeof m !== 'object' || !keys.length) return {};
  const out = {};
  for (const k of keys) if (m[k] !== '' && m[k] != null && Number.isFinite(Number(m[k]))) out[k] = Math.max(0, Math.floor(Number(m[k])));
  return out;
}

// ✍️ وصف أوتوماتيك من بيانات القطعة (اسم، موديلات، OEM، الحالة، الضمان)
export function autoDescription(p) {
  const models = cleanModels([...new Set([...(Array.isArray(p.models) ? p.models : []), ...(Array.isArray(p.fits) ? p.fits : [])].map(String).filter((x) => /[A-Za-z0-9\u0621-\u064A]/.test(x)))]).slice(0, 8);
  const oems = [...new Set([p.oem, ...(Array.isArray(p.partNumbers) ? p.partNumbers.map((x) => (typeof x === 'string' ? x : x && x.number)) : [])].filter((x) => x && !isInternalCode(x)))].slice(0, 4);
  const brand = /mini/i.test(String(p.brand || p.name)) ? 'MINI' : 'BMW';
  const used = p.condition === 'used';
  const lines = [
    `${p.name} — ${used ? 'مستعمل وارد أوروبا درجة أولى، متفحص ومتجرّب قبل البيع' : 'جديد'} لعربيات ${brand}.`,
    models.length ? `🚗 بتركب على: ${models.join('، ')}.` : '',
    oems.length ? `🔢 رقم القطعة (OEM): ${oems.join(' / ')} — ابعتلنا رقم الشاسيه ونأكدلك إنها مطابقة لعربيتك قبل الشحن.` : '🔢 ابعتلنا رقم الشاسيه ونأكدلك إنها مطابقة لعربيتك قبل الشحن.',
    `🛡️ ${p.warranty ? 'الضمان: ' + p.warranty : used ? 'ضمان تركيب واسترجاع خلال ١٤ يوم لو مش مطابقة' : 'ضمان ضد عيوب الصناعة'}.`,
    '🚚 توصيل في نفس اليوم للقاهرة والجيزة، وشحن لكل المحافظات.',
  ];
  return lines.filter(Boolean).join('\n');
}

// 🎨 اختيارات القطعة (ألوان/أنواع): [{ name, price (0 = نفس السعر), stock ('' = من مخزون القطعة), image }]
// 🚚 شحنة جاية: تاريخ الوصول + الكمية + المحجوز منها (reserved بيتعدّل من الطلبات بس)
export function cleanIncoming(x, prev) {
  if (!x || typeof x !== 'object') return null;
  const eta = String(x.eta || '').slice(0, 25);
  const qty = Math.max(0, Math.floor(Number(x.qty) || 0));
  if (!eta || !Date.parse(eta) || !qty) return null;
  return { eta, qty, reserved: Math.min(qty, Math.max(0, Math.floor(Number(prev && prev.reserved) || 0))), note: String(x.note || '').slice(0, 120) };
}
function cleanVariants(v) {
  if (!Array.isArray(v)) return [];
  const seen = new Set();
  return v.map((x) => ({
    name: String((x && x.name) || '').trim().slice(0, 40),
    price: Math.max(0, Number(x && x.price) || 0),
    stock: x && x.stock !== '' && x.stock != null ? Math.max(0, Math.floor(Number(x.stock) || 0)) : '',
    image: /^https:\/\//.test(String((x && x.image) || '')) ? String(x.image).slice(0, 400) : '',
  })).filter((x) => x.name && !seen.has(x.name) && seen.add(x.name)).slice(0, 20);
}
