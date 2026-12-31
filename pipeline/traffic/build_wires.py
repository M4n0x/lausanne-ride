"""Trolleybus overhead line (tl network): contact-wire pairs, span wires, bracket arms and poles.

Inputs : pipeline/traffic/trolleybus_routes.json  route=trolleybus relations (Overpass, (c) OpenStreetMap
                                                   contributors, ODbL) -- which way is driven in which direction
                                                   and which turns the lines take at junctions
         data-raw/osm/osm.json                     trolley_wire=yes ways (wired streets no route uses), buildings
         public/data/roads/roads.json              way geometry in the local frame, widths, bridge deck heights
         public/data/terrain, public/data/docks/docks.json
Output : public/data/traffic/wires.json
         { version, h: contact height above the road,
           pairs: [[x, z, y, ...], ...]   centre line of a contact-wire pair (two wires 0.6 m apart), one point per
                                          suspension point, y = contact wire height (m a.s.l.)
           spans: [[x, z, y, ...], ...]   span wire from anchor to anchor; interior points sit over a pair centre
                                          (the runtime hangs the pair's spreader bar there)
           arms:  [[x, z, y, x, z, y]]    rigid bracket arms (pole on one side only)
           poles: [x, z, yBase, height, ...] }
Run    : after build_traffic.py, before validate.mjs (the validator drops parked cars that touch a pole).

Model (tl practice, roughly): one pair per driven direction over the right-hand lane, 5.75 m above the road,
hung every <= 28 m (closer on curves so the polygonal wire stays within 0.25 m of the lane), span wires to wall
rosettes where a facade is close, else to steel poles at the kerb; junctions get curved crossovers for every
turn a route takes, straight through-runs elsewhere.
"""
import json
import math
import os
import sys
from collections import defaultdict

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.join(HERE, '..', 'roads'), os.path.join(HERE, '..', 'walls')]
import older  # noqa: E402  (places as they were before their building works)
import ouchy  # noqa: E402  (the stone arch under the railway)
import street as cross  # noqa: E402  (the real cross-sections)
from common import ROOT, RAW_OSM, Heightfield, r1, r2, to_local, write_json  # noqa: E402

OUT = os.path.join(ROOT, 'public', 'data', 'traffic')
REPORT = os.path.join(ROOT, 'reports', 'traffic')
ROUTES = os.path.join(HERE, 'trolleybus_routes.json')

CONTACT_H = 5.75     # contact wire above the road (m)
OUTER_WIRE = 3.3     # m beside the middle of a round vault: no wire hangs further out (0.3 m beside the middle of its pair), all as high as the ceiling leaves room there
ANCHOR_H = 7.1       # span wire anchor above the road
POLE_EXTRA = 0.7     # pole top above the anchor
# places where a house is open at the height of the anchor: [x, z, radius]; the wire goes to a pole there
OPEN_FRONTS = [(200.4, -550.0, 8.0),   # terrace of the Hotel de la Paix (src/world/hero-palud/paix.js, w19)
               (250.0, -742.0, 9.0), (268.5, -764.0, 7.0)]   # low canopy at the Place Bessieres (caroline.js): its masts stand on the square (photo 2024)
LANE_HALF = 1.65     # pair centre = half a bus lane in from the right edge of the carriageway
SPAN_MAX = 28.0      # max distance between suspension points
DEV_MAX = 0.25       # max deviation of the straight wire from the lane centre line between two supports
TRIM = 8.0           # pairs stop this far before a junction node; crossovers bridge the gap
WALL_RANGE = 20.0    # a facade this close (from the centre line) takes the span wire
HOOK_SIDE = 4.5      # m beside its line in which a span wire finds a hook on the station
MOUTH_FREE = 5.0     # no pole this close to the headwall of a tunnel: the opening is free
POLE_REUSE = 4.5     # an existing pole this close is reused
MAST = 6.2           # m, a mast on the ground over a retaining wall
OVER_WALL = [(-528.0, -365.0, 40.0)]   # [x, z, radius]: where a photo shows such masts (Avenue William-Fraisse, street photo of 2016); elsewhere nobody has seen one
PITS = [(-535.69, -385.35, 12.0)]      # [x, z, radius]: the turntable at the museums' square with the fence round it (src/world/hero-gare/turntable-plan.js); no mast in it
WALK_CLEAR = 0.9     # a pole on a pavement stands this far beside its walking line, if there is room
CAR_KINDS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service',
             'primary_link', 'secondary_link', 'tertiary_link', 'busway', 'trunk', 'trunk_link'}
FOOT = {'footway', 'path', 'cycleway', 'steps', 'pedestrian', 'bridleway', 'track'}
NO_ANCHOR = {'garage', 'garages', 'shed', 'kiosk', 'roof', 'carport', 'hut', 'service', 'transformer_tower'}


def unit(dx, dz):
    n = math.hypot(dx, dz) or 1.0
    return dx / n, dz / n


def node_key(x, z):
    return round(x * 100), round(z * 100)


