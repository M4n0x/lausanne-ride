"""Ground floors as they are (wave 19): shop windows only where a shop is.

swissBUILDINGS3D merges whole blocks into one building with fronts of up to 60 m. One shop anywhere in it used to turn the nearest
front, from corner to corner, into shop windows with awnings: 13.5 of 35.5 km had none in reach (report 27, Rue de Genève). Now the shop has its own bays:
those behind its panel (public/data/signs/shopfronts.json, measured on the drawn walls), or, for a shop on the map that has no panel, the
bays within REACH_ALONG of its point on the nearest street front. The other bays get the ground floor of the house (windows, street doors).
`python pipeline/buildings/fronts_audit.py` counts what is left.
"""
import json
import os
import re

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
AMENITY = {'restaurant', 'cafe', 'bar', 'fast_food', 'pub', 'pharmacy', 'bank', 'ice_cream', 'post_office', 'cinema', 'theatre', 'nightclub',
           'marketplace', 'bureau_de_change', 'library', 'money_transfer', 'food_court', 'biergarten'}
SHUT = {'no', 'vacant', 'disused', 'closed'}
REACH_IN = 14.0       # m from a shop's point on the map to the front it opens on
REACH_ALONG = 3.6     # m to either side of it: a small shop
SAME = 25.0           # m: a panel of the same name this near is that shop's front


def _key(name):
    return re.sub(r'[^a-z0-9]', '', (name or '').lower())


def by_hand():
    with open(os.path.join(ROOT, 'pipeline', 'buildings', 'ground_hand.json')) as f:
        return json.load(f)


def no_window(name, x, z, hand):
    """A shop or restaurant that has no shop window (ground_hand.json)."""
    return any(_key(h['name']) in _key(name) and (x - h['at'][0]) ** 2 + (z - h['at'][1]) ** 2 < 225 for h in hand['no_window'])


def street_level(tags):
    """Is it (also) on the ground floor, as far as the map says?"""
    lv = str(tags.get('level', '')).replace(',', ';')
    return not lv or any(v.strip() in ('0', '0.0') or re.fullmatch(r'-\d+-[0-9]+|0-\d+', v.strip()) for v in lv.split(';'))


class Shops:
    """Where shops are: the panels of the signs layer (lines) and the shops of the map without one (points)."""

    def __init__(self, local, panels=None, nodes=None):
        """local(lon, lat) -> x, z. panels / nodes: for the tests; else from the files."""
        if panels is None:
            p = os.path.join(ROOT, 'public/data/signs/shopfronts.json')
            panels = json.load(open(p))['shopfronts'] if os.path.exists(p) else []
        if nodes is None:
            nodes = [e for e in json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))['elements'] if e['type'] == 'node' and 'lat' in e]
        hand = by_hand()
        panels = [f for f in panels if not no_window(f.get('name'), f['x0'], f['z0'], hand)]
        self.panels = [LineString([(f['x0'], f['z0']), (f['x1'], f['z1'])]) for f in panels]
        self.ptree = shapely.STRtree(self.panels)
        names = [_key(f.get('name')) for f in panels]
        self.points = []
        for e in nodes:
            t = e.get('tags', {})
            if not (t.get('shop', 'no') not in SHUT or t.get('amenity') in AMENITY) or not street_level(t):
                continue
            q = Point(*local(e['lon'], e['lat']))
            k = _key(t.get('name') or t.get('brand'))
            if no_window(t.get('name'), q.x, q.y, hand):
                continue
            if k and any(names[int(i)] == k for i in self.ptree.query(q, predicate='dwithin', distance=SAME)):
                continue
            self.points.append(q)
        self.tree = shapely.STRtree(self.points)

    def bays(self, fp, segs, counts):
        """{index of a front: bool per bay} of one building. segs = its street fronts (LineStrings from u = 0 on), counts = bays of each."""
        out = {}

        def put(k, a, b):
            """Bays of front k that the stretch a..b (m along it) covers by half a metre or more."""
            n, w = int(counts[k]), segs[k].length / int(counts[k])
            on = out.setdefault(k, np.zeros(n, bool))
            e = np.arange(n) * w
            on |= np.minimum(e + w, b) - np.maximum(e, a) > min(0.5, 0.5 * (b - a))
        for k, s in enumerate(segs):
            c = np.asarray(s.coords)
            d = (c[-1] - c[0]) / max(s.length, 1e-9)
            for i in self.ptree.query(s, predicate='dwithin', distance=3.2):
                p = np.asarray(self.panels[int(i)].coords)
                e = (p[-1] - p[0]) / max(self.panels[int(i)].length, 1e-9)
                if abs(float(e @ d)) < 0.94 or abs(float((p.mean(axis=0) - c[0]) @ np.array([-d[1], d[0]]))) > 3.2:
                    continue
                a, b = sorted(float((q - c[0]) @ d) for q in (p[0], p[-1]))
                if min(b, s.length) - max(a, 0) > 0.5:
                    put(k, a, b)
        if len(segs):
            for i in self.tree.query(fp.buffer(2.0), predicate='intersects'):
                q = self.points[int(i)]
                d = np.array([s.distance(q) for s in segs])
                k = int(np.argmin(d))
                if d[k] > REACH_IN:
                    continue
                m = segs[k].project(q)
                if any(self.panels[int(j)].distance(segs[k].interpolate(m)) < 1.0 for j in self.ptree.query(segs[k].interpolate(m), predicate='dwithin', distance=1.0)):
                    continue                                    # another shop's window is there already
                put(k, max(0.0, m - REACH_ALONG), min(segs[k].length, m + REACH_ALONG))
        return {k: v for k, v in out.items() if v.any()}


