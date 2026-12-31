"""The real cross-section of the streets (street_survey.json, made by street_survey.py from the 2025 laser survey and the
2023 aerial photo): where the kerbs stand left and right of a way's line and how wide the pavement behind them is.

    e = [s, l, r, pl, pr, ...]     s: dm along the way; l, r: cm from its line to the left / right kerb;
                                   pl, pr: cm of pavement behind that kerb (0: none, -1: a kerb with a verge behind it)

The way's line and its nodes stay where OSM has them: that is the painted centre line, not the middle between the kerbs.
Side +1 is the right of the way's direction, (-tz, tx) in (x, z). Every layer asks here instead of using width / 2."""
import collections
import json
import math
import os

import numpy as np
from shapely import STRtree, union_all
from shapely.geometry import LineString, Point, Polygon
from shapely.geometry.polygon import orient
from shapely.ops import substring

SURVEY = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'street_survey.json')
_data = None


def survey():
    global _data
    if _data is None:
        _data = json.load(open(SURVEY))
    return _data


class Section:
    """Cross-section of one way: pts [(x, z), ...] and e (None: width / 2 on both sides, no pavement)."""

    def __init__(self, pts, width, e=None):
        self.p = np.asarray(pts, float).reshape(-1, 2)
        self.cum = np.r_[0, np.cumsum(np.hypot(*np.diff(self.p, axis=0).T))]
        self.L = float(self.cum[-1])
        self.measured = bool(e)
        a = np.asarray(e, float).reshape(-1, 5) if e else np.array([[0, 50 * width, 50 * width, 0, 0]] * 2, float)
        self.s = a[:, 0] / 10 if e else np.array([0, max(self.L, .1)])
        self.v = a[:, 1:] / 100

    def at(self, s):
        """(left, right, left pavement, right pavement) in m at s metres along the way"""
        return tuple(np.interp(s, self.s, self.v[:, k]) for k in range(4))

    def kerb(self, s, side):
        return np.interp(s, self.s, self.v[:, 1 if side > 0 else 0])

    def pavement(self, s, side):
        return np.maximum(np.interp(s, self.s, self.v[:, 3 if side > 0 else 2]), 0)

    def point(self, s, t):
        """(x, z) at s along and t across (right > 0); square to the line there"""
        s = np.asarray(s, float)
        f = lambda u, k: np.interp(u, self.cum, self.p[:, k])
        a, b = np.minimum(s + .6, self.L), np.maximum(s - .6, 0)
        tx, tz = f(a, 0) - f(b, 0), f(a, 1) - f(b, 1)
        n = np.hypot(tx, tz) + 1e-9
        return f(s, 0) - tz / n * t, f(s, 1) + tx / n * t

    def stations(self, step=2.):
        q = np.r_[self.cum, self.s[(self.s > 0) & (self.s < self.L)], np.arange(0, self.L, step)]
        return np.unique(np.round(q, 2))

    def band(self, u0, u1, step=2.):
        """polygon between two lateral lines given as functions of s"""
        s = self.stations(step)
        a, b = np.c_[self.point(s, u0(s))], np.c_[self.point(s, u1(s))]
        q = Polygon(np.r_[a, b[::-1]])
        if q.is_valid:
            return q
        # (a sharp bend crosses its own inner edge: piece by piece. Cleaned as a whole ring, 22 streets lost a corner of up to 20 m2, and a railing stood there)
        q = [Polygon([a[i], a[i + 1], b[i + 1], b[i]]) for i in range(len(a) - 1)]
        return union_all([p if p.is_valid else p.convex_hull for p in q if p.area > 1e-6])

    def carriageway(self, grow=0.):
        if not self.measured:
            return LineString(self.p).buffer(max(.1, self.v[0, 0] + grow), cap_style='flat')
        return self.band(lambda s: -self.kerb(s, -1) - grow, lambda s: self.kerb(s, 1) + grow)

    def reach(self, x, z, heading, long, wide):
        """how far a bay reaches across the street from its middle, m (half of its width beside the kerb, more where it lies at an angle)"""
        s, a = self.locate(x, z)[0], math.radians(heading)
        p, q = self.point(max(s - 1, 0), 0), self.point(min(s + 1, self.L), 0)
        dx, dz = float(q[0] - p[0]), float(q[1] - p[1])
        along = abs(math.sin(a) * dx - math.cos(a) * dz) / (math.hypot(dx, dz) or 1)
        return (wide * along + long * math.sqrt(max(0, 1 - along * along))) / 2

    def locate(self, x, z):
        """(s, t) of a point: along the way and across it (right > 0)"""
        d = np.diff(self.p, axis=0)
        n2 = np.maximum((d ** 2).sum(1), 1e-12)
        r = np.array([x, z]) - self.p[:-1]
        u = np.clip((r * d).sum(1) / n2, 0, 1)
        q = r - u[:, None] * d
        k = int(np.argmin((q ** 2).sum(1)))
        t = float(np.hypot(*q[k]))
        return float(self.cum[k] + u[k] * math.sqrt(n2[k])), math.copysign(t, d[k, 0] * r[k, 1] - d[k, 1] * r[k, 0])


def middle(rec, tol=.05):
    """A way of roads.json as the line midway between its real kerbs and the half width there: points (n, 2), half (n,). Without a survey: its
    own line and width / 2. For every layer that asks "how far is the street's edge": distance to this line against the half width."""
    c = of(rec)
    if not c.measured:
        return c.p, np.full(len(c.p), float(c.v[0, 0]))
    s = np.unique(np.round(np.r_[c.cum, c.s[(c.s > 0) & (c.s < c.L)]], 2))
    left, right = c.kerb(s, -1), c.kerb(s, 1)
    q = np.c_[c.point(s, (right - left) / 2)[0], c.point(s, (right - left) / 2)[1], (left + right) / 2]
    keep, todo = {0, len(q) - 1}, [(0, len(q) - 1)]
    while todo:                                             # (Douglas-Peucker in x, z and the half width)
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = q[b, :2] - q[a, :2]
        l2 = float(d @ d) or 1e-9
        f = np.clip(((q[a + 1:b, :2] - q[a, :2]) @ d) / l2, 0, 1)[:, None]
        e = np.abs(q[a + 1:b] - q[a] - f * (q[b] - q[a])).max(1)
        k = int(e.argmax())
        if e[k] > tol:
            keep.add(a + 1 + k)
            todo += [(a, a + 1 + k), (a + 1 + k, b)]
    q = q[sorted(keep)]
    return q[:, :2], q[:, 2]


def outline(rec, grow=0.):
    """the carriageway from kerb to kerb as a polygon"""
    return of(rec).carriageway(grow)


def pavements(rec):
    """[(side, polygon), ...]: the pavements behind the kerbs of a surveyed way"""
    c, out = of(rec), []
    if not c.measured:
        return out
    s = c.stations()
    for side in (-1, 1):
        w = c.pavement(s, side)
        edge = np.flatnonzero(np.diff(np.r_[0, (w > .45).astype(int), 0]))
        for a, b in zip(edge[::2], edge[1::2]):
            if b - a > 1:
                k = c.kerb(s[a:b], side)
                q = Polygon(np.r_[np.c_[c.point(s[a:b], side * k)], np.c_[c.point(s[a:b], side * (k + w[a:b]))][::-1]])
                out.append((side, q if q.is_valid else q.buffer(0)))
    return out


# ------------------------------------------------------------------ the driving lanes
LANE, STRIP, WIDE = 2.55, 1.9, 4.4      # m: what a second lane needs; less than a strip is no lane; in a wider one cars keep to the middle of the street
BEIGE = 4                                 # the pale strip in the middle of a street: nobody drives on it
BESIDE = 1.45                             # m from the middle of a lane to the line of the bays beside it (traffic/placement.js: laneClearance)
CLOSE = 12                                # lines of bays that weigh as much as two directions one metre nearer to each other
OFF = .8                                  # and at least, where a street is too narrow for that
NO_LANES = {'service', 'pedestrian', 'footway', 'path', 'cycleway', 'steps', 'track'}


def lane_count(rec, tags):
    """(lanes along the way, lanes against it) as mapped; without a tag one in each direction"""
    def num(k):
        v = tags.get(k, '').split(';')[0]
        return int(float(v)) if v.replace('.', '', 1).isdigit() else None
    n, f, b = num('lanes'), num('lanes:forward'), num('lanes:backward')
    if rec.get('oneway'):
        return max(1, n or f or 1), 0
    if f is None and b is None:
        n = max(2, n or 2)
        return n - n // 2, n // 2
    f = f if f is not None else (n or b + 1) - b
    b = b if b is not None else (n or f + 1) - f
    return max(1, f), max(1, b)


