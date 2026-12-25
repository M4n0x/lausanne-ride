#!/usr/bin/env python3
"""Garages and halls under a garden or a square (wave 19, report 28): fronts whose roof is ground for people.

  LASER=<folder with pts.npy, cls.npy, off.npy> .venv/bin/python pipeline/buildings/garden_fronts.py [--list]   (~1 min) -> garden_fronts.json

The classified laser survey of 2025 calls the top of such a building "ground" (class 2: lawn, beds, paving), and calls a roof "building"
(class 6). For every wall of at least 3 m this looks metre by metre at the strip 0.4 to 3.5 m behind its upper edge: ground there, level with
that edge and at least 1.8 m over the ground in front, is a garden with a front below. build.py draws these fronts as plain walls (no windows,
house doors, shutters, awnings, balconies) that end at the garden; gates come from gates.json.

Left out (the reason is in the log): fronts with a shop, and, without a car park on the map, buildings in which people work, or live behind a
front of more than one storey (GWR): a terrace on the roof of a shop or an office is no garage.
  fronts  [{l: [x0, z0, x1, z1], y: height of the garden, at the wall, g: ground in front, w: 'concrete' | 'masonry'}]  (house on the left of 0 -> 1)
"""
import json
import os
import sys
from collections import Counter, defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'garden_fronts.json')
SEEN = 0.6            # share of the metres of a front with a garden behind it
IN = (0.4, 3.5)       # m behind the wall
UP = 1.8              # m over the ground in front
STOREY = 4.5          # m: up to here a front below the garden of a block of flats is its garage or cellar
PARKING = {'underground', 'multi-storey', 'rooftop', 'garage_boxes', 'carports'}


def wall_planes(T):
    """{plane: (a, b, normal, s0, s1, triangles)} of the upright walls T, a -> b along the foot."""
    import build
    n, area = build.tri_normals(T)
    ok = (area > 1e-3) & (np.abs(n[:, 1]) < 0.2)
    T, n = T[ok], n[ok]
    if not len(T):
        return
    pid = build.planar_groups(T, n).ravel()
    for p in np.unique(pid):
        m = pid == p
        q = n[m][:, [0, 2]].mean(axis=0)
        q = q / max(np.hypot(*q), 1e-9)
        t = np.array([-q[1], q[0]])
        V = T[m]
        s = V[:, :, 0] * t[0] + V[:, :, 2] * t[1]
        d = float((V[:, :, 0] * q[0] + V[:, :, 2] * q[1]).mean())
        if s.max() - s.min() >= 3.0:
            yield q, t, d, float(s.min()), float(s.max()), V, s


def top_at(V, s, at):
    """Highest point of the wall triangles V (s = their corners along the wall) at the places `at`."""
    out = np.full(len(at), -np.inf)
    for k in range(len(V)):
        for i, j in ((0, 1), (1, 2), (2, 0)):
            lo, hi = sorted((s[k, i], s[k, j]))
            m = (at >= lo) & (at <= hi)
            if hi - lo > 1e-6 and m.any():
                y = V[k, i, 1] + (at[m] - s[k, i]) / (s[k, j] - s[k, i]) * (V[k, j, 1] - V[k, i, 1])
                out[m] = np.maximum(out[m], y)
    return out


def look(pts, fp, plane):
    """One wall: per metre (height of its top, garden behind, ground in front), NaN where the laser has none."""
    q, t, d, s0, s1, V, s = plane
    a = q * d
    if fp.contains(Point(*(a + t * (s0 + s1) / 2 + q * 0.4))):       # q = out of the house
        q = -q
    n = max(3, int(round(s1 - s0)))
    at = s0 + (np.arange(n) + 0.5) * (s1 - s0) / n
    e = np.array([a + t * s0, a + t * s1])
    p, c = pts.box(e[:, 0].min() - 4, e[:, 1].min() - 4, e[:, 0].max() + 4, e[:, 1].max() + 4)
    r = p[:, :2] - a
    u, v = r @ t, r @ q
    k = np.floor((u - s0) / (s1 - s0) * n).astype(int)
    k[(u < s0) | (u >= s1)] = -1
    top, back, front = top_at(V, s, at), np.full(n, np.nan), np.full(n, np.nan)
    inn, out = (v < -IN[0]) & (v > -IN[1]), (c == 2) & (v > 0.3) & (v < 3.0)
    for i in range(n):
        m = (k == i) & inn
        g, b = m & (c == 2), m & (c == 6)
        if g.sum() > 4 and g.sum() > b.sum():
            back[i] = np.median(p[g, 2])
        if (f := (k == i) & out).sum() > 2:
            front[i] = np.median(p[f, 2])
    return e, q, at, top, back, front