class Fronts:
    """Measured ground floors: walls under gardens (garden_fronts.json) and open gateways (gates.json)."""

    def __init__(self, gardens=None, gates=None):
        here = os.path.join(ROOT, 'pipeline', 'buildings')
        gardens = json.load(open(os.path.join(here, 'garden_fronts.json')))['fronts'] if gardens is None else gardens
        gates = json.load(open(os.path.join(here, 'gates.json')))['gates'] if gates is None else gates
        self.gardens = [(LineString(np.reshape(g['l'], (2, 2))), g['y'], g['w']) for g in gardens]
        self.gtree = shapely.STRtree([g[0] for g in self.gardens])
        self.open = []                       # the bay behind the front, and its back wall
        for g in gates:
            if g['do'] == 'open':
                a, b = np.reshape(g['l'], (2, 2))
                t = (b - a) / np.hypot(*(b - a))
                i = -np.array([t[1], -t[0]])
                self.open.append((Polygon([a - i * 1.2, b - i * 1.2, b + i * g['d'], a + i * g['d']]), LineString([a + i * g['d'], b + i * g['d']])))
        self.otree = shapely.STRtree([o[0] for o in self.open])

    def low(self, T, pid, vertical, info, hand=None):
        """{plane: y} of the fronts with a plain ground floor (ground_hand.json): y = the floor line next to the height given there."""
        out = {}
        for h in by_hand()['plain'] if hand is None else hand:
            q = np.reshape(h['l'], (2, 2))
            n = float(np.hypot(*(q[1] - q[0])))
            e = (q[1] - q[0]) / n
            for p in np.unique(pid[vertical]):
                r = T[(pid == p) & vertical].reshape(-1, 3)[:, [0, 2]] - q[0]
                if np.abs(r @ np.array([-e[1], e[0]])).max() < 0.4 and (r @ e).max() > 0.5 and (r @ e).min() < n - 0.5:
                    b, k = float(info['base'][p] + info['plinth'][p]), float(info['pitch'][p])
                    out[int(p)] = b + k * round((h['y'] - b) / k)
        return out

    def gateways(self, fp, gap):
        """The bays of the gateways in this house, without what is open already."""
        out = []
        for i in self.otree.query(fp, predicate='intersects'):
            q = self.open[int(i)][0].intersection(fp)
            if q.area > 3.0 and (gap is None or q.intersection(gap).area < 0.3 * q.area):
                out += [p for p in shapely.get_parts(q) if p.geom_type == 'Polygon' and p.area > 3.0]
        return out

    def plain(self, fp, T, pid, vertical):
        """{plane: 'concrete' | 'masonry'}: walls under a garden, back walls of gateways: no windows, doors, shutters or awnings on them."""
        g = [self.gardens[int(i)] for i in self.gtree.query(fp.buffer(1.0), predicate='intersects')]
        g += [(self.open[int(i)][1], None, 'concrete') for i in self.otree.query(fp, predicate='intersects')]
        out = {}
        if not g:
            return out
        for p in np.unique(pid[vertical]):
            V = T[(pid == p) & vertical].reshape(-1, 3)
            c, top = V[:, [0, 2]], float(V[:, 1].max())
            i, j = np.argmin(c @ (d := np.ptp(c, axis=0) * [1, np.sign(np.cov(c.T)[0, 1]) or 1])), np.argmax(c @ d)
            L = float(np.hypot(*(c[j] - c[i])))
            if L < 0.3:
                continue
            for ln, y, what in g:
                q = np.asarray(ln.coords)
                e = (q[1] - q[0]) / ln.length
                r = (c[[i, j]] - q[0]) @ np.array([-e[1], e[0]])
                a, b = sorted((c[[i, j]] - q[0]) @ e)
                if np.abs(r).max() < 0.7 and min(b, ln.length) - max(a, 0.0) > 0.6 * L and (y is None or top < y + 1.5):
                    out[int(p)] = what
                    break
        return out


