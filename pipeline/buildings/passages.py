"""Paths through drawn walls (wave 15): what is left after the tagged passages of build.py.

`settle()` runs on the finished triangles of one building. It walks every way people can ride 1.2 m above its surface,
and where the way meets a drawn wall it decides what the place is:

  open    the way goes on behind the wall: an opening as wide as the way, with side walls, ceiling and (tunnel ways, which
          the roads layer does not draw) a floor. The ceiling follows the ground.
  notch   the same through a low structure (no headroom under its roof): cut free up to the sky, side walls only
  door    the way ends behind the wall, or only grazes the facade: the wall stays and is solid
  recess  a mouth whose tunnel cannot be ridden (the ground climbs inside): a lined niche with a dark back wall
  clear   no wall in reality (surface survey): walls beside the way are taken out, no lining
  bore    a tunnel that can be ridden: what stands in it goes, its walls and ceiling are pipeline/walls' (a `barrel`)
  skip    the way is not on this level (a subway under the kiosk, a corridor inside)

The rules are in `decide()`; `passages.json` overrides them per way and building, with the reason. The drawn opening and
the hole in the collider are the same polygon, so nothing is open that looks shut or the other way round.
"""
import gzip
import json
import math
import os
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, MultiPolygon, Point, Polygon
from shapely.ops import substring

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
EYE = 1.2             # m over the surface: the height that counts as "through the wall"
SKIP_KINDS = {'elevator', 'platform', 'corridor', 'bus_stop'}
MOTOR = {'service', 'residential', 'living_street', 'tertiary', 'secondary', 'primary', 'unclassified', 'track'}
HEAD = 2.9            # m, ceiling over a foot passage
HEAD_MOTOR = 3.5      # m, over a driveway
HEAD_BORE = 5.0       # m, in a road tunnel
LOW = 1.2             # m: a slab lower than this over a way is no roof over it
HEAD_MIN = 2.1        # m: less than this under the roof is a low structure (notch)
SIDE = 0.5            # m of room on each side of the way
TALL = 6.0            # m over the way: a wall that goes up this far is none of a low structure's; of it a notch takes only the headroom (w20)
GRAZE = 0.8           # m: a way that never gets deeper than this into the outline runs along the facade
DOOR = 1.0            # m of solid wall behind a door
STEEP = 1.0           # rise per metre inside a passage: more is a floor of its own that the ground does not have
PORTAL_REACH = 5.0    # m: a facade this close in front of a tunnel mouth hides it


def polys(g):
    if g is None or g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    return [p for q in getattr(g, 'geoms', []) for p in polys(q)]


def lines(g):
    if g is None or g.is_empty:
        return []
    if g.geom_type == 'LineString':
        return [g]
    return [p for q in getattr(g, 'geoms', []) for p in lines(q)]


class Paths:
    """All ways people can ride or walk (tunnels too), the hand decisions and the tunnel mouths."""

    def __init__(self):
        ways = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']
        self.ways = [w for w in ways if not w.get('indoor') and not w.get('area') and w['kind'] not in SKIP_KINDS and len(w['pts']) >= 4]
        self.lines = [LineString(np.asarray(w['pts'], float).reshape(-1, 2)) for w in self.ways]
        self.tree = shapely.STRtree(self.lines)
        self.deg = defaultdict(int)
        for w in self.ways:
            for n in set(w['nodes']):
                self.deg[n] += 1
        d = json.load(open(os.path.join(os.path.dirname(__file__), 'passages.json')))
        self.hand = {(p['way'], p['building']): p for p in d['passages']}
        self.portals = []
        p = os.path.join(ROOT, 'public/data/walls/walls.json.gz')
        if os.path.exists(p):
            for w in json.load(gzip.open(p))['walls']:
                if w['k'] == 'portal' and w.get('open') and w.get('y0') is not None:
                    self.portals.append(w)

    def at_node(self, n):
        return [w for w in self.ways if n in w['nodes']]

    def surface(self, h, terrain):
        """Height of the riding surface at a distance along way h."""
        w, ln = self.ways[h], self.lines[h]
        if w.get('ys'):
            P = np.asarray(w['pts'], float).reshape(-1, 2)
            s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
            return lambda q: np.interp(q, s, w['ys'])

        def f(q):
            c = shapely.get_coordinates(shapely.line_interpolate_point(ln, np.atleast_1d(q)))
            return terrain.height(c[:, 0], c[:, 1])
        return f


def hits(T, P):
    """Crossings of the polyline P (n, 3) with the near-vertical triangles T: [(index of the piece, share, triangle)]."""
    if not len(T):
        return []
    lo, hi = P.min(axis=0) - 0.01, P.max(axis=0) + 0.01
    near = np.where(np.all(T.min(axis=1) <= hi, axis=1) & np.all(T.max(axis=1) >= lo, axis=1))[0]
    out = []
    a, e1, e2 = T[near, 0], T[near, 1] - T[near, 0], T[near, 2] - T[near, 0]
    for i in range(len(P) - 1):
        d = P[i + 1] - P[i]
        hx = np.cross(d, e2)
        det = (e1 * hx).sum(1)
        ok = np.abs(det) > 1e-9
        det = np.where(ok, det, 1.0)
        s = P[i] - a
        u = (s * hx).sum(1) / det
        q = np.cross(s, e1)
        v = (q * d).sum(1) / det
        t = (e2 * q).sum(1) / det
        for k in np.where(ok & (u >= 0) & (v >= 0) & (u + v <= 1) & (t >= 0) & (t <= 1))[0]:
            out.append((i, float(t[k]), int(near[k])))
    return out