def car_parks(els, local):
    out = []
    for e in els:
        t = e.get('tags', {})
        if t.get('amenity') == 'parking_entrance' and e['type'] == 'node':
            out.append(Point(*local(e['lon'], e['lat'])).buffer(12))
        elif (t.get('amenity') == 'parking' and (t.get('parking') in PARKING or str(t.get('layer', '')).startswith('-')) or t.get('building') in ('garage', 'garages', 'parking')) \
                and e['type'] == 'way' and len(e.get('geometry') or ()) > 3:
            out.append(Polygon([local(g['lon'], g['lat']) for g in e['geometry']]).buffer(1.0))
    return shapely.STRtree(out)


def main():
    import build
    import ground_floors
    import overhangs
    from pyproj import Transformer
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)
    local = lambda lon, lat: (lambda e, n: (e - build.ORIGIN_E, build.ORIGIN_N - n))(*tr.transform(lon, lat))  # noqa: E731
    pts = overhangs.Points(os.environ['LASER'])
    if os.environ.get('PREPARED'):       # (a pickle of prepare(), while trying things)
        import pickle
        S = pickle.load(open(os.environ['PREPARED'], 'rb'))
    else:
        S = build.prepare(build.Terrain())
    canopies = {id(c) for c in S['canopies']}
    parks = car_parks(json.load(open(os.path.join(build.ROOT, 'data-raw/osm/osm.json')))['elements'], local)
    shops = ground_floors.Shops(local)
    gwr = build.gwr_points()
    gt = shapely.STRtree(shapely.points(gwr[0]))
    used = build.RESIDENTIAL_GKLAS + build.USED_GKLAS + (1251,)
    heroes = build.hero_ids() - build.HERO_PARTS
    fronts, stats, metres = [], Counter(), defaultdict(float)
    for bi, b in enumerate(S['all_b']):
        fp = b['fp']
        if fp.is_empty or b['walls'] is None or id(b) in canopies or bi in heroes or fp.area < 20:
            continue
        rim = shapely.union_all([fp.boundary]).buffer(1.2)
        for plane in wall_planes(b['walls']):
            e, q, at, top, back, front = look(pts, fp, plane)
            ln = LineString(e)
            if ln.intersection(rim).length < 0.6 * ln.length:
                continue
            good = (back - front > UP) & (top - back > -5.0) & (top - back < 3.4)       # (a wall of two terraces: the garden may start higher)
            if np.isnan(front).all() or good.sum() < 3 or good.mean() < SEEN:
                continue
            L, y, g = ln.length, float(np.median(back[good])), float(np.nanmedian(front[good]))
            park = bool(len(parks.query(ln.buffer(3.0), predicate='intersects')))
            why = None
            if len(shops.ptree.query(ln, predicate='dwithin', distance=1.5)):
                why = 'shop'
            elif not park and any(int(gwr[2][int(j)]) in (used if y - g > STOREY else build.USED_GKLAS + (1251,))
                                  for j in gt.query(fp.buffer(1.5), predicate='contains') if ln.distance(Point(*gwr[0][int(j)])) < 25):
                why = 'lived or worked in'
            stats[why or 'garden'] += 1
            metres[why or 'garden'] += L
            if '--list' in sys.argv:
                m = e.mean(axis=0)
                print(why or 'garden', bi, np.round(m, 1).tolist(), f'{L:.1f} m, garden {y:.1f}, wall {np.median(top[good]):.1f}, in front {g:.1f}', 'car park' if park else '', b['kind'])
            if why:
                continue
            a, z = (e[0], e[1]) if np.cross(np.append(e[1] - e[0], 0), np.append(q, 0))[2] < 0 else (e[1], e[0])
            fronts.append({'l': [round(float(v), 2) for v in (*a, *z)], 'y': round(y, 2), 'g': round(g, 2), 'w': 'concrete' if park or not _old(b, build) else 'masonry'})
    fronts.sort(key=lambda f: (f['l'][0], f['l'][1]))
    json.dump({'version': 1, 'source': 'swissSURFACE3D 2025, classified points', 'fronts': fronts}, open(OUT, 'w'), separators=(',', ':'))
    print(dict(stats), {k: round(v) for k, v in metres.items()}, 'm', os.path.getsize(OUT), 'B')


def _old(b, build):
    """Inside the old town a front under a garden is an old retaining wall."""
    return build.OLD_TOWN.contains(b['fp'].centroid)


if __name__ == '__main__':
    main()
