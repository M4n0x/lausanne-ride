#!/usr/bin/env python3
"""Retaining walls -> public/data/walls/walls.json (Wave 9). Owner: walls (ground agent).

Sources (local frame, metres):
  osm    barrier=retaining_wall ways (the props pipeline skips them); the low side is read from the DTM.
  bank   way edges where the conditioned heightfield rises > BANK_MIN within BANK_RUN beyond the riding
         surface (a cut: the wall holds the high ground back; face towards the way).
  drop   way edges where it falls > DROP_MIN within BANK_RUN (the way is on top: wall face down to the
         low ground, plus a parapet above the way).
  portal headwalls where a road tunnel (roads.json `tunnel`) leaves an embankment.
Each wall: {k: kind, s: side (+1 = low side on the right of the point order), p: [x, z, yBottom, yTop, ...]}
(yTop = top of the masonry, coping and parapet included). Pieces inside another way's riding surface,
building footprints, bridge decks or the lake are dropped, so a wall never blocks a street.

Order with the terrain pipeline (the step under the walls is terrain stage 12):
  .venv/bin/python pipeline/walls/build.py            # lines + heights
  .venv/bin/python pipeline/terrain/condition_corridors.py
  .venv/bin/python pipeline/walls/build.py --heights  # keep the lines, re-sample heights on the new ground
"""
import gzip, json, math, pathlib, struct, sys
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/walls/walls.json.gz'
META = json.load(open(ROOT / 'public/data/terrain/meta.json'))
H = np.fromfile(ROOT / 'public/data/terrain/height.bin', '<u2').reshape(META['rows'], META['cols']) * META['scale'] + META['offset']
LAKE = META['lakeLevel']

DS = 1.0            # sampling step along ways (m)
BANK_MIN = 1.8      # rise above the way level that makes a bank wall (m)
DROP_MIN = 1.8      # fall below the way level that makes a drop wall (m)
STEEP = 1.5         # ... and at least this much of it within the first 2.5 m beyond the wall line
BANK_RUN = 4.5      # how far out the high / low level is read (m)
MAX_H = 6.0         # wall height cap (m); higher banks keep their slope above the wall
MIN_RUN = 5.0       # shortest wall kept (m)
PARAPET = 1.0       # parapet above the way on drop walls (m)
COPING = 0.15       # coping above the high ground on bank / osm walls (m)
GAP = 0.6           # (legacy) minimum wall offset beyond the riding surface edge (m)


def clear_r(hw):
    """Distance from a way's centreline that stays free of walls: the band a rider (and the robot,
    src/robot/rider.js onWay) can drift into through bends, + 0.1 m."""
    return max(2.6, hw + 1.6)
SKIP = {'elevator', 'platform', 'corridor', 'bus_stop'}


def hgt(x, z):
    """Bilinear height (m), clamped to the grid."""
    fx = np.clip((np.asarray(x, float) - META['x0']) / META['res'], 0, META['cols'] - 1.001)
    fz = np.clip((np.asarray(z, float) - META['z0']) / META['res'], 0, META['rows'] - 1.001)
    i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
    u, v = fx - i, fz - j
    return (H[j, i] * (1 - u) * (1 - v) + H[j, i + 1] * u * (1 - v) + H[j + 1, i] * (1 - u) * v + H[j + 1, i + 1] * u * v)


def densify(pts, ds):
    out = [pts[0]]
    for a, b in zip(pts, pts[1:]):
        n = max(1, int(math.ceil(math.dist(a, b) / ds)))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    return out


def normals(pts):
    """Right-hand unit normal per point (averaged at joints). Right of (dx, dz) is (-dz, dx)."""
    P = np.asarray(pts, float)
    d = np.zeros_like(P)
    d[1:-1] = P[2:] - P[:-2]
    d[0], d[-1] = P[1] - P[0], P[-1] - P[-2]
    d /= np.maximum(np.hypot(d[:, 0], d[:, 1]), 1e-9)[:, None]
    return np.stack([-d[:, 1], d[:, 0]], 1)