class Lanes:
    """Where the driving lanes of the surveyed streets lie: between the kerbs and the painted lines; the arrows and OSM's lane counts
    tell the directions apart. of(rec, tags) -> [[against the way], [along it]] in cm right of its line, outwards from the middle, and
    [1, 0] where the outermost lane against (along) it is a bus lane."""

    def __init__(self, recs):
        sv = survey()
        self.recs = {r['id']: r for r in recs}
        self.lines = sv['lines']
        self.paint = [LineString(np.reshape(q[5], (-1, 2))) for q in self.lines]
        self.arrows = [q for q in sv['arrows'] if q[0] != 'bus']
        self.lt, self.at = STRtree(self.paint), STRtree([Point(q[1], q[2]) for q in self.arrows])
        self.edges = [LineString(np.reshape(xz, (-1, 2))[k::2]) for _, colour, *xz in sv.get('strips', []) if colour == BEIGE for k in (0, 1)]
        self.et = STRtree(self.edges)
        self.fixed = sv.get('lanes', {})
        self.bays, self.near = collections.defaultdict(list), {}
        for wid, _, _, *xz in sv.get('bays', []):
            self.bays[wid].append(np.reshape(xz, (-1, 2)))

    def parked(self, rec, c):
        """m from the way's line to the bays where cars stand on its left and on its right (inf: none there)"""
        near, ends = {-1: [], 1: []}, []
        for q in self.bays.get(rec['id'], []):
            t = [c.locate(x, z)[1] for x, z in q]
            side = 1 if max(t, key=abs) > 0 else -1
            near[side].append(min(v * side for v in t))
            ends += t
        self.near[rec['id']] = ends
        return [float(np.percentile(near[k], 10)) if len(near[k]) > 3 else np.inf for k in (-1, 1)]

    @staticmethod
    def beside(lanes, bays, edge, lines):
        """moves the lane of each direction so that one gets past the cars in the bays; two directions stay 1.9 m apart. Where that is too
        narrow the lanes lie where they cover the fewest lines of the bays (lines: their ends, m right of the way); beside a long row they may come closer
        together, there one car waits for the other. Cars are not placed where a lane is too near (traffic/placement.js)."""
        has, two = [bays[k] < edge[k] + .3 for k in (0, 1)], bool(lanes[0] and lanes[1])
        less = sum(v < 0 for v in lines) >= sum(v > 0 for v in lines)
        for more, few in ((BESIDE, BESIDE), (BESIDE, OFF), (OFF, OFF)):
            keep = (more, few) if less else (few, more)
            lo, hi = (min(bays[k] - keep[k], edge[k] - .95) if has[k] else edge[k] - .95 for k in (0, 1))
            if lo + hi >= 1.9 * two:
                if two:
                    t = min(max(lanes[1][0], 1.9 - lo), hi)
                    lanes[1][0], lanes[0][0] = t, max(min(lanes[0][0], t - 1.9), -lo)
                else:
                    q = lanes[0] or lanes[1]
                    q[0] = min(max(q[0], -lo), hi)
                return
        spots, best = np.arange(.95 - edge[0], edge[1] - .94, .05), None
        cover = [sum(abs(t - v) < .72 for v in lines) for t in spots]
        for i, t in enumerate(spots):
            for j in range(i, len(spots)) if two else (i,):
                gap = spots[j] - t
                if two and gap < (.8 if len(lines) > 25 else 1.9):
                    continue
                cost = cover[i] + (cover[j] + (gap < 1.88) * (9 + CLOSE * (1.9 - gap)) if two else 0) + .1 * (abs(t - (lanes[0] or lanes[1])[0]) + two * abs(spots[j] - (lanes[1] or [0])[0]))
                if best is None or cost < best[0]:
                    best = cost, t, spots[j]
        if best and two:
            lanes[0][0], lanes[1][0] = float(best[1]), float(best[2])
        elif best:
            (lanes[0] or lanes[1])[0] = float(best[1])

    @staticmethod
    def heading(c, x, z):
        s = c.locate(x, z)[0]
        a, b = np.array(c.point(max(s - 1, 0), 0.)), np.array(c.point(min(s + 1, c.L), 0.))
        return (b - a) / (np.hypot(*(b - a)) + 1e-9)

    def marks(self, rec, c, street, s):
        """per metre of the way: the painted lines there, (m right of it, kind, side of their lane, its direction)"""
        out = [[] for _ in s]
        for k in self.lt.query(street, 'intersects'):
            kind, _, side, along, wid, xz = self.lines[k][:6]
            part = self.paint[k].intersection(street)
            if part.length < 2:
                continue
            if wid != rec['id'] and wid in self.recs:       # side and direction are those of the line's own way
                m = part.centroid
                d = float(self.heading(of(self.recs[wid]), m.x, m.y) @ self.heading(c, m.x, m.y))
                if abs(d) < .8:
                    continue
                side, along = (side, along) if d > 0 else (-side, -along)
            hit = collections.defaultdict(list)
            for q in np.arange(0, self.paint[k].length, .7):
                p = self.paint[k].interpolate(q)
                u, t = c.locate(p.x, p.y)
                if 0 < u < c.L:
                    hit[int(np.clip(round(u - .5), 0, len(s) - 1))].append(t)
            for q, t in hit.items():
                out[q].append((float(np.median(t)), kind, side, along))
        for k in self.et.query(street, 'intersects'):       # both edges of a strip
            hit = collections.defaultdict(list)
            for q in np.arange(0, self.edges[k].length, .7):
                p = self.edges[k].interpolate(q)
                u, t = c.locate(p.x, p.y)
                if 0 < u < c.L and abs(t) < 6:
                    hit[int(np.clip(round(u - .5), 0, len(s) - 1))].append(t)
            for q, t in hit.items():
                out[q].append((float(np.median(t)), f'strip{k // 2}', 0, 0))
        return out

    def of(self, rec, tags):
        if str(rec['id']) in self.fixed:
            return self.fixed[str(rec['id'])], [0, 0]
        c, street, count = of(rec), outline(rec), lane_count(rec, tags)
        s = np.arange(.5, c.L, 1.) if c.L > 2 else np.array([c.L / 2])
        left, right = c.kerb(s, -1), c.kerb(s, 1)
        ok = (left < np.median(left) + 1.5) & (right < np.median(right) + 1.5)      # (not in the mouths of side streets)
        bays, kerbs = self.parked(rec, c), (left, right)
        if sum(np.minimum(bays, [np.median(left), np.median(right)])) > 2.6:        # clear of the parked cars, all along the street
            left, right = np.minimum(left, bays[0]), np.minimum(right, bays[1])
        arrows = []
        for k in self.at.query(street, 'intersects'):
            _, x, z, dx, dz = self.arrows[k][:5]
            d = float(self.heading(c, x, z) @ (dx, dz))
            if abs(d) > .8:
                arrows.append((*c.locate(x, z), 1 if d > 0 else -1))
        sure = .8 if tags.get('lanes') or tags.get('lanes:forward') else .3
        marks, seen = self.marks(rec, c, street, s), collections.defaultdict(list)
        spots = np.flatnonzero(ok) if ok.any() else np.arange(len(s))
        strip = [i for i in range(len(s)) if sum(q[1][:5] == 'strip' for q in marks[i]) > 1]
        if len(strip) > .15 * len(s):                       # beside a strip in the middle: all along where they lie there
            spots = [i for i in strip if ok[i]] or strip
        for i in spots:
            against, along = divide(-left[i], right[i], marks[i], count, [(t, d) for q, t, d in arrows if abs(q - s[i]) < 45], sure)
            two = bool(against and along)
            seen[tuple(bool(q[2]) for q in against), tuple(bool(q[2]) for q in along)].append(
                ([place(q, -1, two) for q in against], [place(q, 1, two) for q in along]))
        key = max(seen, key=lambda k: (len(seen[k]), len(k[0]) + len(k[1])))         # what most of its length has
        lanes = [[float(np.median([v[k][j] for v in seen[key]])) for j in range(len(key[k]))] for k in (0, 1)]
        bus = [int(any(key[0])), int(any(key[1]))]
        for k, v, sg in ((0, left, -1), (1, right, 1)):                             # where the street is narrower they still fit
            room = float(np.percentile(v[ok] if ok.any() else v, 20)) - .95
            fit = []
            for t in lanes[k]:
                t = min(t * sg, max(room, fit[-1] if fit else room))
                if fit and t - fit[-1] < 2.3:
                    bus[k] = 0
                    break
                fit.append(t)
            lanes[k] = [t * sg for t in fit]
        if not count[1] and not lanes[0]:                                           # one way: the left kerb too
            room = -float(np.percentile(left[ok] if ok.any() else left, 20)) + .95
            fit = []
            for t in reversed(lanes[1]):
                t = max(t, min(room, fit[-1] if fit else room))
                if fit and fit[-1] - t < 2.3:
                    break
                fit.append(t)
            lanes[1] = fit[::-1]
        if np.isfinite(bays).any() and max(len(v) for v in lanes) == 1:
            self.beside(lanes, bays, [float(np.percentile(v[ok] if ok.any() else v, 20)) for v in kerbs], self.near[rec['id']])
        while lanes[0] and lanes[1] and lanes[1][0] - lanes[0][0] < 1.9 and max(len(v) for v in lanes) > 1:
            lanes[0 if len(lanes[0]) >= len(lanes[1]) else 1].pop(0)                 # no room to pass each other: one lane less
        lanes = [[int(round(100 * t)) for t in v] for v in lanes]
        return (lanes, bus) if tags.get('oneway') != '-1' else ([lanes[1], lanes[0]], bus[::-1])


def divide(lo, hi, marks, count, arrows=(), sure=.8):
    """The lanes between the kerbs lo and hi: ([[from, to, bus lane], ...] against the way, the same along it), outwards from the middle."""
    nf, nb = count
    strips = collections.defaultdict(list)
    for m in marks:
        if m[1][:5] == 'strip':
            strips[m[1]].append(m[0])
    strips = [(min(v), max(v)) for v in strips.values() if len(v) > 1]
    marks = [m for m in marks if m[1][:5] == 'strip' or not any(p - .35 < m[0] < q + .35 for p, q in strips)]        # (not the line along its edge)
    west, east = [q for p, q in strips if q < -.5], [p for p, q in strips if p > .5]
    if west and east and max(west) + 3.8 < min(east):       # one on either side: both directions drive between them, bays and cycle lanes lie behind
        lo, hi = max(lo, max(west)), min(hi, min(east))
    edge = [(lo, 'kerb', 0, 0), *sorted(m for m in marks if lo + .3 < m[0] < hi - .3), (hi, 'kerb', 0, 0)]
    every = []
    for p, q in zip(edge, edge[1:]):
        a, b, wd = p[0], q[0], q[0] - p[0]
        if wd < STRIP or p[1] == q[1] and p[1][:5] == 'strip' or {p[1], q[1]} == {'cycle', 'cycle2'} and wd < 2.6:
            continue
        outer = wd < 4.6 and (p[1] == 'kerb' and q[1][:5] == 'cycle' or q[1] == 'kerb' and p[1][:5] == 'cycle')
        cycle = outer and wd < 2.6 and (q[2] < 0 if p[1] == 'kerb' else p[2] > 0)
        bus = 0
        if wd < 5.2:
            bus = (p[3] or 1) if p[1] == 'bus' and p[2] > 0 else (q[3] or 1) if q[1] == 'bus' and q[2] < 0 else 0
        every.append(((a, b, bus), cycle, outer, p[1] == q[1] == 'lane'))
    keep = [q for q in every if not q[1]] or every or [((lo, hi, 0), False, False, False)]
    for q in [q for q in keep if q[2]]:                     # more strips than lanes: between a cycle lane and the kerb cars are parked
        if len(keep) > nf + nb:
            keep.remove(q)
    if nb and len(keep) > nf + nb:                          # and between two white lines in the middle nobody drives
        keep = [q for q in keep if not (q[3] and q[0][0] < 0 < q[0][1] and q[0][1] - q[0][0] < 3.2)] or keep
    cells = [q[0] for q in keep]
    if not nb:
        against = [cells[0]] if len(cells) > 1 and cells[0][2] < 0 else []
        along = cells[len(against):]
    else:
        # the directions part at a white line, on the way's own line or where the lane counts put it: the place that gets the arrows and counts right
        wide = max(cells, key=lambda q: q[1] - q[0])
        wd = wide[1] - wide[0]
        cand = [(m[0], 0. if m[1] == 'centre' else .25) for m in marks if m[1] in ('centre', 'lane') and abs(m[0]) < 6.5] + [(0., .5)]
        cand += [(wide[0] + wd * k, .9) for k in (nb / (nf + nb), .43, .57)]
        cand += [((p[0] + q[0]) / 2, .1) for p, q in zip(edge, edge[1:]) if p[1] == q[1] and p[1][:5] == 'strip']

        def price(t, start):
            cost, na, nl = start + .3 * abs(t), 0, 0
            for a, b, bus in cells:
                if a + .3 < t < b - .3:
                    cost += 4 * (min(t - a, b - t) < min(STRIP, .43 * (b - a)) - .01) + 4 * (len(cells) > 1 and b - a < 4.4)
                    na, nl = na + 1, nl + 1
                elif (a + b) / 2 < t:
                    na += 1
                else:
                    nl += 1
                cost += 3 * bool(bus and (bus > 0) != ((a + b) / 2 > t))
            return cost + sure * (abs(na - nb) + abs(nl - nf)) + 3 * (not na or not nl) + 4 * sum((u > t) != (d > 0) for u, d in arrows)
        cut = min(cand, key=lambda q: price(*q))[0]
        parts = []
        for a, b, bus in cells:
            parts += [(a, cut, min(bus, 0)), (cut, b, max(bus, 0))] if a + .8 < cut < b - .8 else [(a, b, bus)]
        against, along = [q for q in parts if (q[0] + q[1]) / 2 < cut], [q for q in parts if (q[0] + q[1]) / 2 > cut]
        size = lambda q: q[1] - q[0]
        if not against:
            against = [max((q[0] for q in every if sum(q[0][:2]) / 2 < cut), key=size, default=(lo, max(cut, lo + 1.6), 0))]
        if not along:
            along = [max((q[0] for q in every if sum(q[0][:2]) / 2 > cut), key=size, default=(min(cut, hi - 1.6), hi, 0))]
    for side, n in ((against, nb), (along, nf)):            # more lanes than lines: the widest strip holds the rest, if it has the room
        q = max((q for q in side if not q[2]), key=lambda q: q[1] - q[0], default=None)
        if q and len(side) < n:
            k = max(1, min(n - len(side) + 1, int((q[1] - q[0]) / LANE)))
            side.remove(q)
            side += [(q[0] + (q[1] - q[0]) * i / k, q[0] + (q[1] - q[0]) * (i + 1) / k, 0) for i in range(k)]
    return sorted(against, reverse=True), sorted(along)


