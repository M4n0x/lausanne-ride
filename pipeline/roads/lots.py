#!/usr/bin/env python3
"""The painted bays of the larger car parks (lots.json, w19 report 110) -> `bays`, `stalls` and `arrows` of street_survey.json

  .venv/bin/python pipeline/roads/lots.py        after a change of lots.json; then markings.py and traffic/build_traffic.py. Run again it replaces its own records.

`python lots.py --check` lists the mapped car parks of 20 places or more that have neither bays here or in the survey nor mapped spaces."""
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString, MultiPoint, Point, Polygon
from shapely.strtree import STRtree

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, '..', '..')
SURVEY = os.path.join(HERE, 'street_survey.json')
EDGE = 1244.                                  # m: no bay past the end of the map
INK = .13   # m, as wide as the bays the map tells apart from the lines of a carriageway


def load():
    with open(os.path.join(HERE, 'lots.json')) as f:
        return json.load(f)


def bays(r):
    """Row -> [(middle, unit vector along the car, length, width, ring)]; length along the car, width square to it"""
    if 'q1' in r:                                # a fan round a bend: the backs lie on a line of their own
        a, b, c, d = (np.array(r[k], float) for k in ('p0', 'p1', 'q1', 'q0'))
        at = lambda e, f, i: e + (f - e) * i / r['n']
        out = []
        for i in range(r['n']):
            ring = [at(a, b, i), at(a, b, i + 1), at(d, c, i + 1), at(d, c, i)]
            v = (ring[2] + ring[3] - ring[0] - ring[1]) / 2
            L = math.hypot(*v)
            out.append((sum(ring) / 4, v / L, L, abs(v[0] * (ring[1] - ring[0])[1] - v[1] * (ring[1] - ring[0])[0]) / L, ring))
        return out
    p0, p1, q = (np.array(r[k], float) for k in ('p0', 'p1', 'q0'))
    step, back = (p1 - p0) / r['n'], q - p0
    L, P = math.hypot(*back), math.hypot(*step)
    wide = abs(step[0] * back[1] - step[1] * back[0]) / L
    out = []
    for i in range(r['n']):
        a = p0 + step * i
        ring = [a, a + step, a + step + back, a + back]
        mid = a + step / 2 + back / 2
        out.append((mid, step / P, P, L, ring) if r.get('par') else (mid, back / L, L, wide, ring))
    return out


def strokes(r):
    """Row -> the painted lines [[x, z], ...] of it"""
    p0, p1, q = (np.array(r[k], float) for k in ('p0', 'p1', 'q0'))
    n, back, k = r['n'], q - p0, r['k']
    at = [p0 + (p1 - p0) * i / n for i in range(n + 1)]
    u, b = (p1 - p0) / math.hypot(*(p1 - p0)), back / math.hypot(*back)
    if k == 'none':
        return []
    if 'q1' in r:
        q1 = np.array(r['q1'], float)
        return [[p0, p1]] + [[a, q + (q1 - q) * i / n] for i, a in enumerate(at)]
    if k in ('box', 'comb', 'moto'):
        return [[p0, p1]] * (k == 'box') + [[a, a + back] for a in at]
    if k == 'line':
        return [[p0, p1], [p0, p0 + back], [p1, p1 + back], [p0 + back, p1 + back]]
    if k == 'dots':
        return [[a, a + b * .9] for a in at] + [[a + back - b * .9, a + back] for a in at]
    out = [[a, a + b * .5] for a in at]                                              # ticks: a T at every corner
    for i, a in enumerate(at):
        out.append([a - u * (.25 if i else 0), a + u * (.25 if i < n else 0)])
    return out


def places(r, seed):
    """The bays of a row a car may stand in: [(middle, unit vector, length, width)]"""
    if r['k'] == 'moto':
        return []
    B, keep = bays(r), r.get('share', 1)
    some = np.random.default_rng(seed).permutation(len(B))[:math.ceil(len(B) * keep - 1e-9)]
    return [B[i][:4] for i in sorted(some)]


