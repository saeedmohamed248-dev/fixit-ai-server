// 🔄 رقم نسخة واحد لكل ملفات css/js في كل الصفحات (HTML + صفحات السيرفر)
// علشان مفيش صفحة تفضل شغالة بنسخة قديمة بعد النشر.
// التشغيل: npm run bump
import { readdir, readFile, writeFile } from 'fs/promises';
const root = new URL('..', import.meta.url);
const d = new Date();
const v = process.argv[2] || d.toISOString().slice(0, 16).replace(/[-T:]/g, '');
const files = (await readdir(root)).filter((f) => f.endsWith('.html'));
let n = 0;
for (const f of files) {
  const u = new URL(f, root), s = await readFile(u, 'utf8');
  const out = s.replace(/((?:href|src)="\/(?:css|js)\/[\w-]+\.(?:css|js))\?v=[\w]+/g, (_, a) => { n++; return `${a}?v=${v}`; });
  if (out !== s) await writeFile(u, out);
}
const pg = new URL('api/_lib/page.js', root), ps = await readFile(pg, 'utf8');
await writeFile(pg, ps.replace(/ASSET_V = 'v=[\w]+'/, `ASSET_V = 'v=${v}'`));
console.log(`✅ النسخة ${v} — ${n} رابط في ${files.length} صفحة + صفحات السيرفر`);
