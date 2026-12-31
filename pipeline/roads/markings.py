#!/usr/bin/env python3
"""Swiss road markings (SSV chapter 6, VSS SN 640 850) -> public/data/roads/markings.json.gz.

Lane, bus and cycle lane lines, lane arrows, zigzags, stop bars and bike boxes of the surveyed streets are where the aerial photo
shows them (street_paint.py, street_survey.json); everything else comes from OSM tags, between the real kerbs (roads.json `e`) and on the
real lanes (`lc`). Everything is laid out here in the local frame (x east, z south); the render side
(src/world/roads/markings.js) only drapes it on the terrain and merges it into the markings group.

  lines   [colour, width, dash, gap, wayId, x0, z0, x1, z1, ...]   dash 0 = continuous
  glyphs  [type, x, z, dx, dz, length, width, colour, wayId]        (x, z) = foot of the glyph,
          (dx, dz) = reading direction (the way the driver travels), length/width in m
  centre  way ids whose centre / lane lines are drawn here (the renderer skips its own centre line)
  colour  0 white, 1 yellow, 2 blue, 3 red (surface of a cycle lane across a junction)

What is painted (each checked against reference photos, reports/roads/ref/):
  6.17  yellow zebra crossings, as surveyed
        that no footway=crossing way already covers (those are painted from the way)
  6.03  white lane lines between lanes of the same direction (lanes:forward / lanes:backward)
  6.08  bus lanes: yellow broken line on the lane edge, yellow "BUS" (not surveyed streets: bus:lanes, psv:lanes,
        lanes:psv, lanes:bus, busway)
  6.09  cycle lanes: yellow broken line 1.5 m from the edge, yellow bicycle (cycleway=lane, :left/:right/:both)
parking bays along a street: only as measured (street_survey.json `bays`; the map says on which side cars stand, not how);
        parking_space areas: outlines (yellow when private or for the disabled)
  6.10  stop lines (white, 1 m) at traffic signals with traffic_signals:direction
  6.13/6.14 give way: shark teeth + the long outlined triangle where a minor road meets a main road

    .venv/bin/python pipeline/roads/markings.py
"""
import collections
import gzip
import json
import math
import os
import sys

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring

sys.path.insert(0, os.path.dirname(__file__))
import street  # noqa: E402
import street_paint  # noqa: E402
from common import OUT, RAW_OSM, r2  # noqa: E402
from polyline import Line, flat  # noqa: E402
sys.path.append(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'walls'))
import ouchy  # noqa: E402

WHITE, YELLOW, BLUE, CONCRETE, GREEN, RUST, PALE, OCHRE, GRATE, STEEL = 0, 1, 2, 5, 6, 7, 8, 9, 10, 11
CARRIAGEWAY = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service',
               'busway', 'primary_link', 'secondary_link', 'tertiary_link', 'trunk', 'trunk_link', 'road'}
MAJOR = {'primary': 5, 'secondary': 4, 'tertiary': 3, 'primary_link': 4, 'secondary_link': 3, 'tertiary_link': 3,
         'trunk': 6, 'trunk_link': 5, 'unclassified': 2, 'residential': 1, 'living_street': 0, 'service': 0,
         'busway': 2, 'road': 1}
PAINTED = {'asphalt', 'paved', 'concrete', None, ''}
SETT = {'sett', 'cobblestone', 'unhewn_cobblestone', 'stone', 'paving_stones', 'pebblestone'}