# ------------------------------------------------------------------ obstacles a wall must not enter
ROADS = json.load(open(ROOT / 'public/data/roads/roads.json'))['ways']
ways = []
for w in ROADS:
    if len(w['pts']) < 4 or w['kind'] in SKIP:
        continue
    pts = list(zip(w['pts'][::2], w['pts'][1::2]))
    ways.append(dict(id=w['id'], kind=w['kind'], hw=max(w.get('width') or 2, 1.2) / 2, pts=pts,
                     ground=not (w['bridge'] or w['tunnel'] or w.get('ys')), tunnel=w['tunnel'], w=w))
def extended(pts, d):
    """The way's line with both ends pushed out by d (m): a way ending at a wall line still gets its gap."""
    if tuple(pts[0]) == tuple(pts[-1]):
        return LineString(pts)  # closed loop: no ends to push out
    (ax, az), (bx, bz) = pts[0], pts[1]
    (cx, cz), (ex, ez) = pts[-2], pts[-1]
    la, lb = math.hypot(bx - ax, bz - az) or 1, math.hypot(ex - cx, ez - cz) or 1
    return LineString([(ax - (bx - ax) / la * d, az - (bz - az) / la * d)] + list(pts[1:-1]) + [(ex + (ex - cx) / lb * d, ez + (ez - cz) / lb * d)])


# the gap a way cuts through any wall: its width + GAP_SIDE each side, ends pushed out by GAP_END
# (a way running along the wall, within 30°, only needs PARALLEL_CLEAR beyond its edge)
GAP_SIDE, GAP_END, PARALLEL_CLEAR, FP_CLEAR = 1.0, 1.2, 0.6, 2.0
surf_lines = [LineString(w['pts']) for w in ways if w['ground']]
surf_hw = [w['hw'] for w in ways if w['ground']]
NARROW = {'footway', 'steps', 'path', 'cycleway', 'pedestrian', 'track', 'bridleway'}
# clearance a parallel way keeps: narrow ways the robot's whole band (it drifts ~2 m off a 2 m path)
surf_par = [clear_r(w['hw']) - 0.1 if w['kind'] in NARROW else w['hw'] + PARALLEL_CLEAR - 0.1 for w in ways if w['ground']]
surf = [extended(w['pts'], GAP_END).buffer(clear_r(w['hw']) + 0.3) for w in ways if w['ground']]
surf_own = [LineString(w['pts']).buffer(clear_r(w['hw']) - 0.1) for w in ways if w['ground']]  # the wall's own way (bends)
surf_ids = [w['id'] for w in ways if w['ground']]
surf_tree = STRtree(surf)
# junctions: riders (and the robot) cut the corner between two ways; keep a disc free around shared nodes
_node_ways, _node_xy = {}, {}
for w in ways:
    if not w['ground']:
        continue
    for nid, (x, z) in zip(w['w']['nodes'], w['pts']):
        _node_ways.setdefault(nid, set()).add(w['id']); _node_xy[nid] = (x, z)
        _node_ways[nid].add(('hw', w['hw']))
junctions = []
for nid, ids in _node_ways.items():
    hws = [h for t, h in (i for i in ids if isinstance(i, tuple))]
    if len(ids) - len(hws) >= 2:
        junctions.append(Point(_node_xy[nid]).buffer(max(hws) + 1.0))
for w in ways:  # way ends (dead ends, loop closures): riders turn there
    if w['ground']:
        junctions += [Point(w['pts'][0]).buffer(w['hw'] + 2.5), Point(w['pts'][-1]).buffer(w['hw'] + 2.5)]  # (+ robot 'link' hops)
# area ways (squares, parking areas): riders cross them anywhere; no wall in their hull (+0.8 m)
for w in ways:
    if w['ground'] and w['w'].get('area') and len(w['pts']) >= 3:
        pg = Polygon(w['pts'])
        junctions.append(pg.convex_hull.buffer(0.8))  # riders cross on straight chords between its entries
