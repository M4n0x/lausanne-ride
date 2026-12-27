"""Fronts with a hole (w20). swissBUILDINGS3D leaves out parts of walls: often one of the two triangles of a front, now and then
the whole front. The game draws walls from the outside only, so from the street one looked through the hole into the hollow
block and saw the backs of its other walls and the underside of its roof (Rue William-Haldimand, Rue du Maupas).

`see_through.json` holds lines of sight, [eye x, y, z, wall seen from behind x, y, z], at least one through every hole. tools/hollow-fronts.mjs
finds them in the finished houses, from every street and path. The build follows each line: where the first face it meets
still shows its back, the piece of wall that is missing on the way is put in,
1. the rest of a front in the plane of the part of it that is there: the second triangle, the storeys under or over it (`in_plane`), or
   the face that the closed solid of the house has and the layer of the walls never had (`Building_solid` of the same sheets),
2. else over the outline, or under a free edge of the roof: what is bare there from the ground (or the roof below) up to the roof,
3. else the slit itself, from the face on its left to the one on its right.
A piece of 1. or 2. comes only where the house is hollow behind it: where one sees a real front or the sky through it today, none is missing (`hollow`).
`anew` in the same file: fronts whose faces are joined askew in the source (in its closed solids too): built anew over a line.
"""
import json
import os

import numpy as np
import shapely
from shapely.geometry import LineString, Polygon

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'see_through.json')
NEAR = 0.4               # m: a wall this close to the line stands on it
FRONT, BACK = 2.5, 5.0   # m: a wall that looks out up to this far before or behind the line closes it as well (an arcade, a loggia)
LEAST = 0.15             # m2: smaller pieces are left
HOLLOW = 0.5             # of what one sees through a piece must be the inside of the house
REACH, WIDEST = 3.0, 1.8 # m: how far from the outline the sides of a slit stand, and how wide it is at most
THIN, STRIP = 0.04, 0.6  # m: half the width a piece must have in the plane of its wall, and over the outline
SIDES = [(0.3, 1), (1.2, 0.7), (2.5, 0.4)]   # m from a wall (past eaves and thin parts), and how much that place counts


def normals(T):
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    a = np.linalg.norm(n, axis=1)
    return n / np.maximum(a, 1e-12)[:, None], a / 2


def polys_of(g):
    if g is None or g.is_empty:
        return []
    return [g] if g.geom_type == 'Polygon' else [p for q in getattr(g, 'geoms', []) for p in polys_of(q)]


def upright(walls, roofs):
    """The faces that close a house to the side: its walls and the steep parts of its roofs (a mansard)"""
    out = []
    for T, steep in [(walls, 0.35)] + [(T, 0.6) for T in roofs]:
        if T is not None and len(T):
            n, a = normals(T)
            out.append(T[(np.abs(n[:, 1]) < steep) & (a > 0.005)])
    return np.concatenate(out) if out else np.zeros((0, 3, 3))


def meets(o, d, T):
    """The triangles T on the way from o to o + d: [(t, triangle)], the nearest first"""
    e1, e2 = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    q = np.cross(d, e2)
    det = (e1 * q).sum(1)
    ok = np.abs(det) > 1e-9
    det = np.where(ok, det, 1)
    s = o - T[:, 0]
    u = (s * q).sum(1) / det
    w = np.cross(s, e1)
    v = (w * d).sum(1) / det
    t = (e2 * w).sum(1) / det
    k = np.flatnonzero(ok & (u >= -1e-6) & (v >= -1e-6) & (u + v <= 1 + 1e-6) & (t > 0) & (t < 1))
    return sorted((float(t[i]), int(i)) for i in k)


