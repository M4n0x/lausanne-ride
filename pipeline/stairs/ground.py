#!/usr/bin/env python3
"""The ground beside stairs on its own level, right up to the flight (w19).

    .venv/bin/python -W ignore pipeline/stairs/ground.py [--dry]

Last step of the terrain bake (condition_corridors.py calls beside_stairs) and runnable alone on height.bin; a second run changes nothing. The
bake lays the ground flat across a flight, 2.5 m to each side: a terrace beside a stair in a cut sank to the steps, a bank grew where a wall is.
Corners of the grid beside a flight (REACH) take the surveyed ground of their own side where they are more than TOL off; corners on a street
stay. What lies under the flight itself does not matter: the opening is cut out when drawn (src/world/stairs/pits.js).
"""
import gzip
import json
import math
import os
import subprocess
import sys
import tempfile

import numpy as np
import shapely
from shapely.geometry import LineString

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data')
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'stairs'))
REACH, TOL, FREE, ENDS = 2.8, 0.25, 0.7, 0.9          # m beside the edge; m off; m from an end that stay as they are; m the ground before an end may be off
LEAVE = 0.3          # m: so far a corner may leave both its own level and the survey for a path's slope: where a path is mapped across a step, humps of 2 m stood in level streets
MOTOR = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service', 'trunk', 'motorway', 'primary_link', 'secondary_link'}


def paths_past(H, meta, log=print):
    """The paths that lead past a flight or up to it keep an even slope: pipeline/stairs/paths.mjs, with the height the game uses."""
    with tempfile.TemporaryDirectory() as d:
        a, b = os.path.join(d, 'in.bin'), os.path.join(d, 'out.bin')
        np.round((H - meta['offset']) / meta['scale']).astype('<u2').tofile(a)
        log(subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'stairs', 'paths.mjs'), a, b], cwd=ROOT, check=True, capture_output=True, text=True).stdout.strip())
        N = meta['offset'] + np.fromfile(b, '<u2').reshape(H.shape).astype(np.float64) * meta['scale']
    from surface import bare
    j, i = np.nonzero(np.abs(N - H) > LEAVE)
    g = bare(meta['x0'] + i * meta['res'], meta['z0'] + j * meta['res'])
    k = np.isfinite(g)
    j, i, g = j[k], i[k], g[k]
    v = np.clip(N[j, i], np.minimum(H[j, i], g) - LEAVE, np.maximum(H[j, i], g) + LEAVE)
    log(f'{int((np.abs(v - N[j, i]) > 0.01).sum())} of them held back by the survey')
    N[j, i] = v
    return N


