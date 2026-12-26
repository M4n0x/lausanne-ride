#!/usr/bin/env python3
"""Which house fronts really stand back under the upper floors? A way that runs along a wall, or is drawn a little inside the
outline, says nothing about that: the line is off. This checks every strip such a way would open (build.py, `osm_gap_cuts`)
against the classified laser points of swissSURFACE3D 2025 and writes overhangs.json:

  BLD_OVERHANGS=1 BLD_JOBS=1 python pipeline/buildings/build.py > log         (a few seconds, writes nothing else)
  python pipeline/buildings/overhangs.py log <folder with pts.npy, cls.npy, off.npy> [--list]
  python pipeline/buildings/overhangs.py --sky <folder>                       (only marks the open sky anew in overhangs.json)

  open    [{b, ring, in}]                  ground seen `in` metres inside the edge: build.py opens these, along a way too
          `sky`: [ring, ...], where nothing at all is over that ground: no passage, the outline of 2020 is too big there. build.py takes
          it out of the house (w19, report 75: the drive beside house 1634 had a ceiling and loose brown walls)
  closed  [{b, house, near, ways, in}]     a wall: build.py leaves it whole, pipeline/roads/fronts.py moves the ways out of it

The points: x, z, y (local metres), sorted by 5 m cells (`off` = first point of each cell). Under a ceiling 3.5 m up the laser sees
about 2 m in, so `in` never says how deep an opening is. Eaves reach up to 0.9 m past a wall (swissBUILDINGS3D draws the wall
under the edge of the roof): no opening. Run it on the roads as mapped, i.e. after a run of build_roads.py --as-mapped."""
import json
import os
import sys

import numpy as np
import shapely
from shapely.geometry import Polygon

X0, Z0, CELL, NX = -1260.0, -1510.0, 5.0, 504
OPEN = 1.2          # m the laser must see in
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'overhangs.json')