class Faces:
    """The upright faces of a house and of those beside it, and which way each looks: to the side where the roofs are lower or missing (the rule of outward.mjs)"""

    def __init__(self, walls, roofs, beside, roof_at):
        own, self.R, self.roof_at = upright(walls, roofs), np.concatenate(roofs + [r for _, R in beside for r in R]), roof_at
        self.T = np.concatenate([own] + [upright(w, R) for w, R in beside])
        self.mine, self.h, self.R0 = np.arange(len(own)), [None] * len(self.T), np.concatenate(roofs)

    @staticmethod
    def lines(T):
        return shapely.linestrings(T[:, [0, 1, 2, 0]][:, :, [0, 2]])

    def way(self, j):
        """The direction (x, z) of the face j to its outside"""
        if self.h[j] is None:
            T, s = self.T[j], 0.0
            n = normals(T[None])[0][0, [0, 2]]
            n, m = n / max(np.hypot(*n), 1e-9), T.mean(0)[[0, 2]]
            P = np.vstack([m, m + 0.6 * (T[:, [0, 2]] - m)])
            for far, w in SIDES:
                h = np.nan_to_num(self.roof_at(self.R, P + far * n), nan=-1e3) - np.nan_to_num(self.roof_at(self.R, P - far * n), nan=-1e3)
                s += w * np.sign(h[np.abs(h) > 0.15]).sum()
            self.h[j] = n if s < 0 else -n      # (nothing tells: the walls of swisstopo look inwards in these coordinates)
        return self.h[j]

    def add(self, T, n):
        self.mine = np.concatenate([self.mine, len(self.T) + np.arange(len(T))])
        self.T, self.h = np.concatenate([self.T, T]), self.h + [n] * len(T)

    def hollow(self, T, n):
        """How much of what one sees through the piece T (n to the outside) is the inside of the house: backs of its walls and undersides of its
        roof. A real front or the sky behind it: the piece would stand before a house that is whole"""
        A = normals(T)[1]
        k = np.searchsorted(np.cumsum(A), (np.arange(16) + 0.5) / 16 * A.sum())
        k = np.minimum(k, len(T) - 1)
        u, v = (np.arange(16) * 0.7549 + 0.3) % 1, (np.arange(16) * 0.5698 + 0.6) % 1
        u, v = np.where(u + v > 1, 1 - u, u), np.where(u + v > 1, 1 - v, v)
        P = T[k, 0] + u[:, None] * (T[k, 1] - T[k, 0]) + v[:, None] * (T[k, 2] - T[k, 0])
        inside = total = 0
        for p in P:
            for turn in (-0.9, -0.35, 0.35, 0.9):
                c, s = np.cos(turn), np.sin(turn)
                x, z = -(n[0] * c - n[1] * s), -(n[0] * s + n[1] * c)
                for up in (0.12, 0.4):
                    d = np.array([x, up, z]) * 60
                    wall, roof = meets(p, d, self.T), next((t for t, _ in meets(p, d, self.R)), 9)
                    t, j = wall[0] if wall else (9, -1)
                    total += 1
                    inside += roof < t or t < 9 and self.way(j) @ d[[0, 2]] > 0
        return inside / total

    def open(self, o, d):
        """Does one still see from o the wall of the house at o + d, with nothing on the way?"""
        L = max(float(np.linalg.norm(d)), 1e-6)
        first = next((t for t, _ in meets(o, d * (1 + 0.5 / L), self.T[self.mine])), None)
        return first is not None and first * (L + 0.5) > L - 0.3