def place(q, side, two):
    """where one drives in a lane (from, to, bus lane) on that side of the middle"""
    a, b, bus = q
    if two and not bus and b - a > WIDE:
        off = 2.
    elif two and b - a < 1.95:                              # a narrow lane: past each other, as near to the kerb as it goes
        off = max(b - a - .95, .3)
    else:
        return (a + b) / 2
    return a + off if side > 0 else b - off


def of(rec):
    """Section of a way of roads.json"""
    return Section(rec['pts'], rec['width'], rec.get('e'))


# w19 (finds 37): Rue de la Grotte, the yard before the arch. The kerb leaves the street in a curve to the house wall, west of the motorbikes; the survey had it
# straight on for 5 m, across their bays. {way: [(from, to) in dm, stations in place of those]}
BY_EYE = {5119123: [(815, 870), [815, 240, 206, 220, 192, 830, 430, 202, 170, 208, 844, 600, 200, 110, 214, 848, 680, 200, 40, 214, 870, 640, 200, 60, 226]]}


def surveyed(way_id, length):
    """the survey's stations of a way, or None (not surveyed, or its geometry has changed since)"""
    e = survey()['ways'].get(str(way_id))
    if e and way_id in BY_EYE:
        (a, b), new = BY_EYE[way_id]
        k = [i for i in range(0, len(e), 5) if a <= e[i] <= b]
        e = e[:k[0]] + new + e[k[-1] + 5:]
    return e if e and abs(e[-5] / 10 - length) < .6 else None


# (w20) The islands of the roundabouts, one by one off the photo (roundabouts.json). Station by station the kerb round them had gaps and lay up to 1.2 m from the
# island, with asphalt in the lawn and lawn on the asphalt: now the road ends at the island's circle, and build.js draws the kerb in one piece.
MOTO_ROWS = os.path.join(os.path.dirname(SURVEY), '..', 'traffic', 'data', 'moto_rows.json')
ROUND = os.path.join(os.path.dirname(SURVEY), 'roundabouts.json')
_round = None


def roundabouts():
    global _round
    if _round is None:
        _round = json.load(open(ROUND, encoding='utf-8'))['islands']
    return _round


def island_shapes(q):
    """the islands of one roundabout, to the outer edge of their kerbs"""
    if 'outlines' in q:
        return [orient(Polygon(o).buffer(-.35, 8).buffer(.35, 8).simplify(.02)) for o in q['outlines']]
    return [orient(Point(q['at']).buffer(q['r'], max(8, round(q['r'] * 2.6))))]      # (a corner every 0.6 m)


def kerb_rings():
    """render.json `rings`: the kerb of each island of a roundabout in one piece, [x, z, x, z ...]; in it lies what the ground cover has there. And of the planted islands in a square (`isles`)"""
    return [[round(float(v), 3) for p in s.exterior.coords[:-1] for v in p] for s in [s for q in roundabouts() if 'ways' in q and not {'paint', 'paved', 'model'} & set(q) for s in island_shapes(q)] + isles()]


def isles():
    """planted islands in a square, no roundabouts, to the outer edge of their kerbs (roundabouts.json `isles`)"""
    return [orient(Polygon(q['p'])) for q in json.load(open(ROUND, encoding='utf-8'))['isles']]


def domes():
    """the low domes of the small roundabouts, which have no island (roundabouts.json `domes`)"""
    return json.load(open(ROUND, encoding='utf-8'))['domes']


def round_island(way_id, pts, width, e):
    """the stations of a way; round an island its edge there is the island's outline, without a kerb of its own"""
    q = next((q for q in roundabouts() if way_id in q.get('ways', ())), None)
    if not q or not e:
        return e
    # (the asphalt runs 5 cm in under the kerb)
    isle = union_all(island_shapes(q) + ([Polygon(q['asphalt'])] if 'asphalt' in q else [])).buffer(-.05)
    sec, (cx, cz), out = Section(pts, width, e), q['at'], []
    d = np.diff(sec.p, axis=0)
    square = np.c_[-d[:, 1], d[:, 0]] / np.hypot(*d.T)[:, None]                       # (to the right of every piece of the line)
    for s in np.unique(np.round(np.r_[np.arange(0, sec.L, 1.), sec.cum, sec.s[sec.s < sec.L], sec.L], 1)):
        # across as src/world/roads/build.js draws it: square to the piece, at a bend along the mitre and longer by as much
        i, b = min(int(np.searchsorted(sec.cum, s + .06, 'right')) - 1, len(square) - 1), int(np.argmin(np.abs(sec.cum - s)))
        u, longer = square[max(i, 0)], 1
        if 0 < b < len(square) and abs(sec.cum[b] - s) < .06 and np.hypot(*(square[b - 1] + square[b])) > 1e-6:
            u = (square[b - 1] + square[b]) / np.hypot(*(square[b - 1] + square[b]))
            longer = 1 / max(.45, float(u @ square[b]))
        (x, z), v = sec.point(s, 0), list(sec.at(s))
        k = 1 if (cx - x) * u[0] + (cz - z) * u[1] > 0 else 0                          # the island lies to the right, to the left
        ux, uz = u if k else -u
        hit = LineString([(x, z), (x + 40 * ux, z + 40 * uz)]).intersection(isle)
        v[k], v[k + 2] = Point(x, z).distance(isle if hit.is_empty else hit) / longer, 0
        out += [round(s * 10)] + [round(100 * float(a)) for a in v]
    return out


def past_isles(pts, width, e):
    """the stations of a way; a pavement (or the roadway) that would run into a planted island in a square ends at its kerb"""
    near = [q for q in isles() if len(pts) > 1 and LineString(pts).distance(q) < 9]
    if not near or not e:
        return e
    isle, sec, line, out = union_all(near), Section(pts, width, e), LineString(pts), []
    by = [s for s in np.arange(0, sec.L, 1.) if line.interpolate(s).distance(isle) < 9]
    for s in np.unique(np.round(np.r_[sec.s, by], 1)):
        v = list(sec.at(s))
        for k, side in ((0, -1), (1, 1)):
            a, b = sec.point(s, 0), sec.point(s, side * (v[k] + max(v[k + 2], 0) + .05))
            hit = LineString([a, b]).intersection(isle)
            if not hit.is_empty:
                d = Point(a).distance(hit)
                v[k], v[k + 2] = min(v[k], d), max(d - v[k], 0)
        out += [round(s * 10)] + [round(100 * float(q)) for q in v]
    return out


def widths(ways, report):
    """kerb to kerb: the median of the survey becomes the way's width, its stations go along as w['e']"""
    n = collections.Counter()
    paths, shifts = survey().get('paths', {}), {}
    for w in ways:
        if str(w['osm']['id']) in paths and w['kind'] not in ROADS:      # footpaths, stairs, cycle paths: one width, no kerbs of their own
            v = paths[str(w['osm']['id'])]
            w['width'], w['wsrc'] = v[0] if isinstance(v, list) else v, 'survey'
            shifts[w['osm']['id']] = v[1] / 100 if isinstance(v, list) and not w.get('laser') else 0.   # (laser: a flight on its measured line already)
            n['path'] += 1
            continue
        at = np.array([SURVEYED_AT.get(n, p) for n, p in zip(w['nodes'], zip(w['x'], w['z']))], float)      # (measured along the line as off_walls will move it)
        L = float(np.hypot(*np.diff(at, axis=0).T).sum()) if len(at) > 1 else 0
        e = surveyed(w['osm']['id'], L) if not w['hidden'] and not w['tunnel'] and not w['area'] else None
        e = round_island(w['osm']['id'], at, w['width'], e)
        e = past_isles(at, w['width'], e)
        if not e:
            continue
        a = np.asarray(e, float).reshape(-1, 5)
        s = np.linspace(0, a[-1, 0], 41)
        w['e'], w['width'], w['wsrc'] = e, round(float(np.median(np.interp(s, a[:, 0], a[:, 1]) + np.interp(s, a[:, 0], a[:, 2]))) / 100, 1), 'survey'
        n['bridge' if w['bridge'] else 'street'] += 1
    report['streetSurvey'] = dict(n)
    move_paths(ways, shifts, report)


END_NODE, END_AT, MOST = 8_600_000_000_000, 3.5, 1.3     # node ids of the points added here (9.6e12 is off_walls); m from a road's middle where one goes; m a point moves


