"""House doors where they are (w19): one per entrance of the federal register (entrances.json), in the bay of the front nearest to it.

The register's point lies behind the door, 1 to 3 m inside the house: the foot of the perpendicular on the nearest outer wall is the door's
place to about a metre. Between walls about equally near, the one towards the street of the address or towards paved ground wins. Never on a
wall shared with a neighbour, in a shop window, a gate or a plain front (last run of shopfronts.mjs and venues.mjs, ground_hand.json), and only
where the sill meets the ground. A house without any entrance in the register gets one plain door towards the nearest way."""
import gzip
import json
import math
import os
import struct
import unicodedata
from collections import defaultdict

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
WIDTH, PLAIN_WIDTH = 1.3, 1.0
CORNER = 0.5          # m from the frame of a door to an inner corner
REACH = 6.0          # m from the register's point to its house, and from its place on the wall to a door
SOFT = (1, 2, 4)     # grass, bed, earth in cover_base.bin


def plain(s):
    s = unicodedata.normalize('NFD', s)
    return ''.join(c for c in s if not unicodedata.combining(c)).lower().replace('-', ' ').replace("'", ' ').replace('’', ' ').strip()


def load():
    with open(os.path.join(HERE, 'entrances.json'), encoding='utf-8') as f:
        d = json.load(f)
    return [(x, z, plain(d['streets'][s]), n, egid) for x, z, s, n, egid in d['entrances']]


def assign(entrances, all_b, todo):
    """{house: [entrance index]}: the house around the point, else the nearest within REACH."""
    ids = [int(i) for i in todo if not all_b[i]['fp'].is_empty]
    tree = shapely.STRtree([all_b[i]['fp'] for i in ids])
    out = defaultdict(list)
    for k, (x, z, *_rest) in enumerate(entrances):
        p = Point(x, z)
        near = [(all_b[ids[int(h)]]['fp'].distance(p), all_b[ids[int(h)]]['fp'].area, ids[int(h)]) for h in tree.query(p, predicate='dwithin', distance=REACH)]
        if near:
            out[min(near)[2]].append(k)
    return out


class Taken:
    """Walls that have something else at street level: shop windows, gates, the cafés' own fronts, plain fronts by hand."""

    def __init__(self):
        segs = []
        f = os.path.join(ROOT, 'public/data/buildings/shopfronts.bin.gz')
        if os.path.exists(f):
            b = gzip.open(f).read()
            o, n = 8, struct.unpack_from('<I', b, 4)[0]
            for part in range(3):
                for i in range(n):
                    x0, z0, x1, z1, y0, y1, top = struct.unpack_from('<7f', b, o + 32 * i)
                    segs.append((x0, z0, x1, z1, min(y0, y1), top))
                o += 32 * n
                if o + 4 > len(b):
                    break
                n, o = struct.unpack_from('<I', b, o)[0], o + 4
        with open(os.path.join(HERE, 'ground_hand.json'), encoding='utf-8') as g:
            hand = json.load(g)
        self.by_hand = []
        for r in hand['plain'] + hand['doors']:
            segs.append((*r['l'], -1e9, 1e9))
        for r in hand['doors']:
            self.by_hand.append(LineString([r['l'][:2], r['l'][2:]]))
        v = os.path.join(ROOT, 'public/data/venues/venues.json')
        if os.path.exists(v):
            with open(v, encoding='utf-8') as g:
                for q in json.load(g).get('fronts', []):
                    x, _, z, h, w = q[:5]
                    tx, tz = math.cos(math.radians(h)) * w / 2, math.sin(math.radians(h)) * w / 2
                    segs.append((x - tx, z - tz, x + tx, z + tz, -1e9, 1e9))
        self.segs = segs
        self.lines = [LineString([s[:2], s[2:4]]) for s in segs]
        self.tree = shapely.STRtree(self.lines)

    def at(self, q, t, y, half):
        """Is a door of this half width, sill at y, in one of them? q: its middle, t: along the wall."""
        door = LineString([q - t * half, q + t * half])
        for h in self.tree.query(door, predicate='dwithin', distance=0.6):
            x0, z0, x1, z1, y0, top = self.segs[int(h)]
            d = np.array([x1 - x0, z1 - z0])
            n = np.hypot(*d)
            if n < 0.1 or abs(d @ t) / n < 0.9 or y > top or y + 2.3 < y0:
                continue
            u = np.sort([(np.array([x0, z0]) - q) @ t, (np.array([x1, z1]) - q) @ t])
            if u[0] < half - 0.05 and u[1] > -half + 0.05:
                return True
        return False


