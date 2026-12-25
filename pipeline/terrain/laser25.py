"""Ground rebuilt since bare() was flown (2021), as the classified laser points of 2025 show it (w19).

`laser25.json` holds the ground points' median height per 0.5 m cell for the areas where the two differ and a rider sees it: a park raised
along its new wall, a yard dug out in front of a hall. surface.bare() answers with these heights, so walls, streets and free ground follow
them without a rule of their own; survey_fixes.apply() lays them on the raw 2 m grid. Cells without a point (under a tree, a wall, a car) have
the height of the nearest one. What stands on the ground but was taken for it (canopies, decks, lorries) is left out when an area is measured.

  .venv/bin/python pipeline/terrain/laser25.py <points.npy: x, z, y of the ground points> <areas.json>     # areas: [{name, poly, not: [poly …]}]
adds or replaces those areas in the file. Reading it needs no raw data."""
import base64
import json
import os
import zlib

import numpy as np
import shapely
from scipy import ndimage

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'laser25.json')
STEP, ZERO, UNIT = 0.5, 400.0, 0.03      # m: size of a cell; heights are stored in steps of UNIT over ZERO
_areas = None


def areas(path=FILE):
    """[(name, polygon, x0, z0, heights [rows, cols])]"""
    global _areas
    if _areas is None or path != FILE:
        out = []
        for a in json.load(open(path))['areas'] if os.path.exists(path) else []:
            y = np.frombuffer(zlib.decompress(base64.b64decode(a['y'])), '<i2').reshape(a['rows'], a['cols'])
            out.append((a['name'], shapely.Polygon(a['poly']), a['x0'], a['z0'], np.cumsum(y.astype(int), 1) * UNIT + ZERO))
        if path != FILE:
            return out
        _areas = out + areas(os.path.join(os.path.dirname(FILE), 'tops.json'))      # (gardens and car parks on garages and halls: tops.py)
    return _areas


def over(x, z, y):
    """The heights y (any shape) at x, z with those of the areas in place of theirs."""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    for _, poly, x0, z0, h in areas():
        a = poly.bounds
        m = (x > a[0]) & (x < a[2]) & (z > a[1]) & (z < a[3])
        if m.any():
            m[m] = shapely.contains_xy(poly, x[m], z[m])
            y[m] = h[np.clip(((z[m] - z0) / STEP).astype(int), 0, h.shape[0] - 1), np.clip(((x[m] - x0) / STEP).astype(int), 0, h.shape[1] - 1)]
    return y


def inside(x, z, margin=0.0):
    """Which of the points x, z lie in one of the areas, or up to margin m beside it."""
    m = np.zeros(np.shape(x), bool)
    for _, poly, *_ in areas():
        m |= shapely.contains_xy(poly.buffer(margin), x, z)
    return m


def lay(H, meta, some=None):
    """A copy of the 2 m grid H with the areas laid on it (`some`: only those of this file)."""
    H = H.copy()
    for _, poly, *_ in areas() if some is None else areas(some):
        a = np.asarray(poly.bounds)
        i0, j0 = np.maximum(((a[:2] - [meta['x0'], meta['z0']]) // meta['res']).astype(int), 0)
        i1, j1 = np.minimum(((a[2:] - [meta['x0'], meta['z0']]) // meta['res']).astype(int) + 2, [meta['cols'], meta['rows']])
        X, Z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(i0, i1), meta['z0'] + meta['res'] * np.arange(j0, j1))
        H[j0:j1, i0:i1] = over(X, Z, H[j0:j1, i0:i1].astype(float))
    return H


def keep(H, meta):
    """Sets the vertices of the grid H inside an area's `keep` polygon back on the measured ground: a square one walks onto level, beside
    a stair whose slope the fits of the ways had carried 0.5 m up and down over it (Bel-Air). -> how many"""
    M, L = np.zeros(H.shape, bool), lay(H, meta)
    X, Z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(meta['cols']), meta['z0'] + meta['res'] * np.arange(meta['rows']))
    for a in json.load(open(FILE))['areas']:
        if 'keep' in a:
            M |= shapely.contains_xy(shapely.Polygon(a['keep']), X, Z)
    H[M] = L[M]
    return int(M.sum())


def measure(P, area):
    """The record of an area from the ground points P (x, z, y)."""
    poly = shapely.Polygon(area['poly'])
    a = poly.bounds
    x0, z0 = np.floor(a[0]), np.floor(a[1])
    cols, rows = int(np.ceil((a[2] - x0) / STEP)), int(np.ceil((a[3] - z0) / STEP))
    q = P[(P[:, 0] >= x0) & (P[:, 0] < x0 + cols * STEP) & (P[:, 1] >= z0) & (P[:, 1] < z0 + rows * STEP)]
    for hole in area.get('not', []):
        q = q[~shapely.contains_xy(shapely.Polygon(hole), q[:, 0], q[:, 1])]
    c = ((q[:, 1] - z0) / STEP).astype(int) * cols + ((q[:, 0] - x0) / STEP).astype(int)
    o = np.lexsort((q[:, 2], c))
    u, k, n = np.unique(c[o], return_index=True, return_counts=True)
    h = np.full(rows * cols, np.nan)
    h[u] = q[o, 2][k + n // 2]
    h = h.reshape(rows, cols)
    for f in area.get('level', []):                                      # hidden from above: a floor under a house, [poly, height]
        X, Z = np.meshgrid(x0 + STEP * (np.arange(cols) + .5), z0 + STEP * (np.arange(rows) + .5))
        h[shapely.contains_xy(shapely.Polygon(f[0]), X, Z)] = f[1]
    j, i = ndimage.distance_transform_edt(np.isnan(h), return_distances=False, return_indices=True)
    h = ndimage.median_filter(h[j, i], 3, mode='nearest')                 # (single stones and leaves out, steps stay)
    X, Z = np.meshgrid(x0 + STEP * (np.arange(cols) + .5), z0 + STEP * (np.arange(rows) + .5))
    out = ~shapely.dwithin(poly, shapely.points(X, Z), STEP)              # (never read: they repeat the value before them and cost nothing)
    for r in np.nonzero(out.any(1))[0]:
        keep = np.maximum.accumulate(np.where(out[r], 0, np.arange(cols)))
        h[r] = np.where(out[r], h[r, keep], h[r])
    d = np.diff(np.round((h - ZERO) / UNIT).astype(int), axis=1, prepend=0)
    return dict(name=area['name'], poly=area['poly'], **{k: area[k] for k in ('keep', 'front') if k in area}, x0=float(x0), z0=float(z0), rows=rows, cols=cols,
                y=base64.b64encode(zlib.compress(d.astype('<i2').tobytes(), 9)).decode())


if __name__ == '__main__':
    import sys
    pts, new = np.load(sys.argv[1], mmap_mode='r'), json.load(open(sys.argv[2]))
    d = json.load(open(FILE)) if os.path.exists(FILE) else dict(source='swissSURFACE3D (c) swisstopo 2025: ground points, median per 0.5 m; steps of 3 cm over 400 m, differences along each row, int16, zlib, base64', areas=[])
    names = {a['name'] for a in new}
    d['areas'] = [a for a in d['areas'] if a['name'] not in names] + [measure(np.asarray(pts[(pts[:, 0] > min(p[0] for p in a['poly']) - 2) & (pts[:, 0] < max(p[0] for p in a['poly']) + 2)]), a) for a in new]
    json.dump(d, open(FILE, 'w'), indent=1)
    print(len(d['areas']), 'areas,', os.path.getsize(FILE), 'B')