def move_paths(ways, shifts, report):
    """Footpaths and stairs onto the middle between their measured edges: `shifts` {way: m to the right}. A node that several ways share
    goes where it suits all of them best; one on a road, a deck, a square or in a tunnel stays, and the path bends towards it over END_AT."""
    fixed = {n for w in ways if w['kind'] in ROADS or w['bridge'] or w['tunnel'] or w['hidden'] or w['area'] or w.get('survey') for n in w['nodes']}
    want, made = collections.defaultdict(list), 0
    for w in ways:
        d, m = shifts.get(w['osm']['id']), len(w['nodes'])
        if d is None or m < 2 or w['bridge'] or w['tunnel'] or w['hidden'] or w['area']:
            continue
        if d:                                              # a point of its own beside every fixed node, so that the rest can move
            at, x, z, ids = [], w['x'], w['z'], w['nodes']
            for k in range(m - 1):
                at.append((x[k], z[k], ids[k]))
                l = math.hypot(x[k + 1] - x[k], z[k + 1] - z[k])
                cuts = [END_AT] * (ids[k] in fixed) + [l - END_AT] * (ids[k + 1] in fixed)
                for c in cuts if l > (len(cuts) + 1) * END_AT else []:
                    made += 1
                    at.append((x[k] + (x[k + 1] - x[k]) * c / l, z[k] + (z[k + 1] - z[k]) * c / l, END_NODE + made))
            at.append((x[-1], z[-1], ids[-1]))
            w['x'], w['z'], w['nodes'] = [q[0] for q in at], [q[1] for q in at], [q[2] for q in at]
        x, z = np.asarray(w['x'], float), np.asarray(w['z'], float)
        for k, node in enumerate(w['nodes']):
            for a, b in ((k - 1, k), (k, k + 1)):
                if a >= 0 and b < len(x) and (l := math.hypot(x[b] - x[a], z[b] - z[a])) > 1e-6:
                    want[node].append((-(z[b] - z[a]) / l, (x[b] - x[a]) / l, d))
    moved = {}
    for node, q in want.items():
        if node in fixed or not any(d for *_, d in q):
            continue
        A = np.array(q)
        v = np.linalg.solve(A[:, :2].T @ A[:, :2] + .05 * np.eye(2), A[:, :2].T @ A[:, 2])
        moved[node] = v * min(1., MOST / (math.hypot(*v) or 1.))
    for w in ways:
        if any(n in moved for n in w['nodes']):
            w['x'] = [x + float(moved[n][0]) if n in moved else x for n, x in zip(w['nodes'], w['x'])]
            w['z'] = [z + float(moved[n][1]) if n in moved else z for n, z in zip(w['nodes'], w['z'])]
    report['pathsMoved'] = {'nodes': len(moved), 'pointsAdded': made}


BENDS = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'path_bends.json')
BEND_NODE = 8_700_000_000_000                             # ids of the points added there


def bend_paths(ways, report):
    """(w20t) Footpaths go beside the hedge the map draws them through (path_bends.json: the line there, off the laser of 2025). Points of the way
    go onto it, those of other paths with them; one on a road, a deck, a square or in a tunnel stays."""
    bends = {int(k): v for k, v in json.load(open(BENDS, encoding='utf-8'))['ways'].items()}
    fixed = {n for w in ways if w['kind'] in ROADS or w['bridge'] or w['tunnel'] or w['hidden'] or w['area'] for n in w['nodes']}
    made, moved = 0, {}
    for w in ways:
        if w['kind'] in ROADS or w['bridge'] or w['tunnel'] or w['hidden'] or w['area'] or w.get('laser'):
            continue
        for bend in bends.get(w['osm']['id'], []):
            line, new = LineString(list(zip(w['x'], w['z']))), LineString(bend)
            a, b = (line.project(Point(p)) for p in (bend[0], bend[-1]))
            if a > b:
                a, b, new = b, a, LineString(bend[::-1])
            s = np.r_[0, np.cumsum(np.hypot(np.diff(w['x']), np.diff(w['z'])))]
            on = [k for k in range(len(s)) if a < s[k] < b]
            rows = [(new.project(Point(p)), *p, None) for p in new.coords]
            for k in on:
                t = new.project(Point(w['x'][k], w['z'][k]))
                p = (w['x'][k], w['z'][k]) if w['nodes'][k] in fixed else new.interpolate(t).coords[0]
                rows = [r for r in rows if abs(r[0] - t) > .3 or r[3] is not None] + [(t, *p, w['nodes'][k])]
                if w['nodes'][k] not in fixed:
                    moved[w['nodes'][k]] = p
            rows.sort(key=lambda r: r[0])
            head, tail = [k for k in range(len(s)) if s[k] <= a], [k for k in range(len(s)) if s[k] >= b]
            ids = []
            for r in rows:
                made += r[3] is None
                ids.append(BEND_NODE + made if r[3] is None else r[3])
            w['x'] = np.array([*(w['x'][k] for k in head), *(r[1] for r in rows), *(w['x'][k] for k in tail)], float)
            w['z'] = np.array([*(w['z'][k] for k in head), *(r[2] for r in rows), *(w['z'][k] for k in tail)], float)
            w['nodes'] = [*(w['nodes'][k] for k in head), *ids, *(w['nodes'][k] for k in tail)]
    for w in ways:
        for k, n in enumerate(w['nodes']):
            if n in moved:
                w['x'][k], w['z'][k] = moved[n]
    report['pathsBent'] = {'ways': len(bends), 'pointsAdded': made, 'pointsMoved': len(moved)}


BEYOND, LEFT, ALONG = .08, .35, .7      # m a pavement reaches past a wall's face; m that are left of it, else none; cosine between wall and street at least


def at_walls(ways, report, walls=()):
    """(w19, finds 54, 58) A surveyed pavement ends at the face of a wall drawn along it: up to 0.6 m of it reached in under the wall and climbed on to the ground
    behind, grey wedges before the face. (`street-...`: found behind the pavement, it is their measure.)"""
    A, B = [], []
    for e in walls:
        if e.get('k') in ('portal', 'barrel') or e.get('nt') or e.get('g') or e.get('u') or str(e.get('id')).startswith('street-'):
            continue
        q = np.reshape(e['p'], (-1, 4))[:, :2]
        A.extend(q[:-1]); B.extend(q[1:])
    if not A:
        return
    A, B = np.array(A), np.array(B)
    tree, m = STRtree([LineString([a, b]) for a, b in zip(A, B)]), 0.
    for w in ways:
        e = w.get('e')
        if not e or w['bridge'] or w['tunnel'] or not any(v > 0 for k in (3, 4) for v in e[k::5]):
            continue
        c, a = Section(list(zip(w['x'], w['z'])), w['width'], e), np.asarray(e, float).reshape(-1, 5)
        rows = np.array([np.interp(q * 10, a[:, 0], a[:, k]) for q in c.stations(1.) for k in range(5)]).reshape(-1, 5)
        cut = np.zeros(len(rows), bool)
        for k, sd in ((3, -1), (4, 1)):
            for i, r in enumerate(rows):
                if r[k] <= 30:
                    continue
                kerb = r[1 if sd < 0 else 2] / 100
                P, Q = (np.array([float(v) for v in c.point(r[0] / 10, sd * t)]) for t in (kerb, kerb + r[k] / 100))
                d, room = (Q - P) / (r[k] / 100), None
                for n in tree.query(LineString([P, Q]), predicate='intersects'):
                    f = B[n] - A[n]
                    L, x = float(np.hypot(*f)), float(d[0] * f[1] - d[1] * f[0])
                    if L > .05 and abs(x) > ALONG * L:
                        t = float((A[n] - P)[0] * f[1] - (A[n] - P)[1] * f[0]) / x
                        room = t if room is None else min(room, t)
                if room is not None and r[k] / 100 - room > BEYOND:
                    r[k], cut[i], m = 100 * room if room > LEFT else 0, True, m + 1
        if cut.any():
            near = cut | np.r_[cut[1:], False] | np.r_[False, cut[:-1]]
            at = np.round(a[:, 0], 1)
            keep = [i for i in range(len(rows)) if near[i] or i in (0, len(rows) - 1) or np.abs(at - rows[i, 0]).min() < .06]
            w['e'] = [int(round(float(v))) for r in rows[keep] for v in r]
    report['pavementsEndedAtWalls'] = m


# sidewalks that stay where they are mapped: beside a stair opening of the metro (Vigie) and under houses, where a wall or a passage leaves no other place
STAY = {1368677924, 1394931032, 1394931033,   # (round a metro door and its totem, w19)
        1330192753, 45779956, 1394931027, 1358521172, 1364601681, 916821910, 1358627124, 1358627125}


def joined(runs, gap=3.):
    """stretches [from, to] that overlap or lie less than `gap` m apart, as one"""
    out = []
    for a, b in sorted(runs):
        if out and a - out[-1][1] < gap:
            out[-1][1] = max(out[-1][1], b)
        else:
            out.append([a, b])
    return out


def on_strips(ways):
    """[(way, [[from, to] m, ...]), ...]: where a mapped sidewalk runs on a walking strip painted on the roadway (`foot`)"""
    strips = [LineString(np.reshape(q, (-1, 2))).buffer(2.4 * side, single_sided=True) for _, side, q, *_ in survey().get('foot', [])]      # (right of the line: positive, z points down)
    tree, out = STRtree(strips), []
    for w in ways:
        if w['tags'].get('footway') != 'sidewalk' or w['tunnel'] or w['bridge'] or len(w['x']) < 2:
            continue
        line = LineString(list(zip(w['x'], w['z'])))
        near = [strips[i] for i in tree.query(line, predicate='intersects')]
        if near:
            at = np.arange(0, line.length + .01, .5)
            on = [any(g.contains(line.interpolate(s)) for g in near) for s in at]
            runs = [r for r in joined([[float(s), min(float(s) + .5, line.length)] for s, k in zip(at, on) if k], 1.) if r[1] - r[0] > 2]
            if runs:
                out.append((w, [[round(a, 1), round(b, 1)] for a, b in runs]))
    return out