def walls_of(T):
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    return np.abs(n[:, 1]) < 0.3 * np.maximum(np.linalg.norm(n, axis=1), 1e-12)


def interp(tri, val, P):
    """Values of the triangle's corners (3, k) carried to the points P (n, 3) in its plane."""
    e1, e2 = tri[1] - tri[0], tri[2] - tri[0]
    M = np.array([[e1 @ e1, e1 @ e2], [e1 @ e2, e2 @ e2]])
    r = P - tri[0]
    try:
        ab = np.linalg.solve(M, np.vstack([r @ e1, r @ e2]))
    except np.linalg.LinAlgError:
        return np.repeat(val[:1], len(P), axis=0)
    w = np.clip(np.column_stack([1 - ab[0] - ab[1], ab[0], ab[1]]), 0, 1)
    return (w / w.sum(axis=1, keepdims=True)) @ val


def carve(soup, holes, which):
    """Take `holes(k, tri)` (a polygon in the triangle's own 2D frame, or None) out of the triangles `which` of the soup
    (T, C, U, E). The other triangles stay as they are. Returns the new soup and the number of triangles changed."""
    import mapbox_earcut as earcut
    T, C, U, E = soup
    keep = np.ones(len(T), bool)
    nT, nC, nU, nE = [], [], [], []
    for k in which:
        r = holes(k, T[k])
        if r is None:
            continue
        flat, back, hole = r
        tp = Polygon(flat)
        if tp.area < 1e-5:
            continue
        rest = (tp if tp.is_valid else tp.buffer(0)).difference(hole)
        if tp.area - rest.area < 1e-4:
            continue
        keep[k] = False
        n0 = np.cross(T[k, 1] - T[k, 0], T[k, 2] - T[k, 0])
        for q in polys(rest):
            if q.area < 1e-3:
                continue
            rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(i.coords)[:-1] for i in q.interiors]
            v = np.vstack(rings)
            idx = earcut.triangulate_float64(v, np.cumsum([len(i) for i in rings]).astype(np.uint32))
            if not len(idx):
                continue
            P = back(v)
            ue = interp(T[k], np.column_stack([U[k], E[k]]), P)
            tri = np.asarray(idx).reshape(-1, 3)
            for t in tri:
                if np.cross(P[t[1]] - P[t[0]], P[t[2]] - P[t[0]]) @ n0 < 0:
                    t = t[[0, 2, 1]]
                nT.append(P[t])
                nC.append(C[k])
                nU.append(ue[t, 0])
                e = ue[t, 1:].copy()
                e[:, 1:] = np.where(np.ptp(E[k][:, 1:], axis=0) > 1e-9, e[:, 1:], E[k][0, 1:])
                nE.append(e)
    n = int((~keep).sum())
    if n:
        T, C, U, E = T[keep], C[keep], U[keep], E[keep]
        if nT:
            T, C, U, E = (np.concatenate([a, np.asarray(b)]) for a, b in ((T, nT), (C, nC), (U, nU), (E, nE)))
    return (T, C, U, E), n


def record(bi, gates, fp=None, W=None, paths=None):
    """The openings of a building for the steps after this one (openings.json): outline, floor and ceiling, m = mouths(), a = half the width of a round arch, own = a model draws it."""
    ring = lambda q: [round(float(v), 2) for c in list(q.exterior.coords)[:-1] for v in c]
    out = [{'b': bi, 'way': P.way, 'do': P.do, 'y': [round(float(P.y.min()), 1), round(float(P.top.max()), 1)], 'p': ring(q)}
           for P in gates for q in polys(P.poly) if q.area > 0.1]
    if fp is not None:
        for P in gates:
            if P.do != 'open':
                continue
            mine = next(o for o in out if o['way'] == P.way and o['do'] == 'open')
            m = mouths(fp, P.poly, W, paths, lambda c, P=P: P.at(c, P.top))
            if m:
                mine['m'] = m
            if P.arch:
                mine['a'] = P.half
            if P.own:
                mine['own'] = 1
    return out


def mouths(fp, q, W, paths, ceil):
    """Where a way goes in or out of a building through the opening q: [[x0, z0, x1, z1, ceiling]] on the drawn wall over it (walls W),
    (dz, -dx) = out of the house. ceil(points) = height of the ceiling there. The facade keeps its windows, signs and lamps off these
    and gets a frame round them (shopfronts.mjs)."""
    out = []
    on = shapely.union_all([p.boundary for p in polys(fp)]).intersection(q.buffer(0.08, join_style='mitre'))
    on = shapely.line_merge(on) if on.geom_type == 'MultiLineString' else on
    for ln in lines(on):
        c = np.asarray(ln.simplify(0.12).coords)
        for a, b in zip(c[:-1], c[1:]):
            L = float(np.hypot(*(b - a)))
            if L < 0.9:
                continue
            t = (b - a) / L
            seg = LineString([a, b])
            cross = False
            for h in paths.tree.query(seg.buffer(0.3), predicate='intersects'):
                pc = paths.lines[int(h)].intersection(seg.buffer(1.0))
                for g in lines(pc):
                    d = np.asarray(g.coords[-1]) - np.asarray(g.coords[0])
                    cross |= abs(float(d @ np.array([-t[1], t[0]]))) > 0.5 * max(float(np.hypot(*d)), 0.3)
            if not cross:
                continue
            if fp.contains(Point(*((a + b) / 2 + np.array([t[1], -t[0]]) * 0.25))):
                a, b, t = b, a, -t
            n = np.array([t[1], -t[0]])
            top = float(np.max(ceil(np.array([a, (a + b) / 2, b]))))
            off = []
            for w in wall_lines(W, top + 0.2):       # (the drawn wall can stand a little in front of the outline)
                e = np.asarray(w.coords) - a
                if abs(float((e[1] - e[0]) @ n)) < 0.1 * w.length and max(e @ t) > 0.2 and min(e @ t) < L - 0.2 and abs(float(e[0] @ n)) < 0.7:
                    off.append(float(e[0] @ n))
            a, b = a + n * max(off, default=0.0), b + n * max(off, default=0.0)
            out.append([round(float(v), 2) for v in (*a, *b, top)])
    return out


