#!/usr/bin/env python3
"""Photo | game pairs for the metro: pairs.py <shot dir> <out.png> name=photo.jpg ...
Photos in reports/metro/ref/ (git-ignored; Wikimedia Commons, see reports/metro/README.md)."""
import os, sys
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]
W, H = 760, 507
def fit(im):
    r = max(W / im.width, H / im.height)
    im = im.resize((int(im.width * r + .5), int(im.height * r + .5)), Image.LANCZOS)
    x0, y0 = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x0, y0, x0 + W, y0 + H))
rows = []
for a in sys.argv[3:]:
    n, ph = a.split('=')
    rows.append((n, fit(Image.open(f'reports/metro/ref/{ph}').convert('RGB')), fit(Image.open(os.path.join(d, n + '.png')).convert('RGB'))))
sheet = Image.new('RGB', (2 * W + 10, len(rows) * (H + 24)), (15, 15, 15)); g = ImageDraw.Draw(sheet)
for i, (n, a, b) in enumerate(rows):
    y = i * (H + 24)
    g.text((6, y + 5), f'{n}: real photo (left) | game (right)', fill=(255, 255, 255))
    sheet.paste(a, (0, y + 24)); sheet.paste(b, (W + 10, y + 24))
sheet.save(out)