def fit_sidewalks(ways, report, walls=(), houses=()):
    """Sidewalks are mapped by eye, often a metre or two off, some of them on the road. Their points move across the street onto the
    pavement as surveyed; where it steps aside for a bus bay or parked cars they get points of their own (node ids 8e12 + n). None
    moves against a wall or a house as drawn (public/data/walls, buildings): there it goes past in front of it, or stays where it is mapped.
    The walls beside the streets themselves (`street-...`) do not count: they stand behind the pavement, and give way to a sidewalk that
    is not on one. If both gave way to the other, wall and sidewalk would change places at every rebuild.
    `held` (w20): node ids of a way that lie where they are by hand, and the way between two of them."""
    faces = [LineString(np.reshape(e['p'], (-1, 4))[:, :2]) for e in walls if e.get('k') not in ('portal', 'barrel') and len(e['p']) > 7
             and not str(e.get('id')).startswith('street-')]
    face_tree, house_tree = STRtree(faces), STRtree(list(houses))
    HOUSE = .6                                                  # m a rider needs from the middle of the path to a house
    free = lambda q, room: not len(face_tree.query(Point(*q), predicate='dwithin', distance=room)) and not len(house_tree.query(Point(*q), predicate='dwithin', distance=HOUSE))
    blocked = lambda q, room: len(face_tree.query(q, predicate='dwithin', distance=room)) or len(house_tree.query(q, predicate='dwithin', distance=HOUSE - .1))
    sec = [(w, Section(list(zip(w['x'], w['z'])), w['width'], w['e'])) for w in ways if w.get('e') and not w['bridge']]
    tree = STRtree([LineString(c.p) for _, c in sec])
    fixed = {n for w in ways if w['tunnel'] or not w['hidden'] and (w['bridge'] or w['area'] or w['kind'] in ROADS or w['kind'] == 'steps') for n in w['nodes']}
    fixed |= {n for w in ways for n in w.get('held', ())}
    parked = collections.defaultdict(list)                      # bays painted across the kerb (`astride`): people walk in what is left behind the cars, {way: [(side, from m, to m, m from the street's line to the back of the bays)]}
    for w, c in sec:
        for way, sd, a, b in survey().get('astride', []):
            if way != w['osm']['id']:
                continue
            at = [(*c.locate(x, z), c.reach(x, z, h, L, W)) for y, _, L, W, *q in survey().get('stalls', []) if y == way for x, z, h in zip(q[::3], q[1::3], q[2::3])]
            back = [abs(t) + r for s, t, r in at if a / 10 <= s <= b / 10 and t * sd > 0]
            if back:
                parked[way].append((sd, a / 10 - 3, b / 10 + 3, max(back)))
    motos = collections.defaultdict(list)                       # motorbikes on the pavement (`beside`): people walk past them on the side with more room, {way: [(side, from m, to m, m from the street's line to their front, to their back)]}
    if survey().get('beside'):
        with open(MOTO_ROWS, encoding='utf-8') as f:
            stand = [(x, z) for r in json.load(f)['rows'] for x, z in zip(r[3::3], r[4::3])]
        for w, c in sec:
            for way, sd, a, b in survey()['beside']:
                if way != w['osm']['id']:
                    continue
                at = [abs(t) for s, t in (c.locate(x, z) for x, z in stand) if a / 10 <= s <= b / 10 and 0 < t * sd < 12]
                if at:
                    motos[way].append((sd, a / 10, b / 10, min(at) - 1, max(at) + 1))

    at_bays = [Point(x, z) for _, _, _, _, *q in survey().get('stalls', []) for x, z in zip(q[::3], q[1::3])]      # beside parked cars every hand's breadth counts: the line keeps to its place there
    bay_tree = STRtree(at_bays)
    by_bay = lambda q: bool(len(bay_tree.query(q, predicate='dwithin', distance=3.6)))

    strips = collections.defaultdict(list)                      # walking strips painted on the roadway (`foot`), mapped as a sidewalk: that is the place, {way: [line]}
    for way, _, q, *_ in survey().get('foot', []):
        strips[way].append(LineString(np.reshape(q, (-1, 2))))

    def target(x, z, tx, tz, half):
        """the same place on the pavement beside it, or None"""
        best = None
        for i in tree.query(Point(x, z), predicate='dwithin', distance=16):
            c = sec[i][1]
            s, t = c.locate(x, z)
            if s < .05 or s > c.L - .05:
                continue
            sd = 1 if t > 0 else -1
            a, b = c.point(max(s - 1, 0), 0), c.point(min(s + 1, c.L), 0)
            dx, dz = b[0] - a[0], b[1] - a[1]
            n = math.hypot(dx, dz) or 1
            if abs(dx * tx + dz * tz) / n < .8:
                continue
            k, p = float(c.kerb(s, sd)), float(c.pavement(s, sd))
            off = abs(t) - k                                    # m behind the kerb
            if strips.get(sec[i][0]['osm']['id']) and off < 3:
                x0, z0 = c.point(s, 0)
                x1, z1 = c.point(s, sd * k)
                hit = [d for d in (LineString([(x0, z0), (x1, z1)]).intersection(g) for g in strips[sec[i][0]['osm']['id']]) if not d.is_empty]
                if hit and (p < .8 or k - hit[0].centroid.distance(Point(x0, z0)) > .8):      # the middle between the yellow line and the kerb (a line right at the kerb of a pavement is no strip)
                    m = (hit[0].centroid.distance(Point(x0, z0)) + k) / 2
                    if best is None or abs(abs(t) - m) < best[0]:
                        best = (abs(abs(t) - m), *(float(v) for v in c.point(s, sd * m)), 1.2)
                    continue
            if off < -3.2 or off > max(p, 1.5) + 1.2 or abs(t) < .4:
                continue
            cars = next((o - k for q, a_, b_, o in parked.get(sec[i][0]['osm']['id'], ()) if q == sd and a_ < s < b_), 0.) if p else 0.
            for q, a_, b_, lo, hi in motos.get(sec[i][0]['osm']['id'], ()):
                if q == sd and a_ < s < b_:
                    if lo - k > max(.8, k + p - hi):
                        p = lo - k
                    else:
                        cars, p = hi - k, max(p, hi - k + 1.2)
            p = max(p - cars, 1.2) if cars else p               # (what the cars leave of it; behind a strip of bays people walk on, whatever the survey has there)
            m = min(1., p / 2) if p else .8
            by = max(m, min(.66, p - .28)) if p and not cars and by_bay(Point(x, z)) else m      # beside parked cars: as far from them as a narrow pavement allows
            new = cars + min(max(off - cars, by), max(p - m, by)) if p else max(off, m)
            at = lambda d: tuple(float(v) for v in c.point(s, sd * (k + d)))
            if not free(at(new), half + .1):                    # a wall stands there: the nearest place on the pavement in front of it
                new = next((d for d in sorted(cars + np.arange(m, max(p - m, m) + .01, .1), key=lambda d: abs(d - new)) if free(at(d), half + .1)), None)
                if new is None:
                    continue
            if best is None or abs(off - new) < best[0]:
                best = (abs(off - new), *at(new), p)
        return best

    def line(w, moved, far, stuck):
        """[(node id or None, x, z), ...] along the sidewalk w on its pavement, and the width that fits there. `stuck`: node ids and
        (way id, m) that stay where they are mapped; `moved`: where the nodes went"""
        xs, zs = np.asarray(w['x'], float), np.asarray(w['z'], float)
        cum = np.r_[0, np.cumsum(np.hypot(np.diff(xs), np.diff(zs)))]
        if cum[-1] < 1:
            return None
        S = np.unique(np.r_[cum, np.arange(0, cum[-1], 2.5)])
        X, Z = np.interp(S, cum, xs), np.interp(S, cum, zs)
        held = [(cum[i], cum[i + 1]) for i, (m, n) in enumerate(zip(w['nodes'], w['nodes'][1:])) if {m, n} <= set(w.get('held', ()))]
        out, room = [], []
        for k, s in enumerate(S):
            tx, tz = np.interp(min(s + 1, cum[-1]), cum, xs) - np.interp(max(s - 1, 0), cum, xs), np.interp(min(s + 1, cum[-1]), cum, zs) - np.interp(max(s - 1, 0), cum, zs)
            n = math.hypot(tx, tz) or 1
            node = np.flatnonzero(np.abs(cum - s) < 1e-6)
            nid = w['nodes'][int(node[0])] if len(node) else None
            key = nid if nid is not None else (w['osm']['id'], round(float(s), 1))
            if nid in moved:
                x, z = moved[nid]
            elif nid in fixed or key in stuck or any(a < s < b for a, b in held):
                x, z = X[k], Z[k]
            else:
                q = target(X[k], Z[k], tx / n, tz / n, w['width'] / 2)
                x, z = (q[1], q[2]) if q and q[0] > .1 else (X[k], Z[k])
                room.append(q[3] if q else 0)
                far[min(6, int(math.hypot(x - X[k], z - Z[k]) * 2))] += 1
                if nid is not None:
                    moved[nid] = (x, z)
            out.append((nid, float(x), float(z), key, float(math.hypot(x - X[k], z - Z[k]))))
        # no wider than the pavement it lies on
        fits = round(float(np.clip(np.percentile([r for r in room if r > .6], 10), 1., 2.)), 1) if room and np.mean(np.array(room) > .6) > .6 else None
        # the mapped nodes, and of the new points only those the line needs (15 cm)
        keep = [k for k, q in enumerate(out) if q[0] is not None]
        stack = list(zip(keep[:-1], keep[1:]))
        while stack:
            a, b = stack.pop()
            ax, az, bx, bz = *out[a][1:3], *out[b][1:3]
            l = math.hypot(bx - ax, bz - az) or 1e-9
            d = [(abs((out[k][1] - ax) * (bz - az) - (out[k][2] - az) * (bx - ax)) / l, k) for k in range(a + 1, b)]
            if d and max(d)[0] > (.05 if by_bay(LineString([(ax, az), (bx, bz)])) else .15):
                k = max(d)[1]
                keep.append(k)
                stack += [(a, k), (k, b)]
        return [out[k] for k in sorted(keep)], fits

    walks = [w for w in ways if not (w['osm']['id'] in STAY or w.get('laser') or w['hidden'] or w['bridge'] or w['tunnel'] or w['area']) and w['tags'].get('footway') == 'sidewalk']      # (laser: set by hand for good, STAYS in build_roads.py)
    stuck = set()
    for _ in range(6):
        moved, far = {}, collections.Counter()
        plan = [(w, line(w, moved, far, stuck)) for w in walks]
        # a stretch that now runs against a wall between two of its points: they stay where they are mapped
        hit = {key for w, q in plan if q for a, b in zip(q[0], q[0][1:])
               if blocked(LineString([a[1:3], b[1:3]]), (q[1] or w['width']) / 2 - .02)
               for (_, _, _, key, d) in (a, b) if d > .05} - stuck
        if not hit:
            break
        stuck |= hit
    # neighbouring places moved by different amounts, some past each other: the line people follow gets no teeth from that. Its bends are
    # rounded, at most 0.6 m from where the points came to lie, behind the kerbs and off the walls; ways that meet stay joined
    used, joint = collections.Counter(n for w in ways for n in set(w['nodes'])), {}

    def behind_kerbs(x, z):
        at_bay = by_bay(Point(x, z))
        for i in tree.query(Point(x, z), predicate='dwithin', distance=14):
            c = sec[i][1]
            s, t = c.locate(x, z)
            sd = 1 if t > 0 else -1
            if .05 < s < c.L - .05 and abs(t) < float(c.kerb(s, sd)) + (min(.65, float(c.pavement(s, sd)) / 2) if at_bay and c.pavement(s, sd) > .7 else .35):
                return False
        return True

    for w, q in plan:
        if not q:
            continue
        pts, room = [v if v[0] is None else joint.setdefault(v[0], v) for v in ([*v[:3], v[1], v[2]] for v in q[0])], (q[1] or w['width']) / 2 - .02
        for _ in range(12):
            still, k = True, 1
            while k < len(pts) - 1:
                a, b, c = pts[k - 1:k + 2]
                ux, uz, vx, vz = b[1] - a[1], b[2] - a[2], c[1] - b[1], c[2] - b[2]
                u, v = math.hypot(ux, uz) or 1e-9, math.hypot(vx, vz) or 1e-9
                turn = math.degrees(math.acos(max(-1., min(1., (ux * vx + uz * vz) / u / v))))
                if b[0] not in fixed and turn > 25:
                    if used[b[0]] < 2 and (turn > 95 or min(u, v) < .5) and not blocked(LineString([a[1:3], c[1:3]]), room):
                        pts.pop(k)
                        moved.pop(b[0], None)
                        still = False
                        continue
                    fu, fv = min(1, 2 / u) / 4, min(1, 2 / v) / 4
                    x, z = b[1] - ux * fu + vx * fv, b[2] - uz * fu + vz * fv
                    if math.hypot(x - b[3], z - b[4]) < .6 and behind_kerbs(x, z) and not blocked(LineString([a[1:3], (x, z), c[1:3]]), room):
                        b[1:3] = x, z
                        if b[0] is not None:
                            moved[b[0]] = (x, z)
                        still = False
                k += 1
            if still:
                break
        q[0][:] = pts
    made = 0
    for w, q in plan:
        if not q:
            continue
        if q[1]:
            w['width'], w['wsrc'] = q[1], 'survey'
        w['x'], w['z'], w['nodes'] = [], [], []
        for nid, x, z, *_ in q[0]:
            if nid is None:
                made += 1
                nid = 8_000_000_000_000 + made
            w['x'].append(x), w['z'].append(z), w['nodes'].append(nid)
    # everything else that hangs on a moved node (crossings, paths) follows it
    for w in ways:
        if any(n in moved for n in w['nodes']):
            w['x'] = [moved[n][0] if n in moved else x for n, x in zip(w['nodes'], w['x'])]
            w['z'] = [moved[n][1] if n in moved else z for n, z in zip(w['nodes'], w['z'])]
    report['sidewalkFit'] = {'nodesMoved': len(moved), 'pointsAdded': made, 'keptOffWalls': len(stuck), 'halfMetres': {str(k): v for k, v in sorted(far.items())}}


