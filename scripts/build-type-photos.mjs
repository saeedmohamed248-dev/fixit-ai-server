// 🖼️ يبني خريطة صور القطع من دفعة "نوع القطعة" (type batch):
// الـ CSV فيه صف لكل منتج: sku, type_key, photo_file, source_page_url …
// صورة واحدة لكل نوع قطعة، فبترفع مرة واحدة بس وبتتكتب لكل الـ SKUs اللي من نفس النوع.
// الاستخدام: node scripts/build-type-photos.mjs <mapping.csv> <image-dir> [--skip a.jpg,b.jpg]
// القاعدة: كل صف لازم يكون فيه sku + type_key + photo_file موجود. الصور المرفوضة بتتطبع ومش بتتكتب.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const csvPath = args[0];
const imgDir = args[1];
const skipArg = args.find((a) => a.startsWith('--skip='));
const skip = new Set((skipArg ? skipArg.slice(7) : '').split(',').map((s) => s.trim()).filter(Boolean));
if (!csvPath || !imgDir) { console.error('usage: node scripts/build-type-photos.mjs <mapping.csv> <image-dir> [--skip=a.jpg,b.jpg]'); process.exit(1); }
const CLOUD = process.env.CLOUDINARY_CLOUD_NAME || 'gbooxyif';
const PRESET = process.env.CLOUDINARY_UPLOAD_PRESET || 'fixit_unsigned';

// CSV بسيط: الأعمدة اللي فيها فواصل محاطة بعلامات تنصيص
const parseLine = (line) => line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
const raw = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
const head = parseLine(raw.shift());
const col = (name) => head.indexOf(name);
const iSku = col('sku'), iType = col('type_key'), iFile = col('photo_file'), iSrc = col('source_page_url');
if (iSku < 0 || iFile < 0 || iType < 0) { console.error('mapping needs sku, type_key, photo_file'); process.exit(1); }

const rows = raw.map((l) => { const c = parseLine(l); return { sku: (c[iSku] || '').trim(), type: (c[iType] || '').trim(), file: (c[iFile] || '').trim(), src: (c[iSrc] || '').trim() }; }).filter((r) => r.sku);
const byFile = new Map();
for (const r of rows) {
  if (!r.file) { console.log('  no photo_file:', r.sku); continue; }
  if (skip.has(r.file)) continue;
  if (!byFile.has(r.file)) byFile.set(r.file, []);
  byFile.get(r.file).push(r);
}

const dataFile = 'api/_lib/parts-photos-data.js';
const mod = await import(path.resolve(dataFile) + '?t=' + Date.now());
const map = { ...(mod.PARTS_PHOTOS || {}) };
let applied = 0, skipped = [];

for (const [file, group] of byFile) {
  const fp = path.join(imgDir, file);
  if (!fs.existsSync(fp)) { skipped.push([file, 'image file not found']); continue; }
  const fd = new FormData();
  fd.set('upload_preset', PRESET);
  fd.set('file', new Blob([fs.readFileSync(fp)]), file);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!j.secure_url) { skipped.push([file, 'upload failed: ' + JSON.stringify(j).slice(0, 200)]); continue; }
  for (const row of group) {
    const prev = map[row.sku] || {};
    // بنكتب الصورة الجديدة بس لو مفيش صورة قديمة في الخريطة — مفيش استبدال لصورة موجودة
    if (prev.image) { skipped.push([row.sku, 'already in map']); continue; }
    map[row.sku] = { image: j.secure_url, imageSource: row.src, brandMatch: 'type-match', typeKey: row.type };
    applied++;
  }
  console.log('  uploaded', file, '->', group.length, 'skus');
}

const fields = (rec) => Object.keys(rec).map((k) => `${k}: ${JSON.stringify(rec[k])}`).join(', ');
const body = Object.keys(map).sort().map((k) => `  ${JSON.stringify(k)}: { ${fields(map[k])} },`).join('\n');
fs.writeFileSync(dataFile, `// 🖼️ خريطة صور القطع: SKU → { image, imageSource, brandMatch, typeKey?, reusedFrom? }\n// بتتولّد من دفعات المصادر بـ scripts/build-parts-photos.mjs و scripts/build-type-photos.mjs — متعدّلهاش بإيدك.\nexport const PARTS_PHOTOS = {\n${body}\n};\n`);
console.log('applied', applied, 'total keys', Object.keys(map).length, 'skipped', skipped.length);
if (skipped.length) console.log(skipped.map(([s, w]) => `  ${s}: ${w}`).join('\n'));
