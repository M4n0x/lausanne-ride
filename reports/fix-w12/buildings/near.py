# near.py x z [r]: buildings near a point with walls/roofs/floor height summary
import pickle, sys, numpy as np
sys.path.insert(0, 'pipeline/buildings'); import build as B
from shapely.geometry import Point
x, z = float(sys.argv[1]), float(sys.argv[2]); r = float(sys.argv[3]) if len(sys.argv) > 3 else 15
P = pickle.load(open('data-raw/buildings/build/prepare.pkl', 'rb')); T = B.Terrain()
p = Point(x, z)
for bi, b in enumerate(P['all_b']):
    d = b['fp'].distance(p)
    if d > r: continue
    c = b['fp'].centroid; g = float(T.height([c.x], [c.y])[0])
    W = b['walls']; R = np.concatenate([q[1] for q in b['roofs']]) if b['roofs'] else None
    print(bi, b['kind'], b.get('name'), 'd', round(d, 1), 'area', round(b['fp'].area), 'g', round(g, 1),
          'walls', None if W is None else (len(W), round(float(W[:, :, 1].min()) - g, 1), round(float(W[:, :, 1].max()) - g, 1)),
          'roofs', None if R is None else (len(R), round(float(R[:, :, 1].min()) - g, 1), round(float(R[:, :, 1].max()) - g, 1)),
          'floor', None if b['floor'] is None else (round(float(b['floor'][:, :, 1].min()) - g, 1), round(float(b['floor'][:, :, 1].max()) - g, 1)))
