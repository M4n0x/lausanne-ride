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
from shapely.ops import substring
from shapely.strtree import STRtree

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/walls/walls.json.gz'
META = json.load(open(ROOT / 'public/data/terrain/meta.json'))
# detection reads the ground before stage 12 (data-raw/terrain/height.pre-walls.bin, written by
# condition_corridors.py) so the wall set doesn't drift bake to bake; --heights reads the baked ground
_PRE = ROOT / 'data-raw/terrain/height.pre-walls.bin'
_HF = ROOT / 'public/data/terrain/height.bin' if ('--heights' in sys.argv or not _PRE.exists()) else _PRE
H = np.fromfile(_HF, '<u2').reshape(META['rows'], META['cols']) * META['scale'] + META['offset']
LAKE = META['lakeLevel']

DS = 1.0            # sampling step along ways (m)
BANK_MIN = 1.8      # rise above the way level that makes a bank wall (m)
DROP_MIN = 1.8      # fall below the way level that makes a drop wall (m)
STEEP = 1.5         # ... and at least this much of it within the first 2.5 m beyond the wall line
BANK_RUN = 4.5      # how far out the high / low level is read (m)
DROP_VERGE = 2.9    # drop walls: beyond the way's riding core by one grid-cell diagonal (+ 0.07)
MAX_H = 6.0         # wall height cap (m); higher banks keep their slope above the wall
MIN_RUN = 5.0       # shortest wall kept (m)
PARAPET = 1.0       # parapet above the way on drop walls (m)
COPING = 0.15       # coping above the high ground on bank / osm walls (m)
GAP = 0.6           # (legacy) minimum wall offset beyond the riding surface edge (m)


def clear_r(hw):
    """Distance from a way's centreline that stays free of walls: the band a rider (and the robot,
    src/robot/rider.js onWay) can drift into through bends, + 0.1 m."""
    return max(3.1, hw + 2.0)  # hw + 2.0: past the robot's band hw + 1.5 + its body; 3.1: beyond the robot's on-way band (2.5 m) + its body (robot w10c: a footway's parapet at 2.6, then 2.9 m was hit)
SKIP = {'elevator', 'platform', 'corridor', 'bus_stop'}


def hgt(x, z):
    """Bilinear height (m), clamped to the grid."""
    fx = np.clip((np.asarray(x, float) - META['x0']) / META['res'], 0, META['cols'] - 1.001)
    fz = np.clip((np.asarray(z, float) - META['z0']) / META['res'], 0, META['rows'] - 1.001)
    i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
    u, v = fx - i, fz - j
    return (H[j, i] * (1 - u) * (1 - v) + H[j, i + 1] * u * (1 - v) + H[j + 1, i] * (1 - u) * v + H[j + 1, i + 1] * u * v)


_HO = None


def hgt_orig(x, z):
    """Bilinear height on the unconditioned DTM (portals: stage 12 digs the tunnel box out of the ground)."""
    global _HO
    if _HO is None:
        _HO = np.fromfile(ROOT / 'data-raw/terrain/height.orig.bin', '<u2').astype(np.float32).reshape(H.shape) * META['scale'] + META['offset']
    fx = np.clip((np.asarray(x, float) - META['x0']) / META['res'], 0, META['cols'] - 1.001)
    fz = np.clip((np.asarray(z, float) - META['z0']) / META['res'], 0, META['rows'] - 1.001)
    i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
    u, v = fx - i, fz - j
    return (_HO[j, i] * (1 - u) * (1 - v) + _HO[j, i + 1] * u * (1 - v) + _HO[j + 1, i] * (1 - u) * v + _HO[j + 1, i + 1] * u * v)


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
GAP_SIDE, GAP_END, PARALLEL_CLEAR, FP_CLEAR = 1.0, 1.2, 2.0, 2.0  # parallel: past the robot band hw + 1.5 + body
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
# parked cars (traffic/parked.json, x/z in dm): a wall never cuts through one
_pc = json.load(open(ROOT / 'public/data/traffic/parked.json'))['cars']
_parked = [Point(_pc[k] / 10, _pc[k + 1] / 10).buffer(2.8) for k in range(0, len(_pc), 4)]
_parked_tree = STRtree(_parked)
# rail tracks on the ground (gare-w11-04): their ballast drapes on the heightfield, so a portal box dug
# under them pulls the sleepers down through its ceiling
def _rail_tracks():
    f = ROOT / 'public/data/rail/rail.json.gz'
    if not f.exists():
        return []
    out = []
    for t in json.loads(gzip.decompress(f.read_bytes()))['tracks']:
        if t.get('b'):
            continue
        q = np.cumsum(np.asarray(t['p'], float).reshape(-1, 3), 0) / 100.0
        if len(q) > 1:
            out.append(LineString(q[:, :2]).buffer(2.5))
    return out
