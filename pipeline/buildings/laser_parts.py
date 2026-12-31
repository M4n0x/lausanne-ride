"""What `laser.py` leaves: single houses of a block that were raised, rebuilt or pulled down since 2020, and low buildings and canopies from 12 m2 on
-> laser_parts.json (read by build.py, `apply_parts` and at the end of `prepare`).

    LASER=<folder> .venv/bin/python -W ignore pipeline/buildings/laser_parts.py <places.json> [--dry]      (~100 s, half of it build.py's prepare)

LASER as for laser.py; places.json from tools/roofs-off-laser.py --all --json, made from a build. swissBUILDINGS3D joins a row of houses to one block, and laser.py judges
a block as a whole: one house of ten that got two storeys more is 90 % right. Here every place of the list counts by itself:
  parts   the cells of half a metre where the points lie more than 1.2 m off the roof, joined; their outline from the map where it has that house,
          else from the points (square to the block); roof planes as in laser.py. Taken only if the new roof is right for 60 % of the points
          (within 1 m) and for 30 % more than the old one
  new     building points outside every house: laser.py's own rule, from 12 m2 on; and low canopies along a front (`hung`: no posts), if no terrace
          of a café is near. A closed one keeps clear of streets, ways, trees and parked cars
          (by hand: an `open` one with `box` keeps the sides of what stands on its roof)
`yes` and `no` of laser_parts_hand.json go first. What is in laser_parts.json already stays, with its number: only new records are added.
"""
import argparse
import gzip
import json
import os
import pickle
import sys
from collections import Counter
from multiprocessing import get_context

import numpy as np
import shapely
from scipy import ndimage as nd
from shapely.geometry import Polygon, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build as B  # noqa: E402
import laser as L  # noqa: E402
sys.path.append(os.path.join(HERE, '..', 'trees'))
from trees_file import stems  # noqa: E402

OUT, HAND = os.path.join(HERE, 'laser_parts.json'), os.path.join(HERE, 'laser_parts_hand.json')
CELL = 0.5
LEAST = 12.0              # m2
S = L.S


def ring_of(r):
    return Polygon(np.array(r['ring']).reshape(-1, 2), [np.array(h).reshape(-1, 2) for h in r.get('holes', [])]).buffer(0)


def flat(r):
    return [round(float(v), 2) for xy in np.asarray(r.coords)[:-1] for v in xy]