def once(lines, reach=0.6, least=1.5):
    """Where two streets merge each brings its own cycle lane, bus lane or edge line, and the same line was painted twice, a hand apart: their dashes ran
    into each other (w20, 85 places). There the wider one stays, of two alike the longer one. Double lines of one way are meant."""
    long = [(i, LineString(np.array(l[5:]).reshape(-1, 2))) for i, l in enumerate(lines) if l[0] in (WHITE, YELLOW) and .14 < l[1] < .25 and l[4] and len(l) >= 9]
    long = [q for q in sorted(long, key=lambda q: (-lines[q[0]][1], -q[1].length, q[0])) if q[1].length > .5]
    tree, out, lost = STRtree([g for _, g in long]), {}, 0.0

    def way(g, s):
        a, b = g.interpolate(max(0.0, s - .25)), g.interpolate(min(g.length, s + .25))
        L = a.distance(b) or 1.0
        return (b.x - a.x) / L, (b.y - a.y) / L

    for k, (i, g) in enumerate(long):
        near = [j for j in tree.query(g, 'dwithin', reach) if j < k and lines[long[j][0]][0] == lines[i][0] and lines[long[j][0]][4] != lines[i][4]]
        if not near:
            continue
        at, twice = np.linspace(0, g.length, max(2, round(g.length / .5) + 1)), []
        for s in at:
            q, d = g.interpolate(s), way(g, s)
            t = [(long[j][1], long[j][1].project(q)) for j in near]
            twice.append(any(q.distance(h.interpolate(u)) < reach and abs(d[0] * e[0] + d[1] * e[1]) > .94 for h, u in t for e in [way(h, u)]))
        twice = np.array(twice)
        if twice.sum() * .5 < least:
            continue
        lab, keep = np.r_[0, np.cumsum(np.diff(twice.astype(int)) != 0)], []
        for n in range(lab[-1] + 1):
            m = np.flatnonzero(lab == n)
            a, b = at[max(m[0] - 1, 0)], at[min(m[-1] + 1, len(at) - 1)]
            if not twice[m[0]] and b - a >= least:
                keep.append([*lines[i][:5], *flat([p for p in substring(g, a, b).coords])])
        lost += twice.sum() * .5
        out[i] = keep
    return [q for i, l in enumerate(lines) for q in out.get(i, [l])], lost


