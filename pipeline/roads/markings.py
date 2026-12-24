#!/usr/bin/env python3
"""Swiss road markings (SSV chapter 6, VSS SN 640 850) from OSM -> public/data/roads/markings.json.gz.

Geometry comes from roads.json (the same centre lines the ribbons are built from), tags from the raw OSM
extract. Everything is laid out here in the local frame (x east, z south); the render side
(src/world/roads/markings.js) only drapes it on the terrain and merges it into the markings group.

  lines   [colour, width, dash, gap, wayId, x0, z0, x1, z1, ...]   dash 0 = continuous
  glyphs  [type, x, z, dx, dz, length, width, colour, wayId]        (x, z) = foot of the glyph,
          (dx, dz) = reading direction (the way the driver travels), length/width in m
  centre  way ids whose centre / lane lines are drawn here (the renderer skips its own centre line)
  colour  0 white, 1 yellow, 2 blue

What is painted (each checked against reference photos, reports/roads/ref/):
  6.17  yellow zebra crossings at OSM crossing nodes (marked / zebra / uncontrolled / traffic_signals)
        that no footway=crossing way already covers (those are painted from the way)
  6.03  white lane lines between lanes of the same direction (lanes:forward / lanes:backward)
  6.08  bus lanes: yellow broken line on the lane edge, yellow "BUS" (bus:lanes, psv:lanes, lanes:psv,
        lanes:bus, busway)
  6.09  cycle lanes: yellow broken line 1.5 m from the edge, yellow bicycle (cycleway=lane, :left/:right/:both)
  parking bays (parking:<side>=lane, parking:lane:<side>): white (paid), blue (blue zone), yellow (private);
        parking_space areas: outlines (yellow when private or for the disabled)
  6.10  stop lines (white, 0.5 m) at traffic signals with traffic_signals:direction
  6.13/6.14 give way: shark teeth + the long outlined triangle where a minor road meets a main road
  6.06  lane arrows from turn:lanes on approaches with 2+ lanes
  a crossing way that runs along inside a car park: a walkway of short bars over the whole lot
  zone 30 gateways: "30" + "ZONE" where a 30 km/h way starts from a 50 km/h one

    .venv/bin/python pipeline/roads/markings.py
"""
import collections
import gzip
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString, Polygon

sys.path.insert(0, os.path.dirname(__file__))
from common import OUT, RAW_OSM, r2  # noqa: E402

WHITE, YELLOW, BLUE = 0, 1, 2
CARRIAGEWAY = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service',
               'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk', 'trunk_link', 'road'}
MAJOR = {'primary': 5, 'secondary': 4, 'tertiary': 3, 'primary_link': 4, 'secondary_link': 3, 'tertiary_link': 3,
         'trunk': 6, 'trunk_link': 5, 'unclassified': 2, 'residential': 1, 'living_street': 0, 'service': 0,
         'busway': 2, 'road': 1}
PAINTED = {'asphalt', 'paved', 'concrete', None, ''}
SETT = {'sett', 'cobblestone', 'unhewn_cobblestone', 'stone', 'paving_stones', 'pebblestone'}


# ------------------------------------------------------------------------------------------ geometry
class Line:
    """Polyline helper: arc length, point / tangent at s, sub-line and lateral offset."""

    def __init__(self, pts):
        self.p = np.asarray(pts, dtype=float).reshape(-1, 2)
        d = np.diff(self.p, axis=0)
        self.seg = np.hypot(d[:, 0], d[:, 1])
        self.cum = np.concatenate([[0], np.cumsum(self.seg)])
        self.L = float(self.cum[-1])

    def at(self, s):
        s = min(max(s, 0.0), self.L)
        i = int(np.clip(np.searchsorted(self.cum, s, side='right') - 1, 0, len(self.seg) - 1))
        l = self.seg[i] or 1e-9
        f = (s - self.cum[i]) / l
        a, b = self.p[i], self.p[i + 1]
        t = (b - a) / l
        return a + (b - a) * f, t

    def sub(self, a, b, lat=0.0, step=None):
        """Points of the line between arc lengths a..b, shifted lat metres to the right (+)."""
        if b - a < 0.05:
            return []
        ss = [a] + [float(c) for c in self.cum if a < c < b] + [b]
        if step:
            dense = []
            for s0, s1 in zip(ss[:-1], ss[1:]):
                n = max(1, int(math.ceil((s1 - s0) / step)))
                dense += [s0 + (s1 - s0) * k / n for k in range(n)]
            ss = dense + [b]
        out = []
        for s in ss:
            p, t = self.at(min(max(s, 1e-4), self.L - 1e-4) if 0 < s < self.L else s)
            # averaged tangent at vertices (smooth offset round corners)
            p2, t2 = self.at(min(s + 0.5, self.L))
            p1, t1 = self.at(max(s - 0.5, 0))
            tt = t1 + t2
            n = np.hypot(*tt) or 1
            tt = tt / n
            out.append((p[0] - tt[1] * lat, p[1] + tt[0] * lat))   # right of travel = (-tz, tx)
        return out


