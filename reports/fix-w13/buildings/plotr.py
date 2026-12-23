# plotr.py [footprints.bin.gz]: shipped collider rings + roads.json ways around buildings robot clusters -> plot-r<rank>.png
import json, gzip, struct, sys, numpy as np
from PIL import Image, ImageDraw
from shapely.geometry import Polygon, box
src = sys.argv[1] if len(sys.argv) > 1 else 'public/data/buildings/footprints.bin.gz'
tag = sys.argv[2] if len(sys.argv) > 2 else ''
raw = gzip.open(src).read()
n, = struct.unpack_from('<I', raw, 4); o = 8; rings = []
for k in range(n):
    i, y0, y1, m = struct.unpack_from('<IffI', raw, o); o += 16
    xy = np.frombuffer(raw, '<f4', 2 * m, o).reshape(-1, 2).copy(); o += 8 * m
    rings.append((k, i, y0, y1, xy))
W = json.load(open('public/data/roads/roads.json'))['ways']
d = json.load(open('reports/robot/w12-final/stuck.json'))
S, r = 800, 30
for c in d['clusters']:
    if c.get('owner') != 'buildings' or not c.get('actionable'): continue
    x, z = c['x'], c['z']; bb = box(x - r, z - r, x + r, z + r)
    T = lambda p: ((p[0] - x + r) * S / (2 * r), (p[1] - z + r) * S / (2 * r))
    im = Image.new('RGB', (S, S), 'white'); dr = ImageDraw.Draw(im)
    for (k, i, y0, y1, xy) in rings:
        if not Polygon(xy).intersects(bb): continue
        col = tuple(int(v) for v in (np.array([hash(i) % 200, hash(i * 7) % 200, hash(i * 13) % 200]) + 40))
        dr.polygon([T(p) for p in xy], fill=col + (0,), outline='black')
        cx, cz = T(xy.mean(0)); dr.text((cx, cz), f'{i}/{k} {y0:.0f}-{y1:.0f}', fill='black')
    wid = {w['id'] for w in c['ways']}
    for w in W:
        p = np.asarray(w['pts']).reshape(-1, 2)
        if not ((abs(p[:, 0] - x) < r) & (abs(p[:, 1] - z) < r)).any(): continue
        hit = w['id'] in wid
        dr.line([T(q) for q in p], fill='red' if hit else 'blue', width=4 if hit else 1)
        if hit: dr.text(T(p[0]), str(w['id']), fill='red')
    for oc in c['occurrences']:
        a, b = T(oc[:2]); dr.line([(a - 8, b - 8), (a + 8, b + 8)], fill='lime', width=3); dr.line([(a - 8, b + 8), (a + 8, b - 8)], fill='lime', width=3)
    dr.text((5, 5), f"r{c['rank']} {c['blocker']['id']} y={c['y']} (60 m, north up)", fill='black')
    im.save(f"reports/fix-w13/buildings/plot{tag}-r{c['rank']}.png")
