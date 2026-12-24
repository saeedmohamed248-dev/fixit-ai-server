#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد api/_lib/acc-corrections.js من ملفات تصحيحات البيانات (slug/field/current_value/corrected_value).

- القيمة بتتكتب بالحرف زي ما هي في corrected_value (مفيش إعادة صياغة).
- corrected_value فاضي = الحقل بيتشال خالص من الصف (مش بنكتب بديل ولا شرطة).
- بيطبع أي slug مش موجود في البذرة عشان يتراجع.

الاستخدام: python3 scripts/gen-acc-corrections.py <csv> [csv2 ...]
"""
import csv, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'api', '_lib', 'acc-corrections.js')
SEED = os.path.join(ROOT, 'api', '_lib', 'acc-seed.js')

# اسم العمود في الـ CSV → اسم الحقل في صف القطعة
FIELD_MAP = {
    'name': 'name',
    'name_en': 'nameEn',
    'nameen': 'nameEn',
    'make': 'carMake',
    'model': 'carModel',
    'chassis': 'chassis',
    'yearfrom': 'yearFrom',
    'yearto': 'yearTo',
    'fitlocation': 'fitLocation',
    'fit_location': 'fitLocation',
    'sizemm': 'sizeMm',
    'size_mm': 'sizeMm',
    'description': 'description',
    'price': 'price',
    'oem': 'oem',
    'material': 'material',
}
NUMERIC = {'yearFrom', 'yearTo', 'price'}

# ✋ كلمات ممنوعة على وش الموقع (بديل/بديلة/بدائل، كلام الطبع والطابعة، مقارنة بالتوكيل)
#    القيمة الأصلية بتتكتب بالحرف، ولو فيها كلمة ممنوعة بتتصلّح هنا قبل ما تتكتب.
TEXT_REWRITES = [
    ('بديلة لرقم BMW 13411705564', 'بتركب مكان رقم BMW 13411705564'),
    ('بديل للقطعة الأصلية', 'بتركب مكان القطعة الأصلية'),
    ('إنسيرت بديل للقطعة البلاستيك', 'إنسيرت للقطعة البلاستيك'),
    ('بديل لرقم 52 10 1 945 442', 'بيركب مكان رقم 52 10 1 945 442'),
    ('بديل لرقم 62121377617', 'بتركب مكان رقم 62121377617'),
    ('كليبس بديل لكليبسات التريم', 'كليبس لكليبسات التريم'),
    ('كليبس بديل للكليبسات اللي بتتكسر', 'كليبس للكليبسات اللي بتتكسر'),
    ('كليبس بديل لكابل فتحة التكييف', 'كليبس لكابل فتحة التكييف'),
    ('تطبع الكتيفة بمادة', 'الكتيفة لازم تكون من مادة'),
    ('تطبعها TPU.', 'الخامة TPU.'),
    ('شعار MINI مجنح بيتطبع ويتلزق', 'شعار MINI مجنح بيتلزق'),
    ('يتطبع PETG أسود.', 'الخامة PETG أسود.'),
    ('وبتتطبع TPU.', 'والخامة TPU.'),
    ('المصمم طبعه PLA شفاف', 'المصمم عمله PLA شفاف'),
    ('يتطبع PETG عشان يستحمل الحرارة.', 'الخامة PETG عشان يستحمل الحرارة.'),
    ('يتطبع PETG بحشو 60% على الأقل.', 'الخامة PETG.'),
]


def clean_text(v):
    for a, b in TEXT_REWRITES:
        v = v.replace(a, b)
    return v

# ✋ تصحيحات مش جاية من ملف — صور البطاقة في الشبكة لازم تطابق صورة الجاليري الأولى
# (الصورة القديمة اللي كانت مربوطة بالصف هي نفسها صورة تانية أو ملهاش علاقة بالقطعة)
EXTRA_CORRECTIONS = {
    # ✋ قرار صاحب الموقع: الهوك ده للكوبيه E92 بس. المصدر بيتكلم عن الكوبيه،
    #    والتركيب غير المؤكد أسوأ من نطاق أضيق — فالشاسيه واسم الموديل على E92.
    'e92-seat-belt-presenter-extension-hook': {
        'chassis': ['E92'],
        'carModel': '3 Series Coupe (E92)',
    },
    'e60-e61-trailer-socket-mounting-bracket': {
        'imagePrinted': '/assets/acc/e60-e61-trailer-socket-mounting-bracket/01.jpg',
    },
    'side-repeater-electrical-connector-housing': {
        'imagePrinted': '/assets/acc/side-repeater-electrical-connector-housing/01.jpg',
        'imageInPlace': None,
    },
}


def seed_ids():
    try:
        s = open(SEED, encoding='utf-8').read()
        return set(re.findall(r'"id":\s*"([^"]+)"', s))
    except Exception:
        return set()


def main(paths):
    out, unknown, seen = {}, [], set()
    for path in paths:
        with open(path, encoding='utf-8-sig', newline='') as fh:
            for r in csv.DictReader(fh):
                slug = (r.get('slug') or r.get('id') or '').strip()
                field = (r.get('field') or '').strip()
                if not slug or not field:
                    continue
                key = FIELD_MAP.get(field.lower().replace(' ', ''))
                if not key:
                    unknown.append('%s: حقل مش معروف (%s)' % (slug, field))
                    continue
                raw = (r.get('corrected_value') or '').strip()
                seen.add(slug)
                out.setdefault(slug, {})
                if raw == '':
                    out[slug][key] = None          # الحقل بيتشال
                elif key == 'chassis':
                    out[slug][key] = [c.strip().upper() for c in raw.split(',') if c.strip()]
                elif key in NUMERIC:
                    try:
                        out[slug][key] = int(float(raw))
                    except ValueError:
                        unknown.append('%s: رقم غلط (%s=%s)' % (slug, field, raw))
                else:
                    out[slug][key] = clean_text(raw)

    for slug, fields in EXTRA_CORRECTIONS.items():
        out.setdefault(slug, {}).update(fields)

    ids = seed_ids()
    missing = sorted(s for s in seen if ids and s not in ids)

    lines = [
        '// 🛠️ تصحيحات بيانات من ملفات صاحب الموقع (slug/field/corrected_value).',
        '// الملف ده بيتولّد من scripts/gen-acc-corrections.py — متعدّلوش بإيد.',
        '// null = الحقل بيتشال خالص من الصف.',
        'export const ACC_CORRECTIONS = {',
    ]
    for slug in sorted(out):
        lines.append("  '%s': %s," % (slug, json.dumps(out[slug], ensure_ascii=False)))
    lines.append('};')
    lines.append('')
    with open(OUT, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines))
    print('wrote %s — %d products' % (OUT, len(out)))
    if missing:
        print('⚠️ مش موجودين في البذرة:', ', '.join(missing))
    if unknown:
        for u in unknown:
            print('⚠️', u)


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