def in_the_way(gates, x, y, z, width):
    """Does a balcony or an awning at (x, y, z) hang in one of the openings?"""
    at = Point(x, z)
    return any(P.poly.distance(at) < width / 2 + 0.1 and P.low < y < float(P.at((x, z), P.top)[0]) + 0.6 for P in gates)


class Passage:
    """One opening: the way's axis, its outline inside the building, floor and ceiling along it."""

    def __init__(self, axis, half, floor, head, area, base=None):
        self.axis, self.half = axis, half
        self.poly = axis.buffer(half, cap_style='flat', join_style='mitre', mitre_limit=2).intersection(area)
        L = axis.length
        self.s = np.linspace(0, L, max(2, int(math.ceil(L)) + 1))
        self.y = np.asarray(floor(self.s), float)
        up = np.maximum.reduce([self.y, np.concatenate([self.y[1:], self.y[-1:]]), np.concatenate([self.y[:1], self.y[:-1]])])
        self.top = up + head
        self.low = float(self.y.min()) - 3.0 if base is None else base
        self.head = head
        self.free = None      # its open end inside the building (a tunnel mouth): no wall there
        self.end = None       # (point, direction out) of its closed end: the dark back wall of a recess
        self.way, self.do, self.sky = None, None, False      # sky: cut free upwards
        self.by_rule = False  # nobody has looked at it (passages.json)
        self.arch = False     # a round arch: `head` is its crown
        self.own = False      # a model draws its walls and its vault
        self.light, self.light_to = None, 0.0      # outline of a court under glass (drawn by another layer), and up to where the roofs over it go

    def at_end(self, m):
        return self.end is not None and abs(float((np.asarray(m) - self.end[0]) @ self.end[1])) < 0.08

    def at(self, xz, what):
        s = shapely.line_locate_point(self.axis, shapely.points(np.atleast_2d(xz)))
        return np.interp(s, self.s, what)

    def ceiling(self, xz):
        """Height of the ceiling at points: level across the way, or a barrel vault."""
        top = self.at(xz, self.top)
        if not self.arch:
            return top
        lat = np.minimum(shapely.distance(self.axis, shapely.points(np.atleast_2d(xz))), self.half)
        return top - self.half + np.sqrt(np.maximum(self.half ** 2 - lat ** 2, 0.0))


def wall_holes(P, sky):
    """For carve(): the part of a vertical triangle that lies in the passage P, up to its ceiling (sky: all of it)."""
    box = P.poly.buffer(0.005, join_style='mitre')      # (wider than the lining: a slit of daylight beside it)
    x0, z0, x1, z1 = box.bounds

    def f(k, tri):
        if tri[:, 0].min() > x1 or tri[:, 0].max() < x0 or tri[:, 2].min() > z1 or tri[:, 2].max() < z0:
            return None
        n = np.cross(tri[1] - tri[0], tri[2] - tri[0])[[0, 2]]
        n = n / max(np.hypot(*n), 1e-12)
        t = np.array([-n[1], n[0]])
        s = tri[:, [0, 2]] @ t
        d = float((tri[:, [0, 2]] @ n).mean())
        a, b = float(s.min()), float(s.max())
        if b - a < 1e-3:
            return None
        cut = []
        tall = P.by_rule and sky and tri[:, 1].max() > P.y.max() + TALL
        for ln in lines(LineString([a * t + d * n, b * t + d * n]).intersection(box)):
            if tall and P.axis.distance(ln) > P.half - 0.7 * SIDE:
                continue                           # (it runs along the edge of the way: nothing goes through it)
            c = np.asarray(ln.segmentize(0.12 if P.arch else 1.0).coords)
            top = np.full(len(c), 1e4) if sky and not tall else P.ceiling(c)
            q = c @ t
            cut.append(Polygon([(q[0], P.low)] + [(q[i], top[i]) for i in range(len(q))] + [(q[-1], P.low)]))
        if not cut:
            return None
        # (back into the triangle's own plane: walls lean a little)
        off = tri[:, [0, 2]] @ n
        A = np.column_stack([s, tri[:, 1], np.ones(3)])
        w = np.linalg.lstsq(A, off, rcond=None)[0]

        def back(v):
            o = v @ w[:2] + w[2]
            return np.column_stack([v[:, 0] * t[0] + o * n[0], v[:, 1], v[:, 0] * t[1] + o * n[1]])
        return np.column_stack([s, tri[:, 1]]), back, shapely.union_all([c if c.is_valid else c.buffer(0) for c in cut])
    return f


