"""What stands where a house of the game stands, by the laser survey of 2025 -> laser_2025.json (read by build.py, `apply_laser`).

    LASER=<folder> META=<file> .venv/bin/python pipeline/buildings/laser.py      (~1 min on 6 cores)

LASER holds the swissSURFACE3D points of 2025 in local metres: pts.npy (x, z, y), cls.npy (class: 2 ground, 6 building), sorted by
cells of 5 m, off.npy the first point of every cell (pipeline/roads/SURVEY.md). META is Overpass' `out meta` of the map's
buildings: only the date of the last edit is read from it. swissBUILDINGS3D is of 2020, the map partly traced from photos of 2008.

Per building of build.py (ids are never given to another one):
  gone    the laser finds the ground there
  lift    the roof has the right shape at the wrong height: moved up or down
  model   another shape: outline and roof planes from the laser (`shape()`)
  new     class 6 where the game has nothing: outline of the map where it has one, else of the points
Heroes and landmarks stay as they are. `decide` in laser_hand.json goes first, with the reason.
"""
import json
import os
import sys
from multiprocessing import get_context

import numpy as np
import shapely
from scipy import ndimage as nd
from shapely import affinity
from shapely.geometry import Polygon, box

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [HERE, os.path.join(HERE, '..', 'terrain')]
import build as B  # noqa: E402
from surface import bare  # noqa: E402

LASER = os.environ.get('LASER', '')
OUT, HAND = os.path.join(HERE, 'laser_2025.json'), os.path.join(HERE, 'laser_hand.json')
X0, Z0, CELL, NX, NZ = -1260.0, -1510.0, 5.0, 504, 604
FLOWN = '2025-05'         # map objects edited later are newer than the laser
MIN_AREA = 25.0           # m2
FIT = 0.5                 # m, a roof plane this near to the points is right


