// 🤖 طبقة الذكاء الاصطناعي — Google Gemini (باقة مجانية سخية + رؤية).
//   بديل OpenAI: نفس الوظائف (نص / JSON / رؤية / دردشة) بمفتاح واحد مجاني.
//   الإعداد في Vercel: GEMINI_API_KEY (أو AI_VISION_API_KEY). الموديل اختياري
//   عبر GEMINI_MODEL (افتراضي gemini-3.6-flash — سريع ومجاني ويدعم الصور و JSON).
const KEY = () => process.env.GEMINI_API_KEY || process.env.AI_VISION_API_KEY || process.env.GOOGLE_API_KEY;
const MODEL = () => process.env.GEMINI_MODEL || 'gemini-3.6-flash';
const BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
// 💸 الخفيف للبوتات (أرخص بـ 3-5 مرات)، ولو مش متاح بننزل على العادي
const LITE_MODELS = () => [process.env.GEMINI_LITE_MODEL, 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'].filter(Boolean);
const FALLBACK_MODELS = ['gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-2.0-flash'];

// 🖥️ نموذج على سيرفرنا (Ollama / vLLM أو أي سيرفر بصيغة OpenAI): AI_BASE_URL + AI_MODEL (+ AI_API_KEY لو محتاج)
//   لو متظبط بنستخدمه هو بس، ومفيش أي حاجة بتروح لجيميناي.
const OWN = () => String(process.env.AI_BASE_URL || '').trim().replace(/\/+$/, '');
export const aiName = () => (OWN() ? process.env.AI_MODEL || 'نموذج سيرفرنا' : KEY() ? 'Gemini' : '');
export function aiEnabled() { return Boolean(OWN() || KEY()); }
async function callOwn(contents, { json, temperature = 0.4, system, maxTokens } = {}) {
  const part = (p) => (p.inline_data ? { type: 'image_url', image_url: { url: `data:${p.inline_data.mime_type};base64,${p.inline_data.data}` } } : { type: 'text', text: p.text || '' });
  const messages = contents.map((c) => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts.some((p) => p.inline_data) ? c.parts.map(part) : c.parts.map((p) => p.text).join('\n') }));
  if (system) messages.unshift({ role: 'system', content: system });
  const r = await fetch(OWN() + '/chat/completions', {
    method: 'POST', headers: { 'Content-Type': 'application/json', ...(process.env.AI_API_KEY ? { Authorization: 'Bearer ' + process.env.AI_API_KEY } : {}) },
    body: JSON.stringify({ model: process.env.AI_MODEL || 'default', messages, temperature, ...(maxTokens ? { max_tokens: maxTokens } : {}), ...(json ? { response_format: { type: 'json_object' } } : {}) }), signal: AbortSignal.timeout(60000),
  });
  const d = await r.json().catch(() => ({}));
  const text = d.choices && d.choices[0] && d.choices[0].message && d.choices[0].message.content;
  if (!r.ok || !text) throw new Error('سيرفر النموذج: ' + ((d.error && d.error.message) || r.status));
  return String(text).trim();
}

// data URL صورة → صيغة Gemini (inline base64)
function dataUrlToInline(u) {
  const m = /^data:([^;,]+)(?:;[^,]*)?;base64,(.*)$/i.exec(u || '');
  return m ? { inline_data: { mime_type: m[1], data: m[2] } } : null;
}

async function callGemini(contents, { json = false, temperature = 0.4, system, maxTokens, lite = false, think = '', onUse } = {}) {
  if (OWN()) return callOwn(contents, { json, temperature, system, maxTokens });
  const key = KEY();
  if (!key) throw new Error('الذكاء الاصطناعي غير مفعّل: أضِف GEMINI_API_KEY في إعدادات Vercel');
  const body = {
    contents,
    generationConfig: {
      temperature,
      ...(json ? { responseMimeType: 'application/json' } : {}),
      ...(maxTokens ? { maxOutputTokens: maxTokens } : {}),
    },
  };
  if (system) body.systemInstruction = { parts: [{ text: system }] };
  // 🔁 لو الموديل مش موجود/اتلغى أو باقته المجانية خلصت، نجرّب اللي بعده تلقائياً
  const models = [...new Set([...(lite ? LITE_MODELS() : []), MODEL(), ...FALLBACK_MODELS])];
  let lastErr;
  for (const model of models) {
    // التفكير بيتحسب من نفس الحد في الموديلات الكبيرة، فمانقصّش ردها. وللبوتات بنقلّله علشان تكلفته
    const gen = body.generationConfig, small = /flash-lite/.test(model);
    if (maxTokens) gen.maxOutputTokens = small ? maxTokens : Math.max(maxTokens, 2048);
    if (think && /^gemini-3/.test(model) && !small) gen.thinkingConfig = { thinkingLevel: think }; else delete gen.thinkingConfig;
    const r = await fetch(`${BASE}/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    if (r.ok) {
      const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
      if (onUse && data.usageMetadata) { const u = data.usageMetadata; await onUse({ model, inTok: u.promptTokenCount || 0, outTok: (u.candidatesTokenCount || 0) + (u.thoughtsTokenCount || 0) }); }
      if (text) return text;
      lastErr = new Error('رد فاضي من ' + model);
      continue;
    }
    lastErr = new Error(`${model}: ${data.error?.message || r.status}`);
    console.error('[ai]', lastErr.message);
    // مفتاح غلط/مرفوض: مفيش فايدة نجرّب موديل تاني
    if (r.status === 400 && /api key/i.test(data.error?.message || '')) break;
    if (r.status === 401 || r.status === 403) break;
  }
  throw lastErr || new Error('فشل الاتصال بالذكاء الاصطناعي');
}

function parseJSON(text) {
  try { return JSON.parse(text); }
  catch { const m = text && text.match(/\{[\s\S]*\}/); return m ? JSON.parse(m[0]) : {}; }
}

// نص حر من برومبت
export async function aiText(prompt, opts = {}) {
  return callGemini([{ role: 'user', parts: [{ text: prompt }] }], opts);
}

// JSON من برومبت + صور اختيارية (data URLs) — للرؤية والاستخراج المنظّم
export async function aiJSON(prompt, images = [], opts = {}) {
  const parts = [{ text: prompt }];
  for (const u of images) { const inl = dataUrlToInline(u); if (inl) parts.push(inl); }
  const text = await callGemini([{ role: 'user', parts }], { json: true, temperature: 0, ...opts });
  return parseJSON(text);
}

// دردشة بصيغة OpenAI (messages[{role,content}]) → رد نصي
export async function aiChat(messages = [], opts = {}) {
  const system = messages.filter((m) => m.role === 'system').map((m) => m.content).join('\n') || undefined;
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: typeof m.content === 'string' ? m.content : '' }],
    }));
  return callGemini(contents, { system, ...opts });
}
