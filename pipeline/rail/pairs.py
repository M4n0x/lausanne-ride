#!/usr/bin/env python3
"""Photo | game side-by-side sheet for the rail layer.
  .venv/bin/python pipeline/rail/pairs.py <shot dir> <out.png> name=photo.jpg [...]
Photos live in reports/rail/ref/ (git-ignored, Wikimedia Commons; see reports/rail/README.md)."""
import os, sys
from PIL import Image, ImageDraw
W, H = 760, 507
def fit(im):
    r = max(W / im.width, H / im.height)
    im = im.resize((int(im.width * r + 0.5), int(im.height * r + 0.5)), Image.LANCZOS)
    x0, y0 = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x0, y0, x0 + W, y0 + H))
shot_dir, out = sys.argv[1], sys.argv[2]
rows = []
for arg in sys.argv[3:]:
    name, photo = arg.split('=')
    g = os.path.join(shot_dir, name + '.png'); p = os.path.join('reports/rail/ref', photo)
    if os.path.exists(g) and os.path.exists(p):
        rows.append((name, photo, fit(Image.open(p).convert('RGB')), fit(Image.open(g).convert('RGB'))))
sheet = Image.new('RGB', (2 * W + 10, len(rows) * (H + 24)), (15, 15, 15))
d = ImageDraw.Draw(sheet)
for i, (n, ph, a, b) in enumerate(rows):
    y = i * (H + 24)
    d.text((6, y + 5), f'{n}: photo {ph} (left) | game (right)', fill=(255, 255, 255))
    sheet.paste(a, (0, y + 24)); sheet.paste(b, (W + 10, y + 24))
sheet.save(out); print(out, len(rows))
