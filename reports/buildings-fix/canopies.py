"""Roof-only structures vs the current heightfield: BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/canopies.py"""
import os, sys
import numpy as np
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B
t = B.Terrain(); S = B.prepare_cached(t)
for i, c in enumerate(S['all_b']):
    if c not in S['canopies'] and c['walls'] is not None:
        continue
    T = c['roofs'][0][1] if c['roofs'] else None
    if T is None: continue
    V = T.reshape(-1, 3); G = t.height(V[:, 0], V[:, 2]); rel = V[:, 1] - G
    cc = c['fp'].centroid
    print(i, c['kind'], f"({cc.x:.0f},{cc.y:.0f}) area {c['fp'].area:.0f} clr min {rel.min():.1f} med {np.median(rel):.1f} max {rel.max():.1f} walls {c['walls'] is not None}")
