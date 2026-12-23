#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""يولّد صور مؤقتة (SVG) لقسم اكسسوارات وكلبس:
   - صورة «القطعة الأصلية في مكانها» (خطوط عربية مبسّطة + علامة على مكان التركيب)
   - صورة «القطعة المطبوعة» (رسم نظيف للقطعة على خلفية استوديو)
   الصور دي مؤقتة لحد ما صاحب المتجر يرفع صور حقيقية من لوحة التحكم.
"""
import os

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'acc')
os.makedirs(OUT, exist_ok=True)

ACC = '#2f33bf'
ACC2 = '#5b60ff'
DARK = '#0b1030'
LINE = '#9aa3c7'
FONT = "Tajawal, 'IBM Plex Sans Arabic', 'Segoe UI', sans-serif"

W, H = 800, 600


def frame(bg_from, bg_to, inner, label, chip=''):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" dir="rtl">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="{bg_from}"/><stop offset="1" stop-color="{bg_to}"/>
    </linearGradient>
    <linearGradient id="part" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="{ACC2}"/><stop offset="1" stop-color="{ACC}"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="{ACC2}" stop-opacity="0.55"/><stop offset="1" stop-color="{ACC2}" stop-opacity="0"/>
    </radialGradient>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M40 0H0V40" fill="none" stroke="#ffffff" stroke-opacity="0.05" stroke-width="1"/>
    </pattern>
  </defs>
  <rect width="{W}" height="{H}" fill="url(#bg)"/>
  <rect width="{W}" height="{H}" fill="url(#grid)"/>
  {inner}
  <g font-family="{FONT}">
    <rect x="24" y="24" width="250" height="40" rx="20" fill="#ffffff" fill-opacity="0.10"/>
    <text x="149" y="50" fill="#dfe3ff" font-size="18" font-weight="700" text-anchor="middle">{label}</text>
    {chip}
    <text x="776" y="566" fill="#ffffff" fill-opacity="0.45" font-size="15" text-anchor="end">صورة مؤقتة — تتبدّل بصورة حقيقية</text>
    <text x="24" y="566" fill="#ffffff" fill-opacity="0.55" font-size="17" font-weight="700">FixIt · اكسسوارات وكلبس</text>
  </g>
</svg>
'''


def marker(cx, cy, r=34):
    return f'''<g>
    <circle cx="{cx}" cy="{cy}" r="{r + 26}" fill="url(#glow)"/>
    <circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="#ffd166" stroke-width="3.5" stroke-dasharray="9 7"/>
    <circle cx="{cx}" cy="{cy}" r="7" fill="#ffd166"/>
  </g>'''


def caption(x, y, text, anchor='middle', w=None):
    w = w or (len(text) * 11 + 48)
    return (f'<rect x="{x - w/2:.0f}" y="{y - 30}" width="{w}" height="44" rx="22" fill="#050714" fill-opacity="0.78" stroke="#ffd166" stroke-opacity="0.35"/>'
            f'<text x="{x}" y="{y}" fill="#ffd166" font-size="19" font-weight="700" text-anchor="{anchor}" font-family="{FONT}">{text}</text>')


# ---------------- 1) كلبس شبكة التهوية — BMW F30 (واجهة العربية) ----------------
front_car = f'''<g fill="none" stroke="{LINE}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity="0.95">
  <path d="M150 400 L170 300 Q180 262 220 258 L580 258 Q620 262 630 300 L650 400"/>
  <path d="M170 300 L630 300"/>
  <rect x="196" y="300" width="150" height="80" rx="14"/>
  <rect x="454" y="300" width="150" height="80" rx="14"/>
  <path d="M196 340 H346 M454 340 H604"/>
  <rect x="150" y="400" width="500" height="70" rx="18"/>
  <path d="M186 418 H614" stroke-opacity="0.5"/>
  <circle cx="120" cy="430" r="26"/><circle cx="680" cy="430" r="26"/>
</g>
<path d="M356 300 h88 v80 h-88 z" fill="{ACC}" fill-opacity="0.22" stroke="{ACC2}" stroke-width="2.5" stroke-dasharray="6 6"/>'''

# ---------------- 2) كلبسات إكصدام خلفي — MINI R56 ----------------
rear_car = f'''<g fill="none" stroke="{LINE}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity="0.95">
  <path d="M150 390 L166 306 Q176 274 214 270 L586 270 Q624 274 634 306 L650 390"/>
  <path d="M168 320 H632"/>
  <rect x="210" y="286" width="120" height="58" rx="12"/>
  <rect x="470" y="286" width="120" height="58" rx="12"/>
  <path d="M150 390 H650 V452 Q400 476 150 452 Z"/>
  <path d="M226 414 H574" stroke-opacity="0.45"/>
  <circle cx="118" cy="420" r="24"/><circle cx="682" cy="420" r="24"/>
</g>
<path d="M596 386 h56 v34 h-56 z" fill="{ACC}" fill-opacity="0.22" stroke="{ACC2}" stroke-width="2.5" stroke-dasharray="6 6"/>'''

# ---------------- 3) قاعدة موبايل على فتحة التكييف — BMW F10 ----------------
vent = f'''<g fill="none" stroke="{LINE}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity="0.95">
  <rect x="150" y="150" width="500" height="330" rx="26"/>
  <rect x="210" y="210" width="380" height="150" rx="18"/>
  <path d="M210 250 H590 M210 290 H590 M210 330 H590"/>
  <path d="M300 210 V360 M400 210 V360 M500 210 V360" stroke-opacity="0.35"/>
  <circle cx="290" cy="418" r="30"/><circle cx="510" cy="418" r="30"/>
  <path d="M330 418 H470" stroke-opacity="0.5"/>
</g>
<g fill="none" stroke="{ACC2}" stroke-width="5" stroke-linecap="round">
  <path d="M470 300 h44 a18 18 0 0 1 18 18 v96"/>
  <rect x="470" y="392" width="82" height="120" rx="14" fill="{ACC}" fill-opacity="0.28"/>
  <path d="M488 412 h46 v80 h-46 z" fill="none" stroke="{ACC2}" stroke-width="3"/>
</g>'''

# ---------------- 4) كلبس كرتيرة سفلي — BMW E90 ----------------
under = f'''<g fill="none" stroke="{LINE}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round" opacity="0.95">
  <path d="M120 300 Q400 220 680 300 L680 470 Q400 540 120 470 Z"/>
  <path d="M190 330 Q400 268 610 330" stroke-opacity="0.45"/>
  <path d="M190 440 Q400 500 610 440" stroke-opacity="0.45"/>
  <circle cx="250" cy="352" r="16"/><circle cx="550" cy="352" r="16"/>
  <circle cx="330" cy="470" r="16"/><circle cx="470" cy="470" r="16"/>
</g>
<path d="M596 330 h54 v54 h-54 z" fill="{ACC}" fill-opacity="0.22" stroke="{ACC2}" stroke-width="2.5" stroke-dasharray="6 6"/>'''


def printed_clip(x, y, s=1.0, rot=0):
    return f'''<g transform="translate({x},{y}) rotate({rot}) scale({s})">
    <path d="M-34 -44 h68 a12 12 0 0 1 12 12 v22 a12 12 0 0 1 -12 12 h-8 v30 l-26 22 -26 -22 v-30 h-8 a12 12 0 0 1 -12 -12 v-22 a12 12 0 0 1 12 -12 z"
      fill="url(#part)" stroke="#141858" stroke-width="3"/>
    <path d="M-22 -32 h44" stroke="#ffffff" stroke-opacity="0.55" stroke-width="5" stroke-linecap="round"/>
    <path d="M-14 -18 h28" stroke="#ffffff" stroke-opacity="0.28" stroke-width="4" stroke-linecap="round"/>
    <path d="M0 2 v30" stroke="#141858" stroke-width="3" stroke-opacity="0.55"/>
  </g>'''


def studio(inner, shadow_cx=400):
    return f'''<ellipse cx="{shadow_cx}" cy="470" rx="200" ry="34" fill="#000" fill-opacity="0.30"/>
  {inner}'''


def printed_frame(inner, chip_text):
    chip = f'''<rect x="520" y="24" width="256" height="40" rx="20" fill="{ACC}" fill-opacity="0.9"/>
    <text x="648" y="50" fill="#fff" font-size="17" font-weight="700" text-anchor="middle">{chip_text}</text>'''
    return frame('#12173d', '#080b22', inner, 'القطعة المطبوعة', chip)


def place_frame(inner, caption_text, cx, cy):
    return frame('#0e1338', '#070a1e', inner + marker(cx, cy) + caption(400, 512, caption_text), 'مكان التركيب في العربية')


files = {
    'acc1-place.svg': place_frame(front_car, 'مكان الكلبس — شبكة التهوية', 400, 340),
    'acc1-printed.svg': printed_frame(studio(printed_clip(400, 300, 2.6)), 'بتتطبع بالطلب'),
    'acc2-place.svg': place_frame(rear_car, 'مكان الكلبسات — الإكصدام الخلفي', 624, 402),
    'acc2-printed.svg': printed_frame(''.join(
        f'<ellipse cx="{400 + dx}" cy="{300 + dy + 74}" rx="46" ry="12" fill="#000" fill-opacity="0.28"/>' + printed_clip(400 + dx, 300 + dy, 1.25, 0)
        for dx, dy in [(-118, -78), (0, -84), (118, -78), (-118, 62), (0, 56), (118, 62)]
    ), 'طقم ٦ كلبسات'),
    'acc3-place.svg': place_frame(vent, 'القاعدة مركّبة على فتحة التكييف', 512, 440),
    'acc3-printed.svg': printed_frame(studio(f'''<g fill="none" stroke="#1b1f6b" stroke-width="2.5">
        <path d="M330 210 h60 a22 22 0 0 1 22 22 v120" fill="url(#part)" stroke-width="3"/>
        <rect x="330" y="352" width="150" height="150" rx="18" fill="url(#part)" stroke="#1b1f6b" stroke-width="3"/>
        <rect x="352" y="374" width="106" height="106" rx="10" fill="#0b1030" fill-opacity="0.35" stroke="#ffffff" stroke-opacity="0.35" stroke-width="2"/>
      </g>'''), 'قاعدة + ذراع'),
    'acc4-place.svg': place_frame(under, 'مكان الكلبس — الكرتيرة السفلية', 623, 357),
    'acc4-printed.svg': printed_frame(studio(printed_clip(400, 310, 2.3, 8)), 'خامة مقاومة للمياه'),
}

for name, svg in files.items():
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        f.write(svg)
    print('wrote', name, len(svg))
