"""Traffic pipeline: the car road network (for moving traffic) and parked cars.

Inputs : data-raw/osm/osm.json (tags: access, oneway, lanes, maxspeed, trolley_wire, parking*),
         public/data/roads/roads.json (geometry already in the local frame, bridge deck heights),
         public/data/terrain (heightfield, to keep parked cars off walls and out of the lake),
         public/data/docks/docks.json (keep the dock areas free).
Outputs: public/data/traffic/network.json  car carriageways split at junctions
         public/data/traffic/parked.json   parked cars (flat int array, see FORMAT below)
         reports/traffic/pipeline.json     counts and rejection reasons

Run: .venv/bin/python -I pipeline/traffic/build_traffic.py && .venv/bin/python -I pipeline/traffic/build_wires.py \
       && node pipeline/traffic/validate.mjs   (placement validator: moves / drops violators)

FORMAT (keep in sync with src/world/traffic/format.js)
network.json: { version, kinds: [..], junctions: [x, z, ...], rounds: [[junction, x, z, m to the edge of its dome, to the middle of the road round it, to the outer circle], ...],
                links: [[a, b, kindIdx, width, lanesFwd, lanesBwd, speedKmh, flags, [x, z, ...], [y, ...] | 0, [parked right, left],
                         [[lanes along], [lanes against]]], ...] }   (lanes: m right of the line in the direction of travel, rightmost first)
              a/b: junction indices at the first/last point. lanesFwd: lanes in drawing order, lanesBwd: against it.
              flags: 1 bus line (trolley wire / busway), 2 bus only, 4 destination only (low spawn weight),
                     8 cycle lane on the right, 16 cycle lane on the left, 32 roundabout, 64 bus lane against a one-way street,
                     128 (256) the rightmost lane along (against) the drawing order is a bus lane: cars keep out of it.
parked.json:  { version, cars: [x*10, z*10, headingDeg, type*16 + colour, ...], inBays: n }   (the first n stand in measured bays)
"""
import json
import math
import os
import random
import sys
from collections import Counter, defaultdict

import numpy as np
from shapely import STRtree, union_all
from shapely.geometry import LineString, Point, Polygon, box
from shapely.affinity import rotate, translate

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'roads'))
sys.path.insert(0, HERE)
import lanes as way_lanes  # noqa: E402
import older  # noqa: E402  (places as they were before their building works)
import street as cross  # noqa: E402  (the real cross-sections)
from common import ROOT, RAW_OSM, Heightfield, r1, to_local, write_json  # noqa: E402
from routes import load_routes, node_sequence, display_lines  # noqa: E402

OUT = os.path.join(ROOT, 'public', 'data', 'traffic')
PARK_STRIP = 2.1  # m, parallel parking strip inside the carriageway edge
LANE_CLEAR = 1.3  # m each side of a lane's middle without parked cars (placement.js has the exact rule)
REPORT = os.path.join(ROOT, 'reports', 'traffic')

# speed defaults (km/h) for kinds that carry moving traffic
CAR_KINDS = {'primary': 50, 'secondary': 50, 'tertiary': 50, 'residential': 30, 'unclassified': 30,
             'primary_link': 40, 'secondary_link': 40, 'tertiary_link': 40, 'busway': 40}
KINDS = list(CAR_KINDS)
NO_ACCESS = {'no', 'private', 'permit', 'agricultural', 'forestry', 'delivery', 'emergency', 'customers'}
# streets that are pedestrian zones in reality even where a car class is mapped (Flon, Palud, Bourg, Escaliers)
EXCLUDE_NAMES = {"Place de l'Europe", 'Rue de Bourg', 'Place de la Palud', 'Rue du Pont', 'Escaliers du Marché',
                 'Rue Saint-François', "Rue de l'Ale", 'Rue Saint-Laurent', 'Rue de la Louve'}

# vehicle types (index = type id in parked.json / format.js)
TYPES = ['hatch', 'sedan', 'estate', 'suv', 'van']
LENGTH = [4.28, 4.71, 4.69, 4.51, 5.05]
WIDTH = [1.79, 1.83, 1.83, 1.86, 1.90]
TYPE_W_STREET = [0.30, 0.18, 0.20, 0.25, 0.07]
TYPE_W_LOT = [0.28, 0.20, 0.22, 0.25, 0.05]
# colours (index = colour id): white, pearl, silver, grey, anthracite, black, dark blue, red, dark green, beige
COLOUR_W = [0.19, 0.05, 0.12, 0.17, 0.13, 0.15, 0.09, 0.05, 0.03, 0.02]  # keep in sync with format.js

rng = random.Random(1291)
NPOS = {}


def pick(weights):
    r = rng.random() * sum(weights)
    for i, w in enumerate(weights):
        r -= w
        if r <= 0:
            return i
    return len(weights) - 1


def local_ring(geom):
    xs, zs = to_local([p['lon'] for p in geom], [p['lat'] for p in geom])
    return list(zip(xs.tolist(), zs.tolist()))


def footprint(x, z, h, L, W):
    """car rectangle at (x, z), heading h (rad, clockwise from north, dir = (sin h, -cos h))."""
    dx, dz = math.sin(h), -math.cos(h)
    rx, rz = -dz, dx
    hl, hw = L / 2, W / 2
    return Polygon([(x + dx * hl + rx * hw, z + dz * hl + rz * hw), (x + dx * hl - rx * hw, z + dz * hl - rz * hw),
                    (x - dx * hl - rx * hw, z - dz * hl - rz * hw), (x - dx * hl + rx * hw, z - dz * hl + rz * hw)])