def slab_holes(P, sky):
    """For carve(): the part of a roof or floor triangle over the passage's outline that hangs in the rider's way."""
    box = P.poly.buffer(0.02, join_style='mitre')
    x0, z0, x1, z1 = box.bounds

    def f(k, tri):
        if tri[:, 0].min() > x1 or tri[:, 0].max() < x0 or tri[:, 2].min() > z1 or tri[:, 2].max() < z0:
            return None
        flat = tri[:, [0, 2]]
        c = Polygon(flat).intersection(box)
        if c.is_empty or c.area < 1e-4:
            return None
        A = np.column_stack([flat, np.ones(3)])
        try:
            w = np.linalg.solve(A, tri[:, 1])
        except np.linalg.LinAlgError:
            return None
        def in_way(c):
            m = np.asarray(c.representative_point().coords[0])
            y = m @ w[:2] + w[2]
            return not (y < P.at(m, P.y)[0] + (0.05 if sky else 0.25) or not sky and y > P.at(m, P.top)[0] - 0.05)
        hole = box if in_way(c) else None
        if not sky:       # a level slab over a way that climbs: over the ceiling at one end, in the way at the other (w19, report 99)
            v = shapely.get_coordinates(c)
            over = v @ w[:2] + w[2] - P.at(v, P.top)
            if over.min() < -0.3 and over.max() > 0.3:
                n = max(1, int(math.ceil(P.axis.length)))
                parts = [box.intersection(substring(P.axis, P.axis.length * i / n, P.axis.length * (i + 1) / n).buffer(P.half + 0.6, cap_style='flat')) for i in range(n)]
                hole = shapely.union_all([p for p in parts if (q := c.intersection(p)).area > 1e-4 and in_way(q)]).simplify(0.03)      # (no corner at every metre)
                hole = None if hole.is_empty else hole
        if hole is None:
            return None
        return flat, lambda v: np.column_stack([v[:, 0], v @ w[:2] + w[2], v[:, 1]]), hole
    return f


def light_hole(P):
    """For carve(): the part of a roof lower than `light_to` over a court under glass."""
    def f(k, tri):
        if tri[:, 1].max() > P.light_to or tri[:, 1].min() < float(P.y.min()) + 2.0:
            return None
        flat = tri[:, [0, 2]]
        if Polygon(flat).intersection(P.light).area < 1e-4:
            return None
        w = np.linalg.solve(np.column_stack([flat, np.ones(3)]), tri[:, 1])
        return flat, lambda v: np.column_stack([v[:, 0], v @ w[:2] + w[2], v[:, 1]]), P.light
    return f


def quad(a, b, ya, yb, za, zb, inward):
    """Wall quad from a to b (xz), bottoms ya / yb, tops za / zb, facing the point `inward`."""
    q = [[a[0], ya, a[1]], [b[0], yb, b[1]], [b[0], zb, b[1]], [a[0], za, a[1]]]
    n = np.cross(np.subtract(q[1], q[0]), np.subtract(q[2], q[0]))
    if (inward[0] - a[0]) * n[0] + (inward[1] - a[1]) * n[2] < 0:
        q = [q[1], q[0], q[3], q[2]]
    return [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]


def same_floor(P, Q):
    """Do two openings of a house share a storey where they cross? A gallery over a ramp does not: each has a ceiling and side walls of its own.
    Taken for one opening with two ceilings, the step between these was closed by a wall across the gallery (w19, Place Chauderon)."""
    q = P.poly.intersection(Q.poly)
    if q.is_empty:
        return True
    c = shapely.get_coordinates(q.representative_point())
    return float(min(P.at(c, P.top)[0], Q.at(c, Q.top)[0]) - max(P.at(c, P.y)[0], Q.at(c, Q.y)[0])) > 1.0


