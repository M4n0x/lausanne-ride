#!/usr/bin/env python3
"""Retaining walls -> public/data/walls/walls.json (Wave 9). Owner: walls (ground agent).

Sources (local frame, metres):
  osm    barrier=retaining_wall ways (the props pipeline skips them); the low side is read from the DTM.
  bank   way edges where the conditioned heightfield rises > BANK_MIN within BANK_RUN beyond the riding
         surface (a cut: the wall holds the high ground back; face towards the way).
  drop   way edges where it falls > DROP_MIN within BANK_RUN (the way is on top: wall face down to the
         low ground, plus a parapet above the way).
  cliff  (w15) the ground's own steps anywhere else (cliffs.py traces them): drawn like an osm wall. With g = 1 a
         building's façade stands there: the ground steps behind it, and plain concrete closes what the façade leaves open.
  portal headwalls where a road tunnel (roads.json `tunnel`) leaves an embankment.
With u = 1 an osm wall is a bridge's abutment (w17, abutments()): the street runs on over its top, FLUSH m higher.
Each wall: {k: kind, s: side (+1 = low side on the right of the point order), p: [x, z, yBottom, yTop, ...]}
(yTop = top of the masonry, coping and parapet included). Pieces inside another way's riding surface,
building footprints, bridge decks or the lake are dropped, so a wall never blocks a street.

Order with the terrain pipeline (the step under the walls is terrain stage 12):
  .venv/bin/python pipeline/walls/build.py            # lines + heights
  .venv/bin/python pipeline/terrain/condition_corridors.py
  .venv/bin/python pipeline/walls/build.py --heights  # keep the lines, re-sample heights on the new ground
"""
import gzip, json, math, pathlib, re, struct, sys
import numpy as np
from pyproj import Transformer
import stone
import wall_pack
from scipy import ndimage
import shapely
from shapely import union_all
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
from shapely.strtree import STRtree

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'pipeline/metro'))
from wells import in_underpass  # noqa: E402
sys.path.insert(0, str(ROOT / 'pipeline/terrain'))
sys.path.insert(0, str(ROOT / 'pipeline/roads'))
import street as sections  # noqa: E402  (kerbs and pavements as surveyed)
from mouths import mouth_line, survey  # noqa: E402
from surface import bare, surface  # noqa: E402
from even import evened  # noqa: E402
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
MAX_H = 14.0        # wall height cap (m); higher banks keep their slope above the wall. (w15: was 6. The top is read at
                    # most 4.5 m behind the face, so a taller wall only stands where the ground is steeper than ~55 degrees;
                    # the rest of such a step stood above the wall as a row of ground pyramids, and a drop wall higher than
                    # 6 m ended below the way it guards)
MAX_H_LEVEL = 26.0  # ...and where the survey shows level ground behind the face, all of the step is wall (w15: the car park's front
LEVEL = 0.5         # under the Montbenon terrace is 19 m high; capped at 14, the lawn dipped 5 m at its edge): rise from 2.9 to 4.5 m
MIN_RUN = 5.0       # shortest wall kept (m)
STEP_MIN, STEP_PART, STEP_SURE = 1.0, 0.45, 1.75  # a wall is where the half-metre survey rises this much within a metre, and that is
                    # this part of the whole rise around it; or this much (real_step)
STEP_OTHER = 1.5    # m: where the ground we build on differs this much from that survey, the survey is out of date
PARAPET = 1.0       # parapet above the way on drop walls (m)
COPING = 0.15       # coping above the high ground on bank / osm walls (m)
GAP = 0.6           # (legacy) minimum wall offset beyond the riding surface edge (m)
FOOT_AT = (0.4, 0.7, 1.0)   # m in front of a wall's face: where the ground at its foot is read
HANG = 1.5                  # m the foot may be over the lowest ground within 2.5 m of the face (index.js carries a wall down to the ground, 2 m at most)
OVER_ROOF = {'street-23405497l': (-484.5, 479.6), 86031141: (-484.5, 479.6)}    # below the terrace beside the Avenue Jean-Jacques-Mercier, a house in front: street level right at the face (laser): (from x on, foot)
HANGS = {197513356: 1.0}    # ... where the bank falls away faster than its line follows
FLUSH = 0.12        # an abutment's top lies this far under the street behind it: that one runs on over it, onto the deck (m)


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
    """Bilinear height on the unconditioned DTM."""
    global _HO
    if _HO is None:
        _HO = np.fromfile(ROOT / 'data-raw/terrain/height.orig.bin', '<u2').astype(np.float32).reshape(H.shape) * META['scale'] + META['offset']
        sys.path.insert(0, str(ROOT / 'pipeline/terrain'))
        import survey_fixes
        _HO = survey_fixes.apply(_HO, META, log=lambda *_: None)
    fx = np.clip((np.asarray(x, float) - META['x0']) / META['res'], 0, META['cols'] - 1.001)
    fz = np.clip((np.asarray(z, float) - META['z0']) / META['res'], 0, META['rows'] - 1.001)
    i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
    u, v = fx - i, fz - j
    return (_HO[j, i] * (1 - u) * (1 - v) + _HO[j, i + 1] * u * (1 - v) + _HO[j + 1, i] * (1 - u) * v + _HO[j + 1, i + 1] * u * v)


def laid_anew(x, z):
    """How far (m) survey_fixes has moved the ground here or a metre or two beside it: what the survey shows there is a pit that is
    filled today, or the cellar of a house."""
    global _FIX
    if _FIX is None:
        hgt_orig(0.0, 0.0)
        raw = np.fromfile(ROOT / 'data-raw/terrain/height.orig.bin', '<u2').astype(np.float32).reshape(H.shape) * META['scale'] + META['offset']
        import ground25
        import laser25
        _FIX = ndimage.maximum_filter(np.abs(_HO - laser25.lay(ground25.lay(raw, META), META)), size=3)   # (its areas are what the survey shows, today)
    i = np.clip(np.rint((np.asarray(x, float) - META['x0']) / META['res']).astype(int), 0, META['cols'] - 1)
    j = np.clip(np.rint((np.asarray(z, float) - META['z0']) / META['res']).astype(int), 0, META['rows'] - 1)
    return _FIX[j, i]


_FIX = None


def survey_step(pts, N, up=0, reach=3.0):
    """The half-metre bare-earth survey across a line: places (X, Z), heights g there and the most it rises within a metre, per point."""
    P, off = np.asarray(pts, float), np.arange(-reach, reach + 0.01, 0.5) * (up or 1)
    X, Z = P[:, :1] + N[:, :1] * off, P[:, 1:] + N[:, 1:] * off
    g = bare(X, Z)
    rise = g[:, 2:] - g[:, :-2]
    return X, Z, g, (np.abs(rise) if up == 0 else rise).max(1)


def real_step(pts, N, up=0, reach=3.0):
    """w15: at which points of a line does the ground step in the half-metre bare-earth survey, within `reach` m of it? (N: normals;
    up: 1 / -1 where the high side is known to lie along N / against it.) A wall is a step there, a bank is a slope, and most of
    the generated walls beside paths (8 of 24 km) held up a mere slope."""
    X, Z, g, rise = survey_step(pts, N, up, reach)
    with np.errstate(invalid='ignore'):
        other = np.abs(g[:, [0, -1]] - hgt_orig(X[:, [0, -1]], Z[:, [0, -1]])).max(1) > STEP_OTHER   # rebuilt since (survey_fixes)
        return ~np.isfinite(rise) | other | (rise >= STEP_SURE) | ((rise >= STEP_MIN) & (rise >= STEP_PART * np.ptp(g, axis=1)))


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
    ground = not (w['bridge'] or w['tunnel'] or w.get('ys'))
    ways.append(dict(id=w['id'], kind=w['kind'], hw=max(w.get('width') or 2, 1.2) / 2, pts=pts, ground=ground, tunnel=w['tunnel'], w=w,
                     sec=sections.of(w) if ground and w.get('e') else None))   # w18: its kerbs and pavements as surveyed


def reach(w, s, side):
    """m from a way's line to its edge on that side, s m along it: a surveyed street to the back of its pavement, others half their width"""
    return w['hw'] if w['sec'] is None else w['sec'].kerb(s, side) + w['sec'].pavement(s, side)


def band(w, grow=0.0):
    """A way's surface as a polygon, `grow` m wider on both sides."""
    if w['sec'] is None:
        return LineString(w['pts']).buffer(max(0.1, w['hw'] + grow))
    return w['sec'].band(lambda s: -reach(w, s, -1) - grow, lambda s: reach(w, s, 1) + grow)


def gap_to(w, line, p):
    """m from a way's edge to the point (negative: on the way)"""
    if w['sec'] is None:
        return line.distance(p) - w['hw']
    s, t = w['sec'].locate(p.x, p.y)
    if 0.01 < s < w['sec'].L - 0.01:
        return abs(t) - float(reach(w, s, 1 if t > 0 else -1))
    # at its end a street is cut off square: a wall behind a dead end stands on no street, however wide that one is
    (x0, z0), (x1, z1) = w['sec'].point(s, 0.0), w['sec'].point(s, 1.0)
    across = (p.x - x0) * (x1 - x0) + (p.y - z0) * (z1 - z0)
    beyond = abs((p.x - x0) * (z1 - z0) - (p.y - z0) * (x1 - x0))
    out = abs(across) - float(reach(w, s, 1 if across > 0 else -1))
    out = out if beyond < 0.01 else math.hypot(beyond, max(out, 0.0))
    c = list(line.coords)                      # (w19: a way that ends beside an earlier leg of itself, in a hairpin: that leg counts too)
    if len(c) < 4:
        return out
    leg = LineString(c[:-1] if s > w['sec'].L / 2 else c[1:])
    s0 = leg.project(p) + (0.0 if s > w['sec'].L / 2 else line.length - leg.length)
    return min(out, leg.distance(p) - float(min(reach(w, s0, 1), reach(w, s0, -1))))


# a sidewalk drawn on a surveyed pavement is part of that street: only the rest of its line is a way of its own
_bands = [band(w) for w in ways if w['sec'] is not None]
_band_tree = STRtree(_bands)
STREET_CLEAR = 0.3   # m from a surveyed street's edge that stays free of walls


def own_line(w):
    """The part of a way's line that lies on no surveyed street (or None)."""
    L = LineString(w['pts'])
    if w['sec'] is not None or w['kind'] not in NARROW:
        return L
    near = [_bands[i] for i in _band_tree.query(L)]
    rest = L.difference(union_all(near)) if near else L
    return None if rest.length < 0.5 else rest


def extended(pts, d):
    """The way's line with both ends pushed out by d (m): a way ending at a wall line still gets its gap."""
    if tuple(pts[0]) == tuple(pts[-1]):
        return LineString(pts)  # closed loop: no ends to push out
    (ax, az), (bx, bz) = pts[0], pts[1]
    (cx, cz), (ex, ez) = pts[-2], pts[-1]
    la, lb = math.hypot(bx - ax, bz - az) or 1, math.hypot(ex - cx, ez - cz) or 1
    return LineString([(ax - (bx - ax) / la * d, az - (bz - az) / la * d)] + list(pts[1:-1]) + [(ex + (ex - cx) / lb * d, ez + (ez - cz) / lb * d)])


# no wall beside a way here (w19): the stair of Notre-Dame and the terrace of the Synagogue bring their own (x0, z0, x1, z1)
OWN_WALLS = [(-212.5, -1028.0, -206.5, -1021.5), (269.5, -238.5, 283.0, -225.5)]
NARROW = {'footway', 'steps', 'path', 'cycleway', 'pedestrian', 'track', 'bridleway'}
# the gap a way cuts through any wall: its width + GAP_SIDE each side, ends pushed out by GAP_END
# (a way running along the wall, within 30°, only needs PARALLEL_CLEAR beyond its edge)
GAP_SIDE, GAP_END, PARALLEL_CLEAR, FP_CLEAR = 1.0, 1.2, 2.0, 2.0  # parallel: past the robot band hw + 1.5 + body
WIDE_PATH, MAPPED_CLEAR = 1.6, 0.5    # a mapped wall may stand this close to a path at least twice 1.6 m wide: riders keep to such a path (w18)
MAPPED_FP = 0.6                       # ...and this close to a house it runs along: a terrace this narrow above a street is real (Avenue Jean-Jacques-Mercier)
_ground_ways = [w for w in ways if w['ground']]
surf_lines = [LineString(w['pts']) for w in _ground_ways]
surf_edge = [band(w) for w in _ground_ways]
# clearance a parallel way keeps: narrow ways the robot's whole band (it drifts ~2 m off a 2 m path)
surf_par = [STREET_CLEAR - 0.1 if w['sec'] else (clear_r(w['hw']) if w['kind'] in NARROW else w['hw'] + PARALLEL_CLEAR) - 0.1 - w['hw'] for w in _ground_ways]


def _gap(w):
    """What a way keeps free of walls that do not run along it."""
    if w['sec'] is not None:
        return band(w, STREET_CLEAR + 0.3).union(extended(w['pts'], GAP_END).buffer(min(2.0, w['hw'])))
    L = own_line(w)
    if L is None:
        return Polygon()
    return (extended(w['pts'], GAP_END) if L.length > LineString(w['pts']).length - 0.1 else L).buffer(clear_r(w['hw']) + 0.3)


surf = [_gap(w) for w in _ground_ways]
surf_own = [band(w, STREET_CLEAR - 0.1) if w['sec'] else LineString(w['pts']).buffer(clear_r(w['hw']) - 0.1) for w in _ground_ways]  # the wall's own way (bends)
surf_ids = [w['id'] for w in _ground_ways]
surf_tree = STRtree(surf)
# junctions: riders (and the robot) cut the corner between two ways; keep a disc free around shared nodes
_node_ways, _node_xy = {}, {}
for w in ways:
    if not w['ground']:
        continue
    for nid, (x, z) in zip(w['w']['nodes'], w['pts']):
        _node_ways.setdefault(nid, set()).add(w['id']); _node_xy[nid] = (x, z)
        _node_ways[nid].add(('hw', w['hw'] if w['sec'] is None else float(min(reach(w, w['sec'].locate(x, z)[0], k) for k in (-1, 1)))))
junctions = []
for nid, ids in _node_ways.items():
    hws = [h for t, h in (i for i in ids if isinstance(i, tuple))]
    if len(ids) - len(hws) >= 2:
        junctions.append(Point(_node_xy[nid]).buffer(max(hws) + 1.0))
for w in ways:  # way ends (dead ends, loop closures): riders turn there
    if w['ground']:
        r = [w['hw'] + 2.5] * 2 if w['sec'] is None else [float(min(reach(w, s, k) for k in (-1, 1))) + 1.0 for s in (0.0, w['sec'].L)]
        junctions += [Point(w['pts'][0]).buffer(r[0]), Point(w['pts'][-1]).buffer(r[1])]  # (+ robot 'link' hops)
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
import flon_sud  # noqa: E402  (w19: Avenue Jean-Jacques-Mercier and the car park on the roof at the Rue du Grand-Chêne)
import tops as gardens  # noqa: E402  (w19: gardens and car parks on garages and halls are ground, with a wall round them)
fps = [f for f, _ in gardens.open_ground([(f, 0.0) for f in fps])]
# (w19) the roof over the Escaliers du Marché, in pieces: walls run on under it
ESCALIERS = json.load(open(ROOT / 'pipeline/heroes/escaliers.json'))     # w19: the covered stairs of the market, drawn by src/world/heroes/escaliers.js
_stairs = [LineString(np.reshape(f['p'], (-1, 2))) for f in ESCALIERS['flights']]
fps = [f for f in fps if f.area > 40 or min(s.distance(f) for s in _stairs) > 1.0]
fp_tree = STRtree(fps)

decks = []
for b in json.load(open(ROOT / 'public/data/roads/bridges.json')).get('decks', []):
    pts = b.get('pts') or []
    if len(pts) >= 2:  # [x, z, y, width]
        decks.append(LineString([(q[0], q[1]) for q in pts]).buffer(max((q[3] if len(q) > 3 else b.get("width", 6)) for q in pts) / 2 + 1.0))
deck_tree = STRtree(decks) if decks else None
_bridges, _decks_y = list(decks), []  # w15: the same with their level (deck_level)
for b in json.load(open(ROOT / 'public/data/roads/bridges.json')).get('decks', []):
    if len(b.get('pts') or []) >= 2:
        q = np.array([v[:3] for v in b['pts']], float)
        s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q[:, :2], axis=0).T))])
        u = np.linspace(0, s[-1], max(2, int(s[-1]) + 1))
        _decks_y.append((np.column_stack([np.interp(u, s, q[:, 0]), np.interp(u, s, q[:, 1])]), np.interp(u, s, q[:, 2])))
_bridge_tree = STRtree(_bridges)


# dock keep-outs (rack, ride-away run, chase-camera line): docks.json `clear` = [[x0, z0, x1, z1, r], ...]
keep = [LineString([(c[0], c[1]), (c[2], c[3])]).buffer(c[4] + 0.6)
        for d in json.load(open(ROOT / 'public/data/docks/docks.json'))['docks'] for c in d.get('clear', [])]
decks += keep
# parked cars (traffic/parked.json, x/z in dm): a wall never cuts through one
_pc = json.load(open(ROOT / 'public/data/traffic/parked.json'))['cars']
_parked = [Point(_pc[k] / 10, _pc[k + 1] / 10).buffer(2.8) for k in range(0, len(_pc), 4)]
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