PATHS = {'footway', 'path', 'cycleway'}
ASIDE = 1.0      # m: at most this far a path moves off a wall


# Nodes mapped beside their place: the stair from Place de l'Europe up through the retaining wall lies 1.5 m west in the survey (w19)
SURVEYED_AT = {3461418965: (-265.42, -765.72), 1420431819: (-267.62, -777.62)}


LANES = ('pedestrian', 'service')        # streets for people on foot and driveways
HOUSE_CLEAR, HOUSE_IN = .65, .6      # m: a path's line keeps this far from a house; a way that leads deeper into one goes through it
HOUSE_CUT = 1.0      # m: unless it only cuts a corner, no deeper than this, and both its ends lie outside


def passage(w):
    """Does a way lead through or under a house on the map?"""
    t = w['osm'].get('tags') or {}
    return t.get('tunnel') == 'building_passage' or t.get('covered') not in (None, 'no')


def off_walls(ways, report, walls=(), houses=()):
    """(w19) A path that runs along a wall and was drawn a little too close to it, or partly under it, moves aside: the wall stands on its
    step as surveyed, the path keeps to its own side. Points between its nodes are added where it needs them (ids 9.6e12 + n); nodes it
    shares with a street, a stair, a bridge or a square stay, and so do its ends where it meets others.
    The same beside a house: maps are up to half a metre off, the houses are measured, and a path that ran along a front or through a corner
    of it stopped whoever kept to its line. A way that leads further than HOUSE_IN into a house is a passage and stays, but for one that cuts a corner (HOUSE_CUT)."""
    lines = [LineString(np.reshape(e['p'], (-1, 4))[:, :2]) for e in walls if e.get('k') not in ('portal', 'barrel') and len(e['p']) > 7 and not e.get('nt')]
    if not lines:
        return
    houses = [g for h in houses for g in getattr(h, 'geoms', [h]) if g.area > 1]
    tree, house_tree = STRtree(lines), STRtree(houses)
    plain = lambda w: (w['kind'] in PATHS or w['kind'] in LANES and not w.get('survey')) and not (w['tunnel'] or w['bridge'] or w['area'] or w['hidden'] or w.get('laser'))   # (laser: a flight on its measured line)
    used = collections.Counter(n for w in ways for n in set(w['nodes']))
    fixed = {n for w in ways if not plain(w) for n in w['nodes']} | {n for w in ways for n in (w['nodes'][0], w['nodes'][-1]) if used[n] > 1}
    fixed |= {n for w in ways for n in w['nodes'] if 9_200_000_000_000 <= n < 9_300_000_000_000}      # (placed by hand: build_roads.RESHAPE)
    moved, made, most = dict(SURVEYED_AT), 0, 0.0
    for w in filter(plain, ways):
        P = np.stack([w['x'], w['z']], 1).astype(float)
        cum = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
        room, clear = w['width'] / 2 + .1, min(w['width'] / 2 + .1, HOUSE_CLEAR)
        way = LineString(P)
        into = lambda i: HOUSE_CUT if not any(houses[i].dwithin(Point(P[k]), .1) for k in (0, -1)) else HOUSE_IN
        near = [] if passage(w) else [i for i in house_tree.query(way, predicate='dwithin', distance=clear) if way.distance(houses[i].buffer(-into(i))) > .01]
        aside = max([ASIDE] + [HOUSE_CUT + clear for i in near if way.distance(houses[i].buffer(-HOUSE_IN)) <= .01])
        lane = w['kind'] in LANES                               # (only clear of the houses)
        if cum[-1] < 3 or not near and (lane or not len(tree.query(way, predicate='dwithin', distance=room))):
            continue
        S = np.unique(np.r_[cum, np.arange(0, cum[-1], 1.)])
        Q = np.stack([np.interp(S, cum, P[:, 0]), np.interp(S, cum, P[:, 1])], 1)
        T = np.gradient(Q, S, axis=0)
        T /= np.hypot(*T.T)[:, None] + 1e-9
        N = np.stack([-T[:, 1], T[:, 0]], 1)
        lo, hi = np.full(len(S), -aside), np.full(len(S), aside)   # how far each point may move along N; push: how far it has to
        push = np.zeros(len(S))
        for k, q in enumerate(Q):
            for i in tree.query(Point(q), predicate='dwithin', distance=room + aside):
                L = lines[i]
                m = L.project(Point(q))
                a, c, b = (np.array(L.interpolate(v).coords[0]) for v in (max(m - .5, 0), m, min(m + .5, L.length)))
                d = float(np.hypot(*(q - c)))
                if d < .05 or abs((b - a) @ N[k]) > .5 * np.hypot(*(b - a)):
                    continue                                    # (it crosses the path: a stair through a wall)
                sd = 1. if (q - c) @ N[k] > 0 else -1.
                if sd > 0:
                    lo[k] = max(lo[k], min(room - d, 0.) if lane else room - d)     # (a lane does not move for a wall, but no closer to it either)
                else:
                    hi[k] = min(hi[k], max(d - room, 0.) if lane else d - room)
            for i in near:
                p = Point(q)
                d = houses[i].exterior.distance(p)
                if d > clear + aside:
                    continue
                c = np.array(houses[i].exterior.interpolate(houses[i].exterior.project(p)).coords[0])
                away = c - q if houses[i].contains(p) else q - c
                if d < .02 or abs(away @ N[k]) < .7 * d:
                    continue                                    # (its corner lies ahead: the points beside it move)
                need = (d + clear if houses[i].contains(p) else clear - d) * (1. if away @ N[k] > 0 else -1.)
                if away @ N[k] > 0:
                    lo[k] = max(lo[k], need)
                else:
                    hi[k] = min(hi[k], need)
        tight = lo > hi
        lo[tight] = hi[tight] = np.clip((lo + hi)[tight] / 2, -aside, aside)   # between two that leave less room: midway
        push = np.where(lo > 0, lo, np.where(hi < 0, hi, 0.))
        if not np.abs(push).max() > .03:
            continue
        # the same way for a few metres, and eased in
        wide = np.array([(v := push[(S > s - 2) & (S < s + 2)])[np.abs(v).argmax()] for s in S])
        ease = np.array([wide[(S > s - 1.6) & (S < s + 1.6)].mean() for s in S])
        push = np.where(np.abs(ease) > np.abs(push), ease, push)
        push = np.clip(push, lo, hi)
        ids = [w['nodes'][int(np.abs(cum - s).argmin())] if np.abs(cum - s).min() < 1e-6 else None for s in S]
        for k, n in enumerate(ids):
            if n is not None and (n in fixed or n in moved):
                push[k] = 0.
                Q[k] = moved.get(n, tuple(Q[k]))
        R = Q + N * push[:, None]
        for k in np.flatnonzero(np.abs(push) > .03):
            if len(house_tree.query(Point(R[k]), predicate='dwithin', distance=.6)) and not len(house_tree.query(Point(Q[k]), predicate='dwithin', distance=.6)):
                R[k] = Q[k]
        keep = [k for k, n in enumerate(ids) if n is not None]
        stack = list(zip(keep[:-1], keep[1:]))
        while stack:                                            # of the new points only those the line needs (5 cm)
            a, b = stack.pop()
            if b - a < 2:
                continue
            u = R[b] - R[a]
            d = np.abs((R[a + 1:b, 0] - R[a, 0]) * u[1] - (R[a + 1:b, 1] - R[a, 1]) * u[0]) / (np.hypot(*u) + 1e-9)
            if d.max() > .05:
                k = a + 1 + int(d.argmax())
                keep.append(k)
                stack += [(a, k), (k, b)]
        xs, zs, nodes = [], [], []
        for k in sorted(keep):
            n = ids[k]
            if n is None:
                made += 1
                n = 9_600_000_000_000 + made
            elif abs(push[k]) > 1e-6:
                moved[n] = (float(R[k, 0]), float(R[k, 1]))
            xs.append(float(R[k, 0])), zs.append(float(R[k, 1])), nodes.append(n)
        w['x'], w['z'], w['nodes'] = xs, zs, nodes
        most = max(most, float(np.abs(push).max()))
    for w in ways:
        if any(n in moved for n in w['nodes']):
            w['x'] = [moved[n][0] if n in moved else x for n, x in zip(w['nodes'], w['x'])]
            w['z'] = [moved[n][1] if n in moved else z for n, z in zip(w['nodes'], w['z'])]
    report['offWalls'] = {'nodesMoved': len(moved), 'pointsAdded': made, 'most': round(most, 2)}


