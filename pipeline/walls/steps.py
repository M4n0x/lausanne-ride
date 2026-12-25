#!/usr/bin/env python3
"""Which sheer steps beside the streets have no wall, and why (w19): .venv/bin/python pipeline/walls/steps.py [--walls file] [--at x,z] [--json file]

Every metre along both sides of every measured street: the best line of steps (build.py along_step) of LEAST m or more within a metre,
up to STREET_REACH behind the pavement. `bare`: no wall within 1 m. A step that is a house's own wall, or gone since the survey, does
not count. The reasons are build.py's own rules, asked again."""
import collections
import gzip
import json
import sys

import numpy as np
import shapely
from shapely.geometry import LineString, Point

import build as b

LEAST = 1.4


def why(w, p, n):
    """The rules that keep a street's wall off this point."""
    out = []
    if any(b._keeps[i].contains(p) for i in b._keep_tree.query(p)) if b._keep_tree is not None else False:
        out.append('keep-out')
    for i in b._all_tree.query(p.buffer(12.0)):
        v = b._path_ways[i]
        g = b.way_gap(i, p)
        if v is w or g >= b.OFF_EDGE:
            continue
        out.append(('across ' if abs(np.dot(b.np.subtract(*[b._all_lines[i].interpolate(b._all_lines[i].project(p) + d).coords[0] for d in (0.5, -0.5)]), n)) > 0.5 else 'on ') + ('street' if v.get('sec') else v['kind']))
    if b.before_mouth(p):
        out.append('tunnel mouth')
    if b.deck_tree is not None and any(b.decks[i].contains(p) for i in b.deck_tree.query(p)):
        out.append('deck')
    if b.at_quay(p.x, p.y):
        out.append('quay')
    if b.on_metro(p.x, p.y) is not None:
        out.append('metro')
    return out or ['none']


def main():
    f = sys.argv[sys.argv.index('--walls') + 1] if '--walls' in sys.argv else b.OUT
    spot = tuple(map(float, sys.argv[sys.argv.index('--at') + 1].split(','))) if '--at' in sys.argv else None
    W = [np.asarray(w['p'], float).reshape(-1, 4)[:, :2] for w in json.loads(gzip.decompress(open(f, 'rb').read()))['walls'] if w['k'] != 'barrel']
    tree = shapely.STRtree([LineString(p) for p in W])
    offs = np.arange(-0.25, b.STREET_REACH + 0.01, 0.25)
    total = without = 0
    reasons, places = collections.Counter(), []
    for w in b._ground_ways:
        sec = w['sec']
        if sec is None or sec.L < b.MIN_RUN:
            continue
        s = np.arange(0.5, sec.L, 1.0)
        for side in (-1, 1):
            t = b.reach(w, s, side)
            T = side * (t[:, None] + offs)
            at = lambda o: np.stack(sec.point(np.repeat(s, len(offs)), (T + o).ravel())).reshape(2, len(s), -1)
            rise = np.nan_to_num(b.bare(*at(side * 0.5)) - b.bare(*at(-side * 0.5)))
            for sign in (1, -1):
                line = b.along_step(np.maximum(sign * rise, 0))
                k = np.flatnonzero(line >= 0)
                k = k[sign * rise[k, line[k]] > LEAST]
                if not len(k):
                    continue
                X, Z = at(0.0)[:, k, line[k]]
                X1, Z1 = sec.point(s[k], side * (t[k] + offs[line[k]] + 1.0))
                N = np.stack([X1 - X, Z1 - Z], 1)
                now = np.median(b.surface(X[:, None] + N[:, :1] * [0.75, 1.25, 1.75], Z[:, None] + N[:, 1:] * [0.75, 1.25, 1.75]), 1)
                front = b.bare(X - N[:, 0], Z - N[:, 1])
                pts = shapely.points(X, Z)
                run = np.cumsum(np.r_[0, np.diff(k) > 1])
                ok = (np.abs(X) < 1240) & (np.abs(Z) < 1490) & ((np.abs(now - front) > 0.6) if sign < 0 else (now > front + 0.6))
                ok &= np.array([not any(b.fps[f].distance(p) < b.STREET_FP for f in b.fp_tree.query(p.buffer(b.STREET_FP))) for p in pts], bool)
                d = tree.query_nearest(pts, return_distance=True, all_matches=False)[1]
                ok &= np.bincount(run)[run] >= 3                      # (a single post or bush is no step)
                total += ok.sum(); bad = ok & (d > 1.0); without += bad.sum()
                for q in np.flatnonzero(bad):
                    r = why(w, pts[q], N[q])
                    reasons.update(r)
                    places.append((X[q], Z[q], sign * rise[k[q], line[k[q]]], w['id'], side, r))
    print(f'{total} m of sheer step (> {LEAST} m) beside streets, {without} m without a wall within 1 m: {100 * without / total:.1f} %')
    print(reasons.most_common(14))
    if '--json' in sys.argv:
        json.dump([[round(float(q), 2) for q in p[:3]] + list(p[3:]) for p in places], open(sys.argv[sys.argv.index('--json') + 1], 'w'))
    if spot:
        for x, z, h, i, sd, r in sorted(places, key=lambda q: np.hypot(q[0] - spot[0], q[1] - spot[1]))[:40]:
            if np.hypot(x - spot[0], z - spot[1]) < 20:
                print(f'  ({x:.1f}, {z:.1f}) {h:.1f} m way {i} side {sd}', r)


if __name__ == '__main__':
    main()
