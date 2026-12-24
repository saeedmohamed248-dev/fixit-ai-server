#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يبني ملف بيانات قسم «اكسسوارات وكلبس» من ملفات CSV بتاعة المتجر
   وينسخ صور كل قطعة لمجلد assets/acc/<slug>/ بأسماء ملفاتها الأصلية.

   التشغيل:  python3 scripts/import-shop-csv.py <مجلد الدفعة> [<مجلد الدفعة> ...]
   مثال:     python3 scripts/import-shop-csv.py /downloads/shopzip /downloads/batch2/batch_21_147

   كل مجلد دفعة فيه shop_products.csv + مجلد صور لكل قطعة.
   الدفعة الأولى: الصور في shop_images/<slug>/ والأسماء في عمود files، والـ slug في الـ CSV.
   الدفعة التانية: الصور في <slug>/ والأسماء في عمود images، والـ slug في internal_notes.csv.

   ملاحظة: النصوص العربية بتتكتب زي ما هي في الـ CSV بالحرف — مفيش أي تعديل.
"""
import csv
import json
import os
import re
import shutil
import sys

from seed_copy import clean_seed_copy

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets', 'acc')
SEED_JS = os.path.join(ROOT, 'api', '_lib', 'acc-seed.js')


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


def clean_oem(v):
    """«not stated» في المصدر = الرقم مش مذكور → بنسيبها فاضية والصفحة بتقول «غير مذكور»"""
    t = (v or '').strip()
    return '' if t.lower() in ('not stated', 'n/a', '-', '') else t


# 🔁 ملفات اسمها بيقول حاجة والصورة نفسها بتقول حاجة تانية — اتصلّحت بالعين:
#    • غطا (fog-lamp): «01-location» هي صورة القطعة النضيفة على أبيض،
#      و«02-part-white» صورة على ورقة مكتوب عليها بالقلم → مش بتنزل الموقع.
#    • طبة مسمار الحزام: «01-location» رسم تخطيطي من كتالوج (مش صورة)،
#      و«02-part-bench» صورة القطعة في مكانها على العربية → هي اللي بتنزل.
IMAGE_FIX = {
    'early-model-fog-lamp-bracing-cover': {'part': '01-location.jpg', 'place': ''},
    'front-seat-belt-bolt-cap': {'part': '', 'place': '02-part-bench.jpg'},
}

# 🚫 صور «02-part» اللي مش صورة قطعة خالص: صورة جوه العربية، أو رسم تخطيطي،
#    أو إيد شايلة القطعة. القطعة بتظهر بصورتها في مكانها بس — مفيش صورة غلط
#    بتتسمّى «القطعة البديلة».
DROP_PART_IMAGE = {
    'classic-bmw-glovebox-damper-pin',          # الدفعة 1: سكرين سلايسر
    'front-seat-side-cover-fastener',           # الدفعة 1: سكرين سلايسر
    'right-headlight-support-bracket',          # الدفعة 1: سكرين سلايسر
    # الدفعة 2
    'amps-cup-position-device-mount',
    'automatic-gear-indicator-bezel',
    'blaupunkt-frankfurt-radio-trim-bezel',
    'bwm-e46-windshield-washer-filter-strainer-holder',
    'center-armrest-latch',
    'centre-console-cable-pass-through-blank',
    'classic-bmw-battery-retaining-spacer',
    'classic-bmw-clip-in-gear-knob-set',
    'convertible-hardtop-covers-for-bmw-e46',
    'door-mirror-wiring-bottom-cover',
    'e28-glovebox-mount-reinforcement-bracket',
    'e31-rhd-e60-m5-shifter-retrofit-cover',
    'e34-rear-reflector-retaining-clip',
    'e34-sunroof-control-headliner-cover',
    'e9x-m3-manual-shifter-boot-retaining-clips',
    'e92-seat-belt-presenter-extension-hook',
    'einstiegsleiste-clip-for-bmw-e46',
    'extended-seatbelt-guide-repair',
    'fog-light-air-vent',
    'front-tow-point-cap',
    'fuel-cap-retaining-lanyard',
    'g30-g31-washer-fluid-filler-funnel',
    'glovebox-latch-strike-plate',
    'headlight-washer-nozzle-ball',
    'ignition-lock-trim-ring',
    'kidney-grill-clip-replacement',
    'late-model-manual-sunroof-knob',
    'late-steering-column-lower-pad',
    'luggage-compartment-jack-mount-cap',
    'm20-windshield-washer-reservoir-cap',
    'manual-clutch-pedal-stop-set',        # صورة كراسي العربية مش القطعة
    'mirror-glass-carrier-plate',
    'new-style-strut-mount-dust-cap',
    'parking-brake-nook-storage-insert',
    'pioneer-gm-d1004-bmw-e46-bracket',
    'rear-carpet-cover-broken-clip-holder-repair',
    'removable-centre-console-armrest',
    'rhd-f30f31f32-quad-lock-vent-mount',
    'seat-rail-and-seat-belt-nut-cover',
    'seatbelt-guide-repair-sleeve',
    'stowed-wind-deflector-mount-set',
    'spare-wheel-retaining-cover-and-holder',
    'sunroof-cable-retaining-clip',
    'sunroof-wind-deflector-stop-repair',
    'touring-side-cover-latch-striker',
    'wheel-housing-service-flap-clip',
    'windshield-cowl-access-plug',
    'windshield-cowl-seal-repair',
    'wiper-clip',
    'e28-518i-m10-throttle-linkage-nipple',
    'e39-door-mirror-adjustment-pin',
    'extended-wireless-charger-slider',
    'f11-touring-left-cargo-cover-coupling',
    'first-aid-compartment-carpet-clip',
    'folding-top-hydraulic-motor-relocation-mount',
}


PHOTO_ROOTS = []        # كل المجلدات اللي ممكن تكون فيها صور قطعة (الدفعات بتتقسّم)


def find_folder(slug):
    for root in PHOTO_ROOTS:
        d = os.path.join(root, slug)
        if os.path.isdir(d):
            return d
    return ''


def read_batch(folder):
    """بيرجّع ليستة صفوف موحّدة من مجلد دفعة (شكل الدفعة 1 أو 2 أو 2a/2b)"""
    rows = list(csv.DictReader(open(os.path.join(folder, 'shop_products.csv'), encoding='utf-8-sig')))
    if not rows:
        return []
    if 'image_for_shop' in rows[0]:
        # الدفعة الجديدة: مفيش rank ومفيش slug في الـ CSV — الـ slug في internal_notes.csv
        # بالترتيب، والصفوف هي اللي sellable=True بس (الباقي مش موجود خالص).
        notes = [n for n in csv.DictReader(open(os.path.join(folder, 'internal_notes.csv'), encoding='utf-8-sig'))
                 if n.get('sellable', 'True').strip().lower() == 'true']
        if len(notes) != len(rows):
            raise SystemExit(f'⚠️ {folder}: {len(rows)} صف مقابل {len(notes)} ملاحظة sellable — الترتيب مش مضمون')
        out = []
        for r, n in zip(rows, notes):
            files = [f.strip() for f in (r.get('all_images') or '').split(';') if f.strip()]
            main = (r.get('image_for_shop') or '').strip()
            out.append({'slug': n['slug'].strip(), 'row': r, 'folder': '',
                        'part': main if main in files else (files[0] if files else ''),
                        'place': next((f for f in files if f.startswith('01-')), ''),
                        'size': (r.get('size_mm') or '').strip(),
                        'condition': (r.get('condition_ar') or '').strip()})
        return out
    if 'slug' in rows[0]:                       # الدفعة 1
        out = []
        for r in rows:
            slug = r['slug'].strip()
            files = [f.strip() for f in (r.get('files') or '').split(';') if f.strip()]
            out.append({'slug': slug, 'row': r, 'folder': os.path.join(folder, 'shop_images', slug),
                        'part': next((f for f in files if f.startswith('02-')), ''),
                        'place': next((f for f in files if f.startswith('01-')), ''),
                        'size': '', 'condition': ''})
        return out
    # الدفعة 2: الـ slug في internal_notes.csv على نفس الـ rank
    notes = {}
    np_ = os.path.join(folder, 'internal_notes.csv')
    if os.path.exists(np_):
        for n in csv.DictReader(open(np_, encoding='utf-8-sig')):
            notes[n['rank'].strip()] = n
    out = []
    for r in rows:
        n = notes.get(r['rank'].strip())
        if not n or n.get('included', 'yes').strip().lower() == 'no':
            continue                            # الصفوف المستبعدة مش بتنزل الموقع خالص
        slug = n['slug'].strip()
        files = [f.strip() for f in (r.get('images') or '').split(';') if f.strip()]
        out.append({'slug': slug, 'row': r, 'folder': os.path.join(folder, slug),
                    'part': next((f for f in files if f.startswith('02-')), ''),
                    'place': next((f for f in files if f.startswith('01-')), ''),
                    'size': (r.get('size_mm') or '').strip(),
                    'condition': (r.get('condition_ar') or '').strip()})
    return out


def main():
    folders = sys.argv[1:]
    if not folders:
        print('استخدم: python3 scripts/import-shop-csv.py <مجلد الدفعة> [...]')
        return 1

    PHOTO_ROOTS.extend(folders)
    items = []
    for f in folders:
        if os.path.exists(os.path.join(f, 'shop_products.csv')):
            items += read_batch(f)

    # صفوف مكرّرة بنفس الـ slug: بنسيب اللي فيه رقم OEM حقيقي ونشيل «not stated»
    best = {}
    for it in items:
        k = it['slug']
        if k not in best or (not clean_oem(best[k]['row']['oem']) and clean_oem(it['row']['oem'])):
            best[k] = it
    items = list(best.values())
    items.sort(key=lambda x: (int(x['row']['rank']) if str(x['row']['rank']).isdigit() else 0,
                              x['slug']))

    used_ids, products = {}, []
    for it in items:
        slug, r = it['slug'], it['row']
        pid = slug
        if pid in used_ids:                     # نفس الـ slug مرتين (صف مكرر في الـ CSV)
            pid = f"{slug}-{used_ids[slug] + 1}"
        used_ids[slug] = used_ids.get(slug, 0) + 1

        part, place = it['part'], it['place']
        if slug in DROP_PART_IMAGE:
            part = ''
        if slug in IMAGE_FIX:
            part = IMAGE_FIX[slug]['part']
            place = IMAGE_FIX[slug]['place']
        it['folder'] = it['folder'] or find_folder(slug)
        have = set(os.listdir(it['folder'])) if it['folder'] and os.path.isdir(it['folder']) else set()
        part = part if part in have else ''
        place = place if place in have else ''

        dest = os.path.join(ASSETS, pid)
        os.makedirs(dest, exist_ok=True)
        for f in (part, place):
            if f:
                shutil.copy2(os.path.join(it['folder'], f), os.path.join(dest, f))
        keep = {f for f in (part, place) if f}
        for f in os.listdir(dest):
            if f.lower().endswith(('.jpg', '.jpeg', '.png')) and f not in keep:
                os.remove(os.path.join(dest, f))

        yf, yt = years(r['years'])
        products.append({
            'id': pid,
            'name': r['name_ar'].strip(),
            'nameEn': r['name_en'].strip(),
            'carMake': r['make'].strip(),
            'carModel': r['model'].strip(),
            'chassis': chassis(r['chassis']),
            'yearFrom': yf,
            'yearTo': yt,
            'oem': clean_oem(r['oem']),
            # 🔴 السعر مش موجود في الـ CSV — بنسيب 0 = «السعر عند الطلب» لحد ما صاحب المتجر يحدده
            'price': 0,
            'description': clean_seed_copy(r['desc_ar']),
            'fitLocation': r['where_ar'].strip(),
            'sizeMm': it['size'],               # المقاسات من الـ CSV (الدفعة 1 مفيهاش)
            'condition': clean_seed_copy(it['condition']),   # النص المخزّن من غير كلام «بديل»
            'material': '',                     # الخامة مش مذكورة في المصدر
            'imagePrinted': f'/assets/acc/{pid}/{part}' if part else '',
            'imageInPlace': f'/assets/acc/{pid}/{place}' if place else '',
            'sourceUrl': (r.get('link') or '').strip(),
            'madeToOrder': True,
            'active': True,
            'demo': False,
            'sort': int(r['rank']) if str(r['rank']).isdigit() else 0,
            'createdAt': '2026-12-24T00:00:00.000Z',
        })
        print(f"{products[-1]['sort']:>3} {pid[:38]:38} {'part' if part else '----'} {'place' if place else '-----'} · {yf}-{yt}")

    header = """// 🧩 بيانات قسم «اكسسوارات وكلبس» — مولّدة من shop_products.csv (scripts/import-shop-csv.py)
// النصوص العربية منقولة بالحرف من الملف، ومفيش أي قيمة مخترعة:
//   • السعر مش موجود في المصدر → 0 = «السعر عند الطلب» لحد ما يتحدد من لوحة التحكم
//   • الخامة مش موجودة في المصدر → فاضية (والصفحة بتخفي السطر)
//   • «not stated» في المصدر → فاضية والصفحة بتقول «غير مذكور»
//   • sourceUrl = لينك المصدر اللي في الـ CSV (للمراجعة الداخلية في اللوحة)
export const ACC_SEED = """
    with open(SEED_JS, 'w', encoding='utf-8') as f:
        f.write(header + json.dumps(products, ensure_ascii=False, indent=2) + ';\n')
    print(f"\n✅ {len(products)} قطعة → {SEED_JS}")
    print(f"🖼️  الصور → {ASSETS}/<slug>/")
    return 0


if __name__ == '__main__':
    sys.exit(main())