def on_front(T, U, n, us, y, q, reach=9.0):
    """Where a front stands at us[0] (m along it) and height y: q moved along its normal n to the foremost of its walls there; the other places count where they stand
    less than 0.45 m further out. A front takes in walls that stand a little behind each other and bent ones (planar_groups), q lies on its first wall: doors stood
    up to a metre before theirs, balconies half in the house (w20)."""
    a, b, c, d = U[:, 1] - U[:, 0], T[:, 1, 1] - T[:, 0, 1], U[:, 2] - U[:, 0], T[:, 2, 1] - T[:, 0, 1]
    det, out = a * d - b * c, None
    ok = np.abs(det) > 1e-9
    for u in us:
        e, f = u - U[ok, 0], y - T[ok, 0, 1]
        v, w = (e * d[ok] - f * c[ok]) / det[ok], (a[ok] * f - b[ok] * e) / det[ok]
        k = np.flatnonzero(np.minimum(np.minimum(v, w), 1 - v - w) > -1e-3)
        P = T[ok][k][:, :, [0, 2]]
        far = (P[:, 0] + (P[:, 1] - P[:, 0]) * v[k, None] + (P[:, 2] - P[:, 0]) * w[k, None] - q) @ n
        far = far[np.abs(far) < reach]
        if out is None and len(far):
            out = most = float(far.max())
        elif out is not None and len(far) and far.max() < most + 0.45:
            out = max(out, float(far.max()))
    return q if out is None else q + n * out


class Cover:
    """What the ground is before a door: cover_base.bin (cover/install.mjs --base), the measured cover without the paths to the doors."""

    def __init__(self):
        f = os.path.join(ROOT, 'data-raw/grass/cover_base.bin')
        self.a = np.fromfile(f, np.uint8).reshape(6000, 5000) if os.path.exists(f) else None

    def soft(self, q, n):
        if self.a is None:
            return False
        c = []
        for d in (0.75, 1.25, 1.75):
            i, j = int((q[0] + n[0] * d + 1250) * 2), int((q[1] + n[1] * d + 1500) * 2)
            c.append(0 <= i < 5000 and 0 <= j < 6000 and int(self.a[j, i]) in SOFT)
        return sum(c) >= 2


