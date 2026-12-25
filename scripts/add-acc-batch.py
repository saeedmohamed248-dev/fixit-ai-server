#!/usr/bin/env python3
# 🧩 يضيف دفعة إكسسوارات كاملة في خطوة واحدة:
#   1) يحط صور القطع في assets/acc/<slug>/car-01.jpg (تصغير 1600 + JPEG q88)
#   2) يضيف صف لكل قطعة في api/_lib/acc-seed.js
#   3) يضيف الـslug في api/_lib/acc-added.js
#   4) يرفع SEED_VERSION ويكتب الملاحظة العربية في كومنت accessories.js
#
# الاستخدام:
#   python3 scripts/add-acc-batch.py batch.json [--photo-dir DIR] [--dry-run]
#
# شكل batch.json:
# {
#   "version_note": "دفعة bm32 (٥ قطع)",
#   "items": [
#     {"slug": "bmw-...", "name": "...", "nameEn": "...", "carMake": "BMW",
#      "carModel": "", "chassis": [], "yearFrom": null, "yearTo": null, "oem": "",
#      "description": "...", "fitLocation": "...", "sizeMm": "", "condition": "",
#      "material": "", "sourceUrl": "https://...", "photo": "file.jpg"}
#   ]
# }
# photo نسبي لمجلد --photo-dir. لو القطعة صورة موجودة خلاص في assets/acc، اكتب "photo": null.
import json, os, sys, re
from datetime import datetime

try:
    from PIL import Image
except ImportError:
    Image = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

SEED = 'api/_lib/acc-seed.js'
ADDED = 'api/_lib/acc-added.js'
ROUTES = 'api/_lib/routes/accessories.js'

AR_DIGITS = str.maketrans('0123456789', '٠١٢٣٤٥٦٧٨٩')
def ar(n):
    return str(n).translate(AR_DIGITS)

def fail(msg):
    print('ERROR:', msg)
    sys.exit(1)

args = [a for a in sys.argv[1:]]
dry = '--dry-run' in args
if dry: args.remove('--dry-run')
photo_dir = None
if '--photo-dir' in args:
    i = args.index('--photo-dir')
    photo_dir = args[i + 1]
    del args[i:i + 2]
if not args:
    fail('usage: add-acc-batch.py batch.json [--photo-dir DIR] [--dry-run]')
batch_path = args[0]

batch = json.load(open(batch_path, encoding='utf-8'))
items = batch.get('items') or []
note = (batch.get('version_note') or '').strip()
if not items:
    fail('no items in batch')
if not note:
    fail('version_note is required (Arabic note for the SEED_VERSION comment)')

seed_src = open(SEED, encoding='utf-8').read()
existing_ids = set(re.findall(r'"id":\s*"([^"]+)"', seed_src))

# ترتيب: نكمل بعد أكبر sort رقمي موجود
sorts = [int(m) for m in re.findall(r'"sort":\s*(\d+)', seed_src)]
next_sort = (max(sorts) if sorts else 0) + 1

now = datetime.now().astimezone()
created = now.replace(microsecond=0).isoformat()


# 🚫 كلام عن إزاي القطعة اتعملت (مسح/طباعة/3D...) ممنوع في أي نص بيظهر للعميل
BANNED_COPY = re.compile(
    r'سكان|مسح|ماسح|scan|scanned|\b3d\b|ثري دي|طباع|مطبوع|\bطبع|برنت|\bprint|printed|برينتر|موديل ثلاثي|تصميم|\bcad\b|رندر|\brender|\bملف|\bstl\b',
    re.I)

def banned_hits(item):
    bad = []
    for k in ('name', 'nameEn', 'description', 'fitLocation', 'material', 'sizeMm'):
        v = str(item.get(k) or '')
        m = BANNED_COPY.search(v)
        if m: bad.append(f'{item.get("slug") or "?"}: «{m.group(0)}» in {k}')
    return bad