def beside_stairs(H, meta, log=print):
    from surface import bare, surface
    from survey import along
    with open(os.path.join(OUT, 'stairs', 'stairs.json')) as f:
        S = json.load(f)
    with open(os.path.join(OUT, 'roads', 'roads.json')) as f:
        ways = json.load(f)['ways']
    H = H.copy()
    shore = np.minimum(H, meta['lakeLevel'] + 0.53)
    wet = H <= meta['lakeLevel'] + 0.5                 # the lake and its shore stay as surveyed, also where bathers' steps go down into it
    streets = shapely.STRtree([LineString(np.array(w['pts']).reshape(-1, 2)).buffer(w['width'] / 2) for w in ways if w['kind'] in MOTOR and not w['bridge'] and not w['tunnel'] and len(w['pts']) > 3])
    with gzip.open(os.path.join(OUT, 'walls', 'walls.json.gz')) as f:
        held = shapely.STRtree([LineString(np.array(w['p']).reshape(-1, 4)[:, :2]) for w in json.load(f)['walls'] if w['k'] not in ('portal', 'barrel') and len(w['p']) > 4])

    def behind(xy, p, reach):                          # does a wall stand between the corner and the edge of the flight?
        l, c = LineString(p), shapely.Point(xy); e = l.interpolate(l.project(c)); r = c.distance(e)
        f = min(reach / r, 1.0) if r else 0.0
        return len(held.query(LineString([xy, (xy[0] + (e.x - xy[0]) * f, xy[1] + (e.y - xy[1]) * f)]), predicate='intersects')) > 0
    lines = [(f, np.array(f['p']).reshape(-1, 2)) for f in S['flights'] if not f.get('fixed')]
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    want, off, paved = {}, {}, set()                # paved: corners on a street that move all the same (`street` in by_hand.json)
    for f, p in lines:
        m = f['w'] / 2 + REACH + 1
        i0, i1 = (int(v) for v in ((p[:, 0].min() - m - x0) // res, (p[:, 0].max() + m - x0) // res + 1))
        j0, j1 = (int(v) for v in ((p[:, 1].min() - m - z0) // res, (p[:, 1].max() + m - z0) // res + 1))
        if i1 < 0 or j1 < 0 or i0 >= meta['cols'] or j0 >= meta['rows']:
            continue
        jj, ii = (q.ravel() for q in np.mgrid[max(j0, 0):min(j1, meta['rows'] - 1) + 1, max(i0, 0):min(i1, meta['cols'] - 1) + 1])
        X = np.c_[x0 + ii * res, z0 + jj * res]
        L, s, t, ok = along(p, X)
        d = np.abs(t) - f['w'] / 2
        for q in np.nonzero(ok & (d > 0.1) & (d < REACH) & (s > (FREE if f['id'] > 999 else -0.01)) & (s < L - FREE))[0]:   # (id < 1000: its head is a house door)
            g = f.get('r' if t[q] > 0 else 'l')
            if not g or f.get('fr' if t[q] > 0 else 'fl'):
                continue
            h = float(np.interp(s[q], np.linspace(0, L, len(g)), g))
            if d[q] > 1.2:                             # further out: the surveyed ground at the corner itself, unless it is another level
                b = float(bare(X[q:q + 1, 0], X[q:q + 1, 1])[0])
                if math.isfinite(b) and abs(b - h) < 1.5:
                    h = b
                elif abs(H[jj[q], ii[q]] - b) < 0.5 and behind(X[q], p, d[q] - 0.2):
                    continue                           # (the terrace over the flight, on the far side of its wall: it sank by up to 6 m)
            k = (int(jj[q]), int(ii[q]))
            if k not in want or d[q] < want[k][0]:
                want[k] = (float(d[q]), h, X[q])
        inside = ok & (d <= 0.1)
        for q in np.nonzero(inside)[0]:
            off[(int(jj[q]), int(ii[q]))] = 1
    for w in S['wells']:
        m = 11
        for j in range(int((w['z'] - m - z0) // res), int((w['z'] + m - z0) // res) + 2):
            for i in range(int((w['x'] - m - x0) // res), int((w['x'] + m - x0) // res) + 2):
                x, z = x0 + i * res, z0 + j * res; r = math.hypot(x - w['x'], z - w['z'])
                if r < m:
                    b = float(bare(np.array([x]), np.array([z]))[0]) if r > w['r'] + 1.6 else w['g']
                    want[(j, i)] = (0., b if math.isfinite(b) and abs(b - w['g']) < 0.6 else w['g'], np.array([x, z]))
    with open(os.path.join(ROOT, 'pipeline', 'stairs', 'by_hand.json')) as f:
        for q in json.load(f)['level']:                # a shaft or slit narrower than the grid: the ground round it goes on over it
            l = shapely.LineString(np.array(q['p']).reshape(-1, 2)); b = l.buffer(q['r'] + 3).bounds
            for j in range(int((b[1] - z0) // res), int((b[3] - z0) // res) + 2):
                for i in range(int((b[0] - x0) // res), int((b[2] - x0) // res) + 2):
                    x, z = x0 + i * res, z0 + j * res
                    if q.get('under') and l.distance(shapely.Point(x, z)) < q['r']:
                        off.pop((j, i), None)          # (a corner under the steps, in a cell that a wall cuts: there the ground is drawn from it)
                    if l.distance(shapely.Point(x, z)) < q['r'] and ('h' in q or H[j, i] < q['low'] + 0.9) and (j, i) not in off:
                        if 'h' in q:
                            want[(j, i)] = (0., q['h'], np.array([x, z]))
                            if q.get('street'):
                                paved.add((j, i))
                            continue
                        gx, gz = (v.ravel() for v in np.meshgrid(x + np.arange(-3, 3.1, 0.5), z + np.arange(-3, 3.1, 0.5))); v = bare(gx, gz); v = v[(v > q['low']) & (np.hypot(gx - x, gz - z) < 3)]
                        if len(v):
                            want[(j, i)] = (0., float(np.median(v)), np.array([x, z]))
    n, most = 0, 0.
    for (j, i), (d, h, xy) in want.items():
        if (j, i) in off or wet[j, i] or abs(H[j, i] - h) < TOL and d > 0:
            continue
        P = shapely.Point(xy)
        if (j, i) not in paved and any(streets.geometries[k].contains(P) for k in streets.query(P)):
            continue
        h = round((h - meta['offset']) / meta['scale']) * meta['scale'] + meta['offset']
        if abs(h - H[j, i]) > 0.005:
            n += 1; most = max(most, abs(h - H[j, i])); H[j, i] = h
    # in front of both ends: the ground meets the first and the last step, where it is at most ENDS off (a path was drawn by the 2 m grid)
    on = lambda i, j: any(streets.geometries[k].contains(shapely.Point(x0 + i * res, z0 + j * res)) for k in streets.query(shapely.Point(x0 + i * res, z0 + j * res)))
    blocks = [(shapely.Polygon(np.array(q['p']).reshape(-1, 2)), q['y'][1]) for q in S.get('solids', []) if not q.get('h')]
    ends, first = 0, {}
    for _ in range(3):
        for f, p in lines:
            for a, b, y, bit in ((p[0], p[1], f['y'][1], 1), (p[-1], p[-2], f['y'][-1], 2)):
                if f.get('shut', 0) & bit or f.get('row'):     # (`row`: the corners beside it lie under its neighbours; src/world/stairs/pits.js sets the ground before a broad flight)
                    continue
                u = (a - b) / np.hypot(*(a - b)); e = a + u * 0.3
                if any(abs(top - y) < 0.6 and q.contains(shapely.Point(e)) for q, top in blocks):
                    continue                               # (a landing of masonry carries itself, pits.js: the ground raised under one stood 4.8 m high before the wall below it, report 155)
                c, r = (e[0] - x0) / res, (e[1] - z0) / res; i, j = int(c), int(r)
                if not (2 < i < meta['cols'] - 3 and 2 < j < meta['rows'] - 3):
                    continue
                fx, fz = c - i, r - j; A, B, C, D = H[j, i], H[j, i + 1], H[j + 1, i], H[j + 1, i + 1]
                d = y - (A + (B - A) * fx + (C - A) * fz if fx + fz <= 1 else D + (C - D) * (1 - fx) + (B - D) * (1 - fz))
                if abs(d) >= ENDS:                         # further off only where the survey has the ground at the flight's end too
                    o = np.array([0.4, 0.8, 1.2]); q = [np.asarray(g(a[0] + u[0] * o, a[1] + u[1] * o), float) for g in (bare, surface)]
                    if abs(d) > 7 or not min(np.max(np.abs(np.nan_to_num(v, nan=1e3) - y)) for v in q) < 0.45:
                        continue
                if abs(d) < 0.02:
                    continue
                ends += 1
                for jj in range(j - 1, j + 3):
                    for ii in range(i - 1, i + 3):
                        v = np.array([x0 + ii * res, z0 + jj * res]) - a; o, t = v @ u, abs(v[0] * u[1] - v[1] * u[0])
                        if -2 < o < 1.8 and t < f['w'] / 2 + 1.4 and (o < 0.4 and t < f['w'] / 2 or o >= -0.1) and not wet[jj, ii] and not on(ii, jj):
                            was = first.setdefault((jj, ii), H[jj, ii])      # (never past the end's own level: a corner on a terrace beside it pulls the others too far)
                            h = min(max(H[jj, ii] + d, min(was, y) - 0.12), max(was, y) + 0.12)
                            H[jj, ii] = round((h - meta['offset']) / meta['scale']) * meta['scale'] + meta['offset']
    H = np.where(wet, H, np.maximum(H, shore))         # ...and no dry corner goes down to it before the lowest step
    log(f'beside stairs: {n} corners on the level of their side, up to {most:.2f} m; {ends} times the ground before an end moved to it')
    return paths_past(H, meta, log)


def main():
    with open(os.path.join(OUT, 'terrain', 'meta.json')) as f:
        meta = json.load(f)
    p = os.path.join(OUT, 'terrain', 'height.bin')
    q = np.fromfile(p, '<u2').reshape(meta['rows'], meta['cols'])
    H = beside_stairs(meta['offset'] + q.astype(np.float64) * meta['scale'], meta)
    if '--dry' in sys.argv:
        return
    np.round((H - meta['offset']) / meta['scale']).astype('<u2').tofile(p)
    subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