def lining(P, fp, first, later, done, bottom, terrain, roof=None, floor=False):
    """Side walls, ceiling (none under the open sky: roof(xz) gives the height of the cut edge), floor and closed end of a
    passage. first / later = the building's other passages (first: their ceiling and side walls win where two overlap), done =
    corridors that have a lining already. Returns (triangles, floor triangles, back wall triangles)."""
    import mapbox_earcut as earcut
    tris, ground, dark = [], [], []
    first, later = [Q for Q in first if same_floor(P, Q)], [Q for Q in later if same_floor(P, Q)]
    area = MultiPolygon(polys(fp))
    if P.do == 'portal':        # (the facade may stand outside the footprint)
        area = MultiPolygon([P.poly])
    q0 = P.poly.intersection(area)
    q1 = q0.difference(shapely.union_all([Q.poly for Q in first] + ([done] if done is not None else [])))
    # (no side wall inside another passage; of two on the same line one stays)
    clear = shapely.union_all([Q.poly.buffer(0.05) for Q in first] + [Q.poly.buffer(-0.05) for Q in later] + ([done.buffer(0.05)] if done is not None else []))
    for q in polys(q0):
        if q.area < 0.05:
            continue
        edge = q.boundary.difference(area.boundary.buffer(0.12)) if P.do != 'portal' else LineString(np.asarray(P.poly.exterior.coords)[[3, 0, 1, 2]])
        if P.free is not None:
            edge = edge.difference(P.free)
        edge = edge.difference(clear)
        for ln in lines(edge):
            c = np.array(ln.simplify(0.03).segmentize(1.5).coords)
            if len(c) < 2 or ln.length < 0.05:
                continue
            for e, f in ((0, 1), (-1, -2)):     # up to the facade
                d = c[e] - c[f]
                far = c[e] + d / max(np.hypot(*d), 1e-9) * 0.17
                if not ln.is_closed and area.buffer(0.08).contains(Point(*far)):
                    c[e] = far
            top = P.ceiling(c) if roof is None else roof(c, P)
            for i in range(len(c) - 1):
                m, d = (c[i] + c[i + 1]) / 2, c[i + 1] - c[i]
                nn = np.array([-d[1], d[0]]) / max(np.hypot(*d), 1e-9)
                inw = m + nn * 0.15 if q.distance(Point(*(m + nn * 0.15))) < q.distance(Point(*(m - nn * 0.15))) else m - nn * 0.15
                if max(top[i], top[i + 1]) > bottom:
                    to = dark if P.at_end(m) else tris
                    to += quad(c[i], c[i + 1], bottom, bottom, top[i], top[i + 1], inw)

    def sheet(q, h, up, out, step):
        L = P.axis.length
        cuts = np.linspace(0, L, max(1, int(math.ceil(L / step))) + 1)
        for a, b in zip(cuts[:-1], cuts[1:]):
            z = substring(P.axis, a, b)
            if z.length < 1e-3:
                continue
            for r in polys(q.intersection(z.buffer(P.half + 0.6, cap_style='flat', join_style='mitre', mitre_limit=2))):
                if r.area < 1e-3:
                    continue
                rings = [np.asarray(r.exterior.coords)[:-1]] + [np.asarray(i.coords)[:-1] for i in r.interiors]
                v = np.vstack(rings)
                idx = earcut.triangulate_float64(v, np.cumsum([len(i) for i in rings]).astype(np.uint32))
                y = h(v)
                for t in np.asarray(idx).reshape(-1, 3):
                    A = np.column_stack([v[t, 0], y[t], v[t, 1]])
                    n = np.cross(A[1] - A[0], A[2] - A[0])[1]
                    out.append((A if (n > 0) == up else A[[0, 2, 1]]).tolist())
    if roof is None:
        # where the ceilings of two passages meet at different heights: a strip between them, seen from both sides
        for Q in first:
            if Q.do in ('notch', 'clear'):
                continue
            line = Q.poly.boundary.intersection(q0.buffer(-0.01))
            line = line.difference(shapely.union_all([R.poly.buffer(-0.01) for R in first if R is not Q] + ([done] if done is not None else [])))
            for ln in lines(line):
                c = np.array(ln.segmentize(1.0).coords)
                a, b = P.at(c, P.top), Q.at(c, Q.top)
                for i in range(len(c) - 1):
                    if max(abs(a[i] - b[i]), abs(a[i + 1] - b[i + 1])) > 0.02:
                        m, d = (c[i] + c[i + 1]) / 2, c[i + 1] - c[i]
                        for k in (1, -1):
                            lo, hi = np.minimum(a, b), np.maximum(a, b)
                            tris += quad(c[i], c[i + 1], lo[i], lo[i + 1], hi[i], hi[i + 1], m + np.array([-d[1], d[0]]) * k)
        if P.arch:      # the vault in ten strips
            o = P.half * np.cos(np.linspace(math.pi / 2, 0, 6))
            for a, b in zip(o[:-1], o[1:]):
                band = P.axis.buffer(b + (0.02 if b == o[-1] else 0), cap_style='flat')
                sheet(q1.intersection(band.difference(P.axis.buffer(a, cap_style='flat')) if a > 0.01 else band), P.ceiling, False, tris, 2.0)
        else:
            sheet(q1 if P.light is None else q1.difference(P.light), P.ceiling, False, tris, 2.0)
    if floor:
        sheet(q1, lambda v: terrain.height(v[:, 0], v[:, 1]) + 0.05, True, ground, 1.0)
    return tuple(np.asarray(t, float).reshape(-1, 3, 3) for t in (tris, ground, dark))


def runs(paths, fp, terrain, W):
    """Pieces of ways through the outline that meet a drawn wall W: [(way, s0, s1, [s of the crossings], [heights])]."""
    area = fp.buffer(0.35, join_style='mitre')
    out = []
    for h in sorted(int(i) for i in paths.tree.query(area, predicate='intersects')):
        ln, y = paths.lines[h], paths.surface(h, terrain)
        for pc in lines(ln.intersection(area)):
            if pc.length < 0.05:
                continue
            m = [ln.project(Point(c)) for c in (pc.coords[0], pc.coords[-1])]
            s0, s1 = min(m), max(m)
            s = np.linspace(s0, s1, max(2, int(math.ceil((s1 - s0) / 0.5)) + 1))
            xz = shapely.get_coordinates(shapely.line_interpolate_point(ln, s))
            P = np.column_stack([xz[:, 0], np.asarray(y(s), float) + EYE, xz[:, 1]])
            x = hits(W, P)
            if x:
                q = [s[i] + (s[i + 1] - s[i]) * t for i, t, _ in x]
                out.append((h, s0, s1, q, [float(W[k][:, 1].max()) for _, _, k in x]))
    return out


def under_slabs(paths, fp, terrain, slabs, survey):
    """Pieces of ways under a slab so low that nobody fits below it (LOW), or lower than HEAD_MIN where the surface survey has
    open ground: no wall stands across at eye height, so runs() does not see them. Same tuples as runs()."""
    out = []
    area = fp.buffer(0.35, join_style='mitre')
    for h in sorted(int(i) for i in paths.tree.query(area, predicate='intersects')):
        ln, w = paths.lines[h], paths.ways[h]
        if w.get('ys') or w.get('tunnel'):
            continue
        for pc in lines(ln.intersection(area)):
            m = sorted(ln.project(Point(c)) for c in (pc.coords[0], pc.coords[-1]))
            s = np.arange(m[0], m[1] + 0.01, 0.5)
            xz = shapely.get_coordinates(shapely.line_interpolate_point(ln, s))
            y = np.asarray(paths.surface(h, terrain)(s), float)
            r = slab_over(slabs, xz, y) - y
            open_ = np.abs(survey(xz[:, 0], xz[:, 1]) - y) < 0.45
            low = (r < LOW) | (r < HEAD_MIN) & open_
            for k in np.split(np.where(low)[0], np.where(np.diff(np.where(low)[0]) > 1)[0] + 1):
                if len(k) >= 3:
                    out.append((h, max(m[0], s[k[0]] - 0.5), min(m[1], s[k[-1]] + 0.5), [float(s[k[0]])], []))
    return out