class Plane:
    """An upright plane over the line from a in the direction d, n to the outside: s along it, y up"""

    def __init__(self, a, d, n):
        self.a, self.d, self.n = np.asarray(a, float), np.asarray(d, float), np.asarray(n, float)

    def flat(self, X):
        return np.stack([(X[..., 0] - self.a[0]) * self.d[0] + (X[..., 2] - self.a[1]) * self.d[1], X[..., 1]], -1)

    def off(self, X):
        return (X[..., 0] - self.a[0]) * self.n[0] + (X[..., 2] - self.a[1]) * self.n[1]

    def cross(self, o, d):
        """Where the look goes through the plane from outside: (t, s, y) or None"""
        p, q = self.off(o), self.off(o + d)
        if p <= 0 or q >= p - 1e-6 or p / (p - q) > 1:
            return None
        t = float(p / (p - q))
        return (t, *self.flat(o + t * d))

    def solid(self, P):
        """The triangles (3D) of the polygons P, counter-clockwise from outside"""
        import mapbox_earcut as earcut
        out = []
        for p in polys_of(P):
            rings = [np.asarray(r.coords)[:-1] for r in (p.exterior, *p.interiors)]
            v = np.vstack(rings)
            k = np.asarray(earcut.triangulate_float64(v, np.cumsum([len(r) for r in rings]).astype(np.uint32))).reshape(-1, 3)
            X = np.column_stack([self.a[0] + v[:, 0] * self.d[0], v[:, 1], self.a[1] + v[:, 0] * self.d[1]])[k]
            out.append(X[normals(X)[1] > 1e-3] if len(X) else X)
        T = np.concatenate(out) if out else np.zeros((0, 3, 3))
        n = normals(T)[0]
        turn = n[:, 0] * self.n[0] + n[:, 2] * self.n[1] < 0
        T[turn] = T[turn][:, ::-1]
        return T


def bare(area, plane, faces, s, y, wide=False, strip=THIN):
    """The piece of `area` around (s, y) that no face covers. `wide`: faces that look out a little before or behind the plane cover it too.
    `strip`: half the width a part of it must have (an outline reaches past the corner of the wall behind it: a slab would stand there)"""
    T = faces.T
    off, S = plane.off(T), plane.flat(T)
    here = (np.abs(off) < NEAR).all(1)
    if wide:
        x0, _, x1, _ = area.bounds
        for j in np.flatnonzero(~here & (off.max(1) < FRONT) & (off.min(1) > -BACK) & (S[:, :, 0].max(1) > x0) & (S[:, :, 0].min(1) < x1)):
            here[j] = faces.way(j) @ plane.n > 0.3
    g = area.difference(shapely.union_all(shapely.buffer(shapely.polygons(S[here]), 0.02))) if here.any() else area
    for p in polys_of(g):
        if p.distance(shapely.Point(s, y)) > 0.05:
            continue
        core = p.buffer(-strip, join_style='mitre').buffer(1.02 * strip + 0.012, join_style='mitre').intersection(p)
        whole = strip == THIN and core.area > 0.6 * p.area
        part = p if whole else next((c for c in polys_of(core) if c.distance(shapely.Point(s, y)) < 0.1), None)
        if part is not None and part.area >= LEAST:
            return part
    return None


def front(plane, s0, s1, R, y0, roof_at):
    """The front over the piece s0 to s1 of a plane, from the ground, or from the roof that lies before it, up to the roof behind it: a polygon in (s, y)"""
    s = np.linspace(s0, s1, max(3, int((s1 - s0) / 0.1) + 2))
    P = plane.a + np.clip(s, s0 + 0.05, s1 - 0.05)[:, None] * plane.d
    top, low = roof_at(R, P - 0.1 * plane.n), np.full(len(s), np.nan)
    ok = ~np.isnan(top)
    if not ok.any():
        return None
    known = np.abs(s[:, None] - s[ok][None]).min(1) < 0.6     # (no roof behind it: nothing to close there)
    top = np.interp(s, s[ok], top[ok])
    for far, _ in SIDES:                                   # (its own eaves, or an awning, lie before it as well)
        h = roof_at(R, P + far * plane.n)
        low = np.where(np.isnan(low) & (h < top - 1.5), h, low)
    low = np.where(np.isnan(low), y0, low)
    q = []
    for k in range(len(s) - 1):
        a, b, c, e = low[k], low[k + 1], top[k], top[k + 1]
        if abs(a - b) > 0.3:
            a = b = min(a, b)                              # (a step of the roof before it: a hand's breadth more, inside the lower house)
        if known[k] and known[k + 1] and min(c - a, e - b) > 0.1:
            q.append(Polygon([(s[k], a), (s[k + 1], b), (s[k + 1], e), (s[k], c)]))
    return shapely.union_all([p.buffer(0.001, join_style='mitre') for p in q]).simplify(0.02) if q else None