def on_metro(x, z, g=None):
    """Rail level where a metro train passes in the open, else None. g: ground level there (default: the heightfield's)."""
    if (int(x // 4), int(z // 4)) not in _metro_cells:
        return None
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


def rail_at(x, z, r=1.6):
    """Rail level of the nearest metro track within r m, whatever the ground does there; else None"""
    best = (r, None)
    for tracks in _metro if (int(x // 4), int(z // 4)) in _metro_cells else ():
        for a, b in tracks:
            d = b[:, :2] - a[:, :2]
            t = np.clip(((x - a[:, 0]) * d[:, 0] + (z - a[:, 1]) * d[:, 1]) / np.maximum((d ** 2).sum(1), 1e-9), 0, 1)
            q = np.hypot(a[:, 0] + t * d[:, 0] - x, a[:, 1] + t * d[:, 1] - z)
            k = int(q.argmin())
            best = min(best, (float(q[k]), float(a[k, 2] + t[k] * (b[k, 2] - a[k, 2]))), key=lambda v: v[0])
    return best[1]


decks += _parked      # (for the walls guessed off the 2 m grid; one on a step the survey measured does not give way to them)
deck_tree = STRtree(decks) if decks else None


_quays = np.frombuffer(gzip.open(ROOT / 'public/data/water/quays.bin.gz').read(), '<i2').reshape(-1, 5)[:, :4] * 0.05
_quay_tree = STRtree([LineString(q.reshape(2, 2)) for q in _quays if tuple(q[:2]) != tuple(q[2:])])


def at_quay(x, z):
    """Right at the shore, where the water layer draws the quay's wall."""
    return bool(min(float(hgt(x + a, z + b)) for a, b in ((-2.5, 0), (2.5, 0), (0, -2.5), (0, 2.5))) <= LAKE + 0.5
                and _quay_tree.query_nearest(Point(x, z), return_distance=True)[1][0] < 5.0)


def blocked(x, z, own=None, tx=None, tz=None, mapped=False):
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
            room = MAPPED_CLEAR if mapped and _ground_ways[i]['hw'] >= WIDE_PATH else surf_par[i]
            if abs(ex * tx + ez * tz) / el > 0.87 and gap_to(_ground_ways[i], L, p) >= min(room, surf_par[i]):
                continue  # a parallel way with clearance: no gap needed
        return True
    if any(junctions[i].contains(p) for i in junc_tree.query(p)):
        return True
    near = MAPPED_FP if mapped else FP_CLEAR
    for i in fp_tree.query(p.buffer(near)):
        g = fps[i]
        ring = (max(g.geoms, key=lambda q: q.area) if g.geom_type == 'MultiPolygon' else g).exterior
        if fps[i].contains(p):
            return True
        if ring.distance(p) < near:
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
    return float(hgt(x, z)) <= LAKE + 0.3 or at_quay(x, z) or on_metro(x, z) is not None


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
        if not w['ground'] or w['w'].get('area') or w['sec'] is not None:  # an area's outline is not a path edge; streets: street_walls()
            continue
        L_ = own_line(w)
        if L_ is None or L_.length < 0.5 * LineString(w['pts']).length:   # a sidewalk on a surveyed pavement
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
                    ok = [a and not near_facade(x + n[0] * side * 2.0, z + n[1] * side * 2.0, 3.0) and not any(x0 <= x <= x1 and z0 <= z <= z1 for x0, z0, x1, z1 in OWN_WALLS)
                          for a, x, z, n in zip(ok, wx, wz, N)]
                    # w13 (gare-w12-15, flon-w12-05): where the verge line falls on a lower way beside this
                    # one (Derrière-Bourg terrace, the Grand-Pont sidewalk over Route Hélène-Monastier), the
                    # parapet stands at the edge instead, midway between the two ways' edges
                    if not all(ok):
                        walls += edge_walls(w, P, N, y0, side, e, test, ok)
                # bank: the low side is the way, i.e. opposite to `side`; drop: the low side is `side`.
                # s is relative to the point order of the wall line (= the way's direction)
                s = side if kind == 'drop' else -side
                if any(ok):
                    real = close_gaps(real_step(np.stack([wx, wz], 1), N, side if kind == 'bank' else -side))
                    ok = [a and bool(b) for a, b in zip(ok, real)]
                walls += runs_from(zip(wx, wz, ok), kind, s, w=w['kind'])
    return walls


RAIL_DROP = 0.8  # a road or path this much above a metro track beside it gets a parapet (m)
EDGE_GAP = 0.0   # edge walls: least room between the two ways' edges (m); 0: the bands touch (Grand-Pont sidewalk)
# no edge walls here: the robot rides into them (w13 robot-2: footways at Sévelin / Malley, where the lower way
# turns across the edge line)
EDGE_SKIP = [(-935.0, -1080.0, -850.0, -1060.0), (-918.0, -1216.0, -898.0, -1198.0),
             *OWN_WALLS]

# ...and steps beside a street that a model brings with its own wall: the terrace of the Synagogue (w19, src/world/hero-palud/synagogue.js)
# ... and the north landing of the Palais de Rumine (perron.js): a slab of concrete stood on its steps
STREET_SKIP = [*OWN_WALLS[1:], (-28.6, -1070.6, -24.5, -1067.0),
               (-418.0, -1.5, -405.5, 3.5), (-414.0, -17.5, -398.5, -12.0)]      # w20y: Avenue Edouard-Dapples, the leaning walls under the metro's bridge (one came or went with the ground of the last bake)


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
                   surf_edge[i].contains(p) for i in _edge_tree.query(p)) or
               any(junctions[i].contains(p) for i in junc_tree.query(p)) or
               any(fps[i].contains(p) for i in fp_tree.query(p)) or
               (deck_tree is not None and any(decks[i].contains(p) for i in deck_tree.query(p))) or
               any(x0 <= wx <= x1 and z0 <= wz <= z1 for x0, z0, x1, z1 in EDGE_SKIP) or
               on_metro(wx, wz) is not None or any(g.distance(p) < r for g, r in _spot_drop_lines))
        samples.append((wx, wz, not bad))
    return runs_from(samples, 'drop', side, w=w['kind'], e=1)


TR = Transformer.from_crs(4326, 2056, always_xy=True)


# Hand-placed walls at steps the swissALTI3D DTM shows but no source maps (Wave 9 QA). Side from the DTM.
SPOTS = [
    # w19 (report 19): Flon, over the entrance of the metro: the terrace 18 m up ends upright behind the front over the shops (laser 2025, to 0.1 m); the
    # grid hung a torn slope from it through the windows. And the bank in the gap between the two houses, 5 m high and hardly 1 m deep
    ('flon-metro-coin', [(-253.9, -652.9), (-255.6, -655.2), (-257.1, -656.5)]),                   # (along the way in to the parking)
    ('flon-metro-deck', [(-257.1, -656.5), (-256.25, -660.5), (-255.65, -663.5)]),     # (in the open: up to the next house)
    ('chateau-davel', [(134.9, -1150.4), (135.3, -1151.7), (135.8, -1153.3), (136.4, -1155.6), (137.1, -1157.4), (137.8, -1159.6), (138.3, -1161.5), (138.8, -1162.8)]),   # the court of the statue over the road to the castle's door
    ('flon-metro-haut', [(-255.65, -663.5), (-255.25, -665.5), (-254.25, -670.5), (-253.65, -673.2), (-253.6, -673.45), (-253.2, -675.7)]),       # (the edge of the car park on the roof and of its ledge, w19)
    ('flon-metro-aile', [(-253.2, -675.7), (-253.17, -675.9), (-252.98, -677.3), (-252.65, -679.1), (-252.05, -682.2)]),   # up to the corner; on from there under the deck of the footbridge, which runs through (laser 2025: nothing over 492.9)
    ('flon-metro-talus', [(-249.4, -674.4), (-249.5, -677.5), (-249.6, -680.6)]),
    # w19 (report 42): the south landing beside the pavilion of the Palais de Rumine, 4 m over the bed and the square (perron.js draws the wall)
    ('rumine-palier', [(-37.67, -1042.79), (-41.02, -1035.42), (-37.65, -1033.89), (-38.15, -1032.8), (-36.6, -1032.09), (-36.89, -1030.25)]),
    # w19 (report 40): the shop under the terrace of Notre-Dame, its front on the placette 6.3 m lower (src/world/hero-palud/notredame.js)
    ('valentin-devanture', [(-224.15, -1033.3), (-220.51, -1037.56), (-217.24, -1034.77), (-213.13, -1031.58)]),
    # and on beside its wide flight, whose own cheek stands there: without the step the ground hung torn between the shop and the stairs
    ('valentin-rampe', [(-213.13, -1031.58), (-212.18, -1030.65), (-210.74, -1029.27), (-208.39, -1027.15), (-207.52, -1026.19), (-205.3, -1024.2)]),
    # w19: Place de l'Europe, right behind the front of the car park Saint-François (no footprint; the footbridge over it kept its roof as the
    # ground): four spikes of ground up to 10 m high came through that front
    ('europe-parking', [(-252.05, -682.2), (-266.0, -685.2), (-280.0, -687.7)]),
    # w19 (report 21): on both sides of the stair from there up to the Route Hélène-Monastier the wall along the street, 5 to 7 m high (laser 2025, to
    # 0.1 m): from the corner of the Tour Bel-Air under the painted terrace to its tip beside the stair, and from the stair's foot on under the lane.
    # The stair's own cheeks stand between them (pipeline/stairs/by_hand.json 338958733). Mapped (86071009, 86072785) both are up to 1 m off
    ('europe-terrasse', [(-291.3, -795.55), (-289.98, -794.58), (-288.69, -793.57), (-287.54, -792.45), (-286.37, -791.32), (-285.24, -790.04), (-282.75, -787.55),
                         (-281.41, -786.07), (-279.28, -783.95), (-277.24, -781.75), (-275.5, -780.0), (-273.6, -777.67), (-272.23, -776.21), (-270.88, -774.74),
                         (-269.48, -773.14), (-268.17, -771.62), (-267.3, -770.7)]),
    ('europe-sentier', [(-263.7, -766.65), (-258.15, -760.0), (-254.4, -755.1), (-250.2, -749.35), (-248.05, -746.5), (-246.1, -744.1), (-244.75, -742.55)]),
    # w19 (report 55): the edge of the Esplanade du Château south of its raised end, 7 m over the bank: a coping with a railing (laser 2025; mapped,
    # 126611374, 1 m beside it)
    ('chateau-esplanade', [(103.71, -1163.96), (100.55, -1154.6), (99.45, -1151.8), (94.68, -1137.6), (93.9, -1135.5)]),
    # w19: under the corner of the Tour Bel-Air, a small yard 3 m below the square
    ('bel-air-cour', [(-285.9, -800.8), (-284.3, -797.7), (-289.2, -796.3)]),
    # w19: the court under the escalators at Bel-Air: its wall under the pavement (mapped, 86071003, up to 1 m beside it and 4 m short), and the short one under the
    # corner of the Terrasse Jean-Monnet
    ('bel-air-trottoir', [(-364.4, -879.6), (-361.3, -877.45), (-357.8, -874.7), (-354.0, -872.1), (-350.55, -869.3), (-346.6, -866.3)]),
    ('bel-air-retour', [(-348.87, -863.84), (-350.35, -861.55)]),
    # Beau-Rivage Palace, Ouchy: west drive 3 m below the garden; east wing's sunken lawn 4.5 m below the terrace
    ('beau-rivage-west', [(-391, 683), (-391, 694), (-387, 696.5), (-387, 711)]),
    ('beau-rivage-east', [(-275, 739.5), (-263, 739.5), (-263, 731), (-243, 728), (-222, 724), (-218, 718), (-216, 713)]),
    # w15: Chemin du Treyblanc, the railway's retaining wall, 6 m high at the end of the street
    ('treyblanc', [(-47.4, -129.05), (-45.0, -126.8), (-30.0, -114.5), (-17.0, -104.6)]),
    ('chauderon-place-m', [(-696.95, -1005.6), (-696.3, -1008.66)]),   # (the piece of that west wall under the stair)
    # w17: the café's terrace over the lane beside the covered Escaliers du Marché (their own walls: src/world/heroes/escaliers.js, w19)
    ('marche-cafe', [(10.1, -910.2), (10.6, -909.0), (11.0, -907.9), (11.3, -907.0), (12.5, -906.9), (13.8, -907.0), (14.9, -907.1)]),
    # ... the house's terrace over the pavement on the other side of the street, which ends inside the house (its floor is higher too)
    ('viret-terrasse', [(32.8, -919.15), (31.7, -919.35), (31.3, -918.75), (31.05, -918.25), (30.75, -917.65), (30.5, -917.2), (30.15, -916.75),
                        (29.9, -916.2), (30.0, -915.4), (29.65, -914.6), (28.85, -912.7), (28.45, -912.2), (27.6, -910.6)]),
    # w16: Tunnel de la Fraisse, the walls beside its upper mouth (surface survey and aerial picture): the short curved one next
    # to the pavement, and the one the street bends round, mapped (744464511) 2 m off its place
    ('fraisse-e', [(-532.1, -350.6), (-533.1, -350.3), (-534.3, -349.2), (-535.4, -348.1), (-536.3, -347.0)]),
    ('fraisse-o', [(-549.8, -355.5), (-548.6, -357.0), (-547.3, -358.4), (-546.0, -359.8), (-544.3, -361.5), (-543.2, -362.6)]),
    # w17: Pont Bessières, its abutments across the street (they stand inside the drawn piers)
    ('bessieres-culee-n', [(163.18, -796.17), (175.14, -807.17)]),
    ('chauderon-culee', [(-733.0, -996.4), (-724.6, -992.3), (-716.1, -988.1)]),     # w17: the abutment under the Pont Chauderon's north end
    # w20y: Avenue Edouard-Dapples, north end of the metro's bridge and of the footbridge beside it: the upper edge of the leaning wall that pipeline/stairs/by_hand.json draws
    ('dapples-culee-n', [(-413.97, -17.23), (-413.2, -17.24), (-409.0, -16.01), (-405.0, -14.84), (-402.3, -14.05)]),
    # w17: the channel of the Vuachère, down its west bank from the lake, across the culvert's mouth and back down the east bank
    ('vuachere', [(592.9, 1033.2), (594.7, 1030.4), (595.9, 1027.6), (596.9, 1024.8), (597.5, 1021.8), (598.1, 1018.9), (598.3, 1013.0), (598.95, 1009.5),
                  (598.95, 1003.0), (599.0, 998.0), (598.9, 988.3), (602.5, 988.3), (602.4, 998.0), (602.0, 1003.5), (602.0, 1015.5), (601.9, 1021.5),
                  (601.6, 1027.0), (601.4, 1032.6)]),
    ('bessieres-culee-s', [(233.17, -744.43), (221.04, -733.29)]),
    # w19: from its obelisk round the pit to the public lift and the house: level with the pavement (railing, glass and lift: src/world/metro/entrances.js)
    # ... and west of the lift, below the gallery along the hotel (pipeline/stairs/by_hand.json bessieres-galerie), on into the house: the yard 19 m lower (laser 2025, report 116)
    ('bessieres-lift', [(225.15, -730.25), (226.1, -729.2), (225.9, -728.42), (224.05, -726.67), (222.6, -725.3), (222.05, -724.6), (222.05, -722.6)]),
    # ... over the stairs up from the Rue Saint-Martin the pavement ends in the air: the way into the metro goes on under it (src/world/metro/bessieres.js)
    ('bessieres-se', [(240.9, -747.4), (238.0, -744.6), (237.51, -744.07)]), ('bessieres-dalle', [(237.51, -744.07), (235.51, -741.89)]),
    ('bessieres-se-pile', [(235.51, -741.89), (233.17, -744.43)]),
    # w17: Avenue des Alpes, 4 m under the gardens all along. The rules found four pieces of it, up to 2 m back, with banks between
    ('alpes', [(431.4, 10.2), (431.6, 14.9), (436.1, 15.6), (441.0, 16.6), (446.1, 17.2), (450.9, 18.0), (455.9, 18.8),
               (460.8, 19.9), (465.7, 20.8), (470.6, 21.8), (475.6, 22.4), (480.5, 23.1), (485.5, 23.9), (490.3, 24.9), (495.3, 25.7),
               (500.3, 26.4), (505.1, 27.3), (510.1, 27.9), (515.1, 28.4), (520.1, 28.6), (525.2, 28.9), (528.0, 28.4), (529.1, 27.2),
               (529.3, 20.5)]),
    # w17: Rue du Simplon, the station's wall: found in three pieces up to 3 m off each other
    ('simplon-gare', [(-549.1, -277.2), (-540.9, -273.3), (-526.8, -268.7), (-512.9, -264.4)]),
    # w17: Rue du Rôtillon over the Ruelle du Flon, the piece under the footbridge that starts there
    ('rotillon-m', [(79.3, -704.6), (75.9, -706.2)]),
    # w17: the wall under the Grand-Pont's west side over the Route Hélène-Monastier. The rules left 5 m out where the Passerelle
    # Lucy-Dutoit starts, and the street had a bump there
    # w19 (behind report 21): from there on along the street to 'europe-haut', 6.5 m high (laser). Without it ground and street hung down in points
    # (report 133) up to the first pier only. From there the slab reaches 3.3 m past the stone: the ground's step lies behind the closed arches
    # and north of the bar's rooms (src/world/roads/grandpont.js draws what is seen of it)
    ('dutoit-n', [(-268.05, -792.4), (-265.3, -788.0), (-264.85, -787.57)]),
    ('dutoit', [(-264.85, -787.57), (-261.9, -789.55), (-256.64, -781.7), (-250.51, -772.56), (-245.23, -764.66), (-241.14, -758.56), (-233.16, -763.9), (-228.76, -766.85)]),
    # w17: the hospital's delivery yard, 3 to 4 m under the street on its east and the gardens on its south
    ('chuv-cour', [(811.5, -1400.6), (811.6, -1398.3), (815.3, -1398.2), (815.3, -1395.5), (815.1, -1392.5), (814.8, -1389.5), (814.4, -1387.0),
                   (814.1, -1385.5), (812.2, -1385.3), (810.2, -1385.6), (806.2, -1386.1), (802.1, -1386.8), (800.1, -1387.2), (796.2, -1387.7),
                   (792.2, -1388.8), (788.2, -1389.4), (784.2, -1389.9), (780.2, -1390.5), (776.2, -1390.9), (773.5, -1390.95)]),
    # w17: zigzag stair up from the Avenue du Léman: between its flights, over the upper one, under the lower one
    ('leman-escalier-m', [(1029.9, -189.35), (1031.5, -189.25), (1033.1, -189.1), (1034.6, -188.95)]),
    ('leman-escalier-n', [(1031.4, -191.5), (1032.8, -191.4), (1034.3, -191.3), (1035.8, -191.0), (1037.0, -190.8)]),
    ('leman-escalier-s', [(1031.2, -186.5), (1032.0, -186.5), (1033.0, -186.5), (1034.0, -186.45), (1035.0, -186.4), (1036.0, -186.35), (1037.3, -186.3)]),
    # w17: the stair beside the garage entrance at the Avenue Georgette; the entrance dipped towards it
    ('georgette-escalier', [(362.9, -287.3), (364.0, -286.8), (365.35, -286.15), (366.65, -285.35), (367.95, -284.65), (369.2, -283.8), (370.6, -283.2), (371.7, -282.25)]),
]
BEHIND_FRONT = {'dapples-culee-n', 'europe-parking', 'flon-metro-aile', 'valentin-rampe', 'chuv-halle', 'dutoit',   # only the ground's step, hidden by a front
                'sw-fraisse-front'}   # (w20: between the wall along the street and the arch, src/world/roads/arched.js draws it)
MOVED = {46824918, 744464511, 1493604432, 126611376, 86071003, 86071009, 86072785, 126611374,   # mapped walls that a hand-placed one replaces
         342268150}               # ... or a model: the north landing of the Palais de Rumine (perron.js)
# w19: Sentier des Colombes, 6.5 m over the Rue Pierre-Viret: the wall under it from the north, the one round the covered stairs, the platform and the
# open stair, which src/world/heroes/colombes.js draws (HERO), and the one under the hedge along the path to the cathedral
COLOMBES = json.load(open(ROOT / 'pipeline/heroes/colombes.json'))
SPOTS += [('colombes-nord', [(12.5, -976.2), (13.0, -973.7), (13.5, -972.0), tuple(COLOMBES['cut'][0])]),
          ('colombes', [tuple(p) for p in COLOMBES['cut']]),
          ('colombes-sud', [tuple(COLOMBES['cut'][-1]), (20.4, -942.8), (24.1, -939.3), (29.5, -934.2), (33.6, -930.3)])]
# ... and the walls beside the covered stairs of the market: the curved one at their foot, the white one over the yard
SPOTS += [(w['id'], [(q[0], q[1]) for q in w['p']]) for w in ESCALIERS['retaining']]
HERO = {'colombes', 'ouchy-deck', *(w['id'] for w in ESCALIERS['retaining'])}   # drawn by a hero model, with its colliders: here only for the ground, which is cut along it

SPOT_DROPS = [('m2-delices', [(-406.3, -15.0), (-395.8, -60.7)]),
              # w19 (report 55): the parapet round the raised north end of the Esplanade du Château and down beside its ramp (laser 2025)
              ('chateau-parapet', [(120.54, -1175.95), (113.9, -1175.42), (107.2, -1174.95), (105.25, -1168.55), (104.85, -1167.4), (103.71, -1163.96)]),
              # Place de la Louve, south corner: 6 m over the yard behind the lane 345026557
              ('place-de-la-louve', [(-108.2, -815.4), (-96.2, -819.4)]),
              # w15: the ramp into the Tunnel de Chauderon, an 8.4 m wide cutting between Avenue de Morges' two upper
              # lanes: both faces as the surface survey shows them, 5 m high at the mouth, 0.7 m at the far end
              ('chauderon-ramp-s', [(-896.5, -1077.5), (-903.2, -1079.7), (-909.2, -1082.0), (-924.3, -1088.1), (-939.1, -1094.3), (-941.5, -1095.2)]),
              ('chauderon-ramp-n', [(-894.0, -1085.5), (-896.4, -1085.95), (-899.2, -1087.05), (-902.0, -1088.1), (-906.1, -1089.8), (-921.2, -1095.8), (-936.0, -1102.0), (-938.4, -1102.9)]),
              # w15: the slip road from the Avenue d'Echallens into the same tunnel, a 5.1 m wide cutting (faces read off the
              # surface survey: 5 m high at the mouth, 0.4 m after 57 m)
              ('chauderon-bretelle-s', [(-840.16, -1094.52), (-846.16, -1098.82), (-855.66, -1106.22), (-871.56, -1118.52), (-884.86, -1129.02)]),
              ('chauderon-bretelle-n', [(-837.12, -1098.52), (-843.04, -1103.18), (-852.54, -1110.48), (-868.24, -1122.58), (-881.64, -1133.08)]),
              # w15: the ramp at the tunnel's east end, 5.7 m deep at the mouth; one could fall through between two pieces of it
              ('chauderon-est-n', [(-665.0, -1047.6), (-658.4, -1045.3), (-651.6, -1043.6), (-638.0, -1039.9), (-624.5, -1035.6), (-611.0, -1031.2), (-604.5, -1028.6)]),
              ('chauderon-est-s', [(-667.0, -1038.8), (-653.8, -1035.35), (-640.5, -1031.4), (-625.7, -1026.2), (-612.7, -1021.7)]),
              # w15: Place de la Riponne, the terrace above the ramp and the square (1 m high in the south, 4 m from the
              # car park's mouth on). Its ways run a metre from the face on both sides, so no rule could place it; the
              # surface survey shows one straight line with a corner
              ('riponne-terrasse-s', [(-124.99, -1012.28), (-121.1, -1020.4), (-114.5, -1033.9), (-110.4, -1041.9), (-107.6, -1048.3)]),
              ('riponne-terrasse-n', [(-103.9, -1056.3), (-101.9, -1061.2), (-98.1, -1062.6), (-69.1, -1121.9), (-62.9, -1135.1), (-59.1, -1143.35), (-47.2, -1137.5)]),
              ('riponne-terrasse-e', [(-43.3, -1135.5), (-30.3, -1129.2)]),   # (between them a stair comes up)
              # w15: the sidewalk of the Grand-Pont above Place de l'Europe, 6 m over it in the south, 2 m in the north
              ('europe-haut', [(-268.05, -792.4), (-273.1, -799.95), (-280.7, -810.4), (-292.5, -825.0), (-300.2, -835.0), (-308.88, -845.97)]),
              # w19: ... up to the steps 338942571, and on from their upper end until pavement and path are level (laser 2025; it stopped 6 m
              # before the steps, and the pavement hung down to the path in a ragged bank)
              ('europe-haut-n', [(-312.1, -847.2), (-316.6, -850.4), (-320.9, -853.45)]),
              # w15: a garage ramp under Montbenon, 4.7 m wide and 3 m deep at its door: two cells of the ground's grid
              ('montbenon-rampe', [(-586.5, -547.1), (-601.3, -552.1), (-602.9, -547.65), (-583.0, -541.3)]),
              # w15: the terrace over the Montbenon car park, 19 m high, 0.35 m behind the building's façade on both sides of
              # the tunnel mouth in it. Found by rules it had gaps, and the hill stood out of the façade there as spikes
              ('montbenon-parking-o', [(-675.4, -597.0), (-676.7, -593.2), (-676.4, -592.5), (-646.2, -582.75), (-620.2, -574.3), (-618.6, -576.3)]),
              ('montbenon-parking-e', [(-611.5, -572.5), (-612.0, -571.6), (-584.2, -562.55), (-552.9, -552.35), (-551.5, -548.5), (-551.3, -547.05),
                                       (-525.9, -538.8)]),
              # ...round its east corner, on the street: 4.5 m higher than the court in front of the car park (w19, laser)
              ('montbenon-parking-ne', [(-525.9, -538.8), (-524.9, -541.5), (-524.2, -544.3)]),
              # w15: the open stair through the Riponne terrace, 3 m deep at its door
              ('riponne-escalier', [(-70.0, -1127.1), (-73.3, -1119.2), (-77.5, -1121.2), (-74.0, -1129.0)]),
              # w15: Place Chauderon, the way down to the subway, 3.3 m under the square (a stair goes over its west wall)
              ('chauderon-place-o', [(-703.9, -992.9), (-702.0, -996.0), (-700.1, -1000.0), (-698.4, -1003.0), (-696.95, -1005.6)]),
              # w15: the stair below the Avenue Benjamin-Constant, up to 9 m over the square with the trees: its outer wall and
              # the one between it and the avenue. Without them the square's paving climbed up to the stair
              ('benjamin-constant-escalier', [(224.5, -517.5), (224.5, -523.3), (229.5, -524.2), (231.0, -523.0), (232.0, -522.3), (233.0, -521.6),
                                              (237.4, -521.6), (238.3, -522.4), (247.1, -522.4),
                                              (248.2, -523.4), (249.4, -524.8), (250.3, -526.0),
                                              # the pavement stands out over the square on brackets (photo of 2023; the laser of 2025 has it as unclassified points
                                              # 9 m over the ground it sees under it): a wall at its outer edge, and w19 on to the house, it ended in a saw tooth
                                              (252.5, -526.5), (255.5, -527.05), (257.5, -527.5), (259.5, -527.9), (262.0, -528.25), (264.0, -528.75),
                                              (267.0, -529.2), (269.0, -529.75), (270.5, -530.45), (272.0, -531.7), (274.0, -533.5), (275.3, -532.8), (277.5, -532.6)]),
              # w16: the two garage ramps in that avenue's sidewalk, 3 m deep at their doors. Without walls the sidewalk beside
              # them sank 1.5 m, and beside the bus stop there was a pit full of ivy
              ('benjamin-constant-rampe-o', [(214.5, -531.2), (220.0, -531.3), (224.0, -531.05), (228.3, -531.05), (228.3, -528.25), (224.0, -528.25),
                                             (220.0, -528.4), (214.5, -528.45)]),
              ('benjamin-constant-rampe-e', [(264.5, -531.7), (261.0, -531.25), (258.0, -530.8), (256.0, -530.55), (254.0, -530.3), (252.5, -529.85),
                                             (248.9, -529.65), (248.85, -532.65), (252.0, -532.75), (254.0, -532.95), (256.0, -533.35), (258.5, -533.8),
                                             (262.0, -534.25), (264.5, -534.75)]),
              ('benjamin-constant-avenue', [(213.0, -526.4), (214.2, -525.7), (216.0, -525.55), (233.4, -525.6), (233.7, -524.7), (243.9, -524.7)]),
              # w17: Pont Bessières, the walls that hold the street and its pavements at both ends
              # (w20: their faces 8.1 m from the middle of the street, laser 2025; they followed the mapped outline of the bridge, 0.75 m further in and 2 m too far south)
              ('bessieres-no', [(142.5, -818.58), (163.15, -796.13)]),
              ('bessieres-ne', [(175.14, -807.17), (173.17, -809.30), (173.85, -810.2), (176.6, -810.3)]),
              ('bessieres-so', [(221.04, -733.29), (224.4, -729.65), (225.15, -730.25)]),
              # w17: Plateforme 10: the stairs west of the museum, the neighbour's garden (the wall under the street and those along the square: yards.json, w30)
              ('p10-escalier-n', [(-760.2, -523.9), (-757.0, -522.5), (-754.7, -520.2), (-752.5, -518.2), (-749.0, -516.0), (-746.5, -514.0), (-745.7, -513.4), (-744.35, -512.15)]),
              ('p10-escalier-s', [(-763.4, -511.5), (-763.4, -517.6), (-745.9, -508.7)]),
              ('p10-voisin', [(-846.5, -502.1), (-845.0, -503.6), (-842.7, -505.3), (-841.2, -509.6), (-840.0, -511.5), (-839.4, -516.0),
                              (-839.0, -520.0), (-838.6, -524.0), (-838.2, -528.0), (-838.0, -530.5)]),
              # w17: Avenue d'Echallens, 7 to 2 m over the Chemin de Boston. Its pavement ran into the wall found by rules
              ('echallens', [(-940.0, -1080.8), (-935.4, -1078.8), (-930.8, -1076.8), (-926.1, -1075.0), (-921.4, -1073.4), (-916.5, -1072.1), (-911.6, -1071.0),
                             (-906.7, -1070.0), (-901.8, -1069.0), (-897.0, -1068.0), (-892.0, -1067.1), (-887.1, -1066.4), (-882.1, -1065.8), (-877.1, -1065.5),
                             (-872.2, -1065.5), (-862.2, -1065.2), (-852.2, -1064.4), (-847.2, -1064.0), (-839.3, -1063.1), (-831.3, -1062.2), (-823.4, -1061.1),
                             (-815.4, -1060.0), (-808.1, -1058.9)]),
              # w17: the terrace of the church at Rue du Valentin, 6 m over the pavement
              ('valentin-terrasse', [(-187.0, -1061.0), (-187.0, -1057.4), (-182.6, -1056.9), (-182.0, -1055.0), (-184.0, -1052.5), (-187.1, -1047.6), (-190.2, -1042.6),
                                     (-193.4, -1037.4), (-196.9, -1032.2), (-198.6, -1029.7)]),   # (w19: along the stair the flight brings its own wall)
              ('rotillon-o', [(49.0, -712.9), (52.0, -712.9), (57.0, -712.5), (62.0, -711.8), (64.9, -710.8), (67.4, -709.4), (70.3, -708.3), (72.9, -707.1), (75.9, -706.2)]),
              ('rotillon-e', [(79.3, -704.6), (81.2, -703.6), (84.0, -702.2), (86.6, -700.9), (88.2, -700.4)]),
              # w17: the garden terrace over the lower end of the Escaliers du Marché, 4 m, and the cathedral's terrace over that
              ('marche-terrasse', [(2.1, -891.7), (3.0, -890.3), (3.9, -888.4), (5.2, -887.1), (6.9, -886.0), (8.6, -884.9), (10.4, -883.9), (12.1, -882.9),
                                   (14.2, -882.0), (16.0, -881.1), (17.5, -880.3), (18.8, -879.6), (19.7, -878.9)]),
              ('cathedrale-ouest', [(18.4, -893.5), (18.6, -889.0), (19.3, -886.5), (19.5, -880.0), (19.7, -878.9)]),
              # w15: Place de la Riponne, the wall behind the terrace's north arm, 3.2 m high; a footway and the passage of the Rue
              # des Deux-Marches go through it (w17: with its parapet, 1.1 m in the 2025 survey)
              ('riponne-haut-o', [(-63.9, -1139.4), (-59.3, -1148.75), (-43.4, -1141.0)]),
              ('riponne-haut-m', [(-39.6, -1139.15), (-19.9, -1129.65)]),
              ('riponne-haut-e', [(-13.6, -1126.2), (-4.1, -1121.9)]),
              # w17: Pont Marc-Dufour: the pavements behind its skew abutments, and the corner of the junction
              ('dufour-no', [(-1201.9, -562.85), (-1205.0, -561.6), (-1208.0, -560.3), (-1210.9, -559.1)]),
              ('dufour-so', [(-1192.4, -544.7), (-1194.1, -546.0), (-1194.6, -547.5), (-1194.1, -548.9), (-1192.6, -550.3), (-1191.5, -551.0)]),
              ('dufour-se', [(-1155.96, -565.97), (-1151.0, -568.1), (-1146.0, -570.2)]),
              # w17: Pont Chauderon, north end: the pavement over the Escaliers de Bel-Air, the terrace east of the pylon
              ('chauderon-no', [(-730.6, -1004.6), (-731.4, -1002.9), (-732.1, -1001.6), (-732.6, -1000.7), (-733.4, -999.6), (-734.2, -998.3), (-733.0, -996.4)]),
              ('chauderon-ne', [(-716.1, -988.1), (-714.2, -988.6), (-712.2, -990.5)]),
              ('chauderon-place-n', [(-693.6, -1012.86), (-692.6, -1011.3), (-690.9, -1010.5), (-689.0, -1010.2), (-687.0, -1009.1),
                                     (-684.0, -1007.9), (-681.0, -1006.6), (-680.2, -1006.2)]),
              # w17: the lane to the garage at the Grand-Chêne, 3 m over the foot of the Escaliers du Grand-Pont
              # w17: Escaliers du Marché: the Rue Pierre-Viret over the café and the covered flight, the open stair on the other side of
              # the passage under it
              # (from inside the house at its corner: the pavement along its front and the café's yard under it are two levels)
              ('viret-n', [(12.46, -918.45), (16.1, -913.95), (17.35, -914.1), (17.75, -911.0), (18.25, -908.5), (18.55, -906.55)]),
              ('viret-s', [(18.94, -904.0), (19.05, -903.0), (19.5, -901.0), (20.1, -899.0), (20.75, -897.0), (21.3, -895.0), (21.6, -893.9)]),
              ('viret-escalier-o', [(24.98, -915.97), (26.04, -917.76), (27.06, -919.48), (27.88, -920.86)]),
              ('viret-escalier-e', [(29.72, -919.06), (29.21, -918.2), (28.19, -916.48), (27.13, -914.69)]),
              # ... the edge of the car park 1012, from the wall beside it to the end of its slope
              ('parking-1012', [(428.9, -605.5), (432.4, -603.4), (435.0, -601.8)]),
              # ... Avenue Jules-Gonin: between the pavement and the stair 86033697 along it; one fell down through the gap in its wall
              ('gonin-escalier', [(-1208.5, -649.6), (-1206.3, -647.5), (-1203.0, -644.3), (-1200.7, -642.2), (-1198.5, -640.2), (-1194.1, -636.1)]),
              ('grand-chene-rampe', [(-258.6, -633.5), (-258.6, -640.0), (-258.3, -644.0), (-257.9, -648.0), (-257.7, -652.0), (-257.7, -655.0)])]
# lines placed exactly on the ground's step (cliffs.py; w15: the spots read off the surface survey)
EXACT = {'cliff', 'chateau-davel', 'flon-metro-coin', 'flon-metro-deck', 'flon-metro-haut', 'flon-metro-aile', 'flon-metro-talus', 'europe-parking', 'europe-terrasse', 'europe-sentier', 'chateau-parapet', 'chateau-esplanade', 'bel-air-cour', 'bel-air-trottoir', 'bel-air-retour', 'chauderon-ramp-s', 'chauderon-ramp-n', 'chauderon-bretelle-s', 'chauderon-bretelle-n',
         'riponne-terrasse-s', 'riponne-terrasse-n', 'riponne-terrasse-e', 'riponne-haut-o', 'riponne-haut-m', 'riponne-haut-e',
         'montbenon-rampe', 'europe-haut', 'europe-haut-n', 'grandes-roches', 'chauderon-est-n', 'chauderon-est-s', 'treyblanc',
         'montbenon-parking-o', 'montbenon-parking-e', 'montbenon-parking-ne', 'riponne-escalier', 'chauderon-place-o', 'chauderon-place-m', 'chauderon-place-n',
         'benjamin-constant-escalier', 'benjamin-constant-avenue', 'benjamin-constant-rampe-o', 'benjamin-constant-rampe-e', 'fraisse-e', 'fraisse-o',
         'bessieres-culee-n', 'bessieres-culee-s', 'bessieres-no', 'bessieres-ne', 'bessieres-so', 'bessieres-se', 'bessieres-dalle', 'bessieres-se-pile', 'bessieres-lift', 'alpes', 'simplon-gare',
         'rotillon-o', 'rotillon-m', 'rotillon-e', 'p10-escalier-n', 'p10-escalier-s', 'p10-voisin', 'echallens', 'valentin-terrasse', 'valentin-devanture', 'valentin-rampe', 'rumine-palier',
         'marche-terrasse', 'cathedrale-ouest', 'dufour-no', 'dufour-so', 'dufour-se', 'chauderon-no', 'chauderon-ne', 'chauderon-culee', 'dapples-culee-n', 'vuachere',
         'marche-cafe', 'viret-n', 'viret-s', 'viret-escalier-o', 'viret-escalier-e', 'viret-terrasse',
         'colombes', 'colombes-nord', 'colombes-sud',
         'dutoit', 'dutoit-n', 'chuv-cour', 'leman-escalier-m', 'leman-escalier-n', 'leman-escalier-s', 'georgette-escalier', 'grand-chene-rampe',
         'parking-1012'}
# Slopes that look like a wall in the DTM but have none: (name, line, reach). Detected walls and those along a street's edge stop there.
NOT_WALLS = [('musee-olympique', [(-18.0, 761.6), (-15.6, 763.6)], 1.3),   # w19: the upper basins of the fountain (src/world/shore/olympic.js)
             ('gonin', flon_sud.BANK, 3.4),   # w19, report 95: a planted bank, no wall
             ('bel-air', [(-290.9, -802.0), (-288.7, -798.7)], 1.0),   # w19: the front of the house over the small yard
             ('colombes', [(16.0, -964.0), (20.6, -954.0), (20.0, -950.5)], 4.5),   # under the covered stairs of the Sentier des Colombes (w19)
             ('escaliers-du-marche', [(-11.0, -882.5), (-8.0, -888.0)], 3.0),   # the paved slope beside the covered stairs
             ('metropole', [(-260.5, -674.1), (-264.0, -679.0), (-269.9, -676.1)], 2.5),    # w19: in the notch of building 973, under the street's deck
             ('leman-escalier', [(1067.9, -186.0), (1070.2, -183.5)], 1.0),    # w19: the foot of the stair 1223205794, the bank's end lay on it
             ('montmeillan', [(376.0, -1486.0), (376.0, -1470.0), (375.3, -1455.0), (371.0, -1438.0)], 3.5),    # w19: a grass bank down to the pavement
             ('menthon', [(217.9, -992.6), (218.0, -983.0)], 1.0),    # w19: the street runs level to the houses
             ('boveresses', [(1035.5, -647.5), (1040.5, -638.0)], 1.5),    # w19: an even slope
             ('enfants', [(629.0, -1296.5), (640.0, -1297.5), (659.2, -1296.0), (687.0, -1294.0), (704.0, -1291.0), (723.0, -1289.5)], 4.0),   # the building pit of 2025 before the children's hospital, filled since
             ('verdeil', [(1083.5, -411.0), (1085.4, -408.2), (1087.2, -405.9)], 1.5),    # w20: a rockery with shrubs beside a garden path (photo 2023), the older survey took its stones for ground
             ('chemin-de-villard', [(-800.6, -595.0), (-802.7, -591.8)], 2.5)]   # the last flight of its stairs: the wall's end pulled it down
# ...and their levels with them. In the 2 m ground the two sides of a narrow lane run into each other: the wall along the lane
# round the terrace's corner (Riponne) got a foot 0.8 m too low, and the path beside it a hollow
FINE = EXACT - {'cliff'}
# The top, where the survey cannot say: it slopes up to the terrace behind that façade; the stair lies on that wall
SPOT_TOP = {'montbenon-parking-o': 484.75, 'montbenon-parking-e': 484.75, 'montbenon-parking-ne': 484.75, 'chauderon-place-m': 491.8}
SPOT_BACK = {'benjamin-constant-escalier': (0.5, 0.9)}   # m behind the face where the top is read: 1.5 m is up on the avenue already
SPOT_FOOT = {'montbenon-parking-o': 464.8, 'montbenon-parking-e': 464.8, 'montbenon-parking-ne': 469.8}   # ...and the lowest foot (a light well beside its west corner is not in the ground)
# Subways that get a headwall and a recess, as the roads do: (way, end) -> level of the way there. Only where the survey shows an
# open way down
FOOT_MOUTHS = {(44860515, 0): 488.68,   # Place Chauderon
               (126785734, 0): 514.93,  # w19: under the Rue du Tunnel, its western mouth
               (1223205797, 0): 485.15, # w19: Vennes, 17 steps up behind it
               (688002505, 0): 393.0,   # the station Jordils
               (5119059, 0): 509.08, (5119059, -1): 510.33}   # w17: the Escaliers du Marché under the Rue Pierre-Viret
SUBWAYS = {44860515, 126785734, 1223205797, 688002505}   # w19: built behind their headwalls (pipeline/subways): open, no recess
# ... with the street over the mouth: its parapet goes on above the headwall
RAILED = {5119059}
PARAPETS = {(23407008, 0),      # (way, end) the same over a street's tunnel: the ramp of the car park under the Avenue Jules-Gonin (w19, report 95)
            (23407008, -1), (24976122, -1), (688002505, 0), (648051268, 0)}      # ...and where a path runs over the mouth, on its very edge
# Walls whose levels no survey shows (built since, a street on a vault, a stair in a cutting): the ground at the foot and at the
# top, m; one number, or one per point of the line above. None: read there. These lines have their low side on the right
LEVELS = {
    # w19: the open stair hangs over the square: what the laser of 2025 has there is the square's ground, not the stair's
    'benjamin-constant-escalier': (None, [494.2, 497.4, 499.3, 499.6, 499.6, 499.6, 501.6, 502.3, 504.8, 504.9, 504.9, 504.9, 504.8, 504.7, 504.65, 504.6, 504.5, 504.4, 504.3, 504.2, 504.1, 504.0, 503.7, 503.6, 503.4]),
    'fraisse-e': ((441.8, 441.6, 441.4, 441.1, 441.0), (444.5, 445.2, 445.8, 446.6, 447.4)),
    'chateau-davel': ((537.35, 537.35, 537.35, 537.3, 537.3, 537.35, 537.4, 537.45), (539.35, 539.35, 539.35, 539.35, 539.35, 539.35, 539.35, 539.4)),
    'flon-metro-coin': (479.25, (490.5, 494.5, 494.5)), 'flon-metro-deck': (479.25, 497.3), 'flon-metro-haut': (479.25, (497.3, 497.3, 497.3, 497.3, 496.2, 496.2)), 'flon-metro-aile': (479.25, 492.4), 'flon-metro-talus': (479.5, (484.6, 485.6, 484.4)),
    'valentin-devanture': (504.85, 511.15), 'valentin-rampe': (504.85, (511.15, 510.36, 509.41, 507.87, 507.87, 506.4)),
    'rumine-palier': ((503.4, 501.2, 501.65, 501.65, 501.65, 501.65), 505.7),
    'europe-parking': (479.6, 493.0),
    'europe-terrasse': ((479.71, 479.73, 479.75, 479.75, 479.76, 479.74, 479.72, 479.77, 479.8, 479.8, 479.83, 479.83, 479.84, 479.84, 479.86, 479.85, 479.86),
                        (487.39, 487.39, 487.15, 487.15, 487.02, 487.0, 486.64, 486.5, 486.33, 486.07, 485.93, 485.67, 485.56, 485.44, 485.1, 485.06, 485.06)),
    'europe-sentier': ((479.94, 480.06, 480.16, 480.24, 480.3, 480.4, 480.45), (484.7, 484.12, 483.68, 483.19, 482.9, 482.69, 482.58)),
    'chateau-parapet': (None, (542.2, 542.2, 542.2, 542.2, 541.6, 541.72)),     # (its top, 1 m over the terrace, goes on beside the ramp)
    'chateau-esplanade': (None, 541.39),     # (one height: median of the terrace along its edge, 541.34 to 541.41; laser 2025, w19)
    'bel-air-trottoir': (488.97, (493.72, 493.68, 493.68, 493.64, 493.62, 493.58)), 'bel-air-retour': (488.97, 493.5),
    'bel-air-cour': (484.4, 487.2),
    'bessieres-culee-n': (505.6, 515.70), 'bessieres-culee-s': (505.6, 515.60),
    'bessieres-no': (None, (514.55, 515.75)), 'bessieres-ne': (None, 515.7), 'bessieres-so': (None, 515.6), 'bessieres-se': ((494.4, 492.4, 492.4), 515.5), 'bessieres-dalle': (514.9, 515.5), 'bessieres-se-pile': ((495.8, 494.6), 515.5), 'bessieres-lift': ((496.5, 496.5, 496.5, 496.5, 496.6, 497.1, 497.9), 515.42),
    'dufour-no': ((448.4, 450.7, 451.4, 452.2), (453.75, 453.7, 453.5, 453.3)), 'dufour-so': (None, (453.35, 453.9)), 'dufour-se': ((452.0, 453.8, 455.7), (456.65, 457.35, 457.35)),
    'chauderon-no': (486.2, 491.3), 'chauderon-ne': (478.3, 491.4), 'chauderon-culee': (None, 491.36), 'dapples-culee-n': (416.35, 422.35),
    'place-de-la-louve': (480.2, None),     # (its foot from the laser of 2025: read off the 2 m grid it went whenever a bake had filled the lane before it, w19)
    'vuachere': (371.8, None),
    'marche-cafe': ((508.0, 507.9, 507.75, 507.85, 508.15, 508.45, 508.8), (509.5, 509.45, 509.4, 509.4, 509.4, 509.4, 509.4)),
    'viret-n': ((509.5, 509.5, 509.5, 509.5, 509.4, 509.1), (513.35, 513.3, 513.2, 513.15, 513.1, 513.05)),
    'viret-s': ((509.05, 509.45, 510.27, 510.95, 511.6, 512.3, 512.67), (513.05, 513.0, 512.95, 512.92, 512.9, 512.85, 512.85)),
    'viret-terrasse': ((513.6, 513.55, 513.5, 513.45, 513.4, 513.35, 513.3, 513.2, 513.15, 513.15, 513.15, 513.12, 513.1), 515.67),
    'viret-escalier-o': ((509.95, 511.35, 512.45, 513.3), (513.2, 513.32, 513.42, 513.5)),
    'viret-escalier-e': ((512.95, 512.45, 511.35, 509.95), (513.48, 513.4, 513.22, 513.15)),
    'colombes': (COLOMBES['foot'], tuple(COLOMBES['top'])), 'colombes-nord': (COLOMBES['foot'], (521.0, 521.0, 520.95, 520.85)), 'colombes-sud': (None, None),
    'simplon-gare': (None, 447.2),     # (a ledge half way up behind it, where one cannot see it)
    'rotillon-m': (None, 490.85),      # up to the underside of the deck
    'dutoit-n': ((486.0, 485.85, 485.8), (492.4, 492.1, 492.0)),
    'dutoit': ((485.8, 485.75, 485.1, 484.35, 483.75, 483.0, 482.9, 482.9), 491.75),   # (under two decks)
    'chuv-cour': ((584.1,) * 15 + (584.2, 584.45, 585.0, 585.8, 586.5),
                  (587.0, 587.0, 586.95, 587.2, 587.5, 587.9, 588.2, 588.4, 588.4, 588.2, 588.1, 588.0, 587.9, 587.8, 587.6, 587.6, 587.5, 587.5, 587.6, 587.6)),
    'leman-escalier-m': ((488.25, 488.5, 489.3, 489.9), (492.3, 492.0, 491.2, 490.6)),
    'leman-escalier-n': ((492.2, 491.8, 491.1, 490.5, 490.4), (493.0, 493.3, 493.6, 493.3, 493.2)),
    'leman-escalier-s': ((488.0, 487.95, 487.9, 487.9, 487.9, 487.9, 487.9), (488.4, 488.7, 489.2, 489.7, 490.0, 490.2, 489.9)),
    'georgette-escalier': ((478.6, 478.6, 478.7, 478.8, 479.5, 480.6, 481.0, 481.75), (482.7, 482.7, 482.7, 482.6, 482.5, 482.4, 482.3, 482.2)),
    'grand-chene-rampe': ((495.6, 493.1, 492.9, 492.6, 492.4, 491.0), (496.9, 496.5, 496.0, 495.4, 494.8, 494.4)),
    'parking-1012': (504.4, (508.7, 508.6, 507.6)),
    'gonin-escalier': ((467.3, 466.1, 465.0, 463.9, 463.3, 461.2), (468.3, 468.2, 468.2, 468.2, 468.2, 468.2)),
    'p10-escalier-n': ((455.0, 453.7, 452.4, 451.3, 449.7, 448.5, 448.1, 447.4), (455.0, 454.75, 454.8, 454.7, 454.6, 454.5, 454.5, 454.4)),
    'p10-escalier-s': ((447.6, 447.5, 447.1), (455.2, 455.0, 447.6)),
    'p10-voisin': ((447.0, 447.0, 446.9, 447.1, 447.9, 449.4, 450.9, 452.3, 453.8, 454.8), (453.1, 453.2, 453.3, 453.6, 453.7, 454.1, 454.4, 454.7, 455.1, 455.3)),
}
for _w in ESCALIERS['retaining']:
    EXACT.add(_w['id']); FINE.add(_w['id']); LEVELS[_w['id']] = (tuple(q[2] for q in _w['p']), tuple(q[3] for q in _w['p']))
import west  # noqa: E402  (walls of the west, placed by hand on the laser of 2025)
west.join(SPOTS, EXACT, FINE, LEVELS, MOVED)
import southwest  # noqa: E402  (the same in the south-west, followed on the laser points)
southwest.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS, MOVED)
import north  # noqa: E402  (the same north of the Riponne, with two passages that are tunnels)
north.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS, MOVED)
import viret  # noqa: E402  (the wall along the Rue Pierre-Viret)
viret.join(SPOT_DROPS, EXACT, FINE, LEVELS, MOVED)
import cathedrale  # noqa: E402  (the terrace of the cathedral with its parapet, the court beside it)
cathedrale.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS, MOVED)
import northwest  # noqa: E402  (north-west of Chauderon: the faces of 35 walls, measured)
northwest.join(SPOTS, EXACT, FINE, LEVELS, MOVED)
import montolivet  # noqa: E402  (the Chemin de Montolivet under the railway)
montolivet.join(SPOTS, EXACT, FINE, LEVELS)
import vaults  # noqa: E402  (the mouths of the Tunnel de la Barre and of the Avenue William-Fraisse)
vaults.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS, MOVED)
ABUTMENT = 0.3      # m: least drop under a deck's end that gets one
ABUTMENT_GAP = 1.6  # m between the ends of two of them, side by side: closed
# (w19) walls with the m2 below their foot: they end in the air. Every other wall reaches down to the ground before it (src/world/walls/index.js skirts)
OPEN_BELOW = {'bessieres-culee-n', 'bessieres-culee-s', 'bessieres-dalle', 'm2-delices'}
ROOM_BELOW = {'bessieres-dalle', 'bessieres-culee-n', 'bessieres-culee-s'}      # ... and there is a room or a tunnel behind: the ground layer draws no face under them either (it hung with its ivy in the mouths of the m2, in the piers)
UNDER = {'bessieres-culee-n', 'bessieres-culee-s', 'chauderon-culee', 'dapples-culee-n'}   # abutments placed by hand; the others join them:


