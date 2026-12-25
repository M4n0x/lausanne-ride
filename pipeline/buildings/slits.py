"""Open sides (w19, report 26): where two houses or two parts of a house meet, LOD2 sometimes leaves a slit in the outline
and one looks through it into the hollow block.

All walls are cut level every metre. A wall end that no other wall meets within 5 cm is an open end; a hole is the straight
line from such an end to the next wall past it (0.1 to 8 m), under a roof on one side, under the open sky on the other, with
at least 2.5 m of hollow behind it. (A niche, a loggia or a rib has a wall right behind it.) build.py closes the holes with
a wall (close_slits). Run by itself it counts them:  python slits.py <triangles.f32> <building ids.i32>
"""
from collections import defaultdict

import numpy as np
import shapely

STEP, MEET, GAP, HOLLOW, FREE = 1.0, 0.05, (0.1, 8.0), 2.5, 4.0
TALL = 2                # levels, so more than about 1 m


def normals(T):
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    a = np.linalg.norm(n, axis=1)
    return n / np.maximum(a, 1e-12)[:, None], a / 2


class Level:
    """The walls cut at one height."""

    def __init__(self, W, lo, hi, y):
        k = np.flatnonzero((lo < y) & (hi > y))
        t, P, c = W[k], np.full((len(k), 2, 2), np.nan), np.zeros(len(k), int)
        for i in range(3):
            a, b = t[:, i], t[:, (i + 1) % 3]
            x = np.flatnonzero((a[:, 1] > y) != (b[:, 1] > y))
            f = (y - a[x, 1]) / (b[x, 1] - a[x, 1])
            P[x, c[x]] = (a[x] + (b[x] - a[x]) * f[:, None])[:, [0, 2]]
            c[x] += 1
        L = np.hypot(*(P[:, 1] - P[:, 0]).T)
        ok = L > 0.02
        self.P, self.k, self.L = P[ok], k[ok], L[ok]
        self.lines = shapely.linestrings(self.P)
        self.tree = shapely.STRtree(self.lines)

    def open_ends(self):
        """[(wall, end, direction back along the wall)]"""
        out = []
        for e in (0, 1):
            E = self.P[:, e]
            d = (self.P[:, 1 - e] - E) / self.L[:, None]
            q, h = self.tree.query(shapely.points(E), predicate='dwithin', distance=MEET)
            q, h = q[q != h], h[q != h]
            free = np.ones(len(E), bool)
            for z in (0, 1):
                v = self.P[h, z] - E[q]
                free[q[((v * d[q]).sum(1) < -MEET) | (np.abs(v[:, 0] * d[q, 1] - v[:, 1] * d[q, 0]) > MEET)]] = False
            out += [(int(self.k[j]), E[j], d[j]) for j in np.flatnonzero(free)]
        return out

    def ray(self, m, v, reach=25.0):
        l = shapely.LineString([m + v * 0.05, m + v * reach])
        h = self.tree.query(l, predicate='intersects')
        return float(np.min(shapely.distance(shapely.Point(m), shapely.intersection(l, self.lines[h])), initial=reach))

    def next_wall(self, X, d):
        """The nearest wall point in the half disc past the end X of a wall that comes from direction d."""
        a = np.arctan2(-d[1], -d[0]) + np.linspace(-1.5, 1.5, 13)
        o = X - d * 0.06
        half = shapely.Polygon([o, *(o + GAP[1] * np.column_stack([np.cos(a), np.sin(a)]))])
        h = self.tree.query(half, predicate='intersects')
        if not len(h):
            return None, 0.0
        g = shapely.intersection(self.lines[h], half)
        D = shapely.distance(g, shapely.Point(X))
        j = int(np.nanargmin(D))
        return np.array(shapely.shortest_line(shapely.Point(X), g[j]).coords[1]), float(D[j])