class Doors:
    def __init__(self, all_b, todo, ways, terrain, fp_tree):
        self.list = load()
        self.of = assign(self.list, all_b, todo)
        self.taken, self.cover = Taken(), Cover()
        self.ways, self.terrain, self.fp_tree, self.all_b = ways, terrain, fp_tree, all_b
        by = defaultdict(list)
        for w, ln in zip(ways.ways, ways.lines):
            if w.get('name'):
                by[plain(w['name'])].append(ln)
        self.street = {k: shapely.MultiLineString(v) for k, v in by.items()}

    def walls(self, T, Um, pid, vertical, nsum, tan, fp, bays):
        """Outer walls that stand on the ground: [{plane, o, t, n, L, bay, nb, ang}], bays {plane: (bay width, count)}."""
        out, rim = [], shapely.union_all([g.boundary for g in shapely.get_parts(fp) if g.geom_type == 'Polygon']).buffer(0.7)
        self.house = T[vertical]
        for p in np.unique(pid[vertical]):
            m = (pid == p) & vertical
            Tp, Up = T[m], Um[m]
            L = float(Up.max())
            if L < 1.2 or np.ptp(Tp[:, :, 1]) < 2.3:
                continue
            low = Tp[:, :, 1] < Tp[:, :, 1].min() + 0.5
            if (Tp[:, :, 1] - self.terrain.height(Tp[:, :, 0], Tp[:, :, 2]))[low].min() > 0.6:      # over an arcade, a set-back ground floor
                continue
            n = nsum[p] / max(np.linalg.norm(nsum[p]), 1e-9)
            t = tan[p]
            o = np.array([Tp[0, 0, 0], Tp[0, 0, 2]]) - t * Up[0, 0]
            mid = o + t * (L / 2)
            if fp.contains(Point(*(mid + n * 0.6))):
                n = -n
            line = LineString([o, o + t * L])
            if line.intersection(rim).length < min(1.2, 0.8 * L):      # a wall between two parts of the house, a higher part's side
                continue
            bay, nb = bays.get(int(p), (0.0, 0))
            out.append({'p': int(p), 'o': o, 't': t, 'n': n, 'L': L, 'bay': bay, 'nb': nb, 'T': Tp, 'U': Up, 'ang': math.atan2(n[0], -n[1]), 'poly': None,
                        'line': line})
        return out

    def outline(self, w):
        if w['poly'] is None:
            try:
                w['poly'] = shapely.union_all([Polygon(np.column_stack([w['U'][k], w['T'][k, :, 1]])).buffer(0.01) for k in range(len(w['T']))])
            except Exception:       # (a broken triangle: no door on this wall)
                w['poly'] = Polygon()
            shapely.prepare(w['poly'])
        return w['poly']

    def fits(self, w, u, width, bi, fp, top, loose):
        """The sill's height for a door with its middle at u, or None. top: the floor line over the storey (None: no windows above)."""
        o, t, n = w['o'], w['t'], w['n']
        q = o + t * u
        sp = np.array([q + n * 0.5 + t * s for s in (-0.5, 0.0, 0.5)])
        g = self.terrain.height(sp[:, 0], sp[:, 1])
        y = float(g.min()) - 0.04
        f = float(self.terrain.height(*(q + n * 2.5).reshape(2, 1))[0])
        if np.ptp(g) > (1.0 if loose else 0.6) or abs(f - float(g.mean())) > (1.6 if loose else 0.9):
            return self.no('slope')
        if top is not None and y + 2.3 > top + (0.5 if loose else -0.1):
            return self.no('storey')
        if not self.outline(w).contains(shapely.box(u - width / 2, y + (0.3 if loose else 0.1), u + width / 2, y + 2.3)):
            return self.no('no wall')
        for d in (0.4, 1.1):        # a neighbour's wall right in front, or the house's own
            p = Point(*(q + n * d))
            if fp.contains(p) or any(int(h) != bi and self.all_b[int(h)]['fp'].contains(p) for h in self.fp_tree.query(p)):
                return self.no('neighbour')
        return self.no('taken') if self.taken.at(q, t, y, width / 2) else y

    def cornered(self, w, q, width, bi, fp):
        """Does another wall stand out less than CORNER beside the door (an inner corner)? Then another bay is better, if there is one (w19: 110 of 4,834 doors)."""
        for side in (-1, 1):
            for off in (0.05, CORNER / 2, CORNER):
                P = [Point(*(q + w['t'] * side * (width / 2 + off) + w['n'] * d)) for d in (0.25, 0.5)]
                if all(fp.contains(p) or any(int(h) != bi and self.all_b[int(h)]['fp'].contains(p) for h in self.fp_tree.query(p)) for p in P):
                    return True
        return False

    def no(self, why):
        self.why[why] += 1

    def place(self, bi, fp, walls, finfo, shop_bays, seed):
        """Doors of one house: ([(x, y, z, heading, width, entrance or -1, side of its number plate)], {plane: bool per bay}, [(entrance, why not)])."""
        doors, marks, missing, used = [], {}, [], []
        ents = self.of.get(bi, [])

        def top(w):
            return float(finfo['base'][w['p']] + finfo['plinth'][w['p']]) if w['nb'] else None

        def options(w, u0, span):
            if w['nb']:
                k0 = int(np.clip(u0 // w['bay'], 0, w['nb'] - 1))
                for k in range(max(0, k0 - 4), min(w['nb'], k0 + 5)):
                    u = (k + 0.5) * w['bay']
                    if abs(u - u0) <= max(span, w['bay']) and not (w['p'] in shop_bays and shop_bays[w['p']][k]):
                        yield k, u
            else:
                lo, hi = 0.75, w['L'] - 0.75
                if hi >= lo:
                    c = float(np.clip(u0, lo, hi))
                    for d in (0, 0.6, -0.6, 1.2, -1.2, 2, -2, 3, -3):
                        if lo <= c + d <= hi:
                            yield -1, c + d

        def best(p, street, plain_door):
            found, self.why = None, defaultdict(int)
            near = sorted(((w['line'].distance(p), i) for i, w in enumerate(walls)))
            if not near:
                return None
            w = walls[near[0][1]]         # behind a shop window: the shop has the door, not the next wall round the corner
            u0 = int(np.clip(((np.array([p.x, p.y]) - w['o']) @ w['t']) // max(w['bay'], 1.0), 0, max(w['nb'] - 1, 0)))
            shop = w['p'] in shop_bays and bool(shop_bays[w['p']][u0])
            for loose in (False, True):
                for d, i in near:
                    w = walls[i]
                    if d > near[0][0] + 6.0 or (found and d >= found[0]) or loose and plain_door:
                        break
                    if shop and d > near[0][0] + 2.0:
                        self.why['shop'] += 1000
                        break
                    u0 = float((np.array([p.x, p.y]) - w['o']) @ w['t'])
                    for k, u in options(w, u0, 5.0):
                        q = w['o'] + w['t'] * u
                        if any(math.dist(q, z) < 1.4 for z in used):
                            continue
                        s = d + abs(u - u0) + (2.0 if loose else 0.0)
                        if found and s >= found[0]:
                            continue
                        if self.cover.soft(q, w['n']):
                            s += 0.8
                        g = self.street.get(street)
                        if g is not None:
                            c = shapely.get_coordinates(nearest_points(Point(*q), g)[1])[0] - q
                            r = np.hypot(*c)
                            if r > 80 or c @ w['n'] < 0.3 * r:
                                s += 1.5
                        if found and s >= found[0]:
                            continue
                        width = min(PLAIN_WIDTH if plain_door else WIDTH, max(w['bay'] - 0.1, 0.9) if w['nb'] else 9.0)
                        if self.cornered(w, q, width, bi, fp):
                            s += 2.5
                        if found and s >= found[0]:
                            continue
                        y = self.fits(w, u, width, bi, fp, top(w), loose)
                        if y is not None:
                            found = (s, w, k, u, y, width, q)
                if found:
                    return found
            return None

        def put(f, e):
            _, w, k, _, y, width, q = f
            used.append(q)
            r = on_front(self.house, (self.house[:, :, [0, 2]] - q) @ w['t'], w['n'], (0.0,), y + 1.0, q, 1.2) + w['n'] * 0.01      # (of all walls of the house: another may stand before this one)
            side = 0          # the number plate: right of the door, else left, where there is wall for it (0: over the door); seen from its heading
            for s in (1, -1):
                v = f[3] + s * (width / 2 + 0.21) * (1 if w['t'] @ (math.cos(w['ang']), math.sin(w['ang'])) > 0 else -1)
                if self.outline(w).contains(shapely.box(v - 0.12, y + 1.6, v + 0.12, y + 2.2)) and not self.taken.at(w['o'] + w['t'] * v, w['t'], y + 1.6, 0.12):
                    side = s
                    break
            doors.append((float(r[0]), y, float(r[1]), w['ang'], width, e, side))
            if k >= 0:
                marks.setdefault(w['p'], np.zeros(w['nb'], bool))[k] = True

        for e in ents:
            x, z, street, *_ = self.list[e]
            f = best(Point(x, z), street, False)
            if f is None:
                missing.append((e, max(self.why, key=self.why.get) if self.why else 'no bay' if walls else 'no walls'))
            else:
                put(f, e)
        if not ents and walls:
            i = self.ways.tree.nearest(fp)
            ln = self.ways.lines[int(i)]
            if fp.distance(ln) < 30:
                f = best(nearest_points(fp, ln)[0], '', True)
                if f is not None:
                    put(f, -1)
        return doors, marks, missing
