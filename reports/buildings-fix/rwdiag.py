"""Roof-walkway diagnostics: BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/rwdiag.py 1012 569 ..."""
import os, sys, math
import numpy as np, shapely
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B
terrain = B.Terrain(); S = B.prepare_cached(terrain); all_b = S['all_b']
fps = [b['fp'] for b in all_b]; tree = shapely.STRtree(fps); ways = B.Ways()
for a in sys.argv[1:]:
    bi = int(a); b = all_b[bi]; fp = b['fp']
    nb = [rT for h in tree.query(fp, predicate='intersects') for (_, rT, _) in all_b[int(h)]['roofs']]
    roofT = np.concatenate(nb) if nb else None
    print('==', bi, 'roofs', len(nb))
    for h, pc in ways.through(fp.buffer(0.3, join_style='mitre'), min_len=3.0):
        w = ways.ways[h]
        n = max(2, int(math.ceil(pc.length)) + 1)
        Q = np.array([pc.interpolate(i / (n - 1), normalized=True).coords[0] for i in range(n)])
        R = B.roof_at(roofT, Q) if roofT is not None else np.full(n, np.nan)
        G = terrain.height(Q[:, 0], Q[:, 1])
        ins = shapely.contains_xy(fp, Q[:, 0], Q[:, 1])
        Rk = np.where(np.isnan(R), G, R); rel = Rk - G
        d0 = (Q[1] - Q[0]) / np.hypot(*(Q[1] - Q[0])); d1 = (Q[-1] - Q[-2]) / np.hypot(*(Q[-1] - Q[-2]))
        e0, e1 = Q[0] - d0 * 1.5, Q[-1] + d1 * 1.5
        g0, g1 = float(terrain.height(*e0)), float(terrain.height(*e1))
        print(f" way {w['id']} {w['kind']} L={pc.length:.1f} relIn max {np.nanmax(rel[ins]) if ins.any() else None:.1f} maxstep {np.max(np.abs(np.diff(Rk))):.2f} ends {Rk[0]-g0:.1f} {Rk[-1]-g1:.1f}")
        print('   rel', ' '.join(f'{v:.1f}' for v in rel[::max(1, n // 25)]))
