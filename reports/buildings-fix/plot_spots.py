"""Top-down sketches of robot spots (buildings-fix agent).
BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/plot_spots.py <stuck.json> <out.png> [start] [count] [footprints.bin.gz]
grey = swisstopo footprint, dark outline = collider rings, blue = OSM buildings, red = LOD2 wall segments that reach
ground level (< terrain + 2.4 m), coloured lines = ways (orange footway/path, magenta steps, green service, white road).
"""
import gzip
import json
import os
import struct
import sys

import numpy as np
import shapely
from PIL import Image, ImageDraw
from shapely.geometry import box

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B  # noqa: E402

terrain = B.Terrain()
S = B.prepare_cached(terrain)
all_b = S['all_b']
osm_b = [o for o in S['osm_b'] if not o['poly'].is_empty]
osm_tree = shapely.STRtree([o['poly'] for o in osm_b])
fp_tree = shapely.STRtree([b['fp'] for b in all_b])
roads = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']

stuck = json.load(open(sys.argv[1]))
out = sys.argv[2]
start = int(sys.argv[3]) if len(sys.argv) > 3 else 0
count = int(sys.argv[4]) if len(sys.argv) > 4 else 12
fpfile = sys.argv[5] if len(sys.argv) > 5 else os.path.join(ROOT, 'public/data/buildings/footprints.bin.gz')
raw = gzip.open(fpfile).read()
n = struct.unpack_from('<I', raw, 4)[0]
o = 8
rings = []
for _ in range(n):
    bid, y0, y1, k = struct.unpack_from('<IffI', raw, o)
    o += 16
    rings.append((bid, np.frombuffer(raw, '<f4', 2 * k, o).reshape(-1, 2)))
    o += 8 * k

cl = [c for c in stuck['clusters'] if c.get('owner') == 'buildings' and c.get('actionable') and (not os.environ.get('RANKS') or str(c['rank']) in os.environ['RANKS'].split(','))][start:start + count]
SPAN = float(os.environ.get('SPAN', '50'))
PX = 400.0 / SPAN
T = int(SPAN * PX)
cols = 4
img = Image.new('RGB', (cols * T, ((len(cl) + cols - 1) // cols) * T), (30, 30, 30))
dr = ImageDraw.Draw(img)
KC = {'footway': (255, 160, 0), 'path': (255, 160, 0), 'pedestrian': (255, 220, 120), 'steps': (255, 0, 255),
      'service': (0, 220, 0), 'cycleway': (0, 200, 255)}
for k, c in enumerate(cl):
    tox, toy = (k % cols) * T, (k // cols) * T
    ox, oy = 0, 0
    tile = Image.new("RGB", (T, T), (30, 30, 30))
    dr = ImageDraw.Draw(tile)
    x0, z0 = c['x'] - SPAN / 2, c['z'] - SPAN / 2

    def P(x, z):
        return (ox + (x - x0) * PX, oy + (z - z0) * PX)
    win = box(x0, z0, x0 + SPAN, z0 + SPAN)
    for bid, r in rings:
        if r[:, 0].max() < x0 or r[:, 0].min() > x0 + SPAN or r[:, 1].max() < z0 or r[:, 1].min() > z0 + SPAN:
            continue
        pts = [P(*q) for q in r] + [P(*r[0])]
        dr.polygon(pts, fill=(95, 95, 95), outline=(60, 60, 60))
    for h in fp_tree.query(win):
        for p in B.polys_of(all_b[h]['fp']):
            dr.polygon([P(*q) for q in p.exterior.coords], outline=(130, 130, 130))
    for h in osm_tree.query(win):
        for p in B.polys_of(osm_b[h]['poly']):
            dr.line([P(*q) for q in p.exterior.coords], fill=(80, 140, 255), width=2)
            for r in p.interiors:
                dr.line([P(*q) for q in r.coords], fill=(80, 140, 255), width=1)
    # LOD2 walls near ground
    for h in fp_tree.query(win):
        b = all_b[h]
        if b['walls'] is None:
            continue
        W = b['walls']
        cen = W.mean(axis=1)
        m = (np.abs(cen[:, 0] - c['x']) < SPAN / 2 + 5) & (np.abs(cen[:, 2] - c['z']) < SPAN / 2 + 5)
        for t in W[m]:
            g = terrain.height(t[:, 0], t[:, 2])
            low = t[:, 1] - g < 2.4
            if low.sum() >= 2:
                q = t[low][:2]
                dr.line([P(q[0][0], q[0][2]), P(q[1][0], q[1][2])], fill=(255, 40, 40), width=2)
    for w in roads:
        pts = np.array(w['pts']).reshape(-1, 2)
        if pts[:, 0].max() < x0 or pts[:, 0].min() > x0 + SPAN or pts[:, 1].max() < z0 or pts[:, 1].min() > z0 + SPAN:
            continue
        dr.line([P(*q) for q in pts], fill=KC.get(w['kind'], (240, 240, 240)), width=2)
    sx, sz = P(c['x'], c['z'])
    dr.ellipse([sx - 5, sz - 5, sx + 5, sz + 5], outline=(0, 255, 255), width=2)
    hx, hz = np.sin(c['heading']), -np.cos(c['heading'])
    dr.line([sx, sz, sx + hx * 25, sz + hz * 25], fill=(0, 255, 255), width=2)
    dr.text((ox + 4, oy + 4), f"#{c['rank']} {c['cat']} {c['blocker'].get('id')} ({c['x']},{c['z']}) r{c['routes']}", fill=(255, 255, 255))
    dr.rectangle([0, 0, T - 1, T - 1], outline=(0, 0, 0))
    img.paste(tile, (tox, toy))
img.save(out)
print('wrote', out, len(cl))