def turn(v, s):
    return np.array([v[0] * np.cos(s) - v[1] * np.sin(s), v[0] * np.sin(s) + v[1] * np.cos(s)])


def holes(T, ids, ground, skip=()):
    """[{id, X, G, y0, y1, h0, gap, inside}] of the triangles T (n, 3, 3) of the buildings `ids`; ground(x, z) in metres.
    y0 and y1 are the lowest and highest level the hole was seen at, h0 the height of y0 over the ground."""
    n, a = normals(T)
    wall = (np.abs(n[:, 1]) < 0.3) & (a > 0.02)
    W, WI = T[wall], ids[wall]
    if not len(W):
        return []
    lo, hi = W[:, :, 1].min(1), W[:, :, 1].max(1)
    R = T[~wall & (a > 0.02)]
    roofs = shapely.STRtree(shapely.polygons(R[:, :, [0, 2]]))

    def under_roof(P, y):
        q, h = roofs.query(shapely.points(P), predicate='intersects')
        out = np.zeros(len(P), bool)
        for i, r in zip(q, R[h]):
            m = np.array([[*r[k, [0, 2]], 1] for k in range(3)])
            if abs(np.linalg.det(m)) > 1e-6 and np.linalg.solve(m, r[:, 1]) @ [P[i][0], P[i][1], 1] > y + 0.8:
                out[i] = True
        return out

    levels, ends = {}, defaultdict(list)
    for y in np.arange(np.floor(lo.min()) + 0.37, hi.max(), STEP):
        levels[round(y, 2)] = lv = Level(W, lo, hi, y)
        for k, X, d in lv.open_ends():
            ends[(round(X[0] * 5), round(X[1] * 5), int(WI[k]))].append((y, *X, *d))
    skip, found = set(skip), []
    for (_, _, i), v in ends.items():
        if i in skip or len(v) < TALL:
            continue
        v = np.array(v)
        g = float(ground(v[:1, 1], v[:1, 2])[0])
        v = v[v[:, 0] > g + 0.5]
        if len(v) < TALL:
            continue
        y, X, d = v[len(v) // 2, 0], v[len(v) // 2, 1:3], v[len(v) // 2, 3:5]
        lv = levels[round(y, 2)]
        G, gap = lv.next_wall(X, d)
        if G is None or not GAP[0] < gap < GAP[1]:
            continue
        m, q = (X + G) / 2, (G - X) / gap
        nr = np.array([-q[1], q[0]])
        s = under_roof([m + nr * t for t in (0.4, 1.2, -1.6, -0.4, -1.2, 1.6)], y)
        side = [s[0] and s[1] and not s[2], s[3] and s[4] and not s[5]]
        if side[0] == side[1]:
            continue
        iv = nr if side[0] else -nr
        if min(lv.ray(m, turn(iv, t)) for t in (-0.6, 0, 0.6)) < HOLLOW or max(lv.ray(m, turn(-iv, t)) for t in (-0.6, 0, 0.6)) < FREE:
            continue
        found.append({'id': i, 'X': X, 'G': G, 'gap': gap, 'y0': float(v[:, 0].min()), 'y1': float(v[:, 0].max()), 'h0': float(v[:, 0].min()) - g,
                      'inside': iv})
    # the two ends of a hole give it twice
    out = []
    for o in sorted(found, key=lambda o: -(o['y1'] - o['y0']) * min(o['gap'], 3)):
        m = (o['X'] + o['G']) / 2
        if not any(np.hypot(*(m - (p['X'] + p['G']) / 2)) < 1.0 and min(o['y1'], p['y1']) - max(o['y0'], p['y0']) > -0.5 for p in out):
            out.append(o)
    return out


def wedges(W, fp, wide=8.0):
    """[triangle (3, 3)] missing in the upright walls W of the outline fp. Where the top of a wall has one corner more than its foot (or the
    other way round) LOD2 leaves out the triangle between them now and then: two leaning edges that no second wall shares meet in one
    point, and between them one looks into the house (w19, find 79: a dark strip across a white front). holes() misses them: such an
    open end is at another place at every height."""
    q = np.round(W * 20).astype(np.int64)
    seen = {}
    for t in range(len(W)):
        for k in range(3):
            a, b = tuple(q[t, k]), tuple(q[t, (k + 1) % 3])
            seen.setdefault((a, b) if a < b else (b, a), []).append((t, k))
    at = defaultdict(list)
    for (a, b), of in seen.items():
        if len(of) == 1 and abs(a[1] - b[1]) > 40 and np.hypot(a[0] - b[0], a[2] - b[2]) > 1:
            t, k = of[0]
            at[a].append((W[t, k] if tuple(q[t, k]) == a else W[t, (k + 1) % 3], W[t, (k + 1) % 3] if tuple(q[t, k]) == a else W[t, k], t))
            at[b].append((at[a][-1][1], at[a][-1][0], t))
    if not at:
        return []
    n = normals(W)[0]
    rim, out = shapely.boundary(fp), []
    lines = shapely.linestrings(W[:, [0, 1, 2, 0]][:, :, [0, 2]])
    for L in at.values():
        for i in range(len(L)):
            for j in range(i):
                (V, A, s), (_, B, t) = L[i], L[j]
                w = float(np.linalg.norm(A - B))
                if s == t or not GAP[0] < w < (wide if abs(A[1] - B[1]) < 0.3 else 3.0) or (A[1] - V[1]) * (B[1] - V[1]) < 0:
                    continue
                T = np.array([V, A, B])
                c = T.mean(0)[[0, 2]]
                if max(shapely.distance(shapely.points(T[:, [0, 2]]), rim)) > 0.3 or shapely.distance(shapely.Point(c), rim) > 0.3:
                    continue
                m = np.cross(T[1] - T[0], T[2] - T[0])
                m /= np.linalg.norm(m)
                if abs(m[1]) > 0.25 or max(abs(m @ n[s]), abs(m @ n[t])) < 0.9:
                    continue
                # no other wall there: at the height of its middle nothing within 0.4 m
                y = T[:, 1].mean()
                near = shapely.distance(lines, shapely.Point(c)) < 0.4
                near &= (W[:, :, 1].min(1) < y) & (W[:, :, 1].max(1) > y)
                if any(_dist(T.mean(0), x) < 0.4 * w and _covers(T.mean(0), x) for x in W[near]):
                    continue
                if (m @ n[s]) < 0:
                    T = T[[0, 2, 1]]
                if not any(np.allclose(np.sort(T, 0), np.sort(o, 0), atol=0.06) for o in out):
                    out.append(T)
    return out


def _dist(p, T):
    n = np.cross(T[1] - T[0], T[2] - T[0])
    return abs((p - T[0]) @ n) / max(np.linalg.norm(n), 1e-9)


def _covers(p, T):
    """Does p, moved straight onto the plane of T, lie in T?"""
    n = np.cross(T[1] - T[0], T[2] - T[0])
    return all(np.cross(T[(k + 1) % 3] - T[k], p - T[k]) @ n >= -1e-3 * (n @ n) ** 0.5 for k in range(3))


if __name__ == '__main__':
    import sys
    import build as B
    T = np.fromfile(sys.argv[1], '<f4').reshape(-1, 3, 3).astype(float)
    H = holes(T, np.fromfile(sys.argv[2], '<i4'), B.Terrain().height, B.hero_ids())
    print(len(H), 'holes in', len({o['id'] for o in H}), 'buildings,', sum(o['h0'] < 2 for o in H), 'from the ground')
    for o in H:
        print(o['id'], *(round(float(v), 1) for v in (o['X'] + o['G']) / 2), f"gap {o['gap']:.2f} m, {o['y1'] - o['y0'] + 1:.0f} m high from {o['h0']:.1f} m")