def landings(ways, report, walls=()):
    """(w19) A landing between two flights, a few metres long, keeps its place (its ends are the flights'): where a wall stands on its edge it is as wide as there
    is room, for the wall stands where the laser has it."""
    lines = [LineString(np.reshape(e['p'], (-1, 4))[:, :2]) for e in walls if e.get('k') not in ('portal', 'barrel') and len(e['p']) > 7 and not e.get('nt')]
    if not lines:
        return
    tree, n = STRtree(lines), 0
    for w in ways:
        line = LineString(list(zip(w['x'], w['z'])))
        if w['kind'] not in PATHS or w['steps'] or w['tunnel'] or w['bridge'] or w['area'] or line.length > 5 or w.get('wsrc') == 'survey':
            continue
        near = [d for i in tree.query(line, predicate='dwithin', distance=w['width'] / 2) if (d := lines[i].distance(line)) > .3]
        if near and 2 * min(near) < w['width'] - .1:
            w['width'], n = round(max(.8, 2 * min(near)), 1), n + 1
    report['landingsNarrowed'] = n


def jogs(P):
    """The zigzags of a line, points (i, j): two turns of more than 40 degrees the other way round, one or two pieces and less than 3 m apart."""
    d = np.diff(P, axis=0)
    a = np.arctan2(d[:, 1], d[:, 0])
    t = np.r_[0, (np.diff(a) + math.pi) % (2 * math.pi) - math.pi, 0]
    L = np.r_[0, np.cumsum(np.hypot(*d.T))]
    t[np.r_[False, np.hypot(*d.T) < .02] | np.r_[np.hypot(*d.T) < .02, False]] = 0        # (two points in one place have no direction)
    return [(i, j) for i in range(1, len(P) - 2) for j in range(i + 1, min(i + 3, len(P) - 1))
            if t[i] * t[j] < 0 and min(abs(t[i]), abs(t[j])) > math.radians(40) and L[j] - L[i] < 3]


def stop_at_walls(ways, report, walls=()):
    """(w19) A pavement ends at the foot of the wall that stands up from it. The width as measured went on a little past the face here and there (the wall was
    placed later, or stands on the kerb of a side street), and the pavement was draped up the wall on to the ground above: a row of spikes (Avenue de Cour at the
    Vallée de la Jeunesse, 60 places). A pavement on top of a wall keeps its outer edge: there it stands out over the street below."""
    walls = [e for e in walls if e.get('k') not in ('portal', 'barrel') and len(e['p']) > 7 and not e.get('nt')]
    if not walls:
        return
    lines = [LineString(np.reshape(e['p'], (-1, 4))[:, :2]) for e in walls]
    tree, cut = STRtree(lines), 0
    for w in ways:
        if not w.get('e') or w.get('bridge') or w.get('tunnel'):
            continue
        c = Section(list(zip(w['x'], w['z'])), w['width'], w['e'])
        q = np.arange(0, int(c.L * 10) + 1, 5)
        less = {}
        for side in (-1, 1):
            pave, kerb = c.pavement(q / 10, side), c.kerb(q / 10, side)
            for k in np.nonzero(pave > .3)[0]:
                a, b = (np.array(c.point(q[k] / 10, side * t), float) for t in (kerb[k] + .05, kerb[k] + pave[k]))
                span = LineString([a, b])
                for i in tree.query(span, predicate='intersects'):
                    x = span.intersection(lines[i]).representative_point()
                    p, m = np.reshape(walls[i]['p'], (-1, 4)), lines[i].project(x)
                    u, v = (np.array(lines[i].interpolate(t).coords[0]) for t in (max(m - .2, 0), min(m + .2, lines[i].length)))
                    low = ((a - u)[1] * (v - u)[0] - (a - u)[0] * (v - u)[1]) * walls[i]['s'] > 0
                    d = float(np.hypot(*(np.array(x.coords[0]) - a)))                 # (5 cm before the face: a point on it may get the height above)
                    if low and pave[k] - d > .15:
                        less[side, k] = min(less.get((side, k), 99.), d)
        if not less:
            continue
        rows = {int(w['e'][j]): list(w['e'][j:j + 5]) for j in range(0, len(w['e']), 5)}
        near = {k + j for _side, k in less for j in (-1, 0, 1) if 0 <= k + j < len(q)}
        have = np.array(sorted(rows))
        for k in near:
            s = int(q[k])
            if s in rows or not have[0] < s < have[-1]:
                continue
            lo, hi = rows[int(have[have < s].max())], rows[int(have[have > s].min())]
            f = (s - lo[0]) / (hi[0] - lo[0])
            rows[s] = [s] + [round(x + (y - x) * f) if min(x, y) >= 0 else x for x, y in zip(lo[1:], hi[1:])]
        for (side, k), d in less.items():
            for s in rows:
                if abs(s - q[k]) <= 2 and rows[s][4 if side > 0 else 3] > d * 100:
                    rows[s][4 if side > 0 else 3] = round(d * 100)
        cut += len(less) / 2
        w['e'] = [v for s in sorted(rows) for v in rows[s]]
    report['pavementStoppedAtWalls'] = round(cut)
    print(f'{cut:.0f} m of pavement end at the foot of a wall that stands on them')


def thin(ways, report, tol=3):
    """(w19) Stations that lie within `tol` cm on the line between their neighbours go: the steps before put in one every half metre, and the street's surface
    has a row of corners at each. Where a pavement begins or ends nothing is left out, and one stays every 12 m;
    no pavement gets more than 1 cm wider: it may end on a wall."""
    before = after = 0
    for w in ways:
        if not w.get('e'):
            continue
        a = np.asarray(w['e'], float).reshape(-1, 5)
        cls, keep = np.sign(a[:, 3:]), [0]
        for i in range(1, len(a) - 1):
            p, q = keep[-1], i + 1
            k = np.arange(p + 1, i + 1)
            f = ((a[k, 0] - a[p, 0]) / max(a[q, 0] - a[p, 0], 1e-9))[:, None]
            if (cls[p:q + 1] != cls[p]).any() or a[q, 0] - a[p, 0] > 120 or np.abs(d := a[p, 1:] + (a[q, 1:] - a[p, 1:]) * f - a[k, 1:]).max() > tol or (d[:, :2] + d[:, 2:]).max() > 1:
                keep.append(i)
        keep.append(len(a) - 1)
        before, after = before + len(a), after + len(keep)
        w['e'] = [int(v) for r in a[keep] for v in r]
    report['stations'] = [before, after]
    print(f'street sections: {after} of {before} stations say something')


def behind_teeth(ways, report):
    """(w19) A row of give-way teeth lies across the mouth of a side street, on asphalt. Where the kerbs of the two streets were joined in a point, up to 3 m too far
    out, or the pavement was measured straight on (Avenue de Cour, Chemin de Mornex, Avenue Marc-Dufour), teeth lay on it. Along the main street the mouth is open now:
    asphalt to the back of the pavement, no kerb; a kerb that only comes out over the end of a row stands right behind it."""
    sv, rows = survey(), []
    for q in [*sv['teeth'], *sv.get('yteeth', [])]:
        rows.append((LineString([q[1:3], q[3:5]]), 1))                                      # (the points of the teeth: to the left in (x, z) = -offset)
    for _, w, _, p, _, edges in sv['red']:
        line = LineString(np.reshape(p, (-1, 2)))
        for side, what, a, b in edges:
            if what in ('wt', 'yt', 'ys') and min(b, line.length) - max(a, 0) > .5:
                e = substring(line, max(a, 0), min(b, line.length)).offset_curve(side * (w / 2 + .1))
                if not e.is_empty and e.geom_type == 'LineString':
                    rows.append((e, -side))
    pts = []                                                                                # x, z of the base, x, z of the point, direction of the row
    for r, left in rows:
        for t in np.arange(0, r.length + .01, .4):
            a, b, p = (np.array(r.interpolate(v).coords[0]) for v in (max(t - .3, 0), min(t + .3, r.length), t))
            u = (b - a) / (np.hypot(*(b - a)) + 1e-9)
            pts.append((*p, *(p + left * .55 * np.array([u[1], -u[0]])), *u))
    rows_end = len(pts)
    for _, L, _, *p in sv.get('triangles', []):                                             # rows seen tooth by tooth; those up a ramp lie across their street
        pts += [(x, z, x + dx * L, z + dz * L, -dz, dx) for x, z, dx, dz in np.reshape(p, (-1, 4))]
    pts = np.array(pts)
    tree, n, moved, opened = STRtree([Point(p[:2]) for p in pts]), 0, set(), set()
    for w in ways:
        if not w.get('e') or w.get('bridge') or w.get('tunnel') or w['kind'] not in ROADS:
            continue
        c, a = Section(list(zip(w['x'], w['z'])), w['width'], w['e']), np.asarray(w['e'], float).reshape(-1, 5)
        need = []
        for i in tree.query(LineString(c.p), predicate='dwithin', distance=float(c.v[:, :2].max()) + 5):
            (s0, t0), (s, t) = c.locate(*pts[i, :2]), c.locate(*pts[i, 2:4])
            side = 1 if t > 0 else -1
            k, p, own = float(c.kerb(s, side)), float(c.pavement(s, side)), c.at(s)[3 if side > 0 else 2]
            if not (.02 < s < c.L - .02) or own == 0 or t * t0 <= 0 or not k + .15 < max(abs(t), abs(t0)) < k + min(max(p, .5), 3.5) + .6:
                continue
            (x0, z0), (x1, z1) = c.point(max(s - .5, 0), 0), c.point(min(s + .5, c.L), 0)
            along = abs((x1 - x0) * pts[i, 4] + (z1 - z0) * pts[i, 5]) / (math.hypot(x1 - x0, z1 - z0) + 1e-9)
            if along > .85 and p > .3 and abs(t0) < k + 1.2:
                need.append((s, side, k + p, True))
            elif abs(t) < k + 3.5 and .6 < along <= .85 or along <= .6 and i < rows_end and abs(t) < k + 3.5:
                need.append((s, side, max(abs(t), abs(t0)) + .08, False))
        # a mouth is 2 m wide at least: the end of a row that comes along the pavement is none (Place de l'Ours, a tree stands there)
        open_at = {side: np.array(sorted(s for s, sd, _, o in need if o and sd == side)) for side in (1, -1)}
        wide = lambda s, side: (lambda g: np.ptp(g[np.abs(g - s) < 3]) >= 1.2)(open_at[side])
        need = [q for q in need if not q[3] or wide(q[0], q[1])]
        if not need:
            continue
        q = sorted({*a[:, 0], *(float(v) for s, *_ in need for v in range(max(0, round(s * 10) - 10), min(int(a[-1, 0]), round(s * 10) + 10) + 1, 5))})
        out = np.array([[v, *(np.interp(v, a[:, 0], a[:, j]) for j in range(1, 5))] for v in q])
        for v in out:                                              # (a pavement ends where it ended: no width in between)
            i = min(int(np.searchsorted(a[:, 0], v[0], side='right')) - 1, len(a) - 2)
            for j in (3, 4):
                if min(a[i, j], a[i + 1, j]) <= 0:
                    v[j] = a[i, j] if v[0] < a[i + 1, 0] else a[i + 1, j]
        for s, side, far, open_ in need:
            j = 2 if side > 0 else 1
            for v in out:
                if abs(v[0] - s * 10) > 5:
                    continue
                d = far * 100 - v[j]
                v[j] += max(d, 0)
                if open_:
                    v[j + 2] = 0
                elif d > 0 and v[j + 2] > 0:
                    v[j + 2] = v[j + 2] - d if v[j + 2] - d > 50 else -1
            (opened if open_ else moved).add((w['osm']['id'], side, round(s)))
        w['e'] = [int(round(float(v))) for r in out for v in r]
        n += 1
    report['kerbsBehindTeeth'] = [len(opened), len(moved)]
    print(f'give-way teeth: {len(opened)} m of pavement opened, {len(moved)} m of kerb set back, on {n} streets')