def half(S, g):
    """Is the piece g the missing half of a front? A slanted edge that no second one of the triangles S (in their plane) shares runs along it"""
    q, seen = np.round(S * 20).astype(np.int64), {}
    for t in range(len(S)):
        for k in range(3):
            x, y = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            seen.setdefault((x, y) if x < y else (y, x), []).append(S[t, [k, (k + 1) % 3]])
    free = [LineString(e[0]) for e in seen.values() if len(e) == 1 and np.abs(e[0][0] - e[0][1]).min() > 1.5]
    return any(e.intersection(g.buffer(0.1)).length > 0.6 * e.length for e in free)


def in_plane(faces, R, y0, o, d, roof_at):
    """A front of which a part is there (one of its two triangles, its upper storeys): what is missing of it, in the same plane.
    (triangles, normal, t, is it the missing half) or None"""
    T = faces.T[faces.mine]
    N, A = normals(T)
    plumb, N = np.abs(N[:, 1]) < 0.05, N[:, [0, 2]] / np.maximum(np.hypot(N[:, 0], N[:, 2]), 1e-9)[:, None]
    p, q = ((o - T[:, 0])[:, [0, 2]] * N).sum(1), ((o + d - T[:, 0])[:, [0, 2]] * N).sum(1)
    t = np.where(plumb & (p * q < 0), p / np.where(p == q, 1, p - q), 9)
    done, L = [], float(np.linalg.norm(d))
    for j in np.argsort(t):
        if t[j] >= 1:
            break
        n = N[j] * np.sign(p[j])                           # (to the eye's side)
        if any(abs(n @ m - 1) < 2e-4 and abs(t[j] - v) * L < 0.1 for m, v in done):
            continue
        done.append((n, t[j]))
        plane = Plane(T[j][0][[0, 2]], (n[1], -n[0]), n)
        s, off, S = plane.flat(o + t[j] * d)[0], plane.off(T), plane.flat(T)[:, :, 0]
        near = np.flatnonzero(plumb & (np.abs(N @ n) > 0.9995) & (np.abs(off) < 0.4).all(1) & (S.min(1) < s + 0.5) & (S.max(1) > s - 0.5))
        level = np.round(off[near].mean(1) / 0.06).astype(int)
        size = {v: A[near[level == v]].sum() for v in set(level.tolist())}
        most = max(size, key=size.get, default=0)
        if size and size[most] > 1.5 * size.get(0, 0):     # (of two walls a hand's breadth apart that with more to it)
            plane = Plane(T[max(near[level == most], key=lambda k: A[k])][0][[0, 2]], (n[1], -n[0]), n)
        same = np.union1d(np.flatnonzero((np.abs(plane.off(T)) < 0.06).all(1)), [j])
        s, y = plane.flat(o + t[j] * d)
        S = plane.flat(T[same])[:, :, 0]
        a = b = None
        for lo, hi in sorted(zip(S.min(1), S.max(1))):     # (the stretch of the front the look goes through)
            if b is None or lo > b + 0.3:
                if b is not None and a - 0.02 <= s <= b + 0.02:
                    break
                a, b = lo, hi
            b = max(b, hi)
        if not a - 0.02 <= s <= b + 0.02 or b - a < 0.5 or faces.way(int(faces.mine[j])) @ n < 0.3:
            continue
        area = front(plane, a, b, R, y0, roof_at)
        if area is None or area.distance(shapely.Point(s, y)) > 0.05:
            continue
        g = bare(area, plane, faces, s, y)
        free = bare(area, plane, faces, s, y, wide=True) if g is not None and g.area > 2 else g
        if g is not None and free is not None and free.area > 0.5 * g.area:
            return plane.solid(g), plane.n, t[j], half(plane.flat(T[same]), g)
    return None


