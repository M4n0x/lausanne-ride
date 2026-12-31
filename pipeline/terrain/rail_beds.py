#!/usr/bin/env python3
"""Ground under the beds of the railway (w30).

    .venv/bin/python pipeline/terrain/rail_beds.py [--dry]

Last step of condition_corridors.py, and runnable on its own on the shipped height.bin (a second run changes next to nothing). The survey has every heap of
ballast, every crossing of planks and every waggon that was not taken out of it: bumps of 5 to 50 cm. A bed has none: it lies as even as the trains need it.
pipeline/rail/build.py smooths the ground along each track for its rails, the bumps stayed in the ground and came up between the sleepers on a third of the
length. Here the ground in the bed is lowered to the line that the bed keeps lengthwise. It is never raised, and nothing is dug where a road passes under the
track. A bank beside the bed begins one corner of the grid farther out; what stands behind a wall or carries a road stays, and so does every corner that
path_levels.json gives. Where a track runs along the edge of another level (the siding under the car park over the yard's east end) the ground says nothing
about its bed. The tracks' places come from the map (rail.json, x and z only: their heights are made from this ground later on).
"""
import gzip
import json
import os
import subprocess
import sys

import numpy as np
import shapely
from scipy.ndimage import gaussian_filter1d, grey_closing, grey_opening, map_coordinates

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')
RAILS = os.path.join(ROOT, 'public', 'data', 'rail', 'rail.json.gz')
BED = 1.5          # m from the axis: nothing but the bed
SIDE = 2.9         # m: the corners of every triangle that reaches into it
STEP = 0.35        # m: a corner beside the bed that stands higher may belong to something else (to a carriageway beside it every corner belongs)
DRIVEN = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service'}
KERB = 1.2         # m beside a road that belong to it
OTHER = 1.6        # m: what lies this much over the line of the bed is another level (a deck, the hill over the mouth of a tunnel)
BANK = 2.6         # m: and beside it, where a steep bank may begin
EDGE = 1.2         # m of difference across the bed: two levels meet in it
DIP, BUMP, EVEN = 29, 21, 6.0   # m along the track: dips narrower than this are roads that pass under it, bumps narrower than that are none of the bed's; sigma of the line
UNDER = 0.03       # m under that line


def tracks():
    """[(id, points every metre [x, z])] of all tracks that lie on the ground"""
    with gzip.open(RAILS) as f:
        doc = json.loads(f.read())
    for t in doc['tracks']:
        if t.get('b'):
            continue
        p = np.cumsum(np.asarray(t['p'], float).reshape(-1, 3), axis=0)[:, :2] / 100
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        if s[-1] < 2:
            continue
        d = np.linspace(0, s[-1], max(3, int(np.ceil(s[-1])) + 1))
        yield t['id'], np.c_[np.interp(d, s, p[:, 0]), np.interp(d, s, p[:, 1])]


def others():
    """What a corner beside a bed may belong to: the lines of the walls, the areas of the roads, and the roads' own lines"""
    public = os.path.join(ROOT, 'public', 'data')
    with gzip.open(os.path.join(public, 'walls', 'walls.json.gz')) as f:
        walls = [np.asarray(w['p'], float).reshape(-1, 4)[:, :2] for w in json.loads(f.read())['walls']]
    with open(os.path.join(public, 'roads', 'roads.json')) as f:
        ways = [(shapely.LineString(np.reshape(w['pts'], (-1, 2))), w['width'], w['kind'] in DRIVEN) for w in json.load(f)['ways'] if not w['bridge'] and not w['tunnel'] and len(w['pts']) > 3]
    return shapely.STRtree([shapely.LineString(p) for p in walls if len(p) > 1]), shapely.STRtree([l.buffer(w / 2 + KERB) for l, w, _ in ways]), [(l, driven) for l, _, driven in ways]


def given(meta):
    """The corners that path_levels.json gives, by hand or from the laser of 2025: (row, column) of each"""
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'path_levels.json')) as f:
        q = json.load(f)
    p = np.array([c[:2] for c in q['corners'] + q['hand']], float)
    return np.round((p[:, 1] - meta['z0']) / meta['res']).astype(int), np.round((p[:, 0] - meta['x0']) / meta['res']).astype(int)


