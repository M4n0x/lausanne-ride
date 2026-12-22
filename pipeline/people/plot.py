#!/usr/bin/env python3
"""Debug map of people.bin.gz: edges coloured by expected density, anchors as dots.
  .venv/bin/python pipeline/people/plot.py x0 z0 x1 z1 out.png"""
import gzip, struct, sys
from pathlib import Path
from PIL import Image, ImageDraw
ROOT = Path(__file__).resolve().parents[2]
raw = gzip.decompress((ROOT / 'public/data/people/people.bin.gz').read_bytes())
_, ver, nn, ne, na, unit = struct.unpack_from('<4sIIIIf', raw, 0)
o = 24
nodes = [struct.unpack_from('<hhH', raw, o + i * 6) for i in range(nn)]; o += nn * 6
edges = [struct.unpack_from('<IIHBB', raw, o + i * 12) for i in range(ne)]; o += ne * 12
anch = [struct.unpack_from('<hhHBBBB', raw, o + i * 10) for i in range(na)]
x0, z0, x1, z1 = map(float, sys.argv[1:5]); out = sys.argv[5]
S = 1400 / (x1 - x0)
im = Image.new('RGB', (1400, int((z1 - z0) * S)), (18, 18, 18)); dr = ImageDraw.Draw(im)
f = lambda x, z: ((x * unit - x0) * S, (z * unit - z0) * S)
KC = {0: (0, 150, 0), 1: (120, 255, 120), 2: (255, 0, 255), 3: (0, 120, 160), 4: (255, 255, 255), 5: (0, 255, 255), 6: (255, 160, 0)}
for a, b, p, k, hw in edges:
    A, B = nodes[a], nodes[b]
    L = max(0.1, ((A[0] - B[0]) ** 2 + (A[1] - B[1]) ** 2) ** 0.5 * unit)
    d = p / 1000 / L
    c = KC[k]; g = min(1, 0.35 + d * 8)
    dr.line([f(A[0], A[1]), f(B[0], B[1])], fill=tuple(int(v * g) for v in c), width=2 if k != 3 else 1)
AC = {0: (255, 255, 255), 1: (255, 60, 60), 2: (255, 255, 0), 3: (60, 160, 255), 4: (255, 60, 60)}
for x, z, y, h, t, occ, b in anch:
    X, Z = f(x, z); dr.ellipse([X - 2, Z - 2, X + 2, Z + 2], fill=AC[t])
im.save(out)
