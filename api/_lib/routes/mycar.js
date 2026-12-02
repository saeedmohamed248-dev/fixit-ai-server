// 🚗 عربيتي — بيانات عربية العميل + سجلها (أعطال وصيانات ومصاريف)
// GET    /api/mycar            → { car, log }
// PUT    /api/mycar  { car }   → حفظ بيانات العربية
// POST   /api/mycar  { entry } → إضافة سطر في السجل (أو تعديله لو فيه id)
// DELETE /api/mycar?id=        → حذف سطر
// كل الطلبات بتوكن العميل — كل عميل بيشوف عربيته بس.
import { getUsers, saveUsers } from '../db.js';
import { getUser } from '../auth.js';
import { cors } from '../util.js';

const MAX_LOG = 300;
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const num = (v) => { const x = Number(v); return Number.isFinite(x) && x >= 0 ? Math.round(x * 100) / 100 : 0; };
const date = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : new Date().toISOString().slice(0, 10));
const url = (v) => (/^https:\/\/[^\s"'<>]+$/i.test(String(v || '')) ? String(v).slice(0, 500) : '');

function cleanCar(c = {}) {
  return {
    brand: c.brand === 'MINI' ? 'MINI' : 'BMW',
    model: str(c.model, 12).toUpperCase(),
    year: Number(c.year) >= 1980 && Number(c.year) <= 2035 ? Number(c.year) : '',
    engine: str(c.engine, 30),
    vin: str(c.vin, 17).toUpperCase(),
    km: num(c.km),
    plate: str(c.plate, 20),
    color: str(c.color, 20),
    notes: str(c.notes, 300),
    updatedAt: new Date().toISOString(),
  };
}

function cleanEntry(e = {}) {
  const type = ['issue', 'service', 'expense'].includes(e.type) ? e.type : 'service';
  return {
    id: /^cl[\w]{4,30}$/.test(e.id || '') ? e.id : 'cl' + Date.now() + Math.random().toString(36).slice(2, 6),
    type,
    date: date(e.date),
    title: str(e.title, 120),
    notes: str(e.notes, 600),
    cost: num(e.cost),
    km: num(e.km),
    workshop: str(e.workshop, 80),
    status: type === 'issue' ? (e.status === 'fixed' ? 'fixed' : 'open') : '',
    receipt: url(e.receipt),
  };
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  const session = getUser(req);
  if (!session) return res.status(401).json({ error: 'سجّل دخول الأول' });
  try {
    const users = await getUsers();
    const user = users.find((u) => u.id === session.uid);
    if (!user) return res.status(404).json({ error: 'الحساب غير موجود' });
    user.carLog = Array.isArray(user.carLog) ? user.carLog : [];

    if (req.method === 'GET') {
      return res.status(200).json({ car: user.car || null, log: user.carLog });
    }
    const body = req.body || {};
    if (req.method === 'PUT') {
      user.car = cleanCar(body.car);
      await saveUsers(users);
      return res.status(200).json({ car: user.car });
    }
    if (req.method === 'POST') {
      const entry = cleanEntry(body.entry);
      if (!entry.title) return res.status(400).json({ error: 'اكتب عنوان (المشكلة أو اللي اتصلّح)' });
      const i = user.carLog.findIndex((x) => x.id === entry.id);
      if (i > -1) user.carLog[i] = entry; else user.carLog.unshift(entry);
      user.carLog = user.carLog.sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_LOG);
      // 🛣️ لو الكيلومترات في السجل أكبر من المسجّلة، نحدّث عداد العربية
      if (user.car && entry.km > (user.car.km || 0)) user.car.km = entry.km;
      await saveUsers(users);
      return res.status(200).json({ entry, log: user.carLog, car: user.car || null });
    }
    if (req.method === 'DELETE') {
      const id = String(req.query.id || '');
      user.carLog = user.carLog.filter((x) => x.id !== id);
      await saveUsers(users);
      return res.status(200).json({ ok: true, log: user.carLog });
    }
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (error) {
    return res.status(500).json({ error: error.message });
  }
}