def slab_over(S, xz, y):
    """Height of the lowest slab more than 0.3 m over y at each point, inf without one."""
    out = np.full(len(xz), np.inf)
    a, e1, e2 = S[:, 0], S[:, 1] - S[:, 0], S[:, 2] - S[:, 0]
    det = e1[:, 0] * e2[:, 2] - e2[:, 0] * e1[:, 2]
    ok = np.abs(det) > 1e-6
    a, e1, e2, det = a[ok], e1[ok], e2[ok], det[ok]
    for i, (px, pz) in enumerate(xz):
        dx, dz = px - a[:, 0], pz - a[:, 2]
        u, v = (dx * e2[:, 2] - e2[:, 0] * dz) / det, (e1[:, 0] * dz - dx * e1[:, 2]) / det
        m = (u >= 0) & (v >= 0) & (u + v <= 1)
        q = a[m, 1] + u[m] * e1[m, 1] + v[m] * e2[m, 1]
        q = q[q > y[i] + 0.3]
        if len(q):
            out[i] = q.min()
    return out


def decide(paths, h, s0, s1, fp, y, roof_low):
    """open | notch | door | recess by rule."""
    w, ln = paths.ways[h], paths.lines[h]
    ends = [(s0 > 0.05) or paths.deg[w['nodes'][0]] >= 2, (s1 < ln.length - 0.05) or paths.deg[w['nodes'][-1]] >= 2]
    if not all(ends):
        return 'door', 'ends inside'
    s = np.linspace(s0, s1, max(3, int((s1 - s0) / 0.25) + 1))
    xz = shapely.get_coordinates(shapely.line_interpolate_point(ln, s))
    inside = shapely.contains_xy(fp, xz[:, 0], xz[:, 1])
    deep = float(max(shapely.distance(shapely.points(xz[inside]), fp.boundary))) if inside.any() else 0.0
    joins = (s0 <= 0.05 and inside[0]) or (s1 >= ln.length - 0.05 and inside[-1])     # goes on as another way inside
    if deep < GRAZE and not joins and (s1 - s0 > 1.6 * GRAZE or deep < 0.3):
        return 'door', f'grazes the wall ({deep:.2f} m)'
    g = np.asarray(y(np.arange(s0, s1 + 0.01, 1.0)), float)
    if len(g) > 1 and np.abs(np.diff(g)).max() > STEEP:
        return 'recess', f'climbs {np.abs(np.diff(g)).max():.1f} m in a metre'
    if roof_low is not None and roof_low < HEAD_MIN:
        return 'notch', f'roof {roof_low:.1f} m over the way'
    return 'open', 'goes through'


def wall_lines(W, y):
    """Where the walls W stand at height y, as lines in plan."""
    out = []
    for t in W[(W[:, :, 1].min(axis=1) < y) & (W[:, :, 1].max(axis=1) > y)]:
        c = [t[i] + (t[j] - t[i]) * (y - t[i, 1]) / (t[j, 1] - t[i, 1]) for i, j in ((0, 1), (1, 2), (2, 0)) if (t[i, 1] - y) * (t[j, 1] - y) < 0]
        if len(c) == 2 and np.hypot(*(c[0] - c[1])[[0, 2]]) > 0.02:
            out.append(LineString([c[0][[0, 2]], c[1][[0, 2]]]))
    return out