def weave(p, sec, lanes, bays):
    """A link [x, z, ...] bent so that its lanes ([along], [against], m right of it in the direction of travel) get past the measured
    bays beside it (polygons): where cars stand now left, now right, one drives in curves between them. sec: the street, for its kerbs."""
    line = LineString(list(zip(p[::2], p[1::2])))
    L = line.length
    if L < 16 or not bays or not (lanes[0] or lanes[1]):
        return p
    s = np.arange(0, L + .01, L / max(1, round(L / 1.5)))
    a, b = (np.array([line.interpolate(float(np.clip(v + o, 0, L))).coords[0] for v in s]) for o in (-1., 1.))
    t = (b - a) / (np.hypot(*(b - a).T)[:, None] + 1e-9)
    c = np.array([line.interpolate(float(v)).coords[0] for v in s])
    n = np.c_[-t[:, 1], t[:, 0]]                               # to the right
    kerb = np.empty((len(s), 2))
    for i, (x, z) in enumerate(c):
        u, off = sec.locate(x, z)
        q = sec.point(u, 1.)
        way = 1 if (q[0] - x) * n[i, 0] + (q[1] - z) * n[i, 1] > 0 else -1
        kerb[i] = [float(sec.kerb(u, -way)) + way * off, float(sec.kerb(u, way)) - way * off]
    lo, hi = -kerb[:, 0] + .95, kerb[:, 1] - .95
    for g in bays:
        q = np.array(g.exterior.coords)[:4]
        i = [int(np.argmin(((c - k) ** 2).sum(1))) for k in q]
        v = [float((k - c[j]) @ n[j]) for k, j in zip(q, i)]
        side = 1 if sum(v) > 0 else -1
        near, k0, k1 = min(w * side for w in v), max(min(i) - 2, 0), max(i) + 3
        if side > 0:
            hi[k0:k1] = np.minimum(hi[k0:k1], near - cross.BESIDE)
        else:
            lo[k0:k1] = np.maximum(lo[k0:k1], -near + cross.BESIDE)
    every = [*lanes[0], *(-v for v in lanes[1])]
    lo, hi = lo - min(every), hi - max(every)
    spare = np.clip((hi - lo) / 2, 0, .2)                      # a little more where there is room: cars stand off the kerb
    lo, hi = lo + spare, hi - spare
    d = np.where(lo <= hi, np.clip(0., lo, hi), np.nan)
    if np.isnan(d).all() or np.nanmax(abs(d)) < .1:
        return p
    d = np.interp(s, s[~np.isnan(d)], d[~np.isnan(d)])
    for _ in range(3):                                         # gentle curves
        e = np.pad(d, 3, 'edge')
        d = np.convolve(e, np.ones(5) / 5, 'same')[3:-3]
    d = np.clip(d, -2.2, 2.2) * np.clip(np.minimum(s, L - s) / 7., 0, 1)       # (both ends stay in their junction)
    q = LineString(c + n * d[:, None]).simplify(.06)
    return [r1(v) for xz in ([(p[0], p[1])] + list(q.coords)[1:-1] + [(p[-2], p[-1])]) for v in xz]


def heading_of(dx, dz):
    return math.atan2(dx, -dz)


# ------------------------------------------------------------------ tl lines
# vehicle per line (tl fleet 2026: Hess lighTram 25 double-articulated trolleybuses on line 9, articulated
# Swisstrolley / lighTram 19 on the other trolleybus lines, articulated or 12 m diesel-hybrid buses elsewhere)
VEHICLE = {'9': 'dbl', '17': 'art', '18': 'art', '33': 'art', '60': 'art'}
# daytime headway per direction (s)
HEADWAY = {'1': 450, '2': 480, '3': 600, '4': 600, '6': 450, '7': 450, '8': 450, '9': 360, '20': 600, '21': 480,
           '25': 480, '16': 600, '17': 600, '18': 600, '13': 900, '19': 900, '24': 900, '33': 900, '41': 900,
           '42': 1200, '47': 900, '48': 1200, '49': 1200, '60': 1200}


