# For each robot cluster on a building: does a ground-level LOD2 wall really cross the way inside the footprint?
import json, pickle, sys, os, numpy as np
sys.path.insert(0, 'pipeline/buildings')
import build as B
from shapely.geometry import LineString, Point
d = json.load(open('reports/robot/w11-final/stuck.json'))
C = [c for c in d['clusters'] if c.get('owner') == 'buildings' and c.get('actionable')]
R = {w['id']: w for w in json.load(open('public/data/roads/roads.json'))['ways']}
P = pickle.load(open('data-raw/buildings/build/prepare.pkl', 'rb'))
T = B.Terrain()
out = []
for c in C:
    bi = int(c['blocker']['id'].split(':')[1]); b = P['all_b'][bi]; fp = b['fp']
    W = b['walls']
    for wd in c['ways']:
        w = R[wd['id']]; ln = LineString(np.asarray(w['pts']).reshape(-1, 2))
        reg = ln.buffer(1.0).intersection(fp.buffer(0.5))
        gs = B.ground_wall_strips(W, T, reg) if W is not None and not reg.is_empty else None
        cross = 0.0 if gs is None else ln.intersection(gs).length
        rec = dict(rank=c['rank'], b=bi, way=wd['id'], kind=wd['kind'], inside=round(ln.intersection(fp).length, 1),
                   wall_cross=round(cross, 2), gwall_area=0 if gs is None else round(gs.area, 1),
                   ground=round(float(T.height([c['x']], [c['z']])[0]), 1), robot_y=c['y'], layer=w.get('layer'), bridge=w.get('bridge'))
        out.append(rec); print(rec)
json.dump(out, open('reports/fix-w12/buildings/robot-walls.json', 'w'), indent=1)
