#!/usr/bin/env python3
"""Photo (left) | game (right) sheet for the hero-palud views.
  .venv/bin/python pipeline/hero-palud/pairs.py <shot dir> <out.png> name[:photo] ...
Photos: reports/hero-palud/ref/<photo>.jpg, else reports/realism/ref/<photo>.jpg. Photo and frame are fitted
(letterboxed, not cropped) into 640x480 cells so portrait photos keep their framing."""
import os, sys
from PIL import Image, ImageDraw
shots, out = sys.argv[1], sys.argv[2]
W, H = 640, 480
def fit(im):
    r = min(W / im.width, H / im.height)
    im = im.resize((int(im.width * r), int(im.height * r)), Image.LANCZOS)
    c = Image.new('RGB', (W, H), (15, 15, 15)); c.paste(im, ((W - im.width) // 2, (H - im.height) // 2)); return c
rows = []
for a in sys.argv[3:]:
    n, p = (a.split(':') + [a])[:2]
    ref = next((f for f in (f'reports/hero-palud/ref/{p}.jpg', f'reports/realism/ref/{p}.jpg') if os.path.exists(f)), None)
    g = os.path.join(shots, f'{n}.png')
    if ref and os.path.exists(g): rows.append((f'{n} vs {p}', fit(Image.open(ref).convert('RGB')), fit(Image.open(g).convert('RGB'))))
sheet = Image.new('RGB', (2 * W + 10, len(rows) * (H + 22)), (15, 15, 15))
d = ImageDraw.Draw(sheet)
for i, (n, a, b) in enumerate(rows):
    y = i * (H + 22); d.text((6, y + 5), n + ': photo (left) | game (right)', fill=(255, 255, 255))
    sheet.paste(a, (0, y + 22)); sheet.paste(b, (W + 10, y + 22))
sheet.save(out); print(out, len(rows))