def abutments():
    """w17: the wall under each end of a bridge, across its width and right up to the deck. The ground is cut along it, so the street
    is level up to the joint (it ran down to the valley over the last two metres, one saw a ditch or a hole before the deck)."""
    from joints import SUNK, at, ends
    sys.path.insert(0, str(ROOT / 'pipeline/shore'))
    from basins import basins
    pools, made = [b.buffer(1) for b in basins()], []
    for e in ends():
        if any(b.contains(Point(e['x'], e['z'])) for b in pools):      # its steps go on under the bridge
            continue
        U = np.arange(e['l'], e['r'] + 0.01, max(0.5, (e['r'] - e['l']) / 8))
        if any(LineString(g).distance(Point(e['x'], e['z'])) < 1.0 for n, g in SPOTS if n in UNDER):
            continue
        out = np.array([[float(hgt_orig(*at(e, d, u))) for u in U] for d in (1.0, 1.8, 2.6)]) - e['y']
        if np.median(np.abs(out)) > 0.7:             # nobody gets on here: it ends at a house, over a slope
            continue
        name = f"culee-{e['id'].split('/')[1]}{'a' if e['end'] == 0 else 'z'}"
        # w20: the deck lies on the ground up to its joint: a step of SUNK where it begins, the abutment at the joint
        back, y, top = e['solid'], e['yj'], e['yj'] - (SUNK if e['solid'] else 0.04)
        if back:
            made.append((name, [at(e, -0.08, u) for u in U], tuple([e['y'] - SUNK] * len(U)), e['y'] - 0.04))
            name += '-fuge'
        reach = [d for d in (0.7, 1.5, 2.5) if d < e['span'] / 2] or [e['span'] / 2]
        foot = np.array([[float(hgt_orig(*at(e, -back - d, u))) for u in U] for d in reach]).min(0)
        far = [d for d in (3.5, 4.5) if d < e['span'] / 2]
        if far:                                      # (a street under the bridge that is lower than that survey has it)
            foot = np.minimum(foot, np.array([[float(hgt(*at(e, -back - d, u))) for u in U] for d in far]).min(0))
        if y - foot.min() < ABUTMENT or foot.min() < LAKE + 0.3:
            continue
        # from the left edge to the right one, seen from the deck: its low side (on the right) is under the deck
        made.append((name, [at(e, -back - 0.08, u) for u in U], tuple(np.minimum(foot, y - ABUTMENT).tolist()), top))
    # w19: two bridges side by side (a street and its pavement): one wall, or the ground ran down through the gap between them
    for k, (name, line, foot, top) in enumerate(made):
        for _, other, low, _ in made:
            if other is not line and 0.3 < math.dist(line[-1], other[0]) < ABUTMENT_GAP:
                made[k] = (name, line + [other[0]], foot + (max(foot[-1], low[0]),), top)
    return made


for _n, _g, _foot, _top in abutments():
    SPOTS.append((_n, _g)); EXACT.add(_n); FINE.add(_n); UNDER.add(_n)
    LEVELS[_n] = (_foot, _top)