def build_lines(route_seqs, route_nodes, links, link_nodes, report):
    """lines.json: every tl route as runs of hops (link index, direction) with its stops."""
    bs_path = os.path.join(ROOT, 'public', 'data', 'roads', 'busstops.json')
    ROAD_STOPS = [tuple(q) for q in json.load(open(bs_path))['stops']] if os.path.exists(bs_path) else []
    report_snap = [0]
    by_start = {}
    for li, l in enumerate(links):
        nd = link_nodes.get(id(l))
        if not nd or len(nd) < 2:
            continue
        if l[4] > 0:
            by_start[(nd[0], nd[1])] = (li, 1, nd)
        if l[5] > 0:
            by_start[(nd[-1], nd[-2])] = (li, -1, nd[::-1])
    names = []
    name_idx = {}
    out = []
    breaks = []
    for r, seq in route_seqs:
        t = r['tags']
        runs = []
        hops = []
        i = 0
        while i < len(seq) - 1:
            a, b = seq[i], seq[i + 1]
            hit = by_start.get((a, b)) if a is not None and b is not None else None
            if hit:
                li, d, nd = hit
                if seq[i:i + len(nd)] == nd:
                    hops.append((li, d))
                    i += len(nd) - 1
                    continue
            if hops:
                runs.append(hops)
                if a is not None and a in NPOS:
                    breaks.append((t.get('ref'), round(NPOS[a][0]), round(NPOS[a][1]), 'no-link' if b is not None else 'gap'))
            hops = []
            i += 1
        if hops:
            runs.append(hops)
        # stops (stop positions; platforms when a route has none)
        st = [m for m in r['members'] if m['type'] == 'node' and m['role'].startswith('stop')]
        if not st:
            st = [m for m in r['members'] if m['type'] == 'node' and m['role'].startswith('platform')]
        stop_pts = []
        for m in st:
            n = route_nodes.get(m['ref'])
            if not n:
                continue
            x, z = to_local([n['lon']], [n['lat']])
            nm = n.get('tags', {}).get('name', '')
            x, z = float(x[0]), float(z[0])
            # align with the roads agent's published stops (where the props agent puts the shelters)
            near = min(ROAD_STOPS, key=lambda q: (q[0] - x) ** 2 + (q[1] - z) ** 2, default=None)
            if near and math.hypot(near[0] - x, near[1] - z) < 20:
                x, z = near
                report_snap[0] += 1
            stop_pts.append((x, z, nm))
        ref = t.get('ref', '?')
        for hops in runs:
            # run polyline (travel direction) with hop index per vertex
            P, H, S = [], [], []
            for hi, (li, d) in enumerate(hops):
                p = links[li][8]
                pts = [(p[2 * k], p[2 * k + 1]) for k in range(len(p) // 2)]
                if d < 0:
                    pts = pts[::-1]
                acc = 0.0
                for k, q in enumerate(pts):
                    if k:
                        acc += math.hypot(q[0] - pts[k - 1][0], q[1] - pts[k - 1][1])
                    P.append(q); H.append(hi); S.append(acc)
            L = 0.0
            for k in range(1, len(P)):
                if H[k] == H[k - 1]:
                    L += math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1])
            if L < 250:
                continue
            stops = []
            G = [0.0]
            for k in range(1, len(P)):
                G.append(G[-1] + (math.hypot(P[k][0] - P[k - 1][0], P[k][1] - P[k - 1][1]) if H[k] == H[k - 1] else 0.0))
            for (x, z, nm) in stop_pts:
                best = None
                for k in range(len(P) - 1):
                    if H[k] != H[k + 1]:
                        continue
                    ax, az = P[k]; bx, bz = P[k + 1]
                    dx, dz = bx - ax, bz - az
                    l2 = dx * dx + dz * dz
                    u = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2)) if l2 > 0 else 0.0
                    dd = math.hypot(ax + dx * u - x, az + dz * u - z)
                    if best is None or dd < best[0]:
                        best = (dd, H[k], S[k] + u * math.sqrt(l2), G[k] + u * math.sqrt(l2))
                if best and best[0] < 12:
                    if nm not in name_idx:
                        name_idx[nm] = len(names)
                        names.append(nm)
                    stops.append((best[3], best[1], round(best[2], 1), name_idx[nm]))
            stops.sort()
            # drop duplicates (stop + platform of the same stop)
            ded = []
            for sp in stops:
                if ded and sp[0] - ded[-1][0] < 25:
                    continue
                ded.append(sp)
            out.append({
                'ref': ref, 'mode': t.get('route'), 'from': t.get('from', ''), 'to': t.get('to', ''),
                'display': display_lines(t.get('to', '')), 'vehicle': 'art' if t.get('route') == 'trolleybus' else 'solo',
                'trolley': t.get('route') == 'trolleybus', 'headway': HEADWAY.get(ref, 900), 'len': round(L),
                'hops': [v for h in hops for v in h], 'stops': [[sp[1], sp[2], sp[3]] for sp in ded],
            })
            if ref in VEHICLE:
                out[-1]['vehicle'] = VEHICLE[ref]
    size = write_json(os.path.join(OUT, 'lines.json'), {'version': 1, 'source': 'OpenStreetMap contributors (ODbL)', 'names': names, 'lines': out})
    report['lines'] = Counter()
    report['lines']['runs'] = len(out)
    report['lines']['refs'] = len({o['ref'] for o in out})
    report['lines']['stops'] = sum(len(o['stops']) for o in out)
    report['lines']['km'] = round(sum(o['len'] for o in out) / 1000, 1)
    report['lines']['bytes'] = size
    report['lines']['stops_snapped_to_roads'] = report_snap[0]
    report['line_breaks'] = Counter({f'{b[0]}@{b[1]},{b[2]}:{b[3]}': 1 for b in breaks})