def relax(pairs, spans, held, report):
    """Ease the corners of the wire: a tight one is pulled into a curve in reality, never bent 40-80 degrees at one
    hanger. A corner sharper than KINK slides towards the chord of its neighbours: a hung one along its span wire
    (the span's point goes with it), one between two junction ends up to 2.5 m. The pairs share their end nodes."""
    KINK, FREE = math.radians(12), 2.5
    home, tips, corners = {}, defaultdict(list), []
    for run in pairs:
        ks = [node_key(p[0], p[1]) for p in run]
        for k, p in zip(ks, run):
            home[k] = (p[0], p[1])
        corners += [(ks[i - 1], ks[i], ks[i + 1]) for i in range(1, len(ks) - 1)]
        if len(ks) > 1:
            tips[ks[0]].append(ks[1])
            tips[ks[-1]].append(ks[-2])

    def turn(a, b, c, at):
        u, v = (at[b][0] - at[a][0], at[b][1] - at[a][1]), (at[c][0] - at[b][0], at[c][1] - at[b][1])
        return abs(math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]))
    for k, near in tips.items():
        corners += [(a, k, c) for i, a in enumerate(near) for c in near[:i] if turn(a, k, c, home) < math.radians(100)]
    fixed = {k for k, near in tips.items() if len(near) == 1}     # the ends of the line
    at = dict(home)
    report['corners_over_25_before'] = sum(turn(*c, home) > math.radians(25) for c in corners)
    for _ in range(80):
        pull = defaultdict(list)
        for a, b, c in corners:
            if turn(a, b, c, at) < KINK:
                continue
            (ax, az), (bx, bz), (cx, cz) = at[a], at[b], at[c]
            la, lc = math.hypot(bx - ax, bz - az) or 1, math.hypot(cx - bx, cz - bz) or 1
            f = la / (la + lc)
            mx, mz = ax + (cx - ax) * f - bx, az + (cz - az) * f - bz
            pull[b].append((mx, mz))
            pull[a].append((-mx / 2, -mz / 2))      # and its neighbours the other way, so a corner is not just passed on
            pull[c].append((-mx / 2, -mz / 2))
        for b, moves in pull.items():
            if b in fixed:
                continue
            x = at[b][0] + 0.3 * sum(m[0] for m in moves) / len(moves) - home[b][0]
            z = at[b][1] + 0.3 * sum(m[1] for m in moves) / len(moves) - home[b][1]
            if b in held:
                nx, nz, reach = held[b]
                d = max(-reach, min(reach, x * nx + z * nz))
                x, z = nx * d, nz * d
            else:
                d = math.hypot(x, z)
                if d > FREE:
                    x, z = x * FREE / d, z * FREE / d
            at[b] = (home[b][0] + x, home[b][1] + z)
    report['corners_over_25_after'] = sum(turn(*c, at) > math.radians(25) for c in corners)
    move = lambda p: (*at.get(node_key(p[0], p[1]), p[:2]), *p[2:])
    return [[move(p) for p in run] for run in pairs], [[move(p) for p in sp] for sp in spans]


def ceiling(vault, c):
    """Height of a round vault (half its width, height of its crown, rise) over the street, c m beside its middle."""
    half, high, rise = vault
    R = (half ** 2 + rise ** 2) / (2 * rise)
    return high - R + math.sqrt(R * R - min(abs(c), half) ** 2)