def plan(bi, fp, W, slabs, terrain, paths, todo, done, roof_at):
    """The decision for every crossing way. Returns (jobs [(Passage, do, floor)], closed polygons, records)."""
    jobs, shut, rec = [], [], []
    for p in paths.portals:
        front = portal_front(p, fp, W)
        if front is None:
            continue
        c, u, n, o, far = front
        y0, half = p['y0'], p['open'][0] / 2
        # open from the facade to the headwall (at whose face the ground is cut, src/world/walls/cut.js)
        A, B = c + u * o[0], c + u * o[-1]
        axis = LineString([c, c + n * (float(np.interp(0, o, far)) + 0.6)])
        P = Passage(axis, half, lambda s, y0=y0: np.full(np.shape(s), y0), p['open'][1], fp)
        P.poly = Polygon([A, B, c + u * o[-1] + n * (far[-1] + 0.03), c + u * o[0] + n * (far[0] + 0.03)])
        P.free = LineString([A - u * 9, B + u * 9]).buffer(0.12)
        P.way, P.do = p['id'], 'portal'
        jobs.append((P, 'open', False))
        rec.append({'building': bi, 'way': p['id'], 'do': 'portal', 'why': f'tunnel mouth {far.min():.1f}-{far.max():.1f} m behind the facade'})
    mouths = len(jobs)
    for h, s0, s1, xs, tops in todo:
        w, ln, y = paths.ways[h], paths.lines[h], paths.surface(h, terrain)
        c = np.asarray(ln.interpolate(xs[0]).coords[0])
        if any(P.poly.buffer(0.3).contains(Point(*c)) for P, *_ in jobs[:mouths]):
            continue
        s = np.arange(s0, s1 + 0.01, 0.5)
        xz = shapely.get_coordinates(shapely.line_interpolate_point(ln, s))
        inside = shapely.contains_xy(fp, xz[:, 0], xz[:, 1])
        r = roof_at(slabs, xz[inside]) - np.asarray(y(s[inside]), float) if inside.any() else np.zeros(0)
        r = r[~np.isnan(r) & (r > 0.3)]
        low = float(r.min()) if len(r) else None
        hand = paths.hand.get((w['id'], bi)) or {}
        do, why = (hand['do'], hand['why']) if hand else decide(paths, h, s0, s1, fp, y, low)
        if not hand and w.get('tunnel') and w.get('ys'):
            do, why = 'bore', 'a tunnel through the hill under the building'
        if hand.get('pts'):         # a line of its own, from outside to outside
            ln = LineString(hand['pts'])
            s0, s1, xs = 0.0, ln.length, [0.0]

            def y(q, ln=ln):
                m = shapely.get_coordinates(shapely.line_interpolate_point(ln, np.atleast_1d(q)))
                return terrain.height(m[:, 0], m[:, 1])
        rec.append({'building': bi, 'way': w['id'], 'do': do, 'x': round(float(c[0]), 1), 'z': round(float(c[1]), 1), 'why': why, 'hand': bool(hand)})
        half = float(hand.get('w', max(float(w.get('width') or 2.0), 1.5) + 2 * SIDE)) / 2
        if do == 'door':
            # solid along the way for as long as it runs behind the wall, unless an opening is there already
            q = substring(ln, s0, s1).buffer(half + 0.3, cap_style='square', join_style='mitre').intersection(fp)
            if done is not None:        # it does not close another way's corridor: there only the drawn wall itself is solid
                eyes = {round(float(np.ravel(y(q_))[0]) + EYE, 1) for q_ in xs}
                q = q.difference(done).union(q.intersection(shapely.union_all([l_ for e in sorted(eyes) for l_ in wall_lines(W, e)]).buffer(0.2, cap_style='flat')))
            shut.append(q)
            continue
        a, b = s0, s1
        if do == 'recess':
            d = float(hand.get('d', 1.2))
            x = min(xs, key=lambda q: min(q - s0, s1 - q))
            if hand.get('at'):
                m = ln.project(Point(hand['at']))
                x = min(xs, key=lambda q: abs(q - m))
            first = x - s0 < s1 - x
            a, b = (s0, min(s1, x + d)) if first else (max(s0, x - d), s1)
        # a little further out at both ends, straight on where the way itself ends
        ext = 0.0 if hand.get('pts') else 0.6 + half * 0.4
        out = [do != 'recess' or first, do != 'recess' or not first]
        A, B = a - ext if out[0] else a, b + ext if out[1] else b
        axis = substring(ln, max(0.0, A), min(ln.length, B))
        Q = np.asarray(axis.coords)
        unit = lambda v: v / max(np.hypot(*v), 1e-9)
        if A < 0 and not joined(paths, w, 0, fp):
            Q = np.vstack([Q[0] + unit(Q[0] - Q[1]) * -A, Q])
        else:
            A = max(A, 0.0)
        if B > ln.length and not joined(paths, w, -1, fp):
            Q = np.vstack([Q, Q[-1] + unit(Q[-1] - Q[-2]) * (B - ln.length)])
        axis = LineString(Q)
        head = float(hand.get('h', HEAD_MOTOR if w['kind'] in MOTOR else HEAD))
        if do == 'bore':
            head = HEAD_BORE
        elif low is not None and do != 'notch' and not hand.get('h'):
            head = min(head, max(low - 0.15, HEAD_MIN - 0.1))
        P = Passage(axis, half, lambda q, y=y, off=A, L=ln.length: y(np.clip(np.asarray(q) + off, 0, L)), head, fp.buffer(hand.get('always', 0.45), join_style='mitre'))
        P.way, P.do, P.arch, P.own, P.by_rule = w['id'], do, bool(hand.get('arch')), bool(hand.get('own')), not hand.get('do')
        if hand.get('top'):         # its ceiling as given, [m along pts, height], not so much over the ground (an arcade with its own floor: w19)
            P.top = np.interp(P.s, *np.asarray(hand['top'], float).T)
        if hand.get('light'):       # a court under glass in the middle of it: no ceiling there and no roof over it up to the height given
            q = np.asarray(hand['light']['ring'], float)
            P.light, P.light_to = Polygon(q), float(hand['light']['to'])
        for e, on in () if hand.get('pts') else ((0, A <= 0), (-1, B >= ln.length)):       # a round joint with the way it goes on as inside
            if on and do != 'recess' and joined(paths, w, e, fp):
                n = w['nodes'][e]
                r = min([half] + [max(float(q.get('width') or 2.0), 1.5) / 2 + SIDE for q in paths.at_node(n)])
                P.poly = P.poly.union(Point(*np.asarray(w['pts'], float).reshape(-1, 2)[e]).buffer(r * 0.99))
        if do == 'recess':
            k = (1, 0) if not out[0] else (-2, -1)
            P.end = (Q[0] if not out[0] else Q[-1], unit(Q[k[1]] - Q[k[0]]))
        if w.get('ys'):      # a deck: from under its slab
            P.low = float(P.y.min()) - 0.5
        P.sky = do == 'notch' or do == 'clear' and not hand.get('h')
        jobs.append((P, do, bool(w.get('tunnel')) and not w.get('ys')))
    for P, *_ in jobs:
        if P.end is not None:       # its back wall is solid, also where the building has no collider
            c, u = P.end
            shut.append(LineString([c - u * 0.5, c]).buffer(P.half, cap_style='flat'))
    return jobs, shut, rec


def joined(paths, w, end, fp):
    """Does the way go on as another way inside the building at this end (then its opening stops there)?"""
    q = np.asarray(w['pts'], float).reshape(-1, 2)[end]
    return paths.deg[w['nodes'][end]] >= 2 and fp.buffer(-0.5).contains(Point(*q))


