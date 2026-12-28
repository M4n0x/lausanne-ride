#!/usr/bin/env python3
"""Gateways and garage doors where drives end (wave 19, reports 27 and 28).

  LASER=<folder with pts.npy, cls.npy, off.npy> .venv/bin/python pipeline/buildings/gates.py [--list]   (~1 min) -> gates.json

  gate  a service way of the map (driveway, parking aisle, ...) or an entrance of a car park ends at a front: a closed gate as wide as the way,
        2.4 to 6 m. shopfronts.mjs puts it on the drawn wall, src/world/buildings/portals.js draws it.
        Also a flat drive between walls that the laser sees in front of a garage under a garden (garden_fronts.json), where the map has no way.
  open  the laser of 2025 sees the ground go on more than 1.5 m behind the front, over 2.2 to 14 m between two pieces of closed wall, with the
        house above it: an open gateway or loading bay, as deep as it was seen (4.5 m at most). build.py opens the ground floor there
        (ground_floors.gateways), with a gate at its back. Longer ones are arcades (overhangs.json).

Not on a lawn where the map has no drive. Not where there is an opening (openings.json), a shop, a hero building, or a step of more than 0.8 m between the drive and the foot of the wall.
  [{do, l: [x0, z0, x1, z1] on the outline, (dz, -dx) = out of the house, y: ground, d: depth (open), way | node | garden}]
"""
import gzip
import json
import math
import os
import sys
from collections import Counter

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
OUT = os.path.join(HERE, 'gates.json')
# Gates nothing on the map leads to: the way into the lower deck of the station's car park, at the foot of its ramp (terrain/tops_places.json gare-rampe)
OWN_FRONT = [(-670.29, -590.18), (-566.06, -556.27)]   # flat ground before the car park Montbenon: its front has a model with its own entrance level (hero-palud/parking-montbenon.js)
OWN_FRONT.append((475.3, -576.69))      # the hall of the car park Mon-Repos is open (hero-palud/parking-repos.js)
OWN_FRONT.append((301.55, -754.52))     # the mouth of the car park under Rue Caroline 8 is open (hero-palud/caroline8.js)
OWN_FRONT.append((103.94, -739.63))     # the mouth of the car park Rôtillon is open (hero-palud/car-parks.js)
BY_HAND = [{'do': 'gate', 'l': [45.0, -34.8, 41.3, -37.95], 'garden': 1, 'y': 450.3}]
AHEAD = {'driveway': 6.0}      # m a way may end before the front
AHEAD_ELSE = 3.0
WIDE = (2.4, 6.0)
OPEN_W, OPEN_D = (2.2, 14.0), (1.5, 4.5)
STEP = 0.8


def edges(fp):
    """Outline pieces a -> b with (dz, -dx) = out of the house."""
    for p in shapely.get_parts(shapely.get_parts(fp)):
        if p.geom_type != 'Polygon':
            continue
        p = shapely.geometry.polygon.orient(p.simplify(0.25), 1.0)
        for r in [p.exterior, *p.interiors]:
            c = np.asarray(r.coords)
            for a, b in zip(c[:-1], c[1:]):
                if np.hypot(*(b - a)) >= 2.2:
                    yield a, b


def depth(pts, a, b, reach=6.0):
    """Per metre of the front: how far in ground is seen behind it, share of that with a roof over it, height of the ground in front.
    (The laser looks in under a lintel at a slant: single points, with strips up to 1.5 m that it does not reach.)"""
    L = float(np.hypot(*(b - a)))
    t, n = (b - a) / L, max(2, int(round(L)))
    o = np.array([t[1], -t[0]])
    e = np.array([a - o * reach, b - o * reach, a + o * 3, b + o * 3])
    p, c = pts.box(*e.min(axis=0), *e.max(axis=0))
    r = p[:, :2] - a
    k, v = np.floor(r @ t / L * n).astype(int), -(r @ o)
    d, roof, g = np.zeros(n), np.zeros(n), np.full(n, np.nan)
    for i in range(n):
        m = k == i
        f = m & (c == 2) & (v < -0.4) & (v > -2.5)
        if f.sum() < 4:
            continue
        g[i] = np.median(p[f, 2])
        w = np.sort(np.r_[0.0, v[m & (c == 2) & (v > 0) & (np.abs(p[:, 2] - g[i]) < 0.4)]])
        far = np.nonzero(np.diff(w) > 1.5)[0]
        d[i] = w[far[0]] if len(far) else w[-1]
        q = m & (v > 0.2) & (v < max(d[i], 1.0)) & (p[:, 2] > g[i] + 2.3)
        roof[i] = float((np.histogram(v[q], np.linspace(0.0, max(d[i], 1.0), 4))[0] > 0).mean())
    return d, roof, g


