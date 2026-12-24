// 🖼️ يبني خريطة صور القطع من دفعة مصدر: مجلد فيه mapping.csv و images/<sku>.jpg
// الاستخدام: node scripts/build-parts-photos.mjs /path/to/batch-dir
// بيرفع الصور على Cloudinary (نفس حساب الموقع) وبيضيف/بيحدّث المفاتيح في api/_lib/parts-photos-data.js
// القاعدة: كل صف لازم يبقى فيه sku + ملف صورة موجود. الصفوف الناقصة بتتطبع ومش بتتكتب.
import fs from 'node:fs';
import path from 'node:path';

const dir = process.argv[2];
if (!dir) { console.error('usage: node scripts/build-parts-photos.mjs <batch-dir>'); process.exit(1); }
const CLOUD = process.env.CLOUDINARY_CLOUD_NAME || 'gbooxyif';
const PRESET = process.env.CLOUDINARY_UPLOAD_PRESET || 'fixit_unsigned';

const csvPath = path.join(dir, 'mapping.csv');
const rows = fs.readFileSync(csvPath, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean);
const head = rows.shift().split(',');
const col = (name) => head.indexOf(name);
const iSku = col('sku'), iFile = col('image_file'), iSrc = col('source_page'), iImg = col('image_url'), iBrand = col('brand_match');
if (iSku < 0 || iFile < 0) { console.error('mapping.csv needs sku and image_file'); process.exit(1); }
// 🏷️ من غير عمود brand_match الدفعة بترجع لصاحبها — مفيش تطبيق على العمياني
if (iBrand < 0) { console.error('REFUSED: mapping.csv has no brand_match column (exact | oem-only | none). Send the batch back.'); process.exit(2); }

const dataFile = 'api/_lib/parts-photos-data.js';
const mod = await import(path.resolve(dataFile) + '?t=' + Date.now());
const map = { ...(mod.PARTS_PHOTOS || {}) };
let added = 0, skipped = [];

for (const line of rows) {
  // CSV بسيط: الأعمدة اللي فيها فواصل محاطة بعلامات تنصيص
  const cells = line.match(/("([^"]|"")*"|[^,]*)(,|$)/g).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"'));
  const sku = (cells[iSku] || '').trim();
  const file = (cells[iFile] || '').trim();
  if (!sku || !file) { skipped.push([sku || '(no sku)', 'missing sku or file']); continue; }
  const fp = path.join(dir, 'images', file);
  if (!fs.existsSync(fp)) { skipped.push([sku, 'image file not found: ' + file]); continue; }
  const fd = new FormData();
  fd.set('upload_preset', PRESET);
  fd.set('file', new Blob([fs.readFileSync(fp)]), file);
  const r = await fetch(`https://api.cloudinary.com/v1_1/${CLOUD}/image/upload`, { method: 'POST', body: fd });
  const j = await r.json().catch(() => ({}));
  if (!j.secure_url) { skipped.push([sku, 'upload failed']); continue; }
  const bm = (cells[iBrand] || '').trim().toLowerCase();
  if (!['exact', 'type-match', 'oem-only', 'none'].includes(bm)) { skipped.push([sku, 'bad brand_match: ' + (bm || '(empty)')]); continue; }
  map[sku] = { image: j.secure_url, imageSource: (cells[iSrc] || cells[iImg] || '').trim(), brandMatch: bm };
  added++;
}

const body = Object.keys(map).sort().map((k) => `  ${JSON.stringify(k)}: { image: ${JSON.stringify(map[k].image)}, imageSource: ${JSON.stringify(map[k].imageSource)}, brandMatch: ${JSON.stringify(map[k].brandMatch || '')} },`).join('\n');
fs.writeFileSync(dataFile, `// 🖼️ خريطة صور القطع: SKU → { image, imageSource }\n// بتتولّد من دفعات المصادر بـ scripts/build-parts-photos.mjs — متعدّلهاش بإيدك.\nexport const PARTS_PHOTOS = {\n${body}\n};\n`);
console.log('added', added, 'total', Object.keys(map).length, 'skipped', skipped.length);
if (skipped.length) console.log(skipped.map(([s, w]) => `  ${s}: ${w}`).join('\n'));