def from_solid(S, W, faces, o, d):
    """The piece of the closed solid S that its walls W, as swisstopo has them, lack and that the look goes through first: (triangles, normal) or None"""
    S = S[(np.abs(normals(S)[0][:, 1]) < 0.15) & (normals(S)[1] > 1e-3)]
    for t, k in meets(o, d, S):
        n = normals(S[k][None])[0][0]
        n = n[[0, 2]] / max(np.hypot(n[0], n[2]), 1e-9)
        if n @ d[[0, 2]] > 0:
            n = -n                                       # (the way it is looked at is its outside)
        plane = Plane(S[k][0][[0, 2]], (n[1], -n[0]), n)
        m = (np.abs(plane.off(S)) < 0.03).all(1)          # the whole front in one plane
        m[k] = True
        area = shapely.union_all(shapely.polygons(plane.flat(S[m])))
        old = W[(np.abs(plane.off(W)) < 0.1).all(1)]
        if len(old):
            area = area.difference(shapely.union_all(shapely.polygons(plane.flat(old))))
        if area.area < LEAST:
            continue
        at = plane.flat(o + t * d)
        g = bare(area, plane, faces, *at)
        free = bare(area, plane, faces, *at, wide=True) if g is not None and g.area > 10 else g
        if g is not None and (free is None or free.area < 0.5 * g.area):
            continue                                       # (most of it would hang before a front that is there)
        if g is not None:
            return plane.solid(g), plane.n, t
    return None


def over_outline(fp, R, y0, faces, o, d, roof_walls, roof_at):
    """The bare piece over the outline fp, else under a free edge of the roof R, that the look goes through first: (triangles, normal) or None"""
    found, edges = [], []
    way = LineString([o[[0, 2]], (o + d)[[0, 2]]])
    for q in polys_of(fp):
        q = q.simplify(0.03, preserve_topology=True)
        for r in (q.exterior, *q.interiors):
            c = np.asarray(r.coords)
            for a, e in zip(c[:-1], c[1:]):
                L = float(np.hypot(*(e - a)))
                if L < 0.05 or not way.intersects(LineString([a, e])):
                    continue
                u = (e - a) / L
                n = np.array([u[1], -u[0]])
                if shapely.contains_xy(fp, *((a + e) / 2 + 0.05 * n)):
                    n = -n
                found.append((Plane(a, u, n), L, lambda a=a, e=e: roof_walls(LineString([a, e]), R, y0, fp)))
    for P, Q, c in free_edges(R):
        a, e = P[[0, 2]], Q[[0, 2]]
        L = float(np.hypot(*(e - a)))
        if L < 0.3 or not way.intersects(LineString([a, e])):
            continue
        u = (e - a) / L
        n = np.array([u[1], -u[0]])
        if (c[[0, 2]] - a) @ n > 0:
            n = -n
        edges.append((Plane(a, u, n), L, lambda P=P, Q=Q, a=a, u=u, n=n, L=L: under_edge(P, Q, a, u, n, L, R, y0, roof_at)))
    return first_bare(found, faces, o, d) or first_bare(edges, faces, o, d)      # (eaves reach past the wall)


def first_bare(found, faces, o, d):
    best = None
    for plane, L, shape in found:
        x = plane.cross(o, d)
        if x is None or best is not None and x[0] > best[0]:
            continue
        w = shape()
        if not len(w):
            continue
        area = shapely.union_all(shapely.polygons(plane.flat(w)))
        if area.distance(shapely.Point(x[1], x[2])) > 0.05:
            continue
        g = bare(area, plane, faces, x[1], x[2], wide=True, strip=min(STRIP, 0.45 * L))
        if g is not None:
            best = (x[0], plane.solid(g), plane.n)
    return best and best[1:]


def free_edges(R):
    """The edges of the roof triangles R that no second one shares: [(P, Q, the third corner)]"""
    q, seen = np.round(R * 20).astype(np.int64), {}
    for t in range(len(R)):
        for k in range(3):
            x, y = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            seen.setdefault((x, y) if x < y else (y, x), []).append((t, k))
    return [(R[t, k], R[t, (k + 1) % 3], R[t, (k + 2) % 3]) for (t, k), *more in seen.values() if not more]