def bays(d, roof, g):
    """Runs of metres that are open between closed ones: [(i, j, depth)]. The wall itself stands up to 1 m inside the outline."""
    on = (d > OPEN_D[0]) & (roof > 0.6)
    out, i, n = [], 0, len(d)
    while i < n:
        if not on[i]:
            i += 1
            continue
        j = i
        while j < n and (on[j] or j + 1 < n and on[j + 1]):
            j += 1
        sides = [q for q in (d[max(0, i - 2):i], d[j:j + 2]) if len(q)]
        deep = float(np.median(d[i:j][on[i:j]]))
        if len(sides) == 2 and max(float(np.median(q)) for q in sides) < min(1.3, deep - 0.8):
            out.append((i, j, deep))
        i = j
    return out


def behind(fp, p, q, o):
    """How deep the house goes on behind the front p-q, at the shallowest of three places (a garage under a garden may be 3 m deep: a gateway
    of 3.7 m went out at its back, and its gate hung in the open behind it)."""
    deep = []
    for k in (0.15, 0.5, 0.85):
        s = p + (q - p) * k
        x = [g for g in shapely.get_parts(LineString([s - o * 0.05, s - o * 30]).intersection(fp)) if g.distance(Point(*s)) < 0.3]
        deep.append(max((g.length for g in x), default=0.0))
    return min(deep)


def drives(pts, a, b, y, ahead=10):
    """Drives of the laser that end at a garden front without a way on the map (report 28): flat ground, 3 to 8 m wide and `ahead` m long, between
    side walls or beside the end of the front. [(i, j)] metres."""
    L = float(np.hypot(*(b - a)))
    t, n = (b - a) / L, int(L)
    o = np.array([t[1], -t[0]])
    e = np.array([a - o, b - o, a + o * ahead, b + o * ahead])
    p, c = pts.box(*e.min(axis=0), *e.max(axis=0))
    p = p[c == 2]
    r = p[:, :2] - a
    k, v = np.floor(r @ t).astype(int), np.floor(r @ o).astype(int)
    h = np.full((n, ahead), np.nan)
    for i in range(n):
        for q in range(ahead):
            m = (k == i) & (v == q)
            if m.sum() > 1:
                h[i, q] = np.median(p[m, 2])
    if n < 3:
        return []
    flat = np.isfinite(h).all(axis=1) & (np.abs(np.diff(h, axis=1)).max(axis=1) < 0.3) & (y - h[:, 0] > 2.2)
    out, i = [], 0
    while i < n:
        j = i
        while j < n and flat[j] and (j == i or np.nanmax(np.abs(h[j] - h[j - 1])) < 0.3):
            j += 1
        if j - i >= 3:
            step = [q < 0 or q >= n or np.isnan(h[q]).any() or np.abs(h[q] - h[w]).max() > 1.0 for q, w in ((i - 1, i), (j, j - 1))]
            if j - i <= 8 and all(step) and (i > 0 or j < n):
                out.append((i, j))
        i = max(j, i + 1)
    return out