_spot_drop_lines = [(LineString(g), 4.5 if n in EXACT else 1.2) for n, g in SPOT_DROPS + SPOTS]  # an edge wall this close would double it
# w11 (flon-w11-03): guard parapets round open stairwells (centre, radius just outside the shaft's rim).
# 'nt': terrain stage 12 leaves them alone (the shaft is the terrain agent's), no backfill cap; the
# stair's own ways cut the entrance gap
import theatre  # noqa: E402  (walls round the parks along the Avenue du Théâtre)
theatre.join(SPOTS, EXACT, FINE, LEVELS, MOVED)
import corners as corner_walls  # noqa: E402  (Rue du Maupas, Place Chauderon, Parc de Mon-Repos; `corners` is a function here)
corner_walls.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS, MOVED)
import mapped as mapped_walls  # noqa: E402  (mapped retaining walls no rule had drawn, measured)
mapped_walls.join(SPOTS, EXACT, FINE, LEVELS)
import east as east_walls  # noqa: E402  (old town and north-east, traced on the laser of 2025)
east_walls.join(SPOTS, EXACT, FINE, LEVELS, MOVED)
import southeast  # noqa: E402  (walls from the Avenue d'Ouchy to the Vuachère that stood off their step, measured)
southeast.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS)
import ouchy  # noqa: E402  (the arch of the Avenue d'Ouchy under the railway)
ouchy.join(SPOTS, EXACT, FINE, LEVELS)
import railings  # noqa: E402  (railings on walls, measured on the laser of 2025)
import crests  # noqa: E402  (their edges: a parapet of stone, how high, or a railing; the same laser)
import yards  # noqa: E402  (terraces, yards and beds behind a pavement that no map had, on the laser of 2025)
yards.join(SPOTS, EXACT, FINE, LEVELS)
HERO |= yards.MODEL
MOVED |= yards.MOVED
import gaps  # noqa: E402  (pieces missing between two walls, measured on the laser of 2025)
import welds
import grancy  # noqa: E402  (the m2's embankment, the Terrasse Alfred-Stucky, the shops at the Boulevard de Grancy 4)
grancy.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS)
BEHIND_FRONT |= grancy.BEHIND_FRONT | corner_walls.HIDDEN | yards.HIDDEN
import simplon  # noqa: E402  (the railway along the Rue du Simplon, on the laser of 2025)
simplon.join(SPOTS, EXACT, FINE, LEVELS)
gardens.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS)
flon_sud.join(SPOTS, SPOT_DROPS, EXACT, FINE, LEVELS)
SPOT_RINGS = [('chariot-stairwell', (-389.0, -771.0), 7.0)]


def spot_walls():
    walls = []
    for name, g in SPOTS:
        pts, keep = northwest.beside_ends(name, densify(g, DS), SPOTS)
        P, N = np.asarray(pts), normals(pts)
        at, o = (survey, 1.5) if name in FINE else (hgt, 2.5)
        r = at(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o)
        l = at(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o)
        s = 1 if name in LEVELS or np.median(l - r) >= 0 else -1
        ok = [k and (name in EXACT or not blocked(x, z, None, n[1], -n[0])) for (x, z), n, k in zip(pts, N, keep)]
        for wall in runs_from(zip(P[:, 0], P[:, 1], ok), 'osm', s, min_run=1.0 if name in EXACT else None,      # (placed by hand: as short as it is)
                              **({'u': 1} if name in UNDER else {'h': 1} if name in HERO else {'nt': 1} if name in north.FREE | gardens.FREE | flon_sud.FREE | corner_walls.FREE else {})):
            wall['id'] = name
            if name in BEHIND_FRONT:
                wall['g'] = 1
            walls.append(wall)
    # slopes-w10-04: the open M2 cutting north of Chemin des Delices, footway 84237728 / 1210773781 up to
    # 3 m above the track (stage 10b): a parapet wall on the footway's edge, 2 m off the track centreline.
    # No way gap test: the footway runs along it by design.
    for name, g in SPOT_DROPS:
        pts = densify(g, DS)
        P, N = np.asarray(pts), normals(pts)
        at, o = (survey, 1.5) if name in FINE else (hgt, 2.5)
        r = at(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o)
        l = at(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o)
        s = 1 if name in LEVELS or np.median(l - r) >= 0 else -1
        for wall in runs_from(zip(P[:, 0], P[:, 1], [True] * len(pts)), 'drop', s, min_run=1.0 if name in EXACT else None):      # (as above: the wall under a landing is 2 m long)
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
        near_ways = [w for w in ways if len(w['pts']) > 1 and LineString(w['pts']).distance(Point(cx, cz)) < r + 3]
        ok = [not any(L.distance(Point(x, z)) < h + 0.8 for L, h in zip(down, hwd)) and
              not any(fps[i].contains(Point(x, z)) for i in fp_tree.query(Point(x, z))) and
              not any(LineString(w['pts']).distance(Point(x, z)) < w['hw'] + 0.3 for w in near_ways)
              for x, z in pts]
        for wall in runs_from(zip(P[:, 0], P[:, 1], ok), 'drop', s, min_run=2.5, nt=1):
            wall['id'] = name
            walls.append(wall)
    return walls


EDGE_IN = 1.2        # m: a mapped wall at most this far inside a surveyed street's edge stands at that edge


def beside_street(pts):
    """w18: maps are a metre off, the kerb is measured: a mapped wall on a street's edge, or a little inside it, stands just outside."""
    P, move = np.asarray(pts, float), np.zeros((len(pts), 2))
    for k, (x, z) in enumerate(P):
        p, most = Point(x, z), 0.0
        for i in surf_tree.query(p):
            w = _ground_ways[i]
            if w['sec'] is None:
                continue
            g = gap_to(w, surf_lines[i], p)
            if -EDGE_IN < g < STREET_CLEAR + 0.05 and STREET_CLEAR + 0.1 - g > most:
                s, t = w['sec'].locate(x, z)
                (x0, z0), (x1, z1) = w['sec'].point(s, 0.0), w['sec'].point(s, math.copysign(1.0, t))
                most = STREET_CLEAR + 0.1 - g
                move[k] = (x1 - x0) * most, (z1 - z0) * most
    if not move.any():
        return pts
    # the farthest move within 3 m, eased in: the wall stays a smooth line, and clear of the street
    size = np.hypot(*move.T)
    wide = np.array([move[max(0, k - 3):k + 4][size[max(0, k - 3):k + 4].argmax()] for k in range(len(P))])
    soft = np.column_stack([np.convolve(np.pad(wide[:, c], 3, 'edge'), np.ones(7) / 7, 'valid') for c in (0, 1)])
    return [(float(x), float(z)) for x, z in P + np.where((np.hypot(*soft.T) < size)[:, None], move, soft)]


def osm_walls():
    walls = []
    for e in json.load(open(ROOT / 'data-raw/osm/osm.json'))['elements']:
        t = e.get('tags', {})
        held = t.get('barrier') == 'retaining_wall' or t.get('wall') == 'retaining_wall'
        if e['type'] != 'way' or not (held or t.get('barrier') in ('wall', 'city_wall')) or e['id'] in MOVED:
            continue
        g = []
        for p in e.get('geometry', []):
            x, n = TR.transform(p['lon'], p['lat'])
            g.append((x - 2538250, 1151750 - n))
        if len(g) < 2 or not any(abs(x) <= 1245 and abs(z) <= 1495 for x, z in g):
            continue
        walls += stepping(densify(g, DS), e['id'])
        if not held:
            continue
        pts = beside_street(densify(g, DS))
        P, N = np.asarray(pts), normals(pts)
        r = hgt(P[:, 0] + N[:, 0] * 2.5, P[:, 1] + N[:, 1] * 2.5)
        l = hgt(P[:, 0] - N[:, 0] * 2.5, P[:, 1] - N[:, 1] * 2.5)
        s = 1 if np.median(l - r) >= 0 else -1  # OSM convention: low side on the right
        tall = close_gaps([abs(a - b) > 0.6 for a, b in zip(l, r)])
        ok = [t and not blocked(x, z, None, n[1], -n[0], mapped=True) and abs(x) <= 1245 and abs(z) <= 1495 for t, (x, z), n in zip(tall, pts, N)]
        for wall in runs_from(zip(P[:, 0], P[:, 1], ok), 'osm', s):
            wall['id'] = e['id']
            walls.append(wall)
    return walls


PLAIN_STEP = 1.0     # m
TERRACE = 1.2, 2.4   # m behind a parapet: as high at both, it is a terrace