def line(H, meta, D):
    """The height the bed keeps along the points D: middle of its width, without dips and bumps; nan where it lies on the edge of another level."""
    t = np.gradient(D, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-9
    at = lambda o: map_coordinates(H, [(D[:, 1] + t[:, 0] * o - meta['z0']) / meta['res'], (D[:, 0] - t[:, 1] * o - meta['x0']) / meta['res']], order=1, mode='nearest')
    A = np.array([at(o) for o in (-1.2, -0.6, 0, 0.6, 1.2)])
    h, n, ok = np.median(A, axis=0), len(D), np.ptp(A, axis=0) < EDGE
    if not ok.any():
        return np.full(n, np.nan)
    h = np.interp(np.arange(n), np.flatnonzero(ok), h[ok])
    if n > DIP:
        h = grey_closing(h, size=DIP, mode='nearest')
    if n > BUMP:
        h = grey_opening(h, size=BUMP, mode='nearest')
    return np.where(ok, gaussian_filter1d(h, min(EVEN, n / 4), mode='nearest'), np.nan)


def lay(H, meta, log=print):
    """The height field H (rows, cols) with the ground no higher than the beds."""
    N, res, x0, z0 = H.copy(), meta['res'], meta['x0'], meta['z0']
    cap = np.full(H.shape, np.inf)
    walls, roads, ways = others()
    for _, D in tracks():
        h = line(H, meta, D) - UNDER
        r = int(np.ceil(SIDE / res)) + 1
        i, j = np.round((D[:, 0] - x0) / res).astype(int), np.round((D[:, 1] - z0) / res).astype(int)
        di, dj = [q.ravel() for q in np.meshgrid(np.arange(-r, r + 1), np.arange(-r, r + 1))]
        I, J = (i[:, None] + di).ravel(), (j[:, None] + dj).ravel()
        ok = (I >= 0) & (I < H.shape[1]) & (J >= 0) & (J < H.shape[0])
        I, J = np.unique(np.c_[I[ok], J[ok]], axis=0).T
        # the nearest point of the track to each corner of the grid
        X, Z = x0 + res * I, z0 + res * J
        q = np.hypot(X[:, None] - D[None, :, 0], Z[:, None] - D[None, :, 1])
        k = q.argmin(axis=1)
        d, want = q[np.arange(len(k)), k], h[k]
        over = H[J, I] - want
        m = (over > 0) & (d <= SIDE) & (over < np.where(d <= BED, OTHER, BANK))          # (never where the line is nan)
        rail = shapely.LineString(D)
        for a in np.flatnonzero(m):
            p = shapely.Point(X[a], Z[a])
            road = [ways[w] for w in roads.query(p, predicate='intersects')]
            if d[a] > BED:
                m[a] = not any(driven or over[a] >= STEP for _, driven in road) and not (over[a] >= STEP and len(walls.query(shapely.LineString([D[k[a]], p]), predicate='intersects')))
            else:                                              # in the bed: a level crossing lies as even as the track, a street that only comes near keeps its ground
                m[a] = not any(driven and line.distance(rail) > 0.1 for line, driven in road)
        np.minimum.at(cap, (J[m], I[m]), want[m])
    cap[given(meta)] = np.inf
    N = np.minimum(H, cap)
    c = H - N
    log(f'beds of the railway: {int((c >= 0.02).sum())} corners lowered, by {c[c >= 0.02].mean() if (c >= 0.02).any() else 0:.2f} m on average, {c.max():.2f} at most')
    return N


def main():
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    H = meta['offset'] + np.fromfile(os.path.join(OUT, 'height.bin'), '<u2').reshape(meta['rows'], meta['cols']) * meta['scale']
    N = lay(H, meta)
    if '--dry' in sys.argv:
        return
    np.clip(np.round((N - meta['offset']) / meta['scale']), 0, 65535).astype('<u2').tofile(os.path.join(OUT, 'height.bin'))
    subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')], check=True)


if __name__ == '__main__':
    main()
