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
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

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
        return q if q.is_valid else q.buffer(0)

    def carriageway(self, grow=0.):
        if not self.measured:
            return LineString(self.p).buffer(max(.1, self.v[0, 0] + grow), cap_style='flat')
        return self.band(lambda s: -self.kerb(s, -1) - grow, lambda s: self.kerb(s, 1) + grow)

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
        self.fixed = sv.get('lanes', {})
        self.bays = collections.defaultdict(list)
        for wid, _, _, *xz in sv.get('bays', []):
            self.bays[wid].append(np.reshape(xz, (-1, 2)))

    def parked(self, rec, c):
        """m from the way's line to the bays where cars stand on its left and on its right (inf: none there)"""
        near = {-1: [], 1: []}
        for q in self.bays.get(rec['id'], []):
            t = [c.locate(x, z)[1] for x, z in q]
            side = 1 if max(t, key=abs) > 0 else -1
            near[side].append(min(v * side for v in t))
        return [float(np.percentile(near[k], 10)) if len(near[k]) > 3 else np.inf for k in (-1, 1)]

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
        return out

    def of(self, rec, tags):
        if str(rec['id']) in self.fixed:
            return self.fixed[str(rec['id'])], [0, 0]
        c, street, count = of(rec), outline(rec), lane_count(rec, tags)
        s = np.arange(.5, c.L, 1.) if c.L > 2 else np.array([c.L / 2])
        left, right = c.kerb(s, -1), c.kerb(s, 1)
        ok = (left < np.median(left) + 1.5) & (right < np.median(right) + 1.5)      # (not in the mouths of side streets)
        bays = self.parked(rec, c)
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
        for i in np.flatnonzero(ok) if ok.any() else range(len(s)):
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
        while lanes[0] and lanes[1] and lanes[1][0] - lanes[0][0] < 1.9 and max(len(v) for v in lanes) > 1:
            lanes[0 if len(lanes[0]) >= len(lanes[1]) else 1].pop(0)                 # no room to pass each other: one lane less
        lanes = [[int(round(100 * t)) for t in v] for v in lanes]
        return (lanes, bus) if tags.get('oneway') != '-1' else ([lanes[1], lanes[0]], bus[::-1])


def divide(lo, hi, marks, count, arrows=(), sure=.8):
    """The lanes between the kerbs lo and hi: ([[from, to, bus lane], ...] against the way, the same along it), outwards from the middle."""
    nf, nb = count
    edge = [(lo, 'kerb', 0, 0), *sorted(m for m in marks if lo + .3 < m[0] < hi - .3), (hi, 'kerb', 0, 0)]
    every = []
    for p, q in zip(edge, edge[1:]):
        a, b, wd = p[0], q[0], q[0] - p[0]
        if wd < STRIP or {p[1], q[1]} == {'cycle', 'cycle2'} and wd < 2.6:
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


def surveyed(way_id, length):
    """the survey's stations of a way, or None (not surveyed, or its geometry has changed since)"""
    e = survey()['ways'].get(str(way_id))
    return e if e and abs(e[-5] / 10 - length) < .6 else None


def widths(ways, report):
    """kerb to kerb: the median of the survey becomes the way's width, its stations go along as w['e']"""
    n = collections.Counter()
    paths = survey().get('paths', {})
    for w in ways:
        if str(w['osm']['id']) in paths:      # a wide cycle path or walkway: one width, no kerbs of its own
            w['width'], w['wsrc'] = paths[str(w['osm']['id'])], 'survey'
            n['path'] += 1
            continue
        L = float(np.hypot(np.diff(w['x']), np.diff(w['z'])).sum()) if len(w['x']) > 1 else 0
        e = surveyed(w['osm']['id'], L) if not w['hidden'] and not w['tunnel'] and not w['area'] else None
        if not e:
            continue
        a = np.asarray(e, float).reshape(-1, 5)
        s = np.linspace(0, a[-1, 0], 41)
        w['e'], w['width'], w['wsrc'] = e, round(float(np.median(np.interp(s, a[:, 0], a[:, 1]) + np.interp(s, a[:, 0], a[:, 2]))) / 100, 1), 'survey'
        n['bridge' if w['bridge'] else 'street'] += 1
    report['streetSurvey'] = dict(n)