def stepping(pts, i):
    """(w19) A wall mapped as a plain `wall` holds up the ground too where the survey steps along it: beside the stairs down to the forecourt
    of Portes Saint-François there was none. Its stretches of at least 3 m with a step, on the step."""
    if len(pts) < 3:
        return []
    P, N = np.asarray(pts, float), normals(pts)
    X, Z, g, _ = survey_step(pts, N, 0, 2.0)
    rise = np.nan_to_num(g[:, 2:] - g[:, :-2])                                # against N: up on the left
    s = -1 if np.median(rise[np.arange(len(P)), np.abs(rise).argmax(1)]) > 0 else 1
    k = (rise * -s).argmax(1)
    o = ndimage.uniform_filter1d(ndimage.median_filter(X.shape[1] // 2 * -0.5 + 0.5 * (k + 1), 5, mode='nearest'), 3, mode='nearest')
    Q, n = P + N * o[:, None], N * s
    for j, q in enumerate(Q):                                                 # beside a stair: at its edge
        aside = np.array(beside_edges(tuple(q)))
        if np.hypot(*(aside - q)) <= OFF_MOST:
            Q[j] = aside
    ok = [r > PLAIN_STEP and not stands_in(Point(q), m, None) for r, q, m in zip((rise * -s).max(1), Q, n)]
    return [dict(r, id=i) for r in runs_from(zip(Q[:, 0], Q[:, 1], close_gaps(ok, 2)), 'osm', s, 3.0)]


# w15: the ground's own steps (cliffs.py): the walls no map has, at their true place. They take over from the way-edge
# banks and drops beside them, which stand at a fixed distance from the way, up to 3 m off the real wall.
CLIFF_MIN = 2.0      # m: least step
CLIFF_SHARP = 0.7    # least share of the rise within 2.6 m either side that lies within 1.3 m (a slope: 0.5, a wall: 0.8-1)
CLIFF_FACE, SHEER = 4.5, 2.4   # m: ...or this much lies there and the half-metre survey rises that much within a metre: the 2 m grid
                     # spreads a tall face over three vertices, so that it looks like a slope (w18)
CLIFF_NEAR = 45.0    # m: at most this far from a way (further back nobody comes near it)
CLIFF_WAY = 0.5      # m: room to a way's edge (the ground steps there anyway: no robot band)
CLIFF_MOVE = 2.2     # m: at most this far a wall moves off its step to leave the ways above and below their width
CLIFF_PINCH = 1.0    # m: where they leave no room between them, both together lose at most this much of it
CLIFF_SQUARE = 2.5   # m: least step inside a square's outline (its paving stops there, fit_areas.mjs)
DECK_THICK = 0.55    # m: a wall under a bridge's end stops this far below its deck
CLIFF_FP = 1.2       # m: room to a building it runs along
CLIFF_JOIN = 3.6     # m: a mapped wall this close is the same wall; loose ends this close are joined
FACE_TAKES = 2.2     # m: how far a measured face moved at most from the wall it replaces (southeast.py)
CLIFF_TAKES = 4.5    # m: way-edge walls this close to a cliff wall go
CORNER, CORNER_TOUCH = 8.5, 0.7  # m: a headwall's corner is joined to a wall end this close; a wall this close touches it
WING_ALONG = 4.0     # m: ...and a tunnel's wing wall where one runs beside it for more than this
_path_ways = [w for w in ways if w['ground'] and not w['w'].get('area')]  # an area's outline is no path
_all_lines = [LineString(w['pts']) for w in _path_ways]


def way_gap(i, p):
    return gap_to(_path_ways[i], _all_lines[i], p)


_all_tree = STRtree(_all_lines)
_areas = [Polygon(w['pts']).buffer(-1.0) for w in ways if w['ground'] and w['w'].get('area') and len(w['pts']) >= 4]
_area_tree = STRtree(_areas)


def decks_at(x, z):
    """Levels of the bridge decks over (or beside, up to 1 m) the point."""
    p = Point(x, z)
    return [float(_decks_y[i][1][int(np.argmin(np.hypot(*(_decks_y[i][0] - (x, z)).T)))]) for i in _bridge_tree.query(p) if _bridges[i].contains(p)]


def deck_level(x, z, above=-math.inf):
    """Level of the lowest bridge deck over (x, z) that is not below `above` (the high ground of a step), or None."""
    return min((y for y in decks_at(x, z) if y > above), default=None)


def over_bridge(x, z, q):
    """Is there a bridge deck over (x, z), level with the way's nearest point q?"""
    y = deck_level(x, z)
    return y is not None and abs(float(hgt(q.x, q.y)) - y) < 1.0


def beside_ways(x, z, n, hi, lo):
    """How far (m, + = towards the low side, along n) a wall on the step at (x, z) has to move to leave the ways that run
    along it their width: the ones above it stay on its high side, the ones below on its low side. None: no room, or a
    way crosses the step here (not over a bridge)."""
    p, least, most = Point(x, z), -math.inf, math.inf
    for i in _all_tree.query(p.buffer(12.0)):
        L, g = _all_lines[i], way_gap(i, p)
        if g >= CLIFF_WAY:
            continue
        hw = L.distance(p) - g
        s = L.project(p)
        q, a, b = L.interpolate(s), L.interpolate(max(s - 1.0, 0)), L.interpolate(min(s + 1.0, L.length))
        ex, ez = b.x - a.x, b.y - a.y
        above = float(hgt(q.x, q.y)) > (hi + lo) / 2
        if abs(ex * n[0] + ez * n[1]) > 0.6 * math.hypot(ex, ez):
            if above and over_bridge(x, z, q):
                continue  # it goes on over a bridge: this is the abutment under it
            return None
        off = (q.x - x) * n[0] + (q.y - z) * n[1]
        if above:
            least = max(least, off + hw + 0.3)
        else:
            most = min(most, off - hw - 0.05)
    if least > most:
        move = (least + most) / 2 if least - most <= CLIFF_PINCH else None
    else:
        move = min(max(0.0, least), most)
    return move if move is not None and abs(move) <= CLIFF_MOVE else None


def cliff_blocked(x, z, tx, tz, room=CLIFF_WAY, rise=0.0):
    """blocked() for a wall on a step the ground already has: only what it would really stand in. room None: the ways
    are looked at elsewhere (beside_ways)."""
    p = Point(x, z)
    if room is not None and any(way_gap(i, p) < room for i in _all_tree.query(p.buffer(12.0))):
        return True
    if rise < CLIFF_SQUARE and any(_areas[i].contains(p) for i in _area_tree.query(p)):
        return True
    for i in fp_tree.query(p.buffer(CLIFF_FP)):
        g = fps[i]
        if g.contains(p):
            return True
        ring = (max(g.geoms, key=lambda q: q.area) if g.geom_type == 'MultiPolygon' else g).exterior
        if ring.distance(p) < CLIFF_FP:
            sp = ring.project(p)
            a, b = ring.interpolate(max(sp - 0.4, 0)), ring.interpolate(min(sp + 0.4, ring.length))
            ex, ez = b.x - a.x, b.y - a.y
            if abs(ex * tx + ez * tz) / (math.hypot(ex, ez) or 1) > 0.5:
                return True
    # a deck part way up the step that goes on behind it: a cutting, no abutment (one that only ends there is no obstacle)
    nx, nz = -tz, tx  # the low side: cliff lines are given with (tx, tz) = (nz, -nx)
    hi, lo = float(hgt(x - nx * 2.6, z - nz * 2.6)), float(hgt(x + nx * 2.6, z + nz * 2.6))
    if any(lo + 0.5 < y < hi - 0.3 for y in decks_at(x, z)) and any(lo + 0.5 < y < hi - 0.3 for y in decks_at(x - nx * 1.8, z - nz * 1.8)):
        return True
    return float(hgt(x, z)) <= LAKE + 0.3 or at_quay(x, z) or on_metro(x, z) is not None


def behind_facade(line, N):
    """w15: a building without a footprint (an open car park such as Montbenon 1038, the shops under the Place de
    l'Europe) whose façade is the cliff: the ground's step belongs right behind that façade, and no wall is drawn.
    Per point: its place there, or None."""
    out = [None] * len(line)
    if _fac_tree is None:
        return out
    for k, ((x, z), n) in enumerate(zip(line, N)):
        p, best = Point(x, z), None
        if any(fps[i].distance(p) < CLIFF_FP for i in fp_tree.query(p.buffer(CLIFF_FP))):
            continue
        top = None
        for i in _fac_tree.query(p.buffer(2.6)):
            g = _fac[i]
            d = g.distance(p)
            (ax, az), (bx, bz) = g.coords[0], g.coords[-1]
            L = math.hypot(bx - ax, bz - az)
            if d > 2.6 or L < 0.5 or abs((bx - ax) * n[0] + (bz - az) * n[1]) / L > 0.35:
                continue  # too far, or not along the step
            top = float(hgt(x - n[0] * 2.3, z - n[1] * 2.3)) if top is None else top
            if _fac_top[i] < top - 1.0:
                continue  # it ends below the high ground
            if best is None or d < best[0]:
                best = (d, g)
        if best is not None:
            q = best[1].interpolate(best[1].project(p))
            q = (q.x - n[0] * 0.3, q.y - n[1] * 0.3)
            if not any(way_gap(i, Point(q)) < 0.1 for i in _all_tree.query(Point(q).buffer(12.0))):
                out[k] = q
    return out


def off_ways(pts, before):
    """Straightening may push a wall into a way it stood clear of: those points go back to where they were."""
    was, out = LineString(before), []
    for x, z in pts:
        p = Point(x, z)
        for i in _all_tree.query(p.buffer(12.0)):
            d = way_gap(i, p)
            if d < -0.05:
                q = was.interpolate(was.project(p))
                if way_gap(i, q) > d:
                    p = q
        out.append((p.x, p.y))
    return out


def clear_runs(pts):
    """The pieces of a finished cliff wall that stand in no way and leave the trains their room."""
    ok = []
    for (x, z), n in zip(pts, normals(pts)):
        p = Point(x, z)
        near = [(i, way_gap(i, p)) for i in _all_tree.query(p.buffer(12.0))]
        ok.append(all(on_metro(x, z, float(hgt(x + n[0] * o, z + n[1] * o))) is None for o in (-2.6, 0.0, 2.6)) and
                  not any(d < -0.55 and not over_bridge(x, z, _all_lines[i].interpolate(_all_lines[i].project(p))) for i, d in near))
    return [r['pts'] for r in runs_from([(x, z, o) for (x, z), o in zip(pts, ok)], 'osm', 1, 3.0)]


def surveyed_parapet(pts, N):
    """Per point of a wall: does the 2025 surface survey show a parapet on it, a crest 0.5-1.7 m over the level ground behind, above a
    drop of 2.5 m and beside a way? (A hedge there reads the same: also something that keeps one from riding over the edge.)"""
    P = np.asarray(pts, float)
    at = lambda f, o: f(P[:, 0][:, None] + N[:, 0][:, None] * np.asarray(o), P[:, 1][:, None] + N[:, 1][:, None] * np.asarray(o))  # + = low side
    behind = at(surface, [-1.5, -2.0, -2.5, -3.0])
    back = np.median(behind, 1)
    h = at(surface, np.arange(-0.9, 0.91, 0.3)).max(1) - back
    ok = (h > 0.5) & (h < 1.7) & (np.ptp(behind, 1) < 0.4) & (back - at(hgt, [2.6])[:, 0] > 2.5)
    out = []
    for (x, z), n, o in zip(P, N, ok):
        q = Point(x - n[0] * 2, z - n[1] * 2)
        out.append(bool(o) and any(way_gap(i, q) < 2.0 for i in _all_tree.query(q.buffer(14.0))))
    return out


def cliff_walls(others, drops):
    """others: walls that stay as they are; drops: way-edge drops (a cliff wall that replaces one gets its parapet)."""
    import cliffs
    near = STRtree([LineString(o['pts']) for o in others if len(o['pts']) > 1])
    guard = STRtree([LineString(o['pts']) for o in drops if len(o['pts']) > 1])
    out, ground = [], []
    for line in cliffs.trace(np.asarray(H, float), META['x0'], META['z0'], META['res']):
        N = normals(line)  # towards the low side
        at = lambda o: hgt(line[:, 0] + N[:, 0] * o, line[:, 1] + N[:, 1] * o)
        rise = at(-2.6) - at(2.6)
        mid = at(-1.3) - at(1.3)
        step = (rise > CLIFF_MIN) & ((mid > CLIFF_SHARP * rise) | (mid > CLIFF_FACE) & (survey_step(line, N)[3] > SHEER))
        step &= ~np.any([(line[:, 0] >= x0) & (line[:, 0] <= x1) & (line[:, 1] >= z0) & (line[:, 1] <= z1) for x0, z0, x1, z1 in STREET_SKIP], axis=0)
        if not step.any():
            continue
        # a wall goes on where only its profile is unclear for a few metres (a bush, a second step behind it)
        sure = close_gaps(step.tolist(), 12)
        want = [a or (b and r > CLIFF_MIN) for a, b, r in zip(close_gaps(step.tolist(), 2), sure, rise)]
        # right behind a façade
        fac = behind_facade(line, N)
        hid = close_gaps([s and f is not None for s, f in zip(want, fac)], 3)
        for r in runs_from([(k, 0, h) for k, h in enumerate(hid)], 'osm', 1):
            q = [fac[k] for k, _ in r['pts'] if fac[k] is not None]
            ground.append(dict(r, pts=q, id='cliff', g=1))
        # moved clear of the ways that run along it (the same way for a few metres, so it stays a straight line)
        hi, lo = at(-2.6), at(2.6)
        room = [beside_ways(x, z, n, h, l) if s and not c else None for (x, z), n, h, l, s, c in zip(line, N, hi, lo, want, hid)]
        move = np.array([0.0 if m is None else m for m in room])
        if move.any():
            w = np.array([move[max(0, k - 3):k + 4][np.argmax(np.abs(move[max(0, k - 3):k + 4]))] for k in range(len(move))])
            w = np.convolve(np.pad(w, 3, 'edge'), np.ones(7) / 7, 'valid')
            move = np.where([m is None for m in room], 0.0, w)
        path = line + N * move[:, None]
        ok = []
        for (x, z), (px, pz), n, s, m, r, c in zip(line, path, N, want, room, rise, hid):
            p = Point(x, z)
            ok.append(bool(s and not c and m is not None and abs(x) < 1244 and abs(z) < 1494
                           and near.query_nearest(p, return_distance=True)[1][0] > CLIFF_JOIN
                           and _all_tree.query_nearest(p, return_distance=True)[1][0] < CLIFF_NEAR
                           and not cliff_blocked(px, pz, n[1], -n[0], None, r)))
        # nor does it stop for up to 5 m where a wide road only touches it
        for k in [k for k in range(3, len(ok) - 3) if ok[k - 1] and not ok[k]]:
            j = next((j for j in range(k, min(k + 6, len(ok))) if ok[j]), None)
            if j is not None and all(sure[k:j]) and not any(cliff_blocked(path[m][0], path[m][1], N[m][1], -N[m][0], 0.0) for m in range(k, j)):
                ok[k:j] = [True] * (j - k)
        for r in runs_from(zip(path[:, 0], path[:, 1], ok), 'osm', 1, id='cliff'):
            q = cliffs.straighten(r['pts'])
            r['pts'] = off_ways(densify([(float(x), float(z)) for x, z in q], DS), r['pts'])
            out.append(r)
    # loose ends beside another wall (or its other half across a corner) are joined to it
    ends = [(k, e) for k in range(len(out)) for e in (0, -1)]
    lines = [LineString(w['pts']) for w in others if len(w['pts']) > 1]
    tree = STRtree(lines)
    for k, e in ends:
        p = Point(out[k]['pts'][e])
        i, d = tree.query_nearest(p, return_distance=True)
        if len(d) and 0.05 < d[0] <= CLIFF_JOIN + 1.0:
            q = lines[i[0]].interpolate(lines[i[0]].project(p))
            add = densify([(p.x, p.y), (q.x, q.y)], DS)[1:]
            if not any(min(way_gap(j, Point(v)) for v in (p, q, LineString([p, q]).centroid)) < 0.2 for j in _all_tree.query(p.buffer(14.0))):
                out[k]['pts'] = out[k]['pts'] + add if e else add[::-1] + out[k]['pts']
    out = [dict(w, pts=q) for w in out for q in clear_runs(w['pts'])]
    # the parapet of the drop walls it replaces
    res = []
    for w in out:
        N = normals(w['pts'])
        par = []
        for (x, z), n, seen in zip(w['pts'], N, surveyed_parapet(w['pts'], N)):
            q = Point(x - n[0] * 1.2, z - n[1] * 1.2)
            par.append(seen or (len(drops) > 0 and guard.query_nearest(q, return_distance=True)[1][0] < CLIFF_TAKES - 1.2))
        par = close_gaps(par, 5)
        par = [not v for v in close_gaps([not v for v in par], 5)]  # no parapet stumps
        for e in (1, -1):
            v = par[::e]
            c = next((n for n, q in enumerate(v) if q != v[0]), len(v))
            if c <= 5 and c < len(v):
                v[:c] = [v[c]] * c
                par = v[::e]
        k = 0
        while k < len(par):
            j = k
            while j < len(par) and par[j] == par[k]:
                j += 1
            pts = w['pts'][max(0, k - (1 if k else 0)):j]  # pieces share their joint
            if len(pts) > 1:
                res.append(dict(w, k='drop' if par[k] else 'osm', pts=pts, w=low_kind(pts)))
            k = j
    return res + ground


# w18: the walls beside the streets. Kerbs and pavements are measured, so the wall behind them is looked for where it can only be, in
# the half-metre survey itself: a step of STREET_STEP within a metre, at most STREET_REACH behind the back of the pavement. The rules
# for all other ways had to stay 2 m clear of a street's guessed edge, and 45 % of these steps had no wall.
STREET_STEP = 1.1    # m
STREET_REACH = 3.0   # m
STREET_FP = 0.9      # m: a step this close to a house is the house
TAPER = 4            # m
BUILT = 9            # m: a step shorter than this that is hidden in the later survey, between two stretches that are there, is there too
YIELD = 0.8          # m: at most this much of a path on the other side of a step lies under the wall on it: the path moves (street.off_walls)
STREET_RUN = 3.0     # m: shortest wall beside a street


def along_step(r):
    """The best line through a field of steps r (station, offset): per station the offset's index, or -1 where there is no wall. A
    line gains what its step has over STREET_STEP, pays for moving sideways and for starting."""
    n, m = r.shape
    gain = np.minimum(r, STREET_STEP + 1.5) - STREET_STEP
    move = 0.35 * np.abs(np.arange(m)[:, None] - np.arange(m)[None, :]) ** 1.5
    best, frm = np.zeros((n, m + 1)), np.zeros((n, m + 1), int)   # (last column: no wall)
    best[0, :m], best[0, m] = gain[0] - 1.0, 0.0
    for k in range(1, n):
        a = best[k - 1, :m][:, None] - move
        i = a.argmax(0)
        v = a[i, np.arange(m)]
        new = best[k - 1, m] - 1.0
        best[k, :m] = np.maximum(v, new) + gain[k]
        frm[k, :m] = np.where(v >= new, i, m)
        j = int(best[k - 1, :m].argmax())
        best[k, m], frm[k, m] = (best[k - 1, j], j) if best[k - 1, j] > best[k - 1, m] else (best[k - 1, m], m)
    out, j = np.full(n, -1), int(best[-1].argmax())
    for k in range(n - 1, -1, -1):
        out[k] = j if j < m else -1
        j = frm[k, j]
    return out


def street_walls(fixed):
    """Walls beside the surveyed streets, read from the survey. fixed: the ones placed by hand, which stay as they are."""
    keep_ = STRtree([LineString(w['pts']).buffer(3.0, cap_style='flat') for w in fixed if len(w['pts']) > 1])
    offs = np.arange(-0.25, STREET_REACH + 0.01, 0.25)
    out = []
    for w in _ground_ways:
        sec = w['sec']
        if sec is None or sec.L < MIN_RUN:
            continue
        s = np.arange(0.5, sec.L, DS)
        x0, z0 = sec.point(s, np.zeros(len(s)))
        x1, z1 = sec.point(s, np.ones(len(s)))
        nx, nz = x1 - x0, z1 - z0
        for side in (-1, 1):
            b = reach(w, s, side)
            T = side * (b[:, None] + offs)
            at = lambda f, t: f(x0[:, None] + nx[:, None] * t, z0[:, None] + nz[:, None] * t)
            rise = np.nan_to_num(at(bare, T + side * 0.5) - at(bare, T - side * 0.5))   # from the street outwards
            for sign in (1, -1):                                             # 1: the ground behind is higher, -1: lower
                line = along_step(np.maximum(sign * rise, 0))
                k = 0
                while k < len(s):
                    if line[k] < 0:
                        k += 1
                        continue
                    j = k
                    while j < len(s) and line[j] >= 0:
                        j += 1
                    if j - k >= STREET_RUN:
                        out += street_run(w, side, sign, s[k:j], b[k:j] + smooth(offs[line[k:j]]), keep_)
                    k = j
    return out


def smooth(o):
    return np.maximum(ndimage.uniform_filter1d(ndimage.median_filter(o, 5, mode='nearest'), 5, mode='nearest'), 0.05)


def street_run(w, side, sign, s, t, keep_):
    """One line of steps, t m from the way's line, as walls: without the stretches that are a house, another way, or gone since."""
    X, Z = w['sec'].point(s, side * t)
    in_ = shapely.distance(LineString(w['pts']), shapely.points(X, Z)) > t - 0.1   # (inside a sharp bend the line would run back on itself)
    s, t, X, Z = s[in_], t[in_], X[in_], Z[in_]
    if len(s) < 3:
        return []
    X1, Z1 = w['sec'].point(s, side * (t + 1))
    n = np.stack([X1 - X, Z1 - Z], 1)                                         # outwards
    far = lambda f, d: np.median(f(X[:, None] + n[:, :1] * np.array(d), Z[:, None] + n[:, 1:] * np.array(d)), 1)
    back, front = far(bare, [0.75, 1.0, 1.5]), far(bare, [-0.75, -1.0, -1.5])
    now = far(surface, [0.75, 1.25, 1.75, 2.25])                              # the bare-earth survey is of 2021, this one of 2025
    gone = np.abs(now - front) < 0.6 if sign < 0 else now < back - 0.8
    gone |= far(laid_anew, [-1.5, 0.0, 1.5]) > STEP_OTHER
    step = sign * (back - front)
    # (w19) a tree's crown over the low side, a van in front of the wall: nobody fills up a few metres of a step that goes on on both sides
    num, m = ndimage.label(gone)
    for c, at in enumerate(ndimage.find_objects(num), 1):
        a, b = at[0].start, at[0].stop
        gone[a:b] = not (b - a < BUILT and a > 0 and b < len(s) and step[a:b].min() > 0.8)
    # it runs on past the last place where the step is that high, to where it ends (a wall that stopped there left a slope across the pavement)
    sure = (step > 0.8) & ~gone
    there = ndimage.binary_dilation(sure, iterations=TAPER) & ~gone & (step > 0.3)
    ok = []
    for i in range(len(s)):
        p = Point(X[i], Z[i])
        ok.append(there[i] and abs(X[i]) < 1244 and abs(Z[i]) < 1494 and not any(x0 <= X[i] <= x1 and z0 <= Z[i] <= z1 for x0, z0, x1, z1 in STREET_SKIP)
                  and not any(fps[f].distance(p) < STREET_FP for f in fp_tree.query(p.buffer(STREET_FP)))
                  and not any(LineString(line).distance(p) < reach for _, line, reach in NOT_WALLS)
                  and not any(keep_.geometries[f].contains(p) for f in keep_.query(p)) and not before_mouth(p) and not street_blocked(w, p, n[i]))
    out, ok = off_edges(X, Z, n, ok)
    num, _ = ndimage.label(ok)
    ok &= np.bincount(num, sure)[num] * DS >= STREET_RUN
    pts = [(float(x), float(z), o) for x, z, o in zip(X + n[:, 0] * out, Z + n[:, 1] * out, ok)]
    if side * sign > 0:                                                       # its low side lies on the right of its points
        pts = pts[::-1]
    runs = runs_from(pts, 'drop' if sign < 0 else 'osm', 1, id=f"street-{w['id']}{'r' if side > 0 else 'l'}")
    return [dict(r, w=low_kind(r['pts']) if sign < 0 else w['kind']) for r in runs]


def before_mouth(p, out=5.0):
    """Is the point in front of a tunnel's opening? Its wall starts beside it."""
    if not MOUTHS:
        for w in portals():
            if w['k'] == 'portal' and w.get('open'):
                a, b = np.array(w['pts'][0]), np.array(w['pts'][-1])
                t = (b - a) / np.hypot(*(b - a))
                MOUTHS.append(((a + b) / 2, t, np.array([-t[1], t[0]]) * w['s'], w['open'][0] / 2 + 0.3))
    q = np.array([p.x, p.y])
    return any(abs((q - c) @ t) < half and -1.6 < (q - c) @ n < out for c, t, n, half in MOUTHS)


MOUTHS = []


def off_edges(X, Z, n, ok):
    """How far out (m) each point of a street's wall moves so that it stands on no way's surface, and which points may stay: in a bend
    or at a corner the street's own edge, or that of a path beside it, may lie a little over the step."""
    out, ok = np.zeros(len(X)), np.array(ok, bool)
    for i in np.flatnonzero(ok):
        near = [k for k in _all_tree.query(Point(X[i], Z[i]).buffer(12.0)) if not yields(k, Point(X[i], Z[i]), n[i])]
        for d in np.arange(0.0, OFF_MOST + 0.01, 0.1):
            p = Point(X[i] + n[i, 0] * d, Z[i] + n[i, 1] * d)
            if all(way_gap(k, p) >= OFF_EDGE for k in near) and not any(    # (and inside a sharp bend: off its outline)
                    _way_edge[k].contains(p) for k in _edge_tree.query(p) if not _ground_ways[k]['w'].get('area') and _ground_ways[k]['kind'] not in PATHS):
                out[i] = d
                break
        else:
            ok[i] = False
    # eased in along the wall, never less than a point needs
    wide = ndimage.maximum_filter1d(out, 5, mode='nearest')
    return np.maximum(out, ndimage.uniform_filter1d(wide, 5, mode='nearest')), ok


OFF_EDGE, OFF_MOST = 0.05, 0.6   # m: a wall beside a street stands at least this far off every way's edge; it moves this far out for that


PATHS = {'footway', 'path', 'cycleway'}


def yields(i, p, n):
    """(w19) Does way i give way to a wall at p on a surveyed step? A path that runs along it on the far side (n: from the street outwards)
    and was drawn a little too close: the wall stays on its step, the path moves aside (pipeline/roads/street.py off_walls). Not at the path's
    ends, where it is tied to others."""
    v, L = _path_ways[i], _all_lines[i]
    if v['kind'] not in PATHS or v['w'].get('area') or not v['ground'] or way_gap(i, p) < -YIELD:
        return False
    s = L.project(p)
    if not 1.5 < s < L.length - 1.5:
        return False
    a, q, b = (L.interpolate(s + d) for d in (-0.5, 0.0, 0.5))
    return abs((b.x - a.x) * n[0] + (b.y - a.y) * n[1]) < 0.35 and (q.x - p.x) * n[0] + (q.y - p.y) * n[1] > 0.15


def street_blocked(own, p, n):
    """Does a wall beside the street `own` stand in another way (it may run along it, right at its edge), on a deck, in a train, in the lake?
    Not: before a parked car or on the start line of a bike station. Both are laid out after the walls and keep clear of them (w20)."""
    for i in _all_tree.query(p.buffer(12.0)):
        v = _path_ways[i]
        if v is own or way_gap(i, p) >= STREET_CLEAR + 0.4 or yields(i, p, n):
            continue
        rest = own_line(v)
        if rest is None or v['sec'] is None and rest.distance(p) > v['hw'] + STREET_CLEAR + 0.4:
            continue  # the sidewalk of this very street
        L = _all_lines[i]
        sp = L.project(p)
        a, b = L.interpolate(max(sp - 0.5, 0)), L.interpolate(min(sp + 0.5, L.length))
        if abs((b.x - a.x) * n[0] + (b.y - a.y) * n[1]) < 0.5 * math.hypot(b.x - a.x, b.y - a.y) and way_gap(i, p) >= 0.0:
            continue
        return True
    if any(_bridges[i].contains(p) for i in _bridge_tree.query(p)):
        return True
    return float(hgt(p.x, p.y)) <= LAKE + 0.3 or bool(at_quay(p.x, p.y)) or on_metro(p.x, p.y) is not None


def low_kind(pts):
    """Kind of the way a cliff wall is seen from: the nearest one on its low side."""
    (x, z), n = pts[len(pts) // 2], normals(pts)[len(pts) // 2]
    q = Point(x + n[0] * 4, z + n[1] * 4)
    i, d = _all_tree.query_nearest(q, return_distance=True)
    return _path_ways[i[0]]['kind'] if d[0] < 14 else None


def dedupe(osm, found):
    """One wall per level change: detected points near an OSM wall go; a bank wall (lower way) next to a
    drop wall (upper way, it carries the parapet) goes."""
    def cut(walls, others, r, **cap):
        if not others:
            return walls
        geoms = [LineString(o['pts']).buffer(r, **cap) for o in others if len(o['pts']) > 1]
        tree = STRtree(geoms)
        out = []
        for w in walls:
            ok = [not any(geoms[i].contains(Point(x, z)) for i in tree.query(Point(x, z))) for x, z in w['pts']]
            extra = {k: v for k, v in w.items() if k not in ('k', 's', 'pts')}
            out += runs_from(zip([q[0] for q in w['pts']], [q[1] for q in w['pts']], ok), w['k'], w['s'], **extra)
        return out
    found = cut(found, osm, 2.5)
    found = cut(found, [w for w in osm if w.get('id') in EXACT and w.get('id') not in east_walls.FACES and w.get('id') not in southeast.FACES], CLIFF_TAKES)  # placed by hand: nothing beside it
    found = cut(found, [w for w in osm if w.get('id') in southeast.FACES], FACE_TAKES, cap_style='flat')   # measured in place of a found one: what goes on past its ends stays
    drops = [w for w in found if w['k'] == 'drop']
    edges, drops = [w for w in drops if w.get('e')], [w for w in drops if not w.get('e')]
    por = portals()
    cliff = cliff_walls(osm + edges + [p for p in por if p['k'] == 'portal'], drops)
    cliff = not_again(cliff)
    for _, line, reach in NOT_WALLS:
        cliff, drops, found = (cut(l, [{'pts': line}], reach) for l in (cliff, drops, found))
    drops = edges + cut(drops, cliff, CLIFF_TAKES)
    banks = cut([w for w in found if w['k'] == 'bank'], drops, 3.5)
    # a wing goes where a cliff wall runs beside it. One that only starts at the same corner of the headwall leaves it whole
    # (w15, Tunnel de la Barre: 3 m of it were missing, with a hole in the ground there)
    wings = [w for p in por if p['k'] == 'bank' for w in
             cut([p], [c for c in cliff + [w for w in osm if w.get('id') in FINE] if LineString(p['pts']).intersection(LineString(c['pts']).buffer(2.5)).length > min(WING_ALONG, 0.9 * LineString(p['pts']).length)], 2.5)]
    banks = cut(banks, wings, 2.0, cap_style='flat')
    walls = osm + cliff + drops + cut(banks, cliff, CLIFF_TAKES) + wings
    return walls + corners(por, walls) + [p for p in por if p['k'] != 'bank']


TWICE = 3.2    # m: a step behind a house front this close to a wall placed by hand is the same one


def not_again(cliff):
    """The step behind a house front (`g`), without what is the step of a wall placed by hand with levels beside it: where the survey smears a wall
    into the house before it, the same step was found a second time, and the ground between the two stayed up (w19)."""
    both = lambda n: n in LEVELS and n not in UNDER and all(v is not None for v in LEVELS[n])
    hand = [(LineString(g), np.median(LEVELS[n][0]), np.median(LEVELS[n][1])) for n, g in SPOTS + SPOT_DROPS if both(n)]
    tree, out = STRtree([h[0] for h in hand]), []
    for w in cliff:
        if not w.get('g') or len(w['pts']) < 2:
            out.append(w)
            continue
        ok = []
        for (x, z), n in zip(w['pts'], normals(w['pts'])):
            a, b = sorted((float(hgt(x + n[0] * 2.6, z + n[1] * 2.6)), float(hgt(x - n[0] * 2.6, z - n[1] * 2.6))))
            q = Point(x, z)
            ok.append(not any(hand[i][0].distance(q) < TWICE and min(b, hand[i][2]) - max(a, hand[i][1]) > 0.5 * min(b - a, hand[i][2] - hand[i][1])
                              for i in tree.query(q.buffer(TWICE))))
        out += [w] if all(ok) else runs_from(zip([p[0] for p in w['pts']], [p[1] for p in w['pts']], ok), w['k'], w['s'], id='cliff', g=1)
    return out


def corners(por, walls):
    """w15: the pieces between a headwall and the next wall. The hill came down there in a fin of ivy, with a hole at its foot
    (Tunnel de Chauderon, Fraisse, Avenue d'Ouchy). From each corner that no wall touches to the nearest wall end within
    CORNER m beside or in front of it, where the bare-earth survey shows a step along most of that line."""
    out = []
    lines = [LineString(w['pts']) for w in walls if len(w['pts']) > 1]
    heads = [LineString(p['pts']) for p in por if p['k'] == 'portal']
    for n_, p in enumerate(p for p in por if p['k'] == 'portal'):
        a, b = p['pts'][0], p['pts'][-1]
        L = math.dist(a, b)
        tx, tz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        fx, fz = -tz * p['s'], tx * p['s']                    # out of the hill
        for c, sd in ((a, -1), (b, 1)):
            if min((l.distance(Point(c)) for l in lines + heads[:n_] + heads[n_ + 1:]), default=9.0) < CORNER_TOUCH:
                continue
            best = None
            for l in lines:
                for e in (l.coords[0], l.coords[-1]):
                    d, side = math.dist(c, e), sd * ((e[0] - c[0]) * tx + (e[1] - c[1]) * tz)
                    if d <= CORNER and side > -1.2 and (best is None or d < best[0]):
                        best = (d, e, side)
            if best is None:
                continue
            d, e, side = best
            pts = densify([c, e], DS)
            # low side: the street in front, or, for a piece that runs along the street, the street beside it
            to = (fx, fz) if side > 0.35 * abs((e[0] - c[0]) * fx + (e[1] - c[1]) * fz) else (-sd * tx, -sd * tz)
            P, N = np.asarray(pts), normals(pts)
            s = 1 if float(np.mean(N @ np.asarray(to))) >= 0 else -1
            up = hgt_orig(P[:, 0] - N[:, 0] * s * 2.5, P[:, 1] - N[:, 1] * s * 2.5) - hgt_orig(P[:, 0] + N[:, 0] * s * 2.5, P[:, 1] + N[:, 1] * s * 2.5)
            if np.mean(up >= 1.8) < 0.6 or any(_way_edge[i].intersects(LineString(pts)) for i in _way_tree.query(LineString(pts))):
                continue
            out.append(dict(k='osm', s=s, pts=pts, id=f"corner-{p['id']}"))
    return out


def portals():
    out = []
    by_node = {}
    for w in ways:
        for n in (w['w']['nodes'][0], w['w']['nodes'][-1]):
            by_node.setdefault(n, []).append(w)
    for w in ways:
        if not w['tunnel'] or w['id'] in ouchy.WAYS:
            continue
        for end in (0, -1):
            foot = w['kind'] in ('footway', 'steps', 'path', 'cycleway')
            hand = north.THROUGH.get(w['id']) or montolivet.THROUGH.get(w['id']) or vaults.THROUGH.get(w['id'])
            railed = w['id'] in RAILED or (w['id'], end) in PARAPETS or w['id'] in north.THROUGH and end == 0
            if foot and (w['id'], end) not in FOOT_MOUTHS and not hand:
                continue
            node = w['w']['nodes'][end]
            if not any(o['ground'] for o in by_node.get(node, []) if o is not w):
                continue
            pts = w['pts'] if end == 0 else w['pts'][::-1]
            (ax, az), (bx, bz) = pts[0], pts[1]
            L = math.hypot(bx - ax, bz - az) or 1
            dx, dz = (bx - ax) / L, (bz - az) / L          # into the tunnel
            rx, rz = -dz, dx
            wide, off, inset, side = hand['wide'] if hand else WIDE.get(w['id'], (w['hw'] * 2 + 1.0, 0.0, (MOUTH_IN, MOUTH_IN), (1.0, 1.0)))
            off, inset = off if end == 0 else -off, inset[end]
            ax, az = ax + rx * off, az + rz * off          # the middle of the opening
            # the road level: from the survey, not from the baked ground (that one follows this level in turn)
            line = mouth_line(ax + dx * (inset - MOUTH_IN), az + dz * (inset - MOUTH_IN), -dx, -dz)
            y = hand['ends'][end][0] if hand else FOOT_MOUTHS[w['id'], end] if foot else line[0] if line else float(hgt(ax - dx * 2.5, az - dz * 2.5))
            top = float(max(hgt_orig(ax + dx * k, az + dz * k) for k in (3, 5, 8)))
            top = min(top, y + 10.0)  # a headwall, not a cliff (the ground above stands behind the lid)
            if hand:
                top = hand['ends'][end][1]
            elif not foot and (top - y < 2.5 or top - y - 0.8 < 2.5 or y < LAKE + 2.0):  # no ~2 m garage mouths, none at the shore
                continue
            hw = wide / 2 + side[end]
            # the headwall: across the mouth, 0.3 m inside it; face towards the open road
            cx, cz = ax + dx * inset, az + dz * inset
            p = vaults.line(w['id'], end) or [(cx - rx * hw, cz - rz * hw), (cx + rx * hw, cz + rz * hw)]
            # low side = the open road = -d; right of the headwall direction (+r) is (-rz, rx) = -d -> s = +1
            # a mouth that stays closed shows the first d m of its tunnel (src/world/walls/index.js; the ground shader leaves the
            # ground out of it, nothing is dug): as deep as the hill covers its ceiling. (The survey climbs over the first 3 m.)
            oh, d = min(top - y - (0.35 if w['id'] in RAILED else 0.5), 2.5) if foot else min(top - y - 0.8, 5.0), 3.0
            if hand:
                oh = hand['ends'][end][2]
            elif w['id'] in vaults.RISE:
                oh = vaults.RISE[w['id']][0]
            if (w['id'], end) in vaults.HEADS:
                m = vaults.HEADS[w['id'], end]
                y, top, oh = m['y'], m['top'], m['high']
            for k in np.arange(3.5, RECESS + 0.01, 0.5):
                if min(float(hgt_orig(cx + dx * k + rx * l, cz + dz * k + rz * l)) for l in np.linspace(-hw + 1, hw - 1, 5)) < y + oh + 0.3:
                    break
                d = float(k)
            # ...and no higher than what lies on top: a pavement right over the mouth of the Riponne car park hung in its opening
            lid = min(float(hgt_orig(cx + dx * k + rx * l, cz + dz * k + rz * l)) for k in (3.0, 4.0) for l in np.linspace(-hw + 1, hw - 1, 5))
            out.append(dict(k='portal', s=1, pts=p, open=[round(wide, 2), round(oh, 2)],
                            top=round(top + (PARAPET if railed else 0.2), 2), y0=round(y, 2), id=w['id'], d=d,
                            **({'par': 1} if railed else {}), **vaults.keys(w['id']), _axis=(hand or {}).get('axis'),
                            _node=node, _way=w, _end=end, _off=off, _in=inset, _shut=round(max(min(oh, lid - y - 0.3), 2.0), 2)))
            if w['id'] in RAILED or hand:   # (the walls beside its mouths are in the table)
                continue
            # w12 (slopes-w11-03, oldtown-w11-01): wing walls from the headwall's ends out along the road. The
            # way walls stop short of the mouth (junction gaps), and the hill came down to the road there in fins.
            # Only on no way's surface or footprint; heights() sizes them, the 0.8 m step test drops flat ones
            for e0 in p:
                wp = [(e0[0] - dx * t_, e0[1] - dz * t_) for t_ in np.arange(0.0, WING_LEN + 0.01, DS)]
                okw = [not any(_way_surf[i].contains(Point(x_, z_)) for i in _way_tree.query(Point(x_, z_))) and
                       not any(fps[i].contains(Point(x_, z_)) for i in fp_tree.query(Point(x_, z_)))
                       for x_, z_ in wp]
                # (w15) ...and where the survey shows a wall. (Its first 2 m are the headwall's own.) Barre, east mouth: both wings
                # held up earth that is not there
                okw = [o_ and (bool(w_) or k_ < 2) for k_, (o_, w_) in enumerate(zip(okw, real_step(wp, normals(wp), 0, WING_REACH)))]
                okw = okw[:okw.index(False)] if False in okw else okw  # only the run touching the headwall
                if len(okw) * DS < 3.0:
                    continue
                wp = wp[:len(okw)]
                Pw, Nw = np.asarray(wp), normals(wp)
                r_ = hgt(Pw[:, 0] + Nw[:, 0] * 2.5, Pw[:, 1] + Nw[:, 1] * 2.5)
                l_ = hgt(Pw[:, 0] - Nw[:, 0] * 2.5, Pw[:, 1] - Nw[:, 1] * 2.5)
                out.append(dict(k='bank', s=(1 if np.median(l_ - r_) >= 0 else -1), pts=wp, w=w['kind'], id=f"wing-{w['id']}"))
    return barrels(flush(out))


def flush(por):
    """w16: two mouths side by side stand in one wall: the smaller headwall goes onto the line of the larger one and starts
    where that ends. (With a few cm between them the ground came up there, a strip of ivy from top to bottom: Fraisse.)
    Its middle stays, the opening is there."""
    heads = sorted((p for p in por if p['k'] == 'portal'), key=lambda p: -math.dist(*p['pts']))
    for i, big in enumerate(heads):
        (ax, az), b = big['pts']
        L = math.dist((ax, az), b)
        ux, uz = (b[0] - ax) / L, (b[1] - az) / L
        for p in heads[i + 1:]:
            t0, t1 = ((x - ax) * ux + (z - az) * uz for x, z in p['pts'])
            if t1 - t0 < 0.99 * math.dist(*p['pts']) or max(abs((x - ax) * uz - (z - az) * ux) for x, z in p['pts']) > FLUSH:
                continue
            mid = (t0 + t1) / 2
            half = min((abs(mid - e) for e, t in ((0.0, t1), (L, t0)) if abs(t - e) < 2 * FLUSH), default=None)
            if half:
                p['pts'] = [(ax + ux * (mid + k * half), az + uz * (mid + k * half)) for k in (-1, 1)]
    return por


FLUSH = 0.25        # m: headwalls less than this out of line are one wall
MOUTH_IN = 0.3      # m: a headwall stands this far inside its mouth
# (w16) Tunnels wider than their road: opening, its middle to the right of the way's line, how far inside each end the headwall
# stands and how far it reaches beyond the opening. Avenue William-Fraisse: the street with both its pavements (w20, vaults.py)
WIDE = {126785734: (3.0, 0.0, (0.3, 0.3), (0.4, 0.4)), 1223205797: (1.9, 0.0, (0.3, 0.3), (0.5, 0.5)), 24976122: (14.15, -0.175, (1.4, 0.0), (1.0, 1.0)),
        5119059: (2.2, 0.0, (0.45, -0.05), (0.15, 0.15)),    # w17: as wide as the open stair at its upper end, which begins inside it (w19)
        648051268: (4.2, 0.0, (MOUTH_IN, MOUTH_IN), (0.6, 0.6))}  # w19: ramp of the Parking Riponne, between its two measured walls
WING_LEN = 10.0
WING_REACH = 1.5    # m: ...with the step this close to it
RECESS = 8.0        # m: how far one looks into a mouth that stays closed, at most
BARREL_MAX = 250.0  # m: tunnels up to this long (mouth to mouth) are open (w15; before 75: Chauderon and Montbenon were shut)
BARREL_COVER, BARREL_MIN_CLEAR, BARREL_END_KEEP = 1.0, 3.6, 3.0  # m: ceiling under thin cover (w13)
BRANCH = 20.0       # degrees: at a branch underground the tunnel goes on along the way that turns less than this
BEND, BEND_R = 8.0, 10.0  # degrees, m: a corner sharper than this becomes an arc of this radius, in steps of this angle


def turned(a, b, c):
    """Angle (radians, signed) by which the line a b c turns at b."""
    t = math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0])
    return (t + math.pi) % (2 * math.pi) - math.pi


def rounded(line):
    """A line with its sharp corners as arcs: no fin on the inner side of a bend, no gap on the outer one."""
    out = [line[0]]
    for a, b, c in zip(line, line[1:], line[2:]):
        t = turned(a, b, c)
        if abs(t) < math.radians(BEND):
            out.append(b)
            continue
        la, lc, h = math.dist(a, b), math.dist(b, c), math.tan(abs(t) / 2)
        q = min(BEND_R * h, 0.45 * la, 0.45 * lc)   # from the corner to where the arc starts
        r, sg = q / h, math.copysign(1, t)
        ux, uz = (b[0] - a[0]) / la, (b[1] - a[1]) / la
        x, z = b[0] - ux * q, b[1] - uz * q          # start of the arc; its centre lies r to the inner side
        ox, oz = x - uz * r * sg, z + ux * r * sg
        n = math.ceil(abs(t) / math.radians(BEND))
        for k in range(n + 1):
            f = t * k / n
            out.append((ox + (x - ox) * math.cos(f) - (z - oz) * math.sin(f), oz + (x - ox) * math.sin(f) + (z - oz) * math.cos(f)))
    return out + [line[-1]]


def barrels(out):
    """w12 (slopes-w12-01, gare-w12-06, oldtown-w12-01): a tunnel with a portal at both ends is drawn
    as one barrel from headwall to headwall, both ends open, so the far mouth's daylight shows. No dig: the
    embankment and anything draped on it stay; the ground shader discards terrain inside the barrel volume
    instead (src/world/terrain/ground-shader.js, loadGroundHoles).
    w15: a slip road that joins such a tunnel underground is a barrel from its mouth to the junction (`into` = the
    tunnel's id): level with the tunnel as long as the two are one room, then even to its mouth."""
    tun_by_node = {}
    for w in ways:
        if w['tunnel']:
            for n in (w['w']['nodes'][0], w['w']['nodes'][-1]):
                tun_by_node.setdefault(n, []).append(w)
    ground_nodes = {n for w in ways if w['ground'] for n in w['w']['nodes']}
    by_mouth = {p['_node']: p for p in out if p['k'] == 'portal' and '_node' in p}
    from_node = lambda w, node: list(w['pts'] if w['w']['nodes'][0] == node else w['pts'][::-1])

    def ahead(w, node):
        """The way a tunnel goes on along at one of its ends, or None: the straightest one."""
        a, b = from_node(w, node)[1::-1]
        o = min((o for o in tun_by_node.get(node, []) if o is not w), key=lambda o: abs(turned(a, b, from_node(o, node)[1])), default=None)
        n = len(tun_by_node.get(node, []))
        return o if o and (n == 2 or abs(turned(a, b, from_node(o, node)[1])) < math.radians(BRANCH)) else None

    def follow(p):
        """From a mouth through the hill: (line, node it ends at, does it join another tunnel there)."""
        w, node, line, seen = p['_way'], p['_node'], [], set()
        while w and w['id'] not in seen:
            seen.add(w['id'])
            line += from_node(w, node)[1 if line else 0:]
            node = w['w']['nodes'][-1 if w['w']['nodes'][0] == node else 0]
            if node in by_mouth or node in ground_nodes:
                return line, node, False
            o = ahead(w, node)
            if o and ahead(o, node) is not w:
                return line, node, True
            w = o
        return line, None, False

    def barrel(p, line, y, oh, ow, **more):
        """The barrel along `line` from the headwall of p; y(arc length) = floor."""
        s_ = np.concatenate([[0.0], np.cumsum([math.dist(a, b) for a, b in zip(line, line[1:])])])
        fl = np.array([y(v) for v in s_])
        extra.append(dict(k='barrel', s=1, pts=[(float(x), float(z)) for x, z in line], open=[ow, oh],
                          _yb=fl, _yt=fl + oh, id=f"barrel-{p['id']}", **more))
        return extra[-1]

    done, extra, slips = set(), [], []
    for pa in list(by_mouth.values()):
        if pa['_node'] in done:
            continue
        line, node, joins = follow(pa)
        if joins:
            slips.append((pa, line))
        pb = by_mouth.get(node)
        if pb is None or pb is pa:
            continue
        line = rounded(line)
        L = sum(math.dist(a, b) for a, b in zip(line, line[1:]))
        if L > BARREL_MAX or L < 4.0:
            continue
        q = substring(LineString(line), pa['_in'], L - pb['_in'])   # headwall to headwall
        q = list((q.offset_curve(pa['_off']) if pa['_off'] else q).coords)   # (shapely's left is our right: z points south)
        n = L - pa['_in'] - pb['_in']
        if pa['_axis']:                              # (measured: vaults.py)
            q = list(pa['_axis'])[::1 if pa['_end'] == 0 else -1]; n = math.dist(*q)
        barrel(pa, q, lambda v, a=pa['y0'], b=pb['y0'], n=n: a + (b - a) * v / n,
               min(pa['open'][1], pb['open'][1]), min(pa['open'][0], pb['open'][0]), **({'a': pa['a']} if 'a' in pa else {}))
        for p_ in (pa, pb):
            p_['d'] = 0.0; p_['thru'] = 1
            if p_['id'] in RAILED:   # (one low passage: its mouths are as high as it is)
                p_['open'][1] = extra[-1]['open'][1]
        done |= {pa['_node'], pb['_node']}
    mains = list(extra)
    for pa, line in slips:
        m = min(mains, key=lambda e: LineString(e['pts']).distance(Point(line[-1])), default=None)
        if m is None or LineString(m['pts']).distance(Point(line[-1])) > 1.0:
            continue  # the tunnel it joins stays shut
        axis, ls = LineString(m['pts']), LineString(rounded(line))
        cum = np.concatenate([[0.0], np.cumsum([math.dist(a, b) for a, b in zip(m['pts'], m['pts'][1:])])])
        L, room = ls.length - 0.3, (m['open'][0] + pa['open'][0]) / 2
        S = np.append(np.arange(0.0, L - 0.5, 2.0), L)          # from the mouth
        q = [ls.interpolate(0.3 + v) for v in S]
        apart = max((v for v, p in zip(S, q) if axis.distance(p) > room), default=0.0)   # from here on they are one room
        level = lambda p: float(np.interp(axis.project(p), cum, m['_yb'])) - 0.01        # (its road lies under the tunnel's)
        yj = level(ls.interpolate(0.3 + apart))
        oh = min(m['open'][1], pa['open'][1])
        barrel(pa, [(p.x, p.y) for p in q], lambda v: level(ls.interpolate(0.3 + v)) if v >= apart else pa['y0'] + (yj - pa['y0']) * v / max(apart, 1.0),
               oh, pa['open'][0], into=m['id'])
        pa['d'] = 0.0; pa['thru'] = 1
    for p_ in out:
        if p_['k'] == 'portal' and not p_.get('thru'):
            p_['open'][1] = p_['_shut']
            if p_['id'] in SUBWAYS:
                p_['d'] = 0.0; p_['thru'] = 1
        for k in ('_node', '_way', '_end', '_shut', '_off', '_in', '_axis'):
            p_.pop(k, None)
    return out + extra


DIG_BESIDE = 1.0   # m


def dig(P, yt, half, both):
    """The pieces of a barrel (point numbers) that the ground reaches into, and those at its mouths (`both` ends or only
    the first): the ground shader has to clear them. (Read up to DIG_BESIDE beside it. At 1.5 m the slope outside the hill counted: three
    pieces more or less from bake to bake, and the ground's openings are few, w20.)"""
    out = []
    for k, (a, b) in enumerate(zip(P, P[1:])):
        L = math.dist(a, b)
        ux, uz = (b[0] - a[0]) / L, (b[1] - a[1]) / L
        s, l = np.meshgrid(np.arange(0, L + 1.0, 1.0).clip(0, L), np.linspace(-half - DIG_BESIDE, half + DIG_BESIDE, 7))
        top = yt[k] + (yt[k + 1] - yt[k]) * s / L
        if k == 0 or (k == len(P) - 2 and both) or (hgt(a[0] + ux * s - uz * l, a[1] + uz * s + ux * l) < top + 0.3).any():
            out.append(k)
    return out


HEADS = []   # the headwalls' lines


def levels_along(wall, at):
    """One level per point of a hand-placed wall: `at` is one number, one at each end, or one per point of its line in the table."""
    line = next(g for n, g in SPOTS + SPOT_DROPS if n == wall['id'])
    if np.ndim(at) == 0:
        return np.full(len(wall['pts']), float(at))
    L = LineString(line)
    s = [L.project(Point(q)) for q in (line if len(at) == len(line) else (line[0], line[-1]))]
    return np.interp([L.project(Point(q)) for q in wall['pts']], s, at)


BACK_LEG = 2.5       # m: a line that turns back within legs this short is a slip of the search, not a corner
SAME_STEP = 1.5      # m: two walls this close along the same step are one wall
STRAIGHT = 0.3       # m: a street's wall is straight where its points lie this close to a line (the survey's own grid is 0.5 m)


def untangled(pts):
    """The line without the points where it turns back on itself (w19): they drew three faces on top of each other, each with its own top."""
    p = [tuple(q) for q in pts]
    k = 1
    while len(p) > 2 and k < len(p) - 1:
        u, v = np.subtract(p[k], p[k - 1]), np.subtract(p[k + 1], p[k])
        a, b = np.hypot(*u), np.hypot(*v)
        if min(a, b) < 0.05 or (u @ v < 0 and min(a, b) < BACK_LEG):
            del p[k]
            k = max(k - 1, 1)
        else:
            k += 1
    return p


def straight(pts):
    """A street's wall with its points on straight lines, at most STRAIGHT m off, wherever that keeps it off every way."""
    P = np.asarray(pts, float)
    if len(P) < 4:
        return pts
    out = P.copy()
    keep = simplify(np.column_stack([P, np.zeros((len(P), 2))]), STRAIGHT, 1.0)
    for a, b in zip(keep, keep[1:]):
        L = np.r_[0.0, np.cumsum(np.hypot(*np.diff(P[a:b + 1], axis=0).T))]
        Q = P[a] + (P[b] - P[a]) * (L / max(L[-1], 1e-6))[:, None]
        if all(way_gap(i, Point(q)) >= OFF_EDGE - 0.02 for q in Q[1:-1] for i in _all_tree.query(Point(q).buffer(12.0))):
            out[a:b + 1] = Q
    return [tuple(q) for q in out]


def laid_even(walls):
    """(w19) Walls whose line runs back and forth get one clean line on their step (even.py). A wall stands no closer to a way or a house than
    a street's wall may (OFF_EDGE, STREET_FP), or than it stood before."""
    lines = [LineString(w['pts']) if len(w['pts']) > 1 else Point(w['pts'][0]) for w in walls]
    tree, total, count = STRtree(lines), 0.0, 0
    for i, w in enumerate(walls):
        if not family(w) or len(w['pts']) < 5:
            continue
        old = lines[i]

        def allowed(Q, N):
            ok = np.ones(len(Q), bool)
            for k, q in enumerate(Q):
                p = Point(q)
                for j in _all_tree.query(p.buffer(12.0)):
                    g = way_gap(j, p)
                    if g < OFF_EDGE and not yields(j, p, N[k]) and not yields(j, p, -N[k]) and g < way_gap(j, old.interpolate(old.project(p))) - 0.02:
                        ok[k] = False
                        break
                if ok[k]:
                    near = [fps[f] for f in fp_tree.query(p.buffer(STREET_FP))]
                    ok[k] = not near or min(f.distance(p) for f in near) >= min(STREET_FP, min(f.distance(old) for f in near)) - 0.02
            return ok
        tied = [any(j != i and lines[j].distance(Point(w['pts'][e])) < 1.2 for j in tree.query(Point(w['pts'][e]).buffer(1.2))) for e in (0, -1)]
        turned = w['s'] < 0
        pts, m = evened(w['pts'][::-1] if turned else w['pts'], bare, allowed, tied[::-1] if turned else tied)
        if m:
            w['pts'] = [tuple(map(float, q)) for q in (pts[::-1] if turned else pts)]
            total, count = total + m, count + 1
    print(f'{count} walls that ran back and forth laid on one line each, {total:.0f} m')


def one_per_step(walls):
    """Of two walls along the same step (w19) the one that says less goes: a wall placed by hand stays before a street's, that before a
    mapped one, that before one only seen in the survey; else the longer one."""
    rank = lambda w: (0.5 if w.get('id') in gardens.NAMES else 0 if w.get('id') in EXACT - {'cliff'} or w.get('u') else 1 if str(w.get('id')).startswith('street-') else 2 if isinstance(w.get('id'), int) else 3, -len(w['pts']))
    todo = sorted((w for w in walls if w['k'] not in ('portal', 'barrel') and not w.get('nt') and len(w['pts']) > 1), key=rank)
    kept, gone, out = [], 0, [w for w in walls if w['k'] in ('portal', 'barrel') or w.get('nt') or len(w['pts']) < 2]
    levels = {}
    for w in todo:
        P = np.asarray(w['pts'], float)
        yb, yt = heights(dict(w, b=0.0))
        T = np.gradient(P, axis=0)
        T /= np.hypot(*T.T)[:, None] + 1e-9
        free = np.ones(len(P), bool)
        for v in kept:
            line, Q, vb, vt, VT = levels[id(v)]
            if line.distance(LineString(P)) > SAME_STEP:
                continue
            d = np.hypot(P[:, None, 0] - Q[None, :, 0], P[:, None, 1] - Q[None, :, 1])
            k = d.argmin(1)
            r = shapely.line_locate_point(line, shapely.points(P))
            same = np.minimum(yt, vt[k]) - np.maximum(yb, vb[k]) > 0.5 * np.minimum(yt - yb, vt[k] - vb[k])
            free &= ~((shapely.distance(line, shapely.points(P)) < SAME_STEP) & (np.abs((T * VT[k]).sum(1)) > 0.7) & same & (r > 0.02) & (r < line.length - 0.02))
        if free.all() or w.get('id') in EXACT - {'cliff'} - gardens.NAMES or w.get('u'):
            runs = [w]
        else:
            gone += int((~free).sum())
            lab, n = ndimage.label(free)
            runs = [dict(w, pts=[w['pts'][k] for k in np.flatnonzero(lab == c)]) for c in range(1, n + 1) if (lab == c).sum() >= 4]
        for r in runs:
            Q = np.asarray(r['pts'], float)
            T = np.gradient(Q, axis=0)
            levels[id(r)] = (LineString(Q), Q, *heights(dict(r, b=0.0)), T / (np.hypot(*T.T)[:, None] + 1e-9))
            kept.append(r)
    print(f'{gone} m of wall beside another one along the same step left out')
    order = {id(w): n for n, w in enumerate(walls)}
    return sorted(out + kept, key=lambda w: order.get(id(w), len(walls)))


GUARD = 1.0          # m: from this drop on a wall beside a way has something on top that keeps people from falling


STONE = [(30, 175, -975, -855), (40, 175, -1205, -1095)]   # x0, x1, z0, z1: the terraces of the cathedral and the castle have stone parapets


MEASURED_MOST = 1.0   # m: a mapped wall measured on the laser points stands there; the way beside it is what is off
LASER_FACES = set(mapped_walls.FACES) | set(northwest.FACES) | set(southeast.FACES)      # these keep clear of the ways like a found one


def in_the_way(q, name):
    """m by which q lies on ways that do not give way to a wall there (negative; 9 where there is none). To a wall traced in the north-west a path moves aside."""
    return min((way_gap(i, Point(q)) for i in _all_tree.query(Point(q).buffer(12.0))
                if not (name in northwest.FACES and _path_ways[i]['kind'] in PATHS and way_gap(i, Point(q)) > -YIELD)), default=9.0)


NO_STEP = 1.2, 0.6   # m within a metre; share of its points: less than that, and less than half of the whole rise along so much of it, is no wall
ON_LEVEL, LEVEL_RUN = (0.6, 0.9), 3     # m within a metre and within 3 m: less than both is level ground; points in a row
AT_MOUTH = 1.0       # m from a headwall
BEHIND = 4.5         # m: a front this close behind a wall on the same step has none of its own


def stretches(w, Y, keep):
    """The parts of a found wall under which there is a step. Y: the survey's ground across each point, 1.5 m to both sides. Where it says the same on both sides
    for LEVEL_RUN points or more, no wall stands (a line carried on past the end of its step, a second one 3 m in front of the real one: the ground between
    the two was filled up to the top). `keep`: points that stay whatever the survey says."""
    bare_ = ((Y[:, :-4] - Y[:, 4:]).max(1) < ON_LEVEL[0]) & (Y.max(1) - Y.min(1) < ON_LEVEL[1]) & ~keep
    if len(bare_) < LEVEL_RUN:
        return [] if bare_.all() else [w]
    off = ndimage.binary_opening(np.pad(bare_, LEVEL_RUN, mode='edge'), np.ones(LEVEL_RUN))[LEVEL_RUN:-LEVEL_RUN]
    if not off.any():
        return [w]
    lab, m = ndimage.label(~off)
    return [dict(w, pts=[w['pts'][i] for i in np.flatnonzero(lab == c)]) for c in range(1, m + 1) if (lab == c).sum() >= LEVEL_RUN]


def on_a_step(walls):
    """(w19) Three kinds of wall that only the 2 m grid shows go. A `cliff` where the half-metre survey has an even bank within 2.75 m: ground stood in a
    cone above it and in a pit below. A stretch of it on level ground (`stretches`). And a wall right at a house's front (`g`) with another one on the same step in front of it: between the two is
    the floor of a light shaft or a narrow yard, which was filled up to the street."""
    lines = [LineString(w['pts']) if len(w['pts']) > 1 else Point(w['pts'][0]) for w in walls]
    tree, levels, out, gone = STRtree(lines), {}, [], [0.0, 0.0, 0.0]
    mouths = union_all([lines[n] for n, w in enumerate(walls) if w['k'] == 'portal'])       # the end of a wall that closes the gap to a headwall stays: the hill came out there (23405137)

    def level(n):
        if n not in levels:
            levels[n] = heights(dict(walls[n], b=0.0))
        return levels[n]
    for n, w in enumerate(walls):
        found = w.get('id') == 'cliff' or w.get('id') is None and w['k'] in ('bank', 'drop')      # (the last two: along a way's edge, off the 2 m grid)
        mapped = isinstance(w.get('id'), int) and w['k'] == 'osm' and w['id'] not in LASER_FACES
        if not found and not mapped or len(w['pts']) < 2 or w.get('nt') or w.get('u'):
            out.append(w)
            continue
        if not w.get('g'):
            w = dict(w, pts=densify(w['pts'], DS))
        P, N = np.asarray(w['pts'], float), normals(w['pts']) * w['s']
        if not w.get('g'):
            o = np.arange(-2.75, 2.76, 0.25)
            Y = np.nan_to_num(bare(P[:, :1] + N[:, :1] * o, P[:, 1:] + N[:, 1:] * o))
            step, most = (Y[:, :-4] - Y[:, 4:]).max(1), Y.max(1) - Y.min(1)
            if found and np.median(step) < NO_STEP[0] and np.mean(step < np.maximum(most, 1.6) / 2) > NO_STEP[1]:
                gone[0] += lines[n].length
                continue
            parts = stretches(w, Y[:, 5:18], shapely.distance(shapely.points(P), mouths) < AT_MOUTH)
            if len(parts) == 1 and len(parts[0]['pts']) == len(w['pts']):
                parts = [walls[n]]
            gone[2] += lines[n].length - sum(LineString(p['pts']).length for p in parts)
            out += parts
            continue
        else:
            yb, yt = level(n)
            hit = 0
            for (x, z), (nx, nz), lo, hi in zip(P, N, yb, yt):
                ray = LineString([(x - nx * 0.3, z - nz * 0.3), (x - nx * BEHIND, z - nz * BEHIND)])
                for m in tree.query(ray, predicate='intersects'):
                    v = walls[m]
                    if m != n and not v.get('g') and v['k'] not in ('portal', 'barrel') and not v.get('nt') and len(v['pts']) > 1:
                        k = int(np.hypot(*(np.asarray(v['pts'], float) - (x, z)).T).argmin())
                        if min(hi, level(m)[1][k]) - max(lo, level(m)[0][k]) > 0.35 * (hi - lo):
                            hit += 1
                            break
            if hit > 0.5 * len(P):
                gone[1] += lines[n].length
                continue
        out.append(w)
    print(f'{gone[0]:.0f} m of wall on an even bank, {gone[1]:.0f} m at a front behind another wall and {gone[2]:.0f} m where the ground is on one level left out')
    return out


ONE_LINE = 0.45, 0.9     # m; share of the shorter wall


def once(walls):
    """(w19) Of two walls on one line with the same low side the shorter one goes: a face traced from two seeds stood there twice, each with its own foot,
    and the ground followed the lower one (-117, -1195)."""
    lines = [LineString(w['pts']) if len(w['pts']) > 1 and w['k'] not in ('portal', 'barrel') and not w.get('nt') and not w.get('u') and not w.get('g') else None for w in walls]
    at = [n for n, g in enumerate(lines) if g is not None]
    tree, gone = STRtree([lines[n] for n in at]), set()
    way = lambda n, p: (lambda s: np.subtract(lines[n].interpolate(min(s + 0.5, lines[n].length)).coords[0], lines[n].interpolate(max(s - 0.5, 0)).coords[0]) * walls[n]['s'])(lines[n].project(Point(p)))
    for n in at:
        for m in (at[i] for i in tree.query(lines[n], predicate='dwithin', distance=ONE_LINE[0])):
            if m == n or m in gone or (lines[m].length, m) < (lines[n].length, n):
                continue
            if lines[n].intersection(lines[m].buffer(ONE_LINE[0], cap_style='flat')).length > ONE_LINE[1] * lines[n].length:
                p = lines[n].interpolate(0.5, normalized=True).coords[0]
                if float(np.dot(way(n, p), way(m, p))) > 0:
                    gone.add(n)
                    break
    print(f"{len(gone)} walls on the line of a longer one left out: {[str(walls[n].get('id')) for n in gone]}")
    return [w for n, w in enumerate(walls) if n not in gone]


def crossing(a, b, name):
    """Where the wall from a to b leaves a way it crosses free: the last point before the way and the first one behind it (None: it crosses none)."""
    n = max(2, int(math.ceil(math.dist(a, b) / 0.25)))
    line = [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n + 1)]
    on = [k for k, q in enumerate(line) if in_the_way(q, name) < -0.3]
    if not on:
        return None
    clear = [k for k, q in enumerate(line) if in_the_way(q, name) > -0.05]
    return line[max([k for k in clear if k < on[0]], default=0)], line[min([k for k in clear if k > on[-1]], default=n)]