# ----------------------------------------------------------------------------- houses of a block
def offs(fp):
    """Grid over the outline: how far the points (median of a cell) lie over what is drawn there."""
    x0, z0, x1, z1 = np.array(fp.bounds) + (-1, -1, 1, 1)
    nx, nz = int(np.ceil((x1 - x0) / CELL)), int(np.ceil((z1 - z0) / CELL))
    p, k = S['PT'].box(x0, z0, x0 + nx * CELL - 1e-3, z0 + nz * CELL - 1e-3)
    p = p[np.isin(k, (2, 6, 26))]
    c = ((p[:, 1] - z0) / CELL).astype(int) * nx + ((p[:, 0] - x0) / CELL).astype(int)
    o = np.lexsort((p[:, 2], c))
    u, a, n = np.unique(c[o], return_index=True, return_counts=True)
    Y = np.full(nx * nz, np.nan)
    Y[u] = p[o, 2][a + n // 2]
    q = np.column_stack([x0 + (np.arange(nx * nz) % nx + 0.5) * CELL, z0 + (np.arange(nx * nz) // nx + 0.5) * CELL])
    inn = shapely.contains_xy(fp, *q.T)
    D = np.full(nx * nz, -np.inf)
    for h in S['rtree'].query(fp, predicate='intersects'):              # the highest drawn face over each cell, triangle by triangle
        for t in S['roofs'][int(h)]:
            n_ = np.cross(t[1] - t[0], t[2] - t[0])
            if abs(n_[1]) < 0.05 * np.linalg.norm(n_):
                continue
            i0, i1 = (int(np.clip(v, 0, nx)) for v in ((t[:, 0].min() - x0) / CELL - 0.5, (t[:, 0].max() - x0) / CELL + 1))
            j0, j1 = (int(np.clip(v, 0, nz)) for v in ((t[:, 2].min() - z0) / CELL - 0.5, (t[:, 2].max() - z0) / CELL + 1))
            if i1 <= i0 or j1 <= j0:
                continue
            X, Z = np.meshgrid(x0 + (np.arange(i0, i1) + 0.5) * CELL, z0 + (np.arange(j0, j1) + 0.5) * CELL)
            s = [(t[(e + 1) % 3, 0] - t[e, 0]) * (Z - t[e, 2]) - (t[(e + 1) % 3, 2] - t[e, 2]) * (X - t[e, 0]) for e in range(3)]
            m = np.logical_and.reduce([v >= -1e-6 for v in s]) | np.logical_and.reduce([v <= 1e-6 for v in s])
            y = t[0, 1] - (n_[0] * (X - t[0, 0]) + n_[2] * (Z - t[0, 2])) / n_[1]
            w = D.reshape(nz, nx)[j0:j1, i0:i1]
            w[m] = np.maximum(w, y)[m]
    bare = ~np.isfinite(D)
    D[bare] = S['terrain'].height(*q[bare].T)
    d = np.where(inn, Y - D, np.nan)
    return d.reshape(nz, nx), bare.reshape(nz, nx), x0, z0


def snap(g, fp):
    """The outline without slivers of the block left beside it."""
    rest = fp.difference(g)
    for v in B.polys_of(rest):
        for t in B.polys_of(v.difference(v.buffer(-0.7, join_style='mitre').buffer(0.75, join_style='mitre'))):
            if t.area > 0.05 and t.distance(g) < 0.05 and t.intersection(g.buffer(0.8)).area > 0.8 * t.area:
                g = g.union(t.buffer(0.01, join_style='mitre'))
    g = g.intersection(fp).buffer(0.02, join_style='mitre').buffer(-0.02, join_style='mitre')
    g = max(B.polys_of(g), key=lambda v: v.area, default=Polygon())
    return Polygon(g.exterior, [h for h in g.interiors if Polygon(h).area > 4]).simplify(0.08) if not g.is_empty else g


def house_parts(i):
    b, PT = S['all_b'][i], S['PT']
    fp, out, done = b['fp'], [], S['done'].get(i, Polygon())
    d, bare, x0, z0 = offs(fp)
    for sign in (1, -1):
        e = np.ones((3, 3), bool)
        M = nd.binary_opening(nd.binary_closing(np.nan_to_num(sign * d) > 1.2, iterations=1), e) & ((sign > 0) | ~bare)
        N, _ = nd.label(M)
        big = nd.binary_opening(np.nan_to_num(sign * d) > 2.0, e)          # (a set-back top storey is 2.2 to 2.5 m)
        for k, sl in enumerate(nd.find_objects(N), 1):
            c = N[sl] == k
            if (c & big[sl]).sum() * CELL * CELL < LEAST:
                continue
            j, n = np.nonzero(c)
            j, n = j + sl[0].start, n + sl[1].start
            cells = shapely.union_all(shapely.box(x0 + n * CELL, z0 + j * CELL, x0 + (n + 1) * CELL, z0 + (j + 1) * CELL)).difference(done)
            G = []                                         # a row raised together: house by house where the map knows them
            for h in S['otree'].query(cells, predicate='intersects'):
                v = S['osm'][int(h)]['poly'].intersection(fp).difference(done)
                if v.area > LEAST and v.intersection(cells).area > 0.8 * v.area:
                    G.append((snap(v, fp), S['osm'][int(h)]['id']))
            left = cells.difference(shapely.union_all([g.buffer(1.0, join_style='mitre') for g, _ in G] or [Polygon()]))
            left = left.buffer(-0.6, join_style='mitre').buffer(0.6, join_style='mitre')
            for q in B.polys_of(left):
                if q.area < LEAST:
                    continue
                if sign > 0:
                    g = L.from_points(PT, q.buffer(0.5).intersection(fp.buffer(0.3)), fp)
                else:
                    g = q.buffer(0.6, join_style='mitre').buffer(-0.6, join_style='mitre').simplify(0.8).intersection(fp)
                if not g.is_empty:
                    G.append((snap(g.difference(shapely.union_all([done] + [v for v, _ in G])), fp), None))
            for g, osm in G:
                g = max(B.polys_of(g.difference(done)), key=lambda v: v.area, default=Polygon()).simplify(0.1 if osm else 0.3)
                if g.area < LEAST or g.buffer(-1.0).is_empty:
                    continue
                r = part(i, g, osm, sign)
                out.append(r)
                if 'no' not in r:
                    done = done.union(g.buffer(0.02))
    return out


def eave(g, parts, at):
    """How far the new roof goes past the outline on its free sides (m, 0 = not at all): building points in line with its planes."""
    best, free = 0, g.buffer(2.6, join_style='mitre').difference(shapely.union_all([S['all_b'][int(h)]['fp'] for h in S['fps'].query(g.buffer(3), predicate='intersects')]).buffer(0.1))
    if free.is_empty:
        return 0
    p, k = S['PT'].inside(free)
    p = p[k == 6]
    R = [(Polygon(np.array(q['p']).reshape(-1, 2)).buffer(0), q) for q in parts]
    for d in (0.8, 1.2, 1.6, 2.0):
        band = g.buffer(d, join_style='mitre').difference(g.buffer(d - 0.4, join_style='mitre')).intersection(free)
        m = shapely.contains_xy(band, p[:, 0], p[:, 1])
        if band.area < 3 or m.sum() < 10:
            break
        q = p[m]
        near = np.argmin([shapely.distance(v, shapely.points(q[:, :2])) for v, _ in R], axis=0)
        y = np.array([R[j][1]['y'] + R[j][1]['sx'] * (a[0] - at[0]) + R[j][1]['sz'] * (a[1] - at[1]) for j, a in zip(near, q)])
        ok = q[np.abs(y - q[:, 2]) < 0.8]
        if len({(int(a * 2), int(b * 2)) for a, b in ok[:, :2]}) * 0.25 < 0.55 * band.area:
            break
        best = d
    return best


def part(i, g, osm, sign):
    c = g.representative_point()
    r = {'b': i, 'at': [round(c.x, 1), round(c.y, 1)], 'area': round(g.area), 'ring': flat(g.exterior), **({'holes': [flat(h) for h in g.interiors]} if g.interiors else {}),
         **({'osm': osm} if osm else {})}
    if i in S['models'] and S['models'][i].intersection(g).area > 1:
        return dict(r, no='a model by hand takes the place of this part')
    p, k = S['PT'].inside(L.shrink(g, 0.5))
    m = (k == 6) | (k == 2)
    p, k = p[m], k[m]
    if len(p) < 20:
        return dict(r, no='too few points')
    M = L.built(L.model(g, p), p, k)
    # planes go by the middle of the outline in laser.py, a part by its own point
    mx, mz = M['at']
    for q in M['parts']:
        q['y'] = round(q['y'] + q['sx'] * (r['at'][0] - mx) + q['sz'] * (r['at'][1] - mz), 2)
    s = np.random.default_rng(1).choice(len(p), min(500, len(p)), replace=False)
    P = p[s]
    T = [S['roofs'][int(h)] for h in S['rtree'].query(g, predicate='intersects')]
    was = B.roof_at(np.concatenate(T), P[:, :2]) if T else np.full(len(P), np.nan)
    now = np.full(len(P), np.nan)
    for q in M['parts']:
        m = shapely.contains_xy(Polygon(np.array(q['p']).reshape(-1, 2), [np.array(h).reshape(-1, 2) for h in q.get('holes', [])]), *P[:, :2].T)
        now[m] = q['y'] + q['sx'] * (P[m, 0] - r['at'][0]) + q['sz'] * (P[m, 1] - r['at'][1])
    ground = S['terrain'].height(*P[:, :2].T)
    fit = lambda y: round(float((np.abs(np.where(np.isnan(y), ground, y) - P[:, 2]) < 1).mean()), 2)  # noqa: E731
    if sign > 0 and M['parts']:
        e = eave(g, M['parts'], r['at'])
        if e:
            r['eave'] = e
    r.update(was=fit(was), fit=fit(now), level=round(float(np.median(P[:, 2])), 1), parts=M['parts'],
             why='pulled down since 2020' if not M['parts'] else 'raised or rebuilt since 2020' if sign > 0 else 'lower than in 2020')
    hand = next((h for h in S['yes'] if g.distance(shapely.Point(h['at'])) < 1), None)
    if hand:
        r['why'] = hand['why']
        r.update({q: v for q, v in hand.items() if q == 'kind'})
    elif r['fit'] < 0.6 or r['fit'] < r['was'] + 0.3:
        r['no'] = 'no clear shape'
    return r


# ----------------------------------------------------------------------------- low buildings and canopies
def small(n):
    r = L.new_one(n)
    g, PT = n['g'], S['PT']
    c = g.centroid
    hand = next((h for h in S['yes'] if g.distance(shapely.Point(h['at'])) < 2), None)
    no = next((h for h in S['no'] if g.distance(shapely.Point(h['at'])) < 2), None)
    if no:
        return dict(r, no=no['why'])
    if 'no' in r and not r['no'].startswith(('eaves', 'no clear', 'ragged', 'level', 'a way')) and not hand:
        return r
    p, k = PT.inside(L.shrink(g, 0.4))
    p6 = p[k == 6]
    if 'no' in r:
        if len(p6) < 25:
            return r
        e = np.array(g.exterior.segmentize(2.0).coords)
        over = float(np.median(p6[:, 2]) - np.median(S['terrain'].height(e[:, 0], e[:, 1])))
        M = L.model(g, p6)
        low = (k == 2) & (p[:, 2] < np.median(p6[:, 2]) - 2)
        n6, n2 = ({tuple(v) for v in (q[:, :2] * 2).astype(int).tolist()} for q in (p6, p[low]))
        host = shapely.union_all([S['all_b'][int(h)]['fp'].boundary for h in S['fps'].query(g, predicate='dwithin', distance=0.8)])
        hung = not host.is_empty and g.buffer(0.8).intersection(host).length > 0.3 * g.length
        is_open = hung and g.area / g.length < 1.6 or len(n6 & n2) > 0.2 * max(1, len(n6))
        if not hand and (M['fit'] < 0.8 or len(M['parts']) > 2 or not 2.4 < over < 5.5 or r['no'].startswith('ragged') and g.area < 0.7 * g.minimum_rotated_rectangle.area):
            return r
        r.pop('no')
        r.update(h=round(over, 1), kind='yes' if r['kind'] == 'laser' else r['kind'], **M, **({'open': True} if is_open else {}))
        if is_open and hung:
            r['hung'] = True
    if hand:
        r.update({q: v for q, v in hand.items() if q in ('kind', 'open', 'hung', 'edge', 'rgb')})
        return dict(r, why=hand['why'])
    if r.get('open') and shapely.dwithin(g, S['cafes'], 12):
        return dict(r, no='an awning or parasols: a café is beside it')
    if r.get('open') and r['h'] < 2.5:
        return dict(r, no='too low to stand under')
    if S['trees'].query(g.buffer(0.9), predicate='intersects').size:
        return dict(r, no='a tree of the game stands in it')
    if not r.get('open'):
        if any(S['ways'].lines[int(w)].distance(g.buffer(-0.5)) < 0.5 * S['widths'][int(w)] for w in S['ways'].tree.query(g, predicate='dwithin', distance=6.0)):
            return dict(r, no='on a street or a way')
        if S['paths'].query(g.buffer(0.3), predicate='intersects').size:
            return dict(r, no='on the path to a door')
        if S['cars'].query(g.buffer(0.3), predicate='intersects').size:
            return dict(r, no='a parked car of the game stands in it')
    return r


def prepared(terrain):
    """build.py's houses without the parts (a minute); PREP=<file> keeps them there between two runs on the same data."""
    keep = os.environ.get('PREP')
    if keep and os.path.exists(keep):
        with open(keep, 'rb') as f:
            return pickle.load(f)
    P = B.prepare(terrain, parts=False)
    if keep:
        with open(keep, 'wb') as f:
            pickle.dump(P, f, protocol=pickle.HIGHEST_PROTOCOL)
    return P


def setup():
    terrain = B.Terrain()
    S.update(prepared(terrain), PT=L.Points(L.LASER), terrain=terrain, heroes=B.hero_ids())
    A = S['all_b']
    hand = json.load(open(HAND))
    S.update(yes=hand['yes'], no=hand['no'], not_new=json.load(open(L.HAND))['not_new'], hand={}, first=set(), ways=B.Ways())
    S['widths'] = [float(w.get('w') or w.get('width') or 3.0) for w in S['ways'].ways]
    S['fps'] = shapely.STRtree([b['fp'] for b in A])
    ok = lambda o: o['tags'].get('location') != 'underground' and not str(o['tags'].get('layer', '0')).startswith('-')  # noqa: E731
    S['osm_all'] = [o for o in S['osm_b'] if ok(o)]
    S['osm'] = [o for o in S['osm_all'] if not o['poly'].is_empty and o['tags'].get('building') not in B.SKIP_OSM]
    S['otree'] = shapely.STRtree([o['poly'] for o in S['osm']])
    R = [(T, rp) for b in A for _, T, rp in B.drawn_roofs(b) if len(T)]
    S['roofs'], S['rtree'] = [T for T, _ in R], shapely.STRtree([rp for _, rp in R])
    pub = lambda f: os.path.join(B.ROOT, 'public', 'data', f)  # noqa: E731
    S['trees'] = shapely.STRtree(shapely.points(stems(pub('trees/trees.bin.gz'))))
    S['paths'] = shapely.STRtree([shapely.LineString(np.array(q[1:]).reshape(-1, 2)) for q in json.load(gzip.open(pub('terrain/doorpaths.json.gz')))['paths']])
    c = np.array(json.load(open(pub('traffic/parked.json')))['cars'], float).reshape(-1, 4)
    S['cars'] = shapely.STRtree([shapely.Point(x / 10, z / 10).buffer(1.0) for x, z in c[:, :2]])
    cafes = [e for e in json.load(open(os.path.join(B.ROOT, 'data-raw', 'osm', 'osm.json')))['elements']
             if e['type'] == 'node' and e.get('tags', {}).get('amenity') in ('restaurant', 'cafe', 'bar', 'pub', 'fast_food', 'ice_cream', 'biergarten')]
    E, N = B.Transformer.from_crs(4326, 2056, always_xy=True).transform([e['lon'] for e in cafes], [e['lat'] for e in cafes])
    S['cafes'] = shapely.multipoints(np.column_stack([np.array(E) - 2538250, 1151750 - np.array(N)]))


def main():
    a = argparse.ArgumentParser()
    a.add_argument('places'), a.add_argument('--dry', action='store_true')
    a = a.parse_args()
    np.seterr(all='ignore')
    setup()
    A, have = S['all_b'], json.load(open(OUT)) if os.path.exists(OUT) else {'parts': [], 'new': []}
    S['done'] = {}
    for r in have['parts']:
        S['done'][r['b']] = S['done'].get(r['b'], Polygon()).union(ring_of(r))
    houses = set()
    places = json.load(open(a.places))
    S['models'] = {}
    for q in places.get('hidden', []):
        S['models'][q['id']] = S['models'].get(q['id'], Polygon()).union(Polygon(np.array(q['ring']).reshape(-1, 2)).buffer(0))
    for kind in ('missing', 'gone'):
        for q in places[kind]:
            c = shapely.Point(q['x'], q['z']).buffer(max(2.0, (q['m2'] / np.pi) ** 0.5))
            houses |= {int(h) for h in S['fps'].query(c, predicate='intersects')}
    houses = sorted((h for h in houses - S['heroes'] if A[h]['fp'].area > LEAST and A[h]['walls'] is not None and (A[h]['kind'] not in B.NO_COLLIDER_KINDS or any(A[h]['fp'].distance(shapely.Point(q['at'])) < 1 for q in S['yes']))), key=lambda h: -A[h]['fp'].area)
    L.MIN_AREA = LEAST
    N = L.missing([])
    known = shapely.union_all([L.outline_of(r) for r in have['new']] or [Polygon()])
    N = [n for n in N if n['g'].intersection(known).area < 0.3 * n['g'].area]
    with get_context('fork').Pool(int(os.environ.get('JOBS', 5))) as pool:
        P, M = pool.map_async(house_parts, houses, chunksize=1), pool.map_async(small, N, chunksize=4)
        P, M = [r for q in P.get() for r in q], M.get()
    no = [h['at'] for h in S['no']]
    for r in P:
        if any(ring_of(r).distance(shapely.Point(q)) < 1 for q in no):
            r['no'] = 'by hand'
    good, new = [r for r in P if 'no' not in r], [n for n in M if 'no' not in n]
    good.sort(key=lambda r: -r['area'])
    new.sort(key=lambda r: -r['area'])
    print('houses', len(houses), 'parts', len(good), sum(r['area'] for r in good), 'm2; left:', Counter(r['no'] for r in P if 'no' in r))
    print('new', len(new), sum(r['area'] for r in new), 'm2, open', sum(bool(r.get('open')) for r in new), '; left:', {k: (v, sum(m['area'] for m in M if m.get('no') == k)) for k, v in Counter(m['no'] for m in M if 'no' in m).items()})
    if a.dry:
        json.dump(dict(parts=P, new=M), open(a.places + '.dry.json', 'w'), default=float)
        return
    have['about'] = 'Written by laser_parts.py: append only, the numbers of the houses in `new` go by their order.'
    have['parts'] += good
    have['new'] += new
    json.dump(have, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False, default=float)


if __name__ == '__main__':
    main()
