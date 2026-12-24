// تقييمات ومراجعات المنتجات
// GET    /api/reviews?productId=p1  → مراجعات منتج
// POST   /api/reviews               → إضافة مراجعة { productId, rating, name, comment }
// DELETE /api/reviews?id=r1         → حذف مراجعة (إدارة) — بتتحفظ في سلة المحذوفات وتترجع
// ⭐ إدارة التقييمات (المالك بس):
// GET  /api/reviews?admin=1          → كل التقييمات (والمخفية) + اسم القطعة + سلة المحذوفات
// POST /api/reviews?admin=1          → إضافة تقييم من الإدارة (مثلاً رأي عميل وصلنا على واتساب)
// PUT  /api/reviews {id, hidden, storeReply, ...} → إخفاء/إظهار، رد المتجر، تعديل
// PUT  /api/reviews {id, restore:true} → رجوع تقييم محذوف
import { getProducts, saveProducts, getReviews, saveReviews, getOrders, getUsers, saveUsers, getSettings, getKV, setKV } from '../db.js';
import { earnPoints, loyaltyConfig } from '../points.js';
import { getUser } from '../auth.js';
import { cors, requireAdmin, rateLimit } from '../util.js';
import crypto from 'crypto';

// 🔗 رابط تقييم الطلب: /review.html?o=ORD-123456&k=<توقيع>
// التوقيع بيمنع إن حد يخمّن أرقام طلبات ويشوف بيانات عملاء
const SECRET = process.env.AUTH_SECRET || process.env.ADMIN_TOKEN || 'dev-secret-change-me';
export function reviewKey(number) {
  return crypto.createHmac('sha256', SECRET).update('review:' + String(number).toUpperCase()).digest('base64url').slice(0, 12);
}
function keyOk(number, k) {
  const a = Buffer.from(reviewKey(number)); const b = Buffer.from(String(k || ''));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
async function findOrder(number) {
  const n = String(number || '').trim().toUpperCase();
  return (await getOrders()).find((o) => o.number === n);
}

async function recalcRating(productId) {
  const [products, reviews] = [await getProducts(), await getReviews()];
  const product = products.find((p) => p.id === productId);
  if (!product) return;
  const list = reviews.filter((r) => r.productId === productId && !r.hidden); // المخفي مابيدخلش في التقييم
  product.ratingCount = list.length;
  product.ratingAvg = list.length
    ? Math.round((list.reduce((s, r) => s + r.rating, 0) / list.length) * 10) / 10
    : 0;
  await saveProducts(products);
}

export default async function handler(req, res) {
  if (cors(req, res)) return;

  try {
    if (req.method === 'GET') {
      // 🔑 الأدمن بيطلب رابط التقييم لطلب
      if (req.query.reviewLink) {
        if (!requireAdmin(req, res)) return;
        const o = await findOrder(req.query.reviewLink);
        if (!o) return res.status(404).json({ error: 'الطلب غير موجود' });
        return res.status(200).json({ url: `https://www.fixitauto.parts/review.html?o=${o.number}&k=${reviewKey(o.number)}` });
      }
      // 🧾 صفحة التقييم بتجيب قطع الطلب (من غير أي بيانات شخصية غير الاسم الأول)
      if (req.query.order) {
        const o = await findOrder(req.query.order);
        if (!o || !keyOk(o.number, req.query.k)) return res.status(404).json({ error: 'الرابط ده مش صحيح' });
        const products = await getProducts();
        const reviews = await getReviews();
        const items = (o.items || []).filter((i) => i.id).map((i) => {
          const p = products.find((x) => x.id === i.id);
          return { id: i.id, name: i.name, image: (p && (p.image || (p.images || [])[0])) || i.image || '', done: reviews.some((r) => r.orderNumber === o.number && r.productId === i.id) };
        });
        return res.status(200).json({ number: o.number, name: String(o.customer?.name || '').split(' ')[0], items });
      }
      // ⭐ لوحة التقييمات (المالك)
      if (req.query.admin) {
        if (!requireAdmin(req, res, 'owner')) return;
        const [reviews, products, trash] = [await getReviews(), await getProducts(), await getKV('reviews_trash', [])];
        const pname = (id) => (products.find((x) => x.id === id) || {}).name || '';
        return res.status(200).json({
          reviews: [...reviews].reverse().map((r) => ({ ...r, productName: pname(r.productId) })),
          trash: [...trash].reverse().map((r) => ({ ...r, productName: pname(r.productId) })),
        });
      }
      const reviews = await getReviews();
      const { productId } = req.query;
      const list = (productId ? reviews.filter((r) => r.productId === productId) : reviews).filter((r) => !r.hidden);
      // 🔒 رقم الطلب ورقم حساب العميل مابيطلعوش للعامة
      return res.status(200).json([...list].reverse().map(({ userId, orderNumber, byAdmin, bonus, ...r }) => r));
    }

    // ⭐ إضافة تقييم من الإدارة: من غير علامة «عميل مسجّل»، و«اشترى من FixIt» بس لو رقم طلب حقيقي فيه القطعة
    if (req.method === 'POST' && req.query.admin) {
      if (!requireAdmin(req, res, 'owner')) return;
      const b = req.body || {};
      const stars = Number(b.rating);
      if (!b.productId || !(stars >= 1 && stars <= 5)) return res.status(400).json({ error: 'اختار القطعة والتقييم من 1 لـ 5' });
      if (!String(b.name || '').trim()) return res.status(400).json({ error: 'اكتب اسم العميل' });
      if (!(await getProducts()).some((p) => p.id === b.productId)) return res.status(404).json({ error: 'المنتج غير موجود' });
      const review = { id: 'r' + Date.now(), productId: b.productId, rating: stars, name: String(b.name).trim().slice(0, 60),
        comment: String(b.comment || '').trim().slice(0, 600), userId: null, verified: false, photos: [], byAdmin: true,
        createdAt: /^\d{4}-\d{2}-\d{2}$/.test(b.date || '') ? new Date(b.date + 'T12:00:00+02:00').toISOString() : new Date().toISOString() };
      if (b.orderNumber) {
        const o = await findOrder(b.orderNumber);
        if (!o || !(o.items || []).some((i) => i.id === b.productId)) return res.status(400).json({ error: 'رقم الطلب ده مش لاقيه، أو القطعة مش فيه' });
        review.orderNumber = o.number; review.buyer = true;
      }
      const reviews = await getReviews();
      reviews.push(review);
      await saveReviews(reviews);
      await recalcRating(review.productId);
      return res.status(201).json(review);
    }

    // ✏️ إخفاء/إظهار · رد المتجر · تعديل · رجوع من المحذوفات (المالك)
    // تقييم كتبه عميل: نقدر نخفيه أو نحذفه أو نرد عليه، لكن مانغيّرش نجومه أو كلامه
    if (req.method === 'PUT') {
      if (!requireAdmin(req, res, 'owner')) return;
      const b = req.body || {};
      const reviews = await getReviews();
      if (b.restore) {
        const trash = await getKV('reviews_trash', []);
        const i = trash.findIndex((r) => r.id === b.id);
        if (i === -1) return res.status(404).json({ error: 'مش لاقي التقييم في المحذوفات' });
        const [r] = trash.splice(i, 1);
        delete r.deletedAt; delete r.deletedBy;
        reviews.push(r);
        reviews.sort((a, c) => String(a.createdAt).localeCompare(String(c.createdAt)));
        await saveReviews(reviews);
        await setKV('reviews_trash', trash);
        await recalcRating(r.productId);
        return res.status(200).json(r);
      }
      const r = reviews.find((x) => x.id === b.id);
      if (!r) return res.status(404).json({ error: 'المراجعة غير موجودة' });
      if ('hidden' in b) r.hidden = b.hidden === true;
      if ('storeReply' in b) { r.storeReply = String(b.storeReply || '').trim().slice(0, 600); r.storeReplyAt = r.storeReply ? new Date().toISOString() : undefined; }
      if (r.byAdmin) {
        if ('name' in b && String(b.name).trim()) r.name = String(b.name).trim().slice(0, 60);
        if ('comment' in b) r.comment = String(b.comment || '').trim().slice(0, 600);
        if ('rating' in b && Number(b.rating) >= 1 && Number(b.rating) <= 5) r.rating = Number(b.rating);
      } else if (['name', 'comment', 'rating'].some((k) => k in b)) {
        return res.status(400).json({ error: 'ده تقييم كتبه عميل — تقدر تخفيه أو تحذفه أو ترد عليه، بس مينفعش تغيّر كلامه أو نجومه' });
      }
      await saveReviews(reviews);
      await recalcRating(r.productId);
      return res.status(200).json(r);
    }

    if (req.method === 'POST') {
      if (!rateLimit(req, res, 'reviews', 5)) return;
      const { productId, rating, name, comment, photos, order: orderNo, k } = req.body || {};
      const stars = Number(rating);
      if (!productId || !stars || stars < 1 || stars > 5) {
        return res.status(400).json({ error: 'التقييم لازم يكون من 1 لـ 5 نجوم' });
      }
      if (!name?.trim()) return res.status(400).json({ error: 'اكتب اسمك' });

      const products = await getProducts();
      if (!products.some((p) => p.id === productId)) {
        return res.status(404).json({ error: 'المنتج غير موجود' });
      }

      const session = getUser(req);
      const reviews = await getReviews();
      const review = {
        id: 'r' + Date.now(),
        productId,
        rating: stars,
        name: name.trim().slice(0, 60),
        comment: (comment || '').trim().slice(0, 600),
        userId: session?.uid || null,
        verified: Boolean(session), // عميل مسجّل
        // 📸 صور العميل للقطعة (روابط https بس، 3 بالكتير)
        photos: (Array.isArray(photos) ? photos : []).map(String).filter((u) => /^https:\/\/res\.cloudinary\.com\//.test(u)).slice(0, 3),
        createdAt: new Date().toISOString(),
      };
      // ✅ اشترى القطعة دي فعلاً من FixIt (طلب اتسلّم)
      let bonus = 0;
      if (session) {
        const bought = (await getOrders()).some((o) => o.userId === session.uid && o.status === 'delivered' && (o.items || []).some((i) => i.id === productId));
        review.buyer = bought;
        // 🎁 نقاط على أول تقييم بصورة للقطعة دي
        if (bought && review.photos.length && !reviews.some((r) => r.userId === session.uid && r.productId === productId && r.bonus)) {
          try {
            const cfg = loyaltyConfig(await getSettings());
            if (cfg.reviewPoints > 0) {
              const users = await getUsers();
              const u = users.find((x) => x.id === session.uid);
              if (u) { earnPoints(u, cfg.reviewPoints, { source: 'review', note: productId }, Date.now(), cfg.days); await saveUsers(users); bonus = cfg.reviewPoints; review.bonus = bonus; }
            }
          } catch {}
        }
      }
      // ✅ جاي من رابط تقييم الطلب — مشتري موثّق
      if (orderNo) {
        const o = await findOrder(orderNo);
        if (!o || !keyOk(o.number, k)) return res.status(403).json({ error: 'الرابط ده مش صحيح' });
        if (!(o.items || []).some((i) => i.id === productId)) return res.status(400).json({ error: 'القطعة دي مش في الطلب' });
        const old = reviews.findIndex((r) => r.orderNumber === o.number && r.productId === productId);
        if (old !== -1) reviews.splice(old, 1); // تعديل التقييم بدل التكرار
        review.orderNumber = o.number;
        review.buyer = true;
        review.verified = true;
      }
      reviews.push(review);
      await saveReviews(reviews);
      await recalcRating(productId);
      return res.status(201).json({ ...review, bonus });
    }

    if (req.method === 'DELETE') {
      if (!requireAdmin(req, res)) return;
      const reviews = await getReviews();
      const index = reviews.findIndex((r) => r.id === req.query.id);
      if (index === -1) return res.status(404).json({ error: 'المراجعة غير موجودة' });
      const [removed] = reviews.splice(index, 1);
      // 🗑️ سلة المحذوفات: علشان نقدر نرجّع أي تقييم اتمسح
      try {
        const trash = await getKV('reviews_trash', []);
        trash.push({ ...removed, deletedAt: new Date().toISOString(), deletedBy: (req.adminWho && req.adminWho.name) || 'المالك' });
        await setKV('reviews_trash', trash.slice(-300));
      } catch {}
      await saveReviews(reviews);
      await recalcRating(removed.productId);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
