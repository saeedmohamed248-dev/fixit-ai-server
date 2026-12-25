#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد api/_lib/acc-listings.js و api/_lib/acc-fixes.js من ملفات الـ CSV بتاعة صاحب الموقع.

- النصوص (الوصف الطويل ومكان التركيب) بتتنقل بالحرف.
- الجاليري بيتولد من الصور اللي في assets/acc/<slug>/ بترتيب الـ role:
  القطعة لوحدها → تفصيلة → راكبة على العربية.
- قواعد ثابتة: مفيش صورة متكررة (ولا بين قطعتين)، مفيش مكان فاضي، أقصى ٤ صور،
  والقطعة اللي عندها صورة واحدة بس بتفضل على الشكل القديم (مفيش جاليري).
- acc-fixes.js فيه تصحيحات الصفوف المخزنة (ماركة/موديل/شاسيه/سنوات/مكان التركيب/الاسم)
  من نفس الـ CSV، عشان تتحول لميجريشن في الـ API.

الاستخدام: python3 scripts/gen-acc-listings.py <csv> [csv2 ...]
"""
import csv, hashlib, json, os, re, sys

# 🚫 كلام عن طريقة الصنع (مسح/طباعة/3D/رندر...) ممنوع يوصل للعميل — التوليد بيقف لو لقاه
BANNED_COPY = re.compile(
    r'سكان|مسح|ماسح|scan|scanned|\b3d\b|ثري دي|طباع|مطبوع|\bطبع|برنت|\bprint|printed|برينتر|موديل ثلاثي|تصميم|\bcad\b|رندر|\brender|\bملف|\bstl\b',
    re.I)

try:
    from PIL import Image
except Exception:          # لو PIL مش موجود، بنكتفي بتطابق الملفات بالبايت
    Image = None

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REMOVED_JS = os.path.join(ROOT, 'api', '_lib', 'acc-removed.js')


def removed_slugs():
    """القطع المشالة نهائياً (acc-removed.js) — مش بتتولد لها صفحات ولا صور"""
    try:
        src = open(REMOVED_JS, encoding='utf-8').read()
        return set(re.findall(r"'([^']+)'", src))
    except Exception:
        return set()
ASSETS = os.path.join(ROOT, 'assets', 'acc')
OUT = os.path.join(ROOT, 'api', '_lib', 'acc-listings.js')
OUT_FIX = os.path.join(ROOT, 'api', '_lib', 'acc-fixes.js')
MAX_PHOTOS = 4

ROLE_RANK = {
    'part on its own': 0,
    'part': 0,
    'detail': 1,
    'close detail': 1,
    'fitted on the car': 2,
    'fitted': 2,
}


# 🚫 «مكان التركيب» اللي الـ CSV بيقول عليه مش متأكد منه: السطر بيتشال خالص
NOT_ESTABLISHED = ('غير محدد', 'not established', 'could not establish')


def md5(path):
    with open(path, 'rb') as fh:
        return hashlib.md5(fh.read()).hexdigest()


def dhash(path):
    """بصمة بصرية ٦٤ بت — بتكشف نفس الصورة لو اتعادت بإعادة ترميز أو قص بسيط"""
    if Image is None:
        return None
    try:
        with Image.open(path) as im:
            im = im.convert('L').resize((9, 8), Image.LANCZOS)
            px = list(im.getdata())
    except Exception:
        return None
    bits = 0
    for row in range(8):
        for col in range(8):
            left = px[row * 9 + col]
            right = px[row * 9 + col + 1]
            bits = (bits << 1) | (1 if left > right else 0)
    return bits


def same_picture(a, b, tol=6):
    if a is None or b is None:
        return False
    return bin(a ^ b).count('1') <= tol


def role_of(text):
    t = (text or '').lower()
    if 'part alone' in t or 'on its own' in t or 'on their own' in t:
        return 0
    if 'detail' in t or 'close up' in t or 'crop' in t:
        return 1
    if 'fitted' in t or 'in place' in t or 'in use' in t:
        return 2
    return 1


def roles_from_notes(notes):
    """'01.jpg part alone ...; 02.jpg fitted: ...' → {'01.jpg': 0, '02.jpg': 2}"""
    out = {}
    for part in re.split(r'[;\n]', notes or ''):
        m = re.match(r'\s*([\w.\-]+\.(?:jpe?g|png|webp))\b(.*)', part.strip(), re.I)
        if m:
            out[m.group(1)] = role_of(m.group(2))
    return out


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
        seen_visual = []
        for rank, order, name, is_pack in sorted(entries, key=lambda x: (x[0], x[1])):
            path = os.path.join(folder, name)
            if not os.path.isfile(path):
                continue
            h = md5(path)
            if h in seen_hash:
                continue                      # نفس الصورة مرتين ممنوعة
            if is_pack and owner.get(h) != slug:
                continue                      # الصورة دي لمتجر تاني
            vh = dhash(path)
            if any(same_picture(vh, prev) for prev in seen_visual):
                continue                      # نفس الصورة بإعادة ترميز/قص بسيط
            seen_hash.add(h)
            seen_visual.append(vh)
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


ORD_AR = {1: 'الأولى', 2: 'الثانية', 3: 'الثالثة', 4: 'الرابعة', 5: 'الخامسة',
          6: 'السادسة', 7: 'السابعة', 8: 'الثامنة'}


def model_ar(model):
    """اسم الموديل بالعربي — بيرجع '' لو مش عارف يترجمه (وقتها بنعرض اللاتيني معزول LTR)"""
    m = (model or '').strip()
    if not m:
        return ''
    if re.match(r'^MINI Hatch / MINI Cabrio \(1st generation\)$', m, re.I):
        return 'ميني هاتش / ميني كابريو (الجيل الأول)'
    multi = re.match(r'^([\d,\s]+)\s+Series and (.+)$', m)
    if multi:
        nums = [int(x) for x in re.findall(r'\d', multi.group(1))]
        words = [ORD_AR.get(n) for n in nums]
        if all(words):
            return 'الفئات ' + ' و'.join(words) + ' و' + multi.group(2).strip()
        return ''
    out = []
    for seg in [x.strip() for x in m.split(' / ') if x.strip()]:
        mm = re.match(r'^(\d) Series Touring(?: \(([^)]*)\))?$', seg)
        if mm:
            out.append('الفئة %s تورينج%s' % (ORD_AR.get(int(mm.group(1)), ''), (' (%s)' % mm.group(2)) if mm.group(2) else ''))
            continue
        mm = re.match(r'^(\d) Series(?: \(([^)]*)\))?(?: (sedan|coupe|convertible))?$', seg, re.I)
        if mm:
            body = 'الفئة %s' % ORD_AR.get(int(mm.group(1)), '')
            if mm.group(2):
                body += ' (%s)' % mm.group(2)
            if mm.group(3):
                body += ' ' + {'sedan': 'سيدان', 'coupe': 'كوبيه', 'convertible': 'كابريو'}[mm.group(3).lower()]
            out.append(body)
            continue
        return ''          # فيه جزء مش مترجم — نسيب الموديل كله لاتيني
    return ' / '.join(out)


def short_fit(text):
    """مكان التركيب المختصر = أول جزء قبل الشرطة"""
    t = (text or '').strip()
    for sep in (' - ', ' – ', ' — '):
        if sep in t:
            return t.split(sep, 1)[0].strip()
    return t


def years_range(text):
    """'E36 1990-2000; E39 1995-2003' → (1990, 2003)"""
    found = re.findall(r'((?:19|20)\d{2})\s*[-–—]\s*((?:19|20)\d{2})', text or '')
    if not found:
        return None
    starts = [int(a) for a, _ in found]
    ends = [int(b) for _, b in found]
    return min(starts), max(ends)


# 🚫 كلمات ممنوعة على العميل: «بديل/بديلة/بدائل» و«مش أصلية» ومقارنة بالأصلي.
# النص بييجي من الـ CSV، فبنتصرف في الصياغة بس ونفس المعنى يفضل زي ما هو.
BANNED_PHRASES = [
    ('وده بديل بنفس المقاس بيركب', 'وده بيركب بنفس المقاس'),
    ('وده بديل بنفس المقاس', 'وده بنفس المقاس بيركب'),
    ('وده بديل بنفس الشكل والانحناءة', 'وده بنفس الشكل والانحناءة'),
    ('وده بديل بنفس القفلة', 'وده بنفس القفلة'),
    ('وده بديل بيمسك', 'وده بيمسك'),
    ('وده دراع بديل بيمسك', 'وده دراع بيمسك'),
    ('ودي بديل بتركب مكانها وتمسك', 'ودي بتركب مكانها وتمسك'),
    ('ودي بديل بتركب مكانها', 'ودي بتركب مكانها'),
    ('ودي بديل بتركب مكانه وتمسك', 'ودي بتركب مكانه وتمسك'),
    ('ودي بديل بتركب مكانه', 'ودي بتركب مكانه'),
    ('ودي بديل بنفس المقاس بيركب', 'ودي بنفس المقاس، بيركب'),
    ('ودي بديل بنفس المقاس', 'ودي بنفس المقاس'),
    ('ودي بديل بتقفل', 'ودي بتقفل'),
    ('بديل للبلف الأصلي رقم', 'بيركب مكان البلف الأصلي رقم'),
    ('أو تبقى بديل له', 'أو تشتغل مكانه'),
    ('والقطعة دي بديل بيمسك', 'والقطعة دي بتمسك'),
    ('الكلبسات دي بديل بمسمار', 'الكلبسات دي بمسمار'),
    ('قطعة بديلة للأصلية', 'قطعة بتركب في مكان القطعة الأصلية'),
    ('مش قطعة أصلية', ''),
    ('مش أصلية', ''),
    ('بديل مؤقت للقطعة رقم', 'بيركب مكان القطعة رقم'),
    ('بديل للقطعة رقم', 'بيركب مكان القطعة رقم'),
    ('بديل للقطعة', 'بيركب مكان القطعة'),
    ('غطا بديل لمواسير', 'غطا لمواسير'),
    ('بديلة لرقم BMW 13411705564', 'بتركب مكان رقم BMW 13411705564'),
    ('بديل للقطعة الأصلية', 'بتركب مكان القطعة الأصلية'),
    ('إنسيرت بديل للقطعة البلاستيك', 'إنسيرت للقطعة البلاستيك'),
    ('بديل لرقم 52 10 1 945 442', 'بيركب مكان رقم 52 10 1 945 442'),
    ('بديل لرقم 62121377617', 'بتركب مكان رقم 62121377617'),
    ('كليبس بديل لكليبسات التريم', 'كليبس لكليبسات التريم'),
    ('كليبس بديل للكليبسات اللي بتتكسر', 'كليبس للكليبسات اللي بتتكسر'),
    ('كليبس بديل لكابل فتحة التكييف', 'كليبس لكابل فتحة التكييف'),

    ('كاوتشة بديلة لرقم BMW 35411152744', 'كاوتشة بتركب مكان رقم BMW 35411152744'),
    ('بديلة لرقم BMW 61219387574', 'بتركب مكان رقم BMW 61219387574'),
    ('بديل لرقم OE 7141855', 'بيركب مكان رقم OE 7141855'),
    ('بديل لرقم BMW 61131369832', 'بيركب مكان رقم BMW 61131369832'),
    ('بديل لرقم 51117048253', 'بيركب مكان رقم 51117048253'),
    ('دراع فتح الكابوت بديل لرقم BMW 51231868556', 'دراع فتح الكابوت لرقم BMW 51231868556'),
    ('بديل لرقم 11151276485', 'بيركب مكان رقم 11151276485'),
    ('بديل للغطا اللي بيتكسر', 'بيركب مكان الغطا اللي بيتكسر'),
    ('زرار صوت بديل لراديو BMW CD43', 'زرار صوت لراديو BMW CD43'),
    ('وأصعب حاجة تلاقي بداله', 'وأصعب حاجة تلاقيه لوحده'),
    ('كاب سنتر بديل لكاب الجنط الأصلي في MINI R50 وR52 وR53، عشان تغيره بسعر أرخص أو تلونه على مزاجك.',
     'كاب سنتر للجنط في MINI R50 وR52 وR53، عشان تغيره أو تلونه على مزاجك.'),
    ('دي بديل بيتطبع TPU', 'دي بتركب مكانها والخامة TPU'),
    ('دي بديل بيركب في نفس الخرم', 'دي بتركب في نفس الخرم'),
    ('بديلة للجلب البلاستيك', 'بتركب مكان الجلب البلاستيك'),

    ('كليبس بديل لتثبيت حبل الرف الخلفي', 'كليبس لتثبيت حبل الرف الخلفي'),
    ('جلبة مطاطية بديلة لقاعدة حساس', 'جلبة مطاطية لقاعدة حساس'),
    ('مقبض بديل لكرنك فتحة السقف', 'مقبض لكرنك فتحة السقف'),
    ('حبل بديل لطبة البنزين', 'حبل لطبة البنزين'),
    ('كليبس تريم بديل لرقم', 'كليبس تريم لرقم'),
    ('شريطة بديلة لطبة البنزين', 'شريطة لطبة البنزين'),
    ('تريم بديل لكيس الفتيس', 'تريم لكيس الفتيس'),
    ('بديل للكليبس الأزرق في تابلوه MINI R53', 'كليبس أزرق لبانل تابلوه MINI R53'),
    ('وده بديل بيمسكها', 'وده بيمسكها'),
    ('وده بديل بيدخل', 'وده بيدخل'),
    ('وده بديل بيركب', 'وده بيركب'),
    ('ده بديل بيدخل', 'ده بيدخل'),
    ('دي بديل بنفس المقاس', 'دي بنفس المقاس'),
    ('دي بديل بتركب', 'دي بتركب'),
    ('ده بديل بيركب', 'ده بيركب'),
]

# 🚫 نفس القواعد على النص الإنجليزي: مفيش طباعة/طابعة، ولا مقارنة بسعر الوكيل، ولا «نسخة من الأصل»
EN_PHRASES = [
    ('Print the bracket in a high temperature material, not PLA.', 'The bracket needs a high temperature material, not PLA.'),
    ('A winged MINI badge to print and fit in place of a worn one.', 'A winged MINI badge that fits in place of a worn one.'),
    ('Print it in black PETG.', 'It is black PETG.'),
    ('printed in TPU.', 'in TPU.'),
    ('The author printed transparent PLA and added foam around the edges against moisture.',
     'It is transparent PLA, with foam around the edges against moisture.'),
    ('print it in PETG for the heat.', 'best in PETG for the heat.'),
    ('Print it in PETG at 60% infill or more.', 'It is PETG.'),

    ('and printed in ASA.', 'and it is ASA.'),
    ('The original goes brittle with engine heat; print this one in ASA or PC.',
     'The original goes brittle with engine heat; this one is best in ASA or PC.'),
    ('Print it in PETG, ABS, ASA or PC.', 'Best in PETG, ABS, ASA or PC.'),
    ('Print it in ABS.', 'It is ABS.'),
    ('Print it in 95A TPU; the author says he is not sure how long it lasts because that area runs hot.',
     'It is 95A TPU; the author says he is not sure how long it lasts because that area runs hot.'),
    ('print at full infill, ideally in ABS.', 'ideally in ABS.'),
    ('The author printed PETG on a textured plate.', 'It is PETG.'),
    ('Print it in TPU.', 'It is TPU.'),
    ('Print both parts in place if your printer is accurate enough.', ''),
    ("The author printed TPU at full infill; you may need to scale it to your printer's tolerance.",
     'It is TPU; you may need to scale it to fit.'),
    ('Print it in PETG at full infill, on its side with supports.', 'It is PETG.'),
    ('print this one only in a high temperature material.', 'use a high temperature material only.'),
    ('Print it in PETG.', 'It is PETG.'),
    ('these are printed in TPU.', 'these are TPU.'),
    ('Print it in 95A TPU.', 'It is 95A TPU.'),
    ('so you can swap them cheaply or colour match', 'so you can swap them or colour match'),

    ('Best in TPU with plenty of infill.', 'Best in TPU.'),
    ('They sit snug on a well calibrated print, and a pull-off tool is included so you can take them off without marking the wheel.',
     'They sit snug, and a pull-off tool is included so you can take them off without marking the wheel.'),
    ('Print the holder with spacers in different heights to match whichever clip broke',
     'The holder comes with spacers in different heights to match whichever clip broke'),
    ('Best printed in TPU.', 'Best in TPU.'),
    ('Print it in ABS or PETG for the heat.', 'Best in ABS or PETG for the heat.'),
    ('Print it in TPU at full infill, no supports.', 'It is TPU.'),
    ('The original clip snaps; print in PETG or stronger, on its side with supports.',
     'The original clip snaps; PETG or stronger.'),
    ('Print it in TPU.', 'It is TPU.'),
    ('The dealer does not sell the trim on its own; the official fix is a whole shift lever kit.', ''),
    ('The author printed ASA first, then TPU, which does not crack or squeak.',
     'It is TPU, so it does not crack or squeak.'),
    ('and this is a copy of the original shape and curve that presses back into place.',
     'and this has the same shape and curve and presses back into place.'),
    ('The original breaks or goes missing and costs a lot from the dealer; this fits in its place',
     'The original breaks or goes missing; this fits in its place'),
    ('Print it in PETG.', 'It is PETG.'),
    ('Print it in ASA so it takes the sun.', 'It is ASA so it takes the sun.'),
    ('After printing, drill the centre hole with a 7.5 mm bit halfway from the visible side.',
     'The centre hole takes a 7.5 mm bit, drilled halfway from the visible side.'),
    ('of a BMW Z3, an exact copy of the factory part.', 'of a BMW Z3.'),
    ('and this fits the opening and closes it without paying dealer prices.',
     'and this fits the opening and closes it.'),
    ('so check yours before printing.', 'so check yours before fitting.'),
    ('on a BMW E90 xDrive, printed in TPU.', 'on a BMW E90 xDrive, in TPU.'),
    ('so you print the one that matches your car.', 'so pick the one that matches your car.'),
]

# 🚫 كلام عن الطباعة/الطابعة/3D ممنوع على العميل — بنسيب الخامة نفسها وبس
PRINT_PHRASES = [
    ('تطبع الكتيفة بمادة تستحمل الحرارة مش PLA.', 'الكتيفة لازم تكون من مادة تستحمل الحرارة، مش PLA.'),
    ('تطبعها TPU.', 'الخامة TPU.'),
    ('شعار MINI مجنح بيتطبع ويتلزق', 'شعار MINI مجنح بيتلزق'),
    ('يتطبع PETG أسود.', 'الخامة PETG أسود.'),
    ('وبتتطبع TPU.', 'والخامة TPU.'),
    ('المصمم طبعه PLA شفاف', 'المصمم عمله PLA شفاف'),
    ('يتطبع PETG عشان يستحمل الحرارة.', 'الخامة PETG عشان يستحمل الحرارة.'),
    ('يتطبع PETG بحشو 60% على الأقل.', 'الخامة PETG.'),

    ('وطبعه بـ ASA.', 'والخامة ASA.'),
    ('تطبعها TPU 95A.', 'الخامة TPU 95A.'),
    ('بيتطبع TPU 95A،', 'الخامة TPU 95A،'),
    ('الأفضل تطبعه ASA أو PC عشان يستحمل.', 'الأفضل ASA أو PC عشان يستحمل.'),
    ('يتطبع PETG أو ABS أو ASA أو PC.', 'الخامة PETG أو ABS أو ASA أو PC.'),
    ('يتطبع ABS.', 'الخامة ABS.'),
    ('يتطبع بحشو كامل ويفضل ABS.', 'ويفضل ABS.'),
    ('المصمم عمله PETG على بليتة خشنة.', 'المصمم عمله PETG.'),
    ('تطبعها TPU.', 'الخامة TPU.'),
    (' تطبع القطعتين مع بعض لو الطبعة دقيقة.', ''),
    ('المصمم طبعه TPU بحشو 100%؛ ممكن تحتاج تكبره أو تصغره حسب دقة الطبعة.',
     'الخامة TPU؛ وممكن تحتاج تكبره أو تصغره حسب المقاس.'),
    ('بيتطبع PETG بحشو كامل وعلى جنبه مع دعامات.', 'الخامة PETG.'),
    ('لازم تطبعه بمادة تستحمل الحرارة العالية.', 'لازم خامة تستحمل الحرارة العالية.'),
    ('تطبعها PETG.', 'الخامة PETG.'),

    ('الأفضل TPU بحشو عالي.', 'الخامة TPU.'),
    ('بتطبع القطعة ومعاها سبيسرات', 'القطعة بتيجي معاها سبيسرات'),
    ('الأفضل تتطبع TPU.', 'الأفضل تكون من TPU.'),
    ('الجزء العلوي بيتطبع PETG', 'الجزء العلوي PETG'),
    ('الأفضل تتطبع ABS أو PETG', 'الأفضل تكون من ABS أو PETG'),
    ('بيتطبع TPU بحشو كامل ومن غير دعامات.', 'الخامة TPU.'),
    ('يتطبع PETG أو أقوى، والأفضل على جنبه مع دعامات.', 'الخامة PETG أو أقوى.'),
    ('تطبعها TPU.', 'الخامة TPU.'),
    ('المصمم طبعه ASA وشغّل، وبعدين TPU وبقى شبه مستحيل يتكسر ومش بيرن.',
     'معمول من TPU، فشبه مستحيل يتكسر ومش بيرن.'),
    ('ريش الفتحة. بيتطبع بـ PETG.', 'ريش الفتحة، والخامة PETG.'),
    ('xDrive، بتتطبع TPU.', 'xDrive، الخامة TPU.'),
    ('تغطيه تاني. تتطبع بـ ASA عشان تستحمل الشمس.', 'تغطيه تاني، والخامة ASA عشان تستحمل الشمس.'),
]

# 🚫 جُمل مقارنة بسعر الوكيل/التوكيل: بتتشال خالص (صاحب الموقع طلب كوبي بأقل حاجة ومفيش مقارنات)
PRICE_CLAIMS = [
    ('التريم مش بيتباع لوحده من التوكيل، والحل الرسمي إنك تشتري طقم عصاية كامل.', ''),
    ('من غير ما تدفع تمن واحد من الوكالة', ''),
    ('من غير ما تدفع تمن الوكالة', ''),
    ('وسعره في التوكيل غالي', ''),
    ('وسعره في الوكالة غالي', ''),
    ('وسعرها في التوكيل غالي', ''),
    ('وسعرها في الوكالة غالي', ''),
    ('وسعره عند التوكيل غالي', ''),
    ('وسعره عند الوكالة غالي', ''),
    ('وسعرها عند التوكيل غالي', ''),
    ('وسعرها عند الوكالة غالي', ''),
]


def strip_price_claims(text):
    t = (text or '').strip()
    if not t:
        return ''
    for bad, good in PRICE_CLAIMS:
        if bad in t:
            t = t.replace(bad, good)
    for bad, good in PRINT_PHRASES:
        if bad in t:
            t = t.replace(bad, good)
    t = re.sub(r'\s*و\s*\.', '.', t)
    t = re.sub(r'\s+([،,.!؟:])', r'\1', t)
    t = re.sub(r'\s{2,}', ' ', t).strip()
    return t


# ملاحظة: مفيش شيل أعمى لكلمة «بديل» لوحدها — أي صياغة مش معروفة بتوقف التوليد
# (assert_clean تحت) عشان ما نطلعش عربي مكسور على الصفحة.


def sanitize_ar(text):
    """يشيل الكلمات الممنوعة من نص عربي جاي من الـ CSV (الصياغة تتغير، المعنى يفضل)."""
    t = (text or '').strip()
    if not t:
        return ''
    for bad, good in BANNED_PHRASES:
        if bad in t:
            t = t.replace(bad, good)
    t = re.sub(r'\s{2,}', ' ', t).strip()
    return t


def sanitize_en(text):
    t = (text or '').strip()
    if not t:
        return ''
    for bad, good in EN_PHRASES:
        if bad in t:
            t = t.replace(bad, good)
    return t


def assert_clean_en(slug, text):
    if re.search(r'\bprint(ed|er|ing)?\b|3D|dealer|agency price|copy of the original|exact copy', text or '', re.I):
        raise SystemExit('نص إنجليزي ممنوع لسه موجود في %s: %s' % (slug, text[:120]))


def assert_clean(slug, text):
    if re.search(r'بديل|بديلة|بدائل|مش أصلية|تطبع|يتطبع|بيتطبع|طباعة|مطبوع|برينتر|3D', text or ''):
        raise SystemExit('نص ممنوع لسه موجود في %s: %s' % (slug, text[:120]))


def chassis_list(text):
    out = []
    for part in re.split(r'[,/]', text or ''):
        c = part.strip().upper()
        if c and c not in out:
            out.append(c)
    return out


def main(paths):
    texts, photos, fixes = {}, {}, {}
    gone = removed_slugs()
    for path in paths:
        with open(path, encoding='utf-8-sig', newline='') as fh:
            for i, r in enumerate(csv.DictReader(fh)):
                slug = (r.get('slug') or r.get('id') or '').strip()
                if not slug or slug in gone:
                    continue
                fit_ar = (r.get('fit_location_ar') or '').strip()
                fit_en = (r.get('fit_location_en') or '').strip()
                gem = (r.get('fields_from_gemini') or '').lower()
                blank_fit = any(k in (fit_ar + ' ' + fit_en + ' ' + gem).lower() for k in NOT_ESTABLISHED)

                # 🖼️ صور: إما صف لكل صورة (photo_file + role) أو قائمة + notes
                if r.get('photo_file'):
                    role = (r.get('role') or '').strip().lower()
                    photos.setdefault(slug, []).append((ROLE_RANK.get(role, 1), i * 10, r['photo_file'].strip()))
                elif r.get('photos'):
                    noted = roles_from_notes(r.get('photo_notes'))
                    for j, name in enumerate([x.strip() for x in r['photos'].split(',') if x.strip()]):
                        photos.setdefault(slug, []).append((noted.get(name, 1), i * 10 + j, name))

                # 📝 النصوص
                if r.get('description_ar') or fit_ar:
                    d_ar = strip_price_claims(sanitize_ar(r.get('description_ar')))
                    f_ar = '' if blank_fit else strip_price_claims(sanitize_ar(fit_ar))
                    assert_clean(slug, d_ar)
                    assert_clean(slug, f_ar)
                    d_en = sanitize_en(r.get('description_en'))
                    f_en = '' if blank_fit else sanitize_en(fit_en)
                    assert_clean_en(slug, d_en)
                    assert_clean_en(slug, f_en)
                    texts[slug] = {
                        'descriptionAr': d_ar,
                        'descriptionEn': d_en,
                        'fitAr': f_ar,
                        'fitEn': f_en,
                    }

                # 🛠️ تصحيحات الصف المخزّن
                fix = {}
                if r.get('make'):
                    fix['carMake'] = r['make'].strip()
                if r.get('model'):
                    fix['carModel'] = r['model'].strip()
                ch = chassis_list(r.get('chassis'))
                if ch:
                    fix['chassis'] = ch
                yr = years_range(r.get('years'))
                if yr:
                    fix['yearFrom'], fix['yearTo'] = yr
                if fit_ar and not blank_fit:
                    fix['fitLocation'] = short_fit(fit_ar)
                if fix:
                    fixes[slug] = fix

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

    fix_lines = [
        '// 🛠️ تصحيحات الصفوف المخزّنة (ماركة/موديل/شاسيه/سنوات/مكان التركيب/الاسم).',
        '// الملف ده بيتولّد من scripts/gen-acc-listings.py — متعدّلوش بإيد.',
        '// الـ API بيطبّقها مرة واحدة على القطع المخزّنة (ميجريشن نسخة البذرة).',
        'export const ACC_FIXES = {',
    ]
    for slug in sorted(fixes):
        fix_lines.append("  '%s': %s," % (slug, json.dumps(fixes[slug], ensure_ascii=False)))
    fix_lines.append('};')
    fix_lines.append('')
    with open(OUT_FIX, 'w', encoding='utf-8') as fh:
        fh.write('\n'.join(fix_lines))

    multi = sum(1 for r in rows.values() if r['gallery'])
    print('wrote %s — %d products (%d with a gallery)' % (OUT, len(rows), multi))
    print('wrote %s — %d products with corrections' % (OUT_FIX, len(fixes)))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    main(sys.argv[1:])
