"""Inspect buildings by index (buildings-fix agent): BLD_CACHE=1 .venv/bin/python -I reports/buildings-fix/inspect.py 621 893"""
import os
import sys

import numpy as np
import shapely

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'buildings'))
import build as B  # noqa: E402

terrain = B.Terrain()
S = B.prepare_cached(terrain)
all_b = S['all_b']
fps = [b['fp'] for b in all_b]
tree = shapely.STRtree(fps)
for a in sys.argv[1:]:
    bi = int(a)
    b = all_b[bi]
    fp = b['fp']
    c = fp.centroid
    print(f'== {bi} {b["uuid"]} kind={b["kind"]} name={b.get("name")} area={fp.area:.0f} c=({c.x:.1f},{c.y:.1f}) type={fp.geom_type}')
    for p in B.polys_of(fp):
        print('  poly area', round(p.area), 'holes', [round(shapely.Polygon(r).area, 1) for r in p.interiors])
        for r in p.interiors:
            hp = shapely.Polygon(r)
            hc = hp.centroid
            others = [int(h) for h in tree.query(hp, predicate='intersects') if int(h) != bi]
            print('    hole c=(%.1f,%.1f) area %.1f overlapped by' % (hc.x, hc.y, hp.area),
                  [(o, all_b[o]['kind'], round(fps[o].intersection(hp).area, 1), all_b[o]['walls'] is not None) for o in others])
    g = terrain.height(c.x, c.y)
    for name, T in (('walls', b['walls']), ('floor', b['floor'])):
        if T is not None:
            print(f'  {name}: tris {len(T)} y {T[:, :, 1].min():.1f}..{T[:, :, 1].max():.1f} (terrain at centroid {g:.1f})')
    for (ru, rT, rp) in b['roofs']:
        print(f'  roof {ru[:10]} y {rT[:, :, 1].min():.1f}..{rT[:, :, 1].max():.1f} area {rp.area:.0f}')
    if b['floor'] is not None:
        F = b['floor']
        cen = F.mean(axis=1)
        cl = cen[:, 1] - terrain.height(cen[:, 0], cen[:, 2])
        print('  floor clearance quantiles', np.round(np.percentile(cl, [0, 10, 50, 90, 100]), 1))