junc_tree = STRtree(junctions)

raw = (ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes()
raw = gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw
fps, o = [], 8
for _ in range(struct.unpack_from('<I', raw, 4)[0]):
    _, _, _, n = struct.unpack_from('<IffI', raw, o)
    o += 16
    r = np.frombuffer(raw, '<f4', 2 * n, o).reshape(n, 2)
    o += 8 * n
    if len(r) >= 3:
        pg = Polygon(r)
        fps.append(pg if pg.is_valid else pg.buffer(0))
fp_tree = STRtree(fps)

decks = []
for b in json.load(open(ROOT / 'public/data/roads/bridges.json')).get('decks', []):
    pts = b.get('pts') or []
    if len(pts) >= 2:  # [x, z, y, width]
        decks.append(LineString([(q[0], q[1]) for q in pts]).buffer(max((q[3] if len(q) > 3 else b.get("width", 6)) for q in pts) / 2 + 1.0))
deck_tree = STRtree(decks) if decks else None


# dock keep-outs (rack, ride-away run, chase-camera line): docks.json `clear` = [[x0, z0, x1, z1, r], ...]
keep = [LineString([(c[0], c[1]), (c[2], c[3])]).buffer(c[4] + 0.6)
        for d in json.load(open(ROOT / 'public/data/docks/docks.json'))['docks'] for c in d.get('clear', [])]
decks += keep
deck_tree = STRtree(decks) if decks else None


def blocked(x, z, own=None, tx=None, tz=None):
    """A wall may not stand here: in or next to another way (its gap), in a building or along a façade
    closer than FP_CLEAR (a wall running into a building, at > 60° to its edge, may end against it), on a
    deck or dock keep-out, at the lake. (tx, tz) = the wall's direction."""
    p = Point(x, z)
    for i in surf_tree.query(p):
        if surf_ids[i] == own:
            if surf_own[i].contains(p):
                return True
            continue
        if not surf[i].contains(p):
            continue
        if tx is not None:
            L = surf_lines[i]
            sp = L.project(p)
            a, b = L.interpolate(max(sp - 0.5, 0)), L.interpolate(min(sp + 0.5, L.length))
            ex, ez = b.x - a.x, b.y - a.y
            el = math.hypot(ex, ez) or 1
            if abs(ex * tx + ez * tz) / el > 0.87 and L.distance(p) >= surf_par[i]:
                continue  # a parallel way with clearance: no gap needed
        return True
    if any(junctions[i].contains(p) for i in junc_tree.query(p)):
        return True
    for i in fp_tree.query(p.buffer(FP_CLEAR)):
        g = fps[i]
        ring = (max(g.geoms, key=lambda q: q.area) if g.geom_type == 'MultiPolygon' else g).exterior
        if fps[i].contains(p):
            return True
        if ring.distance(p) < FP_CLEAR:
            if tx is None:
                return True
            sp = ring.project(p)
            a, b = ring.interpolate(max(sp - 0.4, 0)), ring.interpolate(min(sp + 0.4, ring.length))
            ex, ez = b.x - a.x, b.y - a.y
            el = math.hypot(ex, ez) or 1
            if abs(ex * tx + ez * tz) / el > 0.5:  # runs along the façade
                return True
    if deck_tree is not None and any(decks[i].contains(p) for i in deck_tree.query(p)):
        return True
    return float(hgt(x, z)) <= LAKE + 0.3


# ------------------------------------------------------------------ lines
def runs_from(samples, kind, side, **extra):
    """samples: [(x, z, ok)] -> list of point runs (consecutive ok samples, >= MIN_RUN long)."""
    out, cur = [], []
    for x, z, ok in samples:
        if ok:
            cur.append((x, z))
        else:
            if len(cur) * DS >= MIN_RUN:
                out.append(cur)
            cur = []
    if len(cur) * DS >= MIN_RUN:
        out.append(cur)
    return [dict(k=kind, s=side, pts=r, **extra) for r in out]


def close_gaps(flags, n=2):
    """Fill isolated holes of <= n samples (noise in the test), keep real gaps."""
    f = list(flags)
    k = 0
    while k < len(f):
        if not f[k]:
            j = k
            while j < len(f) and not f[j]:
                j += 1
            if 0 < k and j < len(f) and j - k <= n:
                for m in range(k, j):
                    f[m] = True
            k = j
        else:
            k += 1
    return f


def way_walls():
    walls = []
    offs = np.array([0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, BANK_RUN])
    for w in ways:
        if not w['ground'] or w['w'].get('area'):  # an area's outline is not a path edge
            continue
        pts = densify(w['pts'], DS)
        if len(pts) < 3:
            continue
        P = np.asarray(pts)
        N = normals(pts)
        y0 = hgt(P[:, 0], P[:, 1])
        for side in (1, -1):
            e = clear_r(w['hw'])
            wx, wz = P[:, 0] + N[:, 0] * side * e, P[:, 1] + N[:, 1] * side * e
            prof = np.stack([hgt(P[:, 0] + N[:, 0] * side * (e + o), P[:, 1] + N[:, 1] * side * (e + o)) for o in offs], 1)
            rise, near = prof.max(1) - y0, prof[:, 4] - y0       # near = level 2.5 m out
            fall, nearf = y0 - prof.min(1), y0 - prof[:, 4]
            for kind, test in (('bank', (rise > BANK_MIN) & (near > STEEP)), ('drop', (fall > DROP_MIN) & (nearf > STEEP))):
                if not test.any():
                    continue
                # holes in the height test are noise (filled); blocked points never are
                ok = [t and not blocked(x, z, w['id'], n[1], -n[0])
                      for t, x, z, n in zip(close_gaps([bool(t) for t in test]), wx, wz, N)]
                # bank: the low side is the way, i.e. opposite to `side`; drop: the low side is `side`.
                # s is relative to the point order of the wall line (= the way's direction)
                s = side if kind == 'drop' else -side
                walls += runs_from(zip(wx, wz, ok), kind, s, w=w['kind'])
    return walls


TR = Transformer.from_crs(4326, 2056, always_xy=True)


# Hand-placed walls at steps the swissALTI3D DTM shows but no source maps (Wave 9 QA). Side from the DTM.
SPOTS = [
    # Beau-Rivage Palace, Ouchy: west drive 3 m below the garden; east wing's sunken lawn 4.5 m below the terrace
    ('beau-rivage-west', [(-391, 683), (-391, 694), (-387, 696.5), (-387, 711)]),
    ('beau-rivage-east', [(-275, 739.5), (-263, 739.5), (-263, 731), (-243, 728), (-222, 724), (-218, 718), (-216, 713)]),
]


def spot_walls():
    walls = []
    for name, g in SPOTS:
        pts = densify(g, DS)
        P, N = np.asarray(pts), normals(pts)
        r = hgt(P[:, 0] + N[:, 0] * 2.5, P[:, 1] + N[:, 1] * 2.5)
        l = hgt(P[:, 0] - N[:, 0] * 2.5, P[:, 1] - N[:, 1] * 2.5)
        s = 1 if np.median(l - r) >= 0 else -1
        ok = [not blocked(x, z, None, n[1], -n[0]) for (x, z), n in zip(pts, N)]
        for wall in runs_from(zip(P[:, 0], P[:, 1], ok), 'osm', s):
            wall['id'] = name
            walls.append(wall)
    return walls


def osm_walls():
    walls = []
    for e in json.load(open(ROOT / 'data-raw/osm/osm.json'))['elements']:
        t = e.get('tags', {})
        if e['type'] != 'way' or not (t.get('barrier') == 'retaining_wall' or t.get('wall') == 'retaining_wall'):
            continue
        g = []
        for p in e.get('geometry', []):
            x, n = TR.transform(p['lon'], p['lat'])
            g.append((x - 2538250, 1151750 - n))
        if len(g) < 2 or not any(abs(x) <= 1245 and abs(z) <= 1495 for x, z in g):
            continue
        pts = densify(g, DS)
        P, N = np.asarray(pts), normals(pts)
        r = hgt(P[:, 0] + N[:, 0] * 2.5, P[:, 1] + N[:, 1] * 2.5)
        l = hgt(P[:, 0] - N[:, 0] * 2.5, P[:, 1] - N[:, 1] * 2.5)
        s = 1 if np.median(l - r) >= 0 else -1  # OSM convention: low side on the right
        tall = close_gaps([abs(a - b) > 0.6 for a, b in zip(l, r)])
        ok = [t and not blocked(x, z, None, n[1], -n[0]) and abs(x) <= 1245 and abs(z) <= 1495 for t, (x, z), n in zip(tall, pts, N)]
        for wall in runs_from(zip(P[:, 0], P[:, 1], ok), 'osm', s):
            wall['id'] = e['id']
            walls.append(wall)
    return walls


def dedupe(osm, found):
    """One wall per level change: detected points near an OSM wall go; a bank wall (lower way) next to a
    drop wall (upper way, it carries the parapet) goes."""
    def cut(walls, others, r):
        if not others:
            return walls
        geoms = [LineString(o['pts']).buffer(r) for o in others if len(o['pts']) > 1]
        tree = STRtree(geoms)
        out = []
        for w in walls:
            ok = [not any(geoms[i].contains(Point(x, z)) for i in tree.query(Point(x, z))) for x, z in w['pts']]
            extra = {k: v for k, v in w.items() if k not in ('k', 's', 'pts')}
            out += runs_from(zip([q[0] for q in w['pts']], [q[1] for q in w['pts']], ok), w['k'], w['s'], **extra)
        return out
    found = cut(found, osm, 2.5)
    drops = [w for w in found if w['k'] == 'drop']
    banks = cut([w for w in found if w['k'] == 'bank'], drops, 3.5)
    return osm + drops + banks


def portals():
    out = []
    by_node = {}
    for w in ways:
        for n in (w['w']['nodes'][0], w['w']['nodes'][-1]):
            by_node.setdefault(n, []).append(w)
    for w in ways:
        if not w['tunnel'] or w['kind'] in ('footway', 'steps', 'path', 'cycleway'):
            continue
        for end in (0, -1):
            node = w['w']['nodes'][end]
            if not any(o['ground'] for o in by_node.get(node, []) if o is not w):
                continue
            pts = w['pts'] if end == 0 else w['pts'][::-1]
            (ax, az), (bx, bz) = pts[0], pts[1]
            L = math.hypot(bx - ax, bz - az) or 1
            dx, dz = (bx - ax) / L, (bz - az) / L          # into the tunnel
            y = float(hgt(ax, az))
            top = float(max(hgt(ax + dx * k, az + dz * k) for k in (3, 5, 8)))
            if top - y < 2.5:
                continue
            hw = w['hw'] + 1.5
            # the headwall: across the mouth, 0.3 m inside it; face towards the open road
            cx, cz = ax + dx * 0.3, az + dz * 0.3
            rx, rz = -dz, dx
            p = [(cx - rx * hw, cz - rz * hw), (cx + rx * hw, cz + rz * hw)]
            # low side = the open road = -d; right of the headwall direction (+r) is (-rz, rx) = -d -> s = +1
            out.append(dict(k='portal', s=1, pts=p, open=[round(w['hw'] * 2 + 1.0, 2), round(min(top - y - 0.8, 5.0), 2)],
                            top=round(top + 0.2, 2), y0=round(y, 2), id=w['id']))
    return out


def heights(wall):
    """Sample yBottom / yTop per point from the current heightfield."""
    P = np.asarray(wall['pts'], float)
    N = normals(wall['pts']) * wall['s']  # towards the low side
    if wall['k'] == 'portal':
        yb = np.full(len(P), wall['y0'] - 0.6)
        yt = np.full(len(P), wall['top'])
        return yb, yt
    lo = np.min(np.stack([hgt(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o) for o in (0.6, 1.5, 2.5)], 1), 1)
    hi = np.max(np.stack([hgt(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in (0.6, 1.5, 2.5, 3.5)], 1), 1)
    if wall['k'] == 'drop':
        # the way is on the high side: parapet above its level
        top = hgt(P[:, 0] - N[:, 0] * 0.6, P[:, 1] - N[:, 1] * 0.6) + PARAPET
    else:
        top = hi + COPING
    # smooth along the wall (3-sample running max for the top, min for the foot) and cap the height
    def run(a, f):
        b = a.copy()
        b[1:-1] = f(np.stack([a[:-2], a[1:-1], a[2:]]), 0)
        return b
    top, lo = run(top, np.max), run(lo, np.min)
    yb = lo - 0.4
    yt = np.minimum(np.maximum(top, yb + 0.9), yb + MAX_H)
    return yb, yt


ROADKINDS = {'primary', 'secondary', 'tertiary', 'residential', 'service', 'unclassified', 'living_street', 'busway',
             'primary_link', 'secondary_link', 'tertiary_link'}


def material(w, P):
    """0 molasse / limestone ashlar (old town, OSM walls, paths and stairs), 1 grey concrete (portals,
    walls along roads outside the old town)."""
    if w['k'] == 'portal':
        return 1
    x, z = P[len(P) // 2]
    old = -450 <= x <= 350 and -1250 <= z <= -550
    return 1 if (w['k'] in ('bank', 'drop') and w.get('w') in ROADKINDS and not old) else 0


def simplify(Q, exz=0.08, ey=0.25):
    """Douglas-Peucker on (x, z, yb, yt): indices kept so that every dropped point is within exz (plan)
    and ey (heights) of the chord."""
    keep = {0, len(Q) - 1}
    stack = [(0, len(Q) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        t = np.linspace(0, 1, b - a + 1)[1:-1, None]
        L = Q[a] + (Q[b] - Q[a]) * t
        e = np.maximum(np.hypot(*(Q[a + 1:b, :2] - L[:, :2]).T) / exz, np.abs(Q[a + 1:b, 2:] - L[:, 2:]).max(1) / ey)
        k = int(np.argmax(e))
        if e[k] > 1:
            keep.add(a + 1 + k)
            stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return sorted(keep)


def main():
    heights_only = '--heights' in sys.argv
    if heights_only and OUT.exists():
        walls = []
        for w in json.loads(gzip.decompress(OUT.read_bytes()))['walls']:
            p = w['p']
            w['pts'] = [(p[k], p[k + 1]) for k in range(0, len(p), 4)]
            walls.append(w)
    else:
        walls = dedupe(osm_walls() + spot_walls(), way_walls()) + portals()
    out, total = [], 0.0
    for w in walls:
        yb, yt = heights(w)
        P = w['pts']
        keep = simplify(np.column_stack([np.asarray(P, float), yb, yt]))
        flat = []
        for k in keep:
            (x, z), a, b = P[k], yb[k], yt[k]
            flat += [round(x, 1), round(z, 1), round(float(a), 1), round(float(b), 1)]
        rec = {k: v for k, v in w.items() if k not in ('pts', 'p', 'm')}
        rec['m'] = material(w, P)
        rec['p'] = flat
        out.append(rec)
        total += sum(math.dist(a, b) for a, b in zip(P, P[1:]))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    kinds = {}
    for w in out:
        kinds[w['k']] = kinds.get(w['k'], 0) + 1
    OUT.write_bytes(gzip.compress(json.dumps({'version': 1, 'source': 'OpenStreetMap contributors (ODbL); swissALTI3D (c) swisstopo',
                                              'walls': out}, separators=(',', ':')).encode(), 9))
    print(f'{len(out)} walls {kinds}, {total:.0f} m -> {OUT} ({OUT.stat().st_size} B)')


if __name__ == '__main__':
    main()
