#!/usr/bin/env python3
"""Contact sheet of screenshots: sheet.py out.jpg a.png b.png ... (2 columns, 640 px wide each)."""
import sys
from PIL import Image, ImageDraw
out, fs = sys.argv[1], sys.argv[2:]
W, Hh = 640, 400
rows = (len(fs) + 1) // 2
sheet = Image.new('RGB', (2 * W, rows * Hh)); d = ImageDraw.Draw(sheet)
for i, f in enumerate(fs):
    im = Image.open(f).convert('RGB'); im.thumbnail((W, Hh))
    x, y = (i % 2) * W, (i // 2) * Hh
    sheet.paste(im, (x, y)); d.text((x + 4, y + 4), f.split('/')[-1], fill=(255, 255, 0))
sheet.save(out, quality=85)