def main():
    import build
    import ground_floors
    import overhangs
    from pyproj import Transformer
    pts = overhangs.Points(os.environ['LASER'])
    if os.environ.get('PREPARED'):
        import pickle
        S = pickle.load(open(os.environ['PREPARED'], 'rb'))
    else:
        S = build.prepare(build.Terrain())
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)
    local = lambda lon, lat: (lambda e, n: (e - build.ORIGIN_E, build.ORIGIN_N - n))(*tr.transform(lon, lat))  # noqa: E731
    els = json.load(open(os.path.join(build.ROOT, 'data-raw/osm/osm.json')))['elements']
    kind = {e['id']: e['tags'].get('service') for e in els if e['type'] == 'way' and e.get('tags', {}).get('highway') == 'service'}
    ways = json.load(open(os.path.join(build.ROOT, 'public/data/roads/roads.json')))['ways']
    shops = ground_floors.Shops(local)
    openings = [Polygon(np.reshape(o['p'], (-1, 2))).buffer(0.5) for o in json.load(open(os.path.join(build.ROOT, 'public/data/buildings/openings.json')))['openings']]
    openings += [Polygon(r['ring']).buffer(0.5) for r in json.load(open(os.path.join(HERE, 'overhangs.json')))['open']]
    otree = shapely.STRtree(openings)
    canopies, heroes = {id(c) for c in S['canopies']}, build.hero_ids() - build.HERO_PARTS
    front, house = [], []
    for bi, b in enumerate(S['all_b']):
        if not b['fp'].is_empty and b['walls'] is not None and id(b) not in canopies and b['kind'] not in build.NO_COLLIDER_KINDS | {'Treibhaus'} and bi not in heroes:
            for e in edges(b['fp']):
                front.append(e)
                house.append(bi)
    lines = [LineString(e) for e in front]
    tree, whole = shapely.STRtree(lines), shapely.STRtree([b['fp'] for b in S['all_b']])
    log, out = Counter(), []
    grass, ground = os.path.join(build.ROOT, 'public/data/grass'), build.Terrain()
    lawn_at = json.load(open(os.path.join(grass, 'meta.json')))
    lawn = np.frombuffer(gzip.open(os.path.join(grass, 'mask.bin.gz')).read(), np.uint8)[:lawn_at['cols'] * lawn_at['rows']].reshape(lawn_at['rows'], -1)

    def outside(ln, q):
        """No other house right in front (a party wall inside a block)."""
        m = ln.interpolate(0.5, normalized=True)
        return not len(whole.query(Point(m.x + q[0] * 0.7, m.y + q[1] * 0.7), predicate='within'))

    def add(rec, ln, why):
        if len(otree.query(ln, predicate='intersects')):
            why = 'opening'
        elif len(shops.ptree.query(ln.interpolate(0.5, normalized=True), predicate='dwithin', distance=1.2)):
            why = 'shop'
        elif any(ln.distance(LineString(np.reshape(o['l'], (2, 2)))) < 0.8 for o in out):
            why = 'twice'
        elif not {'way', 'node'} & rec.keys():                      # nothing drives there: lawn in front, or the drawn ground is another
            (x0, z0), (x1, z1) = ln.coords
            n = np.array([z1 - z0, x0 - x1]) / ln.length
            q = np.array([[x0 + (x1 - x0) * k, z0 + (z1 - z0) * k] + n * v for k in (0.1, 0.5, 0.9) for v in (2, 3, 4, 5, 6)])
            i, j = (q[:, 0] - lawn_at['x0']).astype(int), (q[:, 1] - lawn_at['z0']).astype(int)
            if (lawn[j.clip(0, len(lawn) - 1), i.clip(0, lawn.shape[1] - 1)] > 0).mean() > 0.5:
                why = 'lawn'
            elif abs(float(np.median(ground.height(q[:, 0], q[:, 1]))) - rec['y']) > 0.7:
                why = 'other ground'
        log[why] += 1
        if '--list' in sys.argv:
            print(why, rec, flush=True)
        if why in ('gate', 'open'):
            out.append(rec)

    # ---- open gateways: every front beside a way
    near = shapely.STRtree([LineString(np.reshape(w['pts'], (-1, 2))) for w in ways if len(w['pts']) >= 4 and not w['tunnel']])
    for (a, b), bi, ln in zip(front, house, lines):
        L = ln.length
        if L < 4 or not len(near.query(ln, predicate='dwithin', distance=14.0)):
            continue
        t = (b - a) / L
        o = np.array([t[1], -t[0]])
        d, roof, g = depth(pts, a, b)
        for i, j, dep in bays(d, roof, g):
            w = (j - i) * L / len(d)
            if not OPEN_W[0] <= w <= OPEN_W[1]:
                continue
            p, q = a + t * (i * L / len(d)), a + t * (j * L / len(d))
            seg = LineString([p, q])
            dep = min(dep, behind(S['all_b'][bi]['fp'], p, q, o) - 0.5)      # (0.5 m of the house stay behind it)
            if dep < OPEN_D[0]:
                continue
            if outside(seg, o):
                add({'do': 'open', 'l': np.round([*p, *q], 2).tolist(), 'y': round(float(np.nanmedian(g[i:j])), 2), 'd': round(min(dep, OPEN_D[1]), 1)}, seg, 'open')

    # ---- gates: ends of service ways, entrances of car parks
    deg = Counter(n for w in ways for n in set(w['nodes']))
    ends = []
    for w in ways:
        if w['kind'] != 'service' or w['tunnel'] or w['bridge'] or len(w['pts']) < 4:
            continue
        P = np.reshape(w['pts'], (-1, 2)).astype(float)
        for e, f in ((0, 1), (-1, -2)):
            if deg[w['nodes'][e]] < 2:
                u = (P[e] - P[f]) / max(np.hypot(*(P[e] - P[f])), 1e-9)
                ends.append((P[e], u, float(w['width']), AHEAD.get(kind.get(w['id']), AHEAD_ELSE), 'way', w['id']))
    for e in els:
        t = e.get('tags', {})
        if e['type'] == 'node' and t.get('amenity') == 'parking_entrance' and t.get('access') != 'foot' and t.get('parking') != 'surface':
            p = np.array(local(e['lon'], e['lat']))
            k = tree.query_nearest(Point(*p), max_distance=4.0)
            if len(k):
                a, b = front[int(k[0])]
                v = (b - a) / np.hypot(*(b - a))
                ends.append((p, -np.array([v[1], -v[0]]), 4.0, 5.0, 'node', e['id']))
    for p, u, width, ahead, what, i in sorted(ends, key=lambda q: q[4]):        # (the entrances first: they are the more certain ones)
        back = p - u * 6.0
        ray = LineString([back, p + u * ahead])
        best = None
        for k in tree.query(ray, predicate='intersects'):
            a, b = front[int(k)]
            t = (b - a) / np.hypot(*(b - a))
            if u @ np.array([t[1], -t[0]]) > -0.6:                              # along the wall, or from inside
                continue
            x = ray.intersection(lines[int(k)])
            s = Point(*back).distance(x)
            if best is None or s < best[0]:
                best = (s, int(k), t, float((np.asarray(x.centroid.coords[0]) - a) @ t))
        if best is None:
            log['no front ahead'] += 1
            continue
        _, k, t, at = best
        a, L = front[k][0], lines[k].length
        w = min(max(WIDE[0], min(width, WIDE[1])), L - 0.5)
        at = min(max(at, w / 2 + 0.25), L - w / 2 - 0.25)
        q0, q1 = a + t * (at - w / 2), a + t * (at + w / 2)
        rec = {'do': 'gate', 'l': np.round([*q0, *q1], 2).tolist(), what: i}
        seg, o = LineString([q0, q1]), np.array([t[1], -t[0]])
        c = (q0 + q1) / 2
        zp, zc = pts.box(*(c + o * 1.5 - 1.5), *(c + o * 1.5 + 1.5))
        yp, yc = pts.box(*(p - u * 1.0 - 1.5), *(p - u * 1.0 + 1.5))
        if (zc == 2).sum() < 5 or (yc == 2).sum() < 5:
            log['no ground seen'] += 1
            continue
        g, h = float(np.median(zp[zc == 2, 2])), float(np.median(yp[yc == 2, 2]))
        rec['y'] = round(g, 2)
        why = 'gate' if w >= 2.0 and outside(seg, o) else 'party wall'
        add(rec, seg, 'step' if abs(g - h) > STEP + 0.15 * float(np.hypot(*(c - p))) else why)
    # ---- drives between walls down to a garage under a garden
    for f in json.load(open(os.path.join(HERE, 'garden_fronts.json')))['fronts']:
        a, b = np.reshape(f['l'], (2, 2))
        t = (b - a) / np.hypot(*(b - a))
        if len(whole.query(Point(*((a + b) / 2 + np.array([t[1], -t[0]]) * 0.7)), predicate='within')):
            a, b, t = b, a, -t
        for i, j in drives(pts, a, b, f['y']):
            w = min(j - i - 0.8, WIDE[1])
            q0, q1 = a + t * ((i + j) / 2 - w / 2), a + t * ((i + j) / 2 + w / 2)
            m = (q0 + q1) / 2 + np.array([t[1], -t[0]])
            zp, zc = pts.box(*(m - 1), *(m + 1))
            if (zc == 2).any():
                add({'do': 'gate', 'l': np.round([*q0, *q1], 2).tolist(), 'garden': 1, 'y': round(float(np.median(zp[zc == 2, 2])), 2)}, LineString([q0, q1]), 'gate')
    out += BY_HAND
    out.sort(key=lambda r: (r['do'], r['l'][0], r['l'][1]))
    out = [g for g in out if not any(abs(g['l'][0] - x) < 1 and abs(g['l'][1] - z) < 1 for x, z in OWN_FRONT)]
    json.dump({'version': 1, 'source': 'OpenStreetMap; swissSURFACE3D 2025, classified points', 'gates': out}, open(OUT, 'w'), separators=(',', ':'))
    print(dict(log), {k: round(sum(math.hypot(r['l'][2] - r['l'][0], r['l'][3] - r['l'][1]) for r in out if r['do'] == k)) for k in ('gate', 'open')}, 'm', os.path.getsize(OUT), 'B')


if __name__ == '__main__':
    main()