def linings(jobs, fp, slabs, done, terrain, bottom, roof_at):
    """[(triangles, 'lining' | 'floor' | 'back', do)] of all openings of a building."""
    out = []
    for k, (P, do, floor) in enumerate(jobs):
        if do in ('clear', 'bore') or P.own:
            continue
        # (the linings of two passages that meet stay open to each other)
        first, later = [Q for Q, *_ in jobs[:k]], [Q for Q, *_ in jobs[k + 1:]]
        roof = None
        if do == 'notch':
            def roof(c, P, S=slabs):
                r = roof_at(S, c)
                y = P.at(c, P.y)
                return np.where(np.isnan(r) | (r < y), y - 0.5, np.minimum(r, y + 4.0))
        tr, gr, dk = lining(P, fp, first, later, done, min(bottom, float(P.y.min()) - 0.5) if P.low < bottom + 5 else P.low, terrain, roof, floor)
        out += [(t, what, 'arch' if P.arch else do) for t, what in ((tr, 'lining'), (gr, 'floor'), (dk, 'back')) if len(t)]
    return out


def settle(bi, fp, soup, terrain, paths, done, bottom, rgb, info, roof_at, flag, log, on_roof=(), survey=None):
    """Treat every way through a drawn wall of building bi. soup = (T, C, U, E); done = the corridors build.py opened already
    (a polygon or None); rgb / info = colour and info byte of the lining; flag = ext flag of a lining; on_roof = ids of the ways that run over
    the roof; survey(x, z) = surface of 2025.
    Returns (soup, [opened Passages], [closed polygons], [records])."""
    T = soup[0]
    v = walls_of(T)
    W, slabs = T[v], T[~v]
    skip = lambda r: paths.ways[r[0]]['id'] in on_roof or paths.hand.get((paths.ways[r[0]]['id'], bi), {}).get('do') == 'skip'
    todo = [r for r in runs(paths, fp, terrain, W) if not skip(r)]
    if survey is not None:
        have = {r[0] for r in todo}
        todo += [r for r in under_slabs(paths, fp, terrain, slabs, survey)
                 if r[0] not in have and not skip(r) and decide(paths, *r[:3], fp, paths.surface(r[0], terrain), LOW)[0] == 'notch']
    for (way, b), q in paths.hand.items():       # 'always': also where no wall stands across at eye height
        if b == bi and q.get('always') and all(paths.ways[r[0]]['id'] != way for r in todo):
            h = next(i for i, w in enumerate(paths.ways) if w['id'] == way)
            m = [paths.lines[h].project(Point(c)) for g in lines(paths.lines[h].intersection(fp.buffer(q['always']))) for c in g.coords]
            if m:
                todo.append((h, min(m), max(m), [min(m)], []))
    for _ in range(4):
        jobs, shut, rec = plan(bi, fp, W, slabs, terrain, paths, todo, done, roof_at)
        if not jobs:
            return soup, [], shut, rec
        add = linings(jobs, fp, slabs, done, terrain, bottom, roof_at)
        # a way that crosses the new side wall of an opening (two passages that meet inside) needs its own
        have = {r[0] for r in todo}
        new = [t[walls_of(t)] for t, what, do in add if what == 'lining' and do in ('open', 'notch', 'arch')]
        more = [r for r in runs(paths, fp, terrain, np.concatenate(new)) if r[0] not in have and not skip(r)] if new else []
        if not more:
            break
        todo += more
    for P, *_ in jobs:
        soup, _ = carve(soup, wall_holes(P, P.sky), np.where(walls_of(soup[0]))[0])
        soup, _ = carve(soup, slab_holes(P, P.sky), np.where(~walls_of(soup[0]))[0])
        if P.light is not None:
            soup, _ = carve(soup, light_hole(P), np.where(~walls_of(soup[0]))[0])
    for t, what, do in add:
        c = np.repeat(np.append(rgb * {'lining': 0.62, 'floor': 0.42, 'back': 0.1}[what], info)[None, :], len(t), axis=0)
        e = np.zeros((len(t), 3, 4))
        if what == 'lining' and do != 'arch':       # (no lamps and no tiles in an old stone arch)
            e[:, :, 1] = flag
        soup = tuple(np.concatenate(p) for p in zip(soup, (t, c, np.zeros((len(t), 3)), e)))
    return soup, [P for P, *_ in jobs], shut, rec


def portal_front(p, fp, W):
    """The drawn facade in front of a tunnel mouth: (centre of the mouth, unit vector along it, unit vector out, offsets across
    it, distance to the facade at each), or None when nothing hides the mouth."""
    q = np.asarray(p['p'], float).reshape(-1, 4)[:, :2]
    a, b = q[0], q[-1]
    u = (b - a) / max(np.hypot(*(b - a)), 1e-9)
    n = np.array([-u[1], u[0]]) * p['s']
    c = (a + b) / 2
    if fp.distance(Point(*c)) > PORTAL_REACH + 1:
        return None
    o = np.linspace(-0.5, 0.5, 13) * p['open'][0]
    far = []
    for k in o:
        m = c + u * k
        seg = np.array([[m[0] + n[0] * d, p['y0'] + EYE, m[1] + n[1] * d] for d in (0.03, PORTAL_REACH)])
        far.append(max([0.0] + [0.03 + t * (PORTAL_REACH - 0.03) for _, t, _ in hits(W, seg)]))
    far = np.array(far)
    if far.max() < 0.05:
        return None
    if (far > 0).sum() >= 2:       # (past the end of the facade: its line goes on)
        far = np.where(far > 0, far, np.polyval(np.polyfit(o[far > 0], far[far > 0], 1), o))
    return c, u, n, o, far
