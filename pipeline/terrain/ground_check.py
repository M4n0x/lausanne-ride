#!/usr/bin/env python3
"""How far is the ground in the game from the half-metre survey, and where does one see it? (w19)

  .venv/bin/python pipeline/terrain/ground_check.py [--grid heights.f32] [--walls walls.json.gz] [--top 20] [--json out.json]

- streets: metres of lane (three lines between the kerbs, a point every metre) more than 0.15 / 0.3 m off the survey
- bends: places on those lines where the ground bends by more than BEND within 4 m and the survey does not
- slopes: free ground (no way, house, deck, water; not where the survey is out of date) that a rider sees from a street. A cell is wrong
  where the drawn surface lies more than 0.5 m off the survey, and jagged where two neighbouring triangles meet at a kink of more than
  KINK (m, over the 2 m cell) that the survey's own points do not have. `seen` weighs a cell by how near and how often it is seen.
Needs data-raw (the surveys): a tool for this pipeline, not a test."""
import argparse
import json
import os
import subprocess
import sys
import tempfile

import numpy as np
import shapely
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from refit import today as bare  # noqa: E402  (the 2021 survey, but where that of 2025 sees something lower)
from surface import surface  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'roads'))
X0, Z0, RES, COLS, ROWS = -1249, -1499, 2, 1250, 1500
BEND, KINK, OFF = 0.12, 0.6, 0.5
STREETS = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'primary_link', 'secondary_link',
           'tertiary_link', 'busway'}
CACHE = os.path.join(ROOT, 'data-raw', 'terrain', 'ground_check.npz')


def heights(x, z, a, nocut=False):
    with tempfile.TemporaryDirectory() as d:
        np.column_stack([np.ravel(x), np.ravel(z)]).astype('<f8').tofile(d + '/p')
        subprocess.run(['node', os.path.join(ROOT, 'tools/ground-heights.mjs'), d + '/p', d + '/h', *(['--grid', a.grid] if a.grid else []),
                        *(['--walls', a.walls] if a.walls else []), *(['--fronts', a.fronts] if getattr(a, 'fronts', None) else []), *(['--nocut'] if nocut else [])], check=True, cwd=ROOT)
        return np.fromfile(d + '/h', '<f4').astype(float).reshape(np.shape(x))


def lanes(ways):
    """Three lines between the kerbs of every measured street: x, z, way, line; a point every metre."""
    out = []
    for w in ways:
        if w['kind'] not in STREETS or w['bridge'] or w['tunnel'] or w.get('ys') or not w.get('e'):
            continue
        p = np.asarray(w['pts'], float).reshape(-1, 2)
        s = np.r_[0.0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        if s[-1] < 8:
            continue
        q = np.arange(0.5, s[-1], 1.0)
        x, z = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])
        tx, tz = np.gradient(np.interp(q, s, p[:, 0])), np.gradient(np.interp(q, s, p[:, 1]))
        l = np.hypot(tx, tz) + 1e-9
        e = np.asarray(w['e'], float).reshape(-1, 5)
        a, b = -np.interp(q, e[:, 0] / 10, e[:, 1]) / 100, np.interp(q, e[:, 0] / 10, e[:, 2]) / 100
        for n, f in enumerate((0.12, 0.5, 0.88)):
            t = a + (b - a) * f
            out.append(np.column_stack([x - tz / l * t, z + tx / l * t, np.full(len(q), w['id']), np.full(len(q), n)]))
    return np.concatenate(out)


def scene():
    """What does not change with the ground: masks, how well each cell is seen from the streets. Kept in data-raw."""
    ways = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']
    if os.path.exists(CACHE):
        z = np.load(CACHE)
        return ways, z['free'], z['seen']
    import gzip
    import condition_corridors as cc
    meta, fixed, _ = cc.load_height()
    grid = cc.Grid(meta, np.zeros((ROWS, COLS)))
    bld = np.asarray(cc.rasterize(grid, [f[0] if isinstance(f, tuple) else f for f in cc.load_footprints()]), bool)
    on = np.zeros((ROWS, COLS), bool)
    for w in ways:
        p = np.asarray(w['pts'], float).reshape(-1, 2)
        if len(p) < 2 or w['tunnel']:
            continue
        g = shapely.Polygon(p) if w.get('area') and len(p) > 3 else shapely.LineString(p).buffer((w.get('width') or 2) / 2 + (2.0 if w.get('e') else 0.3))
        win = cc.rasterize_window(grid, g.buffer(0))
        if win:
            on[win[0]] |= win[1]
    X, Z = np.meshgrid(X0 + RES * np.arange(COLS), Z0 + RES * np.arange(ROWS))
    g = bare(X, Z)
    H = np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2').reshape(ROWS, COLS) * 0.01 + 300
    free = ~ndimage.binary_dilation(bld, np.ones((3, 3))) & ~on & np.isfinite(g) & (g > meta['lakeLevel'] + 1) & (np.abs(fixed - g) < 1.0)
    # sight lines from 1.7 m above every 15th metre of the streets
    see = np.zeros((ROWS, COLS))
    top = np.where(bld, 1e4, H)
    di, dj = np.meshgrid(np.arange(-30, 31), np.arange(-30, 31))
    r = np.hypot(di, dj)
    keep = (r > 1) & (r <= 30)
    di, dj, r = di[keep], dj[keep], r[keep]
    for w in ways:
        if w['kind'] not in STREETS or w['tunnel'] or w['bridge']:
            continue
        line = shapely.LineString(np.asarray(w['pts'], float).reshape(-1, 2))
        for s in np.arange(min(7.5, line.length / 2), line.length, 15.0):
            q = line.interpolate(s)
            i, j = int(round((q.x - X0) / RES)), int(round((q.y - Z0) / RES))
            ok = (i + di >= 0) & (i + di < COLS) & (j + dj >= 0) & (j + dj < ROWS) & (0 <= i < COLS) & (0 <= j < ROWS)
            if not ok.any():
                continue
            a, b, d = di[ok], dj[ok], r[ok]
            eye, end = H[j, i] + 1.7, H[j + b, i + a] + 0.3
            clear = np.ones(len(a), bool)
            for f in np.linspace(0.08, 0.92, 12):
                clear &= top[np.rint(j + b * f).astype(int), np.rint(i + a * f).astype(int)] < eye + (end - eye) * f + 0.2
            np.add.at(see, (j + b[clear], i + a[clear]), 1 / np.maximum(d[clear], 3) ** 2)
    np.savez_compressed(CACHE, free=free, seen=see, house=bld, laid=np.abs(fixed - g) > 1.0)
    return ways, free, see


