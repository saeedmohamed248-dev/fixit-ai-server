#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يبني ملف بيانات قسم «اكسسوارات وكلبس» من CSV المتجر (shop_products.csv)
   وينسخ صور كل قطعة لمجلد assets/acc/<slug>/ بأسماء ملفاتها الأصلية.

   التشغيل:  python3 scripts/import-shop-csv.py <مجلد الـ zip المفكوك>
   مثال:     python3 scripts/import-shop-csv.py /downloads/shopzip

   ملاحظة: النصوص العربية بتتكتب زي ما هي في الـ CSV بالحرف — مفيش أي تعديل.
"""
import csv
import json
import os
import re
import shutil
import sys

SRC = sys.argv[1] if len(sys.argv) > 1 else '/downloads/shopzip'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets', 'acc')
SEED_JS = os.path.join(ROOT, 'api', '_lib', 'acc-seed.js')

csv_path = os.path.join(SRC, 'shop_products.csv')
rows = list(csv.DictReader(open(csv_path, encoding='utf-8-sig')))


def years(txt):
    """'2011–2019' → (2011, 2019) · سنة واحدة → (n, n) · غير كده (0, 0)"""
    t = (txt or '').replace('—', '–').strip()
    m = re.match(r'^(\d{4})\s*[–-]\s*(\d{4})$', t)
    if m:
        a, b = int(m.group(1)), int(m.group(2))
        return (a, b) if a <= b else (b, a)
    m = re.match(r'^(\d{4})$', t)
    if m:
        return int(m.group(1)), int(m.group(1))
    return 0, 0


def chassis(txt):
    """'E81 / E82, F20 / F21' → ['E81','E82','F20','F21'] — كل الأكواد، بدون تكرار"""
    # بنفصل بفاصلة، وجوه كل جزء بـ ' / ' (بمسافات) بس — عشان أكواد زي E36/7 تفضل كود واحد
    parts = []
    for chunk in re.split(r'[,،]', txt or ''):
        parts += re.split(r'\s+/\s+', chunk.strip())
    out = []
    for p in parts:
        c = p.strip().upper()
        if c and c not in out:
            out.append(c)
    return out


def images(slug, files):
    """بيرجّع (صورة القطعة, صورة المكان) من أسماء الملفات الموجودة فعلاً"""
    have = [f.strip() for f in (files or '').split(';') if f.strip()]
    folder = os.path.join(SRC, 'shop_images', slug)
    if os.path.isdir(folder):
        have = [f for f in have if os.path.exists(os.path.join(folder, f))] or sorted(os.listdir(folder))
    part = next((f for f in have if f.startswith('02-')), '')
    place = next((f for f in have if f.startswith('01-')), '')
    return part, place


products = []
for r in rows:
    slug = r['slug'].strip()
    yf, yt = years(r['years'])
    part, place = images(slug, r['files'])
    dest = os.path.join(ASSETS, slug)
    os.makedirs(dest, exist_ok=True)
    for f in (part, place):
        if not f:
            continue
        src = os.path.join(SRC, 'shop_images', slug, f)
        if os.path.exists(src):
            shutil.copy2(src, os.path.join(dest, f))
    p = {
        'id': slug,
        'name': r['name_ar'].strip(),
        'nameEn': r['name_en'].strip(),
        'carMake': r['make'].strip(),
        'carModel': r['model'].strip(),
        'chassis': chassis(r['chassis']),
        'yearFrom': yf,
        'yearTo': yt,
        'oem': r['oem'].strip(),
        # 🔴 السعر مش موجود في الـ CSV — بنسيب 0 = «السعر عند الطلب» لحد ما صاحب المتجر يحدده
        'price': 0,
        'description': r['desc_ar'].strip(),
        'fitLocation': r['where_ar'].strip(),
        'material': '',            # الخامة مش مذكورة في المصدر
        'imagePrinted': f'/assets/acc/{slug}/{part}' if part else '',
        'imageInPlace': f'/assets/acc/{slug}/{place}' if place else '',
        'sourceUrl': r['link'].strip(),
        'madeToOrder': True,
        'active': True,
        'demo': False,
        'sort': int(r['rank']) if str(r['rank']).isdigit() else 0,
        'createdAt': '2026-12-24T00:00:00.000Z',
    }
    products.append(p)
    print(f"{p['sort']:>2} {slug[:36]:36} imgs: {'part' if part else '----'} {'place' if place else '-----'} · {yf}-{yt} · {len(p['chassis'])} chassis")

header = """// 🖨️ بيانات قسم «اكسسوارات وكلبس» — مولّدة من shop_products.csv (scripts/import-shop-csv.py)
// النصوص العربية منقولة بالحرف من الملف، ومفيش أي قيمة مخترعة:
//   • السعر مش موجود في المصدر → 0 = «السعر عند الطلب» لحد ما يتحدد من لوحة التحكم
//   • الخامة مش موجودة في المصدر → فاضية (والصفحة بتخفي السطر)
//   • sourceUrl = لينك المصدر اللي في الـ CSV (للمراجعة الداخلية في اللوحة)
export const ACC_SEED = """
with open(SEED_JS, 'w', encoding='utf-8') as f:
    f.write(header + json.dumps(products, ensure_ascii=False, indent=2) + ';\n')

print(f'\n✅ {len(products)} قطعة → {SEED_JS}')
print(f'🖼️  الصور → {ASSETS}/<slug>/')
