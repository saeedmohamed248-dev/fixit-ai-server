#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""بيطبّق خريطة الصور المعتمدة (photo_mapping.csv + مجلد approved/) على بيانات القسم.

   التشغيل: python3 scripts/apply-approved-images.py /downloads/appr

   لكل قطعة في الخريطة:
     both        → صورة القطعة الأول، وصورة العربية تاني
     car-only    → صورة العربية بس
     part-only   → صورة القطعة بس
     no-usable-photo → القطعة بتتشال من الموقع خالص (مفيش علامة ولا أثر)
   أي قطعة في البيانات مش موجودة في الخريطة = مفيش صورة صالحة → بتتشال، واسمها بيتطبع.
"""
import csv
import json
import os
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets', 'acc')
SEED_JS = os.path.join(ROOT, 'api', '_lib', 'acc-seed.js')
SRC = sys.argv[1] if len(sys.argv) > 1 else '/downloads/appr'

mapping = {r['slug'].strip(): r for r in csv.DictReader(open(os.path.join(SRC, 'photo_mapping.csv'), encoding='utf-8-sig'))}

raw = open(SEED_JS, encoding='utf-8').read()
head, body = raw.split('export const ACC_SEED = ', 1)
products = json.loads(body.rstrip().rstrip(';'))

kept, dropped_no_row, dropped_no_photo, missing_files = [], [], [], []
for p in products:
    slug = p['id']
    row = mapping.get(slug)
    if row is None:
        dropped_no_row.append(slug)
        continue
    outcome = (row.get('outcome') or '').strip()
    if outcome == 'no-usable-photo':
        dropped_no_photo.append(slug)
        continue
    folder = os.path.join(SRC, 'approved', slug)
    car = next((f for f in sorted(os.listdir(folder)) if f.startswith('car-')), '') if os.path.isdir(folder) else ''
    part = next((f for f in sorted(os.listdir(folder)) if f.startswith('part-')), '') if os.path.isdir(folder) else ''
    if outcome == 'both' and not (car and part):
        missing_files.append((slug, outcome, car, part))
        continue
    if outcome == 'car-only' and not car:
        missing_files.append((slug, outcome, car, part))
        continue
    if outcome == 'part-only' and not part:
        missing_files.append((slug, outcome, car, part))
        continue
    if outcome not in ('both', 'car-only', 'part-only'):
        dropped_no_photo.append(slug)
        continue

    dest = os.path.join(ASSETS, slug)
    if os.path.isdir(dest):
        shutil.rmtree(dest)
    os.makedirs(dest, exist_ok=True)
    for f in (car, part):
        if f:
            shutil.copy2(os.path.join(folder, f), os.path.join(dest, f))
    p['imageInPlace'] = f'/assets/acc/{slug}/{car}' if car else ''
    p['imagePrinted'] = f'/assets/acc/{slug}/{part}' if part else ''
    kept.append(p)

# نشيل مجلدات القطع اللي اتشالت
keep_ids = {p['id'] for p in kept}
for d in sorted(os.listdir(ASSETS)):
    if os.path.isdir(os.path.join(ASSETS, d)) and d not in keep_ids:
        shutil.rmtree(os.path.join(ASSETS, d))

open(SEED_JS, 'w', encoding='utf-8').write(head + 'export const ACC_SEED = ' + json.dumps(kept, ensure_ascii=False, indent=2) + ';\n')

both = sum(1 for p in kept if p['imagePrinted'] and p['imageInPlace'])
caro = sum(1 for p in kept if p['imageInPlace'] and not p['imagePrinted'])
parto = sum(1 for p in kept if p['imagePrinted'] and not p['imageInPlace'])
print(f'✅ {len(kept)} قطعة · both {both} · car-only {caro} · part-only {parto}')
print(f'🗑️  مش في الخريطة خالص: {len(dropped_no_row)} → {dropped_no_row}')
print(f'🗑️  no-usable-photo: {len(dropped_no_photo)}')
if missing_files:
    print(f'⚠️  ملفات ناقصة: {missing_files}')
