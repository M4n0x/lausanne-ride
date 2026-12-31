"""Paint on the surveyed streets (street_survey.json): lane lines, bus and cycle lanes where the aerial photo shows them, and all
that belongs to them. Used by markings.py. Shapes and patterns as measured in SWISSIMAGE 2023 (10 cm):

  white lines       2 m and 4 m gap; solid on the last 15 m before traffic lights
  cycle lane        3 m and 3 m gap, 1.5 m from the kerb; beside parked cars a second line on their side
  bus lane          4 m and 2 m gap, 3.1 m from the kerb; three stripes across where it begins, solid before the lights
  side streets      lines go on past minor ones (seen at 83 % of them, at 90 % elsewhere); at equal or bigger ones and at traffic
                    lights they stop from zebra to zebra
  bicycle           1.05 m wide, 1 m long, upright for the rider, a small arrow 1.6 m in front of it; every 75 m or so
  in a bus lane     bicycle (cycleway=share_busway), TAXI (psv lanes, not bus lanes), BUS, arrow: 14 m in all
  traffic lights    a bar of its own on every lane, 1 m thick: white, yellow on bus and cycle lanes (these often stop further on);
                    bike box: white bar, a bicycle, yellow bar 4.6 m further on
  bus stop          zigzag of 2.5 m a leg, 2.3 m deep
  give way          only where the photo shows it (at most side streets the pavement runs straight on instead): teeth 0.5 m wide every
                    0.77 m along the main road, a line of 0.5 m and 0.5 m gap where the side street is entered, 5 m of solid line
                    between the two; a few STOP lines
  ZONE 30, 20       only where they are seen, and so the lane arrows: 6.4 m long, up to three in a row 30 m apart before a junction
  raised crossing   two rows of white squares, 0.4 to 0.5 m, along its edge; three or four white triangles 1 to 1.4 m long up the ramp
  30                by itself 1.05 m high; the zone's word small beside it, or the large ZONE 30 at the entrance
  cycle tracks      on pavements: 3 m and 3 m gap, stroke by stroke as measured, and so the 1 m dashes that lead through junctions
  red surface       of cycle lanes in junctions: yellow 1 m and 1 m gap beside the traffic, towards the side street teeth where it
                    gives way and a white line of 0.5 m and 0.5 m gap where it is entered
"""
import collections
import math

import numpy as np
from shapely import STRtree, unary_union
from shapely.geometry import LineString, Point, Polygon

import street
from polyline import Line, flat

WHITE, YELLOW, BLUE, RED = 0, 1, 2, 3
RANK = {'primary': 5, 'secondary': 4, 'tertiary': 3, 'primary_link': 4, 'secondary_link': 3, 'tertiary_link': 3, 'trunk': 6, 'trunk_link': 5,
        'unclassified': 2, 'residential': 1, 'living_street': 0, 'busway': 2, 'road': 1}
STYLE = {'cycle': (YELLOW, .15, 3., 3.), 'cycle2': (YELLOW, .15, 3., 3.), 'bus': (YELLOW, .2, 4., 2.), 'centre': (WHITE, .15, 2., 4.), 'lane': (WHITE, .15, 2., 4.)}
WORD_GAP = 1.2                                                                 # m, half the room a word takes in a crossed box
BAR = 1.0                                                                      # m, thickness of a stop bar
BIKE, SMALL_ARROW, TAXI, BUS, ARROW, STOP = ('bike', 1., 1.05), ('barrow', 1., .34), ('TAXI', 1.21, 1.87), ('BUS', 1.08, 1.42), ('arrowS', 2.7, .8), ('STOP', 1.25, 1.7)
CHARGE = ('charge', .73, 1.69)              # stencils.js
# beside a red cycle lane: colour, width, dash, gap, m outside its edge
EDGE = {'y1': (YELLOW, .15, 1., 1., .1), 'y3': (YELLOW, .15, 3., 3., .1), 'y': (YELLOW, .15, 0, 0, .1), 'w': (WHITE, .15, 0, 0, .1), 'w2': (WHITE, .15, 2., 4., .1),
        'wd': (WHITE, .12, .5, .5, .1), 'w1': (WHITE, .15, 1., 1., .8), 'ws': (WHITE, .5, 0, 0, .3)}
TOOTH, PITCH = (.55, .5), .77                                                  # give-way teeth: length, width, one every ... m
ZONE, NUMBER, SMALL_ZONE, SMALL_30 = (1.22, 1.5), (2., 1.15), (1.2, 1.4), (1.27, .7)   # m, high and wide
SMALL_TOOTH, SMALL_PITCH = (.32, .26), .33                                     # those for cycles


def right(d):
    return np.array([-d[1], d[0]])


def unit(v):
    return np.asarray(v, float) / (math.hypot(*v) or 1)


class Rect:
    """[from, to] along the unit vector u and [lo, hi] to the right of it, from p"""

    def __init__(self, p, u, along, across):
        self.p, self.u, self.a, self.b = np.asarray(p, float), np.asarray(u, float), along, across

    def has(self, P):
        r = np.asarray(P) - self.p
        a, b = r @ self.u, r @ right(self.u)
        return (a >= self.a[0]) & (a <= self.a[1]) & (b >= self.b[0]) & (b <= self.b[1])

    def polygon(self):
        n = right(self.u)
        return Polygon([self.p + self.u * a + n * b for a, b in ((self.a[0], self.b[0]), (self.a[1], self.b[0]), (self.a[1], self.b[1]), (self.a[0], self.b[1]))])