# sidewalks that stay where they are mapped: beside a stair opening of the metro (Vigie) and under houses, where a wall or a passage leaves no other place
STAY = {1330192753, 45779956, 1394931027, 1358521172, 1364601681, 916821910, 1358627124, 1358627125}


def fit_sidewalks(ways, report, walls=(), houses=()):
    """Sidewalks are mapped by eye, often a metre or two off, some of them on the road. Their points move across the street onto the
    pavement as surveyed; where it steps aside for a bus bay or parked cars they get points of their own (node ids 8e12 + n). None
    moves against a wall or a house as drawn (public/data/walls, buildings): there it goes past in front of it, or stays where it is mapped.
    The walls beside the streets themselves (`street-...`) do not count: they stand behind the pavement, and give way to a sidewalk that
    is not on one. If both gave way to the other, wall and sidewalk would change places at every rebuild."""
    faces = [LineString(np.reshape(e['p'], (-1, 4))[:, :2]) for e in walls if e.get('k') not in ('portal', 'barrel') and len(e['p']) > 7
             and not str(e.get('id')).startswith('street-')]
    face_tree, house_tree = STRtree(faces), STRtree(list(houses))
    HOUSE = .6                                                  # m a rider needs from the middle of the path to a house
    free = lambda q, room: not len(face_tree.query(Point(*q), predicate='dwithin', distance=room)) and not len(house_tree.query(Point(*q), predicate='dwithin', distance=HOUSE))
    blocked = lambda q, room: len(face_tree.query(q, predicate='dwithin', distance=room)) or len(house_tree.query(q, predicate='dwithin', distance=HOUSE - .1))
    sec = [(w, Section(list(zip(w['x'], w['z'])), w['width'], w['e'])) for w in ways if w.get('e') and not w['bridge']]
    tree = STRtree([LineString(c.p) for _, c in sec])
    fixed = {n for w in ways if w['tunnel'] or not w['hidden'] and (w['bridge'] or w['area'] or w['kind'] in ROADS or w['kind'] == 'steps') for n in w['nodes']}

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
            if off < -3.2 or off > max(p, 1.5) + 1.2 or abs(t) < .4:
                continue
            m = min(1., p / 2) if p else .8
            new = min(max(off, m), max(p - m, m)) if p else max(off, m)
            at = lambda d: tuple(float(v) for v in c.point(s, sd * (k + d)))
            if not free(at(new), half + .1):                    # a wall stands there: the nearest place on the pavement in front of it
                new = next((d for d in sorted(np.arange(m, max(p - m, m) + .01, .1), key=lambda d: abs(d - new)) if free(at(d), half + .1)), None)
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
        out, room = [], []
        for k, s in enumerate(S):
            tx, tz = np.interp(min(s + 1, cum[-1]), cum, xs) - np.interp(max(s - 1, 0), cum, xs), np.interp(min(s + 1, cum[-1]), cum, zs) - np.interp(max(s - 1, 0), cum, zs)
            n = math.hypot(tx, tz) or 1
            node = np.flatnonzero(np.abs(cum - s) < 1e-6)
            nid = w['nodes'][int(node[0])] if len(node) else None
            key = nid if nid is not None else (w['osm']['id'], round(float(s), 1))
            if nid in moved:
                x, z = moved[nid]
            elif nid in fixed or key in stuck:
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
            if d and max(d)[0] > .15:
                k = max(d)[1]
                keep.append(k)
                stack += [(a, k), (k, b)]
        return [out[k] for k in sorted(keep)], fits

    walks = [w for w in ways if not (w['osm']['id'] in STAY or w['hidden'] or w['bridge'] or w['tunnel'] or w['area']) and w['tags'].get('footway') == 'sidewalk']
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
        for i in tree.query(Point(x, z), predicate='dwithin', distance=14):
            c = sec[i][1]
            s, t = c.locate(x, z)
            if .05 < s < c.L - .05 and abs(t) < float(c.kerb(s, 1 if t > 0 else -1)) + .35:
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