def under_edge(P, Q, a, u, n, L, R, y0, roof_at):
    """Upright faces from a roof edge down to the roof below beside it, else to y0"""
    s = np.linspace(0.02, 0.98, max(3, int(L / 0.7) + 2))
    low = roof_at(R, a + np.outer(s * L, u) + 0.25 * n)
    top = P[1] + (Q[1] - P[1]) * s
    low = np.where(np.isnan(low) | (low > top - 0.3), np.where(np.isnan(low), y0, top), low)
    s = np.r_[0, s[1:-1], 1]
    out = []
    for k in range(len(s) - 1):
        A, E = a + u * L * s[k], a + u * L * s[k + 1]
        ya, ye = P[1] + (Q[1] - P[1]) * s[k], P[1] + (Q[1] - P[1]) * s[k + 1]
        if max(ya - low[k], ye - low[k + 1]) > 0.3:
            A0, E0, A1, E1 = [A[0], low[k], A[1]], [E[0], low[k + 1], E[1]], [A[0], ya, A[1]], [E[0], ye, E[1]]
            out += [[A0, E0, E1], [A0, E1, A1]]
    return np.asarray(out, dtype=np.float64).reshape(-1, 3, 3)


def across(fp, faces, o, d, low):
    """A slit between two faces of the house that the look goes through where it enters the outline, closed from side to side, level by
    level down to `low` and up to the roof: a triangle that is missing beside a slanted edge leaves such slits. (triangles, normal) or None"""
    L = float(np.hypot(d[0], d[2]))
    if L < 0.5:
        return None
    a, u = o[[0, 2]], d[[0, 2]] / L
    n = np.array([-u[1], u[0]])
    x = [LineString([a, a + d[[0, 2]]]).intersection(p.boundary) for p in polys_of(fp)]
    x = sorted(float((np.array(g.coords[0]) - a) @ u) for q in x for g in getattr(q, 'geoms', [q]) if not g.is_empty)
    x = [t for t in x if t < L - 0.2 and shapely.contains_xy(fp, *(a + (t + 0.05) * u)) and not shapely.contains_xy(fp, *(a + (t - 0.05) * u))]
    if not x:
        return None

    def door(y, m):
        """The narrowest place at the height y between the faces left and right of the point m: (left, right) or None"""
        T = near[(near[:, :, 1].min(1) < y) & (near[:, :, 1].max(1) > y)]
        sides = ([], [])
        for t in T:
            c = [P[[0, 2]] + (Q[[0, 2]] - P[[0, 2]]) * (y - P[1]) / (Q[1] - P[1]) for P, Q in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])) if (P[1] - y) * (Q[1] - y) < 0]
            if len(c) != 2:
                continue
            q = [np.array([(p - m) @ u, (p - m) @ n]) for p in c]
            g = LineString(q).intersection(shapely.box(-REACH, -REACH, REACH, REACH))
            if g.is_empty or g.length < 0.01:
                continue
            lo, hi = g.bounds[1], g.bounds[3]
            if lo < 0 < hi:
                return None                        # a face stands across
            sides[lo + hi > 0].append(g)
        if not sides[0] or not sides[1]:
            return None
        w, r, l = min((r.distance(l), i, j) for i, r in enumerate(sides[0]) for j, l in enumerate(sides[1]))
        if w > WIDEST:
            return None
        e = shapely.shortest_line(sides[1][l], sides[0][r]).coords
        return tuple(m + q[0] * u + q[1] * n for q in e)

    m = a + x[-1] * u
    y = float(o[1] + d[1] * x[-1] / L)
    P = faces.T[:, :, [0, 2]]
    near = faces.T[((P.min(1) < m + 8) & (P.max(1) > m - 8)).all(1)]
    first = door(y, m)
    if first is None:
        return None
    top = float(np.nan_to_num(faces.roof_at(faces.R, [np.mean(first, 0) + 0.3 * u])[0], nan=-1e3))
    out = []
    for up in (1, -1):
        h, at = y, first
        while low < h < top:
            nxt = door(h + 0.2 * up, np.mean(at, 0))
            if nxt is None or max(np.hypot(*(nxt[k] - at[k])) for k in (0, 1)) > 0.5:
                nxt = (np.mean(at, 0),) * 2 if np.hypot(*(at[0] - at[1])) < 0.4 else at        # (the slit ends in a point, or at a sill)
                out.append((at, nxt, h, h + 0.2 * up))
                break
            out.append((at, nxt, h, h + 0.2 * up))
            h, at = h + 0.2 * up, nxt
    T = [t for (l, r), (l2, r2), h, h2 in out for A, B, C, D in [([l[0], h, l[1]], [r[0], h, r[1]], [r2[0], h2, r2[1]], [l2[0], h2, l2[1]])] for t in ([A, B, C], [A, C, D])]
    T = np.array(T, float).reshape(-1, 3, 3)
    N, A = normals(T)
    T, N = T[A > 1e-4], N[A > 1e-4]
    turn = N[:, 0] * u[0] + N[:, 2] * u[1] > 0
    T[turn] = T[turn][:, ::-1]
    return (T, -u) if len(T) and normals(T)[1].sum() > 0.05 else None