class Points:
    def __init__(self, folder):
        self.p, self.c = (np.load(os.path.join(folder, n), mmap_mode='r') for n in ('pts.npy', 'cls.npy'))
        self.off = np.load(os.path.join(folder, 'off.npy'))

    def box(self, x0, z0, x1, z1):
        i0, i1 = int((x0 - X0) // CELL), int((x1 - X0) // CELL)
        s = [slice(self.off[j * NX + i0], self.off[j * NX + i1 + 1]) for j in range(int((z0 - Z0) // CELL), int((z1 - Z0) // CELL) + 1)
             if 0 <= j * NX + i0 and j * NX + i1 + 1 < len(self.off)]
        if not s:
            return np.zeros((0, 3)), np.zeros(0, int)
        p, c = np.concatenate([self.p[k] for k in s]).astype(float), np.concatenate([self.c[k] for k in s])
        m = (p[:, 0] >= x0) & (p[:, 0] <= x1) & (p[:, 1] >= z0) & (p[:, 1] <= z1)
        return p[m], c[m]


def look(pts, q, outline, ceiling):
    """How far the laser saw ground inside strip `q`, from the edge it shares with the outline of the house: the median over
    its metres, and how many points of the ground outside say how high that is (few: nothing to go by)."""
    edge = q.boundary.intersection(outline.buffer(0.2))
    lines = [g for g in getattr(edge, 'geoms', [edge]) if g.geom_type == 'LineString']
    length = sum(g.length for g in lines)
    if length < 0.8:
        return None
    b = q.bounds
    p, c = pts.box(b[0] - 1.5, b[1] - 1.5, b[2] + 1.5, b[3] + 1.5)
    xy = shapely.points(p[:, 0], p[:, 1])
    inside, n = shapely.contains_xy(q.buffer(0.02), p[:, 0], p[:, 1]), max(1, int(round(length)))
    s, d, acc = np.zeros(len(p)), np.full(len(p), 1e9), 0.0
    for g in lines:                                   # metres along the (possibly broken) edge
        dg = shapely.distance(g, xy)
        s = np.where(dg < d, acc + shapely.line_locate_point(g, xy), s)
        d = np.minimum(d, dg)
        acc += g.length
    at = np.clip((s / length * n).astype(int), 0, n - 1)
    front = (c == 2) & ~inside & (d < 1.5) & (p[:, 2] < ceiling - 1.5)      # the ground before the edge (the model's may be wrong)
    g0 = np.array([np.median(p[f, 2]) if (f := front & (at == k)).sum() > 2 else np.nan for k in range(n)])
    known = ~np.isnan(g0)
    if front.sum() < 8 or not known.any():
        return None
    g0 = np.interp(np.arange(n), np.flatnonzero(known), g0[known])
    low = inside & (np.abs(p[:, 2] - g0[at]) < 0.8) & ((c == 2) | (c == 1))
    return float(np.median([np.sort(d[m])[-2] if (m := low & (at == k)).sum() > 1 else 0.0 for k in range(n)]))


SKY_MOST = 0.9       # so much of a strip under the sky is all of it; so well has a straight line to part sky and roof where it is less
SKY_LEAST = 6.0      # m2


def open_sky(pts, q):
    """The parts of strip `q` with nothing over the ground, as rings: metre cells with ground and no building more than 2 m over it. All of the
    strip, or what lies on one side of a line along or across it (a roof ends in a straight line)."""
    b = q.bounds
    p, c = pts.box(b[0] - 1, b[1] - 1, b[2] + 1, b[3] + 1)
    m = shapely.contains_xy(q, p[:, 0], p[:, 1])
    p, c = p[m], c[m]
    if not (c == 2).any():
        return []
    g = np.median(p[c == 2][:, 2])
    at, k = np.unique(np.floor(p[:, :2]).astype(int), axis=0, return_inverse=True)
    k, n = k.ravel(), len(at)
    ground, roof = np.bincount(k[c == 2], minlength=n) > 0, np.bincount(k[(c != 2) & (c != 3) & (c != 1) & (p[:, 2] > g + 2)], minlength=n) > 0
    known, sky = ground | roof, ground & ~roof
    if known.sum() < 5:
        return []
    at, sky = at[known] + 0.5, sky[known]
    part = q
    if sky.mean() < SKY_MOST:
        r = shapely.get_coordinates(q.minimum_rotated_rectangle)
        best = (0.0,)
        for u in (r[1] - r[0], r[2] - r[1]):
            u = u / np.hypot(*u)
            s = at @ u
            for t in np.arange(s.min(), s.max(), 0.25):
                for side in (1, -1):
                    v = ((s - t) * side > 0) == sky
                    best = max(best, (float(v.mean()), t, side, tuple(u)))
        if best[0] < SKY_MOST:
            return []
        _, t, side, u = best
        u, w = np.array(u), np.array([-u[1], u[0]])
        o = u * t + w * (np.array(q.centroid.coords[0]) @ w)
        part = q.intersection(Polygon([o - 99 * w, o + 99 * w, o + 99 * w + side * 99 * u, o - 99 * w + side * 99 * u]))
    return [np.round(np.asarray(x.exterior.coords)[:-1], 2).tolist() for x in shapely.get_parts(part) if x.geom_type == 'Polygon' and x.area >= SKY_LEAST]


def mark_sky(pts, records):
    for r in records:
        r.pop('sky', None)
        s = open_sky(pts, Polygon(r['ring']).buffer(0))
        if s:
            r['sky'] = s


# Roofs that are squares, level with the pavement there: its ground before their edge is none under an eave (it built a hut on the Terrasse Jean-Monnet)
LEVEL = {800: [(-346.7, -865.7), (-341.0, -861.0), (-322.9, -844.5), (-325.0, -843.0), (-343.0, -858.0), (-350.4, -861.4)]}


def main():
    if sys.argv[1] == '--sky':
        J = json.load(open(OUT))
        mark_sky(Points(sys.argv[2]), J['open'])
        json.dump(J, open(OUT, 'w'), separators=(',', ':'))
        for r in J['open']:
            print(r['b'], round(Polygon(r['ring']).area), 'm2, under the sky', round(sum(Polygon(s).area for s in r.get('sky', []))))
        return
    log, folder = sys.argv[1:3]
    pts, out, m2 = Points(folder), {'open': [], 'closed': []}, {'open': 0.0, 'closed': 0.0}
    for r in (json.loads(l.split('OVERHANG', 1)[1]) for l in open(log) if 'OVERHANG' in l):
        q = Polygon(r['ring']).buffer(0)
        if q.is_empty or r['b'] in LEVEL and q.intersects(Polygon(LEVEL[r['b']])):
            continue
        seen = look(pts, q, shapely.union_all([shapely.LineString(o) for o in r['fp']]), r['y'][2])
        kind = 'open' if seen is not None and seen >= OPEN else 'closed'
        along = [w for w, how in r['ways'] if how == 'along']
        if kind == 'closed' and all(how == 'through' for _, how in r['ways']):
            continue
        rec = {'b': r['b'], 'in': None if seen is None else round(seen, 2)}
        rec |= {'ring': r['ring']} if kind == 'open' else {'house': r['house'], 'near': r['near'], 'ways': along}
        out[kind].append(rec)
        m2[kind] += q.area
        if '--list' in sys.argv:
            c = q.representative_point()
            print(kind, r['b'], round(c.x, 1), round(c.y, 1), f'{q.area:.1f} m2', 'in', rec['in'], 'y', r['y'], r['ways'])
    mark_sky(pts, out['open'])
    json.dump({'version': 1, 'source': 'swissSURFACE3D 2025, classified points', **out}, open(OUT, 'w'), separators=(',', ':'))
    print({k: (len(v), len({r['b'] for r in v}), round(m2[k])) for k, v in out.items()}, '(strips, houses, m2)', os.path.getsize(OUT), 'B')


if __name__ == '__main__':
    main()