def reach(ln, a, b, lat=0.):
    """points of a line from a to b, lat to the right; it goes straight on past its ends"""
    p = [np.array(v) for v in ln.sub(max(a, 0), min(b, ln.L), lat)] if min(b, ln.L) - max(a, 0) > .06 else []
    if a < 0:
        q, t = ln.at(0)
        p.insert(0, q + t * a + right(t) * lat)
    if b > ln.L:
        q, t = ln.at(ln.L)
        p.append(q + t * (b - ln.L) + right(t) * lat)
    return p


def arms(roads):
    """node -> [(way, unit direction in which it leaves, m along the way, +1: it leaves along the way / -1)] of the carriageways there"""
    out = collections.defaultdict(list)
    for w in roads:
        if w['kind'] not in RANK or w['tunnel'] or w.get('area'):
            continue
        ln = Line(w['pts'])
        for k, n in enumerate(w['nodes']):
            s = float(ln.cum[k])
            for d in ((1, -1) if 0 < k < len(w['nodes']) - 1 else (1,) if k == 0 else (-1,)):
                v = ln.at(min(max(s + d * 9, 0), ln.L))[0] - ln.at(s)[0]
                if math.hypot(*v) > .5:
                    out[n].append((w, unit(v), s, d))
    return out


def junction_gaps(roads, sec, ntags):
    """Rects over the junctions with equal or bigger streets, and those with traffic lights: lines along the arm stop there, from the
    node out to the next zebra or past the other street. A street that goes straight on past one that only joins it keeps the lines
    of its far side."""
    pos = {n: np.array((w['pts'][2 * k], w['pts'][2 * k + 1])) for w in roads for k, n in enumerate(w['nodes'])}
    lights = STRtree([Point(pos[n]) for n, t in ntags.items() if n in pos and 'traffic_signals' in (t.get('highway'), t.get('crossing'))])
    walked = {n for w in roads if w.get('footway') == 'crossing' for n in w['nodes']} | {n for n, t in ntags.items() if t.get('highway') == 'crossing'}
    zebras = np.array([pos[n] for w in roads if w['kind'] in RANK for n in w['nodes'] if n in walked])
    kerb = lambda w, s, side: float((sec.get(w['id']) or street.of(w)).kerb(s, side))
    out = []
    for n, A in arms(roads).items():
        if len(A) < 3:
            continue
        lit = len(lights.query(Point(pos[n]), predicate='dwithin', distance=22)) > 0
        for w, d, s, sg in A:
            big = [(o, e, q, g) for o, e, q, g in A if abs(d @ e) < .8 and (RANK[o['kind']] >= RANK[w['kind']] or (lit and RANK[o['kind']] >= 1))]
            if not big:
                continue
            lo, hi = -kerb(w, s, -sg) - 1, kerb(w, s, sg) + 1
            sides = {1 if right(d) @ e > 0 else -1 for _, e, _, _ in big}
            if len(sides) == 1 and any(d @ e < -.8 for _, e, _, _ in A):
                lo, hi = (-1., hi) if sides == {1} else (lo, 1.)
            r = zebras - pos[n]
            a, b = r @ d, r @ right(d)
            near = a[(a > 1.5) & (a < 24) & (np.abs(b) < max(hi, -lo))]
            out.append(Rect(pos[n], d, (-1., float(near.min()) + 2.5 if len(near) else max(kerb(o, q, g if right(e) @ d > 0 else -g) for o, e, q, g in big) + 2), (lo, hi)))
    return out


class Decks:
    """Paint names the way it belongs to, but a line runs on over several of them. Paint that reaches a bridge of its own street gets the
    bridge's id: the renderer lays it on the deck as far as that goes and on the ground beyond. What crosses underneath keeps its own."""

    def __init__(self, roads):
        out = collections.defaultdict(list)                              # node -> [(way, unit vector away from the node, length)]
        for w in roads:
            if w['kind'] in RANK and not w['tunnel'] and len(w['nodes']) > 1:
                ln = Line(w['pts'])
                q = min(6., ln.L)
                out[w['nodes'][0]].append((w, unit(ln.at(q)[0] - ln.at(0)[0]), ln.L))
                out[w['nodes'][-1]].append((w, unit(ln.at(ln.L - q)[0] - ln.at(ln.L)[0]), ln.L))
        self.ways = [w for w in roads if w['bridge'] and w.get('ys') and w['kind'] in RANK]
        self.tree = STRtree([street.of(w).carriageway(.5) for w in self.ways])
        self.street = {}
        for b in self.ways:
            seen, todo = {b['id']}, [(b, n, 0.) for n in (b['nodes'][0], b['nodes'][-1])]
            while todo:
                w, n, m = todo.pop()
                mine = next(d for o, d, _ in out[n] if o is w)
                for o, d, length in out[n]:
                    if o['id'] not in seen and mine @ d < -.7 and m < 300:
                        seen.add(o['id'])
                        todo.append((o, o['nodes'][-1] if o['nodes'][0] == n else o['nodes'][0], m + length))
            self.street[b['id']] = seen

    def way(self, wid, pts):
        q = LineString(pts) if len(pts) > 1 else Point(pts[0])
        return next((b['id'] for b in (self.ways[i] for i in self.tree.query(q, predicate='intersects')) if wid in self.street[b['id']]), wid)