# ----------------------------------------------------------------------------- points
class Points:
    def __init__(self, folder):
        self.p, self.k = (np.load(os.path.join(folder, n), mmap_mode='r') for n in ('pts.npy', 'cls.npy'))
        self.o = np.load(os.path.join(folder, 'off.npy'))

    def box(self, x0, z0, x1, z1):
        i0, i1 = max(0, int((x0 - X0) // CELL)), min(NX - 1, int((x1 - X0) // CELL))
        P, K = [np.zeros((0, 3))], [np.zeros(0, np.uint8)]
        for j in range(max(0, int((z0 - Z0) // CELL)), min(NZ - 1, int((z1 - Z0) // CELL)) + 1):
            a, b = (self.o[j * NX + i0], self.o[j * NX + i1 + 1]) if i1 >= i0 else (0, 0)
            if b > a:
                p = np.asarray(self.p[a:b], float)
                m = (p[:, 0] >= x0) & (p[:, 0] <= x1) & (p[:, 1] >= z0) & (p[:, 1] <= z1)
                P.append(p[m])
                K.append(np.asarray(self.k[a:b])[m])
        return np.concatenate(P), np.concatenate(K)

    def inside(self, g):
        p, k = self.box(*g.bounds)
        m = shapely.contains_xy(g, p[:, 0], p[:, 1])
        return p[m], k[m]


def shrink(g, d=1.0):
    s = g.buffer(-d)
    return s if s.area > 4 else (s2 if (s2 := g.buffer(-0.4)).area > 1 else g)


# ----------------------------------------------------------------------------- roof shapes
def frame(g):
    """Angle (degrees) of the outline's main direction: the one most of its edges follow."""
    w, a = [], []
    for q in B.polys_of(g):
        d = np.diff(np.asarray(q.exterior.coords), axis=0)
        w.append(np.hypot(*d.T))
        a.append(np.arctan2(d[:, 1], d[:, 0]))
    w, a = np.concatenate(w), np.concatenate(a)
    return float(np.degrees(np.angle((w * np.exp(4j * a)).sum()) / 4))


def low_planes(q, y, starts):
    """Roof as the lower envelope of planes y = c + a u + b v (flat 1, gable 2, hip 4): start, assign, refit."""
    A = np.column_stack([np.ones(len(q)), q])
    K = np.array(starts, float)
    for _ in range(25):
        Y = A @ K.T
        who = Y.argmin(axis=1)
        N = K.copy()
        for k in range(len(K)):
            m = (who == k) & (np.abs(Y[:, k] - y) < max(0.6, 2 * np.median(np.abs(Y.min(axis=1) - y))))
            if m.sum() < 12:
                return None
            N[k] = np.linalg.lstsq(A[m], y[m], rcond=None)[0]
        if np.abs(N - K).max() < 1e-3:
            break
        K = N
    return K


def simple_roof(g, p):
    """Best of flat, gable (two ways), hip over the outline g in its own frame (axis along x): (share within FIT, planes)."""
    q, y = p[:, :2], p[:, 2]
    x0, z0, x1, z1 = g.bounds
    lo, hi = np.percentile(y, (10, 95))
    my = float(np.median(y))
    out = [np.array([[my, 0.0, 0.0]])]
    s = low_planes(q, y, [[my, 0, 0]])
    if s is not None and np.hypot(*s[0, 1:]) > 0.03:
        out.append(s)
    w, h = x1 - x0, z1 - z0
    if hi - lo > 0.7:
        gu, gv = 2 * (hi - lo) / w, 2 * (hi - lo) / h
        V = [[lo - gv * z0, 0, gv], [lo + gv * z1, 0, -gv]]             # ridge along the axis
        U = [[lo - gu * x0, gu, 0], [lo + gu * x1, -gu, 0]]
        m = min(w, h) / 2
        k = (hi - lo) / m
        H = [[lo - k * z0, 0, k], [lo + k * z1, 0, -k], [lo - k * x0, k, 0], [lo + k * x1, -k, 0]]
        for S in (V, U, H):
            K = low_planes(q, y, S)
            if K is not None and np.hypot(K[:, 1], K[:, 2]).max() < 2.2 and (np.hypot(K[:, 1], K[:, 2]) > 0.08).all():
                out.append(K)
    A = np.column_stack([np.ones(len(q)), q])
    fits = [(float((np.abs((A @ K.T).min(axis=1) - y) < FIT).mean()), K) for K in out]
    best = fits[0]
    for f, K in fits[1:]:
        if f > best[0] + 0.05 * (len(K) - len(best[1]) + 1):
            best = (f, K)
    return best


def envelope(g, K):
    """The parts of the outline over which each plane is the lowest."""
    if len(K) == 1:
        return [(g, K[0])]
    x0, z0, x1, z1 = (v + d for v, d in zip(g.bounds, (-1, -1, 1, 1)))
    out = []
    for k in range(len(K)):
        c = box(x0, z0, x1, z1)
        for j in range(len(K)):
            if j == k:
                continue
            c0, a, b = K[j] - K[k]          # keep c0 + a u + b v >= 0
            n = np.hypot(a, b)
            if n < 1e-6:
                continue
            f = -c0 / n
            t, m = np.array([-b, a]) / n, np.array([a, b]) / n
            L = 4000
            c = c.intersection(Polygon([m * f + t * L, m * f - t * L, m * (f + L) - t * L, m * (f + L) + t * L]))
        out += [(q, K[k]) for q in B.polys_of(g.intersection(c)) if q.area > 0.05]
    return out


def mask_poly(M, x0, z0, s, soft):
    """Outline of a raster mask, steps narrower than `soft` cells taken out."""
    e = np.ones((soft, soft), bool)
    M = np.pad(M, soft + 1)
    M = nd.binary_closing(nd.binary_opening(M, e), e)
    r, c = np.nonzero(M)
    if not len(r):
        return Polygon()
    c, r = c - soft - 1, r - soft - 1
    g = shapely.union_all(shapely.box(x0 + c * s, z0 + r * s, x0 + c * s + s, z0 + r * s + s))
    return g.simplify(s * 1.2).buffer(0)


def split_levels(g, p, depth, parts, s=0.5):
    """Recursive: one simple roof if it fits, else cut at the emptiest height between two levels."""
    f, K = simple_roof(g, p)
    if f >= 0.86 or depth == 0 or g.area < 24:
        parts += [(q, k, f) for q, k in envelope(g, K)]
        return
    x0, z0, x1, z1 = g.bounds
    nx, nz = max(1, int(np.ceil((x1 - x0) / s))), max(1, int(np.ceil((z1 - z0) / s)))
    c = np.minimum(((p[:, 1] - z0) / s).astype(int), nz - 1) * nx + np.minimum(((p[:, 0] - x0) / s).astype(int), nx - 1)
    o = np.lexsort((p[:, 2], c))
    c, y = c[o], p[o, 2]
    u, a, n = np.unique(c, return_index=True, return_counts=True)
    Y = np.full(nx * nz, np.nan)
    Y[u] = y[a + n // 2]
    Y = Y.reshape(nz, nx)
    i = nd.distance_transform_edt(np.isnan(Y), return_distances=False, return_indices=True)
    Y = nd.median_filter(Y[tuple(i)], 5, mode='nearest')
    cz, cx = np.mgrid[0:nz, 0:nx]
    inn = shapely.contains_xy(g, x0 + (cx + 0.5) * s, z0 + (cz + 0.5) * s)
    v = np.sort(Y[inn])
    best = None
    if len(v) >= 60:
        lo, hi = v[int(len(v) * 0.04)], v[int(len(v) * 0.97) - 1]
        for cut in np.arange(lo + 0.6, hi - 0.4, 0.2):
            up = (Y > cut) & inn
            if up.sum() * s * s < 10 or (inn & ~up).sum() * s * s < 10:
                continue
            band = (np.abs(v - cut) < 0.6).mean()
            a1, b1 = v[v > cut], v[v <= cut]
            gain = v.var() - (len(a1) * a1.var() + len(b1) * b1.var()) / len(v)
            sc = gain / (0.02 + band)
            if best is None or sc > best[0]:
                best = (sc, cut)
    if best is None:
        parts += [(q, k, f) for q, k in envelope(g, K)]
        return
    up = Y > best[1]                    # (outside of the outline the nearest cell counts: the cut runs out to the edge)
    top = mask_poly(np.pad(up, 2, mode='edge'), x0 - 2 * s, z0 - 2 * s, s, 4).intersection(g)
    top = shapely.union_all([q for q in B.polys_of(top.buffer(-0.4, join_style='mitre').buffer(0.4, join_style='mitre')) if q.area > 8] or [Polygon()])
    top = top.intersection(g)
    low = g.difference(top)
    slim = shapely.union_all([q for q in B.polys_of(low) if q.buffer(-0.5).area < 1.5] or [Polygon()])
    if slim.area:
        top, low = shapely.union_all([top.buffer(0.001), slim.buffer(0.001)]).intersection(g), low.difference(slim.buffer(0.001))
    new = []
    for q in B.polys_of(top) + B.polys_of(low):
        pq = p[shapely.contains_xy(shrink(q, 0.3), p[:, 0], p[:, 1])]
        if q.area < 0.5 or len(pq) < 20:
            continue
        split_levels(q, pq, depth - 1, new)
    if not new or sum(q.area for q, _, _ in new) < 0.9 * g.area:
        parts += [(q, k, f) for q, k in envelope(g, K)]
        return
    # is it worth it?
    A = np.column_stack([np.ones(len(p)), p[:, :2]])
    ok = np.zeros(len(p), bool)
    for q, k, _ in new:
        ok |= shapely.contains_xy(q, p[:, 0], p[:, 1]) & (np.abs(A @ k - p[:, 2]) < FIT)
    parts += new if ok.mean() > f + 0.08 else [(q, k, f) for q, k in envelope(g, K)]


def shape(g, p):
    """Roof of the outline g from the points p on it: ([(polygon, (y at the centroid of g, dy/dx, dy/dz))], share within FIT)."""
    a, c = frame(g), g.centroid
    G = affinity.rotate(g, -a, origin=c)
    t = np.radians(-a)
    R = np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]])
    o = np.array([c.x, c.y])
    if len(p) > 6000:
        p = p[np.random.default_rng(3).choice(len(p), 6000, replace=False)]
    q = np.column_stack([(p[:, :2] - o) @ R.T, p[:, 2]])
    G = affinity.translate(G, -c.x, -c.y)
    parts = []
    m = shapely.contains_xy(shrink(G, 0.4), q[:, 0], q[:, 1])
    split_levels(G, q[m] if m.sum() > 30 else q, 4, parts)
    out, ok = [], np.zeros(len(q), bool)
    A = np.column_stack([np.ones(len(q)), q[:, :2]])
    for u, k, _ in parts:
        if np.hypot(k[1], k[2]) < 0.05:           # flat: water runs off anyway
            v = q[shapely.contains_xy(u, q[:, 0], q[:, 1]), 2]
            k = np.array([np.median(v) if len(v) else k[0], 0.0, 0.0])
        ok |= shapely.contains_xy(u, q[:, 0], q[:, 1]) & (np.abs(A @ k - q[:, 2]) < FIT)
        w = affinity.rotate(affinity.translate(u, c.x, c.y), a, origin=c)
        gx, gz = np.array([k[1], k[2]]) @ R
        out.append((w, (float(k[0]), float(gx), float(gz))))
    return out, float(ok.mean()) if len(q) else 0.0


# ----------------------------------------------------------------------------- what stands there
def look(g, PT):
    p, k = PT.inside(shrink(g))
    if len(p) < 8:
        return None
    h = p[:, 2] - bare(p[:, 0], p[:, 1])
    return dict(p=p, k=k, c6=float((k == 6).mean()), c2=float((k == 2).mean()), h=float(np.median(h)))


def front(g, PT):
    """Share of the outline where the surface inside lies 1.5 m or more over the one outside (a garage dug into a slope)."""
    r = g.exterior if g.geom_type == 'Polygon' else g.convex_hull.exterior
    n = max(8, int(r.length))
    p, _ = PT.box(*(np.array(g.bounds) + (-3, -3, 3, 3)))
    if len(p) < 50:
        return 0.0
    t = shapely.STRtree(shapely.points(p[:, :2]))
    hit = 0
    for i in range(n):
        a, b = (np.asarray(r.interpolate((i + e) / n, normalized=True).coords[0]) for e in (0.45, 0.55))
        d = np.array([-(b - a)[1], (b - a)[0]]) / max(np.hypot(*(b - a)), 1e-9)
        m = (a + b) / 2
        if not g.contains(shapely.Point(m + 0.2 * d)):
            d = -d
        i_, o_ = (p[t.query(shapely.Point(m + e * d), predicate='dwithin', distance=0.6), 2] for e in (1.2, -1.2))
        hit += len(i_) > 1 and len(o_) > 1 and np.median(i_) - np.percentile(o_, 20) > 1.5
    return hit / n


def pack(parts, c):
    """Parts as numbers: height at `at` (the centroid c, rounded), slopes, outline."""
    out, cx, cz, x, z = [], c.x, c.y, round(c.x, 1), round(c.y, 1)
    for g, (c, a, b) in parts:
        for q in B.polys_of(g):
            if q.area < 0.3:
                continue
            rings = [[round(float(v), 2) for xy in np.asarray(r.coords)[:-1] for v in xy] for r in (q.exterior, *q.interiors)]
            out.append({'y': round(c + a * (x - cx) + b * (z - cz), 2), 'sx': round(a, 4), 'sz': round(b, 4), 'p': rings[0], **({'holes': rings[1:]} if rings[1:] else {})})
    return out


def model(g, p):
    parts, fit = shape(g, p)
    c = g.centroid
    return {'at': [round(c.x, 1), round(c.y, 1)], 'fit': round(fit, 2), 'parts': pack(parts, c)}


def state(b, PT):
    """How the drawn roof of a building fits: dict with d50 (roof over laser), agree (share within 1 m), after (the same, moved by d50)."""
    s = look(b['fp'], PT)
    if s is None:
        return s
    R = [S['roofs'][int(h)] for h in S['rtree'].query(shrink(b['fp']), predicate='intersects')]
    R = np.concatenate(R) if R else np.zeros((0, 3, 3))
    use = (s['k'] == 6) | (s['k'] == 2)               # (leaves say nothing about a roof)
    if use.sum() < 8:
        return s
    P = s['p'][use]
    if len(P) > 500:
        P = P[np.random.default_rng(1).choice(len(P), 500, replace=False)]
    y = B.roof_at(R, P[:, :2]) if len(R) else np.full(len(P), np.nan)
    ok = ~np.isnan(y)
    if ok.sum() >= 6:
        d = (y - P[:, 2])[ok]
        m = float(np.median(d))
        s.update(d50=m, agree=float((np.abs(d) < 1).mean()), after=float((np.abs(d - m) < 0.8).mean()), above=float((d > 1.3).mean()), cov=float(ok.mean()))
    return s


def judge(i):
    """First look at building i of the game: what to do with it (None: nothing). `redraw` gets its outline and roof afterwards."""
    b, PT = S['all_b'][i], S['PT']
    if b['fp'].is_empty:
        return None
    c = b['fp'].centroid
    r = {'id': i, 'at': [round(c.x, 1), round(c.y, 1)], 'area': round(b['fp'].area)}
    hand = S['hand'].get(str(i))
    if hand:
        r.update({k: v for k, v in hand.items() if k != 'h'})
        if 'h' in hand:
            g = float(np.median(S['terrain'].height(*b['fp'].segmentize(2).exterior.coords.xy)))
            r.update(at=[round(c.x, 1), round(c.y, 1)], parts=pack([(b['fp'], (g + hand['h'], 0, 0))], c), fit=None)
        return r
    if i in S['heroes']:
        return None
    s = state(b, PT)
    if s is None:
        return None
    c6 = s['c6'] >= 0.3
    if 'osm' in b:
        t = S['edited'].get(b['osm'], '')
        if not c6 and t >= FLOWN:
            return dict(r, do='keep', why=f'on the map since {t[:7]}, after the flight')
        if c6 or s['h'] > 1.8 and s['c2'] > 0.6:
            m = (s['k'] == 6) | (s['k'] == 2)
            M = built(model(b['fp'], s['p'][m]), s['p'][m], s['k'][m]) if c6 else model(b['fp'], s['p'][s['k'] == 2])
            return dict(r, do='model', why='height and roof of the laser', **M)
        if s['c2'] > 0.6 and front(b['fp'], PT) >= 0.15:                    # its roof is the level of the ground behind it
            M = model(b['fp'], s['p'][s['k'] == 2])
            for q in M['parts']:
                q['y'] = round(q['y'] + 0.35, 2)                               # (its edge stands a little over the lawn on it)
            return dict(r, do='model', why='dug into the slope', **M)
        return dict(r, do='gone', why='only on the map, traced from an older photo: the laser finds ' + ('the ground' if s['c2'] > 0.6 else 'trees over the ground'))
    ground = (s['k'] == 2) & (s['p'][:, 2] - bare(s['p'][:, 0], s['p'][:, 1]) < 1)
    if s['c2'] >= 0.8 and s.get('above', 0) >= 0.75 and (s['h'] < 1.0 or front(b['fp'], PT) < 0.15):
        return dict(r, do='gone', why='pulled down since 2020: the laser finds the ground' + (f", {-s['h']:.0f} m lower than then (a building pit)" if s['h'] < -1.5 else ''))
    if s['k'].__len__() and (s['k'] == 6).mean() < 0.15:
        return None
    bald = 1 - s.get('cov', 0.0)
    dug = s.get('cov', 0) > 0.5 and front(b['fp'], PT) >= 0.15 and s.get('above', 0) < 0.25
    empty = 0.0 if dug else float(ground.mean())
    if b['kind'] in B.NO_COLLIDER_KINDS and (s['agree'] >= 0.5 if 'agree' in s else True):
        return None
    if b['kind'] in B.NO_COLLIDER_KINDS and not any(S['osm'][int(h)]['poly'].intersection(b['fp']).area > 0.8 * b['fp'].area for h in S['otree'].query(b['fp'], predicate='intersects')):
        return None                              # (a canopy stays one)
    if bald > 0.4 and b['walls'] is not None:
        return dict(r, do='redraw', why='its roof is missing or another one', was=0.0)
    if 'd50' not in s or s['agree'] >= 0.6 and abs(s['d50']) < 1.0 and (empty < 0.3 or s['above'] < 0.25):
        return None
    own = sum(rp.intersection(b['fp']).area for _, _, rp in B.drawn_roofs(b)) > 0.7 * b['fp'].area
    if own and abs(s['d50']) >= 1.0 and s['after'] >= 0.7 and empty < 0.25 and s['c6'] >= 0.55 and s['cov'] > 0.7:
        return dict(r, do='lift', dy=round(-s['d50'], 2), was=round(s['agree'], 2), why=f"same shape, {abs(s['d50']):.1f} m too {'high' if s['d50'] > 0 else 'low'}")
    return dict(r, do='redraw', why='rebuilt, or another shape than in 2020', was=round(s['agree'], 2))


def right(g, p6, flat):
    """How well an outline tells building points from the others (share)."""
    a, b = shapely.contains_xy(g, *p6[:, :2].T), shapely.contains_xy(g, *flat[:, :2].T)
    return (a.sum() + (~b).sum()) / max(1, len(a) + len(b))


def outlines(R):
    """Outlines of the buildings to redraw: the map's where it holds the points better than ours, or the points' own where neither
    does. Two of ours inside one house of the map: the first one becomes it, the other goes."""
    PT, A = S['PT'], S['all_b']
    todo = {r['id']: r for r in R if r['do'] in ('redraw', 'lift')}
    solid = {r['id'] for r in R if r['do'] == 'gone'} | set(todo)
    keep = [b['fp'] if i not in solid else Polygon() for i, b in enumerate(A)]
    tree, taken = shapely.STRtree(keep), {}
    for i in sorted(todo, key=lambda i: -A[i]['fp'].area):
        r, g = todo[i], A[i]['fp']
        best, name, new = None, None, None
        for h in S['otree'].query(g, predicate='intersects'):
            o = S['osm'][int(h)]
            q = clean(o['poly'].difference(union(keep, tree, o['poly'])))
            if q.is_empty or q.intersection(g).area < 0.3 * min(q.area, g.area):
                continue
            w = q.union(g).buffer(2)
            p, k = PT.box(*w.bounds)
            m = shapely.contains_xy(w.difference(union(keep, tree, w).buffer(0.5)), p[:, 0], p[:, 1])
            p, k = p[m], k[m]
            p6, flat = p[k == 6], p[k == 2]
            a = right(q, p6, flat)
            if a > right(g, p6, flat) + 0.03 and (best is None or a > best):
                best, name, new = a, o['id'], q
        w = g.buffer(15).difference(union(keep, tree, g.buffer(16)).buffer(0.6, join_style='mitre'))
        own = clean(from_points(PT, max(B.polys_of(w), key=lambda v: v.intersection(g).area), None)) if B.polys_of(w) else Polygon()
        if own.area > 20 and own.intersection(g).area > 0.3 * min(own.area, g.area) and own.area < 4 * g.area:
            p, k = PT.inside(own.union(g).union(new if name else g).buffer(1).intersection(w))
            p6, flat = p[k == 6], p[k == 2]
            if right(own, p6, flat) > right(new if name else g, p6, flat) + 0.12:
                new, name, best = own, None, 1
        if r['do'] == 'lift':
            if best is None or abs(new.area - g.area) < 0.3 * g.area:
                continue
            r.update(do='redraw', why='rebuilt, or another shape than in 2020')
        if name in taken:
            r.update(do='gone', why=f'now part of building {taken[name]}')
            continue
        if name:
            taken[name], r['osm'] = i, name
        r['g'] = g if best is None else new


def clean(g):
    """The largest piece of an outline, without slivers."""
    g = g.buffer(-0.3, join_style='mitre').buffer(0.3, join_style='mitre')
    g = max(B.polys_of(g), key=lambda q: q.area, default=Polygon())
    return Polygon(g.exterior, [h for h in g.interiors if Polygon(h).area > 4]).simplify(0.1) if not g.is_empty else g


def union(geoms, tree, g):
    return shapely.union_all([geoms[int(h)] for h in tree.query(g, predicate='intersects')] or [Polygon()])


def from_points(PT, window, within=None, not_in=None):
    """Outline of the building points in a window: a rectangle where they fill one, else its steps along the main direction."""
    p, k = PT.inside(window)
    p = p[k == 6]
    if not_in is not None:
        p = p[~shapely.contains_xy(not_in, p[:, 0], p[:, 1])]
    if len(p) < 30:
        return Polygon()
    c = p[:, :2].mean(axis=0)
    if within is None:
        r = shapely.multipoints(p[:: max(1, len(p) // 4000), :2]).minimum_rotated_rectangle
        a = frame(r) if r.geom_type == 'Polygon' else 0.0
    else:
        a = frame(within)
    t = np.radians(-a)
    q = (p[:, :2] - c) @ np.array([[np.cos(t), -np.sin(t)], [np.sin(t), np.cos(t)]]).T
    x0, z0 = q.min(axis=0) - 1
    s = 0.5
    n = np.ceil((q.max(axis=0) + 1 - (x0, z0)) / s).astype(int)
    M = np.zeros((n[1], n[0]), bool)
    M[((q[:, 1] - z0) / s).astype(int), ((q[:, 0] - x0) / s).astype(int)] = True
    M = nd.binary_closing(np.pad(M, 3), np.ones((3, 3), bool))[3:-3, 3:-3]
    g = mask_poly(M, x0, z0, s, 3)
    g = max(B.polys_of(g), key=lambda v: v.area, default=Polygon())
    if g.is_empty:
        return g
    m = shapely.contains_xy(g.buffer(0.3), q[:, 0], q[:, 1])
    lo, hi = np.percentile(q[m], 1, axis=0) - 0.1, np.percentile(q[m], 99, axis=0) + 0.1
    if g.area > 0.86 * np.prod(hi - lo):
        g = box(*lo, *hi)
    g = affinity.translate(affinity.rotate(g, a, origin=(0, 0)), *c)
    return g if within is None else g.intersection(within)


def built(M, p, k):
    """Takes the parts out of a model that lie on the ground (a court, a wing pulled down)."""
    x, z = M['at']
    h = np.where(k == 2, p[:, 2] - bare(p[:, 0], p[:, 1]), 9.0) < 1
    keep = []
    for q in M['parts']:
        m = shapely.contains_xy(Polygon(np.array(q['p']).reshape(-1, 2), [np.array(v).reshape(-1, 2) for v in q.get('holes', [])]), p[:, 0], p[:, 1])
        if m.sum() < 5 or h[m].mean() < 0.5:
            keep.append(q)
    return dict(M, parts=keep)


def redraw(r):
    g = r.pop('g')
    p, k = S['PT'].inside(shrink(g, 0.5))
    if (k == 6).mean() < 0.2 or g.area < 20 and S['all_b'][r['id']]['fp'].area > 40:
        return dict(r, do='gone', why='pulled down since 2020: hardly a building point left outside its neighbours')
    m = (k == 6) | (k == 2)
    p, k = p[m], k[m]
    if len(p) < 20:
        return dict(r, do='look', why='too few points')
    M = model(g, p)
    N = built(M, p, k)
    if not N['parts'] or outline_of(N).area < 8:
        return dict(r, do='gone', why='pulled down since 2020: the laser finds the ground')
    if M['fit'] < 0.66 and M['fit'] < r['was'] + 0.3 or M['fit'] < r['was'] + 0.12:
        return dict(r, do='look', fit=M['fit'], why='no clear shape')
    return dict(r, do='model', **N)


def missing(R):
    """Buildings that the game does not have: outlines of the map with building points in them, then groups of points left over."""
    PT, A, by = S['PT'], S['all_b'], {r['id']: r for r in R}
    from PIL import Image, ImageDraw
    fps = [r['g'] if 'g' in (r := by.get(i, {})) else outline_of(r) if r.get('do') == 'model' else Polygon() if r.get('do') == 'gone' else b['fp'] for i, b in enumerate(A)]
    for i, b in enumerate(A):                               # canopies and eaves
        if by.get(i, {}).get('do') not in ('gone', 'model'):
            for _, _, rp in B.drawn_roofs(b):
                fps[i] = fps[i].union(rp) if rp.difference(fps[i]).area > 2 else fps[i]
    tree, out = shapely.STRtree(fps), []
    J = lambda f: json.load(open(os.path.join(B.ROOT, 'public', 'data', f)))  # noqa: E731
    sh = J('props/props.json')['shelters']
    drawn = [(x / 100, z / 100, max(5.0, l / 200 + 1)) for x, z, l in zip(sh[::10], sh[1::10], sh[3::10])] + [(e['x'], e['z'], 8.0) for e in J('metro/metro.json')['entrances']]
    drawn = shapely.union_all([shapely.Point(x, z).buffer(d) for x, z, d in drawn] + [A[i]['fp'].buffer(2.0) for i in S['heroes'] if i < len(A)])
    core = box(B.XMIN, B.ZMIN, B.XMAX, B.ZMAX)
    left = lambda g: g.difference(union(fps, tree, g.buffer(1)).buffer(0.05, join_style='mitre'))  # noqa: E731
    for o in S['osm_all']:
        g = o['poly']
        if g.is_empty or not core.contains(g.centroid) or o['id'] in S['first'] or g.intersection(drawn).area > 0.3 * g.area:
            continue
        for q in B.polys_of(left(g)):
            q = clean(q)
            if q.area < 15 or q.minimum_rotated_rectangle.area < 1e-6 or q.buffer(-1.0).is_empty or q.area < 0.35 * g.area and q.buffer(-1.5).is_empty:
                continue
            s = look(q, PT)
            if s and s['c6'] >= 0.6:
                out.append(dict(osm=o['id'], kind=o['tags']['building'], g=q, up=o['tags']['building'] in ('roof', 'carport', 'canopy')))
    # ---- groups of points
    fps += [n['g'] for n in out]
    W, H = NX * 10, NZ * 10
    n6 = np.zeros(W * H, bool)
    for a in range(0, len(PT.k), 8_000_000):
        p = np.asarray(PT.p[a:a + 8_000_000])[np.asarray(PT.k[a:a + 8_000_000]) == 6]
        n6[np.clip(((p[:, 1] - Z0) * 2).astype(int), 0, H - 1) * W + np.clip(((p[:, 0] - X0) * 2).astype(int), 0, W - 1)] = True
    im = Image.new('1', (W, H))
    d = ImageDraw.Draw(im)
    for g in fps + [drawn]:
        for q in B.polys_of(g):
            d.polygon([((x - X0) * 2, (z - Z0) * 2) for x, z in q.exterior.coords], fill=1)
    taken = nd.binary_dilation(np.array(im), iterations=1)
    M = nd.binary_opening(nd.binary_closing(n6.reshape(H, W) & ~taken, iterations=1) & ~taken, np.ones((4, 4), bool))
    L, n = nd.label(M)
    tree = shapely.STRtree(fps)
    left = lambda g: g.difference(union(fps, tree, g.buffer(1)).buffer(0.05, join_style='mitre'))  # noqa: E731
    for k, sl in enumerate(nd.find_objects(L), 1):
        r, c = np.nonzero(L[sl] == k)
        if len(r) / 4 < MIN_AREA * 0.8:
            continue
        r, c = r + sl[0].start, c + sl[1].start
        w = shapely.union_all(shapely.box(X0 + c / 2, Z0 + r / 2, X0 + c / 2 + 0.5, Z0 + r / 2 + 0.5)).buffer(0.5)
        g = clean(left(from_points(PT, w)))
        if g.area >= MIN_AREA and core.contains(g.centroid) and not g.buffer(-1.2).is_empty:
            out.append(dict(kind='laser', g=g, up=False))
    return out


def outline_of(r):
    return shapely.union_all([Polygon(np.array(q['p']).reshape(-1, 2)).buffer(0.01) for q in r['parts']])


def new_one(n):
    """Roof of a missing building, and whether it is closed: under a canopy the laser finds the ground."""
    g, PT, terrain = n['g'], S['PT'], S['terrain']
    p, k = PT.inside(shrink(g, 0.5))
    p6 = p[k == 6]
    c = g.centroid
    r = {'at': [round(c.x, 1), round(c.y, 1)], 'area': round(g.area), 'kind': n['kind'], **({'osm': n['osm']} if 'osm' in n else {})}
    if len(p6) < 25:
        return dict(r, no='too few points')
    e = np.array([q for q in g.exterior.segmentize(2.0).coords])
    e = terrain.height(e[:, 0], e[:, 1])
    h = float(np.median(p6[:, 2]))
    over = h - float(np.median(e))
    if h - np.percentile(e, 10) < 1.9 or over < 1.6 and not (g.area < 120 and front(g, PT) >= 0.3):
        return dict(r, no='level with the ground')
    for x, z, why in S['not_new']:
        if g.distance(shapely.Point(x, z)) < 2:
            return dict(r, no=why)
    if n['kind'] == 'laser' and (g.area < 0.55 * g.minimum_rotated_rectangle.area or g.buffer(-1.5).is_empty and g.area > 60):
        return dict(r, no='ragged or a strip: scaffold, awning, balconies')
    k6 = (k == 6) | (k == 2)
    M = model(g, p[k6] if n['kind'] != 'laser' else p6)
    M = built(M, p[k6], k[k6])
    if not M['parts'] or outline_of(M).area < 12:
        return dict(r, no='too few points')
    # a strip along the front of a house: its eaves and cornices higher up, a canopy over the pavement below
    host = shapely.union_all([S['all_b'][int(h)]['fp'].boundary for h in S['fps'].query(g, predicate='dwithin', distance=0.6)])
    ring = lambda q: Polygon(np.array(q['p']).reshape(-1, 2))  # noqa: E731
    along = lambda q: 2 * q.area / q.length < 3.5 and not host.is_empty and q.buffer(0.8).intersection(host).length > 0.35 * q.length  # noqa: E731
    e0, n0 = float(np.median(e)), len(M['parts'])
    while eaves := [q for q in M['parts'] if q['y'] - e0 > 8 and along(ring(q))]:
        M['parts'] = [q for q in M['parts'] if q not in eaves]
        host = shapely.union_all([host] + [ring(q).boundary for q in eaves])      # (what lies in front of them hangs on the house too)
    o = outline_of(M) if M['parts'] else Polygon()
    if o.area < 12 or along(o) and (over > 8 or len(M['parts']) < n0 or (k == 2).mean() > 0.03):
        return dict(r, no='eaves or a canopy along the front of the house beside it')
    if terrain.height(np.array([c.x]), np.array([c.y]))[0] < 372.4:
        return dict(r, no='on the water')
    if M['fit'] < (0.7 if n['kind'] == 'laser' else 0.55):
        return dict(r, no='no clear shape')
    # open below: in one cell of 0.5 m both the roof and the ground two metres under it
    m = shapely.contains_xy(shrink(g, 1.2), p[:, 0], p[:, 1])
    low = {tuple(c) for c in (p[m & (k == 2) & (p[:, 2] < h - 2), :2] * 2).astype(int).tolist()}
    top = {tuple(c) for c in (p[m & (k == 6), :2] * 2).astype(int).tolist()}
    below = len(low & top) > 0.25 * max(1, len(top))
    is_open = bool(n['up'] or below)
    y = np.full(k6.sum(), np.nan)
    for q in M['parts']:
        m = shapely.contains_xy(Polygon(np.array(q['p']).reshape(-1, 2)), *p[k6][:, :2].T)
        y[m] = q['y'] + q['sx'] * (p[k6][m, 0] - M['at'][0]) + q['sz'] * (p[k6][m, 1] - M['at'][1])
    if not is_open and np.nanmean(np.abs(y - p[k6][:, 2]) < 1) < 0.6 or is_open and over > 12:
        return dict(r, no='no clear shape')
    if n['kind'] == 'laser' and not is_open and g.area < 45 and over < 4.2:
        r['kind'] = 'garage' if len(S['ways'].tree.query(g, predicate='dwithin', distance=6.0)) else 'shed'
    for w in S['ways'].tree.query(g, predicate='intersects'):
        if S['ways'].lines[int(w)].intersection(g.buffer(-0.7)).length > 2.5 and not (over > 3.5 and (is_open or g.area > 90)):
            return dict(r, no='a way runs through it')
    r['kind'] = 'yes' if r['kind'] == 'laser' else r['kind']
    return dict(r, h=round(over, 1), **M, **({'open': True} if is_open else {}))


S = {}


def setup():
    """Everything a worker needs, without the changes of an earlier run."""
    terrain = B.Terrain()
    S.update(B.prepare(terrain, laser=False), PT=Points(LASER), terrain=terrain, heroes=B.hero_ids())
    hand = json.load(open(HAND))
    S['fps'] = shapely.STRtree([b['fp'] for b in S['all_b']])
    S['hand'], S['not_new'], S['ways'] = hand['decide'], hand['not_new'], B.Ways()
    S['edited'] = {f"{e['type']}/{e['id']}": e.get('timestamp', '') for e in json.load(open(os.environ['META']))['elements']}
    S['osm'] = [o for o in S['osm_b'] if not o['poly'].is_empty and o['tags'].get('building') not in B.SKIP_OSM
                and o['tags'].get('location') not in ('underground', 'roof') and not str(o['tags'].get('layer', '0')).startswith('-')]
    S['osm_all'] = [o for o in S['osm_b'] if o['tags'].get('location') != 'underground' and not str(o['tags'].get('layer', '0')).startswith('-')]
    S['first'] = {b['osm'] for b in S['all_b'] if 'osm' in b}
    R = [(T, rp) for b in S['all_b'] for _, T, rp in B.drawn_roofs(b) if len(T)]
    S['roofs'], S['rtree'] = [T for T, _ in R], shapely.STRtree([rp for _, rp in R])       # (a block's roof lies over several buildings)
    S['otree'] = shapely.STRtree([o['poly'] for o in S['osm']])


def main():
    setup()
    np.seterr(all='ignore')
    par = lambda f, v: list(get_context('fork').Pool(int(os.environ.get('JOBS', 6))).map(f, v, chunksize=4))  # noqa: E731
    R = [r for r in par(judge, range(len(S['all_b']))) if r]
    outlines(R)
    N = missing(R)
    done = {r['id']: r for r in par(redraw, [r for r in R if r['do'] == 'redraw'])}
    R = [done.get(r['id'], r) for r in R]
    for r in R:
        r.pop('mask', None)
    N = par(new_one, N)
    N.sort(key=lambda n: (n['at'][1], n['at'][0]))
    json.dump({'buildings': R, 'new': [n for n in N if 'no' not in n]}, open(OUT, 'w'), separators=(',', ':'), ensure_ascii=False)
    from collections import Counter
    print(Counter(r['do'] for r in R), Counter(n.get('no', 'new') for n in N))
    return R, N


if __name__ == '__main__':
    main()
