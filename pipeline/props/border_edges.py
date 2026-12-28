#!/usr/bin/env python3
"""A pavement ends at the wall or fence behind it: where borders.json has one inside the drawn pavement, its back edge in street_survey.json comes forward to it.

    .venv/bin/python pipeline/props/border_edges.py [--put]      after build_roads.py (it reads the edges as drawn); 3 s. Then the streets again.

Only long, clear ones: LONG m beside the same side of a street, INSIDE m deep in its pavement, running along it, NARROW m of pavement left. Edges only move
inwards. Run again it finds nothing: the edge is at the wall."""
import json
import pathlib
import sys

import numpy as np
import shapely
from shapely.geometry import LineString

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'pipeline/roads'))
import hedge_edges                                                                   # noqa: E402

LONG, INSIDE, NARROW, HALF = 5, (0.3, 2.2), 1.2, 0.15                                # m

NOT = {8584881: 'a strip of trees behind the parking places', 32342225: 'a joint in the paving, no wall seen on the photo', 5119056: 'the front of a house'}


def found():
    B = json.loads(pathlib.Path(__file__).with_name('borders.json').read_text())
    G = [LineString(np.array(b[3:]).reshape(-1, 2)) for b in B]
    tree, out = shapely.STRtree(G), []
    for w in json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']:
        if not w.get('e') or w['tunnel'] or w['bridge'] or w.get('area') or w['id'] in NOT:
            continue
        p, e = LineString(np.array(w['pts']).reshape(-1, 2)), np.array(w['e'], float).reshape(-1, 5)
        near = [G[i] for i in tree.query(p.buffer(13), 'intersects')]
        for side in (-1, 1):
            c, at = (1 if side < 0 else 2), {}
            for m in range(1, int(p.length) - 1):
                s = m + 0.5
                a, b, q = (np.array(p.interpolate(v).coords[0]) for v in (s - 0.5, s + 0.5, s))
                u = (b - a) / np.hypot(*(b - a))
                n = np.array([-u[1], u[0]]) * side
                kerb, pave = np.interp(s * 10, e[:, 0], e[:, c]) / 100, np.interp(s * 10, e[:, 0], np.maximum(0, e[:, c + 2])) / 100
                if pave < 0.6:
                    continue
                ray = LineString([q + n * (kerb + NARROW), q + n * (kerb + pave)])
                hit = [ray.interpolate(0).distance(ray.intersection(g).centroid) + kerb + NARROW for g in near if g.intersects(ray)]
                if hit and INSIDE[0] < kerb + pave - min(hit) < INSIDE[1]:
                    at[m] = [round(float(kerb), 2), round(float(min(hit) - kerb - HALF), 2), float(kerb + pave - min(hit))]
            M = sorted(at)
            for run in np.split(M, np.flatnonzero(np.diff(M) > 1) + 1) if M else []:
                d = [at[m][0] + at[m][1] for m in run]
                if len(run) >= LONG and np.abs(np.diff(d)).max(initial=0) < 0.35:
                    a, b = int(run[0]), int(run[-1]) + 1
                    out.append(dict(way=w['id'], name=w.get('name'), side=side, s=[a, b], how='pavement', new=[at[m][:2] for m in run], deep=round(float(np.median([at[m][2] for m in run])), 2)))
    return out


if __name__ == '__main__':
    R = found()
    print(len(R), 'stretches', sum(r['s'][1] - r['s'][0] for r in R), 'm')
    for r in R:
        print(' ', r['way'], r['name'], 'LR'[r['side'] > 0], r['s'], r['deep'], 'm too wide,', r['new'][len(r['new']) // 2][1], 'm left')
    if '--put' in sys.argv:
        hedge_edges.put(R)
