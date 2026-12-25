#!/usr/bin/env python3
"""Where the laser of April 2025 saw the bare ground and nothing growing (0.4 to 3 m) in the beds and hedges of the game -> bare.bin.gz (committed), read by bare.mjs.

    node pipeline/trees/drawn.mjs drawn.json && GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/bare.py drawn.json    # 10 s; again when beds are added

One bit per cell of 0.5 m (5000 x 6000, row 0 = north, x from -1250, z from -1500; first bit = highest): 1 = bare. Only within 1.5 m of a shrub or a hedge: elsewhere 0."""
import gzip, json, os, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw

W, H = 5000, 6000
R = os.environ['GREENS_RAW'] + '/'; D = json.load(open(sys.argv[1]))
near = Image.new('1', (W, H)); d = ImageDraw.Draw(near)
for x0, z0, x1, z1, _, w, *_ in D['shrubs'] + D['hedges']:
    r = (w / 2 + 1.5) * 2; a, b, c, e = (x0 + 1250) * 2, (z0 + 1500) * 2, (x1 + 1250) * 2, (z1 + 1500) * 2
    n = max(1, int(np.hypot(c - a, e - b) / 2))
    for k in range(n + 1): u, v = a + (c - a) * k / n, b + (e - b) * k / n; d.ellipse([u - r, v - r, u + r, v + r], fill=1)
bare = (np.load(R + 'Gn.npy') > 0) & (np.load(R + 'nlo.npy') == 0) & np.asarray(near)
z = gzip.compress(np.packbits(bare).tobytes(), 9, mtime=0)
(pathlib.Path(__file__).parent / 'bare.bin.gz').write_bytes(z); print(f'{bare.sum() / 4e4:.1f} ha bare, {len(z)} bytes')
