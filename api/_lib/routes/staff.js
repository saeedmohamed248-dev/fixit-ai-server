// 👥 موظفين لوحة التحكم — المالك (ADMIN_TOKEN) بيضيف موظفين بصلاحيات محددة
// POST {action:'login', username, password}  → توكن موظف (12 ساعة)
// GET  (مالك)                                 → قائمة الموظفين + الصلاحيات المتاحة
// GET  ?me=1                                 → بيانات اللي داخل دلوقتي
// POST {action:'save', staff:{...}} (مالك)     → إضافة/تعديل
// POST {action:'delete', id} (مالك)
import { getStaff, saveStaff, logActivity } from '../db.js';
import { cors, rateLimit, adminIdentity, STAFF_PERMS } from '../util.js';
import { signToken, hashPassword, checkPassword } from '../auth.js';
import { vapidKeys, getSubs, saveSubs, pushAdmins } from '../push.js';
import { getKV } from '../db.js';

const clean = (s, n) => String(s || '').trim().slice(0, n);
const pub = (s) => ({ id: s.id, name: s.name, username: s.username, perms: s.perms, active: s.active !== false, createdAt: s.createdAt, lastLogin: s.lastLogin || null });

export default async function handler(req, res) {
  if (cors(req, res)) return;
  try {
    const body = req.body || {};
    if (req.method === 'POST' && body.action === 'login') {
      if (!rateLimit(req, res, 'staff_login', 8)) return;
      const list = await getStaff();
      const s = list.find((x) => x.username === clean(body.username, 40).toLowerCase());
      if (!s || s.active === false || !checkPassword(String(body.password || ''), s.pass)) {
        return res.status(401).json({ error: 'اسم المستخدم أو كلمة السر غلط' });
      }
      s.lastLogin = new Date().toISOString();
      await saveStaff(list);
      try { await logActivity('staff', `👤 ${s.name} دخل لوحة التحكم`); } catch {}
      return res.status(200).json({ token: signToken({ staff: s.id, name: s.name, perms: s.perms }, 0.5), staff: pub(s) });
    }
    // 🔔 المفتاح العام للإشعارات (مش سري)
    if (req.method === 'GET' && req.query.vapid) return res.status(200).json({ publicKey: (await vapidKeys()).publicKey });
    const who = adminIdentity(req);
    if (!who) return res.status(401).json({ error: 'سجّل دخول الأول' });
    // 🔔 تسجيل/إلغاء جهاز للإشعارات
    if (req.method === 'POST' && (body.action === 'pushSub' || body.action === 'pushUnsub')) {
      const sub = body.sub || {};
      if (!/^https:\/\//.test(sub.endpoint || '')) return res.status(400).json({ error: 'اشتراك غير صالح' });
      const list = (await getSubs()).filter((s) => s.endpoint !== sub.endpoint);
      if (body.action === 'pushSub') list.push({ endpoint: sub.endpoint, owner: who.owner, staffId: who.id || null, name: who.name, perms: who.perms || [], device: String(body.device || '').slice(0, 80), at: new Date().toISOString() });
      await saveSubs(list.slice(-50));
      return res.status(200).json({ ok: true, devices: list.length });
    }
    if (req.method === 'POST' && body.action === 'pushTest') {
      const n = await pushAdmins({ kind: 'test', perm: 'orders', title: '🔔 الإشعارات شغّالة', body: 'هيجيلك إشعار زي ده مع كل طلب جديد', url: '/admin.html#orders' });
      return res.status(200).json({ sent: n });
    }
    // الـ Service Worker بيسأل عن آخر حدث لما يصحى بالـ push
    if (req.method === 'GET' && req.query.latest) {
      const ev = (await getKV('push_events', [])).filter((e) => who.owner || (who.perms || []).includes(e.perm || 'orders'));
      return res.status(200).json(ev.slice(-1)[0] || null);
    }
    if (req.method === 'GET' && req.query.me) {
      return res.status(200).json(who.owner ? { owner: true, name: 'المالك', perms: Object.keys(STAFF_PERMS) } : { owner: false, name: who.name, perms: who.perms });
    }
    if (!who.owner) return res.status(403).json({ error: 'إدارة الموظفين للمالك بس' });
    const list = await getStaff();
    if (req.method === 'GET') return res.status(200).json({ staff: list.map(pub), perms: STAFF_PERMS });
    if (req.method === 'POST' && body.action === 'save') {
      const d = body.staff || {};
      const username = clean(d.username, 40).toLowerCase();
      if (!/^[a-z0-9._-]{3,40}$/.test(username)) return res.status(400).json({ error: 'اسم المستخدم: حروف إنجليزي وأرقام (3 حروف على الأقل)' });
      if (list.some((x) => x.username === username && x.id !== d.id)) return res.status(400).json({ error: 'اسم المستخدم ده موجود' });
      const perms = (Array.isArray(d.perms) ? d.perms : []).filter((p) => STAFF_PERMS[p]);
      let s = list.find((x) => x.id === d.id);
      if (!s) {
        if (String(d.password || '').length < 8) return res.status(400).json({ error: 'كلمة السر 8 حروف على الأقل' });
        s = { id: 'st' + Date.now(), createdAt: new Date().toISOString() };
        list.push(s);
      }
      Object.assign(s, { name: clean(d.name, 60) || username, username, perms, active: d.active !== false });
      if (d.password) {
        if (String(d.password).length < 8) return res.status(400).json({ error: 'كلمة السر 8 حروف على الأقل' });
        s.pass = hashPassword(String(d.password));
      }
      await saveStaff(list);
      try { await logActivity('staff', `👥 ${s.name}: صلاحيات ${perms.map((p) => STAFF_PERMS[p]).join('، ') || 'ولا حاجة'}${s.active ? '' : ' (موقوف)'}`); } catch {}
      return res.status(200).json({ staff: list.map(pub) });
    }
    if (req.method === 'POST' && body.action === 'delete') {
      const next = list.filter((x) => x.id !== body.id);
      await saveStaff(next);
      return res.status(200).json({ staff: next.map(pub) });
    }
    return res.status(400).json({ error: 'طلب غير معروف' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