def as_beside(T, cols, pid, vertical, area, strips, like=None):
    """The colours `cols` with every plane that consists of the added `strips` in the colour of the largest wall that touches it: the colour goes by
    the nearest entrance, and a strip a foot wide got that of the house next door. `like` (x, z): all of them as the wall nearest to that point"""
    key = lambda X: [tuple(v) for v in np.round(X.mean(1) * 20).astype(int)]
    new = set(key(strips))
    mine = np.array([k in new for k in key(T)])
    size, cols = np.bincount(pid, weights=area), cols.copy()
    if like is not None:
        old = np.flatnonzero(vertical & ~mine)
        cols[mine] = cols[old[np.argmin(shapely.distance(Faces.lines(T[old]), shapely.Point(*like)))]]
        return cols
    lines, lo, hi = Faces.lines(T), T[:, :, 1].min(1), T[:, :, 1].max(1)
    for p in np.unique(pid[mine]):
        m = pid == p
        if not mine[m].all():
            continue
        near = vertical & ~mine & (lo < hi[m].max()) & (hi > lo[m].min())
        near[near] = shapely.distance(lines[near], shapely.multilinestrings(list(lines[m]))) < 0.15
        if near.any():
            q = max(np.unique(pid[near]), key=lambda q: size[q])
            cols[m] = cols[np.flatnonzero(pid == q)[0]]
    return cols


