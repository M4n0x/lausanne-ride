# Shipped collider rings vs the w12 robot ways (buildings-owned actionable clusters).
import json, gzip, struct, sys, numpy as np
from shapely.geometry import LineString, Polygon, Point
raw = gzip.open('public/data/buildings/footprints.bin.gz').read()
n, = struct.unpack_from('<I', raw, 4); o = 8; rings = {}
for k in range(n):
    i, y0, y1, m = struct.unpack_from('<IffI', raw, o); o += 16
    xy = np.frombuffer(raw, '<f4', 2 * m, o).reshape(-1, 2); o += 8 * m
    rings.setdefault(i, []).append((k, y0, y1, Polygon(xy)))
R = {w['id']: w for w in json.load(open('public/data/roads/roads.json'))['ways']}
d = json.load(open(sys.argv[1] if len(sys.argv) > 1 else 'reports/robot/w12-final/stuck.json'))
for c in d['clusters']:
    if c.get('owner') != 'buildings' or not c.get('actionable'): continue
    bid = c['blocker']['id'].split(':')[-1]
    if not bid.isdigit(): print(c['rank'], bid, 'non-numeric'); continue
    bi = int(bid); p = Point(c['x'], c['z'])
    for wd in c['ways']:
        w = R.get(wd['id'])
        if not w: print(c['rank'], bi, wd['id'], 'way missing'); continue
        ln = LineString(np.asarray(w['pts']).reshape(-1, 2))
        for (k, y0, y1, poly) in rings.get(bi, []):
            dd = poly.distance(p)
            if dd > 6: continue
            ins = ln.intersection(poly).length
            print(c['rank'], bi, wd['id'], wd['kind'], 'w', w.get('width'), 'ring', k, 'area', round(poly.area, 1), 'pt->ring', round(dd, 2), 'line->ring', round(poly.distance(ln), 2), 'in', round(ins, 1), 'y', round(y0 - c['y'], 1), round(y1 - c['y'], 1), 'tags', {kk: w[kk] for kk in w if kk not in ('pts', 'id', 'nodes') and w[kk]})
