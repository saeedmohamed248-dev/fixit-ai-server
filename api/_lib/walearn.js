// 🎓💸 جيميناي بيساعد وعقلنا بيتعلّم منه — وبأقل تكلفة
//   • عقلنا بيرد على اللي متأكد منه ببلاش، وجيميناي بياخد الصعب بس (بالموديل الخفيف، ولو احتار الأكبر).
//   • اللي جيميناي بيرد عليه بيتحفظ: إجابة عامة أو كلمة سوق اتكررت مع عميلين مختلفين → عقلنا بيستخدمها لوحده بعد كده.
//   • فيه عدّاد تكلفة، وحد شهري: لو خلص، عقلنا والفريق بيكمّلوا.
// ⚠️ ده دفتر إجابات للمحل ده بس. شروط جوجل بتمنع تدريب نموذج منافس على ردود جيميناي.
import { getKV, setKV } from './db.js';
import { aiEnabled, aiJSON } from './ai.js';
import { redis } from './whatsapp.js';
import { N, latin, similar, readPart, lesson, looksAddress, intentsOf } from './brain.js';
import { getLessons, saveLesson } from './wasmart.js';

const clip = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const month = (t = Date.now()) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Cairo' }).slice(0, 7);
const key = (m) => 'wa:ai:' + (m || month());

/* ---------- 💸 العدّاد والحد الشهري ---------- */
// دولار لكل مليون توكن (المعلن في ديسمبر 2026) — تقدير، والفاتورة الحقيقية عند جوجل
const PRICES = [[/3\.5-flash-lite/, 0.3, 2.5], [/3\.1-flash-lite/, 0.25, 1.5], [/2\.5-flash-lite/, 0.1, 0.4], [/2\.5-flash/, 0.3, 2.5], [/3\.5-flash/, 1.5, 9], [/./, 1.5, 7.5]];
export const aiCost = (model, inTok, outTok) => { const p = PRICES.find(([re]) => re.test(model)); return (inTok * p[1] + outTok * p[2]) / 1e6; };
export async function aiUsage(m) {
  const [flat] = await redis([['HGETALL', key(m)]]), h = {}; for (let i = 0; i < (flat || []).length; i += 2) h[flat[i]] = Number(flat[i + 1]) || 0;
  const own = h.own || 0, ai = h.ai || 0;
  return { own, ai, calls: h.calls || 0, big: h.big || 0, usd: Math.round((h.micro || 0) / 1e4) / 100, micro: h.micro || 0, pct: own + ai ? Math.round(own / (own + ai) * 100) : null };
}
const bump = (f, n = 1) => redis([['HINCRBY', key(), f, n], ['EXPIRE', key(), 400 * 86400]]);
export const noteAnswer = (by) => bump(by === 'ai' ? 'ai' : 'own');
// متاح دلوقتي؟ (المالك سامح + فيه نموذج + لسه تحت الحد)
export async function aiReady(s) {
  if (s.brain === 'own' || !aiEnabled()) return false;
  return !(s.team.aiCap > 0) || (await aiUsage()).micro < s.team.aiCap * 1e6;
}
const meter = async ({ model, inTok, outTok, big }) => { try { await bump('calls'); if (big) await bump('big'); const u = Math.round(aiCost(model, inTok, outTok) * 1e6); if (u > 0) await bump('micro', u); } catch { /* العدّاد مايوقفش الرد */ } };
// كل نداء من البوتات بيعدّي من هنا. good(r) = الرد يتستخدم؟ لو لأ بنجرّب الموديل الأكبر مرة واحدة
export async function botAI(prompt, images = [], opts = {}, good = null) {
  let r = null, err = null;
  try { r = await aiJSON(prompt, images, { lite: true, temperature: 1, onUse: meter, ...opts }); } catch (e) { err = e; }
  if (!err && (!good || good(r))) return r;
  if (!good) throw err;
  try { return await aiJSON(prompt, images, { temperature: 1, ...opts, lite: false, onUse: (u) => meter({ ...u, big: true }) }); } catch (e) { if (r && r.reply) return r; throw err || e; }
}

/* ---------- 🔒 اللي مايطلعش برّه ---------- */
// آخر رسالة بنسيب عنوانها (علشان نفهم الموافقة)، بس الرقم والإيميل مايطلعوش أبداً
export function mask(text, last = false) {
  if (!last && looksAddress(text)) return '[بعت العنوان]';
  return latin(text).replace(/(?:\+?20|0)1[\d\s-]{9,12}/g, '[رقم موبايل]').replace(/[\w.+-]+@[\w-]+\.\w+/g, '[إيميل]');
}