errors = []
for it in items:
    slug = it.get('slug', '').strip()
    if not slug: errors.append('item without slug'); continue
    if slug in existing_ids: errors.append(f'{slug}: already in acc-seed')
    errors.extend(banned_hits(it))
    for k in ('name', 'nameEn', 'sourceUrl'):
        if not str(it.get(k) or '').strip(): errors.append(f'{slug}: missing {k}')
    if it.get('photo') and not photo_dir:
        errors.append(f'{slug}: photo given but no --photo-dir')
if errors:
    fail('\n  '.join(['batch has problems:'] + errors))

entries = []
added = []
for k, it in enumerate(items):
    slug = it['slug'].strip()
    d = os.path.join('assets', 'acc', slug)
    if it.get('photo'):
        src = os.path.join(photo_dir, it['photo'])
        if not os.path.exists(src):
            fail(f'{slug}: photo not found: {src}')
        if Image is None:
            fail('PIL missing, cannot process photos')
        os.makedirs(d, exist_ok=True)
        im = Image.open(src).convert('RGB')
        im.thumbnail((1600, 1600))
        if not dry:
            im.save(os.path.join(d, 'car-01.jpg'), 'JPEG', quality=88, optimize=True)
        print(f'  photo {it["photo"]} -> assets/acc/{slug}/car-01.jpg {im.size[0]}x{im.size[1]}')
    elif not os.path.exists(os.path.join(d, 'car-01.jpg')):
        fail(f'{slug}: no photo and no existing assets/acc/{slug}/car-01.jpg')

    entries.append({
        'id': slug,
        'name': it['name'],
        'nameEn': it['nameEn'],
        'carMake': it.get('carMake') or 'BMW',
        'carModel': it.get('carModel') or '',
        'chassis': it.get('chassis') or [],
        'yearFrom': it.get('yearFrom'),
        'yearTo': it.get('yearTo'),
        'oem': it.get('oem') or '',
        'price': 0,
        'description': it['description'],
        'fitLocation': it.get('fitLocation') or '',
        'sizeMm': it.get('sizeMm') or '',
        'condition': it.get('condition') or '',
        'material': it.get('material') or '',
        'imagePrinted': '',
        'imageInPlace': f'/assets/acc/{slug}/car-01.jpg',
        'sourceUrl': it['sourceUrl'],
        'madeToOrder': bool(it.get('madeToOrder', False)),
        'active': True,
        'demo': False,
        'sort': next_sort + k,
        'createdAt': created,
    })
    added.append(slug)

block = ''.join(json.dumps(e, ensure_ascii=False, indent=2) + ',\n' for e in entries)
start = seed_src.index('export const ACC_SEED = [')
i = seed_src.index('\n];', start)
if i < 0: fail('could not find end of ACC_SEED array')
head = seed_src[:i]
if not head.rstrip().endswith(','):
    head = head.rstrip() + ','
new_seed = head + '\n' + block + seed_src[i + 1:]

added_src = open(ADDED, encoding='utf-8').read()
ts = now.isoformat(timespec='minutes')
add_block = ''.join(f'  "{s}": "{ts}",\n' for s in added)
j = added_src.rfind('};')
if j < 0: fail('could not find end of acc-added map')
new_added = added_src[:j] + add_block + added_src[j:]

routes_src = open(ROUTES, encoding='utf-8').read()
m = re.search(r'const SEED_VERSION = (\d+); // (.*)', routes_src)
if not m: fail('could not find SEED_VERSION line')
ver = int(m.group(1))
new_ver = ver + 1
new_line = f'const SEED_VERSION = {new_ver}; // {m.group(2)}، {ar(new_ver)} = {note}'
new_routes = routes_src[:m.start()] + new_line + routes_src[m.end():]

print(f'\nitems: {len(entries)}  SEED_VERSION {ver} -> {new_ver}  note: {note}')
print('slugs:', ', '.join(added))

if dry:
    print('DRY RUN — nothing written')
    sys.exit(0)

open(SEED, 'w', encoding='utf-8').write(new_seed)
open(ADDED, 'w', encoding='utf-8').write(new_added)
open(ROUTES, 'w', encoding='utf-8').write(new_routes)
print('written')
