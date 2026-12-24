#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد api/_lib/acc-listings.js من ملفات الـ CSV اللي بتيجي من صاحب الموقع.

- النصوص (الوصف الطويل ومكان التركيب) بتتنقل بالحرف.
- الجاليري بيتولد من الصور اللي في assets/acc/<slug>/ بترتيب الـ role:
  القطعة لوحدها → تفصيلة → راكبة على العربية.
- قواعد ثابتة: مفيش صورة متكررة (ولا بين قطعتين)، مفيش مكان فاضي، أقصى ٤ صور،
  والقطعة اللي عندها صورة واحدة بس بتفضل على الشكل القديم (مفيش جاليري).

الاستخدام: python3 scripts/gen-acc-listings.py <csv> [csv2 ...]
"""
import csv, hashlib, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS = os.path.join(ROOT, 'assets', 'acc')
OUT = os.path.join(ROOT, 'api', '_lib', 'acc-listings.js')
MAX_PHOTOS = 4

ROLE_RANK = {
    'part on its own': 0,
    'part': 0,
    'detail': 1,
    'close detail': 1,
    'fitted on the car': 2,
    'fitted': 2,
}


def md5(path):
    with open(path, 'rb') as fh:
        return hashlib.md5(fh.read()).hexdigest()


def build(texts, photos):
    """texts: slug -> dict، photos: slug -> [(rank, order, filename)]"""
    # نفس الصورة على قطعتين: بتفضل لصاحبة الاسم المطابق، وإلا للأول أبجدياً
    owner = {}
    for slug in sorted(photos):
        for rank, order, name in photos[slug]:
            path = os.path.join(ASSETS, slug, name)
            if not os.path.isfile(path):
                continue
            h = md5(path)
            keep = owner.get(h)
            if keep is None:
                owner[h] = slug
            elif keep != slug:
                base = os.path.splitext(name)[0]
                if base == slug and base != keep:
                    owner[h] = slug

    out = {}
    for slug in sorted(set(list(texts.keys()) + list(photos.keys()))):
        t = texts.get(slug, {})
        folder = os.path.join(ASSETS, slug)
        entries = []          # (rank, order, filename, is_pack)
        if os.path.isdir(folder):
            pack = sorted(photos.get(slug, []), key=lambda x: (x[0], x[1]))
            for rank, order, name in pack:
                entries.append((rank, order, name, True))
            # أي صورة تانية في فولدر القطعة (part-01.jpg القديمة، car-01-location.jpg ...)
            pack_names = {name for _, _, name in pack}
            for name in sorted(os.listdir(folder)):
                if name in pack_names:
                    continue
                if not name.lower().endswith(('.jpg', '.jpeg', '.png', '.webp')):
                    continue
                if name.startswith('part'):
                    rank = 0      # صورة القطعة لوحدها
                elif name.startswith('car'):
                    rank = 2      # راكبة على العربية
                else:
                    rank = 1
                entries.append((rank, 100 + len(entries), name, False))

        ordered = []
        seen_hash = set()
        for rank, order, name, is_pack in sorted(entries, key=lambda x: (x[0], x[1])):
            path = os.path.join(folder, name)
            if not os.path.isfile(path):
                continue
            h = md5(path)
            if h in seen_hash:
                continue                      # نفس الصورة مرتين ممنوعة
            if is_pack and owner.get(h) != slug:
                continue                      # الصورة دي لمتجر تاني
            seen_hash.add(h)
            ordered.append((rank, '/assets/acc/%s/%s' % (slug, name)))

        # لو الصور أكتر من ٤: صورة من كل دور الأول، وبعدين نكمّل بالباقي
        groups = {}
        for rank, src in ordered:
            groups.setdefault(rank, []).append(src)
        picks = [groups[r][0] for r in sorted(groups)]
        chosen = set(picks)
        for rank, src in ordered:
            if len(picks) >= MAX_PHOTOS:
                break
            if src in chosen:
                continue
            picks.append(src)
            chosen.add(src)
        rank_of = {src: rank for rank, src in ordered}
        gallery = sorted(picks, key=lambda s: rank_of[s])[:MAX_PHOTOS]

        row = {
            'descriptionAr': t.get('descriptionAr', ''),
            'descriptionEn': t.get('descriptionEn', ''),
            'fitAr': t.get('fitAr', ''),
            'fitEn': t.get('fitEn', ''),
            'gallery': gallery if len(gallery) >= 2 else [],
        }
        if any([row['descriptionAr'], row['descriptionEn'], row['fitAr'], row['fitEn'], row['gallery']]):
            out[slug] = row
    return out


def main(paths):
    texts, photos = {}, {}
    for path in paths:
        with open(path, encoding='utf-8-sig', newline='') as fh:
            for i, r in enumerate(csv.DictReader(fh)):
                slug = (r.get('slug') or r.get('id') or '').strip()
                if not slug:
                    continue
                if r.get('photo_file'):
                    role = (r.get('role') or '').strip().lower()
                    photos.setdefault(slug, []).append((ROLE_RANK.get(role, 1), i, r['photo_file'].strip()))
                if r.get('description_ar') or r.get('fit_location_ar'):
                    texts[slug] = {
                        'descriptionAr': (r.get('description_ar') or '').strip(),
                        'descriptionEn': (r.get('description_en') or '').strip(),
                        'fitAr': (r.get('fit_location_ar') or '').strip(),
                        'fitEn': (r.get('fit_location_en') or '').strip(),
                    }

    rows = build(texts, photos)
    lines = [
        '// 📝 صفحات القطع: وصف طويل + مكان التركيب بالتفصيل + جاليري الصور.',
        '// الملف ده بيتولّد من scripts/gen-acc-listings.py — متعدّلوش بإيد.',
        '// النصوص منقولة بالحرف من الـ CSV، والجاليري من الصور الموجودة فعلاً في assets/acc/<slug>/.',
        'export const ACC_LISTINGS = {',
    ]
    for slug in sorted(rows):
        r = rows[slug]
        lines.append("  '%s': {" % slug)
        lines.append('    descriptionAr: %s,' % json.dumps(r['descriptionAr'], ensure_ascii=False))
        lines.append('    descriptionEn: %s,' % json.dumps(r['descriptionEn'], ensure_ascii=False))
        lines.append('    fitAr: %s,' % json.dumps(r['fitAr'], ensure_ascii=False))
        lines.append('    fitEn: %s,' % json.dumps(r['fitEn'], ensure_ascii=False))
        lines.append('    gallery: %s,' % json.dumps(r['gallery'], ensure_ascii=False))
        lines.append('  },')
    lines.append('};')
    lines.append('')
    with open(OUT, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(lines))
    multi = sum(1 for r in rows.values() if r['gallery'])
    print('wrote %s — %d products (%d with a gallery)' % (OUT, len(rows), multi))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
