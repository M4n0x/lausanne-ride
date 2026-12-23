# Shipped collider rings vs the robot ways: how far each way runs inside a ring, and the ring's yMin/yMax vs ground.
import json, gzip, struct, sys, numpy as np
sys.path.insert(0, 'pipeline/buildings')
import build as B
from shapely.geometry import LineString, Polygon, Point
raw = gzip.open('public/data/buildings/footprints.bin.gz').read()
assert raw[:4] == b'CMF1'
n, = struct.unpack_from('<I', raw, 4); o = 8; rings = {}
for _ in range(n):
    i, y0, y1, k = struct.unpack_from('<IffI', raw, o); o += 16
    xy = np.frombuffer(raw, '<f4', 2 * k, o).reshape(-1, 2); o += 8 * k
    rings.setdefault(i, []).append((y0, y1, Polygon(xy).buffer(0)))
T = B.Terrain()
R = {w['id']: w for w in json.load(open('public/data/roads/roads.json'))['ways']}
d = json.load(open('reports/robot/w11-final/stuck.json'))
C = [c for c in d['clusters'] if c.get('owner') == 'buildings' and c.get('actionable')]
for c in C:
    bi = int(c['blocker']['id'].split(':')[1]); p = Point(c['x'], c['z'])
    for wd in c['ways']:
        ln = LineString(np.asarray(R[wd['id']]['pts']).reshape(-1, 2))
        rs = rings.get(bi, [])
        ins = sum(ln.intersection(r[2]).length for r in rs)
        near = min((r[2].distance(p), r[0], r[1]) for r in rs) if rs else None
        print(c['rank'], bi, wd['id'], 'rings', len(rs), 'way-in-coll', round(ins, 1), 'pt->ring', None if not near else (round(near[0], 2), round(near[1] - c['y'], 1), round(near[2] - c['y'], 1)))