class SeeThrough:
    """The looks of see_through.json, by the house they end in"""

    def __init__(self, all_b, roofs_of, roof_walls, roof_at, skip=(), looks=None):
        D = json.load(open(FILE)) if os.path.exists(FILE) else {}
        looks, self.anew = D.get('looks', []) if looks is None else looks, {q['house']: q for q in D.get('anew', [])}
        self.roof_walls, self.roof_at, self.by_house, self.used, self.source, self.strips = roof_walls, roof_at, {}, [], {}, {}
        ids = [i for i, b in enumerate(all_b) if i not in skip and b['walls'] is not None and len(b['walls']) and roofs_of(b) and not b['fp'].is_empty]
        tree = shapely.STRtree([all_b[i]['fp'] for i in ids])
        for q in looks:
            p = np.array(q[3:6], float)
            near = [(self.far(all_b[ids[k]]['walls'], roofs_of(all_b[ids[k]]), p), ids[k]) for k in tree.query(shapely.Point(p[0], p[2]).buffer(1.5), predicate='intersects')]
            if near and min(near)[0] < 1.0:
                self.by_house.setdefault(min(near)[1], []).append(q)

    @staticmethod
    def far(walls, roofs, p):
        """How far the point p is from the upright faces of a house"""
        T = upright(walls, roofs)
        n, _ = normals(T)
        off = np.abs(((p - T[:, 0]) * n).sum(1))
        c, r = T.mean(1), np.linalg.norm(T - T.mean(1)[:, None], axis=2).max(1)
        k = np.linalg.norm(p - c, axis=1) < r + 0.5
        return float(off[k].min()) if k.any() else 9.0

    def front_anew(self, i, walls, roofs, fp, y0):
        """(which walls of the house i stay, new ones): the front over `line` is broken in the source, corners of its foot and its top are joined
        askew. Every upright face that stands within `width` of the line goes, and those within `askew` that run along no piece of it; a whole wall
        up to the roof comes"""
        q = self.anew[i]
        line, R = LineString(q['line']), np.concatenate(roofs)
        on = (np.abs(normals(walls)[0][:, 1]) < 0.35) & (shapely.distance(line, shapely.points(walls[:, :, [0, 2]])) < q.get('width', 0.6)).all(1)
        if q.get('askew'):
            e, N = np.diff(np.array(q['line']), axis=0), normals(walls)[0]
            along = np.abs(N[:, [0, 2]] @ (e / np.hypot(*e.T)[:, None]).T).min(1)      # (0: it runs along a piece of the line)
            on |= (np.abs(N[:, 1]) < 0.35) & (along > 0.17) & (shapely.distance(line, shapely.points(walls[:, :, [0, 2]])) < q['askew']).all(1)
        for f in q.get('faces', ()):                       # (a face that reaches far past the front)
            on |= (np.abs(np.sort(walls, 1) - np.sort(np.array(f, float), 0)) < 0.3).all((1, 2))
        W = [self.roof_walls(LineString(e), R, y0, fp) for e in zip(q['line'][:-1], q['line'][1:])]
        return ~on, np.concatenate([w for w in W if len(w)] or [walls[:0]])

    def exact(self, S, W, faces, y0, o, d):
        """The piece in the plane of the front it belongs to, else that of the closed solid: (triangles, normal, 'plane' | 'half' | 'solid') or None"""
        L = float(np.linalg.norm(d))
        a = in_plane(faces, faces.R0, y0, o, d, self.roof_at)
        b = from_solid(S, W, faces, o, d) if S is not None and W is not None else None
        if a and (not b or a[2] * L < b[2] * L + FRONT):   # (a solid closes some fronts askew)
            return a[0], a[1], 'half' if a[3] else 'plane'
        return b and (b[0], b[1], 'solid')

    def close(self, i, walls, roofs, fp, y0, beside, stats, on_a_way=lambda T: False):
        """The missing pieces of the house i: triangles. `beside`: [(walls, roofs)] of the houses next to it; `on_a_way`: would a piece stand across a way?"""
        faces, new = Faces(walls, roofs, beside, self.roof_at), []
        S, W = (None, None) if i in self.anew else self.source.get(i, (None, None))
        ways = [('exact', lambda o, d: self.exact(S, W, faces, y0, o, d)), ('outline', lambda o, d: over_outline(fp, faces.R0, y0, faces, o, d, self.roof_walls, self.roof_at)), ('slit', lambda o, d: across(fp, faces, o, d, y0))]
        for how, piece in ways:                            # (first all that the source tells to the centimetre, what is left between the faces last)
            for q in self.by_house[i]:
                o, d = np.array(q[:3], float), np.array(q[3:6], float) - np.array(q[:3], float)
                if not faces.open(o, d):
                    continue
                got = piece(o, d)
                kind = got[2] if got and how == 'exact' else how
                if got is not None and len(got[0]) and kind not in ('half', 'slit') and normals(got[0])[1].sum() > 2 and faces.hollow(*got[:2]) < HOLLOW:
                    stats['see_through_refused'] += 1
                    got = None
                if got is not None and len(got[0]) and on_a_way(got[0]):
                    stats['see_through_on_a_way'] += 1
                    got = None
                if got is None or not len(got[0]):
                    stats['see_through_left'] += how == 'slit'
                    continue
                faces.add(*got[:2])
                new.append(got[0])
                self.used.append((q, i, kind, got[0]))
                stats[f'see_through_{kind}'] += 1
                stats[f'see_through_{kind}_m2'] += float(normals(got[0])[1].sum())
        return np.concatenate(new) if new else np.zeros((0, 3, 3))
