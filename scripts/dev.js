// سيرفر تجريبي محلي يحاكي Vercel: الملفات الثابتة + كل مسارات api/ + قواعد vercel.json
// (redirects / rewrites / headers) — علشان اللي يشتغل هنا يشتغل زيه بالظبط على الموقع.
// التشغيل: npm run dev ثم افتح http://localhost:3000
import http from 'http';
import { readFile } from 'fs/promises';
import { extname, join, normalize } from 'path';
import { fileURLToPath } from 'url';

const root = fileURLToPath(new URL('..', import.meta.url));
const PORT = process.env.PORT || 3000;

// قيم تجريبية للتشغيل المحلي — على Vercel لازم تضبطها من Environment Variables
if (!process.env.ADMIN_TOKEN) {
  process.env.ADMIN_TOKEN = 'admin123';
  console.log('🔐 رمز لوحة التحكم المحلي: admin123');
}
if (!process.env.SYNC_SECRET) process.env.SYNC_SECRET = 'sync123';
// صفحات السيرفر بتقرا قالب الـ HTML من الموقع نفسه — محلياً العنوان http مش https
if (!process.env.SELF_ORIGIN) process.env.SELF_ORIGIN = `http://localhost:${PORT}`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

const { redirects = [], rewrites = [], headers = [] } = JSON.parse(await readFile(join(root, 'vercel.json'), 'utf8'));
// /parts/:c/:m → regex + أسماء المتغيرات (نفس طريقة Vercel في القواعد البسيطة اللي بنستخدمها)
function compile(source) {
  const keys = [];
  const rx = source.replace(/\./g, '\\.').replace(/:(\w+)(\([^)]*\))?/g, (_, k, only) => { keys.push(k); return only || '([^/]+)'; });
  return { rx: new RegExp('^' + rx + '$'), keys };
}
function matchRule(rule, url) {
  const { rx, keys } = (rule._c = rule._c || compile(rule.source));
  const m = url.pathname.match(rx);
  if (!m) return null;
  const params = {};
  keys.forEach((k, i) => { params[k] = m[i + 1]; });
  for (const h of rule.has || []) {
    if (h.type !== 'query' || !url.searchParams.has(h.key)) return null;
    const named = /\(\?<(\w+)>/.exec(h.value || '');
    if (named) params[named[1]] = encodeURIComponent(url.searchParams.get(h.key));
  }
  return params;
}
const fill = (dest, params) => dest.replace(/:(\w+)/g, (all, k) => (k in params ? params[k] : all));

const { default: apiHandler } = await import('../api/[...path].js');
const { default: waWebhook } = await import('../api/whatsapp-webhook.js');

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => {
      try { resolve(data ? JSON.parse(data) : {}); }
      catch { resolve({}); }
    });
  });
}

const server = http.createServer(async (req, res) => {
  let url = new URL(req.url, 'http://localhost');

  // محاكاة req/res بتوع Vercel
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (obj) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
  };
  res.send = (body) => res.end(body);

  for (const r of headers) if (new RegExp('^' + r.source + '$').test(url.pathname)) r.headers.forEach((h) => res.setHeader(h.key, h.value));
  for (const r of redirects) {
    const params = matchRule(r, url);
    if (!params) continue;
    res.writeHead(r.permanent ? 308 : 307, { Location: fill(r.destination, params) });
    return res.end();
  }

  // ملفات ثابتة (Vercel بيدوّر على الملف الأول وبعدين الـ rewrites)
  const sendFile = async (pathname) => {
    let p = normalize(decodeURIComponent(pathname === '/' ? '/index.html' : pathname)).replace(/^(\.\.[\/\\])+/, '');
    if (p.startsWith('/api/')) return false;
    try {
      const file = await readFile(join(root, p));
      res.setHeader('Content-Type', MIME[extname(p).toLowerCase()] || 'application/octet-stream');
      res.end(file);
      return true;
    } catch { return false; }
  };
  if (await sendFile(url.pathname)) return;

  for (const r of rewrites) {
    const params = matchRule(r, url);
    if (!params) continue;
    const dest = new URL(fill(r.destination, params), 'http://localhost');
    url.searchParams.forEach((v, k) => { if (!dest.searchParams.has(k)) dest.searchParams.set(k, v); });
    url = dest;
    break;
  }

  if (url.pathname.startsWith('/api/')) {
    req.query = Object.fromEntries(url.searchParams);
    const rest = url.pathname.slice(5).split('/').filter(Boolean);
    try {
      if (rest[0] === 'whatsapp-webhook') return await waWebhook(req, res);
      req.query.path = rest;
      req.body = await readBody(req);
      await apiHandler(req, res);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
    return;
  }
  if (await sendFile(url.pathname)) return;
  res.status(404);
  if (!(await sendFile('/404.html'))) res.end('Not found');
});

server.listen(PORT, () => {
  console.log(`✅ الموقع شغال على        http://localhost:${PORT}`);
  console.log(`🎛️ لوحة التحكم على       http://localhost:${PORT}/admin.html`);
  console.log('⏹️ للإيقاف: اضغط Ctrl+C');
});
