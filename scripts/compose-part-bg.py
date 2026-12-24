#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يجهّز صور القطع المقطوعة (02-part-white.jpg) لكروت المتجر:

   1. يحط الخلفية البيضاء على رمادي فاتح (أو أغمق لو القطعة نفسها فاتحة).
      الخلفية بتتحدد بالانتشار من حواف الصورة — مش بعتبة عامة — فالبياض اللي
      جوه القطعة ما بيتمسحش، والظل اللي في الصورة الأصلية بيفضل زي ما هو.
   2. يقصّ الصورة على القطعة نفسها (+ هامش) ويوسّطها في إطار 4:3 بنفس الرمادي،
      عشان القطعة تبان كبيرة وواضحة في الكارت مش نقطة في نص صفحة بيضا.
   3. القطعة لو لونها فسفوري (أزرق/أخضر) — بنحوّلها أسود/رمادي غامق بنفس الشكل
      والنور والظل، عشان تبان قطعة بديلة عادية مش حاجة مطبوعة.

   التشغيل: python3 scripts/compose-part-bg.py
   (بيشتغل على النسخة الأصلية — خد نسخة احتياطية قبل ما تجرّبه تاني)
"""
import os
import sys

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = os.path.join(ROOT, 'assets', 'acc')

MAGIC = (255, 0, 255)
LIGHT_BG = (233, 235, 240)
DARKER_BG = (208, 211, 219)
ASPECT = 4 / 3
# صور محتاجة قص يدوي (صورة المصدر فيها بقايا من العربية حوالين القطعة)
MANUAL_CROP = {
    # القطعة نفسها في يمين الصورة، وفيه بقايا من العربية حوالينها
    'early-model-fog-lamp-bracing-cover': (445, 275, 705, 655),
}
# قطع فاتحة جداً: بنفرض رمادي أغمق عشان حدودها تبان
MANUAL_BG = {
    'early-model-fog-lamp-bracing-cover': (208, 211, 219),
}
# قطع لونها دافي (أصفر/أحمر) — بنحوّل أي لون فيها لأسود، مش الأزرق والأخضر بس
WARM_PARTS = {
    'diesel-fuel-filter-outer-clip',
}
# صور مينفعش نلمس لونها: أحمر/أصفر جوه الصورة هو اللي بيوصّف القطعة
NO_RECOLOUR = {
    'front-seat-belt-bolt-cap',              # سهم أحمر على القطعة في مكانها
    'engine-oil-cap',                        # خلفية خضرا مش قطعة
}
# رمادي القطعة الغامق: من 14 (أغمق نقطة) لـ 92 (أعلى لمعة)
DARK_LO, DARK_HI = 14, 92


def recolour_bright(img, slug):
    """بيحوّل لون القطعة الفسفوري لأسود/رمادي غامق — الشكل والنور والظل زي ما هما.
       بيرجّع (الصورة, نسبة البكسلات اللي اتغيّرت)."""
    if slug in NO_RECOLOUR:
        return img, 0.0
    wide = slug in WARM_PARTS
    hsv = np.asarray(img.convert('HSV'), dtype=np.float32)
    H, S, V = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    hue = H * 360.0 / 255.0
    if wide:
        m = (S > 70) & (V > 50)
    else:                                    # أزرق · أخضر · سماوي · بنفسجي (بنسيب بشرة/خشب/نحاس)
        m = (hue >= 100) & (hue <= 300) & (S > 78) & (V > 40)
    frac = float(m.mean())
    if frac < 0.004:
        return img, 0.0
    alpha = np.clip((S - 70) / 60.0, 0, 1) * m
    target = DARK_LO + (V / 255.0) * (DARK_HI - DARK_LO)
    arr = np.asarray(img, dtype=np.float32)
    a = alpha[..., None]
    out = arr * (1 - a) + target[..., None] * a
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), round(frac * 100, 1)


def background_mask(img):
    work = img.copy()
    w, h = work.size
    for c in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)]:
        if sum(work.getpixel(c)) / 3 > 200:
            ImageDraw.floodfill(work, c, MAGIC, thresh=40)
    diff = ImageChops.difference(work, Image.new('RGB', work.size, MAGIC)).convert('L')
    return diff.point(lambda v: 255 if v < 8 else 0).filter(ImageFilter.GaussianBlur(1.4))


def part_bbox(img, mask, slug):
    if slug in MANUAL_CROP:
        return MANUAL_CROP[slug]
    m = np.asarray(mask, dtype=np.uint8) > 200          # 255 = خلفية
    part = ~m
    if part.sum() < 50:
        return None
    rows = part.sum(1) / max(1, part.shape[1])
    cols = part.sum(0) / max(1, part.shape[0])
    def span(profile, n):
        idx = np.where(profile > 0.012)[0]
        if not len(idx):
            idx = np.where(profile > profile.max() * 0.3)[0]
        return int(idx[0]), int(idx[-1]) + 1
    x0, x1 = span(cols, img.size[0])
    y0, y1 = span(rows, img.size[1])
    # هامش 10%
    px, py = int((x1 - x0) * 0.10), int((y1 - y0) * 0.10)
    return (max(0, x0 - px), max(0, y0 - py), min(img.size[0], x1 + px), min(img.size[1], y1 + py))


def pad_to_aspect(img, bg):
    w, h = img.size
    if w / h > ASPECT:                      # عريضة → نزوّد فوق وتحت
        nw, nh = w, int(round(w / ASPECT))
    else:                                    # طويلة → نزوّد يمين وشمال
        nw, nh = int(round(h * ASPECT)), h
    canvas = Image.new('RGB', (nw, nh), bg)
    canvas.paste(img, ((nw - w) // 2, (nh - h) // 2))
    return canvas


def process(path, slug, dry=False):
    img = Image.open(path).convert('RGB')
    img, recol = recolour_bright(img, slug)
    mask = background_mask(img)
    m = np.asarray(mask, dtype=np.uint8) > 127
    if m.mean() < 0.05:
        if not dry and recol:
            img.save(path, 'JPEG', quality=90, optimize=True, progressive=True)
        return {'path': slug, 'skip': 'مفيش خلفية فاتحة', 'recolour_pct': recol}
    arr = np.asarray(img, dtype=np.float32)
    part = arr[~m]
    lum = float((part @ np.array([0.299, 0.587, 0.114], dtype=np.float32)).mean()) if part.size else 255
    bg = MANUAL_BG.get(slug) or (DARKER_BG if lum > 196 else LIGHT_BG)

    out = Image.composite(Image.new('RGB', img.size, bg), img, mask)
    box = part_bbox(img, mask, slug)
    if box:
        out = out.crop(box)
    out = pad_to_aspect(out, bg)
    if out.size[0] > 1400:                   # نحافظ على حجم معقول
        out = out.resize((1400, int(1400 / ASPECT)), Image.LANCZOS)
    if not dry:
        out.save(path, 'JPEG', quality=90, optimize=True, progressive=True)
    return {'path': slug, 'bg_pct': round(float(m.mean()) * 100, 1), 'recolour_pct': recol, 'part_lum': round(lum),
            'bg': 'أغمق' if bg == DARKER_BG else 'فاتح', 'crop': box, 'out': out.size}


def main():
    dry = '--dry' in sys.argv
    # slugs بعد الشرطة = صور مجهّزة برة المشروع (كتالوج) → مش بنلمسها
    skip = {a for a in sys.argv[1:] if not a.startswith('-')}
    targets = []
    for slug in sorted(os.listdir(BASE)):
        d = os.path.join(BASE, slug)
        if not os.path.isdir(d):
            continue
        for f in sorted(os.listdir(d)):
            if f.startswith('02-part-'):
                targets.append((os.path.join(d, f), slug))
    targets = [(p, s) for p, s in targets if s not in skip]
    for path, slug in targets:
        print(process(path, slug, dry=dry))
    print(f'\n✅ {len(targets)} صورة{" (بدون حفظ)" if dry else ""}')


if __name__ == '__main__':
    main()