def flat(pts):
    return [r2(v) for p in pts for v in p]


# ------------------------------------------------------------------------------------------ inputs
def load():
    roads = json.load(open(os.path.join(OUT, 'roads.json')))['ways']
    d = json.load(open(RAW_OSM))
    els = d['elements'] if isinstance(d, dict) else d
    wtags = {e['id']: e.get('tags', {}) for e in els if e['type'] == 'way'}
    ntags = {e['id']: e['tags'] for e in els if e['type'] == 'node' and e.get('tags')}
    spaces, lots = [], []
    from common import to_local
    for e in els:
        t = e.get('tags') or {}
        if e['type'] == 'way' and t.get('amenity') == 'parking_space' and len(e.get('geometry') or []) >= 4:
            g = e['geometry']
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            spaces.append((t, list(zip(x, z))))
        elif e['type'] == 'way' and t.get('amenity') == 'parking' and len(e.get('geometry') or []) >= 4 \
                and t.get('parking', 'surface') == 'surface' and not t.get('layer', '0').startswith('-'):
            g = e['geometry']
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            lots.append(Polygon(list(zip(x, z))).buffer(0))
    return roads, wtags, ntags, spaces, lots


def lanes_of(w, t):
    """(forward lanes, backward lanes) — forward on the right of the way direction (lat > 0)."""
    def num(k):
        try:
            return int(float(t.get(k, '').split(';')[0]))
        except ValueError:
            return None
    n = num('lanes')
    f, b = num('lanes:forward'), num('lanes:backward')
    if w['oneway']:     # untagged: two lanes only where two fit (a 5.5 m one-way street is one lane and its parking)
        return (n or f or max(1, int(w['width'] / 3.25 + 1e-6))), 0
    if f is None and b is None:
        n = n or max(2, round(w['width'] / 3.25))
        return max(1, n - n // 2), n // 2
    if f is None:
        f = max(1, (n or b + 1) - b)
    if b is None:
        b = max(0, (n or f + 1) - f)
    return f, b


def side_flags(t, key):
    """cycleway / busway / parking style keys -> set of sides with a lane ('right', 'left')."""
    out = set()
    v = t.get(key)
    if v in ('lane', 'opposite_lane'):
        out |= {'right', 'left'} if v == 'lane' else {'left'}
    for s in ('right', 'left'):
        if t.get(f'{key}:{s}') == 'lane':
            out.add(s)
    if t.get(f'{key}:both') == 'lane':
        out |= {'right', 'left'}
    return out


def bus_sides(t, oneway):
    """Sides with a bus lane: 'right' = forward rightmost lane, 'left' = backward rightmost lane."""
    out = set()
    for k in ('bus:lanes', 'psv:lanes', 'bus:lanes:forward', 'psv:lanes:forward'):
        v = t.get(k, '').split('|')
        if v and v[-1].startswith('designated'):
            out.add('right')
    for k in ('bus:lanes:backward', 'psv:lanes:backward'):
        v = t.get(k, '').split('|')
        if v and v[-1].startswith('designated'):
            out.add('left')
    for k in ('lanes:psv:forward', 'lanes:bus:forward'):
        if t.get(k, '0') not in ('0', ''):
            out.add('right')
    for k in ('lanes:psv:backward', 'lanes:bus:backward'):
        if t.get(k, '0') not in ('0', ''):
            out.add('left')
    if oneway and (t.get('lanes:psv', '0') not in ('0', '') or t.get('lanes:bus', '0') not in ('0', '')):
        out.add('right')
    if t.get('busway') == 'lane':
        out.add('right')
        if not oneway:
            out.add('left')
    for s in ('right', 'left'):
        if t.get(f'busway:{s}') == 'lane':
            out.add(s)
    return out


def speed(t):
    try:
        return int(t.get('maxspeed', '').split()[0])
    except (ValueError, IndexError):
        return None


# ------------------------------------------------------------------------------------------ build
def main():
    roads, wtags, ntags, spaces, lots = load()
    lines, glyphs, centre = [], [], []
    st = collections.Counter()

    def line(col, width, dash, gap, wid, pts):
        if len(pts) >= 2:
            lines.append([col, width, dash, gap, wid] + flat(pts))

    # yellow crossings (ways and nodes): glyphs keep 3 m clear of them
    zebras = []
    for w in roads:
        if w.get('footway') == 'crossing' and w.get('marked'):
            ln0 = Line(w['pts'])
            for k in range(int(ln0.L // 1.5) + 1):
                zebras.append(ln0.at(k * 1.5)[0])
    for w in roads:
        for k, n in enumerate(w['nodes']):
            nt = ntags.get(n, {})
            # crossings, and the stop lines at signals (arrows stand behind them)
            if nt.get('highway') == 'crossing' or (nt.get('highway') == 'traffic_signals' and
                                                   nt.get('traffic_signals:direction') in ('forward', 'backward')):
                zebras.append(np.array(w['pts'][2 * k:2 * k + 2], dtype=float))
    from scipy.spatial import cKDTree
    ztree = cKDTree(np.array(zebras)) if zebras else None

    def clear(p, t, length, width):
        """True if the glyph's footprint (foot p, direction t) stays 3 m off every crossing."""
        if ztree is None:
            return True
        c = np.asarray(p) + np.asarray(t) * length / 2
        r = math.hypot(length / 2, width / 2) + 3.0 + 2.0      # + half the crossing's 4 m stripes
        return not ztree.query_ball_point(c, r)

    placed = collections.defaultdict(list)      # 10 m grid of placed glyph discs (no glyph on another)

    def overlap(a, b):
        """Oriented rectangles (cx, cz, tx, tz, half length, half width) intersect? (separating axes)"""
        d = (b[0] - a[0], b[1] - a[1])
        for o in (a, b):
            for ax in ((o[2], o[3]), (-o[3], o[2])):
                ra = abs(a[4] * (a[2] * ax[0] + a[3] * ax[1])) + abs(a[5] * (-a[3] * ax[0] + a[2] * ax[1]))
                rb = abs(b[4] * (b[2] * ax[0] + b[3] * ax[1])) + abs(b[5] * (-b[3] * ax[0] + b[2] * ax[1]))
                if abs(d[0] * ax[0] + d[1] * ax[1]) > ra + rb:
                    return False
        return True

    def free(box):
        i, j = int(box[0] // 10), int(box[1] // 10)
        return not any(overlap(box, q) for di in (-1, 0, 1) for dj in (-1, 0, 1) for q in placed[(i + di, j + dj)])

    def glyph(typ, p, t, length, width, col, wid, force=False):
        tn = math.hypot(t[0], t[1]) or 1
        box = (p[0] + t[0] * length / 2, p[1] + t[1] * length / 2, t[0] / tn, t[1] / tn, length / 2 + 0.3, width / 2 + 0.3)
        if not force and (not clear(p, t, length, width) or (typ != 'tooth' and not free(box))):
            st['dropped:' + typ] += 1
            return False
        if typ != 'tooth':
            placed[(int(box[0] // 10), int(box[1] // 10))].append(box)
        glyphs.append([typ, r2(p[0]), r2(p[1]), round(float(t[0]), 4), round(float(t[1]), 4), r2(length), r2(width), col, wid])
        return True

    # a crossing mapped along inside a car park is a painted walkway from its stairs to the door: bars 1.8 m long over
    # the whole lot (Chemin de Roseneck, SWISSIMAGE), not a street's 4 m zebra cut down to the two aisles it meets.
    # way id 0: the renderer does not clip these to the drawn streets (the lot is bare ground)
    for w in roads:
        if w.get('footway') == 'crossing' and w.get('marked'):
            pts = list(zip(w['pts'][::2], w['pts'][1::2]))
            way = LineString(pts)
            if way.length > 12 and any(lot.intersection(way).length > 0.9 * way.length for lot in lots):
                line(YELLOW, 1.8, 0.5, 0.5, 0, pts)
                st['lotWalkways'] += 1

    lanes = {}          # way id -> (left edge, lane width, forward lanes, backward lanes) as painted
    cw = []
    for w in roads:
        if w['kind'] not in CARRIAGEWAY or w['tunnel'] or w.get('indoor') or w.get('area') or w['bridge']:
            continue
        if w['surface'] in SETT or (w['surface'] not in PAINTED and w['surface'] != 'asphalt'):
            continue
        if w['kind'] == 'service' and wtags.get(w['id'], {}).get('service') in ('driveway', 'parking_aisle', 'alley', 'drive-through'):
            continue
        cw.append(w)
    # node -> carriageway ways touching it (for junction trims / approaches)
    at_node = collections.defaultdict(list)
    for w in cw:
        for k, n in enumerate(w['nodes']):
            at_node[n].append((w, k))
    crossing_way_nodes = set()
    for w in roads:
        if w.get('footway') == 'crossing':
            crossing_way_nodes.update(w['nodes'])

    def junction_trim(w, k):
        """Clearance (m) around node k of w where lane paint stops: the widest other carriageway there."""
        others = [o for o, _ in at_node[w['nodes'][k]] if o is not w]
        if not others:
            return 0.0
        return max(o['width'] for o in others) / 2 + 1.5

    for w in cw:
        t = wtags.get(w['id'], {})
        ln = Line(w['pts'])
        if ln.L < 4:
            continue
        hw = w['width'] / 2
        wid = w['id']
        # arc length of each node, junction stops along the way
        node_s = [float(ln.cum[k]) for k in range(len(w['nodes']))]
        stops = []                     # (s, clearance) where longitudinal paint breaks
        for k in range(len(w['nodes'])):
            c = junction_trim(w, k)
            nt = ntags.get(w['nodes'][k], {})
            if c == 0 and nt.get('highway') == 'traffic_signals' and \
                    (nt.get('traffic_signals:direction') or nt.get('direction')) in ('forward', 'backward'):
                c = 1.0       # lane lines stop at the stop line (QA w9 stfrancois-30: bars crossed the dashes)
            if c > 0:
                stops.append((node_s[k], c))
        a0 = max([c for s, c in stops if s < 0.1] + [0.0])
        a1 = ln.L - max([c for s, c in stops if s > ln.L - 0.1] + [0.0])
        mids = sorted((s, c) for s, c in stops if 0.1 <= s <= ln.L - 0.1)

        def runs(a, b, pad=0.0):
            """[a, b] split at mid-way junctions."""
            out, cur = [], a + pad
            for s, c in mids:
                if s - c > cur:
                    out.append((cur, s - c))
                cur = max(cur, s + c)
            if b - pad > cur:
                out.append((cur, b - pad))
            return [r for r in out if r[1] - r[0] > 3]

        fwd, bwd = lanes_of(w, t)
        nl = fwd + bwd
        cyc = side_flags(t, 'cycleway')
        if w['oneway'] and t.get('cycleway') == 'lane':
            cyc.discard('left')
        bus = bus_sides(t, w['oneway'])
        park = {s for s in ('right', 'left')
                if t.get(f'parking:{s}') == 'lane' or t.get('parking:both') == 'lane'
                or t.get(f'parking:lane:{s}') in ('parallel', 'marked') or t.get('parking:lane:both') in ('parallel', 'marked')}
        # lateral layout (lat > 0 = right): [left edge .. cycle .. parking .. lanes .. parking .. cycle .. right edge]
        CY, PK = 1.5, 2.0
        lo, hi = -hw, hw
        cyc_edge, park_band = {}, {}
        for s in ('left', 'right'):
            sg = 1 if s == 'right' else -1
            if s in park and nl and (hi - lo) - PK > nl * 2.5:   # what is left after the other side's bays
                park_band[s] = (hw - PK, hw) if sg > 0 else (-hw, -hw + PK)
                if sg > 0:
                    hi -= PK
                else:
                    lo += PK
            if s in cyc and (hi - lo) - CY >= nl * 2.25:
                if sg > 0:
                    cyc_edge[s] = hi - CY
                    hi -= CY
                else:
                    cyc_edge[s] = lo + CY
                    lo += CY
        if nl == 0:
            continue
        lw = (hi - lo) / nl
        # lanes left -> right: bwd lanes (travel against the way), then fwd lanes
        bounds = [lo + lw * i for i in range(nl + 1)]
        lanes[wid] = (lo, lw, fwd, bwd)
        painted_centre = False
        motor_main = w['kind'] in MAJOR and MAJOR[w['kind']] >= 3
        multi = fwd >= 2 or bwd >= 2
        if (motor_main or multi) and w['width'] >= 5.5 and t.get('lane_markings') != 'no' and w.get('laneMarkings') is not False:
            for i in range(1, nl):
                lat = bounds[i]
                is_centre = (i == bwd and bwd > 0)
                for a, b in runs(a0, a1, 2.0):
                    line(WHITE, 0.15 if is_centre else 0.13, 3.0, 6.0 if not is_centre else 5.0, wid, ln.sub(a, b, lat, 2.0))
                painted_centre = painted_centre or is_centre
                st['laneLines'] += 1
            if painted_centre or nl >= 2:
                centre.append(wid)
        # bus lanes
        for s in bus:
            if s == 'left' and w['oneway'] and 'left' not in {k[7:] for k in t if k.startswith('busway:')}:
                continue
            sg = 1 if s == 'right' else -1
            n_dir = fwd if sg > 0 else bwd
            if s == 'left' and w['oneway']:
                n_dir = 1
            if n_dir < 1 or (n_dir == 1 and nl == 1 and not w['oneway']):
                continue
            edge = (hi - lw) if sg > 0 else (lo + lw)
            for a, b in runs(a0, a1, 2.0):
                line(YELLOW, 0.2, 4.0, 1.5, wid, ln.sub(a, b, edge, 2.0))
                # BUS every ~70 m, reading in the bus's direction of travel
                L = b - a
                n = max(1, int(L // 70))
                for k in range(n):
                    sm = a + L * (k + 0.5) / n
                    p, tt = ln.at(sm)
                    lc = edge + sg * lw / 2
                    q = (p[0] - tt[1] * lc, p[1] + tt[0] * lc)
                    d = tt if sg > 0 else -tt
                    q = (q[0] - d[0] * 1.2, q[1] - d[1] * 1.2)
                    glyph('BUS', q, d, 2.4, min(2.0, lw * 0.7), YELLOW, wid)
            st['busLanes'] += 1
        # cycle lanes
        for s, edge in cyc_edge.items():
            sg = 1 if s == 'right' else -1
            # a left lane carries the opposite direction, except a with-flow lane on a one-way street
            contra = s == 'left' and (not w['oneway'] or t.get('cycleway:left:oneway') == '-1'
                                      or t.get('cycleway') == 'opposite_lane')
            for a, b in runs(a0, a1, 1.0):
                line(YELLOW, 0.13, 1.0, 1.0, wid, ln.sub(a, b, edge, 2.0))
                L = b - a
                n = max(1, int(L // 90))
                for k in range(n):
                    sm = a + min(6.0, L / 2) + (L - min(12.0, L)) * k / max(1, n - 1) if n > 1 else a + L / 2
                    p, tt = ln.at(sm)
                    lc = edge + sg * CY / 2
                    q = (p[0] - tt[1] * lc, p[1] + tt[0] * lc)
                    d = -tt if contra else tt
                    for sh in (0.0, 6.0, -6.0, 12.0):
                        if a + 2 < sm + sh < b - 2:
                            p, tt = ln.at(sm + sh)
                            q = (p[0] - tt[1] * lc, p[1] + tt[0] * lc)
                            if glyph('bike', q, -tt if contra else tt, 1.7, 1.0, YELLOW, wid):
                                break
            st['cycleLanes'] += 1
        # parking bays (parallel, 5.5 m)
        for s, (b0, b1) in park_band.items():
            sg = 1 if s == 'right' else -1
            fee = t.get(f'parking:{s}:fee') or t.get('parking:both:fee') or t.get(f'parking:condition:{s}') or ''
            access = t.get(f'parking:{s}:access') or t.get('parking:both:access') or ''
            zone = any('zone' in k or 'disc' in str(v) for k, v in t.items() if k.startswith('parking'))
            col = YELLOW if access in ('private', 'customers', 'delivery') else (
                WHITE if fee in ('yes', 'ticket') else BLUE if zone or speed(t) == 30 else WHITE)
            inner = b0 if sg > 0 else b1
            for a, b in runs(a0, a1, 3.0):
                n = int((b - a) // 5.5)
                if n < 1:
                    continue
                a2 = a + ((b - a) - n * 5.5) / 2
                line(col, 0.12, 0, 0, wid, ln.sub(a2, a2 + n * 5.5, inner, 2.0))
                # the bays are taken: no stencil (ZONE 30, triangles) is painted over them (QA w9 slopes-19)
                for k in range(n):
                    p, tt = ln.at(a2 + (k + 0.5) * 5.5)
                    lc = (b0 + b1) / 2
                    bx = (p[0] - tt[1] * lc, p[1] + tt[0] * lc, tt[0], tt[1], 2.75 + 0.3, abs(b1 - b0) / 2 + 0.3)
                    placed[(int(bx[0] // 10), int(bx[1] // 10))].append(bx)
                for k in range(n + 1):
                    p, tt = ln.at(a2 + k * 5.5)
                    nx, nz = -tt[1], tt[0]
                    line(col, 0.12, 0, 0, wid, [(p[0] + nx * b0, p[1] + nz * b0), (p[0] + nx * b1, p[1] + nz * b1)])
                st['parkingBays'] += n
        # lane arrows from turn:lanes (approach = end of the way for forward lanes, start for backward)
        for dirn, key, n_dir in (('f', 'turn:lanes:forward', fwd), ('b', 'turn:lanes:backward', bwd), ('f', 'turn:lanes', fwd if w['oneway'] else 0)):
            v = t.get(key)
            if not v or n_dir < 2:
                continue
            vals = v.split('|')
            if len(vals) != n_dir:
                continue
            end_clear = (ln.L - a1) if dirn == 'f' else a0
            for i, code in enumerate(vals):
                code = arrow_code(code)
                if not code:
                    continue
                # lane i counted from the left of the travel direction
                if dirn == 'f':
                    lc = lo + lw * (bwd + i + 0.5)
                else:
                    lc = lo + lw * (bwd - 1 - i + 0.5)
                for tries in ((8.0, 14.0, 20.0), (30.0, 36.0)):
                    for back in tries:                    # behind any crossing in front of the stop line
                        sm = (ln.L - end_clear - back) if dirn == 'f' else (end_clear + back)
                        if not (a0 + 6 < sm < a1 - 1) or (back > 25 and ln.L < 60):
                            continue
                        p, tt = ln.at(sm)
                        q = (p[0] - tt[1] * lc, p[1] + tt[0] * lc)
                        d = tt if dirn == 'f' else -tt
                        q = (q[0] - d[0] * 5.0, q[1] - d[1] * 5.0)     # glyph foot: the arrow ends at sm
                        if glyph('arrow' + code, q, d, 5.0, min(1.6, lw * 0.55), WHITE, wid):
                            st['arrows'] += 1
                            break
        # stop lines at traffic signals (the signal node sits on the stop line)
        for k, n in enumerate(w['nodes']):
            nt = ntags.get(n, {})
            if nt.get('highway') != 'traffic_signals':
                continue
            dr = nt.get('traffic_signals:direction') or nt.get('direction')
            if dr not in ('forward', 'backward'):
                continue
            s = node_s[k]
            p, tt = ln.at(s)
            if w['oneway']:
                l0, l1 = lo, hi
            elif dr == 'forward':
                l0, l1 = lo + lw * bwd, hi
            else:
                l0, l1 = lo, lo + lw * bwd
            nx, nz = -tt[1], tt[0]
            line(WHITE, 0.5, 0, 0, wid, [(p[0] + nx * (l0 + 0.2), p[1] + nz * (l0 + 0.2)), (p[0] + nx * (l1 - 0.2), p[1] + nz * (l1 - 0.2))])
            st['stopLines'] += 1
        # zebra crossings at crossing nodes on this way
        for k, n in enumerate(w['nodes']):
            nt = ntags.get(n, {})
            if nt.get('highway') != 'crossing' or n in crossing_way_nodes:
                continue
            c, mk = nt.get('crossing'), nt.get('crossing:markings')
            if mk == 'no' or c in ('unmarked', 'no', 'informal'):
                continue
            if not (c in ('marked', 'zebra', 'uncontrolled', 'traffic_signals') or mk in ('zebra', 'yes', 'zebra;yes')):
                continue
            s = node_s[k]
            if s < 1.0 or s > ln.L - 1.0:
                continue
            p, tt = ln.at(s)
            nx, nz = -tt[1], tt[0]
            e = hw - 0.3
            # stripes 0.5 m wide every metre, 4 m long (3 m on narrow streets), parallel to the traffic
            line(YELLOW, 4.0 if w['width'] >= 6 else 3.0, 0.5, 0.5, wid, [(p[0] - nx * e, p[1] - nz * e), (p[0] + nx * e, p[1] + nz * e)])
            st['zebraNodes'] += 1

    # give way where a minor road meets a main road (no signals): teeth across the incoming half + triangle
    for n, lst in at_node.items():
        if len(lst) < 2 or ntags.get(n, {}).get('highway') == 'traffic_signals':
            continue
        top = max(MAJOR.get(w['kind'], 0) for w, _ in lst)
        if top < 3:
            continue
        mains = [w for w, _ in lst if MAJOR.get(w['kind'], 0) == top]
        main_hw = max(w['width'] for w in mains) / 2
        for w, k in lst:
            rk = MAJOR.get(w['kind'], 0)
            if not (1 <= rk <= 2 and rk < top) or w['kind'].endswith('_link'):
                continue
            last = len(w['nodes']) - 1
            if k not in (0, last):
                continue
            t = wtags.get(w['id'], {})
            ln = Line(w['pts'])
            if ln.L < main_hw + 8:
                continue
            into = k == last                         # travelling along the way reaches the junction
            if w['oneway'] and not into:
                continue
            s = (ln.L - main_hw - 0.8) if into else (main_hw + 0.8)
            p, tt = ln.at(s)
            d = tt if into else -tt                  # travel direction toward the junction
            hw = w['width'] / 2
            # incoming half: right of travel
            if w['oneway']:
                l0, l1 = -hw + 0.3, hw - 0.3
            else:
                l0, l1 = 0.15, hw - 0.3
            nx, nz = -d[1], d[0]
            m = max(2, round((l1 - l0) / 0.9))               # 6.13: teeth 0.6 m wide, ~0.3 m apart
            for j in range(m):
                lat = l0 + (l1 - l0) * (j + 0.5) / m
                q = (p[0] + nx * lat, p[1] + nz * lat)
                glyph('tooth', q, (-d[0], -d[1]), 0.7, 0.6, WHITE, w['id'], True)
            st['giveWay'] += 1
            lc = (l0 + l1) / 2
            for back in (12.0, 18.0, 24.0):           # 6.14 announces the give-way line, clear of crossings
                if ln.L < main_hw + back + 8:
                    break
                s2 = s - back if into else s + back
                p2, _ = ln.at(s2)
                q = (p2[0] + nx * lc, p2[1] + nz * lc)
                if glyph('tri', q, d, 4.0, 1.1, WHITE, w['id']):
                    break

    # zone 30 gateways: a 30 way that starts where a >= 50 way ends
    for n, lst in at_node.items():
        sp = [(w, k, speed(wtags.get(w['id'], {}))) for w, k in lst]
        if not any(v and v >= 50 for _, _, v in sp):
            continue
        for w, k, v in sp:
            if v != 30 or k not in (0, len(w['nodes']) - 1):
                continue
            ln = Line(w['pts'])
            if ln.L < 25 or w['width'] < 4.5:
                continue
            t = wtags.get(w['id'], {})
            hw = w['width'] / 2
            start = k == 0
            if w['oneway'] and not start:
                continue          # one-way: traffic only enters at its start (QA w9 gare-12: text read backwards)
            # in the middle of the kerbside lane that enters the zone, never across a lane line
            lo, lw, fwd, bwd = lanes.get(w['id'], (-hw, w['width'], 1, 0) if w['oneway'] else (-hw, hw, 1, 1))
            mid = lo + lw * (fwd + bwd - 0.5) if start else -(lo + lw * 0.5)     # to the right of the driver
            wdt = min(2.4, lw - 0.7, 2 * (hw - abs(mid)) - 0.8)   # clear of the gutters (QA w9 ouchy-18)
            if wdt < 1.2:
                continue
            for back in (9.0, 15.0, 21.0):
                if back + 6 > ln.L:
                    break
                s = back if start else ln.L - back
                p, tt = ln.at(s)
                d = tt if start else -tt                   # entering the zone
                nx, nz = -d[1], d[0]
                q = (p[0] + nx * mid, p[1] + nz * mid)
                if not clear(q, d, 5.4, wdt):
                    continue
                # nothing painted under it (QA w11 ouchy-09: over the cycle-lane bike symbol)
                tn = math.hypot(d[0], d[1]) or 1
                if not free((q[0] + d[0] * 2.3, q[1] + d[1] * 2.3, d[0] / tn, d[1] / tn, 2.3 + 0.3, wdt / 2 + 0.1)):
                    continue
                # the driver reads "ZONE" over "30" (QA w10 stfrancois-09: near-to-far read as "30 ZONE")
                # (sized as painted: '30' about 2.4 m long and under 2 m across, QA w12 ouchy-15 'oversized')
                glyph('30', q, d, 2.4, min(wdt, 1.9), WHITE, w['id'], True)
                q2 = (q[0] + d[0] * 3.0, q[1] + d[1] * 3.0)
                glyph('ZONE', q2, d, 1.4, min(wdt, 2.2), WHITE, w['id'], True)
                st['zone30'] += 1
                break

    # parking_space areas (car parks): outline, open on the aisle side is not known -> closed outline
    for t, ring in spaces:
        if len(ring) < 4:
            continue
        col = YELLOW if t.get('access') in ('private', 'customers') or t.get('parking_space') == 'disabled' else WHITE
        line(col, 0.12, 0, 0, 0, ring)
        st['parkingSpaces'] += 1

    out = {'version': 1, 'colours': ['white', 'yellow', 'blue'], 'lines': lines, 'glyphs': glyphs,
           'centre': sorted(set(centre)), 'stats': dict(st)}
    path = os.path.join(OUT, 'markings.json.gz')
    with open(path, 'wb') as f:
        f.write(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
    print(json.dumps(dict(st)), len(lines), 'lines', len(glyphs), 'glyphs', os.path.getsize(path) // 1024, 'kB')


def arrow_code(v):
    parts = set(v.replace('slight_', '').split(';')) - {'', 'none'}
    if not parts or parts & {'merge_to_left', 'merge_to_right', 'reverse'}:
        return None
    m = {'left': 'L', 'through': 'S', 'right': 'R'}
    code = ''.join(c for k, c in (('through', 'S'), ('left', 'L'), ('right', 'R')) if k in parts)
    return code if code and all(p in m for p in parts) else None


if __name__ == '__main__':
    main()
