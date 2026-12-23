"""Walls within r of a point and their distance to a way: walls_near.py x z wayid [r]"""
import sys, os, json, gzip, numpy as np
from shapely.geometry import LineString, Point
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', '..'))
x, z, wid = float(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3]); r = float(sys.argv[4]) if len(sys.argv) > 4 else 8
W = json.loads(gzip.decompress(open(os.path.join(ROOT, 'public/data/walls/walls.json.gz'), 'rb').read()))['walls']
ways = {w['id']: w for w in json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']}
wy = ways[wid]; wl = LineString(np.asarray(wy['pts'], float).reshape(-1, 2))
print('way', wid, wy['kind'], wy.get('name'), 'width', wy.get('width'))
p = Point(x, z)
for w in W:
    P = np.asarray(w['p'], float).reshape(-1, 4)
    if len(P) < 2: continue
    L = LineString(P[:, :2])
    if L.distance(p) > r: continue
    k = int(np.argmin(np.hypot(P[:, 0] - x, P[:, 1] - z)))
    dmin = min(wl.distance(Point(a, b)) for a, b in P[:, :2] if Point(a, b).distance(p) < r + 3)
    print(f"  wall k={w['k']} s={w['s']} n={len(P)} len={L.length:.0f} dist-to-pt={L.distance(p):.1f} min-dist-to-way={dmin:.1f} "
          f"near pt ({P[k,0]:.1f},{P[k,1]:.1f}) yb={P[k,2]:.1f} yt={P[k,3]:.1f} way={w.get('way')} id={w.get('id')} nt={w.get('nt')}")
