#!/usr/bin/env python3
"""What looks wrong at a wall (w19): .venv/bin/python pipeline/walls/check.py [--grid heights.f32] [--walls walls.json.gz] [--top 10] [--json out]

- back: points where a wall's line turns back on itself (several faces on top of each other)
- double: metres of wall with another one, of any layer, within 1.5 m along the same step
- peaks: points where the top leaves the line between the tops 3 m to either side by more than PEAK, and the survey's ground behind does not
- spikes: ground within 4 m of a wall that stands more than SPIKE over (cones) or under (pits) all the survey shows within 0.8 m of it;
  `ends` are those within 3 m of the end of a wall. Ranked by height and by how close to a street they are. Needs data-raw (the surveys)."""
import argparse
import gzip
import json
import math
import os
import sys

import numpy as np
import shapely
from scipy import ndimage
from shapely import STRtree
from shapely.geometry import LineString

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
from ground_check import STREETS, heights  # noqa: E402
from surface import bare, surface  # noqa: E402

PEAK, SPIKE, NEAR = 0.5, 0.5, 1.5
PLACES = {'cathedral': (100, -920), 'Riponne': (-75, -1040), 'Saint-François': (-100, -620), 'station': (-330, -330), 'Ouchy': (-450, 780)}


def load(name):
    b = open(os.path.join(ROOT, 'public/data', name) if not os.path.isabs(name) else name, 'rb').read()
    return json.loads(gzip.decompress(b) if b[:2] == b'\x1f\x8b' else b)


def lines(a):
    """[(name, (n, 4) x, z, foot, top, side)] of every layer that draws walls."""
    out = [(str(w.get('id')), np.asarray(w['p'], float).reshape(-1, 4), w['s'], w) for w in load(a.walls or 'walls/walls.json.gz')['walls']
           if w['k'] not in ('portal', 'barrel') and not w.get('nt')]
    for p in load('heroes/heroes.json')['parapets']:
        q = np.asarray(p['pts'], float).reshape(-1, 4)
        out.append(('heroes:' + p['zone'], q[:, [0, 2, 3, 1]], 0, None))
    return out


