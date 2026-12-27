#!/usr/bin/env python3
"""Ground of the islands of the roundabouts (w20).

    .venv/bin/python pipeline/terrain/roundabout_ground.py [--dry]

Last step but one of condition_corridors.py, and runnable on its own on the shipped height.bin (a second run changes nothing).
The laser took flowers, low bushes and at the Croix-d'Ouchy the stone ring for ground: right behind the kerb the 2 m grid jumped up by as much as 60 cm, and
since a triangle of the grid reaches across the kerb, the kerb went up and down with it and the asphalt climbed towards it. Now a skin is stretched over the
island from the corners of the street round it; up to RIM from the kerb the ground lies on it, from there the mound may rise, as measured but not steeper than
RISE. Where a model stands (`model` in pipeline/roads/roundabouts.json) the ground is the skin itself. Painted islands are street and stay.
"""
import json
import os
import subprocess
import sys

import numpy as np
import shapely
from shapely.geometry import Point, Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')
RIM = 2.0      # m: no cell with the kerb in it may have a corner on the mound
RISE = 0.45    # m per m
UP, DOWN = 0.03, 0.05


def islands():
    with open(os.path.join(ROOT, 'pipeline', 'roads', 'roundabouts.json')) as f:
        rows = next(v for v in json.load(f).values() if isinstance(v, list))
    for q in rows:
        if 'ways' in q and 'paint' not in q:
            yield q, [Polygon(o) for o in q['outlines']] if 'outlines' in q else [Point(q['at']).buffer(q['r'], 24)]


def lay(H, meta):
    """The height field H (rows, cols) with the ground of the islands put right."""
    H = H.copy()
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    for q, shapes in islands():
        island = shapely.unary_union(shapes)
        a, b, c, d = island.bounds
        i0, i1 = int((a - x0) // res) - 2, int((c - x0) // res) + 4
        j0, j1 = int((b - z0) // res) - 2, int((d - z0) // res) + 4
        X, Z = np.meshgrid(x0 + res * np.arange(i0, i1), z0 + res * np.arange(j0, j1))
        P = shapely.points(X, Z)
        inside, deep = shapely.contains(island, P), shapely.distance(island.boundary, P)
        h = H[j0:j1, i0:i1]
        # the skin: every corner on the island is the mean of its four neighbours, the corners of the street are held
        no = -np.ones(h.shape, int)
        no[inside] = np.arange(inside.sum())
        A, B = np.eye(inside.sum()) * 4, np.zeros(inside.sum())
        for j, i in zip(*np.nonzero(inside)):
            for v, u in ((j - 1, i), (j + 1, i), (j, i - 1), (j, i + 1)):
                if inside[v, u]:
                    A[no[j, i], no[v, u]] -= 1
                else:
                    B[no[j, i]] += h[v, u]
        skin = np.linalg.solve(A, B)
        if 'model' in q:
            h[inside] = skin
        else:
            h[inside] = np.clip(h[inside], skin - DOWN, skin + UP + RISE * np.maximum(0, deep[inside] - RIM))
    return H


def main():
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    H = meta['offset'] + np.fromfile(os.path.join(OUT, 'height.bin'), '<u2').reshape(meta['rows'], meta['cols']) * meta['scale']
    N = lay(H, meta)
    q = np.clip(np.round((N - meta['offset']) / meta['scale']), 0, 65535).astype('<u2')
    print(f'{int((np.abs(N - H) >= 0.01).sum())} corners on the islands of the roundabouts, most {np.abs(N - H).max():.2f} m')
    if '--dry' in sys.argv:
        return
    q.tofile(os.path.join(OUT, 'height.bin'))
    subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')], check=True)


if __name__ == '__main__':
    main()