def main():
    osm = older.elements(json.load(open(RAW_OSM))['elements'])
    roads = json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')))
    docks = json.load(open(os.path.join(ROOT, 'public', 'data', 'docks', 'docks.json')))['docks']
    hf = Heightfield()
    tags_of = {e['id']: e.get('tags', {}) for e in osm if e['type'] == 'way'}
    report = {'network': Counter(), 'parked': Counter(), 'rejected': Counter(), 'bays_without': Counter()}

    # ------------------------------------------------------------------ pedestrian areas
    ped_polys = []
    for e in osm:
        t = e.get('tags', {})
        if e['type'] != 'way' or 'geometry' not in e:
            continue
        if (t.get('highway') == 'pedestrian' and t.get('area') == 'yes') or t.get('place') == 'square':
            ring = local_ring(e['geometry'])
            if len(ring) >= 4:
                p = Polygon(ring).buffer(0)
                if p.area > 50:
                    ped_polys.append(p)
    ped_tree = STRtree(ped_polys)

    # ------------------------------------------------------------------ tl routes (bus lines)
    routes, route_nodes = load_routes()
    way_nodes = {w['id']: list(w['nodes']) for w in roads['ways'] if not (w.get('tunnel') and not w.get('ys')) and not w.get('indoor')}
    route_seqs = [(r, node_sequence(r, way_nodes)) for r in routes]
    for w in roads['ways']:
        for k, nd in enumerate(w['nodes']):
            NPOS[nd] = (w['pts'][2 * k], w['pts'][2 * k + 1])
    used_dir = set()
    bus_way_ids = set()
    for r, seq in route_seqs:
        for a, b in zip(seq, seq[1:]):
            if a is not None and b is not None:
                used_dir.add((a, b))
        bus_way_ids.update(m['ref'] for m in r['members'] if m['type'] == 'way')
    report['network']['tl_routes'] = len(routes)

    # ------------------------------------------------------------------ car ways
    car_ways = []
    for w in roads['ways']:
        k = w['kind']
        if (w.get('tunnel') and not w.get('ys')) or w.get('indoor') or w.get('area'):  # graded through-tunnels (roads tunnel_grades) carry traffic
            continue
        bus_used = w['id'] in bus_way_ids and any((a, b) in used_dir or (b, a) in used_dir for a, b in zip(w['nodes'], w['nodes'][1:]))
        if k not in CAR_KINDS:
            if not (bus_used and k in ('service', 'living_street', 'pedestrian', 'unclassified', 'busway')):
                continue
            k = 'busway'  # bus-only street (square crossing, bus lane way)
        t = tags_of.get(w['id'], {})
        bus_only = k == 'busway'
        if t.get('access') in NO_ACCESS or t.get('motor_vehicle') in NO_ACCESS or t.get('vehicle') in NO_ACCESS \
                or t.get('motorcar') in NO_ACCESS:
            if not bus_used:
                report['network']['excluded_access'] += 1
                continue
            bus_only = True
        if w.get('name') in EXCLUDE_NAMES:
            if not bus_used:
                report['network']['excluded_name'] += 1
                continue
            bus_only = True
        pts = w['pts']
        n = len(pts) // 2
        if n < 2:
            continue
        line = LineString([(pts[2 * i], pts[2 * i + 1]) for i in range(n)])
        inside = sum(line.intersection(ped_polys[i]).length for i in ped_tree.query(line))
        if line.length > 0 and inside > 0.5 * line.length:
            if not bus_used:
                report['network']['excluded_pedestrian_area'] += 1
                continue
            bus_only = True
        if bus_only:
            report['network']['bus_only_ways'] += 1
        nodes = list(w['nodes'])
        ys = list(w['ys']) if w.get('ys') else None
        ow = t.get('oneway')
        oneway = ow in ('yes', '1', 'true', '-1') or t.get('junction') in ('roundabout', 'circular')
        if ow == '-1':  # drawn against the traffic direction: reverse
            pts = sum(([pts[2 * i], pts[2 * i + 1]] for i in reversed(range(n))), [])
            nodes = nodes[::-1]
            ys = ys[::-1] if ys else None
        if ow == 'no':
            oneway = False
        lanes = int(float(t.get('lanes', '0').split(';')[0] or 0)) if t.get('lanes', '').replace('.', '').isdigit() else 0
        lf = int(t['lanes:forward']) if t.get('lanes:forward', '').isdigit() else 0
        lb = int(t['lanes:backward']) if t.get('lanes:backward', '').isdigit() else 0
        if oneway:
            lf, lb = max(1, lf or lanes or 1), 0
        else:
            if not (lf and lb):
                tot = lanes if lanes >= 2 else 2
                lf, lb = tot // 2, tot - tot // 2
                if lanes == 0 and w['width'] < 5.6:  # narrow residential: still two-way, single shared lanes
                    lf, lb = 1, 1
        lf, lb = min(lf, 3), min(lb, 3)
        real, lanes_bus = way_lanes.count(w, ow == '-1'), 0
        if real and (real[1] > 0 or oneway) and real[0]:     # surveyed: as many lanes as the street has
            lf, lb = real[0], 0 if oneway else real[1]
            lanes_bus = (128 if real[2] else 0) | (256 if real[3] and lb else 0)
        ms = t.get('maxspeed', '')
        speed = int(ms) if ms.isdigit() else CAR_KINDS[k]
        flags = lanes_bus
        if t.get('trolley_wire') == 'yes' or k == 'busway':
            flags |= 1
        if bus_only or k == 'busway' or t.get('motor_vehicle') == 'no' and t.get('bus') in ('yes', 'designated'):
            flags |= 2
        # a tl line driven against a one-way street: contraflow bus lane (flag 64: backward lanes bus only)
        if lb == 0 and any((b, a) in used_dir for a, b in zip(nodes, nodes[1:])):
            lb = 1
            flags |= 64
            report['network']['contraflow_bus'] += 1
        if any((a, b) in used_dir or (b, a) in used_dir for a, b in zip(nodes, nodes[1:])):
            flags |= 1  # bus line
        if t.get('access') == 'destination' or t.get('motor_vehicle') == 'destination' or t.get('vehicle') == 'destination':
            flags |= 4
        cb = t.get('cycleway:both', t.get('cycleway', ''))
        cr = t.get('cycleway:right', cb)
        cl = t.get('cycleway:left', cb)
        if cr in ('lane', 'opposite_lane'):
            flags |= 8
        if cl in ('lane', 'opposite_lane'):
            flags |= 16
        if t.get('junction') in ('roundabout', 'circular'):
            flags |= 32
        # parallel parking lanes inside the carriageway the roads layer draws (OSM width = kerb to kerb): a 2.1 m
        # strip per side, where the rest still holds the traffic lanes (QA gare-w11-12 / ouchy-w11-10: rows
        # placed beyond width / 2 stood on the pavement or the verge). pk[+1] = right of pts, pk[-1] = left.
        pk = {1: 0.0, -1: 0.0}
        for side, sgn in (('right', 1), ('left', -1)):
            v = t.get(f'parking:{side}', t.get('parking:both'))
            orient = t.get(f'parking:{side}:orientation', t.get('parking:both:orientation', 'parallel'))
            if v in ('lane', 'street_side', 'yes', 'marked', 'half_on_kerb', 'on_kerb') and orient == 'parallel' \
                    and not flags & (8 if sgn > 0 else 16):
                pk[sgn if ow != '-1' else -sgn] = PARK_STRIP
        need = (lf + lb) * (2.0 if k in ('residential', 'living_street', 'unclassified', 'service') else 2.75)
        if pk[1] and pk[-1] and w['width'] - pk[1] - pk[-1] < need:  # room for one strip only: the right one
            pk[-1] = 0.0
        if w['width'] - pk[1] - pk[-1] < need:
            pk = {1: 0.0, -1: 0.0}
        report['network']['parking_strips'] += (pk[1] > 0) + (pk[-1] > 0)
        car_ways.append(dict(id=w['id'], name=w.get('name'), kind=k, width=w['width'], pts=pts, nodes=nodes, ys=ys, rec=w, turned=ow == '-1',
                             lf=lf, lb=lb, speed=speed, flags=flags, bridge=bool(w.get('bridge')), tags=t, pk=pk))
    report['network']['car_ways'] = len(car_ways)
    os.makedirs(os.path.join(ROOT, 'data-raw', 'traffic'), exist_ok=True)
    with open(os.path.join(ROOT, 'data-raw', 'traffic', 'way_lanes.json'), 'w') as f:      # way: [lanes along it, lanes against it], for build_wires.py
        per = {}
        for w in car_ways:
            a_, b_ = way_lanes.offsets(w['rec'], w['lf'], w['lb'], (w['pk'][1], w['pk'][-1]), turned=w['turned'])[2:]
            per[w['id']] = [b_, a_] if w['turned'] else [a_, b_]
        json.dump(per, f)

    # ------------------------------------------------------------------ split at junctions
    deg = Counter()
    for w in car_ways:
        for i, nd in enumerate(w['nodes']):
            deg[nd] += 1 if i in (0, len(w['nodes']) - 1) else 2
    jidx = {}
    junctions = []

    def jid(nd, x, z):
        if nd not in jidx:
            jidx[nd] = len(junctions) // 2
            junctions.extend([r1(x), r1(z)])
        return jidx[nd]

    # (w21) bollards, a block or a gate across the street: no link leads past them, the two sides are two dead ends
    with open(os.path.join(ROOT, 'pipeline', 'traffic', 'data', 'barriers.json')) as f:
        shut = {b['node'] for b in json.load(f)}

    def end_of(w, i, side):
        nd = w['nodes'][i]
        return (nd, w['id'], side) if nd in shut else nd

    links = []
    link_nodes = {}
    stalls, driven = defaultdict(list), defaultdict(list)            # measured bays of a way, and the lanes past them
    for way, _, L, W_, *q in cross.survey().get('stalls', []):
        stalls[way] += [footprint(x, z, math.radians(deg), L, W_) for x, z, deg in zip(q[::3], q[1::3], q[2::3])]
    for w in car_ways:
        n = len(w['nodes'])
        start = 0
        for i in range(1, n):
            if i == n - 1 or deg[w['nodes'][i]] != 2 or w['nodes'][i] in shut:
                p = w['pts'][2 * start:2 * i + 2]
                L = sum(math.hypot(p[2 * k + 2] - p[2 * k], p[2 * k + 3] - p[2 * k + 1]) for k in range(len(p) // 2 - 1))
                if L > 0.5:
                    a = jid(end_of(w, start, 'after'), p[0], p[1])
                    b = jid(end_of(w, i, 'before'), p[-2], p[-1])
                    ys = [round(v, 2) for v in w['ys'][start:i + 1]] if w['ys'] else 0
                    # its real kerbs and lanes on this stretch (w18)
                    s0 = sum(math.hypot(w['pts'][2 * k + 2] - w['pts'][2 * k], w['pts'][2 * k + 3] - w['pts'][2 * k + 1]) for k in range(start))
                    whole = cross.of(w['rec']).L
                    span = (whole - s0 - L, whole - s0) if w['turned'] else (s0, s0 + L)
                    left, right, f_, b_ = way_lanes.offsets(w['rec'], w['lf'], w['lb'], (w['pk'][1], w['pk'][-1]), *span, turned=w['turned'])
                    p = [r1(v) for v in p]
                    if w['id'] in stalls and not ys and not w['flags'] & 1:              # (buses and their wires keep to the measured lane)
                        q = weave(p, cross.of(w['rec']), (f_, b_), stalls[w['id']])
                        report['network']['weaving'] += q is not p
                        p = q
                    links.append([a, b, KINDS.index(w['kind']), round(left + right, 2), w['lf'], w['lb'], w['speed'],
                                  w['flags'], p, ys, [w['pk'][1], w['pk'][-1]], [f_, b_]])
                    link_nodes[id(links[-1])] = w['nodes'][start:i + 1]
                    if w['id'] in stalls:
                        g = LineString(list(zip(p[::2], p[1::2])))
                        driven[w['id']] += [q for q in [g.offset_curve(v) for v in f_] + [g.offset_curve(-v) for v in b_] if not q.is_empty]
                start = i
    # drop small components (cars would only bounce around in them)
    parent = list(range(len(junctions) // 2))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i
    for l in links:
        parent[find(l[0])] = find(l[1])
    comp_len = Counter()
    for l in links:
        p = l[8]
        comp_len[find(l[0])] += sum(math.hypot(p[2 * k + 2] - p[2 * k], p[2 * k + 3] - p[2 * k + 1]) for k in range(len(p) // 2 - 1))
    keep = [l for l in links if comp_len[find(l[0])] >= 150]
    report['network']['dropped_small_components'] = len(links) - len(keep)
    # re-index junctions
    used = sorted({l[0] for l in keep} | {l[1] for l in keep})
    remap = {old: new for new, old in enumerate(used)}
    jout = []
    for old in used:
        jout.extend(junctions[2 * old:2 * old + 2])
    for l in keep:
        l[0], l[1] = remap[l[0]], remap[l[1]]
    report['network']['links'] = len(keep)
    report['network']['junctions'] = len(used)
    report['network']['km'] = round(sum(comp_len[c] for c in set(find(i) for i in range(len(parent))) if comp_len[c] >= 150) / 1000, 1)
    # the small roundabouts: a junction in one point, whose cars go round its middle (roads/roundabouts.json `domes`)
    rounds = [[remap[jidx[q['node']]], *q['at'], q['dome'][-2], q['ring'], q['out']] for q in cross.domes() if jidx.get(q['node']) in remap]
    report['network']['rounds'] = len(rounds)
    size = write_json(os.path.join(OUT, 'network.json'), {'version': 1, 'kinds': KINDS, 'junctions': jout, 'links': keep, 'rounds': rounds})
    report['network']['bytes'] = size
    build_lines(route_seqs, route_nodes, keep, link_nodes, report)

    # ------------------------------------------------------------------ blockers for parked cars
    hard = []  # (geometry, reason)
    # (a garage or a station under it: its outline on the map is no house where the ground lies on its roof; a painted bay there takes a car, w19)
    with open(os.path.join(ROOT, 'pipeline', 'terrain', 'tops.json')) as f:
        tops = [a for a in json.load(f)['areas'] if a.get('house')]
    decks = union_all([Polygon(a['poly']).buffer(0) for a in tops]).difference(union_all([Polygon(k).buffer(0) for a in tops for k in a.get('keep', [])]))
    for e in osm:
        t = e.get('tags', {})
        if e['type'] == 'way' and 'building' in t and 'geometry' in e and t.get('layer', '0') not in ('-1', '-2'):
            ring = local_ring(e['geometry'])
            if len(ring) >= 4:
                house = Polygon(ring).buffer(0)
                hard += [(house.difference(decks), 'building'), (house.intersection(decks), 'roof')]
    FOOT = {'footway', 'path', 'cycleway', 'steps', 'pedestrian', 'track', 'bridleway', 'living_street'}
    measured = STRtree([g for q in stalls.values() for g in q])
    for w in roads['ways']:
        if w.get('tunnel') or w.get('indoor') or w.get('area') or w['kind'] in ('elevator', 'corridor', 'platform', 'bus_stop'):
            continue
        p = w['pts']
        n = len(p) // 2
        if n < 2:
            continue
        line = LineString([(p[2 * i], p[2 * i + 1]) for i in range(n)])
        if w['id'] in driven:
            hard += [(g.buffer(LANE_CLEAR, cap_style='flat'), 'carriageway') for g in driven[w['id']]]
        elif w.get('e') and w['id'] in per:                       # the kerb lies behind the parked cars: only its lanes stay free
            sec = cross.of(w)
            for t in per[w['id']][0] + [-v for v in per[w['id']][1]]:
                hard.append((sec.band(lambda q: np.full(len(q), t - LANE_CLEAR), lambda q: np.full(len(q), t + LANE_CLEAR)), 'carriageway'))
        elif w.get('e') and w['kind'] == 'service':
            band = LineString(cross.middle(w)[0]).buffer(1.55, cap_style='flat')
            hard.append((band, 'aisle' if len(measured.query(band, 'intersects')) else 'service'))
        elif w['kind'] in CAR_KINDS:
            hard.append((cross.outline(w, -.3) if w.get('e') else line.buffer(max(1.4, w['width'] / 2 - 0.3), cap_style='flat'), 'carriageway'))
        elif w['kind'] == 'service':                              # (in a car park with painted bays the map's line runs over some: those are measured)
            band = line.buffer(max(1.2, w['width'] / 2 - 0.2), cap_style='flat')
            hard.append((band, 'aisle' if w['id'] in stalls or len(measured.query(band, 'intersects')) else 'service'))
        elif w['kind'] in FOOT:
            hard.append((line.buffer(1.0), 'foot'))
        else:
            hard.append((line.buffer(1.0), 'other'))
    # nobody parks on the paint of a cycle or bus lane, a bus stop, a no-parking line, a stop bar or a crossing
    sv, two = cross.survey(), lambda p: list(zip(p[::2], p[1::2]))
    for p in [l[5] for l in sv['lines'] if l[0] in ('cycle', 'cycle2', 'bus')] + [z[1:] for z in sv['zigzags']] + [n[1] for n in sv['noparking']]:
        if len(p) >= 4:
            hard.append((LineString(two(p)).buffer(.1), 'paint'))
    for b in sv['bars']:
        hard.append((LineString([b[2:4], b[4:6]]).buffer(.6), 'paint'))
    for z in sv['zebras']:
        hard.append((LineString([z[2:4], z[4:6]]).buffer(z[6] / 2 + 1.5, cap_style='flat'), 'paint'))
    for d in docks:
        hard.append((Point(d['x'], d['z']).buffer(7), 'dock'))
        s = d.get('spawn')
        if s:
            hard.append((Point(s['x'], s['z']).buffer(9), 'dock'))
    hard_tree = STRtree([g for g, _ in hard])
    placed = []  # footprints
    placed_tree = [None]
    cars = []

    def ok(fp, reason_skip=()):
        if reason_skip:      # a painted bay: validate.mjs has the exact rules and moves the car within its lines; here only two on one place
            if any(q.distance(fp) < .1 for q in placed):
                report['bays_without']['overlap'] += 1
                return False
            return True
        for i in hard_tree.query(fp):
            g, why = hard[i]
            if why in reason_skip:
                continue
            if g.intersects(fp):
                report['rejected'][why] += 1
                return False
        for q in placed:
            if q.distance(fp) < 0.42:  # footprints are padded 0.05 m: ≥ 0.52 m between bodies (validate.mjs wants 0.5)
                report['rejected']['overlap'] += 1
                return False
        cs = np.array(fp.exterior.coords)[:4]
        h = hf.h(cs[:, 0], cs[:, 1])
        if h.max() - h.min() > 0.9 or h.min() < hf.lake + 0.15:
            report['rejected']['terrain'] += 1
            return False
        return True

    def add(x, z, h, src, weights, occupancy, widest=9., longest=9.):
        rng.seed(f'{x:.0f} {z:.0f}')       # every place draws for itself: a change in one street leaves the cars of all others as they were
        if rng.random() > occupancy:
            report['parked']['empty_slot'] += 1
            return
        t = pick(weights)
        if WIDTH[t] > widest or LENGTH[t] > longest:
            t = 0
        skip = ('foot', 'roof', 'aisle') if src == 'bay' else ()
        fp = footprint(x, z, h, LENGTH[t] + 0.1, WIDTH[t] + 0.1)
        if not ok(fp, skip):
            # retry with a smaller type (vans don't fit everywhere)
            t = 0
            fp = footprint(x, z, h, LENGTH[t] + 0.1, WIDTH[t] + 0.1)
            if not ok(fp, skip):
                return
        placed.append(fp)
        cars.extend([int(round(x * 10)), int(round(z * 10)), int(round(math.degrees(h))) % 360, t * 16 + pick(COLOUR_W)])
        report['parked'][src] += 1

    def one_at_least(slots, before):
        """No car park is empty by chance: the draw changes for all of them with every change in the streets."""
        for q in slots:
            if len(placed) > before:
                return
            add(*q, 1.)

    rec_of = {w['id']: w for w in roads['ways']}
    # nearest car way direction (for parallel parking facing the traffic on that side)
    car_lines = []
    for w in car_ways:
        p = w['pts']
        for i in range(len(p) // 2 - 1):
            car_lines.append((LineString([(p[2 * i], p[2 * i + 1]), (p[2 * i + 2], p[2 * i + 3])]), w))
    car_tree = STRtree([g for g, _ in car_lines])

    def traffic_heading(x, z, axis_h):
        """heading along axis_h (or reversed) that matches right-hand traffic next to (x, z)."""
        pt = Point(x, z)
        i = car_tree.nearest(pt)
        if i is None:
            return axis_h if rng.random() < 0.5 else axis_h + math.pi
        seg, w = car_lines[i]
        if seg.distance(pt) > 25:
            return axis_h if rng.random() < 0.5 else axis_h + math.pi
        (x0, z0), (x1, z1) = seg.coords
        dx, dz = x1 - x0, z1 - z0
        side = dx * (z - z0) - dz * (x - x0)  # > 0: on the right of the drawing direction (z south, x east)
        wh = heading_of(dx, dz)
        if side < 0:
            wh += math.pi
        if w['lb'] == 0 and w['lf'] > 0:  # oneway: everyone faces the flow
            wh = heading_of(dx, dz)
        # choose the axis direction closest to wh
        d = (axis_h - wh + math.pi) % (2 * math.pi) - math.pi
        return axis_h if abs(d) < math.pi / 2 else axis_h + math.pi

    def obb(poly):
        r = poly.minimum_rotated_rectangle
        c = list(r.exterior.coords)[:4]
        e0 = (c[1][0] - c[0][0], c[1][1] - c[0][1])
        e1 = (c[2][0] - c[1][0], c[2][1] - c[1][1])
        l0, l1 = math.hypot(*e0), math.hypot(*e1)
        if l0 >= l1:
            ax, L, D = e0, l0, l1
        else:
            ax, L, D = e1, l1, l0
        cx, cz = r.centroid.x, r.centroid.y
        u = (ax[0] / max(L, 1e-6), ax[1] / max(L, 1e-6))
        return cx, cz, u, L, D

    # ------------------------------------------------------------------ measured bays along the streets (w19)
    # `stalls` of the survey: [way, colour, length, width, x, z, heading, ...]. First of all: a car in its lines, some bays empty
    taken, rowed = [], defaultdict(set)
    for way, _, L, W_, *q in sv.get('stalls', []):
        sec = cross.of(rec_of[way]) if way in rec_of else None
        for x, z, deg in zip(q[::3], q[1::3], q[2::3]):
            taken.append(footprint(x, z, math.radians(deg), L, W_))
            if sec is not None:
                rowed[way].add(1 if sec.locate(x, z)[1] > 0 else -1)
            h = math.radians(deg)
            if W_ < 2.15 and L > 4.6:                            # along the street: facing the way one drives there
                h = traffic_heading(x, z, h)
            elif rng.random() < .2:                               # square or slanted: some have backed in
                h += math.pi
            slack = max(0., (L - 4.8) / 2)
            u = rng.uniform(-slack, slack) * .7
            if sec is not None:                                   # at the kerb: 0.2 m off it where the bay has the room
                s_, t_ = sec.locate(x, z)
                q0, q1 = sec.point(max(s_ - .5, 0), 0), sec.point(min(s_ + .5, sec.L), 0)
                along = abs(math.cos(h - heading_of(q1[0] - q0[0], q1[1] - q0[1])))
                reach = lambda l, w: l / 2 * math.sqrt(max(0., 1 - along * along)) + w / 2 * along
                room = float(sec.kerb(s_, 1 if t_ > 0 else -1)) - abs(t_)
                if abs(room - reach(L, W_)) < .3:
                    v = min(.17, max(0., .2 + reach(LENGTH[0], WIDTH[0]) - room))
                    c_ = sec.point(s_, 0)
                    dx, dz = c_[0] - x, c_[1] - z
                    if along < .9:                                # square or slanted: along its own axis, so it stays between its lines
                        k = 1 if dx * math.sin(h) - dz * math.cos(h) > 0 else -1
                        dx, dz = k * math.sin(h), -k * math.cos(h)
                    n_ = math.hypot(dx, dz) or 1.
                    x, z = x + dx / n_ * v, z + dz / n_ * v
            add(x + math.sin(h) * u, z - math.cos(h) * u, h + (0. if W_ < 2.15 else rng.gauss(0, .012)), 'bay', TYPE_W_STREET, .82, max(WIDTH[0], W_ + (.06 if W_ < 2.15 else -.4)), max(LENGTH[0], L + (.1 if W_ < 2.15 else .35)))
    in_bays = len(cars) // 4
    bay_tree = STRtree(taken)

    # ------------------------------------------------------------------ parking areas and spaces
    lots, spaces = [], []
    for e in osm:
        t = e.get('tags', {})
        if e['type'] != 'way' or 'geometry' not in e:
            continue
        if t.get('layer', '0').startswith('-') or t.get('covered') == 'yes' or t.get('building'):
            continue
        a = t.get('amenity')
        if a == 'parking' and t.get('parking', 'surface') in ('surface', 'street_side', 'lane', 'layby'):
            ring = local_ring(e['geometry'])
            if len(ring) >= 4:
                lots.append((Polygon(ring).buffer(0), t))
        elif a == 'parking_space' and t.get('parking_space', 'normal') in ('normal', 'disabled', 'charging'):
            ring = local_ring(e['geometry'])
            if len(ring) >= 4:
                spaces.append((Polygon(ring).buffer(0), t))
    space_tree = STRtree([p for p, _ in spaces]) if spaces else None

    # single spaces first (exact positions)
    for poly, t in spaces:
        if poly.area < 6 or poly.area > 30 or len(bay_tree.query(poly.buffer(-.3), 'intersects')):
            continue
        cx, cz, u, L, D = obb(poly)
        h = heading_of(*u)
        if rng.random() < 0.5:
            h += math.pi
        add(cx, cz, h, 'space', TYPE_W_LOT, 0.75)

    for poly, t in lots:
        if poly.area < 8:
            continue
        if len(bay_tree.query(poly.buffer(-.3), 'intersects')):     # its bays are measured
            report['parked']['lot_measured'] += 1
            continue
        if space_tree is not None and any(spaces[i][0].intersects(poly) for i in space_tree.query(poly)):
            report['parked']['lot_has_spaces'] += 1
            continue
        slots, before = [], len(placed)
        cx, cz, u, L, D = obb(poly)
        axis_h = heading_of(*u)
        nrm = (-u[1], u[0])
        kind = t.get('parking', 'surface')
        orient = t.get('orientation')
        cap = int(t['capacity']) if t.get('capacity', '').isdigit() else None
        street = kind in ('street_side', 'lane', 'layby')
        if orient is None:
            orient = 'parallel' if D < 3.6 else 'perpendicular' if D < 9 else 'lot'
        if orient == 'lot' or (not street and D >= 9):
            # rows of perpendicular stalls along the long axis, aisles between back-to-back rows
            inner = poly.buffer(-0.15)
            occ = 0.55 + 0.35 * rng.random()
            rows = []
            k = 0
            while True:
                for off in (2.5, 13.5):
                    v = off + 16 * k
                    if v + 2.5 <= D + 0.01:
                        rows.append(v)
                if 16 * k + 2.5 > D:
                    break
                k += 1
            used = (max(rows) + 2.5) if rows else 0
            shift = (D - used) / 2
            for v in rows:
                v = v + shift - D / 2
                facing = 1 if ((v + D / 2 - shift) % 16) < 8 else -1  # nose toward the aisle
                n = int(L // 2.5)
                for i in range(n):
                    s = (i + 0.5) * 2.5 - n * 1.25
                    x, z = cx + u[0] * s + nrm[0] * v, cz + u[1] * s + nrm[1] * v
                    h = heading_of(nrm[0] * facing, nrm[1] * facing)
                    if not inner.contains(footprint(x, z, h, 4.6, 2.2)):
                        continue
                    slots.append((x, z, h, 'lot', TYPE_W_LOT))
                    add(*slots[-1], occ)
            one_at_least(slots, before)
            continue
        # street-side strips
        if orient == 'parallel':
            pitch = 5.7
        elif orient == 'diagonal':
            pitch = 3.5  # 45° stalls: 3.5 × sin 45° − 1.9 m ≥ 0.5 m between cars
        else:
            pitch = 2.55
        n = max(1, int((L + 0.3) // pitch))
        if cap:
            n = min(n, cap)
        for i in range(n):
            s = (i + 0.5) * (L / n) - L / 2
            x, z = cx + u[0] * s, cz + u[1] * s
            if orient == 'parallel':
                h = traffic_heading(x, z, axis_h)
            elif orient == 'diagonal':
                h = traffic_heading(x, z, axis_h) + math.radians(45) * (1 if rng.random() < 0.5 else 1)
            else:
                h = axis_h + math.pi / 2 * (1 if rng.random() < 0.5 else -1)
            slots.append((x, z, h, 'street_side' if street else 'small_lot', TYPE_W_STREET))
            add(*slots[-1], 0.82)
        if not street:
            one_at_least(slots, before)

    # ------------------------------------------------------------------ parking lanes tagged on the street
    # parallel rows in the strips reserved above (network links carry them: the lanes keep clear of them)
    for w in car_ways:
        for sgn in (1, -1):
            if not w['pk'][sgn] or (-sgn if w['turned'] else sgn) in rowed[w['id']]:       # (its bays are measured)
                continue
            p = w['pts']
            line = LineString([(p[2 * i], p[2 * i + 1]) for i in range(len(p) // 2)])
            sec, side = cross.of(w['rec']), -sgn if w['turned'] else sgn
            s = 8.0
            while s < line.length - 8.0:
                a, b = line.interpolate(s - 1), line.interpolate(s + 1)
                dx, dz = b.x - a.x, b.y - a.y
                ln = math.hypot(dx, dz) or 1
                dx, dz = dx / ln, dz / ln
                rx, rz = -dz, dx  # right of the drawing direction (z south): (-dz, dx)
                c = line.interpolate(s)
                off = float(sec.kerb(line.length - s if w['turned'] else s, side)) - w['pk'][sgn] / 2 - 0.1      # at the real kerb
                x, z = c.x + rx * off * sgn, c.y + rz * off * sgn
                add(x, z, heading_of(dx * sgn, dz * sgn), 'street_lane', TYPE_W_STREET, 0.8)
                s += 5.8

    # cars that stand where a photo shows them, off every street and bay: drive of the Hôtel Royal Savoy (report 113; photo of 2023 and one from the air): dark van, white van, grey saloon
    for x, z, deg, t, colour in [(-390.3, 308.4, 292, 4, 5), (-402.5, 308.0, 205, 4, 0), (-406.2, 295.6, 283, 1, 3)]:
        fp = footprint(x, z, math.radians(deg), LENGTH[t] + 0.1, WIDTH[t] + 0.1)
        if all(q.distance(fp) >= 0.42 for q in placed):
            placed.append(fp)
            cars.extend([int(round(x * 10)), int(round(z * 10)), deg, t * 16 + colour])
            report['parked']['by_hand'] = report['parked'].get('by_hand', 0) + 1
    size = write_json(os.path.join(OUT, 'parked.json'), {'version': 1, 'types': TYPES, 'inBays': in_bays, 'cars': cars})
    report['parked']['total'] = len(cars) // 4
    report['parked']['bytes'] = size
    os.makedirs(REPORT, exist_ok=True)
    with open(os.path.join(REPORT, 'pipeline.json'), 'w') as f:
        json.dump({k: dict(v) for k, v in report.items()}, f, indent=1)
    print(json.dumps({k: dict(v) for k, v in report.items()}, indent=1))


if __name__ == '__main__':
    main()