EXACT_MOST = 0.75    # m: how far a point set by hand or measured moves off a way's surface at most


def kerb_gap(i, p):
    """As way_gap, but a surveyed street ends at its kerb: walls may stand on the back of its pavement."""
    w = _path_ways[i]
    if w['sec'] is not None:
        s, t = w['sec'].locate(p.x, p.y)
        if 0.01 < s < w['sec'].L - 0.01:
            return abs(t) - float(w['sec'].kerb(s, 1 if t > 0 else -1))
    return way_gap(i, p)


def off_a_way(q):
    """A point of a wall that stays as it was measured (EXACT), moved out to the edge of the way it stands on, if that is near: ways are mapped up to
    half a metre off, and a rider hit the corner that stood on one. Under a bridge the way is on the deck: nothing moves there."""
    p = Point(q)
    on = min((kerb_gap(i, p) for i in _all_tree.query(p.buffer(12.0))), default=9.0)
    if on >= -0.05 or decks_at(*q):
        return q
    e = beside_edges(q)
    return e if math.dist(e, q) <= EXACT_MOST and in_the_way(e, None) > -0.05 else q


def folds(P):
    """Corners where a line turns back within 2.5 m."""
    U = np.diff(np.asarray(P, float), axis=0)
    L = np.hypot(*U.T)
    return sum(0.05 < min(L[k], L[k + 1]) < 2.5 and U[k] @ U[k + 1] < -0.55 * L[k] * L[k + 1] for k in range(len(U) - 1))