def along(p, ds=0.5):
    s = np.r_[0.0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    q = np.arange(ds / 2, s[-1], ds)
    return q, np.column_stack([np.interp(q, s, p[:, c]) for c in range(4)]), s


def check(a):
    W = lines(a)
    streets = STRtree([LineString(np.asarray(w['pts'], float).reshape(-1, 2)) for w in load('roads/roads.json')['ways'] if w['kind'] in STREETS and not w['tunnel']])
    out = {'walls': len(W), 'back': [], 'double': [], 'peaks': [], 'spikes': []}
    geo = [LineString(p[:, :2]) for _, p, _, _ in W]
    tree = STRtree(geo)
    twice = 0.0
    for n, (name, p, side, w) in enumerate(W):
        q, P, s = along(p)
        for k in range(1, len(p) - 1):
            u, v = p[k, :2] - p[k - 1, :2], p[k + 1, :2] - p[k, :2]
            if u @ v < -0.2 * np.hypot(*u) * np.hypot(*v) and min(np.hypot(*u), np.hypot(*v)) < 2.5:
                out['back'].append(dict(x=p[k, 0], z=p[k, 1], id=name))
        if len(P) < 2:
            continue
        t = np.gradient(P[:, :2], axis=0); t /= np.hypot(*t.T)[:, None] + 1e-9
        hit = {}
        for m in tree.query(geo[n].buffer(NEAR)):
            if m <= n:
                continue
            d = shapely.distance(geo[m], shapely.points(P[:, :2]))
            r = shapely.line_locate_point(geo[m], shapely.points(P[:, :2]))
            _, o, so = along(W[m][1], 0.25)
            k = np.clip((r / 0.25).astype(int), 0, max(len(o) - 1, 0))
            if len(o) < 2:
                continue
            to = np.gradient(o[:, :2], axis=0); to /= np.hypot(*to.T)[:, None] + 1e-9
            same = np.minimum(P[:, 3], o[k, 3]) - np.maximum(P[:, 2], o[k, 2]) > 0.5 * np.minimum(P[:, 3] - P[:, 2], o[k, 3] - o[k, 2])
            on = (d < NEAR) & (np.abs((t * to[k]).sum(1)) > 0.8) & same & (r > 0.05) & (r < so[-1] - 0.05)
            if on.sum() >= 3:
                hit[m] = on
        for m, on in hit.items():
            twice += on.sum() * 0.5
            c = P[np.flatnonzero(on)[on.sum() // 2]]
            out['double'].append(dict(x=c[0], z=c[1], id=name, other=W[m][0], m=on.sum() * 0.5))
        if side and s[-1] > 4:
            nx, nz = -t[:, 1] * side, t[:, 0] * side
            g = np.median([bare(P[:, 0] - nx * o, P[:, 1] - nz * o) for o in (0.75, 1.25, 1.75)], 0)
            f = lambda v, at: np.interp(at, q, v)
            off = lambda v: v - (f(v, q - 3) + f(v, q + 3)) / 2
            e = np.where(np.sign(off(P[:, 3])) == np.sign(off(g)), np.abs(off(P[:, 3])) - np.abs(off(g)), np.abs(off(P[:, 3])))
            lab, c = ndimage.label(e > PEAK)
            for r in range(1, c + 1):
                k = int(np.argmax(np.where(lab == r, e, -1)))
                out['peaks'].append(dict(x=P[k, 0], z=P[k, 1], id=name, h=float(e[k])))
    out['double m'] = twice
    # the ground beside the walls, every half metre
    x0, z0, n, m = -1245, -1495, 4980, 5980
    near = np.zeros((m, n), bool)
    for _, p, side, _ in W:
        if side:
            _, P, _ = along(p, 0.25)
            i, j = ((P[:, 0] - x0) * 2).astype(int), ((P[:, 1] - z0) * 2).astype(int)
            ok = (i > 0) & (j > 0) & (i < n) & (j < m)
            near[j[ok], i[ok]] = True
    near = ndimage.distance_transform_edt(~near) * 0.5 < 4
    import condition_corridors as cc
    cells = np.load(os.path.join(ROOT, 'data-raw/terrain/ground_check.npz'))
    j, i = np.nonzero(near)
    x, z = x0 + 0.25 + i / 2, z0 + 0.25 + j / 2
    vi, vj = np.rint((x + 1249) / 2).astype(int), np.rint((z + 1499) / 2).astype(int)
    ok = ~cells['house'][vj, vi] & ~cells['laid'][vj, vi]
    x, z, i, j = x[ok], z[ok], i[ok], j[ok]
    h = heights(x, z, a)
    lo, hi = np.full(len(x), np.inf), np.full(len(x), -np.inf)
    for dx in (-0.75, -0.25, 0.25, 0.75):
        for dz in (-0.75, -0.25, 0.25, 0.75):
            b, sf = bare(x + dx, z + dz), surface(x + dx, z + dz)
            lo, hi = np.fmin(lo, b), np.fmax(hi, b)
            lo, hi = np.where(np.abs(sf - b) < 3, np.fmin(lo, sf), lo), np.where(np.abs(sf - b) < 3, np.fmax(hi, sf), hi)
    e = np.maximum(h - hi, 0) - np.maximum(lo - h, 0)
    E = np.zeros((m, n)); E[j, i] = e
    ends = STRtree(shapely.points([q for _, p, s, w in W if s for q in (p[0, :2], p[-1, :2])]))
    for sign, what in ((1, 'cone'), (-1, 'pit')):
        lab, c = ndimage.label(sign * E > SPIKE, np.ones((3, 3)))
        if not c:
            continue
        r = np.arange(1, c + 1)
        size, top, at = ndimage.sum(lab > 0, lab, r), ndimage.maximum(sign * E, lab, r), ndimage.maximum_position(sign * E, lab, r)
        X = np.array([(x0 + 0.25 + q[1] / 2, z0 + 0.25 + q[0] / 2) for q in at])
        pts = shapely.points(X)
        ds = shapely.distance(streets.geometries.take(streets.nearest(pts)), pts)
        de = shapely.distance(ends.geometries.take(ends.nearest(pts)), pts)
        for q in range(c):
            if size[q] >= 2:
                out['spikes'].append(dict(x=X[q][0], z=X[q][1], what=what, h=float(top[q]), m2=float(size[q] / 4), street=float(ds[q]), end=bool(de[q] < 3),
                                          rank=float(top[q] * math.sqrt(size[q]) / max(ds[q], 4))))
    out['spikes'].sort(key=lambda q: -q['rank'])
    return out


def count(r, near=None):
    f = (lambda q: True) if near is None else (lambda q: math.dist((q['x'], q['z']), near) < 180)
    S = [q for q in r['spikes'] if f(q)]
    c = lambda **k: sum(all(q[a] == b for a, b in k.items()) for q in S)
    return dict(back=sum(map(f, r['back'])), double=sum(map(f, r['double'])), peaks=sum(map(f, r['peaks'])), cones=c(what='cone'), pits=c(what='pit'),
                ends=c(end=True), high_near_street=sum(q['h'] > 1 and q['street'] < 15 for q in S))


if __name__ == '__main__':
    p = argparse.ArgumentParser(); p.add_argument('--grid'); p.add_argument('--walls'); p.add_argument('--top', type=int, default=8); p.add_argument('--json')
    a = p.parse_args(); r = check(a)
    if a.json:
        json.dump(r, open(a.json, 'w'), default=float)
    print('all', count(r), 'double m', round(r['double m']))
    for k, v in PLACES.items():
        print(f'  {k}:', count(r, v))
    for k in ('spikes', 'double', 'peaks', 'back'):
        L = sorted(r[k], key=lambda q: -q.get('rank', q.get('m', q.get('h', 0))))
        print(k, *[' '.join(f'{c}={v:.1f}' if isinstance(v, float) else f'{c}={v}' for c, v in q.items()) for q in L[:a.top]], sep='\n  ')