class Paint:
    """emit(colour, width, dash, gap, wayId, pts), glyph(type, foot, direction, length, width, colour, wayId, force) -> bool and
    block(x, z, dx, dz, half length, half width) come from markings.py; st counts."""

    def __init__(self, roads, wtags, ntags, emit, glyph, block, st):
        self.sv, self.roads, self.wtags, self.ntags = street.survey(), roads, wtags, ntags
        self.emit, self.glyph, self.block, self.st = emit, glyph, block, st
        self.strokes = []
        self.bikes = []                  # (place, direction) of those painted
        self.guess = []                  # groups of signs the photo does not show, put where they are likely
        self.unsigned = np.array(self.sv.get('unsigned') or [[1e9, 1e9]], float)   # ... and where the photo shows that there is none
        self.ways = {w['id']: w for w in roads}
        self.sec = {w['id']: street.of(w) for w in roads if w.get('e')}
        self.ids = list(self.sec)
        self.tree = STRtree([LineString(self.sec[i].p) for i in self.ids])
        self.lines = [(kind, solid, sg, along, wid, Line(p)) for kind, solid, sg, along, wid, p, *_ in self.sv['lines']]
        self.shown = [l[6] if len(l) > 6 else [] for l in self.sv['lines']]
        self.looks = [l[7] if len(l) > 7 else [] for l in self.sv['lines']]
        self.of_kind = {k: STRtree([LineString(l[5].p) for l in self.lines if l[0] == k]) for k in STYLE}
        self.redlanes = [(wid, w, dr, Line(p), bikes, edges) for wid, w, dr, p, bikes, edges in self.sv['red']]
        self.redarea = unary_union([LineString(ln.p).buffer(w / 2 + .1, cap_style='flat') for _, w, _, ln, _, _ in self.redlanes])
        self.bars = self.stop_bars()
        # (kinds of lines or None: all, where): lines along it stop there
        self.gaps = [(None, r) for r in junction_gaps(roads, self.sec, ntags)] + self.bar_gaps()
        for wid, *q in self.sv['zigzags']:
            p = np.array(q).reshape(-1, 2)
            u, L = unit(p[-1] - p[0]), math.hypot(*(p[-1] - p[0]))
            self.gaps.append((('cycle', 'cycle2'), Rect((p[0] + p[-1]) / 2, u, (-L / 2 - .5, L / 2 + .5), (-2.8, 2.8))))
        for _, w, _, ln, _, edges in self.redlanes:
            a, b = min([0] + [e[2] for e in edges]), max([ln.L] + [e[3] for e in edges])
            p = np.array(reach(ln, a, b))
            for q0, q1 in zip(p[:-1], p[1:]):
                self.gaps.append((None, Rect(q0, unit(q1 - q0), (-.3, math.hypot(*(q1 - q0)) + .3), (-w / 2 - .7, w / 2 + .7))))
        self.mouths = self.give_ways()
        for _, a, b, line, _ in self.mouths:
            if line:
                d, L = unit(line[1] - line[0]), math.hypot(*(line[1] - line[0]))
                self.gaps.append((('centre',), Rect(line[0], d, (-2., L + 1), (-1.2, 1.2))))
        self.gtree = STRtree([r.polygon() for _, r in self.gaps])

    # ---------------------------------------------------------------- where things are
    def kerb_gap(self, x, z):
        """m from a point of the road to the nearest kerb of its street"""
        best = None
        for i in self.tree.query(Point(x, z), predicate='dwithin', distance=14):
            c = self.sec[self.ids[i]]
            s, t = c.locate(x, z)
            if .01 < s < c.L - .01 or best is None:
                g = float(c.kerb(s, 1 if t >= 0 else -1)) - abs(t)
                if g > -.5 and (best is None or abs(t) < best[0]):
                    best = (abs(t), g)
        return best[1] if best else None

    def crossing(self, kind, a, b):
        """where a line of that kind crosses the segment a-b: m from a, sorted"""
        q = LineString([a, b])
        lines = [l for l in self.lines if l[0] == kind]
        out = []
        for i in self.of_kind[kind].query(q, predicate='dwithin', distance=4):
            p = lines[i][5].p
            ext = LineString(np.r_[[p[0] + unit(p[0] - p[1]) * 4], p, [p[-1] + unit(p[-1] - p[-2]) * 4]])
            g = ext.intersection(q)
            out += [math.hypot(v.x - a[0], v.y - a[1]) for v in getattr(g, 'geoms', [g]) if v.geom_type == 'Point']
        return sorted(out)

    # ---------------------------------------------------------------- traffic lights
    def stop_bars(self):
        """one per lane, [{kind: 0 car, 1 bus, 2 cycle, a, b: its ends (left, right for the driver), p: its middle, d: direction of travel,
        half: half its length, box: m to a yellow bar in front or 0}], those of one light one after the other from the left"""
        out = []
        for wid, kind, ax, az, bx, bz, box in self.sv['bars']:
            if wid not in self.sec:
                continue
            a, b = np.array([ax, az]), np.array([bx, bz])
            p, u = (a + b) / 2, unit(b - a)
            c = self.sec[wid]
            s = c.locate(*p)[0]
            t = unit(np.ravel(c.point(min(s + 1, c.L), 0)) - np.ravel(c.point(max(s - 1, 0), 0)))
            out.append(dict(way=wid, kind=kind, a=a, b=b, p=p, d=t if t @ np.array([u[1], -u[0]]) > 0 else -t, half=math.hypot(*(b - a)) / 2, box=box))
        return out

    def bar_gaps(self):
        """a line between two lanes goes on to the further one of their bars, a white one between two lanes to the white bars; then
        nothing for 9 m"""
        out, last = [], None
        for i, b in enumerate(self.bars):
            nxt = self.bars[i + 1] if i + 1 < len(self.bars) else None
            for q, other in ((b['a'], last), (b['b'], nxt)):
                far = near = 0.
                joined = other and other['way'] == b['way'] and other['d'] @ b['d'] > .8 and abs((other['p'] - b['p']) @ right(b['d'])) < other['half'] + b['half'] + .4
                if joined:
                    far = (other['p'] - b['p']) @ b['d']
                    near, far = max(far, 0.), max(far + other['box'], 0.)
                far = max(far, b['box'])
                out.append((None, Rect(q, b['d'], (far + BAR / 2, far + 9), (-1., 1.))))
                if joined and far > near:
                    out.append((('lane',), Rect(q, b['d'], (near, far + 9), (-1., 1.))))
            last = b
        return out

    def yellow_fronts(self):
        """{bar: [left, right end]} of the yellow bar in front of a lane, a bus or cycle lane's own one where nothing lies ahead of it;
        lanes side by side share one: the ends meet"""
        ends = {}
        for i, b in enumerate(self.bars):
            if b['kind'] or b['box']:
                u, f = unit(b['b'] - b['a']), b['d'] * b['box']
                ends[i] = (b['a'] + u * .05 + f, b['b'] - u * .1 + f)
        out = {i: list(e) for i, e in ends.items()}
        for i, (a, e) in ends.items():
            d, u = self.bars[i]['d'], unit(e - a)
            for j, (c, g) in ends.items():
                if j != i and self.bars[j]['d'] @ d > .95 and abs((c + g - a - e) @ d) < 1.6:
                    if 0 < (c - e) @ u < 1.2:
                        out[i][1] = (e + c) / 2
                    if 0 < (a - g) @ u < 1.2:
                        out[i][0] = (a + g) / 2
        return out

    def lights(self):
        fronts = self.yellow_fronts()
        for i, b in enumerate(self.bars):
            col = WHITE if b['kind'] == 0 else YELLOW
            u = unit(b['b'] - b['a'])
            bar = LineString(fronts[i] if col == YELLOW and not b['box'] else [b['a'] + u * .05, b['b'] - u * .1])
            if col == WHITE:
                bar = bar.difference(self.redarea)
            for g in getattr(bar, 'geoms', [bar]):
                if g.length > .5:
                    self.emit(col, BAR, 0, 0, b['way'], list(g.coords))
            self.st['stopLines'] += 1
            self.block(*(b['p'] + b['d'] * b['box'] / 2), *b['d'], b['box'] / 2 + .8, b['half'])
            if b['box']:
                self.emit(YELLOW, BAR, 0, 0, b['way'], fronts[i])
                self.st['bikeBoxes'] += 1
                c = b['p'] + b['d'] * (BAR / 2 + .95)
                if not self.bicycle_at(b['p'] + b['d'] * b['box'] / 2, b['d'], 3.):
                    if not self.none_there(c, 1.2):
                        self.mark(BIKE, c, b['d'], b['way'], True)
                    if b['box'] > 3.9:
                        self.mark(SMALL_ARROW, c + b['d'] * 1.55, b['d'], b['way'], True)

    def arrows(self):
        for code, x, z, dx, dz, wid, _, _, *length in self.sv['arrows']:
            n = length[0] if length else 6.4
            self.mark(('arrow' + code, n, 1.6 * max(n / 6.4, .75)), (x, z), (dx, dz), wid, True, WHITE)
            self.st['arrows'] += 1

    # ---------------------------------------------------------------- symbols
    def mark(self, what, centre, d, wid, force=False, colour=YELLOW):
        typ, L, W = what
        c, d = np.asarray(centre, float), np.asarray(d, float)
        if typ != BIKE[0]:
            return self.glyph(typ, c - d * L / 2, d, L, W, colour, wid, force)
        if any(np.hypot(*(c - q)) < 1.8 and d @ e > .5 for q, e in self.bikes):       # (a box and a red lane may want one at the same place)
            return False
        drawn = self.glyph(typ, c - d * L / 2, d, L, W, colour, wid, force)
        if drawn:
            self.bikes.append((c, d))
        return drawn

    def signs(self):
        """bicycles, BUS, TAXI and their arrows where the photo shows them"""
        for what, x, z, dx, dz, wid, *more in self.sv['signs']:
            p, d = np.array([x, z]), np.array([dx, dz])
            if what in ('bike', 'bike0'):                   # with and without the small arrow
                self.mark(BIKE, p, d, wid, True)
                if what == 'bike':                          # (more: straight on, or L, R, SL, SR, LR)
                    self.mark((SMALL_ARROW[0] + ''.join(more), *SMALL_ARROW[1:]), p + d * 1.6, d, wid, True)
                self.st['bicycles'] += 1
            elif what in ('bus', 'taxi'):
                usual = BUS if what == 'bus' else TAXI      # (more: height and width, where they are others)
                self.mark((usual[0], *(more or usual[1:])), p, d, wid, True)
                self.st[what + 'Signs'] += 1
            else:
                self.mark((ARROW[0] if what == 'arrow' else what, *ARROW[1:]), p, d, wid, True)

    def bicycle_at(self, p, d, r=2.6):
        """does the photo show a bicycle there?"""
        return any(what in ('bike', 'bike0') and math.hypot(x - p[0], z - p[1]) < r and dx * d[0] + dz * d[1] > .5 for what, x, z, dx, dz, *_ in self.sv['signs'])

    def none_there(self, p, r=2.5):
        return np.hypot(*(self.unsigned - p).T).min() < r

    def hidden(self, ln, a, b, along, shown, kinds, first, step):
        """where signs are likely in the lane beside a line, but trees, shade or cars hide it on the photo: one at the start, more where the
        next one is far; m from the start of the run [a, b] in the direction of travel"""
        L, path, out = b - a, LineString(ln.p), []
        for what, x, z, dx, dz, *_ in self.sv['signs']:
            q = Point(x, z)
            if what in kinds and path.distance(q) < 2.6:
                s = path.project(q)
                if a <= s <= b and (ln.at(s)[1] * along) @ np.array([dx, dz]) > .5:
                    out.append((s - a if along > 0 else b - s, True))
        out.sort()
        if not out or out[0][0] > first + 40:
            out.insert(0, (first, False))
        k = 0
        while k < len(out):
            nxt = out[k + 1][0] if k + 1 < len(out) else L + step * .4
            n = int((nxt - out[k][0]) / step - .35)
            if n > 0:
                out[k + 1:k + 1] = [(out[k][0] + (nxt - out[k][0]) * (j + 1) / (n + 1), False) for j in range(n)]
                k += n
            k += 1
        for s, there in out:
            m = a + s if along > 0 else b - s
            if not there and s < L - 1:
                if any(f - 2 < m < t + 2 for f, t in shown):
                    self.st['noSignThere'] += 1
                else:
                    yield s

    def cycle_symbols(self, ln, a, b, sg, along, wid, shown):
        L = b - a
        if L < 14:
            return
        for s in self.hidden(ln, a, b, along, shown, ('bike', 'bike0'), min(4., L / 3), 75.):
            for sh in (0, 3, -3, 6, 9, 12, 16):
                u = s + sh
                if not 1 < u < L - 3:
                    continue
                p, t = ln.at(a + u if along > 0 else b - u)
                d, c = t * along, p + right(t) * sg * .76
                if self.none_there(c):
                    break
                g = self.mark(BIKE, c, d, wid)
                if g:
                    self.guess.append([g, self.mark(SMALL_ARROW, c + d * 1.6, d, wid, True)])
                    self.st['bicyclesAdded'] += 1
                    break

    def bus_symbols(self, ln, a, b, sg, along, wid, start, shown):
        t = {**self.wtags.get(wid, {})}
        left = (along < 0)
        side = t.get('cycleway:' + ('left' if left else 'right')) or t.get('cycleway:both') or t.get('cycleway')
        turns = (t.get('turn:lanes') or t.get('turn:lanes:' + ('backward' if left else 'forward')) or '').split('|')[-1]
        parts = ([(0., BIKE), (2., SMALL_ARROW)] if side == 'share_busway' else []) + ([(5.1, TAXI)] if any('psv' in k for k in t) else []) + [(8.3, BUS), (12.4, ('arrowR', *ARROW[1:]) if turns == 'right' else ARROW)]
        parts = [(o - parts[0][0], w) for o, w in parts]
        letters = next(o for o, w in parts if w is BUS)
        L = b - a
        for s in self.hidden(ln, a, b, along, shown, ('bus',), start + letters, 60.):
            s = max(s - letters, 1)
            for sh in (0, 4, -4, 8, 12, -8, 16):
                u = s + sh
                if u < .8 or u + letters + 1 > L:
                    continue
                todo = []
                for o, w in parts:
                    if u + o + w[1] / 2 > L - .5:
                        break
                    p, tt = ln.at(a + u + o if along > 0 else b - u - o)
                    gap = self.kerb_gap(*p) or 3.1
                    todo.append((w, p + right(tt) * sg * min(gap, 3.6) / 2, tt * along))
                if any(self.none_there(c) for _, c, _ in todo):
                    break
                if self.glyph.fits([(w[0], c - d * w[1] / 2, d, w[1], w[2]) for w, c, d in todo]):
                    self.guess.append([self.mark(w, c, d, wid, True) for w, c, d in todo])
                    self.st['busStacks'] += 1
                    break

    def bus_starts(self):
        """where bus lanes begin, as seen on the photo: three stripes from the kerb out to the line, about 3.6 m apart, a solid line over them;
        chevrons where the lane lies between two others"""
        for wid, x, z, ux, uz, side, chevrons, *fit in self.sv.get('starts', []):
            pitch, slant, across = fit or (3.6, 1.84, None)      # (w20) laid on the yellow of the photo where it lies in the sun
            u, n = np.array([ux, uz]), right(np.array([ux, uz])) * side
            tops = [np.array([x, z]) + u * pitch * k for k in range(3)]
            for p in tops:
                if chevrons:
                    self.emit(YELLOW, .3, 0, 0, wid, [p, p + n * 1.55 - u * 3, p + n * 3.1])
                else:
                    gap = self.kerb_gap(*p)
                    d = min(gap - .3, 4.2) if gap and gap > 2.2 else 3.2
                    d = min(across, d + .2) if across else d
                    self.emit(YELLOW, .3, 0, 0, wid, [p + n * d - u * d * slant, p])
            self.emit(YELLOW, .2, 0, 0, wid, [tops[0], tops[-1] + u * .3])
            self.st['busStarts'] += 1

    def hatched(self, ln, a, b, along):
        """m from where a bus line begins to the end of its stripes (0: none)"""
        far = 0.
        for _, x, z, ux, uz, _, _, *fit in self.sv.get('starts', []):
            q = np.array([x, z]) + np.array([ux, uz]) * 2 * (fit[0] if fit else 3.6)
            s = LineString(ln.p).project(Point(q))
            if a <= s <= b and math.hypot(*(ln.at(s)[0] - q)) < 1.2:
                far = max(far, s - a if along > 0 else b - s)
        return far

    # ---------------------------------------------------------------- lines
    def stops_at(self, kind, P, T):
        """mask: does the line stop at these points (directions T)?"""
        hit = np.zeros(len(P), bool)
        for i in self.gtree.query(LineString(P)):
            kinds, r = self.gaps[i]
            if kinds is None or kind in kinds:
                hit |= r.has(P) & (np.abs(T @ r.u) > .8)
        return hit

    def lit_end(self, p, t):
        """does a line that ends at p, heading for t, end at the bar of a traffic light?"""
        return any((b['d'] @ t) > .8 and -2.5 < (p - b['p']) @ b['d'] < 1.5 + b['box'] and abs((p - b['p']) @ right(b['d'])) < b['half'] + 1 for b in self.bars)

    def longitudinal(self):
        for (kind, solid, sg, along, wid, ln), seen, look in zip(self.lines, self.shown, self.looks):
            col, width, dash, gap = STYLE[kind]
            S = np.linspace(0, ln.L, max(2, int(ln.L / .5) + 1))
            q = [ln.at(s) for s in S]
            P, T = np.array([v[0] for v in q]), np.array([v[1] for v in q])
            on = ~self.stops_at(kind, P, T)                                 # the rule, for what trees and cars hide;
            for a, b in seen:                                                # the photo shows the paint: it is there
                on |= (S >= a) & (S <= b)
            as_seen = np.full(len(S), -1)                                    # how it is painted: 0 usual dashes, 1 solid, 2 dashes of 1 m,
            for a, b, k in look:                                             # 3 not at all; -1 where trees or cars hide it
                as_seen[(S >= a) & (S <= b)] = k
            on &= as_seen != 3
            e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
            for i, j in zip(e[::2], e[1::2]):
                a, b = float(S[i]), float(S[j - 1])
                if b - a < (5 if b - a < ln.L - 1 else 3):                  # (what two gaps leave over)
                    continue
                self.st[kind + 'Runs'] += 1
                self.st[kind + 'Metres'] += round(b - a)
                x, y = a, b                    # solid: [a, x] and [y, b]
                if kind != 'cycle' and kind != 'cycle2':
                    if self.lit_end(P[i], -T[i]) and along <= 0:
                        x = min(a + 15, b)
                    if self.lit_end(P[j - 1], T[j - 1]) and along >= 0:
                        y = max(b - 15, x)
                if kind == 'bus' and b - a > 16:
                    far = self.hatched(ln, a, b, along)
                    self.bus_symbols(ln, a, b, sg, along, wid, far + 1.5 if 0 < far < 40 else 3., seen)
                if kind == 'cycle':
                    self.cycle_symbols(ln, a, b, sg, along, wid, seen)
                how = np.where((S[i:j] <= x) & (x > a) | (S[i:j] >= y) & (y < b), 1, solid)
                how = np.where(as_seen[i:j] >= 0, as_seen[i:j], how)
                f = np.r_[0, np.flatnonzero(np.diff(how)) + 1, j - i]
                for u, v in zip(f[:-1], f[1:]):
                    s0, s1 = float(S[i + u]), float(S[min(i + v, j - 1)])
                    if s1 - s0 > .6:
                        self.emit(col, width, *{0: (dash, gap), 1: (0, 0), 2: (1., 1.)}[int(how[u])], wid, ln.sub(s0, s1))

    def teeth(self, ln, a, b, lat, side, wid, colour=WHITE, size=TOOTH, pitch=PITCH):
        """a row of give-way teeth along a line, lat to the right of it, their points towards that side (+1: right)"""
        for k in range(max(1, round((b - a) / pitch))):
            s = a + pitch * (k + .5)
            p, t = ln.at(s)
            p = p + t * (s - min(max(s, 0), ln.L))
            self.glyph('tooth', p + right(t) * lat, right(t) * side, *size, colour, wid, True)

    def red(self):
        """red cycle lanes through junctions, with what runs along their edges"""
        for wid, w, dr, ln, bikes, edges in self.redlanes:
            self.emit(RED, w, 0, 0, wid, ln.sub(0, ln.L))
            lined = {side for side, what, _, _ in edges if what == 'y1'}
            for side, what, a, b in edges:
                if what == 'yb':
                    p, t = ln.at(a)
                    p = p + t * (a - min(max(a, 0), ln.L))
                    self.emit(YELLOW, BAR, 0, 0, wid, [p - right(t) * w / 2, p + right(t) * w / 2])
                elif what in EDGE:
                    col, width, dash, gap, out = EDGE[what]
                    self.emit(col, width, dash, gap, wid, reach(ln, a, b, side * (w / 2 + out)))
                elif what == 'ys':
                    self.teeth(ln, a, b, side * (w / 2 + .2), side, wid, YELLOW, SMALL_TOOTH, SMALL_PITCH)
                else:
                    self.teeth(ln, a, b, side * (w / 2 + (.25 if side in lined else .08)), side, wid, YELLOW if what == 'yt' else WHITE)
            for s in bikes:
                p, t = ln.at(s)
                p = p + t * (s - min(max(s, 0), ln.L))
                if not self.bicycle_at(p, t * dr):
                    self.mark(BIKE, p, t * dr, wid, True)
                    self.mark(SMALL_ARROW, p + t * dr * 1.6, t * dr, wid, True)
            self.st['redLanes'] += 1

    def give_ways(self):
        """[(way, a, b: ends of the row of teeth, the points to the left of a-b; the solid line between the halves of the side street
        [p, q] or None; the end of the dashes on its other half or None)]"""
        out = []
        for wid, ax, az, bx, bz, solid, dashes in self.sv['teeth']:
            w = self.ways.get(wid)
            if not w:
                continue
            a, b = np.array([ax, az]), np.array([bx, bz])
            t = unit(b - a)
            line = far = None
            if solid:
                p, d = b + t * solid[0], np.array(solid[1:3])
                line = [p + d * .3, p + d * solid[3]]
            if dashes:                                                   # over the half that leaves the main road, round its corner
                c = self.sec.get(wid) or street.of(w)
                at0 = math.hypot(*(c.p[0] - b)) < math.hypot(*(c.p[-1] - b))
                q = c.p[0] if at0 else c.p[-1]
                d = unit(np.ravel(c.point(min(8, c.L) if at0 else max(c.L - 8, 0), 0)) - q)
                n = right(t)
                k = float((a - q) @ n) / (float(d @ n) or 1e-9)          # where the side street's line crosses the row
                if 0 <= k < 25:
                    half = float(c.kerb(min(k, c.L) if at0 else max(c.L - k, 0), 1 if (right(d) @ t > 0) == at0 else -1))
                    far = q + d * k + t * (half / max(.5, abs(float(d @ n))) + 2.2)
                    far = far if 1.2 < float((far - b) @ t) < 14 else None
            out.append((wid, a, b, line, far))
        return out

    def ways_in(self):
        for wid, a, b, line, far in self.mouths:
            ln, t = Line(np.array([a, b])), unit(b - a)
            self.teeth(ln, 0, ln.L, 0., -1, wid)
            self.block(*((a + b) / 2 - right(t) * .3), *t, ln.L / 2, .5)
            if line:
                self.emit(WHITE, .15, 0, 0, wid, line)
            if far is not None:
                self.emit(WHITE, .12, .5, .5, wid, [b + t * .4, far])
            self.st['giveWay'] += 1
        for wid, ax, az, bx, bz in self.sv.get('yteeth', []):           # a bus lane gives way: the same row in yellow
            ln = Line(np.array([[ax, az], [bx, bz]]))
            self.teeth(ln, 0, ln.L, 0., -1, wid, YELLOW)
        for wid, ax, az, bx, bz, *word in self.sv['stops']:
            a, b = np.array([ax, az]), np.array([bx, bz])
            u = unit(b - a)
            d = np.array([u[1], -u[0]])
            self.emit(WHITE, .5, 0, 0, wid, [a, b])
            L = math.hypot(*(b - a))
            if word:                                                    # x, z, dx, dz, m high, m wide of the word
                self.mark(('STOP', *word[4:]), word[:2], word[2:4], wid, True, WHITE)
            else:
                self.mark(STOP, (a + b) / 2 - d * 1.9, d, wid, True, WHITE)
            self.st['stopSigns'] += 1

    def zones(self):
        """ZONE 30, ZONE 20, 30: 3.7 m in all, the number first for the driver; x, z the middle between the two, or of the number by itself"""
        for what, x, z, dx, dz, wid, *small in self.sv['zones']:
            c, d = np.array([x, z]), np.array([dx, dz])
            apart, zone = (.85 if small else 1.05) if what[0] == 'Z' else 0, SMALL_ZONE if small else ZONE
            self.mark((what[-2:], *(SMALL_30 if small else NUMBER)), c - d * apart, d, wid, True, WHITE)
            if what[0] == 'Z':
                self.mark(('ZONE', *zone), c + d * apart, d, wid, True, WHITE)
            self.st['zones'] += 1

    def words(self):
        """30 by itself, names of places over the lanes, URGENCES, ECOLE and the warning triangle after it (`children`): as high and wide as they are there"""
        for text, x, z, dx, dz, high, wide, colour, wid in self.sv.get('words', []):
            self.mark((text, high, wide), (x, z), (dx, dz), wid, True, colour)
            self.st['words'] += 1

    def charging(self):
        """bays where electric cars are charged: on the green (markings.py `strips`) a yellow car with a plug behind it, upright for who looks from the lane"""
        for wid, *p in self.sv['charging']:
            a, b, c, d = np.array(p).reshape(-1, 2)
            up = unit(c + d - a - b)
            self.mark(CHARGE, (a + b + c + d) / 4 - up * .15, up, wid, True)
            self.st['chargingBays'] += 1

    def raised(self):
        """raised crossings: two rows of white squares along the edge, white triangles up the ramp; rows of give-way teeth seen by themselves"""
        for wid, x, z, ux, uz, n, a, first in self.sv.get('chequers', []):
            self.mark((f"cheq{n}{'b' if first else 'a'}", 2 * a, n * a), (x, z), (uz, -ux), wid, True, WHITE)
            self.st['chequers'] += 1
        for wid, L, W, *p in self.sv.get('triangles', []):
            for x, z, dx, dz in np.array(p).reshape(-1, 4):
                self.mark(('tooth', L, W), (x, z), (dx, dz), wid, True, WHITE)
            self.st['triangleRows'] += 1

    def dashes(self):
        """broken lines measured stroke by stroke: through junctions, and cycle tracks on pavements"""
        for key in ('guides', 'tracks'):
            for wid, colour, width, *p in self.sv.get(key, []):
                for a, b, c, d in np.array(p).reshape(-1, 4):
                    self.emit(colour, width, 0, 0, wid, [(a, b), (c, d)])
                    self.strokes.append((colour, a, b, c, d))
                self.st[key] += 1

    def zigzags(self):
        for wid, *q in self.sv['zigzags']:
            p = np.array(q).reshape(-1, 2)
            self.emit(YELLOW, .15, 0, 0, wid, p)
            u, L = unit(p[-1] - p[0]), math.hypot(*(p[-1] - p[0]))
            self.block(*p.mean(0), *u, L / 2, 1.2)
            self.st['zigzags'] += 1

    def foot_strips(self):
        """6.19: strips for pedestrians where a street has no pavement: a solid line with slanted ticks towards the edge"""
        for wid, side, p, ticks, slant, reach in self.sv.get('foot', []):
            ln = Line(p)
            self.emit(YELLOW, .15, 0, 0, wid, ln.p)
            for s in ticks:
                a, t = ln.at(s)
                gap = self.kerb_gap(*(a + right(t) * side * .1))
                r = reach if gap is None else min(reach, max(gap - .1, .5))
                self.emit(YELLOW, .15, 0, 0, wid, [a, a + t * slant * r + right(t) * side * r])
            self.st['footStrips'] += 1

    def no_stopping(self):
        """6.18: a line along the kerb before some crossings;  6.23: with crosses in it, no parking;  boxes with a cross"""
        for wid, p in self.sv.get('halts', []):
            self.emit(YELLOW, .12, 0, 0, wid, np.array(p).reshape(-1, 2))
            self.st['noStopping'] += 1
        for wid, p, u, before, after in self.sv.get('noparking', []):
            x, u = np.array(p).reshape(-1, 2), np.array(u)              # where the crosses are; the line goes on before and after them
            q = [x[0] - u * before, *x, x[-1] + u * after]
            for k, (a, b) in enumerate(zip(q[:-1], q[1:])):
                d, L = unit(b - a), math.hypot(*(b - a))
                i, j = (0 if k == 0 else .65), (L if k == len(q) - 2 else L - .65)
                if j - i > .2:
                    self.emit(YELLOW, .12, 0, 0, wid, [a + d * i, a + d * j])
            for k, c in enumerate(x):
                t = unit(x[min(k + 1, len(x) - 1)] - x[max(k - 1, 0)]) if len(x) > 1 else u
                for g in (-1, 1):
                    d = t * .4 + right(t) * .3 * g
                    self.emit(YELLOW, .12, 0, 0, wid, [c - d, c + d])
            self.st['noParking'] += 1
        for wid, p, *word in self.sv.get('boxes', []):
            a, b, c, d = np.array(p).reshape(-1, 2)
            m, cross = (a + c) / 2, [[a, c], [b, d]]
            if word:                                                    # TAXI in the middle: the cross stops there
                cross = [[q, m + unit(q - m) * (WORD_GAP + .2)] for q in (a, b, c, d)]
                self.mark(TAXI, m, unit(np.array(word[0][1:])), wid, True)
            for q in ([a, b, c, d, a], *cross):
                self.emit(YELLOW, .13, 0, 0, wid, q)
            self.block(*(a + c) / 2, *unit(b - a), math.hypot(*(b - a)) / 2, math.hypot(*(c - b)) / 2)
            self.st['crossedBoxes'] += 1

    def white(self):
        """hatched triangles in front of islands and the outlines of coated strips, line by line"""
        for wid, width, dash, gap, *p in self.sv['white']:
            self.emit(WHITE, width, dash, gap, wid, np.array(p).reshape(-1, 2))
        for wid, colour, width, *p in self.sv.get('bays', []):                 # where cars are parked: white, or blue with a disc
            self.emit(colour, width, 0, 0, wid, np.array(p).reshape(-1, 2))
            self.st['parkingBays'] += 1

    def yellow(self):
        """what else is painted yellow, just as it lies there: strips for walkers along streets without a pavement, bays for deliveries,
        guides for bicycles through junctions, lines along kerbs"""
        for wid, width, *p in self.sv['yellow']:
            self.emit(YELLOW, width, 0, 0, wid, np.array(p).reshape(-1, 2))
            self.st['yellow'] += 1
        for wid, colour, width, *p in self.sv['stripes']:                      # red bars across a lane before a school
            self.emit(colour, width, 0, 0, wid, np.array(p).reshape(-1, 2))

    def run(self):
        self.signs()
        self.zigzags()
        self.no_stopping()
        self.foot_strips()
        self.white()
        self.yellow()
        self.bus_starts()
        self.lights()
        self.arrows()
        self.red()
        self.ways_in()
        self.zones()
        self.words()
        self.charging()
        self.raised()
        self.dashes()
        self.longitudinal()


def once(lines, strokes):
    """(w19) lines without the single strokes that lie on another mark of their colour: measured twice, once stroke by stroke and once as part of a line or a
    zigzag, they crossed each other at a hand's breadth (bus stop in the Avenue Louis-Ruchonnet)."""
    key = lambda q: (q[0], *(round(float(v), 2) for v in q[1:5]))
    single = {key(q) for q in strokes}
    is_one = [len(q) == 9 and key((q[0], *q[5:9])) in single for q in lines]
    others = [LineString(np.reshape(q[5:], (-1, 2))) for q, one in zip(lines, is_one) if not one]
    colours, tree, out = [q[0] for q, one in zip(lines, is_one) if not one], STRtree(others), []
    for q, one in zip(lines, is_one):
        if one:
            a, b = np.array(q[5:7]), np.array(q[7:9])
            near = [i for i in tree.query(LineString([a, b]), predicate='dwithin', distance=.4) if colours[i] == q[0]]
            if any(max(others[i].distance(Point(a + (b - a) * f)) for f in (0, .25, .5, .75, 1)) < .4 for i in near):
                continue
        out.append(q)
    return out
