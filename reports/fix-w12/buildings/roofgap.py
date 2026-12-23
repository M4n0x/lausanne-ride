# Count buildings whose roof eaves float above their LOD2 walls (local wall top under each open roof edge)
import pickle, sys, numpy as np, shapely, json
sys.path.insert(0, 'pipeline/buildings'); import build as B
from shapely.geometry import LineString, Point
P = pickle.load(open('data-raw/buildings/build/prepare.pkl', 'rb'))
res = []
for bi, b in enumerate(P['all_b']):
    W = b['walls']
    if W is None or not b['roofs'] or b['kind'] in B.NO_COLLIDER_KINDS:
        continue
    R = np.concatenate([q[1] for q in b['roofs']])
    gaps = B.roof_wall_gaps(R, W, b['fp'])
    if len(gaps):
        L = sum(g[2] for g in gaps); mx = max(g[3] for g in gaps)
        if L > 3:
            res.append((bi, round(L, 1), round(mx, 1)))
res.sort(key=lambda r: -r[1])
print('buildings with > 3 m of eave more than 1 m above the wall below:', len(res))
print(res[:30])
json.dump(res, open('reports/fix-w12/buildings/roofgap.json', 'w'))