def unjog(ways, report, walls=(), houses=()):
    """(w19) The steps above move the points of a path one at a time: on to its pavement, off a house, off a wall. Where one point moved and
    the next did not, the path made a zigzag. The points of such a place go, or slide on to the line between their neighbours, as long as
    the path stays within 0.7 m of where it was and comes no nearer to a wall or a house. Zigzags the map has (w['mapped']) stay."""
    lines = [LineString(np.reshape(e['p'], (-1, 4))[:, :2]) for e in walls if e.get('k') not in ('portal', 'barrel') and len(e['p']) > 7 and not e.get('nt')]
    houses = list(houses)
    wall_tree, house_tree = STRtree(lines), STRtree(houses)
    plain = lambda w: w['kind'] in PATHS | {'pedestrian'} and not (w['tunnel'] or w['bridge'] or w['area'] or w['hidden'] or w.get('laser'))
    # (a point is its number and its place: RESHAPE moves some for one of their ways only)
    at, of_node, points = {}, collections.defaultdict(list), {}
    for k, w in enumerate(ways):
        points[k] = N = [(n, round(float(x), 2), round(float(z), 2)) for n, x, z in zip(w['nodes'], w['x'], w['z'])]
        at.update({n: (float(x), float(z)) for n, x, z in zip(N, w['x'], w['z'])})
        for n in set(N):
            of_node[n].append(k)
    fixed = {n for k, w in enumerate(ways) if not plain(w) for n in points[k]}
    line = lambda nodes, pos: np.array([pos.get(n) or at[n] for n in nodes])
    before = after = 0
    for me, w in enumerate(ways):
        if not plain(w) or len(points[me]) < 4:
            continue
        real = LineString(np.stack(w['mapped'], 1)) if w.get('mapped') is not None and len(w['mapped'][0]) > 1 else None
        added = lambda P: [q for q in jogs(P) if real is None or max(real.distance(Point(P[k])) for k in range(q[0] - 1, q[1] + 2)) > .06]
        todo = added(line(points[me], {}))
        before += len(todo)
        stuck = set()
        for _ in range(60):
            N, best = points[me], None
            P = line(N, {})
            todo = [q for q in added(P) if (N[q[0]], N[q[1]]) not in stuck]
            if not todo:
                break
            i, j = todo[0]
            for change in ([i], [j], list(range(i, j + 1)), list(range(i, j)), list(range(i + 1, j + 1))):
                if any(N[k] in fixed or N.count(N[k]) > 1 for k in change):
                    continue
                a, b = P[change[0] - 1], P[change[-1] + 1]
                u = b - a
                f = [min(max(float((P[k] - a) @ u / (u @ u + 1e-9)), .02), .98) for k in change]
                pos = {N[k]: tuple(map(float, a + u * v)) for k, v in zip(change, f)}
                most = max(math.dist(pos[N[k]], P[k]) for k in change)
                if most > .7:
                    continue
                old, new = LineString(P[change[0] - 1:change[-1] + 2]), LineString([a, b])
                room = w['width'] / 2 + .1
                near = lambda tree, shapes, r: any(new.distance(shapes[k]) < min(old.distance(shapes[k]), r) - .03 or new.intersects(shapes[k]) and not old.intersects(shapes[k])
                                                   for k in tree.query(new, predicate='dwithin', distance=r))
                if near(wall_tree, lines, room) or near(house_tree, houses, .6):
                    continue
                touched = {v for n in pos for v in of_node[n]}
                left = sum(len(jogs(line(points[v], pos))) for v in touched)
                if left < sum(len(jogs(line(points[v], {}))) for v in touched) and (best is None or (left, most) < best[0]):
                    best = ((left, most), pos)
            if best is None:
                stuck.add((N[i], N[j]))
                continue
            at.update(best[1])
            gone = {n for n in best[1] if len(of_node[n]) == 1 and n not in (N[0], N[-1])}       # (on the line between their neighbours: needless)
            points[me] = [n for n in N if n not in gone]
        after += len(added(line(points[me], {})))
    for k, w in enumerate(ways):
        if plain(w):
            w['nodes'], w['x'], w['z'] = [n[0] for n in points[k]], [at[n][0] for n in points[k]], [at[n][1] for n in points[k]]
    report['jogs'] = {'made': before, 'left': after}


def corners(recs):
    """The rounded corners of the survey, [node, Qx, Qz, ux, uz, vx, vz, R], with the pavement behind the kerb where the arc begins and
    ends: + [pu, pv] in m (0: none; -1: open asphalt, no kerb there either). recs: ways of roads.json."""
    sec = [of(w) for w in recs if w.get('e')]
    tree = STRtree([LineString(c.p) for c in sec])

    def behind(x, z, dx, dz):
        best = None
        for i in tree.query(Point(x, z), predicate='dwithin', distance=14):
            c = sec[i]
            s, t = c.locate(x, z)
            a, b = c.point(max(s - 1, 0), 0), c.point(min(s + 1, c.L), 0)
            tx, tz = b[0] - a[0], b[1] - a[1]
            if abs(tx * dx + tz * dz) < .85 * math.hypot(tx, tz):
                continue
            sd = 1 if t > 0 else -1
            off = abs(abs(t) - float(c.kerb(s, sd)))
            if off < .8 and (best is None or off < best[0]):
                best = (off, float(c.pavement(s, sd)))
        return best and best[1]

    out = []
    for node, qx, qz, ux, uz, vx, vz, R in survey()['corners']:
        T = R / math.tan(math.acos(max(-1., min(1., ux * vx + uz * vz))) / 2)
        p = [behind(qx + ux * T, qz + uz * T, ux, uz), behind(qx + vx * T, qz + vz * T, vx, vz)]
        if None in p:                # (kerb line not found on one side: as on the other)
            p = [max(q or 0 for q in p)] * 2
        if any(math.hypot(qx - x, qz - z) < .1 for x, z in survey().get('bareCorners', [])):
            p = [-1, -1]
            out.append([node, qx, qz, ux, uz, vx, vz, R, *p])
            continue
        out.append([node, qx, qz, ux, uz, vx, vz, R] + [round(q, 1) if q > .3 else 0 for q in p])
    return out


def fillets():
    """The asphalt between two kerb lines and the arc that rounds their corner (w19): [(polygon, centre x, z, R)], as `Corner` in src/world/roads/edges.js"""
    out = []
    for _, qx, qz, ux, uz, vx, vz, R in survey()['corners']:
        half = math.acos(max(-1., min(1., ux * vx + uz * vz))) / 2
        if not .17 < half < 1.5 or R / math.tan(half) >= 30:
            continue
        T, l = R / math.tan(half), math.hypot(ux + vx, uz + vz)
        cx, cz = qx + (ux + vx) / l * R / math.sin(half), qz + (uz + vz) / l * R / math.sin(half)
        a, b = (math.atan2(qz + dz * T - cz, qx + dx * T - cx) for dx, dz in ((ux, uz), (vx, vz)))
        turn = (b - a + math.pi) % (2 * math.pi) - math.pi
        out.append((Polygon([(qx, qz)] + [(cx + R * math.cos(a + turn * k / 12), cz + R * math.sin(a + turn * k / 12)) for k in range(13)]).buffer(0), cx, cz, R))
    return out


def ends(ways):
    """The round pieces of asphalt in which the streets meet and end (`disc` in src/world/roads/build.js): [polygon]. The outlines of the streets stop at their
    last point, so that signs, poles, lamps and trunks stood on the road right behind it (w20)."""
    out = []
    for w in ways:
        e, p = w.get('e'), w['pts']
        if e and not w['tunnel'] and not w['bridge'] and w['kind'] in ROADS:
            out += [Point(at).buffer(min(q[1], q[2]) / 100) for at, q in ((p[:2], e[:5]), (p[-2:], e[-5:])) if min(q[1], q[2]) > 60]
    return out


def off_corner(x, z, room):
    """(x, z), or if a post there stood on such a corner or less than `room` m from its kerb, the place `room` m behind the kerb"""
    if not FILLETS:
        FILLETS.extend((fillets(), None))
        FILLETS[1] = STRtree([f[0] for f in FILLETS[0]])
    for i in FILLETS[1].query(Point(x, z), predicate='dwithin', distance=room):
        _, cx, cz, R = FILLETS[0][i]
        d = math.hypot(x - cx, z - cz)
        if R > room and d > R - room:
            x, z = cx + (x - cx) / d * (R - room), cz + (z - cz) / d * (R - room)
    return x, z


FILLETS = []


ROADS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'road', 'track', 'construction'}


def clear_squares(ways, squares, report):
    """no pavement strip over a paved square: its own paving goes right up to the kerb there"""
    n = 0
    for w in ways:
        e = w.get('e')
        if not e or not squares or not any(v > 0 for k in (3, 4) for v in e[k::5]):
            continue
        c = Section(list(zip(w['x'], w['z'])), w['width'], e)
        a = np.asarray(e, float).reshape(-1, 5)
        rows = np.array([np.interp(q * 10, a[:, 0], a[:, k]) for q in c.stations(2.) for k in range(5)]).reshape(-1, 5)
        hit = False
        for k, sd in ((3, -1), (4, 1)):
            for r in rows:
                if r[k] > 0:
                    x, z = c.point(r[0] / 10, sd * (r[1 if sd < 0 else 2] + min(r[k], 200) / 2) / 100)
                    if any(u.contains(Point(float(x), float(z))) for u in squares):
                        r[k] = -1
                        hit, n = True, n + 1
        if hit:                      # (a strip that ends does so at once, not in a point)
            keep = [0] + [j for j in range(1, len(rows) - 1) if any((rows[j - 1, k] > 0) != (rows[j, k] > 0) or (rows[j + 1, k] > 0) != (rows[j, k] > 0) for k in (3, 4)) or any(abs(v) < .06 for v in a[:, 0] - rows[j, 0])] + [len(rows) - 1]
            w['e'] = [int(round(float(v))) for r in rows[keep] for v in r]
    report['stripsOverSquares'] = n