def lay(sv, lots, ways):
    """Replace what lies on the rows of lots.json by them."""
    rows = [(k, r) for k, v in lots['rows'].items() for r in v]
    for _, r in rows:
        for k in ('p0', 'p1', 'q0'):
            assert max(map(abs, r[k])) < 1700, r
    rows = [(k, r) for k, r in rows if min(r['p0'][0], r['p1'][0], r['q0'][0]) > -EDGE]
    hulls = [MultiPoint([q for b in bays(r) for q in b[4]]).convex_hull.buffer(.3) for _, r in rows]
    tree = STRtree(hulls)
    on = lambda x, z: any(hulls[i].contains(Point(x, z)) for i in tree.query(Point(x, z)))
    mid = lambda xz: np.mean(np.reshape(xz, (-1, 2)), 0)
    sv['bays'] = [b for b in sv['bays'] if not on(*mid(b[3:]))]
    stalls = []
    for way, c, L, W, *q in sv['stalls']:
        q = [v for i in range(0, len(q), 3) if not on(q[i], q[i + 1]) for v in q[i:i + 3]]
        if q:
            stalls.append([way, c, L, W, *q])
    sv['stalls'] = stalls
    lines = [LineString(np.reshape(w['pts'], (-1, 2))) for w in ways]
    near, drawn = STRtree(lines), set()
    for i, ((_, r), h) in enumerate(zip(rows, hulls)):
        way = ways[int(near.nearest(h.centroid))]['id']
        for s in strokes(r):
            xz = tuple(round(float(v), 2) for p in s for v in p)
            if xz not in drawn:                                                      # (two bays of a fan share their line)
                sv['bays'].append([way, r['c'], INK, *xz])
            drawn.add(xz)
        P = places(r, i)
        if P:
            sv['stalls'].append([way, r['c'], round(P[0][2], 2), round(min(P[0][3], 2.8), 2),
                                 *(v for m, u, _, _ in P for v in (round(float(m[0]), 2), round(float(m[1]), 2), round(math.degrees(math.atan2(u[0], -u[1])) % 360, 1)))])
    taken = [a[1:3] for a in lots['arrows']]
    sv['arrows'] = [a for a in sv['arrows'] if [round(a[1], 3), round(a[2], 3)] not in taken]
    for code, x, z, dx, dz in lots['arrows']:
        sv['arrows'].append([code, x, z, dx, dz, ways[int(near.nearest(Point(x, z)))]['id'], 0, 1])
    return len(rows)


def drives():
    with open(os.path.join(ROOT, 'public/data/roads/roads.json')) as f:
        return [w for w in json.load(f)['ways'] if w['kind'] in ('service', 'residential', 'unclassified', 'living_street', 'tertiary', 'secondary', 'primary') and not w.get('tunnel')]


def check(lots, sv):
    from pyproj import Transformer
    to = Transformer.from_crs(4326, 2056, always_xy=True)
    ring = lambda e: [(x - 2538250, 1151750 - z) for x, z in (to.transform(g['lon'], g['lat']) for g in e['geometry'])]
    with open(os.path.join(ROOT, 'data-raw/osm/osm.json')) as f:
        E = [e for e in json.load(f)['elements'] if e['type'] == 'way' and 'geometry' in e and (e.get('tags') or {}).get('amenity') in ('parking', 'parking_space')]
    at = [Point(q[i], q[i + 1]) for q in sv['stalls'] for i in range(4, len(q), 3)] + [Point(ring(e)[0]) for e in E if e['tags']['amenity'] == 'parking_space']
    tree, n = STRtree(at), 0
    for e in E:
        t, g = e['tags'], Polygon(ring(e)).buffer(0) if len(e['geometry']) > 3 else Polygon()
        if t['amenity'] != 'parking' or t.get('parking') in ('underground', 'multi-storey', 'rooftop') or not (abs(g.centroid.x) < 1249 and abs(g.centroid.y) < 1499 if g.area else False):
            continue
        cap = int(t['capacity']) if t.get('capacity', '').isdigit() else g.area / 25
        if cap < 18 or len(tree.query(g, 'intersects')):
            continue
        n += 1
        print(e['id'], f'{g.centroid.x:.0f}, {g.centroid.y:.0f}: about {cap:.0f} places, {g.area:.0f} m2, no bays')
    print(n, 'car parks of 20 places or more without bays')


if __name__ == '__main__':
    with open(SURVEY) as f:
        survey = json.load(f)
    if '--check' in sys.argv:
        check(load(), survey)
    else:
        n0, m0 = len(survey['bays']), sum((len(q) - 4) // 3 for q in survey['stalls'])
        k = lay(survey, load(), drives())
        with open(SURVEY, 'w') as f:
            json.dump(survey, f, separators=(',', ':'))
        print(k, 'rows; strokes', n0, '->', len(survey['bays']), '; places', m0, '->', sum((len(q) - 4) // 3 for q in survey['stalls']))