# ------------------------------------------------------------------------------------------ inputs
def load():
    roads = json.load(open(os.path.join(OUT, 'roads.json')))['ways']
    d = json.load(open(RAW_OSM))
    els = d['elements'] if isinstance(d, dict) else d
    wtags = {e['id']: e.get('tags', {}) for e in els if e['type'] == 'way'}
    ntags = {e['id']: e['tags'] for e in els if e['type'] == 'node' and e.get('tags')}
    spaces = []
    from common import to_local
    for e in els:
        t = e.get('tags') or {}
        if e['type'] == 'way' and t.get('amenity') == 'parking_space' and len(e.get('geometry') or []) >= 4:
            g = e['geometry']
            x, z = to_local([p['lon'] for p in g], [p['lat'] for p in g])
            spaces.append((t, list(zip(x, z))))
    return roads, wtags, ntags, spaces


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
    roads, wtags, ntags, spaces = load()
    lines, glyphs, centre = [], [], []
    st = collections.Counter()
    decks = street_paint.Decks(roads)

    def line(col, width, dash, gap, wid, pts):
        if len(pts) >= 2:
            lines.append([col, width, dash, gap, decks.way(wid, pts)] + flat(pts))

    # zebra crossings as surveyed: [ax, az, bx, bz, width, slant, way], a and b the outer edges of the first and the last bar, slant: m a bar
    # leans along the crossing per m across it; way 0: the walkway through a car park. Glyphs keep 3 m clear of them
    crossings = [[*q[2:8], decks.way(q[1], [q[2:4], q[4:6]]), *q[8:9]] for q in street.survey()['zebras']]
    zebras = [np.array(q[:2]) + (np.array(q[2:4]) - q[:2]) * f for q in crossings for f in np.linspace(0, 1, 2 + int(math.hypot(q[2] - q[0], q[3] - q[1]) // 1.5))]
    for w in roads:
        for k, n in enumerate(w['nodes']):
            nt = ntags.get(n, {})
            # and of the stop lines at signals (arrows stand behind them)
            if nt.get('highway') == 'traffic_signals' and nt.get('traffic_signals:direction') in ('forward', 'backward'):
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
        return not any(overlap(box, q) for di in (-2, -1, 0, 1, 2) for dj in (-2, -1, 0, 1, 2) for q in placed[(i + di, j + dj)])

    def glyph(typ, p, t, length, width, col, wid, force=False):
        tn = math.hypot(t[0], t[1]) or 1
        box = (p[0] + t[0] * length / 2, p[1] + t[1] * length / 2, t[0] / tn, t[1] / tn, length / 2 + 0.3, width / 2 + 0.3)
        if not force and (not clear(p, t, length, width) or (typ != 'tooth' and not free(box))):
            st['dropped:' + typ] += 1
            return False
        if typ != 'tooth':
            placed[(int(box[0] // 10), int(box[1] // 10))].append(box)
        glyphs.append([typ, r2(p[0]), r2(p[1]), round(float(t[0]), 4), round(float(t[1]), 4), r2(length), r2(width), col, decks.way(wid, [p])])
        return glyphs[-1]

    def block(x, z, tx, tz, a, b):
        """nothing else is painted there"""
        placed[(int(x // 10), int(z // 10))].append((x, z, tx, tz, a, b))

    def fits(group):
        """is there room for all of [(type, foot, direction, length, width)]?"""
        return all(clear(p, t, L, W) and free((p[0] + t[0] * L / 2, p[1] + t[1] * L / 2, t[0], t[1], L / 2 + 0.3, W / 2 + 0.3)) for _, p, t, L, W in group)
    glyph.fits = fits


    # surveyed streets first: their lines, bars and zigzags are in the way of the stencils below
    paint = street_paint.Paint(roads, wtags, ntags, line, glyph, block, st)
    bare = paint.sv.get('bare', {})             # mapped, but the photo shows bare asphalt: cycle lanes of these streets, outlines through these points
    paint.run()
    n = len(lines)
    lines[:] = street_paint.once(lines, paint.strokes)
    st['strokesTwice'] = n - len(lines)
    sec = {w['id']: street.of(w) for w in roads}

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
    def leaves(w, k):
        """unit direction in which a way leaves its end node k"""
        ln = Line(w['pts'])
        return street_paint.unit(ln.at(min(9, ln.L))[0] - ln.at(0)[0]) if k == 0 else street_paint.unit(ln.at(max(ln.L - 9, 0))[0] - ln.at(ln.L)[0])

    def goes_on(w, k):
        """(way, its node) that continues the street past end node k of w, or None"""
        if k not in (0, len(w['nodes']) - 1):
            return None
        d, best = leaves(w, k), None
        for o, j in at_node[w['nodes'][k]]:
            if o is w or j not in (0, len(o['nodes']) - 1):
                continue
            dot = float(d @ leaves(o, j)) - (1 if w.get('name') and o.get('name') == w['name'] else 0)
            if float(d @ leaves(o, j)) < -0.7 and (best is None or dot < best[0]):
                best = (dot, o, j)
        return best and best[1:]

    def junction_trim(w, k):
        """Clearance (m) around node k of w where lane paint stops: the widest other carriageway that joins there."""
        nxt = goes_on(w, k)
        others = [o for o, _ in at_node[w['nodes'][k]] if o is not w and not (nxt and o is nxt[0])]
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
        known = bool(w.get('e'))        # surveyed: lines, bus and cycle lanes are painted already
        cyc = side_flags(t, 'cycleway')
        if w['oneway'] and t.get('cycleway') == 'lane':
            cyc.discard('left')
        bus = bus_sides(t, w['oneway'])
        # lateral layout (lat > 0 = right): [left edge .. cycle .. lanes .. cycle .. right edge]
        CY = 1.5
        lo, hi = -hw, hw
        cyc_edge = {}
        for s in ('left', 'right'):
            sg = 1 if s == 'right' else -1
            if s in cyc and (hi - lo) - CY >= nl * 2.25:
                if sg > 0:
                    cyc_edge[s] = hi - CY
                    hi -= CY
                else:
                    cyc_edge[s] = lo + CY
                    lo += CY
        if known and not w.get('lc'):
            nl = 0
        if nl == 0:
            continue
        lw = (hi - lo) / nl
        # lanes left -> right: bwd lanes (travel against the way), then fwd lanes
        bounds = [lo + lw * i for i in range(nl + 1)]
        # lane centres, m right of the line, outwards from the middle: against the way, along it
        against, along = [[v / 100 for v in side] for side in w['lc']] if known else ([lo + lw * (bwd - 1 - i + 0.5) for i in range(bwd)], [lo + lw * (bwd + i + 0.5) for i in range(fwd)])
        painted_centre = False
        motor_main = w['kind'] in MAJOR and MAJOR[w['kind']] >= 3
        multi = fwd >= 2 or bwd >= 2
        if not known and wid not in bare.get('ways', ()) and (motor_main or multi) and w['width'] >= 5.5 and t.get('lane_markings') != 'no' and w.get('laneMarkings') is not False:
            for i in range(1, nl):
                lat = bounds[i]
                is_centre = (i == bwd and bwd > 0)
                for a, b in runs(a0, a1, 2.0):
                    line(WHITE, 0.15, 2.0, 4.0, wid, ln.sub(a, b, lat, 2.0))
                painted_centre = painted_centre or is_centre
                st['laneLines'] += 1
            if painted_centre or nl >= 2:
                centre.append(wid)
        # bus lanes
        for s in bus if not known else ():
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
                line(YELLOW, 0.2, 4.0, 2.0, wid, ln.sub(a, b, edge, 2.0))
                # BUS every ~70 m, reading in the bus's direction of travel
                L = b - a
                n = max(1, int(L // 70))
                for k in range(n):
                    sm = a + L * (k + 0.5) / n
                    p, tt = ln.at(sm)
                    lc = edge + sg * lw / 2
                    q = (p[0] - tt[1] * lc, p[1] + tt[0] * lc)
                    d = tt if sg > 0 else -tt
                    paint.mark(street_paint.BUS, q, d, wid)
            st['busLanes'] += 1
        # cycle lanes
        for s, edge in cyc_edge.items() if not known and wid not in bare.get('ways', ()) else ():
            sg = 1 if s == 'right' else -1
            # a left lane carries the opposite direction, except a with-flow lane on a one-way street
            contra = s == 'left' and (not w['oneway'] or t.get('cycleway:left:oneway') == '-1'
                                      or t.get('cycleway') == 'opposite_lane')
            for a, b in runs(a0, a1, 1.0):
                line(YELLOW, 0.15, 3.0, 3.0, wid, ln.sub(a, b, edge, 2.0))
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
                            if paint.mark(street_paint.BIKE, q, -tt if contra else tt, wid):
                                paint.mark(street_paint.SMALL_ARROW, np.array(q) + (-tt if contra else tt) * 1.6, -tt if contra else tt, wid, True)
                                break
            st['cycleLanes'] += 1
        # stop lines at traffic signals (the signal node sits on the stop line)
        for k, n in enumerate(w['nodes']):
            nt = ntags.get(n, {})
            if nt.get('highway') != 'traffic_signals':
                continue
            dr = nt.get('traffic_signals:direction') or nt.get('direction')
            if dr not in ('forward', 'backward') or known:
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
            line(WHITE, street_paint.BAR, 0, 0, wid, [(p[0] + nx * (l0 + 0.2), p[1] + nz * (l0 + 0.2)), (p[0] + nx * (l1 - 0.2), p[1] + nz * (l1 - 0.2))])
            st['stopLines'] += 1

    # streets without survey: give way where a minor road meets a main road (no signals), teeth across the incoming half + triangle
    for n, lst in at_node.items():
        if len(lst) < 2 or ntags.get(n, {}).get('highway') == 'traffic_signals':
            continue
        top = max(MAJOR.get(w['kind'], 0) for w, _ in lst)
        if top < 3:
            continue
        mains = [(w, k) for w, k in lst if MAJOR.get(w['kind'], 0) == top]
        for w, k in lst:
            rk = MAJOR.get(w['kind'], 0)
            if not (1 <= rk <= 2 and rk < top) or w['kind'].endswith('_link'):
                continue
            last = len(w['nodes']) - 1
            if k not in (0, last) or w.get('e') or any(o.get('e') for o, _ in mains):
                continue
            t = wtags.get(w['id'], {})
            ln = Line(w['pts'])
            # from the node to the main road's kerb on this side
            out, main_hw = leaves(w, k), 0.0
            for o, j in mains:
                q = Line(o['pts'])
                main_hw = max(main_hw, float(sec[o['id']].kerb(q.cum[j], 1 if float(street_paint.right(q.at(q.cum[j])[1]) @ out) > 0 else -1)))
            if ln.L < main_hw + 8:
                continue
            into = k == last                         # travelling along the way reaches the junction
            if w['oneway'] and not into:
                continue
            s = (ln.L - main_hw - 0.8) if into else (main_hw + 0.8)
            p, tt = ln.at(s)
            d = tt if into else -tt                  # travel direction toward the junction
            sd = 1 if into else -1
            hl, hw = (float(sec[w['id']].kerb(s, q)) for q in (-sd, sd))
            # incoming half: right of travel
            l0, l1 = (-hl + 0.3 if w['oneway'] else 0.15), hw - 0.3
            nx, nz = -d[1], d[0]
            m = max(2, round((l1 - l0) / street_paint.PITCH))
            for j in range(m):
                lat = l0 + (l1 - l0) * (j + 0.5) / m
                q = (p[0] + nx * lat, p[1] + nz * lat)
                glyph('tooth', q, (-d[0], -d[1]), *street_paint.TOOTH, WHITE, w['id'], True)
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

    # parking_space areas (car parks): outline, open on the aisle side is not known -> closed outline
    for t, ring in spaces:
        if len(ring) < 4 or any(LineString(ring).distance(Point(q)) < 1 for q in bare.get('rings', ())):
            continue
        col = YELLOW if t.get('access') in ('private', 'customers') or t.get('parking_space') == 'disabled' else WHITE
        line(col, 0.12, 0, 0, 0, ring)
        st['parkingSpaces'] += 1

    # a sign put where it is likely (no photo of it) with a line through it is in the wrong place
    thin = [LineString(np.array(l[5:]).reshape(-1, 2)) for l in lines if l[1] < .3 and len(l) >= 9]
    tree = STRtree(thin)

    def struck(g):
        c, d = np.array(g[1:3]), np.array(g[3:5])
        n, h = np.array([-d[1], d[0]]), max(g[6] / 2 - .1, .05)
        return len(tree.query(Polygon([c + n * h, c + d * g[5] + n * h, c + d * g[5] - n * h, c - n * h]), predicate='intersects')) > 0
    gone = {id(g) for group in paint.guess if any(g and struck(g) for g in group) for g in group if g}
    st['guessesDropped'] = len(gone)
    glyphs = [g for g in glyphs if id(g) not in gone]

    # not paint, but lines in the ground all the same: the old rails of the engine yard, bands and strips in the museums' square
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'museum_square.json'), encoding='utf8') as f:
        for q in json.load(f)['lines']:
            line({'rust': RUST, 'concrete': CONCRETE, 'pale': PALE, 'ochre': OCHRE, 'grate': GRATE, 'steel': STEEL}[q['c']], q['w'], 0, 0, 0, q['p'])
            st['linesOfTheMuseumSquare'] += 1

    lines = [l for l in lines if l[4] not in ouchy.WAYS]     # under the arch: src/world/underpass
    lines, twice = once(lines)
    st['paintedOnceNow'] = round(twice)
    st['zebras'] = len(crossings)
    out = {'version': 1, 'colours': ['white', 'yellow', 'blue', 'red', 'beige', 'concrete', 'green', 'rust', 'pale', 'ochre', 'grate', 'steel'], 'lines': lines, 'glyphs': glyphs, 'zebras': crossings,
           'strips': street.survey()['strips'] + [[wid, CONCRETE, *p] for wid, *p in street.survey()['slabs']]
           + [[wid, GREEN, *a, *d, *b, *c] for wid, *p in street.survey()['charging'] for a, b, c, d in [zip(p[::2], p[1::2])]], 'centre': sorted(set(centre)), 'stats': dict(st)}
    path = os.path.join(OUT, 'markings.json.gz')
    with open(path, 'wb') as f:
        f.write(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
    print(json.dumps(dict(st)), len(lines), 'lines', len(glyphs), 'glyphs', os.path.getsize(path) // 1024, 'kB')


if __name__ == '__main__':
    main()