/* ---------- 🤔 عقلنا يرد ولا نستعين؟ ---------- */
const SAFE = new Set(['bot', 'complain', 'human', 'address', 'address?', 'accept', 'decline', 'why', 'restock', 'vin?', 'lesson', 'order', 'thanks']);
const SIDE = ['warranty', 'pay', 'ship', 'where', 'hours', 'original', 'fit', 'discount', 'return'];
export function ownIsEnough(r, text, lastOut = '') {
  if (!r.sure) return false;
  if (SAFE.has(r.why)) return true;
  if (r.reply === lastOut) return false; // هيكرر نفس الجملة
  const words = N(text).split(' ').filter(Boolean).length, it = intentsOf(text).filter((x) => SIDE.includes(x));
  if (words > 14 || readPart(text).length > 1) return false;
  if (r.why.startsWith('faq:')) return it.length <= 2 && words <= 12;
  return !it.length; // قطعة + سؤال تاني في نفس الرسالة: محتاجة رد يجمعهم
}

/* ---------- 🎓 التعلّم ---------- */
export const getWords = () => getKV('wa_words', {});
export const getLearning = () => getKV('wa_learning', []);
export function applyWords(text, words) {
  if (!words || readPart(text).length) return text;
  const n = ' ' + N(text) + ' ';
  for (const [k, v] of Object.entries(words).sort((a, b) => b[0].length - a[0].length)) if (n.includes(' ' + k + ' ')) return (n.replace(' ' + k + ' ', ' ' + v + ' ')).trim();
  return text;
}
// سعر/كمية/لينك/ميعاد بيتغيّروا: مايتحفظوش كإجابة ثابتة أبداً
const general = (q, a) => q.length >= 6 && a.length >= 6 && a.length <= 400 && !/\d|https?:|www\./.test(latin(q + ' ' + a)) && !readPart(q).length && !/متاح|متوفر|موجود|خلصان|جنيه|طلبك|عربيتك/.test(N(a));
export async function learnFromAi(said, r, phone) {
  const list = await getLearning(), before = JSON.stringify(list);
  const t = r && r.teach, q = clip(t && t.q, 200), a = clip(t && t.a, 400);
  if (!r.human && q && a && general(q, a) && !lesson(q, await getLessons())) {
    let x = list.find((y) => y.kind === 'qa' && similar(y.q, q) >= 0.7);
    if (!x) list.unshift(x = { id: 'g' + Date.now() + Math.random().toString(36).slice(2, 5), kind: 'qa', q, a, asks: [], who: [], at: Date.now() });
    const same = similar(x.a, a) >= 0.5;
    if (N(said).split(' ').length <= 12 && !x.asks.includes(clip(said, 200))) x.asks = [clip(said, 200), ...x.asks].slice(0, 6);
    // جاوب إجابة تانية؟ مش ثابتة، نبدأ العد من الأول
    if (!same) { x.a = a; x.who = [phone]; } else if (!x.who.includes(phone)) x.who.push(phone);
    if (x.who.length >= 2) { await saveLesson({ q: [x.q, ...x.asks], a: x.a, auto: true }); list.splice(list.indexOf(x), 1); }
  }
  for (const w of Array.isArray(r && r.words) ? r.words.slice(0, 3) : []) {
    const k = N(clip(w && w.said, 40)), means = clip(w && w.means, 40);
    if (k.length < 3 || k.split(' ').length > 3 || !(' ' + N(said) + ' ').includes(' ' + k + ' ') || readPart(k).length || !readPart(means).length || means.split(' ').length > 3 || intentsOf(k).length) continue;
    let x = list.find((y) => y.kind === 'word' && y.q === k);
    if (!x) list.unshift(x = { id: 'g' + Date.now() + Math.random().toString(36).slice(2, 5), kind: 'word', q: k, a: means, who: [], at: Date.now() });
    if (N(x.a) !== N(means)) { x.a = means; x.who = [phone]; } else if (!x.who.includes(phone)) x.who.push(phone);
    if (x.who.length >= 2) { await setKV('wa_words', { ...(await getWords()), [k]: means }); list.splice(list.indexOf(x), 1); }
  }
  if (JSON.stringify(list) !== before) await setKV('wa_learning', list.slice(0, 200));
}
// المالك يعتمد أو يمسح قبل ما تتكرر
export async function decideLearning(id, okay) {
  const list = await getLearning(), x = list.find((y) => y.id === id); if (!x) return false;
  if (okay) { if (x.kind === 'word') await setKV('wa_words', { ...(await getWords()), [x.q]: x.a }); else await saveLesson({ q: [x.q, ...x.asks], a: x.a }); }
  await setKV('wa_learning', (await getLearning()).filter((y) => y.id !== id)); return true;
}
export async function forgetWord(k) { const w = await getWords(); delete w[k]; await setKV('wa_words', w); }
