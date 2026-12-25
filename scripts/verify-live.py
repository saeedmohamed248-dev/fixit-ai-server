#!/usr/bin/env python3
# 📊 يقرا الأرقام الحية من fixitauto.parts بعد النشر (Vercel بياخد 60-100 ثانية).
# الاستخدام: python3 scripts/verify-live.py [--wait 100]
import json, subprocess, sys, time, random

wait = 0
if '--wait' in sys.argv:
    wait = int(sys.argv[sys.argv.index('--wait') + 1])
if wait:
    print(f'waiting {wait}s for Vercel…')
    time.sleep(wait)

def get(url):
    cb = random.randint(100000, 999999)
    sep = '&' if '?' in url else '?'
    out = subprocess.run(['curl', '-s', f'{url}{sep}cb={cb}'], capture_output=True, text=True, timeout=120).stdout
    return json.loads(out)

parts = get('https://www.fixitauto.parts/api/products')
if isinstance(parts, dict):
    parts = parts.get('products') or []
acc = get('https://www.fixitauto.parts/api/accessories?action=cards')
cards = acc.get('cards') if isinstance(acc, dict) else acc
cards = cards or []

p_total = len(parts)
p_img = sum(1 for r in parts if r.get('image'))
a_total = len(cards)
a_zero = sum(1 for c in cards if not c.get('price'))

print(f'parts {p_total}  with image {p_img}  without {p_total - p_img}')
print(f'accessories {a_total}  zero-price {a_zero}  to 900: {900 - a_total}')