def beside_ways_all(P):
    """The line with every point off the ways (off_a_way), but for a point that would make a fin of it."""
    P = [tuple(q) for q in P]
    for k, q in enumerate(P):
        e = tuple(float(v) for v in off_a_way(q))
        if e != q and folds(P[:k] + [e] + P[k + 1:]) <= folds(P):
            P[k] = e
    return P


def off_the_ways(walls):
    """(w19) The last word on the ways: joining, straightening and carrying walls on may have put a point onto one. It moves to the way's edge
    if that is near, else the wall stops there."""
    out = []
    for w in walls:
        if w['k'] in ('portal', 'barrel') or w.get('nt') or w.get('id') in EXACT and w.get('id') not in LASER_FACES or len(w['pts']) < 2:
            out.append(w)
            continue
        parts, now = [], []
        for q in map(tuple, w['pts']):
            name, d = w.get('id'), in_the_way(q, w.get('id'))
            if d < -0.05:
                e = beside_edges(q)
                if math.dist(e, q) <= (MEASURED_MOST if name in LASER_FACES else OFF_MOST) and in_the_way(e, name) > -0.05:
                    q = e
                elif name not in northwest.FACES or d < -0.3:      # (rather a hand's breadth on the street than a hole in a wall)
                    q = None
            if q is None:
                parts.append(now)
                now = []
            elif not now or math.dist(q, now[-1]) > 0.05:
                if now and (over := crossing(now[-1], q, name)):       # both points beside a way, the wall between them across it
                    now += [e for e in over[:1] if math.dist(e, now[-1]) > 0.05]
                    parts.append(now)
                    now = [e for e in over[1:] if math.dist(e, q) > 0.05]
                now.append(q)
        parts.append(now)
        if w.get('id') in LASER_FACES:        # a point between two ways found no edge: on past it, where the line is clear
            whole = []
            for p in filter(None, parts):
                if whole and math.dist(whole[-1][-1], p[0]) < 3.2 and min((way_gap(i, Point(q)) for q in densify([whole[-1][-1], p[0]], 0.5) for i in _all_tree.query(Point(q).buffer(12.0))), default=9.0) > -0.1:
                    whole[-1] += p
                else:
                    whole.append(p)
            parts = whole
        out += [dict(w, pts=p) for p in parts if len(p) > 1 and LineString(p).length > 1.0]
    return out


def guarded(walls):
    """(w19) Where a way or a square runs along the top of a wall that drops more than GUARD, something keeps people from falling: a stone
    parapet (`drop`) round the old town's terraces, else a railing on the coping (`r`, drawn by pipeline/props/build.py with the fences)."""
    squares = [Polygon(w['pts']) for w in ways if w['ground'] and w['w'].get('area') and len(w['pts']) >= 4]
    sq_tree = STRtree(squares)
    out, m = [], [0, 0]
    for w in walls:
        if w['k'] not in ('osm', 'bank') or not family(w) and w.get('id') not in east_walls.FACES or len(w['pts']) < 4:
            rail = viret.RAIL.get(w.get('id')) or int(w.get('id') in grancy.RAIL | west.RAIL | north.RAIL | corner_walls.RAIL | northwest.RAIL | southeast.RAIL | gardens.RAIL | flon_sud.RAIL | set(montolivet.WALLS) | {'bel-air-trottoir', 'chateau-esplanade', 'europe-sentier'})
            out.append(dict(w, r=rail) if rail else w)
            continue
        P, N = np.asarray(w['pts'], float), normals(w['pts']) * w['s']
        yb, yt = heights(dict(w, b=0.0))
        par, tops = [], survey(P[:, 0] - N[:, 0] * 1.2, P[:, 1] - N[:, 1] * 1.2)
        for p, n, a, b, top in zip(P, N, yb, yt, tops):
            q = Point(p - n * 1.2)
            beside = [i for i in _all_tree.query(q.buffer(12.0)) if way_gap(i, q) < 0.3 and abs(float(hgt(*_all_lines[i].interpolate(_all_lines[i].project(q)).coords[0])) - top) < 0.8]
            par.append(b - a - 0.4 - COPING > GUARD and abs(b - COPING - top) < 0.8 and (bool(beside) or any(squares[i].contains(q) for i in sq_tree.query(q))))
        m[0] += sum(par)
        par = close_gaps(par, 5)
        par = [not v for v in close_gaps([not v for v in par], 3)]
        lab = np.r_[0, np.cumsum(np.diff(np.array(par, int)) != 0)]
        terrace = any(x0 < P[:, 0].mean() < x1 and z0 < P[:, 1].mean() < z1 for x0, x1, z0, z1 in STONE)
        for c in range(lab[-1] + 1):
            k = np.flatnonzero(lab == c)
            k = np.arange(max(k[0] - 1, 0), k[-1] + 1)                         # pieces share their joint
            if len(k) > 1:
                on = par[k[-1]]
                m[1] += len(k) * on
                out.append(dict(w, pts=[w['pts'][i] for i in k], **({} if not on else {'k': 'drop'} if terrace else {'r': 1})))
    print(f'{m[0]} m of wall with a way or a square on top had neither parapet nor railing; {m[1]} m got one')
    return out


def led_over(P, at):
    """Per point [x, z, top] of a wall, `at` m along it: does a way lead over it there (a gate, the head of a stair)? Its edge stays as low as it is."""
    line, out = LineString(P[:, :2]), np.zeros(len(P), bool)
    near = line.buffer(0.6)
    for i in _all_tree.query(near, 'intersects'):
        cut = _all_lines[i].intersection(near)
        for g in getattr(cut, 'geoms', [cut]):
            if g.length > 4.0:                      # (it runs along the wall)
                continue
            q = g.interpolate(0.5, normalized=True)
            s = line.project(q)
            if abs(float(hgt(q.x, q.y)) - float(np.interp(s, at, P[:, 2]))) < 1.5:
                out |= np.abs(at - s) < _path_ways[i]['hw'] + 0.8
    return out


def walk_on_top(x, z, nx, nz):
    """Can people walk on the upper side of a wall (n points to the low side)? A way or square within railings.REACH on its level; or level
    open ground 5 m deep, with a way on that level within railings.AROUND (the terrace south of the Palais de Rumine has no mapped path)."""
    q, top = Point(x - nx * 1.0, z - nz * 1.0), float(hgt(x - nx * 1.2, z - nz * 1.2))
    if any(_areas[i].distance(q) < railings.REACH for i in _area_tree.query(q.buffer(railings.REACH))):
        return True
    back = np.array([3.0, 4.0, 5.0])          # (from 3 m: at a leaning wall the grid sags that far in)
    behind = hgt(x - nx * back, z - nz * back)
    flat = float(np.ptp(behind)) < 0.5 and not len(fp_tree.query(LineString([(x - nx, z - nz), (x - nx * 5, z - nz * 5)]), 'intersects'))
    reach, top = (railings.AROUND, float(np.median(behind))) if flat else (railings.REACH, top)
    for i in _all_tree.query(q.buffer(reach + 8)):
        if way_gap(i, q) < reach and abs(float(hgt(*_all_lines[i].interpolate(_all_lines[i].project(q)).coords[0])) - top) < 1.0:
            return True
    return False


def smooth_top(a):
    """The top along a wall: what single points of the survey do (a post, a bush, a corner of the ground above) is left out, the rest runs evenly."""
    n = len(a)
    if n < 3:
        return a
    b = ndimage.median_filter(a, min(7, n if n % 2 else n - 1), mode='nearest')
    return ndimage.convolve1d(b, np.array([1, 2, 3, 2, 1]) / 9, mode='nearest')


def ground_as_drawn(x, z):
    """(w19) The ground as it is drawn in the end: on a way as the terrain pipeline laid it, beside it as the half-metre survey has it
    (terrain/refit.py). The 2 m grid this build reads mixes the two levels of a step: feet and tops taken from it made spikes at walls."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    h, b = np.asarray(hgt(x, z), float), bare(x, z)
    free = np.isfinite(b) & (laid_anew(x, z) < 0.3) & (h > LAKE + 0.3)
    free[free] = surface(x[free], z[free]) - b[free] > -0.3   # (a hedge or a car on it since does not matter, a pit does)
    k = np.flatnonzero(free)
    on = np.zeros(len(k), bool)
    on[_way_tree.query(shapely.points(x[k], z[k]), predicate='intersects')[0]] = True
    free[k[on]] = False
    return np.where(free, b, h)


STRIP = (0.9, 4.5)   # m between two walls, one behind the other: a terrace, its level is read between them (closer together they are two lines on one step)
_behind = []         # (line, normal to its low side) of every wall, while main() takes the levels


def terrace_behind(P, N):
    """(w20) Per point: the level of the terrace behind the wall where a second wall stands behind it, or inf. The top was the highest ground up to
    4.5 m behind the face, across that second wall: 140 m of wall stood as high as both steps together, and the game filled the terrace up to it."""
    out = np.full(len(P), np.inf)
    if not _behind:
        return out
    tree = _behind[0]
    for k, (p, n) in enumerate(zip(P, N)):
        ray, d = LineString([p - n * 0.2, p - n * STRIP[1]]), math.inf
        for i in tree.query(ray):
            if _behind[1][i] @ n > 0.5 and tree.geometries[i].intersects(ray):   # (it holds ground up on the same side; not the wall itself, that lies before the ray)
                d = min(d, tree.geometries[i].intersection(ray).distance(Point(p)))
        if STRIP[0] <= d <= STRIP[1]:
            at = np.array([o for o in (0.5, 0.8, 1.1, 1.5, 2.0, 2.5, 3.0, 3.5) if o <= d - 0.45] or [d / 2])
            out[k] = survey(p[0] - n[0] * at, p[1] - n[1] * at).max()
    return out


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
    ground = hgt if wall.get('id') in EXACT - {"cliff"} else ground_as_drawn
    lo = np.min(np.stack([ground(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o) for o in (0.6, 1.5, 2.5)], 1), 1)
    # (w19) the foot is the ground right in front of the face, the middle of three looks at it. The lowest within 2.5 m put it down the bank
    # below, and a street that climbs along a wall stood above its foot
    foot = lambda f: np.median(np.stack([f(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o) for o in FOOT_AT], 1), 1)
    if ground is ground_as_drawn and not str(wall.get('id')).startswith('wing-'):
        lo = np.minimum(smooth_top(foot(ground)), lo + HANGS.get(wall.get('id'), HANG))   # (on a steep bank the 2 m grid lies lower at the face: the lower edge of the wall showed)
    back = (0.6, 1.5, 2.2, 2.9) if wall.get('id') in EXACT else (0.6, 1.5, 2.5, 3.5, 4.5)
    hi = np.max(np.stack([ground(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in back], 1), 1)
    if wall.get('id') in FINE or str(wall.get('id')).startswith('street-'):
        lo = foot(survey) if str(wall['id']).startswith('street-') else np.min(np.stack([survey(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o) for o in (0.6, 1.0, 1.5)], 1), 1)
        hi = np.max(np.stack([survey(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in SPOT_BACK.get(wall['id'], (0.6, 1.0, 1.5))], 1), 1)
        if str(wall['id']).startswith('street-'):   # (the street's own side: as the ground is drawn there. Next to the face the grid mixes both levels)
            d = (0.6, 1.0, 1.5, 2.0)
            if wall['k'] == 'drop':
                hi = np.max(np.stack([hgt(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in d], 1), 1)
            else:
                lo = np.median(np.stack([hgt(P[:, 0] + N[:, 0] * o, P[:, 1] + N[:, 1] * o) for o in d], 1), 1)
            lo = smooth_top(lo)
        own = lo.copy()
        if len(P) > 4:  # beside a headwall the survey climbs the hill already
            lo[:2], lo[-2:] = np.minimum(lo[:2], lo[2]), np.minimum(lo[-2:], lo[-3])
    else:
        own = lo.copy()
    if wall.get('id') in OVER_ROOF:
        x0, y0 = OVER_ROOF[wall['id']]
        lo, own = (np.where(P[:, 0] > x0, np.minimum(v, y0), v) for v in (lo, own))
    if wall['k'] != 'drop':
        hi = np.minimum(hi, terrace_behind(P, N))
    if wall.get('id') in LEVELS:
        lo, hi = (v if at is None else levels_along(wall, at) for v, at in zip((lo, hi), LEVELS[wall['id']]))
    if wall.get('id') == 'cliff':  # an end at a headwall: the hill comes down there, the wall's foot does not climb it (w16)
        for end in (slice(0, 3), slice(-3, None)):
            k = 0 if end.start == 0 else -1
            if any(h.distance(Point(P[k])) < CORNER_TOUCH for h in HEADS):
                lo[k] = lo[end].min()
    if str(wall.get('id')).startswith('corner-'):  # it starts at a headwall: the same there (w16: one saw the sky under it)
        lo[:] = lo.min()
    if wall['k'] == 'drop':
        # the way is on the high side: parapet above its level
        # (beyond the backfill trough stage 12 digs behind the face)
        bk = max(0.6, (max(wall['b']) if isinstance(wall.get('b'), list) else wall.get('b', 0)) + 0.3)
        top = np.maximum(hgt(P[:, 0] - N[:, 0] * 0.6, P[:, 1] - N[:, 1] * 0.6),
                         hgt(P[:, 0] - N[:, 0] * bk, P[:, 1] - N[:, 1] * bk)) + PARAPET
        # (w19) a level terrace behind: the parapet stands on that. Half a metre from the edge the grid is already on its way down, and the
        # ground was drawn as a trough behind a parapet lower than the terrace (Place du Chateau: 541.3 behind, coping 539.8)
        near_, far_ = (survey(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in TERRACE)
        top = np.where(np.abs(far_ - near_) < 0.12, np.maximum(top, np.minimum(near_, far_) + PARAPET), top)
        if wall.get('id') in EXACT or str(wall.get('id')).startswith('street-'):
            top = hi + PARAPET
        if wall.get('e'):  # edge walls stand on the slope itself: the parapet is over the upper way's level
            top = np.max(np.stack([top] + [hgt(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) + PARAPET
                                           for o in (1.0, 1.5, 2.0, 2.5, 3.0)], 1), 1)
    else:
        top = hi + (-FLUSH if wall.get('id') in UNDER else COPING)
    lo = np.maximum(lo, SPOT_FOOT.get(wall.get('id'), -np.inf))
    if wall.get('id') in SPOT_TOP:
        top = np.full(len(P), SPOT_TOP[wall['id']])
    # smooth along the wall (3-sample running max for the top, min for the foot) and cap the height
    def run(a, f):
        b = a.copy()
        b[1:-1] = f(np.stack([a[:-2], a[1:-1], a[2:]]), 0)
        return b
    top, lo = run(top, np.max), run(lo, np.min)
    if str(wall.get('id')).startswith('culee') and len(lo) > 1:   # (its ends too: the next wall's ground may come up to them)
        lo[0], lo[-1] = min(lo[:2]), min(lo[-2:])
    if wall.get('id') == 'cliff':  # the end of a bridge: up to its underside
        dk = [deck_level(x, z, h - 1.2) for (x, z), h in zip(P, hi)]  # (w16: 0.3 left the wall standing across a footbridge)
        top = np.minimum(top, [math.inf if y is None else y - DECK_THICK for y in dk])
    yb = lo - 0.4
    if family(wall):  # (w18) the game takes base + 0.4 for the ground in front: that at this very point, not the lowest beside it (a
        yb = np.minimum(own - 0.4, lo - 0.05)   # street that climbs along the wall was pulled down to it, up to a metre)
    if wall.get('id') in UNDER:      # (the street lies on it: where it is low, its foot goes down)
        yb = np.minimum(yb, top - 0.9)
    back_ = [hgt_orig(P[:, 0] - N[:, 0] * o, P[:, 1] - N[:, 1] * o) for o in (2.9, 4.5)]
    # (w16: along 5 m at least. The last point of a wall beside a light shaft stood 6 m over the rest)
    level = ndimage.binary_opening(np.abs(back_[1] - back_[0]) < LEVEL, np.ones(5))
    tall = top - yb > MAX_H    # (w19: decided for a whole wall. Point by point, the front of the car park at Montbenon had battlements)
    level |= tall.any() and level[tall].mean() > 0.5
    given = wall.get('id') in SPOT_TOP or LEVELS.get(wall.get('id'), (None, None))[1] is not None
    # (a top given by hand is no guess of the 2 m ground: at Montbenon and behind the metro at the Flon it jumped by 6 m between the cap and that top)
    yt = np.minimum(np.maximum(top, yb + 0.9), math.inf if given else yb + np.where(level, MAX_H_LEVEL, MAX_H))
    if wall.get('id') not in UNDER and not str(wall.get('id')).startswith('culee'):
        if wall.get('id') not in EXACT - {'cliff'}:   # (those were placed by hand, point by point)
            yt = np.maximum(smooth_top(yt), yb + 0.9)
        for i, (x, z) in enumerate(P):             # (w19) under the m2's viaduct it ends below the rails
            rail = rail_at(x, z)
            if rail is not None and yb[i] + 1.5 < rail < yt[i]:
                yt[i] = rail
        if wall.get('id') == 'cliff':
            yt = np.maximum(np.minimum(yt, [math.inf if y is None else y - DECK_THICK for y in dk]), yb + 0.9)
    return yb, yt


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


def without_short(Q, keep, least=1.0, exz=0.2, ey=0.5):
    """(w19) of walls read from the survey: no piece shorter than `least` (m) where the line passes its point within exz (plan) and ey (heights).
    A tenth of all points made such pieces, twelve triangles each."""
    k, j = list(keep), 1
    while j < len(k) - 1:
        a, p, b = Q[k[j - 1]], Q[k[j]], Q[k[j + 1]]
        la, lb = math.hypot(*(p - a)[:2]), math.hypot(*(b - p)[:2])
        off = np.abs(p - a - (b - a) * la / (la + lb + 1e-9))
        if min(la, lb) < least and math.hypot(off[0], off[1]) < exz and off[2:].max() < ey:
            k.pop(j)
        else:
            j += 1
    return k


# backfill behind the face (terrain stage 12 drops the ground there to the foot so no grid triangle
# crosses the face; the wall mesh covers it with a slab). Stops short of ways and buildings behind.
BACK_MAX = 5.7  # two grid-cell diagonals: every triangle sloping down to the trough stage 12 digs
_way_surf = [band(w, 0.4) for w in _ground_ways]  # portals: ways above
_way_tree = STRtree(_way_surf)
_way_edge = surf_edge       # caps: to the road edge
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


HOLE_SPAN = 5.0      # m between the ends of two pieces of one wall that may be one


def family(w):
    """Walls that may be joined: beside a street, mapped, or seen in the survey. None: stays as it is."""
    i = w.get('id')
    return None if w['k'] in ('portal', 'barrel') or w.get('nt') or w.get('e') or i in EXACT else \
        ('street', w['k']) if str(i).startswith('street-') else ('mapped', w['k']) if isinstance(i, int) else (i, w['k']) if i == 'cliff' else None


def joined(walls):
    """(w18) Two pieces of wall become one where a house's corner or the edge of a path cost it a point or two: no way leads through the
    hole and the ground steps there too. Each end of a wall is a place where the 2 m grid shows, and riders fell through those holes."""
    out = []
    for w in walls:                                                           # low side on the right of the points, all of them
        out.append(dict(w, s=1, pts=w['pts'][::-1]) if family(w) and w['s'] < 0 else dict(w))
    lines = [LineString(w['pts']) if len(w['pts']) > 1 else Point(w['pts'][0]) for w in out]
    tree = STRtree(lines)
    pairs = []
    for i, w in enumerate(out):
        a = w['pts'][-1]
        for j in tree.query(Point(a).buffer(HOLE_SPAN)):
            v, b = out[j], out[j]['pts'][0]
            d = math.dist(a, b)
            if j != i and family(w) and family(w) == family(v) and d <= (HOLE_SPAN if w.get('id') == v.get('id') else 3.0) and passable(w, v, lines, tree, (i, j)):
                pairs.append((d, i, j))
    after, before = {}, {}
    for d, i, j in sorted(pairs):                                             # nearest first; no rings
        if i in after or j in before:
            continue
        e = j
        while e in after:
            e = after[e]
        if e != i:
            after[i], before[j] = j, i
    res = []
    for i, w in enumerate(out):
        if i in before:
            continue
        k, chain = i, [i]
        while k in after:
            chain.append(k := after[k])
        if len(chain) > 1:
            pts = list(w['pts'])
            for j in chain[1:]:
                pts += [beside_edges(q) for q in densify([pts[-1], out[j]['pts'][0]], DS)[1:-1]] + list(out[j]['pts'])
            best = max((out[j] for j in chain), key=lambda v: len(v['pts']))
            w = dict(best, pts=pts)
        res.append(w)
    print(f'{len(after)} holes in walls closed')
    return res


GROW = 40            # m: at most this far a wall is carried on along its step
GROW_STEP = 1.2      # m: ...as long as the survey's step is this high
GROW_NEAR = 14.0     # m: ...and a way this close


def drop_at(q, n, d=0.6):
    """m the ground falls at the points q (k, 2) in the direction n (k, 2), within d either side"""
    return bare(q[:, 0] - n[:, 0] * d, q[:, 1] - n[:, 1] * d) - bare(q[:, 0] + n[:, 0] * d, q[:, 1] + n[:, 1] * d)


def grown(walls):
    """(w19) Every wall goes on as far as its step does. The rules that find walls (beside a street, mapped, seen in the ground) each stop
    where they stop seeing them, and left holes on one and the same step: Rue Pierre-Viret had one of 9 m and one of 3 m. From each end
    the survey's sheer step is followed metre by metre, to the next wall, a house, a way across, a deck."""
    out = [dict(w, s=1, pts=w['pts'][::-1]) if family(w) and w['s'] < 0 else dict(w) for w in walls]      # low side on the right
    turns = np.radians([0, -12, 12, -24, 24, -36, 36, -48, 48])
    lines = [LineString(w['pts']) if len(w['pts']) > 1 else Point(w['pts'][0]) for w in out]
    tree, added, met = STRtree(lines), 0.0, 0
    new = []                                                                  # what has been added so far: nothing is walked twice
    for i, w in enumerate(out):
        if str(w.get('id')).startswith('montbenon-parking') or not family(w) or len(w['pts']) < 3:   # (its corners are surveyed)
            continue
        for e in (-1, 0):
            P = np.asarray(w['pts'] if e else w['pts'][::-1], float)
            low = 1.0 if e else -1.0                                          # the low side: on the right, seen along the points
            p, t = P[-1], P[-1] - P[max(-4, -len(P))]
            t /= np.hypot(*t) + 1e-9
            add, end = [], None
            while len(add) < GROW:
                c, s = np.cos(turns), np.sin(turns)
                T = np.stack([t[0] * c - t[1] * s, t[0] * s + t[1] * c], 1)
                Q, N = p + T * DS, np.stack([-T[:, 1], T[:, 0]], 1) * low
                rise = np.nan_to_num(np.minimum(drop_at(Q, N), drop_at(Q, N, 1.0) + 0.3))
                k = int(np.argmax(rise - 0.4 * np.abs(turns)))
                if rise[k] < GROW_STEP:
                    break
                q, n = Q[k], N[k]
                if any(way_gap(j, Point(q)) < OFF_EDGE and not yields(j, Point(q), n) and not yields(j, Point(q), -n) for j in _all_tree.query(Point(q).buffer(12.0))):
                    aside = np.array(beside_edges(tuple(q)))                  # right beside a stair or a street: at its edge
                    q = aside if np.hypot(*(aside - q)) <= OFF_MOST else q
                seg = LineString([p, q])
                hit = [j for j in tree.query(seg.buffer(0.8)) if lines[j].distance(seg) < 0.8 and (j != i or len(add) > 4) and out[j]['k'] != 'barrel']
                if hit or any(g.distance(seg) < 0.6 for g in new):
                    if hit:                                                   # the end of the next one: joined to it
                        j = min(hit, key=lambda j: lines[j].distance(seg))
                        end = np.array(lines[j].interpolate(lines[j].project(Point(p))).coords[0])
                        met += 1
                    break
                if stands_in(Point(q), n, t):
                    break
                add.append(q)
                p, t = q, (q - (add[-3] if len(add) > 2 else P[-1])) / (np.hypot(*(q - (add[-3] if len(add) > 2 else P[-1]))) + 1e-9)
            if end is not None and np.hypot(*(end - p)) < 2.0 and not any(way_gap(j, Point((p + end) / 2)) < -YIELD for j in _all_tree.query(Point(p).buffer(12.0))):
                add.append(end)
            if len(add) < 2 and end is None or not add:
                continue
            A = np.vstack([P[-1:], np.array(add)])
            if len(A) > 4:
                A[1:-1] = (A[:-2] + 2 * A[1:-1] + A[2:]) / 4
            new.append(LineString(A))
            added += new[-1].length
            more = [tuple(map(float, q)) for q in A[1:]]
            w['pts'] = list(w['pts']) + more if e else more[::-1] + list(w['pts'])
    print(f'walls carried on along their step: {added:.0f} m at {len(new)} ends, {met} of them up to another wall')
    return out