_rails = _rail_tracks()
# building façades from the render mesh (tools/building-facades.mjs): open structures such as the Montbenon
# car park (1038) have no footprint ring, but their walls are in the mesh (gare-w11-05)
def _facades():
    import subprocess
    try:
        r = subprocess.run(['node', str(ROOT / 'tools/building-facades.mjs')], capture_output=True, check=True, cwd=ROOT)
    except Exception as e:  # noqa: BLE001
        print('walls: no building façades from the mesh:', e)
        return []
    seen, out = set(), []
    for x0, z0, x1, z1, _, yhi in json.loads(r.stdout):
        k = (x0, z0, x1, z1)
        if k not in seen and (x0, z0) != (x1, z1):
            seen.add(k)
            out.append((LineString([(x0, z0), (x1, z1)]), yhi))
    return out
_fac_top = [t for _, t in _facades_] if (_facades_ := _facades()) else []
_fac = [g for g, _ in _facades_]
_fac_tree = STRtree(_fac) if _fac else None
FACADE_CLEAR = 3.0  # (radius of the façade test; drop walls test 2 m out on their low side: 0..5 m)


def near_facade(x, z, r=FACADE_CLEAR, lvl=None):
    """A façade within r. With lvl (the way's level): only façades whose top is flush with it
    (lvl - 2.5 .. lvl + 1.0), i.e. a lid or esplanade edge that closes the rim (w13, flon-w12-09: a building
    wall rising above the path, or one below the cliff, leaves an open slot that needs the parapet)."""
    if _fac_tree is None:
        return False
    p = Point(x, z)
    return any(_fac[i].distance(p) < r and (lvl is None or lvl - 2.5 <= _fac_top[i] <= lvl + 1.0)
               for i in _fac_tree.query(p.buffer(r)))
_rail_tree = STRtree(_rails) if _rails else None

# metro tracks (w14, Grancy): the edge wall of the footpath above the M2 cutting fell between the two tracks,
# and trains drove through eight more on the M1. No generated wall stands within TRAIN_HALF of a centreline
# (a path beside the line gets its parapet between its own edge and the trains: edge_walls),
# nor between the two tracks of a line, in a cutting, at grade or on an embankment (over a tunnel or under a
# bridge it may: the lowest one clears the street by 5 m). SPOT walls keep their hand-placed line.
TRAIN_HALF = 1.45  # half a train (1.22) and half a wall
TRAIN_SPACE = (-4.8, 3.6)  # ground at the wall against the rail: embankment .. cutting
TRACK_PAIR = 4.6   # the two distances add up to less than this between a line's two tracks (3.5-4 m apart)


def _metro_tracks():
    f = ROOT / 'public/data/metro/metro.json'
    if not f.exists():
        return []
    out = []
    for line in json.loads(f.read_text())['lines']:
        ts = [np.asarray(t['pts'], float).reshape(-1, 3) for t in line['tracks']]
        out.append([(t[:-1], t[1:]) for t in ts if len(t) > 1])
    return out