def main():
    osm = older.elements(json.load(open(RAW_OSM))['elements'])
    roads = json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')))
    routes = older.routes(json.load(open(ROUTES))['elements'])
    docks = json.load(open(os.path.join(ROOT, 'public', 'data', 'docks', 'docks.json')))['docks']
    hf = Heightfield()
    tags_of = {e['id']: e.get('tags', {}) for e in osm if e['type'] == 'way'}
    # graded through-tunnels (roads tunnel_grades: Barre, Fraisse, Avenue d'Ouchy) carry their wires through
    ways = {w['id']: w for w in roads['ways'] if not (w.get('tunnel') and not w.get('ys')) and not w.get('indoor') and len(w['pts']) >= 4}
    # contact wire height in a tunnel: under the lower portal opening (walls.json.gz portals `open` [w, h])
    vault, bores = {}, {}          # tunnels with a round vault (walls.json.gz `a`): half its width, height of the crown, rise; the middle of its two mouths
    tun_h = {274137051: 4.35}      # the stone arch of the Avenue d'Ouchy (pipeline/walls/ouchy.py): 4.4 to 4.9 m over the lanes (w19)
    mouth = [Polygon([ouchy.at(*q) for q in ouchy.OUTLINE]).buffer(MOUTH_FREE)]    # no pole stands in it, nor in front of a headwall (find 63)
    try:
        import gzip
        for wl in json.load(gzip.open(os.path.join(ROOT, 'public', 'data', 'walls', 'walls.json.gz')))['walls']:
            if wl.get('k') == 'portal':
                mouth.append(LineString([wl['p'][:2], wl['p'][-4:-2]]).buffer(MOUTH_FREE))
            if wl.get('k') == 'portal' and wl.get('thru') and wl.get('id') in ways:
                tun_h[wl['id']] = min(tun_h.get(wl['id'], CONTACT_H), wl['open'][1] - 0.4)
                if wl.get('a'):
                    vault[wl['id']] = v = (wl['open'][0] / 2, wl['open'][1], wl['a'])
                    bores.setdefault(wl['id'], []).append([(wl['p'][0] + wl['p'][-4]) / 2, (wl['p'][1] + wl['p'][-3]) / 2])
                    tun_h[wl['id']] = min(CONTACT_H, ceiling(v, OUTER_WIRE) - 0.4)
    except (OSError, KeyError, ValueError):
        pass
    for wid, w in ways.items():
        if w.get('tunnel'):
            tun_h.setdefault(wid, CONTACT_H - 1.0)
    n_tun = sum(1 for w in ways.values() if w.get('tunnel'))
    # the ground the roads layer drapes on in front of the tunnel mouths (render.json `mouths`, mirrors
    # mouthField in src/world/roads/build.js): the heightfield cell there straddles the headwall (Barre +5 m)
    try:
        mouths = json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'render.json'))).get('mouths') or []
    except (OSError, ValueError):
        mouths = []

    def ground(x, z):
        g = float(hf.h(x, z))
        for mx, mz, ux, uz, hw, run, y0, yr in mouths:
            dx, dz = x - mx, z - mz
            a, l = dx * ux + dz * uz, abs(dx * uz - dz * ux)
            if a < -1 or a > run or l > hw:
                continue
            lin = y0 + (yr - y0) * max(0.0, a) / run
            cap = y0 + 0.15 * min(1.0, max(0.0, a) / 1.5) if a < 2.9 else float('inf')
            return max(lin, min(g, cap))
        return g
    report = defaultdict(int)
    report['tunnel_ways'] = n_tun

    # node positions / heights from the road geometry
    pos = {}
    yat = {}
    for w in ways.values():
        p = w['pts']
        for i, nd in enumerate(w['nodes']):
            pos[nd] = (p[2 * i], p[2 * i + 1])
            if w.get('ys'):
                yat[nd] = w['ys'][i]
    seg_way = {}  # undirected (a, b) -> way id

    for w in ways.values():
        nd = w['nodes']
        for i in range(len(nd) - 1):
            seg_way.setdefault((nd[i], nd[i + 1]), w['id'])
            seg_way.setdefault((nd[i + 1], nd[i]), w['id'])

    def road_y(nd):
        if nd in yat:
            return yat[nd]
        x, z = pos[nd]
        return ground(x, z)

    # ------------------------------------------------------------------ directed segments + turns
    dseg = set()      # (a, b) driven a -> b under wires
    turns = set()     # (p, n, q)
    for r in routes:
        seq = []      # node sequence of the route
        mem = [m['ref'] for m in r['members'] if m['type'] == 'way' and m.get('role', '') in ('', 'forward', 'backward')]
        prev_exit = None
        for k, wid in enumerate(mem):
            w = ways.get(wid)
            if not w:
                prev_exit = None
                seq.append(None)
                continue
            nd = w['nodes']
            nxt = ways.get(mem[k + 1]) if k + 1 < len(mem) else None
            nxt_nodes = set(nxt['nodes']) if nxt else set()
            # entry: the node shared with the previous way, else the end not shared with the next one
            if prev_exit is not None and prev_exit in nd:
                ei = nd.index(prev_exit)
            elif nxt and nd[-1] in nxt_nodes and nd[0] not in nxt_nodes:
                ei = 0
            elif nxt and nd[0] in nxt_nodes:
                ei = len(nd) - 1
            else:
                ei = 0
            # exit: a node shared with the next way (the end farthest from the entry if several)
            cand = [i for i, n in enumerate(nd) if n in nxt_nodes and i != ei] if nxt else []
            if cand:
                xi = max(cand, key=lambda i: abs(i - ei))
                if nd[0] == nd[-1]:  # closed way (roundabout): go forward around the ring
                    xi = cand[0] if cand else xi
            else:
                xi = len(nd) - 1 if ei == 0 else 0
            if nd[0] == nd[-1] and xi < ei:  # ring: wrap forward
                part = nd[ei:] + nd[1:xi + 1]
            elif xi >= ei:
                part = nd[ei:xi + 1]
            else:
                part = nd[xi:ei + 1][::-1]
            if seq and seq[-1] == part[0]:
                part = part[1:]
            seq.extend(part)
            prev_exit = nd[xi] if part else prev_exit
        for i in range(len(seq) - 1):
            a, b = seq[i], seq[i + 1]
            if a is None or b is None or a == b or (a, b) not in seg_way:
                continue
            dseg.add((a, b))
            if i + 2 < len(seq) and seq[i + 2] is not None and (b, seq[i + 2]) in seg_way and seq[i + 2] != a:
                turns.add((a, b, seq[i + 2]))
    report['route_segments'] = len(dseg)
    # wired streets no route uses (depot links, diversions): their legal directions, straight through
    for wid, w in ways.items():
        t = tags_of.get(wid, {})
        if t.get('trolley_wire') != 'yes' or w['kind'] not in CAR_KINDS:
            continue
        nd = w['nodes']
        ow = t.get('oneway')
        fwd = ow != '-1'
        bwd = not (ow in ('yes', '1', 'true', '-1') or t.get('junction') in ('roundabout', 'circular')) \
            or t.get('oneway:bus') == 'no' or t.get('oneway:psv') == 'no' or t.get('oneway:trolleybus') == 'no' or ow == '-1'
        for i in range(len(nd) - 1):
            for a, b, on in ((nd[i], nd[i + 1], fwd), (nd[i + 1], nd[i], bwd)):
                if on and (a, b) not in dseg:
                    dseg.add((a, b))
                    report['wire_only_segments'] += 1
    outs = defaultdict(list)
    ins = defaultdict(list)
    for a, b in dseg:
        outs[a].append(b)
        ins[b].append(a)

    def ang(a, b, c):
        (ax, az), (bx, bz), (cx, cz) = pos[a], pos[b], pos[c]
        u, v = unit(bx - ax, bz - az), unit(cx - bx, cz - bz)
        return math.degrees(math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1]))))
    # straight-through continuations for segments without a route turn (wire-only streets, way splits)
    has_turn_out = {(p, n) for p, n, q in turns}
    for (a, b) in list(dseg):
        if (a, b) in has_turn_out:
            continue
        best = None
        for q in outs[b]:
            if q == a:
                continue
            d = ang(a, b, q)
            if d < 35 and (best is None or d < best[0]):
                best = (d, q)
        if best:
            turns.add((a, b, best[1]))
    report['turns'] = len(turns)

    # ------------------------------------------------------------------ undirected wired streets -> chains
    und = defaultdict(set)
    for a, b in dseg:
        und[a].add(b)
        und[b].add(a)
    seen = set()
    chains = []
    for s in list(und):
        if len(und[s]) == 2:
            continue
        for nb in und[s]:
            if (s, nb) in seen:
                continue
            ch = [s, nb]
            seen.add((s, nb))
            seen.add((nb, s))
            while len(und[ch[-1]]) == 2 and ch[-1] != s:
                a, b = ch[-2], ch[-1]
                nx = next(iter(und[b] - {a}), None)
                if nx is None or (b, nx) in seen:
                    break
                seen.add((b, nx))
                seen.add((nx, b))
                ch.append(nx)
            chains.append(ch)
    for s in list(und):  # pure loops
        for nb in und[s]:
            if (s, nb) in seen:
                continue
            ch = [s, nb]
            seen.add((s, nb))
            seen.add((nb, s))
            while True:
                a, b = ch[-2], ch[-1]
                nx = next((n for n in und[b] if n != a and (b, n) not in seen), None)
                if nx is None:
                    break
                seen.add((b, nx))
                seen.add((nx, b))
                ch.append(nx)
            chains.append(ch)
    report['chains'] = len(chains)

    # ------------------------------------------------------------------ obstacles for poles / walls for anchors
    bpolys = []
    for e in osm:
        t = e.get('tags', {})
        if e['type'] != 'way' or 'building' not in t or 'geometry' not in e or t.get('layer', '0').startswith('-'):
            continue
        xs, zs = to_local([p['lon'] for p in e['geometry']], [p['lat'] for p in e['geometry']])
        ring = list(zip(xs.tolist(), zs.tolist()))
        if len(ring) < 4:
            continue
        lv = t.get('building:levels', '')
        low = t.get('building') in NO_ANCHOR or (lv.replace('.', '').isdigit() and float(lv) < 2)
        bpolys.append((Polygon(ring).buffer(0), low))
    btree = STRtree([p for p, _ in bpolys])
    # the facades actually drawn (buildings layer, swissBUILDINGS3D): a wall takes a span wire only where the drawn
    # building is there and stands higher than the anchor (QA slopes-w12-25: a span tied to the air above a
    # one-storey building that OSM does not tag as low)
    fp_path = os.path.join(ROOT, 'public', 'data', 'buildings', 'footprints.bin.gz')
    if os.path.exists(fp_path):
        import gzip, struct
        buf = gzip.decompress(open(fp_path, 'rb').read())
        assert buf[:4] == b'CMF1'
        n_r = struct.unpack_from('<I', buf, 4)[0]
        o = 8
        rings_r, ymax_r = [], []
        for _ in range(n_r):
            _bid, _y0, y1, n = struct.unpack_from('<IffI', buf, o)
            o += 16
            xy = struct.unpack_from('<%df' % (2 * n), buf, o)
            o += 8 * n
            if n >= 3:
                rings_r.append(Polygon(list(zip(xy[0::2], xy[1::2]))).buffer(0))
                ymax_r.append(y1)
        rtree = STRtree(rings_r)
        report['walls_drawn'] = len(rings_r)
    else:
        rings_r, ymax_r, rtree = [], [], STRtree([])
    # the railway station is a model of its own, not in that file: hooks for the wires on its west building (src/world/hero-gare/annex-plan.js, w30)
    with open(os.path.join(ROOT, 'public', 'data', 'hero-gare', 'gare.json')) as f:
        hooks = json.load(f)['hooks']
    car_lines, foot_lines, walk_lines = [], [], []
    for w in roads['ways']:
        if w.get('tunnel') or w.get('indoor') or w.get('area'):
            continue
        p = w['pts']
        if len(p) < 4:
            continue
        line = LineString([(p[2 * i], p[2 * i + 1]) for i in range(len(p) // 2)])
        if w['kind'] in CAR_KINDS:
            car_lines.append(cross.outline(w, .3) if w.get('e') else line.buffer(max(1.3, w['width'] / 2 + 0.3), cap_style='flat'))
        elif w['kind'] in FOOT:
            # paths: clear of the edge by 0.6 m (riders use the whole width); sidewalks: poles stand at their
            # kerb edge as in the street, so only the walking line is kept clear
            r = 1.0 if w.get('footway') == 'sidewalk' else max(1.4 if w['kind'] == 'steps' else 1.0, w.get('width', 2) / 2 + 0.6)
            foot_lines.append(line.buffer(r))
            walk_lines.append(line)
    car_lines += [f[0].buffer(.3) for f in cross.fillets()]      # the asphalt at rounded corners (w19: 46 poles stood on it)
    car_lines += [g.buffer(.3) for g in cross.ends(roads['ways'])]      # and where streets end (w20)
    keepout = car_lines + foot_lines
    for s in json.load(open(os.path.join(ROOT, 'pipeline', 'props', 'shelters.json')))['shelters']:      # (w20z) no pole in a bus shelter
        a = math.radians(s['h'])
        c, k = math.cos(a) * s['l'] / 2, math.sin(a) * s['l'] / 2
        keepout.append(LineString([(s['at'][0] - c, s['at'][1] - k), (s['at'][0] + c, s['at'][1] + k)]).buffer(s['w'] / 2 + .3, cap_style='square'))
    for d in docks:
        keepout.append(Point(d['x'], d['z']).buffer(4))
        s = d.get('spawn')
        if s:
            keepout.append(Point(s['x'], s['z']).buffer(6))
            dx, dz = math.sin(s['heading']), -math.cos(s['heading'])
            keepout.append(LineString([(s['x'], s['z']), (s['x'] + dx * 24, s['z'] + dz * 24)]).buffer(2.5))
    ktree = STRtree(keepout)
    keep_car = [g for g in keepout if not any(g is f for f in foot_lines)]
    ktree_car = STRtree(keep_car)
    walks = STRtree(walk_lines)

    def off_walk(x, z):
        """Distance to the nearest walking line (m, up to WALK_CLEAR)."""
        pt = Point(x, z)
        return min([walk_lines[i].distance(pt) for i in walks.query(pt.buffer(WALK_CLEAR))], default=WALK_CLEAR)

    poles = []   # [x, z, yb, top]
    rosettes = []  # wall anchors: [x, z, y, nx, nz] (outward normal)
    pole_pts = []

    def pole_ok(x, z, road_y, footway_ok=False):
        pt = Point(x, z).buffer(0.2)
        if any(m.intersects(pt) for m in mouth) or any(math.hypot(x - q['at'][0], z - q['at'][1]) < q['ring'] for q in cross.roundabouts() + cross.domes()):      # (w20: nor in the middle of a roundabout)
            return None
        if footway_ok:  # last resort: at the edge of a pavement, still clear of carriageways and docks
            if any(keep_car[i].intersects(pt) for i in ktree_car.query(pt)):
                return None
        elif any(keepout[i].intersects(pt) for i in ktree.query(pt)):
            return None
        if any(bpolys[i][0].intersects(pt.buffer(0.3)) for i in btree.query(pt.buffer(0.3))):
            return None
        if any(rings_r[i].intersects(pt.buffer(0.3)) for i in rtree.query(pt.buffer(0.3))):
            return None
        g = float(hf.h(x, z))
        if g < hf.lake + 0.3 or abs(g - road_y) > 1.6:
            return None
        return g

    def anchor(px, pz, nx, nz, sgn, wid, ry, half, parking, relaxed=False, clear=0.0):
        """span anchor on side sgn (+1 right of the travel direction (nx, nz) = right normal); half: m to the kerb on that side.
        clear (relaxed == 2): only a place this far from the walking lines."""
        dx, dz = nx * sgn, nz * sgn
        near = [(abs((hx - px) * dz - (hz - pz) * dx), hx, hz, hn, hm) for hx, hz, hn, hm in hooks if half < (hx - px) * dx + (hz - pz) * dz < WALL_RANGE]
        if near and min(near)[0] < HOOK_SIDE:
            report['anchor_wall'] += 1
            _, hx, hz, hn, hm = min(near)
            return ('wall', hx, hz, ry + ANCHOR_H, hn, hm)
        # facade: first building edge the ray hits
        ray = LineString([(px + dx * (half + 0.4), pz + dz * (half + 0.4)), (px + dx * WALL_RANGE, pz + dz * WALL_RANGE)])
        best = None
        # the wall as drawn, not the OSM outline: those differ by up to a few metres, which left the wire's end hanging
        # in the air in front of the facade or inside the house (QA w17 gare-16)
        drawn = bool(rings_r)
        for i in (rtree if drawn else btree).query(ray):
            poly, low = (rings_r[i], ymax_r[i] < ry + ANCHOR_H + 0.4) if drawn else bpolys[i]
            hit = ray.intersection(poly.boundary)
            if hit.is_empty:
                continue
            pts = [hit] if hit.geom_type == 'Point' else [g for g in getattr(hit, 'geoms', []) if g.geom_type == 'Point']
            for h in pts:
                d = math.hypot(h.x - px, h.y - pz)
                if best is None or d < best[0]:
                    best = (d, h.x, h.y, low)
        if best and any(math.hypot(best[1] - x, best[2] - z) < r for x, z, r in OPEN_FRONTS):
            best = None
        if best and best[3]:
            report['wall_too_low'] += 1
        if best and not best[3]:
            report['anchor_wall'] += 1
            return ('wall', best[1] - dx * 0.05, best[2] - dz * 0.05, ry + ANCHOR_H, -dx, -dz)
        # pole at the kerb (behind the parking lane if there is one)
        base = half + (0.5 if measured(wid) else 2.5 if parking else 0.5)      # (a surveyed kerb lies behind the parked cars)
        steps = (0.0, 0.8, 1.6, 2.4, 3.2, 4.0, 5.0) if relaxed else (0.0, 0.8, 1.6)
        if relaxed == 2:  # on a pavement: the first place beside its walking line, else the one furthest from it (w17: poles stood
            # right on the line, in front of the crossings at the Grand-Pont)
            # (also along the street: on a narrow pavement every place abreast lies on the line, w19)
            spots = [(px + dx * (base + 0.25 * k) + nz * a, pz + dz * (base + 0.25 * k) - nx * a, 0.25 * k + abs(a)) for k in range(21)
                     for a in ((0, .75, -.75, 1.5, -1.5, 2.25, -2.25) + ((3, -3, 3.75, -3.75, 4.5, -4.5) if clear else ()))]
            if clear:
                spots = [q for q in spots if off_walk(*q[:2]) >= clear]
            spots = [q[:2] for q in sorted(spots, key=lambda q: (-round(min(WALK_CLEAR, off_walk(*q[:2])), 1), q[2]))]
        else:
            spots = [(px + dx * (base + e), pz + dz * (base + e)) for e in steps]
        for x, z in spots:
            for q in pole_pts:
                if (q[0] - x) ** 2 + (q[1] - z) ** 2 < POLE_REUSE ** 2 and (q[0] - px) * dx + (q[1] - pz) * dz > 0:
                    report['pole_reused'] += 1
                    return ('pole', q[0], q[1], ry + ANCHOR_H)
            g = pole_ok(x, z, ry, footway_ok=relaxed == 2)
            if g is not None:
                poles.append([x, z, g, ry + ANCHOR_H + POLE_EXTRA])
                pole_pts.append((x, z))
                report['anchor_pole'] += 1
                return ('pole', x, z, ry + ANCHOR_H)
        if not relaxed:
            report['anchor_none'] += 1
        return None

    with gzip.open(os.path.join(ROOT, 'public', 'data', 'walls', 'walls.json.gz')) as f:
        faces = [LineString([tuple(w['p'][i:i + 2]) for i in range(0, len(w['p']), 4)]) for w in json.load(f)['walls'] if w['k'] != 'portal' and len(w['p']) >= 8]
    ftree = STRtree(faces)

    def mast(px, pz, nx, nz, sgn, ry, half):
        """(w30) Where a retaining wall stands along the street and nothing before it takes the wire: a mast behind the wall, on the level ground over it."""
        dx, dz = nx * sgn, nz * sgn
        if not any(math.hypot(px - a, pz - b) < r for a, b, r in OVER_WALL):
            return None
        for t in np.arange(half + 0.75, half + 9.0, 0.25):
            x, z = px + dx * t, pz + dz * t
            pt, way = Point(x, z), LineString([(px, pz), (x, z)])
            if not len(ftree.query(way, 'intersects')) or len(ftree.query(pt, 'dwithin', 0.6)):
                continue
            g, on = (float(hf.h(x + dx * e, z + dz * e)) for e in (2.0, 3.5))         # (the 2 m ground at the wall itself lies between its two levels)
            if not 1.6 < g - ry < ANCHOR_H - 1.0 or abs(g - on) > 0.3 or any(math.hypot(x - a, z - b) < r for a, b, r in PITS):
                continue
            if any(m.intersects(pt) for m in mouth) or len(ktree.query(pt.buffer(0.2), 'intersects')) or len(btree.query(pt.buffer(0.3), 'intersects')) or len(rtree.query(pt.buffer(0.3), 'intersects')):
                continue
            poles.append([x, z, g, max(ry + ANCHOR_H + POLE_EXTRA, g + MAST)])
            pole_pts.append((x, z))
            report['anchor_mast'] += 1
            return ('pole', x, z, ry + ANCHOR_H)
        return None

    # the real kerbs, and the lanes the buses drive in (build_traffic.py -> lanes.py; w18)
    with open(os.path.join(ROOT, 'data-raw', 'traffic', 'way_lanes.json')) as f:
        way_lanes = {int(k): v for k, v in json.load(f).items()}
    sections = {}

    def section(wid):
        if wid not in sections:
            sections[wid] = cross.of(ways[wid])
        return sections[wid]

    def measured(wid):
        return section(wid).measured

    def beside(wid, x, z, nx, nz):
        """(m along the way at (x, z), +1 where (nx, nz) points to the right of the way, else -1)"""
        c = section(wid)
        s = c.locate(x, z)[0]
        a, b = c.point(max(s - .5, 0), 0), c.point(min(s + .5, c.L), 0)
        return s, 1 if -(b[1] - a[1]) * nx + (b[0] - a[0]) * nz > 0 else -1

    def to_kerb(wid, x, z, nx, nz, sgn):
        s, side = beside(wid, x, z, nx * sgn, nz * sgn)
        return float(section(wid).kerb(s, side))

    def lane_off(wid, x, z, ux, uz, sgn):
        """m from the line to the middle of the lane a bus drives in, to the right of its direction (ux, uz) * sgn"""
        s, side = beside(wid, x, z, -uz * sgn, ux * sgn)            # side +1: it drives along the way
        own = way_lanes.get(wid, [[], []])[0 if side > 0 else 1]
        off = own[0] if own else max(0.0, float(section(wid).kerb(s, side)) - LANE_HALF)
        for a, b in (np.array(m) for m in bores.values() if len(m) == 2):         # in a vault and 2 m before its mouths: where there is height for it
            d = (b - a) / math.dist(a, b); r = np.array([-uz, ux]) * sgn; q = np.array([x, z]) + r * off - a
            if -2.0 < q @ d < math.dist(a, b) + 2.0 and abs(q @ [-d[1], d[0]]) < 8.0:
                over = abs(q @ [-d[1], d[0]]) - (OUTER_WIRE - 0.3)
                if over > 0:
                    off += over if (q @ [-d[1], d[0]]) * (r @ [-d[1], d[0]]) < 0 else -over
        return off

    # ------------------------------------------------------------------ pairs along each chain
    pairs = []
    spans = []
    arms = []
    held = {}   # wire node (cm) -> (span direction, how far it may slide along it): see relax()
    def trim_run(run, sup, n, open_start, open_end):
        """drop unsupported stations at the open ends of a run (k = station index; chain ends at a junction
        continue into the crossover and stay)"""
        if not run:
            return run
        lo, hi = 0, len(run)
        def is_open(k):
            return (k == 0 and open_start) or (k == n - 1 and open_end) or 0 < k < n - 1
        while hi - lo > 1 and not sup[run[lo][3]] and is_open(run[lo][3]):
            lo += 1
        while hi - lo > 1 and not sup[run[hi - 1][3]] and is_open(run[hi - 1][3]):
            hi -= 1
        if hi - lo < len(run):
            report['run_ends_trimmed'] += len(run) - (hi - lo)
        return run[lo:hi]

    ends = {}   # directed segment at the chain end -> (point, tangent) of the pair end / start
    for ch in chains:
        P = np.array([pos[n] for n in ch], dtype=float)
        seglen = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
        if seglen.sum() < 1.0:
            continue
        cum = np.concatenate([[0], np.cumsum(seglen)])
        total = cum[-1]
        Y = np.array([road_y(n) for n in ch])
        wids = [seg_way[(ch[i], ch[i + 1])] for i in range(len(ch) - 1)]
        dirs = {1: [(ch[i], ch[i + 1]) in dseg for i in range(len(ch) - 1)],
                -1: [(ch[i + 1], ch[i]) in dseg for i in range(len(ch) - 1)]}
        closed = ch[0] == ch[-1]
        t0 = 0.0 if (len(und[ch[0]]) == 1 and not closed) else min(TRIM, total * 0.3)
        t1 = total if (len(und[ch[-1]]) == 1 and not closed) else total - min(TRIM, total * 0.3)
        if t1 - t0 < 2.0:
            t0 = t1 = total / 2

        def at(s):
            i = int(np.clip(np.searchsorted(cum, s) - 1, 0, len(seglen) - 1))
            f = (s - cum[i]) / (seglen[i] or 1)
            x, z = P[i] + (P[i + 1] - P[i]) * f
            ux, uz = unit(*(P[i + 1] - P[i]))
            return x, z, ux, uz, Y[i] + (Y[i + 1] - Y[i]) * f, i

        # suspension stations: greedy, chord within DEV_MAX of the centre line, <= SPAN_MAX
        stations = [t0]
        while stations[-1] < t1 - 0.5:
            s0 = stations[-1]
            x0, z0 = at(s0)[:2]
            best = min(t1, s0 + SPAN_MAX)
            s = s0 + 2.0
            while s < best:
                x1, z1 = at(s)[:2]
                ch_l = math.hypot(x1 - x0, z1 - z0) or 1
                # max deviation of intermediate nodes from the chord
                dev = 0.0
                for k in range(len(cum)):
                    if s0 < cum[k] < s:
                        px, pz = P[k]
                        dev = max(dev, abs((x1 - x0) * (pz - z0) - (z1 - z0) * (px - x0)) / ch_l)
                if dev > DEV_MAX:
                    best = max(s0 + 3.0, s - 2.0)
                    break
                s += 2.0
            if t1 - best < 6.0 and best < t1:
                best = t1 if t1 - s0 <= SPAN_MAX else (s0 + t1) / 2
            stations.append(min(best, t1))
        if t1 - t0 < 2.0:
            stations = [t0]
        # tunnel mouths: a station right at each portal (hung from the headwall), none within 2 m of it, so the
        # wire is at tunnel height where it enters the barrel instead of cutting through the headwall
        tun = [bool(ways[wd].get('tunnel')) for wd in wids]
        mouth_s = [cum[k] for k in range(1, len(ch) - 1) if tun[k - 1] != tun[k] and t0 < cum[k] < t1]
        if mouth_s:
            stations = sorted([st for st in stations if all(abs(st - m) > 2.0 for m in mouth_s) or st in (t0, t1)] + mouth_s)

        def contact_h(st):
            i = int(np.clip(np.searchsorted(cum, st) - 1, 0, len(seglen) - 1))
            if tun[i]:
                return tun_h[wids[i]], wids[i]
            for k in range(1, len(ch) - 1):   # at a portal: the tunnel side's height
                if tun[k - 1] != tun[k] and abs(cum[k] - st) < 0.6:
                    return tun_h[wids[k - 1] if tun[k - 1] else wids[k]], wids[k - 1] if tun[k - 1] else wids[k]
            return CONTACT_H, None
        hcs = [contact_h(st) for st in stations]
        # per station: normal = bisector of the neighbouring chords (smooth on curves)
        sts = []
        for k, s in enumerate(stations):
            x, z, ux, uz, ry, i = at(s)
            if 0 < k < len(stations) - 1:
                xa, za = at(stations[k - 1])[:2]
                xb, zb = at(stations[k + 1])[:2]
                ux, uz = unit(xb - xa, zb - za)
            sts.append((x, z, ux, uz, ry, i))
        # span wires at every station that carries a pair (sup[k]: the station hangs from something)
        sup = [False] * len(sts)
        for k, (x, z, ux, uz, ry, i) in enumerate(sts):
            on = [sgn for sgn in (1, -1) if dirs[sgn][i]]
            if not on:
                continue
            nx, nz = -uz, ux
            hc, in_tun = hcs[k]
            if in_tun:
                # in the barrel / at the portal: a short hanger from the ceiling over each pair, no span or pole
                # (w20) under a vault up to its ceiling; where that is far over the wire, from a wire between its two walls, as in the Tunnel de la Barre
                pairs_at, v = sorted({sgn * lane_off(wids[i], x, z, ux, uz, sgn) for sgn in on}), vault.get(in_tun)
                high = v and ceiling(v, 0.0) > hc + 1.5
                if high:
                    spans.append([(x + nx * c, z + nz * c, ry + hc + 0.32 + (0.12 if abs(c) == v[0] else 0.0)) for c in [-v[0], *pairs_at, v[0]]])
                for c in pairs_at:
                    if not high:
                        arms.append([(x + nx * c, z + nz * c, ry + (ceiling(v, c) if v else hc + 0.4)), (x + nx * c, z + nz * c, ry + hc + 0.05)])
                    held[node_key(x + nx * c, z + nz * c)] = (nx, nz, 0.0)
                sup[k] = True
                report['tunnel_hung'] += 1
                continue
            wl, wr = (to_kerb(wids[i], x, z, nx, nz, sgn) for sgn in (-1, 1))
            t = tags_of.get(wids[i], {})
            pk = lambda side: t.get(f'parking:{side}', t.get('parking:both', 'no')) in ('lane', 'street_side', 'yes', 'marked', 'half_on_kerb', 'on_kerb')
            # pair centres across the street, from left (-n) to right (+n)
            pairs_at = sorted({sgn * lane_off(wids[i], x, z, ux, uz, sgn) for sgn in on})
            A = anchor(x, z, nx, nz, -1, wids[i], ry, wl, pk('left'))
            B = anchor(x, z, nx, nz, 1, wids[i], ry, wr, pk('right'))
            if not A and not B:
                # no wall, no room at the kerb: a pole further back (every station must hang from something,
                # or the wires float: visual QA ouchy-23 / stfrancois-24)
                A = anchor(x, z, nx, nz, -1, wids[i], ry, wl, True, relaxed=True)
                B = B or anchor(x, z, nx, nz, 1, wids[i], ry, wr, True, relaxed=True)
                # on a pavement: beside its walking line, on one side of the street if the other has no such place (one pole carries
                # both pairs); only where neither has, as far from the line as it goes (w19: 9 poles stood on pavements 1 to 2 m wide)
                for clear in (() if A or B else (WALK_CLEAR, 0.0)):
                    for side, w_ in ((-1, wl), (1, wr)):
                        if not A and side < 0 and (clear or not B):
                            A = anchor(x, z, nx, nz, side, wids[i], ry, w_, False, relaxed=2, clear=clear)
                        elif not B and side > 0 and (clear or not A):
                            B = anchor(x, z, nx, nz, side, wids[i], ry, w_, False, relaxed=2, clear=clear)
                if A or B:
                    report['anchor_relaxed'] += 1
            over = [(x + nx * c, z + nz * c, ry + CONTACT_H + 0.32) for c in pairs_at]
            sup[k] = bool(A or B)
            for c in pairs_at:
                held[node_key(x + nx * c, z + nz * c)] = (nx, nz, 1.2 if A and B else 0.4)   # a bracket arm is short
            def rosette(E):
                if E[0] == 'wall':
                    rosettes.append((E[1] + E[4] * 0.03, E[2] + E[5] * 0.03, E[3], E[4], E[5]))
            if A and B:
                spans.append([(A[1], A[2], A[3])] + over + [(B[1], B[2], B[3])])
                rosette(A); rosette(B)
            elif A or B:
                S = A or B
                if S[0] == 'wall':
                    # a span from a wall must end on something across the street (visual QA ouchy-w12-28,
                    # slopes-w12-25: wall spans ended in mid-air over the far pair): a pole further back first
                    side = 1 if S is A else -1
                    T = anchor(x, z, nx, nz, side, wids[i], ry, wr if side > 0 else wl, True, relaxed=True) or mast(x, z, nx, nz, side, ry, wr if side > 0 else wl)   # not on a footway
                    if T:
                        report['wall_far_pole'] += 1
                        A, B = (S, T) if S is A else (T, S)
                        spans.append([(A[1], A[2], A[3])] + over + [(B[1], B[2], B[3])])
                        rosette(A); rosette(B)
                        S = None
                    elif math.hypot(S[1] - over[-1 if S is A else 0][0], S[2] - over[-1 if S is A else 0][1]) > 7.0:
                        # nothing across and too far for a wall bracket: no span here (the pair runs on to the
                        # next station) rather than a wire ending in the air
                        report['wall_single_dropped'] += 1
                        S = None
                if S is not None:
                    # bracket arm from the pole (or a wall bracket) across the wires, the span wire as its stay
                    far = over[-1] if S is A else over[0]
                    fx, fz = far[0] + (nx if S is A else -nx) * 0.5, far[1] + (nz if S is A else -nz) * 0.5
                    if S[0] == 'wall':
                        report['wall_bracket'] += 1
                    arms.append([(S[1], S[2], S[3] - 0.5), (fx, fz, far[2] + 0.05)])
                    spans.append([(S[1], S[2], S[3])] + (over if S is A else over[::-1]))
                    rosette(S)
            else:
                report['span_unsupported'] += 1

        # pairs per direction, split where the direction has no wires; a run that ends in the open (dead end,
        # or where its direction stops having wires) is cut back to its last supported station (visual QA ouchy-23)
        open_start = len(und[ch[0]]) == 1 and not closed
        open_end = len(und[ch[-1]]) == 1 and not closed
        for sgn in (1, -1):
            run = []
            for k, (x, z, ux, uz, ry, i) in enumerate(sts):
                if not dirs[sgn][i]:
                    run = trim_run(run, sup, len(sts), open_start, open_end)
                    if len(run) >= 2:
                        pairs.append(run)
                    run = []
                    continue
                off = lane_off(wids[i], x, z, ux, uz, sgn)
                rx, rz = -uz * sgn, ux * sgn   # right of the travel direction
                run.append((x + rx * off, z + rz * off, ry + hcs[k][0], k))
            run = trim_run(run, sup, len(sts), open_start, open_end)
            if len(run) >= 2 or (len(run) == 1 and len(sts) == 1):
                pairs.append(run)
            # chain-end records for the crossovers
            if sgn == 1:
                first_seg, last_seg = (ch[0], ch[1]), (ch[-2], ch[-1])
            else:
                first_seg, last_seg = (ch[-1], ch[-2]), (ch[1], ch[0])
            # record ends by recomputing from the stations (independent of the runs)
            seq = sts if sgn == 1 else sts[::-1]
            if seq:
                for which, (x, z, ux, uz, ry, i), seg in (('start', seq[0], first_seg), ('end', seq[-1], last_seg)):
                    if seg not in dseg:
                        continue
                    off = lane_off(wids[i], x, z, ux, uz, sgn)
                    tx, tz = ux * sgn, uz * sgn
                    rx, rz = -tz, tx
                    hk = hcs[0 if (which == 'start') == (sgn == 1) else -1][0]
                    ends[(which, seg)] = (x + rx * off, z + rz * off, ry + hk, tx, tz)
    # ------------------------------------------------------------------ crossovers at junctions
    nconn = 0
    for p, n, q in turns:
        e = ends.get(('end', (p, n)))
        s = ends.get(('start', (n, q)))
        if not e or not s:
            continue
        ex, ez, ey, etx, etz = e
        sx, sz, sy, stx, stz = s
        d = math.hypot(sx - ex, sz - ez)
        if d < 0.5 or d > 60:
            continue
        # quadratic Bezier, control at the intersection of the end tangents
        den = etx * stz - etz * stx
        cx, cz = (ex + sx) / 2, (ez + sz) / 2
        if abs(den) > 0.05:
            tt = ((sx - ex) * stz - (sz - ez) * stx) / den
            if 0 < tt < d * 1.2:
                cx, cz = ex + etx * tt, ez + etz * tt
        n_pts = max(2, int(math.ceil(d / 5.0)))
        pts = []
        for k in range(n_pts + 1):
            u = k / n_pts
            x = (1 - u) ** 2 * ex + 2 * u * (1 - u) * cx + u * u * sx
            z = (1 - u) ** 2 * ez + 2 * u * (1 - u) * cz + u * u * sz
            pts.append((x, z, ey + (sy - ey) * u, -1))
        pairs.append(pts)
        nconn += 1
    report['crossovers'] = nconn
    pairs, spans = relax(pairs, spans, held, report)

    out = {
        'version': 1, 'h': CONTACT_H,
        'pairs': [[v for (x, z, y, _) in run for v in (r1(x), r1(z), r2(y))] for run in pairs if len(run) >= 2],
        'spans': [[v for (x, z, y) in sp for v in (r1(x), r1(z), r2(y))] for sp in spans],
        'arms': [[v for (x, z, y) in a for v in (r1(x), r1(z), r2(y))] for a in arms],
        'rosettes': [v for (x, z, y, ox, oz) in rosettes for v in (r1(x), r1(z), r2(y), round(ox, 3), round(oz, 3))],
        'poles': [v for (x, z, yb, top) in poles for v in (r1(x), r1(z), r2(yb), r2(top - yb))],
    }
    size = write_json(os.path.join(OUT, 'wires.json'), out)
    km = sum(math.hypot(r[i + 3] - r[i], r[i + 4] - r[i + 1]) for r in out['pairs'] for i in range(0, len(r) - 3, 3)) / 1000
    report.update(pairs=len(out['pairs']), spans=len(out['spans']), arms=len(out['arms']), poles=len(poles),
                  pair_km=round(km, 1), bytes=size)
    os.makedirs(REPORT, exist_ok=True)
    with open(os.path.join(REPORT, 'wires.json'), 'w') as f:
        json.dump(dict(report), f, indent=1)
    print(json.dumps(dict(report), indent=1))


if __name__ == '__main__':
    main()