def stands_in(p, n, t):
    """Would a wall on a surveyed step at p (n: towards the low side, t: along it) stand in something, or where the ground is not the survey's?"""
    x, z = p.x, p.y
    if abs(x) > 1244 or abs(z) > 1494 or float(laid_anew(np.array([x]), np.array([z]))[0]) > STEP_OTHER or before_mouth(p):
        return True
    near = [(i, way_gap(i, p)) for i in _all_tree.query(p.buffer(GROW_NEAR))]
    if not any(g < GROW_NEAR for _, g in near) or any(g < OFF_EDGE and not yields(i, p, n) and not yields(i, p, -n) for i, g in near):
        return True
    if any(fps[f].distance(p) < STREET_FP for f in fp_tree.query(p.buffer(STREET_FP))) or any(hole.contains(p) for _, hole, _ in WELLS):
        return True
    if any(_bridges[i].contains(p) for i in _bridge_tree.query(p)):
        return True
    front, back = (np.median(surface(x + n[0] * np.array(d), z + n[1] * np.array(d))) for d in ([0.75, 1.25, 1.75], [-0.75, -1.25, -1.75]))
    high = bare(np.array([x - n[0]]), np.array([z - n[1]]))[0]
    if back < high - 0.8:                                                     # the high ground is gone since
        return True
    return float(hgt(x, z)) <= LAKE + 0.3 or bool(at_quay(x, z)) or on_metro(x, z) is not None


def on_way(q):
    """Does the point stand on the surface of a way, more than a hand's breadth from its edge?"""
    q = Point(q)
    return any(way_gap(i, q) < -0.08 for i in _all_tree.query(q.buffer(12.0)))


def beside_edges(q):
    """The point moved off the surface of the way it lies on, if any."""
    for _ in range(3):
        near = [(way_gap(i, Point(q)), i) for i in _all_tree.query(Point(q).buffer(12.0))]
        gap, i = min(near, default=(9.0, 0))
        if gap >= OFF_EDGE:
            break
        c = _all_lines[i].interpolate(_all_lines[i].project(Point(q)))
        d = math.dist(q, (c.x, c.y)) or 1.0
        q = tuple(a + (a - b) / d * (OFF_EDGE - gap) for a, b in zip(q, (c.x, c.y)))
    return q


def passable(w, v, lines, tree, own):
    """May the hole from the end of wall w to the start of wall v be closed?"""
    a, b = np.array(w['pts'][-1]), np.array(v['pts'][0])
    d = float(np.hypot(*(b - a)))
    if d < 0.05:
        return True
    t, ta, tb = (b - a) / d, a - np.array(w['pts'][-3 if len(w['pts']) > 2 else 0]), np.array(v['pts'][2 if len(v['pts']) > 2 else -1]) - b
    if d > 0.5 and (t @ ta < 0.3 * np.hypot(*ta) or t @ tb < 0.3 * np.hypot(*tb)):
        return False                                                          # (it would bend back)
    line = LineString([a, b])
    if any(way_gap(i, Point(q)) < 0.0 for q in map(beside_edges, densify([tuple(a), tuple(b)], DS)[1:-1]) for i in _all_tree.query(Point(q).buffer(12.0))):
        return False                                                          # no room beside the ways
    if any(k not in own and lines[k].distance(line) < 1.0 for k in tree.query(line.buffer(1.0))):
        return False                                                          # another wall stands there
    if any(fps[f].distance(line) < 0.1 for f in fp_tree.query(line.buffer(0.1))) or any(line.intersects(hole) for hole, _, _ in WELLS):
        return False
    m = max(int(round(d / 0.5)), 1)
    P = a + (b - a) * (np.arange(1, m) / m)[:, None]
    for i in _all_tree.query(line.buffer(12.0)):
        if _all_lines[i].intersects(line) or any(way_gap(i, Point(q)) < -OFF_MOST for q in P):
            return False
    for x, z in P:
        if any(_bridges[i].contains(Point(x, z)) for i in _bridge_tree.query(Point(x, z))):
            return False
        if float(hgt(x, z)) <= LAKE + 0.3 or at_quay(x, z) or on_metro(x, z) is not None:
            return False
    if not len(P):
        return True
    n = np.array([-t[1], t[0]])                                               # towards the low side
    side = lambda o: np.median([bare(P[:, 0] + n[0] * o * q, P[:, 1] + n[1] * o * q) for q in (0.75, 1.0, 1.5)], 0)
    return bool(np.min(side(-1) - side(1)) > 0.5 and np.max(laid_anew(P[:, 0], P[:, 1])) < STEP_OTHER)


def metro_wells():
    """The open stairs and ramps down to the m2 (from the last run of pipeline/metro): [(the opening, that and WELL_CLEAR round it, its ways in OSM)]"""
    f = ROOT / 'public/data/metro/metro.json'
    wells = [(LineString([w['a'], w['b']]), w['w'] / 2, set(w.get('osm', []))) for w in json.loads(f.read_text())['stairwells']] if f.exists() else []
    return [(l.buffer(half - 0.1, cap_style='flat'), l.buffer(half + WELL_CLEAR, cap_style='square'), ids) for l, half, ids in wells]


WELL_CLEAR = 1.2     # m
WELLS = metro_wells()


def off_metro_wells(walls):
    """(w18) no wall read from the survey along the edge of one of those, which have walls of their own: Jordils had one of 44 m in its ramp
    and one across its stair. (w19) Nor one mapped as the wall of the ramp itself (`osm` in wells.py). A wall that only passes beside one stays."""
    out = []
    for w in walls:
        i = w.get('id')
        survey = w['k'] not in ('portal', 'barrel') and (i is None or i == 'cliff' or str(i).startswith('street-'))
        num = re.match(r'(?:osm-)?(\d+)(?:-\d+)?$', str(i))     # a way, or a piece of one
        mapped = [num is not None and int(num[1]) in ids for _, _, ids in WELLS] if w['k'] not in ('portal', 'barrel') else []
        line = LineString(w['pts']) if (survey or any(mapped)) and len(w['pts']) > 1 else None
        cut = []
        for k, (hole, near, _) in enumerate(WELLS) if line is not None else []:
            own = bool(mapped) and mapped[k]
            if line.intersects(near if own else hole):
                parts = [g for g in shapely.get_parts(line.intersection(near)) if g.length and (own or g.intersects(hole))]
                cut += [sorted(line.project(Point(q)) for q in (g.coords[0], g.coords[-1])) for g in parts]
        if not cut:
            out.append(w)
            continue
        at = 0.0
        for a, b in sorted(cut) + [[line.length, line.length]]:
            if a - at >= MIN_RUN:
                out.append({**w, 'pts': [tuple(q) for q in substring(line, at, a).coords]})
            at = max(at, b)
    return out


EASE_ROOM, EASE_MOST, EASE_JOIN = (1.0, 1.5), 3.5, 0.6  # m; the second of the first: beside a stair, whose own slope next to the pulled ground makes the ledge


EASE_LEAST = 0.2      # m: at least off the line itself, where a way runs beside the wall and leaves no more room


# (w19) ends of walls whose levels are given (LEVELS: `ease_ends` leaves them alone), where the cut ran on across a path that is even in the laser:
# (x, z) of the end -> metres of it left uncut. All of them eased by rule made as many new ledges as it took away, so only where the robot stopped.
EASED = {
    (-917.4, -1141.9): 3.0,   # boston-echallens: the pavement at the head of the stairs
    (169.2, 736.9): 2.5,      # sud168_735: the path along the garden wall
    (408.4, -1218.0): 1.5,    # est408_-1224: the path over the garage's ramp
    (473.3, -46.7): 0.5,      # se465_-54: the pavement at its corner
    (769.1, -1254.5): 0.75,   # est770_-1264: the foot of the stairs
}


def ease_given(out):
    """Sets `x` at the ends in EASED; says which it did not find."""
    left = dict(EASED)
    for w in out:
        ends = [(w['p'][0], w['p'][1]), (w['p'][-4], w['p'][-3])]
        for e, q in enumerate(ends):
            for k in [k for k in EASED if w['k'] != 'barrel' and math.dist(k, q) < 0.3]:
                w['x'] = [EASED[k] if i == e else v for i, v in enumerate(w.get('x', (0, 0)))]
                left.pop(k, None)
    if left:
        print('EASED: no wall ends at', *left)


def ease_ends(out, lines, steps, rooms=(EASE_ROOM, (EASE_LEAST, EASE_LEAST))):
    """(w19) The game cuts the ground along a wall, cell by cell: past the wall's end the step runs on to the edge of its last 2 m cell.
    Where a way of `lines` passes there (its line less than EASE_ROOM from the cut), a rider met a ledge up to 2 m high across it.
    `steps`: which of them are stairs.
    `x` = [m, m]: so much of the wall's start and end is left uncut (src/world/walls/cut.js), at most EASE_MOST.
    `rooms`: tried one after the other. An end that is eased already stays so."""
    whole = [LineString([(w['p'][k], w['p'][k + 1]) for k in range(0, len(w['p']), 4)]) for w in out]
    walls, by = STRtree(whole), EASE_JOIN
    tree, res, org = STRtree(lines), META['res'], np.array([META['x0'], META['z0']])

    def crossed(a, b, room):  # by the cut that runs on from b, coming from a, to the edge of the cell
        u = (b - a) / np.hypot(*(b - a))
        g = (b - org) / res
        go = min([((math.floor(g[k]) + (u[k] > 0)) - g[k]) / u[k] for k in (0, 1) if abs(u[k]) > 1e-9])
        run = LineString([b, b + u * max(go, 0) * res])
        return any(lines[i].distance(run) < room[steps[i]] for i in tree.query(run.buffer(room[1])))

    for n, w in enumerate(out):
        # not under a bridge's end, where the street goes over the wall, nor where the levels are given; beside a tunnel's mouth not into it
        if w['k'] == 'barrel' or w.get('nt') or w.get('u') or w.get('id') in LEVELS:
            continue
        P, ease = [(w['p'][k], w['p'][k + 1]) for k in range(0, len(w['p']), 4)], list(w.get('x', (0, 0)))
        for e in (0, 1):
            if ease[e]:
                continue
            line = LineString(P[::-1] if e == 0 else P)
            end = Point(line.coords[-1])
            if any(i != n and out[i]['k'] != 'barrel' and whole[i].distance(end) < by for i in walls.query(end.buffer(by))):
                continue      # the next wall goes on from there: a gap in the cut would be a hole between them
            most = min(EASE_MOST, line.length - 0.3) if w['k'] != 'portal' else (line.length - w['open'][0]) / 2 - 0.2
            for d, room in ((d, room) for room in rooms for d in np.arange(0, most, 0.25)):
                b, a = (np.array(line.interpolate(line.length - d - q).coords[0]) for q in (0, 0.2))
                if not crossed(a, b, room):
                    ease[e] = round(float(d), 2)
                    break
        w.pop('x', None)
        if any(ease):
            w['x'] = ease
    return out


def outside_wells(walls, pts):
    """(w15) no generated wall round the hollow the survey makes of an underpass stair: the metro layer builds the pit
    with its own walls, the ground beside it is level (pipeline/terrain/level_wells.py)."""
    return [w for w in walls if not ((w.get('id') == 'cliff' or w['k'] in ('drop', 'bank')) and not w.get('nt')
                                     and np.mean([in_underpass(x, z) for x, z in pts(w)]) >= 0.5)]


def under_decks(walls):
    """(w19) A wall traced round a bridge's abutment ends where the ground comes up to the deck: there it would stand on the bridge, across the street (Pont Chauderon)."""
    out, n = [], 0
    for w in walls:
        if w.get('id') != 'cliff' or w['k'] in ('portal', 'barrel') or len(w['pts']) < 2:
            out.append(w)
            continue
        yb, yt = heights(w)
        ok = [not any(b - 0.3 < y < t + 0.1 for y in decks_at(x, z)) for (x, z), b, t in zip(w['pts'], yb, yt)]
        if all(ok):
            out.append(w)
            continue
        n += len(ok) - sum(ok)
        for k in range(len(ok)):
            if ok[k] and (k == 0 or not ok[k - 1]):
                e = next((j for j in range(k, len(ok)) if not ok[j]), len(ok))
                if e - k > 1:
                    out.append(dict(w, pts=w['pts'][k:e]))
    print(f'{n} m of wall on a bridge left out')
    return out


def off_stairs(d):
    """(w19) no wall in the opening of a stair or on its edge (pipeline/stairs/clear.py)"""
    sys.path.insert(0, str(ROOT / 'pipeline' / 'stairs'))
    from clear import clear
    return clear(d)


def no_wall():
    """→ (a, b) -> does a wall between the two stand in the opening of a stair, in a house, on a deck or beside the rails? (gaps.py)"""
    sys.path.insert(0, str(ROOT / 'pipeline' / 'stairs'))
    from clear import cheeks, openings
    pits = openings() + cheeks()
    tree = STRtree(pits)

    def taken(a, b):
        line = LineString([a, b])
        return (any(pits[i].intersection(line).length > 0.02 for i in tree.query(line)) or any(fps[i].intersection(line).length > 0.4 for i in fp_tree.query(line))
                or any(_bridges[i].intersects(line) for i in _bridge_tree.query(line)) or any(hole.intersects(line) for _, hole, _ in WELLS)
                or any(_all_lines[i].intersects(line) for i in _all_tree.query(line)) or any(on_metro(*q) is not None or rail_at(*q) is not None for q in (a, b)))
    return taken


# (w19) beside a drive without a name (yards, garages: 1,800 of them have measured edges now) only a step this high gets a wall; the files stay small
DRIVE_STEP = 1.6     # m
DRIVES = {f"street-{w['id']}{s}" for w in ROADS if w['kind'] == 'service' and not w.get('name') for s in 'lr'}


def main():
    if '--stairs' in sys.argv:  # only that rule, on the file as it is
        wall_pack.write(off_stairs(json.loads(gzip.decompress(OUT.read_bytes()))), OUT)
        return
    if '--eased' in sys.argv:   # only the ends in EASED, on the file as it is
        d = json.loads(gzip.decompress(OUT.read_bytes())); ease_given(d['walls'])
        wall_pack.write(d, OUT)
        return
    if '--gaps' in sys.argv:    # only the pieces of gap_faces.json, on the file as it is
        d = json.loads(gzip.decompress(OUT.read_bytes())); gaps.close(d['walls'], beside_edges, no_wall())
        wall_pack.write(d, OUT)
        return
    if '--welds' in sys.argv:   # only the slits between two walls that should meet, on the file as it is
        d = json.loads(gzip.decompress(OUT.read_bytes())); welds.weld(d['walls'], no_wall(), on_way)
        wall_pack.write(d, OUT)
        return
    if '--wells' in sys.argv:  # only that rule, on the file as it is (a full build moves other walls a little too)
        d = json.loads(gzip.decompress(OUT.read_bytes()))
        kept = outside_wells(d['walls'], lambda w: [(w['p'][k], w['p'][k + 1]) for k in range(0, len(w['p']), 4)])
        print(f"{len(d['walls']) - len(kept)} walls round underpass stairs dropped")
        if len(kept) < len(d['walls']):
            wall_pack.write({**d, 'walls': kept}, OUT)
        return
    heights_only = '--heights' in sys.argv
    if heights_only and OUT.exists():
        walls = []
        for w in json.loads(gzip.decompress(OUT.read_bytes()))['walls']:
            p = w['p']
            w['pts'] = [(p[k], p[k + 1]) for k in range(0, len(p), 4)]
            walls.append(w)
    else:
        spots = spot_walls()
        streets = street_walls(spots)
        # what the survey shows beats what was mapped by eye a metre beside it
        beside = STRtree([LineString(w['pts']).buffer(2.2, cap_style='flat') for w in streets + [w for w in spots if len(w['pts']) > 1 and not w.get('nt')]])
        clear = lambda x, z: not any(beside.geometries[i].contains(Point(x, z)) for i in beside.query(Point(x, z)))
        mapped = [r for w in osm_walls() for r in runs_from([(x, z, clear(x, z)) for x, z in w['pts']], w['k'], w['s'], id=w['id'])]
        walls = grown(joined(north.off_passages(off_metro_wells(outside_wells(dedupe(mapped + spots + streets, way_walls()), lambda w: w['pts'])))))
        for w in walls:
            if w['k'] not in ('portal', 'barrel') and not w.get('nt') and w.get('id') not in EXACT - {'cliff'}:
                w['pts'] = untangled(w['pts'])
                if str(w.get('id')).startswith('street-'):
                    w['pts'] = untangled(straight(w['pts']))
        laid_even(walls)
        HEADS[:] = [LineString(w['pts']) for w in walls if w['k'] == 'portal']
        walls = guarded([{k: v for k, v in w.items() if k != 'r'} for w in off_the_ways(on_a_step(one_per_step(once(walls))))])
        for w in walls:
            if w.get('id') in theatre.RAIL:
                w['r'] = 1
    HEADS[:] = [LineString(w['pts']) for w in walls if w['k'] == 'portal']
    if not heights_only:
        walls = ouchy.clear(under_decks(walls))
        sys.path.insert(0, str(ROOT / 'pipeline/shore'))
        from shore import along_parapet
        walls = [w for w in walls if w['k'] in ('portal', 'barrel') or w.get('nt') or not along_parapet(w['pts'])]      # the quay's parapet is drawn by the shore (w19)
    faces = [(LineString(w['pts'][k:k + 2]), n) for w in walls if w['k'] not in ('portal', 'barrel') and len(w['pts']) > 1
             for k, n in enumerate(normals(w['pts']) * w['s']) if k + 1 < len(w['pts']) and w['pts'][k] != w['pts'][k + 1]]
    _behind[:] = STRtree([f for f, _ in faces]), [n for _, n in faces]
    out, total = [], 0.0
    for w in walls:
        yb, yt = heights(w)
        P = w['pts']
        # w10 QA (gare-w10-03): no wall where the ground barely steps (one placed by hand stays: this ground steps because of it)
        if w['k'] not in ('portal', 'barrel') and (w.get('id') == 'cliff' or w.get('id') not in EXACT):
            step = (yt - (PARAPET if w['k'] == 'drop' else COPING)) - (yb + 0.4)
            if float(np.percentile(step, 75) if str(w.get('id')).startswith('street-') else np.median(step)) < (DRIVE_STEP if w.get('id') in DRIVES else 0.8):
                continue
        keep = range(len(P)) if w['k'] == 'barrel' else simplify(np.column_stack([np.asarray(P, float), yb, yt]), *((0.2, 0.45) if w.get('id') == 'cliff' else (0.1, 0.3)))
        if w['k'] not in ('portal', 'barrel') and str(w.get('id')).startswith(('street-', 'cliff')):
            keep = without_short(np.column_stack([np.asarray(P, float), yb, yt]), keep)
        ends = [P[k] for k in keep]
        if w['k'] not in ('portal', 'barrel') and not w.get('nt') and w.get('id') != 'cliff' and w.get('id') not in LASER_FACES and not w.get('g'):      # (off_the_ways; hidden by a front)
            ends = beside_ways_all(ends)
        flat = []
        for k, (x, z) in zip(keep, ends):
            a, b = grancy.clamp(w.get('id'), z, yb[k], yt[k])
            n = 2 if w['k'] in ('barrel', 'portal') else 1  # (a road lies on it; two headwalls in one line)
            flat += [round(x, n), round(z, n), round(float(a), n), round(float(b), n)]
        rec = {k: v for k, v in w.items() if k not in ('pts', 'p', 'm') and not k.startswith('_')}
        rec.pop('l', None)
        if not w.get('u') and not w.get('nt') and (None not in LEVELS.get(w.get('id'), (None,)) or w.get('id') in SPOT_TOP and w['id'] in SPOT_FOOT):
            rec['l'] = 1                            # (w19) both levels were set by hand: the ground right beside it takes them (terraces.given)
        if w.get('id') in OPEN_BELOW or w.get('id') in grancy.OVER:
            rec['o'] = 2 if w['id'] in ROOM_BELOW else 1
        rec['p'] = flat
        if w['k'] == 'barrel':
            rec['dig'] = dig(P, yt, w['open'][0] / 2, 'into' not in w)
        if w['k'] not in ('portal', 'barrel'):
            reuse = heights_only and isinstance(w.get('b'), list) and len(w['b']) == len(P)
            bk = np.asarray(w['b'], float) if reuse else np.zeros(len(P)) if w.get('u') else backfill(w)
            rec['b'] = [round(float(bk[k]), 1) for k in keep]
        out.append(rec)
        total += sum(math.dist(a, b) for a, b in zip(P, P[1:]))
    past = [w for w in ways if w['ground'] and not w['w'].get('area') and not w['w'].get('indoor')]
    ease_ends(out, [LineString(w['pts']) for w in past], [w['kind'] == 'steps' for w in past])
    OUT.parent.mkdir(parents=True, exist_ok=True)
    kinds = {}
    for w in out:
        kinds[w['k']] = kinds.get(w['k'], 0) + 1
    d = off_stairs({'version': 1, 'source': 'OpenStreetMap contributors (ODbL); swissALTI3D (c) swisstopo', 'walls': out})
    # the ends that rule made, too: off the line of the stair they stop at, no further (its opening needs no slope beside it)
    ease_ends(d['walls'], [LineString(w['pts']) for w in past], [w['kind'] == 'steps' for w in past], ((EASE_LEAST, EASE_LEAST),))
    ease_given(d['walls'])
    gaps.close(d['walls'], beside_edges, no_wall())         # the pieces missing between two walls, measured (after all that takes walls away)
    welds.weld(d['walls'], no_wall(), on_way)    # ...and the slits of a few decimetres between two that should meet
    gaps.thin(d['walls'])                        # ...and once more the points that nothing needs: cuts and pieces put on have left some (w28)
    railings.mark(d['walls'], walk_on_top)       # what the laser and the map show on the others: last, it must not move a wall
    crests.mark(d['walls'], led_over)            # ...and how high its stone really stands there
    for w in d['walls']:
        if w.get('id') in yards.CREST:
            crests.level(w, yards.CREST[w['id']])
    stone.finish(d['walls'])                     # what each is made of: walls that meet are of one stone
    wall_pack.write(d, OUT)
    print(f'{len(out)} walls {kinds}, {total:.0f} m -> {OUT} ({OUT.stat().st_size} B)')


if __name__ == '__main__':
    main()
