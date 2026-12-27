#!/usr/bin/env python3
"""Shafts nobody can go down, closed level with the ground round them (w19, finds 28).

A light well, an air shaft or a stair the game does not build is a hole of a few metres in both surveys. The 2 m grid cannot show one: it made a
funnel of ground four to six metres across in the paving (the way down to the car park at the Place de la Riponne: cobbles and grass 2 m deep).
`find()` looks for them in the half-metre survey: DEEP or more below the ground, up to MOST m2, no wider than SPAN one way, and all round them the
ground lies on one plane. Left open are those under something the game builds (stairs, underpasses, metro), on a way that ends there or a drive, beside a
wall placed by hand, and right at a house (fronts have rules of their own), unless a way leads over it. Written to shafts.json; surface.bare() answers with the plane, lay()
puts it on the raw 2 m grid. `hand` in shafts.json: those the rule cannot tell (w20: between a street and the wall of the terrace beside it, under gratings; the laser sees through the bars).

  .venv/bin/python -W ignore pipeline/terrain/shafts.py        # finds them again (needs the surveys; about half a minute)"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'shafts.json')
DEEP, MOST, SPAN = 0.8, 50.0, 5.5     # m, m2, m
EVEN, RIM = 0.3, 0.95                 # m off the plane; share of the ground round a shaft that lies on it
TILT = 0.2                            # slope of that plane at most
HOUSE, BUILT, HAND, NEAR = 1.0, 2.0, 1.5, 15.0     # m from a house, from what the game builds, from a wall placed by hand; m to a way at most
CELL = 10.0
_known = None


def known():
    """(boxes [n, 4], planes [n, 5]: x, z, level, slope along x, along z; the shafts of every 10 m cell)"""
    global _known
    if _known is None:
        s = json.load(open(FILE)) if os.path.exists(FILE) else {}
        s = s.get('shafts', []) + s.get('hand', [])
        at = {}
        for n, q in enumerate(s):
            for i in range(int(q[0] // CELL), int(q[2] // CELL) + 1):
                for j in range(int(q[1] // CELL), int(q[3] // CELL) + 1):
                    at.setdefault((i, j), []).append(n)
        grid = np.zeros((320, 270), bool)
        for i, j in at:
            grid[j + 160, i + 135] = True
        _known = np.array([q[:4] for q in s], float).reshape(-1, 4), np.array([q[4:] for q in s], float).reshape(-1, 5), grid, at
    return _known


def over(x, z, y):
    """The heights y at x, z (arrays of one shape) with the shafts closed."""
    box, plane, grid, at = known()
    if not len(box):
        return y
    i, j = np.floor(x / CELL).astype(int), np.floor(z / CELL).astype(int)
    m = grid[np.clip(j + 160, 0, 319), np.clip(i + 135, 0, 269)]
    if not m.any():
        return y
    for n in {k for c in set(zip(i[m].tolist(), j[m].tolist())) for k in at.get(c, ())}:
        a, b, c, d = box[n]
        q = (x >= a) & (x <= c) & (z >= b) & (z <= d)
        if q.any():
            px, pz, h, u, v = plane[n]
            new = h + (x[q] - px) * u + (z[q] - pz) * v
            y[q] = np.where(y[q] < new, new, y[q])
    return y



def inside(x, z):
    """Which points (arrays of one shape) lie in a shaft that is closed."""
    return over(*np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float)), np.full(np.broadcast(x, z).shape, -1e9)) > -1e8


def lay(H, meta):
    """A copy of the 2 m grid H with the shafts closed: also the corners that only touch one."""
    H, res = H.copy(), meta['res']
    for (a, b, c, d), (px, pz, h, u, v) in zip(*known()[:2]):
        i0, i1 = int(np.ceil((a - 1 - meta['x0']) / res)), int(np.floor((c + 1 - meta['x0']) / res))
        j0, j1 = int(np.ceil((b - 1 - meta['z0']) / res)), int(np.floor((d + 1 - meta['z0']) / res))
        X, Z = np.meshgrid(meta['x0'] + res * np.arange(i0, i1 + 1), meta['z0'] + res * np.arange(j0, j1 + 1))
        w = (slice(j0, j1 + 1), slice(i0, i1 + 1))
        H[w] = np.maximum(H[w], h + (X - px) * u + (Z - pz) * v - 0.02)
    return H


def _tile(a):
    from scipy import ndimage
    from surface import bare
    x0, z0 = a
    x, z = np.arange(x0 - 7.75, x0 + 258, .5), np.arange(z0 - 7.75, z0 + 258, .5)
    X, Z = np.meshgrid(x, z)
    B = bare(X, Z, shut=False)
    if not np.isfinite(B).any():
        return []
    B = np.where(np.isfinite(B), B, np.nanmedian(B))
    n = int(SPAN / .5)
    lab, _ = ndimage.label(ndimage.grey_closing(B, footprint=np.ones((n, n))) - B > 0.5, np.ones((3, 3)))
    out = []
    for k, s in enumerate(ndimage.find_objects(lab), 1):
        w = tuple(slice(max(q.start - 4, 0), q.stop + 4) for q in s)
        m, y, xx, zz = lab[w] == k, B[w], X[w], Z[w]
        cx, cz = xx[m].mean(), zz[m].mean()
        if not 4 <= m.sum() <= MOST * 4 or not (x0 <= cx < x0 + 250 and z0 <= cz < z0 + 250):
            continue
        ring = ndimage.binary_dilation(m, np.ones((3, 3)), iterations=3) & ~ndimage.binary_dilation(m, np.ones((3, 3)))
        A, r, ok = np.column_stack([np.ones(ring.sum()), xx[ring] - cx, zz[ring] - cz]), y[ring], np.ones(ring.sum(), bool)
        for _ in range(3):
            c, *_ = np.linalg.lstsq(A[ok], r[ok], rcond=None)
            e = r - A @ c
            ok = np.abs(e - np.median(e)) < EVEN
            if ok.sum() < 8:
                break
        if ok.sum() < 8 or np.mean(np.abs(e) < EVEN) < RIM or np.hypot(c[1], c[2]) > TILT:
            continue
        if (c[0] + (xx[m] - cx) * c[1] + (zz[m] - cz) * c[2] - y[m]).max() < DEEP:
            continue
        out.append([float(v) for v in (xx[m].min() - .5, zz[m].min() - .5, xx[m].max() + .5, zz[m].max() + .5, cx, cz, *c)])
    return out


def find():
    import gzip
    from concurrent.futures import ProcessPoolExecutor
    import shapely
    import condition_corridors as cc
    data = os.path.join(HERE, '..', '..', 'public', 'data')
    read = lambda p: json.load(open(os.path.join(data, p)))
    with ProcessPoolExecutor(6) as p:
        S = [s for t in p.map(_tile, [(x, z) for x in range(-1250, 1250, 250) for z in range(-1500, 1500, 250)]) for s in t]
    line = lambda p: shapely.LineString(np.reshape(p, (-1, 2)))
    houses = [f[0] if isinstance(f, tuple) else f for f in cc.load_footprints()]
    built = [line(f['p']).buffer(f['w'] / 2) for f in read('stairs/stairs.json')['flights']]
    metro = read('metro/metro.json')
    built += [shapely.LineString([w['a'], w['b']]).buffer(w['w'] / 2) for w in metro['stairwells']]
    ways = [w for w in read('roads/roads.json')['ways'] if len(w['pts']) > 3]
    built += [line(w['pts']).buffer(w['width'] / 2) for w in ways if w['kind'] == 'steps']
    built += [shapely.Point(w['pts'][k:k + 2]).buffer(w['width'] / 2) for w in ways if w['tunnel'] for k in (0, len(w['pts']) - 2)]     # (its mouths; what runs far below is no reason)
    ways = [w for w in ways if w['kind'] != 'steps' and not w['tunnel'] and not w['bridge']]
    paths = [line(w['pts']) for w in ways]
    down = [line(w['pts']) for w in ways if w['kind'] == 'service' and not w.get('area')] + [shapely.Point(w['pts'][k:k + 2]).buffer(1.5) for w in ways if not w.get('area') for k in (0, len(w['pts']) - 2)]
    hand = [line(np.reshape(w['p'], (-1, 4))[:, :2]) for w in json.load(gzip.open(os.path.join(data, 'walls/walls.json.gz')))['walls']
            if len(w['p']) > 4 and w['k'] != 'barrel' and not (w.get('id') is None or isinstance(w['id'], int) or str(w['id']).startswith(('cliff', 'street-')))]
    trees = {k: shapely.STRtree(v) for k, v in dict(houses=houses, built=built, down=down, hand=hand, paths=paths).items()}
    near = lambda k, g, d: len(trees[k].query(g, predicate='dwithin', distance=d)) > 0
    out, why = [], {}
    for s in S:
        b = shapely.box(*s[:4]).buffer(-0.5)
        w = 'house' if near('houses', b, HOUSE) and not near('paths', b, 0.5) else 'built' if near('built', b, BUILT) else 'hand' if near('hand', b, HAND) else \
            'way' if near('down', b, 0.0) else 'far' if not near('paths', b, NEAR) else None
        why[w or 'closed'] = why.get(w or 'closed', 0) + 1
        if not w:
            out.append([round(v, 3) for v in s])
    return sorted(out), why


if __name__ == '__main__':
    sys.path[:0] = [HERE]
    out, why = find()
    hand = json.load(open(FILE)).get('hand', []) if os.path.exists(FILE) else []
    json.dump(dict(source='swissALTI3D 2021, swissSURFACE3D 2025 (c) swisstopo: [x0, z0, x1, z1, x, z, level there, slope along x, along z]', shafts=out, hand=hand), open(FILE, 'w'), separators=(',', ':'))
    print(len(out), 'shafts closed;', why)
