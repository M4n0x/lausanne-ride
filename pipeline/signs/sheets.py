#!/usr/bin/env python3
"""Contact sheets in pages of 6 (2 × 3, labelled): .venv/bin/python pipeline/signs/sheets.py <dir> [order.json]"""
import glob
import json
import os
import sys
from PIL import Image, ImageDraw

d = sys.argv[1]
if len(sys.argv) > 2:
    fs = [f'{d}/{v["name"]}.png' for v in json.load(open(sys.argv[2]))]
    fs = [f for f in fs if os.path.exists(f)]
else:
    fs = sorted(f for f in glob.glob(d + '/*.png') if '/page-' not in f and not f.endswith('sheet.png'))
for k in range(0, len(fs), 6):
    W = Image.new('RGB', (1600, 1350))
    for i, f in enumerate(fs[k:k + 6]):
        im = Image.open(f).convert('RGB').resize((800, 450))
        ImageDraw.Draw(im).text((6, 4), os.path.basename(f)[:-4], fill=(255, 255, 0))
        W.paste(im, ((i % 2) * 800, (i // 2) * 450))
    W.save(f'{d}/page-{k // 6 + 1}.png')
print((len(fs) + 5) // 6, 'pages')