_metro = _metro_tracks()
_metro_cells = set()  # 4 m cells near a track: everything else is rejected without the maths
for _ts in _metro:
    for _a, _b in _ts:
        for _p, _q in zip(_a[:, :2], _b[:, :2]):
            for _t in np.linspace(0, 1, max(2, int(math.dist(_p, _q)) + 1)):
                _i, _j = int((_p[0] + (_q[0] - _p[0]) * _t) // 4), int((_p[1] + (_q[1] - _p[1]) * _t) // 4)
                _metro_cells.update((_i + _u, _j + _v) for _u in (-1, 0, 1) for _v in (-1, 0, 1))


def on_metro(x, z):
    """Rail level where a metro train passes in the open, else None."""
    if (int(x // 4), int(z // 4)) not in _metro_cells:
        return None
    g = None
    for tracks in _metro:
        ds = []
        for a, b in tracks:
            d = b[:, :2] - a[:, :2]
            t = np.clip(((x - a[:, 0]) * d[:, 0] + (z - a[:, 1]) * d[:, 1]) / np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
            r = np.hypot(a[:, 0] + t * d[:, 0] - x, a[:, 1] + t * d[:, 1] - z)
            k = int(r.argmin())
            ds.append((float(r[k]), float(a[k, 2] + t[k] * (b[k, 2] - a[k, 2]))))
        if not ds:
            continue
        ds.sort()
        if ds[0][0] < TRAIN_HALF or (len(ds) > 1 and ds[0][0] + ds[1][0] < TRACK_PAIR):
            g = float(hgt(x, z)) if g is None else g
            if TRAIN_SPACE[0] < g - ds[0][1] < TRAIN_SPACE[1]:
                return ds[0][1]
    return None


decks += _parked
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
    return float(hgt(x, z)) <= LAKE + 0.3 or on_metro(x, z) is not None


# ------------------------------------------------------------------ lines
def runs_from(samples, kind, side, min_run=None, **extra):
    """samples: [(x, z, ok)] -> list of point runs (consecutive ok samples, >= MIN_RUN long)."""
    mr = MIN_RUN if min_run is None else min_run
    out, cur = [], []
    for x, z, ok in samples:
        if ok:
            cur.append((x, z))
        else:
            if len(cur) * DS >= mr:
                out.append(cur)
            cur = []
    if len(cur) * DS >= mr:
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
          for kind in ('bank', 'drop'):
            # drop walls (the way on top) stand DROP_VERGE past the way's riding core (stage 12 never moves
            # its vertices): no grid triangle joins a road vertex to the ground in front of the face, and
            # the wall's walkable top (the backfill cap) covers the verge back to the road edge (w11)
            e = clear_r(w['hw']) if kind == 'bank' else max(clear_r(w['hw']), max(w['hw'] + 0.5, 2.2) + DROP_VERGE)
            wx, wz = P[:, 0] + N[:, 0] * side * e, P[:, 1] + N[:, 1] * side * e
            prof = np.stack([hgt(P[:, 0] + N[:, 0] * side * (e + o), P[:, 1] + N[:, 1] * side * (e + o)) for o in offs], 1)
            if kind == 'bank':
                rise, near = prof.max(1) - y0, prof[:, 4] - y0       # near = level 2.5 m out
                test = (rise > BANK_MIN) & (near > STEEP)
            else:
                # the fall is measured from the way: the verge between it and the wall line is filled
                fall, nearf = y0 - prof.min(1), y0 - prof[:, 4]
                test = (fall > DROP_MIN) & (nearf > STEEP)
            if True:
                if not test.any():
                    continue
                # holes in the height test are noise (filled); blocked points never are
                ok = [t and not blocked(x, z, w['id'], n[1], -n[0])
                      for t, x, z, n in zip(close_gaps([bool(t) for t in test]), wx, wz, N)]
                if kind == 'bank':
                    # w11 (slopes-w11-05): ground rising to a façade within 3 m behind is the DTM banked up
                    # against the building (terrain stage 14 takes it down), not a retaining wall
                    def apron(x, z, n):
                        q = Point(x + n[0] * side * 1.0, z + n[1] * side * 1.0)
                        return any(fps[i].distance(q) < 3.0 for i in fp_tree.query(q.buffer(3.0)))
                    fac = [apron(x, z, n) for x, z, n in zip(wx, wz, N)]
                    ok = [a and not f for a, f in zip(ok, fac)]
                else:
                    # gare-w11-05: a drop wall in front of an exposed façade (Montbenon 1038's downhill face)
                    # (the façade on the low side, 0..5 m in front of the face)
                    ok = [a and not near_facade(x + n[0] * side * 2.0, z + n[1] * side * 2.0, 3.0)
                          for a, x, z, n in zip(ok, wx, wz, N)]
                    # w13 (gare-w12-15, flon-w12-05): where the verge line falls on a lower way beside this
                    # one (Derrière-Bourg terrace, the Grand-Pont sidewalk over Route Hélène-Monastier), the
                    # parapet stands at the edge instead, midway between the two ways' edges
                    if not all(ok):
                        walls += edge_walls(w, P, N, y0, side, e, test, ok)
                # bank: the low side is the way, i.e. opposite to `side`; drop: the low side is `side`.
                # s is relative to the point order of the wall line (= the way's direction)
                s = side if kind == 'drop' else -side
                walls += runs_from(zip(wx, wz, ok), kind, s, w=w['kind'])
    return walls


RAIL_DROP = 0.8  # a road or path this much above a metro track beside it gets a parapet (m)
EDGE_GAP = 0.0   # edge walls: least room between the two ways' edges (m); 0: the bands touch (Grand-Pont sidewalk)
# no edge walls here: the robot rides into them (w13 robot-2: footways at Sévelin / Malley, where the lower way
# turns across the edge line)
EDGE_SKIP = [(-935.0, -1080.0, -850.0, -1060.0), (-918.0, -1216.0, -898.0, -1198.0)]


def edge_walls(w, P, N, y0, side, e, test, ok):
    """Drop walls at the edge between this way and a lower way closer than the verge (w13). Per sample
    whose drop test holds but whose verge point is blocked: scan out from the edge to the first other way's
    surface or metro train; when that runs >= DROP_MIN (rail: RAIL_DROP) lower and leaves EDGE_GAP of room, the wall goes midway."""
    hw, n_ = w['hw'], len(P)
    off = np.full(n_, np.nan)
    low = [None] * n_
    for k in range(n_):
        if ok[k] or not test[k]:
            continue
        x, z = P[k]
        nx, nz = N[k][0] * side, N[k][1] * side
        for o in np.arange(hw + 0.2, e + 0.01, 0.2):
            q = Point(x + nx * o, z + nz * o)
            hit = [i for i in _edge_tree.query(q) if surf_ids[i] != w['id'] and _way_edge[i].contains(q)]
            rail = None if hit else on_metro(q.x, q.y)
            if not hit and rail is None:
                continue
            below = float(hgt(x + nx * (o + 0.6), z + nz * (o + 0.6))) if rail is None else rail
            if o - hw >= EDGE_GAP and below <= y0[k] - (DROP_MIN if rail is None else RAIL_DROP):
                off[k] = (hw + o - 0.2) / 2
                low[k] = set(surf_ids[i] for i in hit)
            break
    if np.isnan(off).all():
        return []
    # smooth the offset along runs (5-sample median), then the usual exclusions at the wall point
    sm = off.copy()
    for k in range(n_):
        if not np.isnan(off[k]):
            win = off[max(0, k - 2):k + 3]
            sm[k] = float(np.nanmedian(win))
    samples = []
    for k in range(n_):
        x, z = P[k]
        if np.isnan(sm[k]):
            samples.append((x, z, False))
            continue
        wx, wz = x + N[k][0] * side * sm[k], z + N[k][1] * side * sm[k]
        p = Point(wx, wz)
        skip = {w['id']} | (low[k] or set())  # the two ways it parts: it stands on their shared edge
        bad = (any(_way_edge[i].buffer(0.2).contains(p) if surf_ids[i] not in skip else
                   surf_lines[i].distance(p) < surf_hw[i] for i in _edge_tree.query(p)) or
               any(junctions[i].contains(p) for i in junc_tree.query(p)) or
               any(fps[i].contains(p) for i in fp_tree.query(p)) or
               (deck_tree is not None and any(decks[i].contains(p) for i in deck_tree.query(p))) or
               any(x0 <= wx <= x1 and z0 <= wz <= z1 for x0, z0, x1, z1 in EDGE_SKIP) or
               on_metro(wx, wz) is not None or any(g.distance(p) < 1.2 for g in _spot_drop_lines))
        samples.append((wx, wz, not bad))
    return runs_from(samples, 'drop', side, w=w['kind'], e=1)


TR = Transformer.from_crs(4326, 2056, always_xy=True)


# Hand-placed walls at steps the swissALTI3D DTM shows but no source maps (Wave 9 QA). Side from the DTM.
SPOTS = [
    # Beau-Rivage Palace, Ouchy: west drive 3 m below the garden; east wing's sunken lawn 4.5 m below the terrace
    ('beau-rivage-west', [(-391, 683), (-391, 694), (-387, 696.5), (-387, 711)]),
    ('beau-rivage-east', [(-275, 739.5), (-263, 739.5), (-263, 731), (-243, 728), (-222, 724), (-218, 718), (-216, 713)]),
]

SPOT_DROPS = [('m2-delices', [(-406.3, -15.0), (-395.8, -60.7)])]
_spot_drop_lines = [LineString(g) for _, g in SPOT_DROPS]  # an edge wall beside one of these would double it
# w11 (flon-w11-03): guard parapets round open stairwells (centre, radius just outside the shaft's rim).
# 'nt': terrain stage 12 leaves them alone (the shaft is the terrain agent's), no backfill cap; the
# stair's own ways cut the entrance gap
SPOT_RINGS = [('chariot-stairwell', (-389.0, -771.0), 7.0),
              # w12 (ouchy-w11-02): the Bellerive stair down to the underpass under Avenue de Rhodanie
              ('bellerive-stair', (-812.6, 668.2), 3.2)]
# w12: underpass mouths at the foot of a stair with no tunnel way in the data: (name, a, b, y0, top). The
# opening faces the a->b normal (s = 1); depth 0 (a dark opening, no box, no dig: the ground is below
# lake + 0.5 m here, which stage 12 never moves)
# Road level at the mouths of the rideable through-tunnels: way id -> (first node, last node). Frozen: the
# terrain bake, the roads tunnel grade and this y0 feed each other, and the height drifted 0.02 m per bake.
THRU_ROAD_Y = {23405137: (516.93, 516.97), 24976122: (436.20, 442.49), 274137051: (442.73, 441.17)}


def thru_road_y(way_id, end, y):
    want = THRU_ROAD_Y.get(way_id)
    if want is None:
        return y
    v = want[0 if end == 0 else 1]
    return v if abs(v - y) < 1.0 else y  # the ground really moved: keep the measured level and let the test say so


SPOT_PORTALS = [('bellerive-underpass', (-809.5, 668.0), (-811.1, 670.8), 371.2, 375.2)]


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
    # slopes-w10-04: the open M2 cutting north of Chemin des Delices, footway 84237728 / 1210773781 up to
    # 3 m above the track (stage 10b): a parapet wall on the footway's edge, 2 m off the track centreline.
    # No way gap test: the footway runs along it by design.
    for name, g in SPOT_DROPS:
        pts = densify(g, DS)
        P, N = np.asarray(pts), normals(pts)
        r = hgt(P[:, 0] + N[:, 0] * 2.5, P[:, 1] + N[:, 1] * 2.5)
        l = hgt(P[:, 0] - N[:, 0] * 2.5, P[:, 1] - N[:, 1] * 2.5)
        s = 1 if np.median(l - r) >= 0 else -1
        for wall in runs_from(zip(P[:, 0], P[:, 1], [True] * len(pts)), 'drop', s):
            wall['id'] = name
            walls.append(wall)
    for name, (cx, cz), r in SPOT_RINGS:
        n = max(16, int(2 * math.pi * r / DS))
        a = np.linspace(0, 2 * math.pi, n + 1)
        pts = [(cx + r * math.cos(t), cz + r * math.sin(t)) for t in a]
        N = normals(pts)
        # the low side (the shaft) is inward: normals of a counter-clockwise ring point outward or inward
        # depending on the convention, so take the side whose ground is lower
        P = np.asarray(pts)
        rr = hgt(P[:, 0] + N[:, 0] * 2.0, P[:, 1] + N[:, 1] * 2.0)
        ll = hgt(P[:, 0] - N[:, 0] * 2.0, P[:, 1] - N[:, 1] * 2.0)
        s = 1 if np.median(ll - rr) >= 0 else -1
        # a guard runs along the plaza's footways; only the ways that go down into the shaft cut a gap
        ring = LineString(pts)
        down = [LineString(w['pts']) for w in ways if len(w['pts']) > 1 and LineString(w['pts']).intersects(ring)
                and any(math.dist(q, (cx, cz)) < r - 0.5 for q in densify(w['pts'], 0.5))]
        hwd = [w['hw'] for w in ways if len(w['pts']) > 1 and LineString(w['pts']).intersects(ring)
               and any(math.dist(q, (cx, cz)) < r - 0.5 for q in densify(w['pts'], 0.5))]
        mouths = [LineString([a, b]) for _, a, b, _, _ in SPOT_PORTALS]
        near_ways = [w for w in ways if len(w['pts']) > 1 and LineString(w['pts']).distance(Point(cx, cz)) < r + 3]
        ok = [not any(L.distance(Point(x, z)) < h + 0.8 for L, h in zip(down, hwd)) and
              not any(fps[i].contains(Point(x, z)) for i in fp_tree.query(Point(x, z))) and
              not any(m.distance(Point(x, z)) < 1.0 for m in mouths) and
              not any(LineString(w['pts']).distance(Point(x, z)) < w['hw'] + 0.3 for w in near_ways)
              for x, z in pts]
        for wall in runs_from(zip(P[:, 0], P[:, 1], ok), 'drop', s, min_run=2.5, nt=1):
            wall['id'] = name
            walls.append(wall)
    for name, a, b, y0, top in SPOT_PORTALS:
        L = math.dist(a, b)
        walls.append(dict(k='portal', s=1, pts=[a, b], open=[round(L - 1.0, 2), round(min(top - y0 - 0.8, 5.0), 2)],
                          top=top, y0=y0, id=name, d=0.0))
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
            y = float(hgt(ax - dx * 2.5, az - dz * 2.5))  # the road before the mouth (stage 12 digs behind it)
            y = thru_road_y(w['id'], end, y)
            top = float(max(hgt_orig(ax + dx * k, az + dz * k) for k in (3, 5, 8)))
            top = min(top, y + 10.0)  # a headwall, not a cliff (the ground above stands behind the lid)
            if top - y < 2.5 or top - y - 0.8 < 2.5 or y < LAKE + 2.0:  # no ~2 m garage mouths, none at the shore
                continue
            hw = w['hw'] + 1.5
            # the headwall: across the mouth, 0.3 m inside it; face towards the open road
            cx, cz = ax + dx * 0.3, az + dz * 0.3
            rx, rz = -dz, dx
            p = [(cx - rx * hw, cz - rz * hw), (cx + rx * hw, cz + rz * hw)]
            # low side = the open road = -d; right of the headwall direction (+r) is (-rz, rx) = -d -> s = +1
            # recessed interior (src/world/walls/index.js): d m deep, at most half the tunnel
            tl = sum(math.dist(a_, b_) for a_, b_ in zip(w['pts'], w['pts'][1:]))
            # the dug box (and its lid) stops 3.5 m short of anything on the ground above it: a way or a
            # parked car would sit on the pit (physics and placement use the heightfield, not the lid)
            dmax = min(20.0, tl / 2 - 0.5)
            mouth = Point(ax, az)
            own_ = {i for i in _way_tree.query(mouth.buffer(3.0)) if _way_surf[i].distance(mouth) < 1.5}  # the road out
            for k in np.arange(2.0, dmax + 3.6, 0.5):
                hit = False
                for l in np.arange(-(hw - 0.5), hw - 0.49, 0.75):  # ~ the dug width (hw here = way hw + 1.5)
                    pt = Point(cx + dx * k + rx * l, cz + dz * k + rz * l)
                    if any(_way_surf[i].contains(pt) for i in _way_tree.query(pt) if i not in own_) or \
                       any(_parked[i].contains(pt) for i in _parked_tree.query(pt)) or \
                       (_rail_tree is not None and any(_rails[i].contains(pt) for i in _rail_tree.query(pt))):
                        hit = True
                        break
                if hit:
                    dmax = min(dmax, k - 3.5)
                    break
            out.append(dict(k='portal', s=1, pts=p, open=[round(w['hw'] * 2 + 1.0, 2), round(min(top - y - 0.8, 5.0), 2)],
                            top=round(top + 0.2, 2), y0=round(y, 2), id=w['id'], d=round(max(0.0, dmax), 1),
                            _node=node, _way=w, _end=end))
            # w12 (slopes-w11-03, oldtown-w11-01): wing walls from the headwall's ends out along the road. The
            # way walls stop short of the mouth (junction gaps), and the hill came down to the road there in fins.
            # Only on no way's surface or footprint; heights() sizes them, the 0.8 m step test drops flat ones
            for e0 in p:
                wp = [(e0[0] - dx * t_, e0[1] - dz * t_) for t_ in np.arange(0.0, WING_LEN + 0.01, DS)]
                okw = [not any(_way_surf[i].contains(Point(x_, z_)) for i in _way_tree.query(Point(x_, z_))) and
                       not any(fps[i].contains(Point(x_, z_)) for i in fp_tree.query(Point(x_, z_)))
                       for x_, z_ in wp]
                okw = okw[:okw.index(False)] if False in okw else okw  # only the run touching the headwall
                if len(okw) * DS < 3.0:
                    continue
                wp = wp[:len(okw)]
                Pw, Nw = np.asarray(wp), normals(wp)
                r_ = hgt(Pw[:, 0] + Nw[:, 0] * 2.5, Pw[:, 1] + Nw[:, 1] * 2.5)
                l_ = hgt(Pw[:, 0] - Nw[:, 0] * 2.5, Pw[:, 1] - Nw[:, 1] * 2.5)
                out.append(dict(k='bank', s=(1 if np.median(l_ - r_) >= 0 else -1), pts=wp, w=w['kind'], id=f"wing-{w['id']}"))
    return barrels(out)


WING_LEN = 10.0
BARREL_MAX = 75.0  # m: tunnels up to this long (mouth to mouth) get a through-barrel
BARREL_COVER, BARREL_MIN_CLEAR, BARREL_END_KEEP = 1.0, 3.6, 3.0  # m: ceiling under thin cover (w13)


def barrels(out):
    """w12 (slopes-w12-01, gare-w12-06, oldtown-w12-01): a short tunnel with a portal at both ends is drawn
    as one barrel from headwall to headwall, both ends open, so the far mouth's daylight shows. No dig: both
    portals get d = 0 (the embankment and anything draped on it stay); the ground shader discards terrain
    inside the barrel volume instead (src/world/terrain/ground-shader.js, loadGroundClasses)."""
    tun_by_node = {}
    for w in ways:
        if w['tunnel']:
            for n in (w['w']['nodes'][0], w['w']['nodes'][-1]):
                tun_by_node.setdefault(n, []).append(w)
    ground_nodes = {n for w in ways if w['ground'] for n in w['w']['nodes']}
    by_mouth = {p['_node']: p for p in out if p['k'] == 'portal' and '_node' in p}
    done, extra = set(), []
    for pa in list(by_mouth.values()):
        if pa['_node'] in done:
            continue
        w, end = pa['_way'], pa['_end']
        line = list(w['pts'] if end == 0 else w['pts'][::-1])
        node = w['w']['nodes'][-1 if end == 0 else 0]
        seen = {w['id']}
        while node not in by_mouth and node not in ground_nodes:
            nxt = [o for o in tun_by_node.get(node, []) if o['id'] not in seen]
            if len(nxt) != 1:
                break
            o = nxt[0]; seen.add(o['id'])
            fwd = o['w']['nodes'][0] == node
            line += list((o['pts'] if fwd else o['pts'][::-1]))[1:]
            node = o['w']['nodes'][-1] if fwd else o['w']['nodes'][0]
        pb = by_mouth.get(node)
        if pb is None or pb is pa:
            continue
        L = sum(math.dist(a, b) for a, b in zip(line, line[1:]))
        if L > BARREL_MAX or L < 4.0:
            continue
        ls = LineString(line)
        ls = substring(ls, 0.3, L - 0.3)  # headwall to headwall (each 0.3 m inside its mouth)
        q = list(ls.coords)
        s_ = np.concatenate([[0.0], np.cumsum([math.dist(a, b) for a, b in zip(q, q[1:])])])
        fl = pa['y0'] + (pb['y0'] - pa['y0']) * s_ / max(s_[-1], 1e-6)
        ow = min(pa['open'][0], pb['open'][0]); oh = min(pa['open'][1], pb['open'][1])
        extra.append(dict(k='barrel', s=1, pts=[(float(x), float(z)) for x, z in q], open=[ow, oh],
                          _yb=fl, _yt=fl + oh, id=f"barrel-{pa['id']}"))
        for p_ in (pa, pb):
            p_['d'] = 0.0; p_['thru'] = 1
        done |= {pa['_node'], pb['_node']}
    for p_ in out:
        for k in ('_node', '_way', '_end'):
            p_.pop(k, None)
    return out + extra


def heights(wall):
    """Sample yBottom / yTop per point from the current heightfield."""
    P = np.asarray(wall['pts'], float)
    N = normals(wall['pts']) * wall['s']  # towards the low side
    if wall['k'] == 'barrel':  # floor and ceiling from the pairing (or the file, with --heights)
        if '_yb' in wall:
            yb, yt = np.array(wall['_yb'], float), np.array(wall['_yt'], float)
        else:
            p = wall['p']
            yb, yt = np.array(p[2::4], float), np.array(p[3::4], float)
        # w13 (Avenue d'Ouchy): where the hill barely covers the barrel, what is draped on it (railway fence,
        # ballast, copings) hangs through the ceiling. Away from the mouths (> BARREL_END_KEEP, so the
        # headwall openings still match) the ceiling stays BARREL_COVER under the ground, never lower than
        # BARREL_MIN_CLEAR above the floor
        s_ = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
        inner = (s_ > BARREL_END_KEEP) & (s_ < s_[-1] - BARREL_END_KEEP)
        if inner.any():
            cap = np.maximum(hgt(P[:, 0], P[:, 1]) - BARREL_COVER, yb + BARREL_MIN_CLEAR)
            yt = np.where(inner, np.minimum(yt, cap), yt)
        return yb, yt
    if wall['k'] == 'portal':
        yb = np.full(len(P), wall['y0'] - 0.6)
        yt = np.full(len(P), wall['top'])
        return yb, yt
    lo = np.min(np.stack([hgt(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o) for o in (0.6, 1.5, 2.5)], 1), 1)
    hi = np.max(np.stack([hgt(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in (0.6, 1.5, 2.5, 3.5, 4.5)], 1), 1)
    if wall['k'] == 'drop':
        # the way is on the high side: parapet above its level
        # (beyond the backfill trough stage 12 digs behind the face)
        bk = max(0.6, (max(wall['b']) if isinstance(wall.get('b'), list) else wall.get('b', 0)) + 0.3)
        top = np.maximum(hgt(P[:, 0] - N[:, 0] * 0.6, P[:, 1] - N[:, 1] * 0.6),
                         hgt(P[:, 0] - N[:, 0] * bk, P[:, 1] - N[:, 1] * bk)) + PARAPET
        if wall.get('e'):  # edge walls stand on the slope itself: the parapet is over the upper way's level
            top = np.max(np.stack([top] + [hgt(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) + PARAPET
                                           for o in (1.0, 1.5, 2.0, 2.5, 3.0)], 1), 1)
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
    if w['k'] in ('portal', 'barrel'):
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


# backfill behind the face (terrain stage 12 drops the ground there to the foot so no grid triangle
# crosses the face; the wall mesh covers it with a slab). Stops short of ways and buildings behind.
BACK_MAX = 5.7  # two grid-cell diagonals: every triangle sloping down to the trough stage 12 digs
_way_surf = [LineString(w['pts']).buffer(w['hw'] + 0.4) for w in ways if w['ground']]  # portals: ways above
_way_tree = STRtree(_way_surf)
_way_edge = [LineString(w['pts']).buffer(w['hw']) for w in ways if w['ground']]       # caps: to the road edge
_edge_tree = STRtree(_way_edge)


def backfill(w):
    """Per point: how deep the backfill cap may reach behind the face (m): up to a way's edge or a building,
    at most BACK_MAX."""
    P = np.asarray(w['pts'], float)
    out = np.full(len(P), BACK_MAX)
    if w['k'] == 'portal' or w.get('nt'):
        return out * 0
    N = normals(w['pts']) * w['s']
    for k, ((x, z), (nx, nz)) in enumerate(zip(P, N)):
        for o in np.arange(0.6, BACK_MAX + 0.01, 0.2):
            pt = Point(x - nx * o, z - nz * o)
            if any(_way_edge[i].contains(pt) for i in _edge_tree.query(pt)) or \
               any(fps[i].contains(pt) for i in fp_tree.query(pt)):
                out[k] = max(0.0, o - 0.1)
                break
    # running min over neighbours: the cap never reaches past a sample that was cut short
    if len(out) > 2:
        out[1:-1] = np.minimum(out[1:-1], np.minimum(out[:-2], out[2:]))
        out[0], out[-1] = min(out[0], out[1]), min(out[-1], out[-2])
    return out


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
        if w['k'] not in ('portal', 'barrel'):  # w10 QA (gare-w10-03): no wall where the ground barely steps
            step = (yt - (PARAPET if w['k'] == 'drop' else COPING)) - (yb + 0.4)
            if float(np.median(step)) < 0.8:
                continue
        keep = simplify(np.column_stack([np.asarray(P, float), yb, yt]))
        flat = []
        for k in keep:
            (x, z), a, b = P[k], yb[k], yt[k]
            flat += [round(x, 1), round(z, 1), round(float(a), 1), round(float(b), 1)]
        rec = {k: v for k, v in w.items() if k not in ('pts', 'p', 'm') and not k.startswith('_')}
        rec['m'] = material(w, P)
        rec['p'] = flat
        if w['k'] not in ('portal', 'barrel'):
            reuse = heights_only and isinstance(w.get('b'), list) and len(w['b']) == len(P)
            bk = np.asarray(w['b'], float) if reuse else backfill(w)
            rec['b'] = [round(float(bk[k]), 1) for k in keep]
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
