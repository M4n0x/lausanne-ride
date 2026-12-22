"""Classify the robot's 'buildings' spots (buildings-fix agent). Usage:
BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/analyze.py reports/buildings-fix/robot-before/stuck.json
"""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import Point

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B  # noqa: E402

terrain = B.Terrain()
S = B.prepare_cached(terrain)
all_b = S['all_b']
osm_b = S['osm_b']
osm_polys = [o['poly'] for o in osm_b if not o['poly'].is_empty and o['tags'].get('building') not in ('roof', 'canopy', 'carport')
             and not o['tags'].get('building:part')]
osm_tree = shapely.STRtree(osm_polys)
osm = json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))
wtags = {el['id']: el.get('tags', {}) for el in osm['elements'] if el['type'] == 'way'}

stuck = json.load(open(sys.argv[1]))
cl = [c for c in stuck['clusters'] if c.get('owner') == 'buildings' and c.get('actionable')]
print('spots', len(cl))
rows = []
for c in cl:
    bid = c['blocker'].get('id') or ''
    if not bid.startswith('building:'):
        rows.append((c, None))
        continue
    bi = int(bid.split(':')[1])
    b = all_b[bi]
    fp = b['fp']
    p = Point(c['x'], c['z'])
    depth = fp.boundary.distance(p) if fp.contains(p) else -fp.distance(p)
    # LOD2: lowest geometry within 2 m of the spot, relative to terrain
    tris = [b['walls']] if b['walls'] is not None else []
    tris += [rT for (_, rT, _) in b['roofs']]
    if b['floor'] is not None:
        tris.append(b['floor'])
    T = np.concatenate(tris) if tris else np.zeros((0, 3, 3))
    V = T.reshape(-1, 3)
    near = (V[:, 0] - c['x']) ** 2 + (V[:, 2] - c['z']) ** 2 < 4
    g = float(terrain.height(c['x'], c['z']))
    low = float(V[near, 1].min() - g) if near.any() else None
    inosm = len(osm_tree.query(p, predicate='within')) > 0
    nearosm = osm_tree.query(p.buffer(1.0), predicate='intersects')
    tags = [wtags.get(w['id'], {}) for w in c['ways']]
    tg = {k: v for t in tags for k, v in t.items() if k in ('tunnel', 'covered', 'layer', 'indoor', 'level')}
    rows.append((c, dict(bi=bi, kind=b['kind'], area=round(fp.area), depth=round(depth, 1), low=None if low is None else round(low, 1),
                         inosm=inosm, nosm=len(nearosm), top=None, tags=tg, walls=b['walls'] is not None)))

for c, r in rows:
    w = c['ways'][0] if c['ways'] else {}
    print(f"{c['rank']:4d} {c['cat'][:5]} ({c['x']:7.1f},{c['z']:7.1f}) r{c['routes']} {w.get('kind', '')[:8]:8s} {c['blocker'].get('id')}", r)
