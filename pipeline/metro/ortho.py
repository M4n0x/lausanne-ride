#!/usr/bin/env python3
"""Orthophoto crop with the metro centrelines on top (verification aid).
usage: .venv/bin/python pipeline/metro/ortho.py x z size out.png   (local metres)"""
import sys, json, math
from PIL import Image, ImageDraw
x, z, size, out = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
M = json.load(open('public/data/imagery/manifest.json'))
px, mg = M['high']['px'], M['margin']
ppm = px / (250 + 2 * mg)
N = int(size * ppm)
img = Image.new('RGB', (N, N), (40, 40, 40))
x0, z0 = x - size / 2, z - size / 2
for cx in range(10):
    for cz in range(12):
        bx, bz = -1250 + 250 * cx - mg, -1500 + 250 * cz - mg
        if bx > x0 + size or bx + 258 < x0 or bz > z0 + size or bz + 258 < z0: continue
        try: t = Image.open(f'public/data/imagery/high/{cx}_{cz}.webp').convert('RGB')
        except Exception: continue
        img.paste(t, (int((bx - x0) * ppm), int((bz - z0) * ppm)))
d = ImageDraw.Draw(img)
try:
    data = json.load(open('public/data/metro/metro.json'))
    for L in data['lines']:
        for tr in L['tracks']:
            p, f = tr['pts'], tr['flags']
            for i in range(len(f) - 1):
                a = ((p[3*i] - x0) * ppm, (p[3*i+1] - z0) * ppm); b = ((p[3*i+3] - x0) * ppm, (p[3*i+4] - z0) * ppm)
                col = (255, 0, 160) if f[i] & 1 else (120, 120, 255)
                d.line([a, b], fill=col, width=2)
except Exception as e: print('no metro.json', e)
img.save(out)