def split_bays(T, pid, vertical, U, arrays, shop):
    """Cut the walls of the planes in `shop` {plane: bool per bay} upright where shop bays end. U = bay units per vertex, arrays =
    [(array, per vertex?)]. Returns (T, pid, vertical, U, arrays, on) with on = the triangles that stand in shop bays."""
    idx, W, on = [], [], []
    for k in range(len(T)):
        b = shop.get(int(pid[k])) if vertical[k] else None
        if b is None or b.all():
            idx.append(k)
            W.append(np.eye(3))
            on.append(b is not None)
            continue
        ends = np.flatnonzero(np.diff(b.astype(int))) + 1.0
        for lo, hi in zip(np.r_[-1e9, ends], np.r_[ends, 1e9]):
            q = _clip(_clip(np.eye(3), U[k] - lo), hi - U[k]) if len(ends) else np.eye(3)
            if len(q) < 3:
                continue
            state = bool(b[int(np.clip(np.floor((max(lo, 0.0) + min(hi, float(len(b)))) / 2), 0, len(b) - 1))])
            for i in range(1, len(q) - 1):
                w = np.array([q[0], q[i], q[i + 1]])
                if abs(np.linalg.det(w)) < 1e-7:
                    continue
                idx.append(k)
                W.append(w)
                on.append(state)
    idx, W = np.array(idx), np.array(W)
    lerp = lambda A: np.einsum('kij,kj...->ki...', W, A[idx])  # noqa: E731
    return lerp(T), pid[idx], vertical[idx], lerp(U), [lerp(A) if v else A[idx] for A, v in arrays], np.array(on, bool)


def _clip(poly, f):
    """The part of a polygon in barycentric coordinates where the linear function with corner values f is >= 0."""
    if len(poly) < 3:
        return np.zeros((0, 3))
    f = np.asarray(f, float)
    v = poly @ f
    out = []
    for i in range(len(poly)):
        j = (i + 1) % len(poly)
        if v[i] >= 0:
            out.append(poly[i])
        if v[i] * v[j] < 0:
            t = v[i] / (v[i] - v[j])
            out.append(poly[i] * (1 - t) + poly[j] * t)
    return np.array(out).reshape(-1, 3)
