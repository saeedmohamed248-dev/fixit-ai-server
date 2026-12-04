// تقييمات ومراجعات المنتجات
// GET    /api/reviews?productId=p1  → مراجعات منتج
// POST   /api/reviews               → إضافة مراجعة { productId, rating, name, comment }
// DELETE /api/reviews?id=r1         → حذف مراجعة (إدارة)
import { getProducts, saveProducts, getReviews, saveReviews, getOrders, getUsers, saveUsers, getSettings } from '../db.js';
import { earnPoints, loyaltyConfig } from '../points.js';
import { getUser } from '../auth.js';
import { cors, requireAdmin, rateLimit } from '../util.js';

async function recalcRating(productId) {
  const [products, reviews] = [await getProducts(), await getReviews()];
  const product = products.find((p) => p.id === productId);
  if (!product) return;
  const list = reviews.filter((r) => r.productId === productId);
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
      const reviews = await getReviews();
      const { productId } = req.query;
      const list = productId ? reviews.filter((r) => r.productId === productId) : reviews;
      return res.status(200).json([...list].reverse());
    }

    if (req.method === 'POST') {
      if (!rateLimit(req, res, 'reviews', 5)) return;
      const { productId, rating, name, comment, photos } = req.body || {};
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
      await saveReviews(reviews);
      await recalcRating(removed.productId);
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