def check(a):
    ways, free, seen = scene()
    out = {}
    L = lanes(ways)
    x, z = L[:, 0], L[:, 1]
    inside = (x > X0 + 4) & (x < -X0 - 4) & (z > Z0 + 4) & (z < -Z0 - 4)
    L, x, z = L[inside], x[inside], z[inside]
    h, b, sf = heights(x, z, a), bare(x, z), surface(x, z)
    near = np.stack([bare(x + dx, z + dz) for dx in (-0.5, 0, 0.5) for dz in (-0.5, 0, 0.5)])
    sure = (np.abs(b - sf) < 0.25) & (np.ptp(near, axis=0) < 0.5)            # open, even ground in both surveys
    d = np.where(sure, h - np.median(near, 0), np.nan)
    out['lane m'] = int(sure.sum())
    out['lane m off > 0.15'], out['lane m off > 0.3'] = int((np.abs(d) > 0.15).sum()), int((np.abs(d) > 0.3).sum())
    same = (L[4:, 2] == L[:-4, 2]) & (L[4:, 3] == L[:-4, 3])
    bend = np.where(same, d[4:] + d[:-4] - 2 * d[2:-2], np.nan) / 2
    out['bends'] = int((np.abs(bend) > BEND).sum())
    out['spots'] = [dict(x=round(float(x[k + 2]), 1), z=round(float(z[k + 2]), 1), way=int(L[k + 2, 2]), bend=round(float(bend[k]), 2))
                    for k in np.argsort(-np.nan_to_num(np.abs(bend)))[:400]]
    # slopes: 4 x 4 points in each cell
    j, i = np.nonzero(free[:-1, :-1] & free[1:, :-1] & free[:-1, 1:] & free[1:, 1:] & (seen[:-1, :-1] > 0))
    u = (np.arange(4) + 0.5) / 4
    px = X0 + RES * (i[:, None] + np.tile(u, 4)); pz = Z0 + RES * (j[:, None] + np.repeat(u, 4))
    e = heights(px, pz, a, nocut=True) - bare(px, pz)
    off = np.sqrt((e ** 2).mean(1))
    cut = np.isnan(off)
    s = seen[j, i]
    out['cells'] = int((~cut).sum())
    out['cells off > 0.5'] = int((off > OFF).sum()); out['seen off > 0.5'] = round(float(s[off > OFF].sum()), 1)
    G = heights(*np.meshgrid(X0 + RES * np.arange(COLS), Z0 + RES * np.arange(ROWS)), a)
    X, Z = np.meshgrid(X0 + RES * np.arange(COLS), Z0 + RES * np.arange(ROWS))
    S = bare(X, Z)
    num = 0; w8 = 0.0; K = np.zeros((ROWS, COLS))
    for q in (lambda A: (A[:-2, :-2] + A[1:-1, 1:-1] - A[:-2, 1:-1] - A[1:-1, :-2]),      # across the diagonal of a cell
              lambda A: (A[:-2, 2:] + A[2:, 1:-1] - A[1:-1, 1:-1] - A[1:-1, 2:]),         # across its upper edge
              lambda A: (A[2:, :-2] + A[1:-1, 2:] - A[1:-1, 1:-1] - A[2:, 1:-1])):        # across its left edge
        kg, ks = q(G), q(S)
        k = np.where(np.sign(kg) == np.sign(ks), np.maximum(np.abs(kg) - np.abs(ks), 0), np.abs(kg))
        K[1:-1, 1:-1] = np.maximum(K[1:-1, 1:-1], np.nan_to_num(k))
    plain = np.zeros((ROWS, COLS), bool); plain[j[~cut], i[~cut]] = True
    bad = plain & (K > KINK)
    out['kinks'] = int(bad.sum()); out['seen kinks'] = round(float(seen[bad].sum()), 1)
    score = np.where(bad, K * seen, 0)
    lab, n = ndimage.label(ndimage.binary_dilation(bad, np.ones((3, 3))), np.ones((3, 3)))
    tot = ndimage.sum(score, lab, np.arange(1, n + 1)); at = ndimage.maximum_position(score, lab, np.arange(1, n + 1))
    out['slopes'] = [dict(x=int(X[at[q]]), z=int(Z[at[q]]), kink=round(float(K[at[q]]), 2), seen=round(float(tot[q]), 2)) for q in np.argsort(-tot)[:200]]
    return out


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--grid'); p.add_argument('--walls'); p.add_argument('--top', type=int, default=12); p.add_argument('--json')
    a = p.parse_args(); r = check(a)
    if a.json:
        json.dump(r, open(a.json, 'w'))
    print({k: v for k, v in r.items() if not isinstance(v, list)})
    for k in ('spots', 'slopes'):
        print(k, *[' '.join(f'{c}={v}' for c, v in q.items()) for q in r[k][:a.top]], sep='\n  ')
