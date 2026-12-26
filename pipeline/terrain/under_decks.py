#!/usr/bin/env python3
"""Ground the laser of 2025 saw under low bridge decks, at the level the survey has there (w19) -> under_decks.json, read by condition_corridors.py (7b).

swissALTI3D is interpolated across bridges, so ground that comes close to a deck is taken for fill and lowered (surface_polish.carve_under_decks). Under a
narrow footbridge along a slope it is the slope itself: the laser sees it from the side, past the edges of the deck. Lowered, it was a trench 3 m deep under
the Chemin de la Vuachere, and it came and went from rebuild to rebuild, because the shape of the bridge follows the ground under it.

  .venv/bin/python -I pipeline/terrain/under_decks.py <points.npy: x, z, y> <classes.npy>     (swissSURFACE3D, class 2 = ground)"""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import LineString

HERE = os.path.dirname(os.path.abspath(__file__)); DATA = os.path.join(HERE, '..', '..', 'public', 'data')
OUT = os.path.join(HERE, 'under_decks.json')
CLEAR, UNDER, MATCH, POINTS, SPREAD = 2.6, 0.7, 0.6, 3, 1.2    # m: ground this close to a deck is a case for the rule; a point this far below the deck is not the deck; level of the survey


def decks(bridges, X, Z, x0, z0, res):
    """Height of the lowest deck over every vertex of the grid (nan: none)."""
    top = np.full(X.shape, np.nan)
    for d in bridges['decks']:
        a = np.asarray(d['pts'], float)
        for k in range(len(a) - 1):
            w = float(min(a[k, 3], a[k + 1, 3])) if a.shape[1] > 3 else float(d.get('width') or 2.0)
            g = LineString(a[k:k + 2, :2]).buffer(w / 2, cap_style='flat')
            if g.is_empty:
                continue
            b = g.bounds
            s = np.s_[max(int((b[1] - z0) // res), 0):int((b[3] - z0) // res) + 2, max(int((b[0] - x0) // res), 0):int((b[2] - x0) // res) + 2]
            m = shapely.contains_xy(g, X[s], Z[s])
            top[s] = np.where(m, np.fmin(top[s], 0.5 * (a[k, 2] + a[k + 1, 2])), top[s])
    return top


def main(points, classes):
    with open(os.path.join(DATA, 'terrain', 'meta.json')) as f:
        m = json.load(f)
    x0, z0, res, rows, cols = m['x0'], m['z0'], m['res'], m['rows'], m['cols']
    with open(os.path.join(DATA, 'roads', 'bridges.json')) as f:
        bridges = json.load(f)
    H = np.fromfile(os.path.join(HERE, '..', '..', 'data-raw', 'terrain', 'height.orig.bin'), '<u2').reshape(rows, cols) * m['scale'] + m['offset']
    X, Z = np.meshgrid(x0 + res * np.arange(cols), z0 + res * np.arange(rows))
    top = decks(bridges, X, Z, x0, z0, res)
    with np.errstate(invalid='ignore'):
        low = np.isfinite(top) & (H > top - CLEAR)
    P, K = np.load(points, mmap_mode='r'), np.load(classes, mmap_mode='r')
    near = {}
    for a in range(0, len(P), 20_000_000):
        q = np.asarray(P[a:a + 20_000_000])[np.asarray(K[a:a + 20_000_000]) == 2]
        i, j = (np.round((q[:, k] - o) / res).astype(int) for k, o in ((0, x0), (1, z0)))
        ok = (i >= 0) & (j >= 0) & (i < cols) & (j < rows)
        q, i, j = q[ok], i[ok], j[ok]
        on = low[j, i]
        for y, r, c in zip(q[on, 2], j[on], i[on]):
            near.setdefault((r, c), []).append(float(y))
    out = []
    for (r, c), y in sorted(near.items()):
        y = np.array(y)
        y = y[y < top[r, c] - UNDER]
        if len(y) >= POINTS and np.ptp(np.percentile(y, (10, 90))) < SPREAD and abs(np.median(y) - H[r, c]) < MATCH:
            out.append([round(float(X[r, c]), 2), round(float(Z[r, c]), 2), round(float(np.median(y)), 2)])
    with open(OUT, 'w') as f:
        f.write(json.dumps({'source': 'swissSURFACE3D 2025, swisstopo: ground seen under low decks at the level of the survey [x, z, height]', 'seen': out}, separators=(',', ':')) + '\n')
    print(f'{int(low.sum())} vertices of ground within {CLEAR} m under a deck, {len(out)} of them seen by the laser at that level')


if __name__ == '__main__':
    main(*sys.argv[1:3])
