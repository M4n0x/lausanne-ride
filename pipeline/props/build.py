#!/usr/bin/env python3
"""Street furniture: OSM + roads.json -> public/data/props/props.json (local frame, decimetres)."""
import gzip, json, math, pathlib, struct, subprocess, sys, tempfile
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, MultiPoint, MultiPolygon, Point, Polygon
from shapely import prepare
from shapely.ops import unary_union
from shapely.ops import nearest_points, substring
from scipy.spatial import cKDTree
from shapely.strtree import STRtree

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'metro'))
from wells import OPEN, UNDERPASSES, in_underpass  # noqa: E402
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'roads'))
import older  # noqa: E402  (places as they were before their building works)
sys.path.append(str(pathlib.Path(__file__).resolve().parents[1] / 'traffic'))
from routes import load_routes  # noqa: E402
ROUTES, ROUTE_NODES = load_routes()
assert ROUTES, 'data-raw/traffic/tl_routes.json is missing (the query: pipeline/traffic/routes.py)'      # (without it all stops lose their line numbers)
import street as cross  # noqa: E402  (the real kerbs)
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / 'walls'))
import north  # noqa: E402
import northwest  # noqa: E402
import southwest  # noqa: E402
import west  # noqa: E402
import corners as corner_walls  # noqa: E402
LAID_ANEW = west.MOVED | northwest.MOVED | southwest.MOVED | north.MOVED | corner_walls.MOVED     # walls placed by hand: the walls layer draws them

ROOT = pathlib.Path(__file__).resolve().parents[2]
OSM = older.elements(json.load(open(ROOT / 'data-raw/osm/osm.json'))['elements'])      # (the Place de la Gare as in 2020)
ROADS = json.load(open(ROOT / 'public/data/roads/roads.json'))['ways']
META = json.load(open(ROOT / 'public/data/terrain/meta.json'))
HF = np.fromfile(ROOT / 'public/data/terrain/height.bin', '<u2').reshape(META['rows'], META['cols']) * META['scale'] + META['offset']
TR = Transformer.from_crs(4326, 2056, always_xy=True)

XMAX, ZMAX = 1245, 1495
WALL_MARGIN = 0.55     # clearance beyond the half width of every way (rider radius + corner cutting)
WALL_MIN = 1.7         # minimum wall/fence distance from any centreline (narrow footways)
BESIDE_MARGIN, BESIDE_MIN = 0.12, 1.05   # a piece that runs along the way: at its edge, as the retaining walls (w19: robot over 740 km, no more stuck spots than with 0.55 / 1.7, 628 more pieces)
POST_CLEAR = 1.2       # posts keep this far from every centreline
DOCK_CLEAR = 1.5       # free space around dock row, bikes and terminal
PIECE = 3.0            # wall / fence piece length (m)
LAMP_STEP = 30.0
FOOT = {'footway', 'path', 'pedestrian', 'steps', 'platform', 'corridor', 'elevator', 'cycleway', 'bus_stop'}


def local(lat, lon):
    e, n = TR.transform(lon, lat)
    return e - 2538250, 1151750 - n


def geom(el):
    return [local(p['lat'], p['lon']) for p in el.get('geometry', [])]


def pos(el):
    if el['type'] == 'node':
        return local(el['lat'], el['lon'])
    g = geom(el)
    if len(g) >= 4 and g[0] == g[-1]:
        c = Polygon(g).centroid
        return c.x, c.y
    return tuple(np.mean(g, axis=0))


def inside(x, z):
    return abs(x) <= XMAX and abs(z) <= ZMAX


def height(x, z):
    i = min(max(int(round((x - META['x0']) / META['res'])), 0), META['cols'] - 1)
    j = min(max(int(round((z - META['z0']) / META['res'])), 0), META['rows'] - 1)
    return float(HF[j, i])


def height_at(x, z):
    fx, fz = (x - META['x0']) / META['res'], (z - META['z0']) / META['res']
    i = min(max(int(fx), 0), META['cols'] - 2)
    j = min(max(int(fz), 0), META['rows'] - 2)
    a, b = fx - i, fz - j
    return float((HF[j, i] * (1 - a) + HF[j, i + 1] * a) * (1 - b) + (HF[j + 1, i] * (1 - a) + HF[j + 1, i + 1] * a) * b)


def rect_relief(x, z, h, u0, u1, v0, v1, step=0.35):
    """Ground height range over a rectangle in the item's frame (u along its right axis, v towards its back; -v = front)."""
    c, s = math.cos(math.radians(h)), math.sin(math.radians(h))
    us = np.linspace(u0, u1, max(2, int(math.ceil((u1 - u0) / step)) + 1))
    vs = np.linspace(v0, v1, max(2, int(math.ceil((v1 - v0) / step)) + 1))
    ys = [height_at(x + u * c - v * s, z + u * s + v * c) for u in us for v in vs]
    return max(ys) - min(ys)


BENCH_RELIEF = 0.3     # m over the bench and the place for your feet: steeper is a bank, not a seat
TABLE_RELIEF = 0.45    # m over a terrace table and its chairs (old-town terraces do stand on gentle slopes)
FACADE_GAP = 0.6       # m between a signal / sign pole and any facade (the heads overhang the pole)


# ---- ways (tunnels are not rideable at ground level); a surveyed street is the line midway between its kerbs, with its half width along it
def street_line(w):
    pts, halfs = cross.middle(w)
    cum = np.r_[0, np.cumsum(np.hypot(*np.diff(pts, axis=0).T))]
    return dict(line=LineString(pts), half=float(np.max(halfs)), halfs=halfs, cum=cum, street=cross.outline(w) if w.get('e') else None)


def reverse(w):
    return dict(w, line=LineString(list(w['line'].coords)[::-1]), halfs=w['halfs'][::-1], cum=w['cum'][-1] - w['cum'][::-1])


def half_at(w, s):
    return float(np.interp(s, w['cum'], w['halfs']))


ways = []
for w in ROADS:
    if w['tunnel'] or len(w['pts']) < 4:
        continue
    ways.append(dict(street_line(w), kind=w['kind'], bridge=w['bridge'], indoor=w.get('indoor', False), name=w.get('name'),
                     pavement=w.get('footway') == 'sidewalk',
                     area=bool(w.get('area')),      # (the outline of a square, nobody rides along it)
                     deck=(LineString(np.reshape(w['pts'], (-1, 2))), w['ys']) if w['bridge'] and w.get('ys') else None))
way_tree = STRtree([w['line'] for w in ways])
MAXHALF = max(w['half'] for w in ways)


HEADROOM = 2.3         # m


def passes(w, g):
    """Nobody on this way meets what stands at g: the way is only the outline of a square, or a bridge high over it (the railing of the lane under the
    Passerelle Lucy-Dutoit had a gap of 7 m, report 21)."""
    if w['area'] or w['deck'] is None:
        return w['area']
    line, ys = w['deck']
    at = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(line.coords), axis=0).T))]
    s = np.arange(0, line.length + 0.25, 0.25)
    d = np.array([line.interpolate(v).distance(g) for v in s])
    level = np.interp(s[d <= max(d.min(), w['half'] + 0.3)], at, ys).min()      # (of the part beside g: the stairs from that footbridge wind down onto the lane)
    x, z = g.centroid.x, g.centroid.y                                           # (on the edge of a terrace: its upper level)
    return level - max(height(x + a, z + b) for a in (-2, 0, 2) for b in (-2, 0, 2)) > HEADROOM


def near_ways(g, extra):
    """(way, distance from its line to g); way['half'] is the half width right there"""
    for i in way_tree.query(g.buffer(MAXHALF + extra)):
        w = ways[i]
        if w['street'] is None:
            yield w, w['line'].distance(g)
            continue
        half, d = half_at(w, w['line'].project(nearest_points(w['line'], g)[0])), w['street'].distance(g)      # (m to its kerb, not to the round end of a wide mouth)
        yield dict(w, half=half), half + d if d > 0 else min(w['line'].distance(g), half)


def bends():
    """The outer corner of a sharp bend as the game draws it: its cross-section there is square to the line from the point before it to the next one
    (src/world/roads/edges.js middle()), up to 0.35 m further out than the rounded outline. A railing stood in it (-512, 572)."""
    for w in ROADS:
        if not w.get('e') or w['tunnel'] or w['bridge'] or len(w['pts']) < 6:
            continue
        c = cross.of(w)
        d = np.diff(c.p, axis=0) / np.maximum(np.hypot(*np.diff(c.p, axis=0).T), 1e-6)[:, None]
        for i in np.flatnonzero((d[:-1] * d[1:]).sum(1) < 0.82) + 1:
            u, v, m, l, r = d[i - 1], d[i], c.p[i + 1] - c.p[i - 1], c.kerb(c.cum[i], -1), c.kerb(c.cum[i], 1)
            if np.hypot(*m) > 0.3:
                yield MultiPoint([c.p[i] + o + t * np.array([-n[1], n[0]]) for n, o in ((m / np.hypot(*m), 0 * u), (u, -0.5 * u), (v, 0.5 * v)) for t in (-l, r)]).convex_hull


STREETS = [cross.outline(w) for w in ROADS if w.get('e') and not w['tunnel'] and not w['bridge']] + [f[0] for f in cross.fillets()] + list(bends())      # (w19: with the asphalt at rounded corners)
street_tree = STRtree(STREETS)
end_tree = STRtree(cross.ends(ROADS))      # (w20) and the asphalt in which they end: nothing goes there by rule, only what is mapped there (rows of bollards that close a street)


def on_street(x, z, r=0.0, ends=True):
    """within r m of a surveyed carriageway, or on it"""
    return len(street_tree.query(Point(x, z), 'dwithin', r)) > 0 or ends and len(end_tree.query(Point(x, z), 'dwithin', r)) > 0


DOCKS = []
for d in json.load(open(ROOT / 'public/data/docks/docks.json'))['docks']:
    # mirrors src/world/docks/layout.js
    h, half, lean = d['heading'], (d['capacity'] - 1) * d.get('step', 0.9) / 2, math.tan(d.get('slant', 0)) * 1.9
    u, n = (math.sin(h), -math.cos(h)), (math.cos(h), math.sin(h))
    at = lambda a, b: (d['x'] + u[0] * a + n[0] * b, d['z'] + u[1] * a + n[1] * b)
    DOCKS.append(Polygon([at(-half - 1.5, -0.35), at(half + 0.4, -0.35), at(half + 0.4 + lean, 1.9), at(-half - 1.5 + lean, 1.9)]))


# spots where tools/robot.mjs still got stuck (square crossings, way-to-way links): keep them clear
CLEAR_FILE = ROOT / 'pipeline/props/clear.json'
CLEAR = [Point(p) for p in json.loads(CLEAR_FILE.read_text())] if CLEAR_FILE.exists() else []
CLEAR_R = 2.5


# every dock spawn: chase camera behind and 14 m ahead stay free
SPAWNS = []
for d in json.load(open(ROOT / 'public/data/docks/docks.json'))['docks']:
    sp = d['spawn']
    fx, fz = math.sin(sp['heading']), -math.cos(sp['heading'])
    SPAWNS.append(LineString([(sp['x'] - fx * 7, sp['z'] - fz * 7), (sp['x'] + fx * 14, sp['z'] + fz * 14)]))


def near_dock(g, size=0.0, spots=True):
    """g (grown by `size`) comes within DOCK_CLEAR of a dock (`spots`: or of a spot to keep clear)."""
    return (any(r.distance(g) < DOCK_CLEAR + size for r in DOCKS)
            or any(l.distance(g) < 1.3 + size for l in SPAWNS)
            or spots and any(c.distance(g) < CLEAR_R + size for c in CLEAR))


def in_corridor(g, margin, vehicles_only=False, minimum=0.0):
    for w, d in near_ways(g, max(margin, minimum)):
        if vehicles_only and w['kind'] in FOOT:
            continue
        if d < max(w['half'] + margin, minimum):
            return True
    return False


def in_the_way(g):
    """Does a piece of a mapped wall or fence hold up a rider? One that runs along a way may stand right at its edge, as the retaining walls do; one
    across or at the end of a way leaves room to cut the corner."""
    (ax, az), (bx, bz) = g.coords[0], g.coords[-1]
    L = math.hypot(bx - ax, bz - az)
    for w, d in near_ways(g, WALL_MIN):
        if passes(w, g):                                       # (a square ends at its railing: report 55)
            continue
        s = w['line'].project(g.interpolate(0.5, normalized=True))
        p, q = w['line'].interpolate(max(s - 0.5, 0)), w['line'].interpolate(min(s + 0.5, w['line'].length))
        along = 1.0 < s < w['line'].length - 1.0 and abs((q.x - p.x) * (bx - ax) + (q.y - p.y) * (bz - az)) > 0.94 * L * math.hypot(q.x - p.x, q.y - p.y)
        margin, least = (BESIDE_MARGIN, BESIDE_MIN) if along else (WALL_MARGIN, WALL_MIN)
        if d < max(w['half'] + margin, least):
            return True
    return len(street_tree.query(g, 'dwithin', 0.05)) > 0     # (its real kerbs: a street gets wider towards a corner than its half width says)


def centre_dist(x, z, at_kerb=False):
    """at_kerb: a slim pole at the edge of a pavement: 0.45 m beside the line people walk on is enough there"""
    return min((d + 0.6 if at_kerb and w['pavement'] else d for w, d in near_ways(Point(x, z), 12)), default=99.0)


def nearest_way(x, z, vehicles_only=False, reach=25):
    p = Point(x, z)
    best = None
    for w, d in near_ways(p, reach):
        if vehicles_only and w['kind'] in FOOT:
            continue
        if best is None or d < best[1]:
            best = (w, d)
    if not best:
        return None
    q = best[0]['line'].interpolate(best[0]['line'].project(p))
    return best[0], best[1], q.x, q.y


def heading_to(x, z, tx, tz):
    return math.degrees(math.atan2(tx - x, -(tz - z))) % 360


buildings = [Polygon(geom(e)) for e in OSM if e['type'] == 'way' and 'building' in e.get('tags', {})
             and e['tags'].get('amenity') != 'shelter' and e['tags']['building'] != 'roof' and len(e.get('geometry', [])) >= 4]
b_tree = STRtree(buildings)


def in_building(x, z):
    p = Point(x, z)
    return in_underpass(x, z, 0.3, OPEN) or any(buildings[i].contains(p) for i in b_tree.query(p))  # (w15, w19) nor in an open stairwell, the metro's included


def nudge_off_road(x, z, clear):
    """Move a point off vehicle carriageways; None if it cannot be done."""
    for _ in range(2):
        n = nearest_way(x, z, vehicles_only=True, reach=4)
        if not n or n[1] >= n[0]['half'] + clear:
            return x, z
        w, d, qx, qz = n
        if d < 0.05:
            return None
        k = (w['half'] + clear + 0.05) / d
        x, z = qx + (x - qx) * k, qz + (z - qz) * k
    return None


def underground(t):
    return t.get('indoor') == 'yes' or t.get('location') in ('indoor', 'underground') or str(t.get('layer', '0')).startswith('-')


# where the game draws lawn (1 m cells)
GRASS = np.frombuffer(gzip.decompress((ROOT / 'public/data/grass/mask.bin.gz').read_bytes()), np.uint8, 2500 * 3000).reshape(3000, 2500)


def on_grass(x, z, r=1):
    i, j = int(x + 1250), int(z + 1500)
    return bool(GRASS[max(j - r, 0):j + r + 1, max(i - r, 0):i + r + 1].any())


stats = {}
points = {k: [] for k in ('lamp', 'bench', 'fountain')}
tagged = [e for e in OSM if e.get('tags')]

# (w19) the slab of the tram and the platforms of its stops: posts of the time before stood in the middle of it (metro/build.py tram_bed)
_tram = next((l for l in json.loads((ROOT / 'public/data/metro/metro.json').read_text())['lines'] if l['kind'] == 'tram' and l.get('bed')), None)
TRAM = Polygon()
if _tram:
    _mid = LineString([b[:2] for b in _tram['bed']])
    TRAM = _mid.buffer(3.7, cap_style='flat')
    for _x, _z in _tram['platforms']:
        _s = _mid.project(Point(_x, _z))
        TRAM = TRAM.union(LineString([_mid.interpolate(_s + d) for d in (-27, -14, 0, 14, 27)]).buffer(8.5, cap_style='flat'))
prepare(TRAM)


def on_tram(x, z, r=0.0):
    return TRAM.dwithin(Point(x, z), r)


# ---- lamps: OSM, then every LAMP_STEP along the major roads
lamps = []  # (x, z, heading)
ROUND, DOMES = cross.roundabouts(), cross.domes()


def on_island(x, z):
    """In the middle of a roundabout (roads/roundabouts.json): only its own mast stands there. Of a small one with a low dome: nothing, nor on the way round it."""
    return any(math.hypot(x - q['at'][0], z - q['at'][1]) < q['ring'] for q in ROUND) or any(math.hypot(x - q['at'][0], z - q['at'][1]) < q['out'] for q in DOMES)


def lamp_ok(x, z):
    return not on_island(x, z) and not on_tram(x, z, 0.1) and inside(x, z) and not on_street(x, z, 0.2) and centre_dist(x, z, True) > POST_CLEAR and not near_dock(Point(x, z), 0.2) and not in_corridor(Point(x, z), 0.2, vehicles_only=True) and not in_building(x, z)


DECKS = [np.reshape(b['stations'], (-1, 5)) for b in json.loads((ROOT / 'public/data/roads/bridges.json').read_text())['structures']]    # x, z, height, left edge, right edge


def under_bridge(x, z):
    """More than 2.5 m under a bridge's deck: no lamp is made up there (w20: one stood in the middle of an arch of the Grand-Pont)."""
    for q in DECKS:
        k = int(np.hypot(q[:, 0] - x, q[:, 1] - z).argmin())
        if math.hypot(q[k, 0] - x, q[k, 1] - z) < max(-q[k, 3], q[k, 4]) + 1 and height(x, z) < q[k, 2] - 2.5:
            return True
    return False


for e in tagged:
    if e['type'] == 'node' and e['tags'].get('highway') == 'street_lamp' and not underground(e['tags']):
        x, z = cross.off_corner(*pos(e), 0.35)
        if lamp_ok(x, z):
            n = nearest_way(x, z)
            lamps.append((x, z, heading_to(x, z, n[2], n[3]) if n else 0))
stats['lamps_osm'] = len(lamps)
PETIT = json.loads((ROOT / 'pipeline/props/petit-chene.json').read_text())    # Rue du Petit-Chêne: lamps and bollards that no map has (w19, report 126)
PETIT_LINE = LineString(PETIT['line'])
for x, z, _ in PETIT['lamps']:
    n = nearest_way(x, z)
    L = math.dist((x, z), n[2:4]) or 1
    # (the lane of the game is wider than the real one there: a lamp steps out to its edge)
    q = next((q for d in np.arange(0, 4.6, 0.3) for q in [(round(x + (x - n[2]) / L * d, 2), round(z + (z - n[3]) / L * d, 2))] if lamp_ok(*q)), None)
    if q and all(math.dist(q, l[:2]) > 7 for l in lamps):
        lamps.append((*q, heading_to(*q, n[2], n[3])))
    else:
        print('Petit-Chêne: no room for the lamp at', x, z)
# (w20x) lamps the laser shows where the map has none: they stand before one is made up near them (posts.json, no "from")
SEEN_POSTS = json.loads((ROOT / 'pipeline/props/posts.json').read_text())
for q in SEEN_POSTS:
    if q['k'] == 'lamp' and 'from' not in q:
        lamps.append((*q['to'], heading_to(*q['to'], *nearest_way(*q['to'])[2:4])))
grid = {}


def crowded(x, z, r):
    ix, iz = int(x // 32), int(z // 32)
    return any(math.hypot(x - a, z - b) < r for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b in grid.get((ix + i, iz + j), []))


def put(x, z):
    grid.setdefault((int(x // 32), int(z // 32)), []).append((x, z))


for x, z, _ in lamps:
    put(x, z)
for w in ways:
    if w['kind'].split('_')[0] not in ('primary', 'secondary', 'tertiary') or w['bridge'] or w['indoor']:
        continue
    line, side = w['line'], 1
    s = min(8.0, line.length / 2)
    while s < line.length:
        a, b, c = line.interpolate(max(s - 1, 0)), line.interpolate(min(s + 1, line.length)), line.interpolate(s)
        L = math.hypot(b.x - a.x, b.y - a.y) or 1
        nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
        for sd, off in ((side, 0.45), (-side, 0.45), (side, 2.6)):
            x, z = c.x + nx * sd * (half_at(w, s) + off), c.y + nz * sd * (half_at(w, s) + off)
            if lamp_ok(x, z) and not crowded(x, z, 19) and not under_bridge(x, z):
                lamps.append((x, z, heading_to(x, z, c.x, c.y)))
                put(x, z)
                break
        side = -side
        s += LAMP_STEP
points['lamp'] = lamps

# ---- fountains: basins mapped as areas first, then nodes (merged when close)
# (w19: a basin whose outline is no circle is drawn with it by the shore layer, pipeline/shore; its place stays taken)
sys.path.insert(0, str(ROOT / 'pipeline' / 'shore'))
from shore import OUTLINED, along_parapet, beside_parapet, open_edge  # noqa: E402
fountains = []  # (x, z, r, style) style 0 = trough of stone, 2 = Fontaine de la Justice, 3 = low pool, 4 = has a model of its own, 5 = the same with jets one hears from afar, 6 = drinking tap
# (w28, report 157) the fountains one knows one by one: laser and photos. Each has its own model, which stands among the things of the parks below (src/world/props/fountains.js); they come first, the others keep clear.
# What the map has as drinking water besides is one of the town's taps, a slim post; `troughs`: a basin nobody has seen a picture of; `gone`: laser and aerial photo show that there is none (or it stands beside)
WELLS = json.loads((ROOT / 'pipeline/props/fountains.json').read_text())
_known = {i for o in WELLS['things'] for i in o['osm']} | set(WELLS['gone'])
osm_id = lambda e: e['type'][0] + str(e['id'])
fountains += [(*o.get('at', (o['x'], o['z'])), o['r'], o['style']) for o in WELLS['things']]


def add_fountain(x, z, r):
    if not inside(x, z) or in_building(x, z):
        return
    if any(math.hypot(x - a, z - b) < max(4, r + rr) for a, b, rr, _ in fountains):
        return
    p = nudge_off_road(x, z, r)
    # (w19) a real fountain stays, also on a spot kept clear of the furniture that is ours to place: it leaves the paths free (`beside_path`)
    if p and not near_dock(Point(p), r, spots=False):
        fountains.append((p[0], p[1], r, 1 if r > 3.0 else 0))
    else:
        stats['fountains_left_out'] = stats.get('fountains_left_out', 0) + 1


for e in tagged:
    t = e['tags']
    if e['type'] == 'way' and t.get('amenity') == 'fountain' and not underground(t) and e['id'] not in OUTLINED and e['id'] not in (342163956, 360123302) and osm_id(e) not in _known:   # (the pool of Les Jardins: venues layer; the niche at the gate of Mon-Repos: gates.json)
        if e['id'] not in (140773248, 920649115):      # (the Fontaine de la Justice; the pool of Unplugged)
            if inside(*pos(e)):
                print('a fountain on the map nobody has looked at:', e['id'], pos(e))
                stats['fountainsUnknown'] = stats.get('fountainsUnknown', 0) + 1
            continue
        g = geom(e)
        if len(g) >= 4:
            x, z = pos(e)
            add_fountain(x, z, min(max(math.sqrt(Polygon(g).area / math.pi), 0.8), 9.0))


BASINS = [Polygon(geom(e)).buffer(0) for e in tagged if e['type'] == 'way' and e['id'] in OUTLINED and len(geom(e)) >= 4]


def beside_path(x, z, r, reach=4.0):
    """The nearest place (within `reach`) where a thing of radius r leaves every footpath free: r beyond the path's
    edge (of paths wider than 5 m, 2.5 m from the centreline). The mapped point when there is none."""
    def free_(a, b):
        return (inside(a, b) and not in_building(a, b) and all(math.hypot(a - fx, b - fz) >= max(4, r + fr) for fx, fz, fr, _ in fountains)
                and all(d >= min(w['half'], 2.5) + r + 0.15 for w, d in near_ways(Point(a, b), r + 0.2)))
    if free_(x, z):
        return x, z
    for d in np.arange(0.5, reach + 0.01, 0.5):
        for a in range(0, 360, 20):
            p = x + d * math.cos(math.radians(a)), z + d * math.sin(math.radians(a))
            if free_(*p) and abs(height_at(*p) - height_at(x, z)) < 0.5:
                return p
    return x, z


# (11878824636: a tap at the rim of the Olympic Museum's fountain, drawn with it: src/world/shore/olympic.js)
TAPS = []
for kind in ('fountain', 'drinking_water'):
    for e in tagged:
        if e['type'] == 'node' and e['id'] != 11878824636 and osm_id(e) not in _known and e['tags'].get('amenity') == kind and not underground(e['tags']) and not any(b.distance(Point(pos(e))) < 1 for b in BASINS):
            if osm_id(e) in WELLS['troughs'] or kind == 'fountain' and osm_id(e) not in WELLS['taps']:
                add_fountain(*beside_path(*pos(e), 0.9), 0.65)
                continue
            p = beside_path(*pos(e), 0.25)
            if not inside(*p) or in_building(*p) or near_dock(Point(p), 0.3, spots=False) or any(math.hypot(p[0] - a, p[1] - b) < r + 0.6 for a, b, r, _ in fountains):
                stats['fountains_left_out'] = stats.get('fountains_left_out', 0) + 1
                continue
            w = nearest_way(*p, reach=30)      # (one drinks from the side of the path)
            TAPS.append({'k': 'drinkTap', 'x': p[0], 'z': p[1], 'h': heading_to(*p, w[2], w[3]) if w else 0, 's': None, 'row': len(fountains)})
            fountains.append((*p, 0.3, 6))
# (w15) a basin mapped on the parapet of an underpass stair (the Kiosque at Saint-François) stands beside it, not in it
for i, (x, z, r, s) in enumerate(fountains):
    for w in UNDERPASSES:
        (ax, az), (bx, bz) = w['a'], w['b']
        L = math.hypot(bx - ax, bz - az)
        tx, tz = (bx - ax) / L, (bz - az) / L
        u, v = (x - ax) * tx + (z - az) * tz, (z - az) * tx - (x - ax) * tz
        out = w['w'] / 2 + r + 0.05 - abs(v)
        if s < 4 and -r < u < L + r and out > 0:
            fountains[i] = (x - tz * math.copysign(out, v), z + tx * math.copysign(out, v), r, s)
# the pool of Unplugged (statues.json): round, low, no column; the instruments stand in it (laser 2025: rim 0.44 m, radius 3 to 4 m)
fountains = [(x, z, 3.4, 3) if math.hypot(x + 491.2, z + 807.4) < 2 else (x, z, r, s) for x, z, r, s in fountains]
points['fountain'] = fountains

# ---- benches
CARD = dict(N=0, NNE=22, NE=45, ENE=67, E=90, ESE=112, SE=135, SSE=157, S=180, SSW=202, SW=225, WSW=247, W=270, WNW=292, NW=315, NNW=337)


def lake_near(x, z):
    """Heading to the nearest lake point within 70 m, else None."""
    for d in (15, 30, 50, 70):
        for a in (180, 157, 202, 135, 225, 90, 270, 45, 315, 0):
            if height(x + d * math.sin(math.radians(a)), z - d * math.cos(math.radians(a))) <= META['lakeLevel'] + 0.05:
                return a
    return None


# (w19) Place de la Riponne: its garden lies behind a paling since 2025 (cover/riponne.json); the map still has the benches and the bin that stood along it
# Place du Tunnel (w19): every seat there since 2024 is in tunnel.json; the map has the same ones a few metres off, as benches of the usual kind
TUNNEL_SQUARE = MultiPolygon([Polygon([(38, -1246), (62, -1202), (72, -1200), (108, -1247), (98, -1256), (70, -1252)]), Polygon([(53, -1304), (57, -1305), (69, -1291), (65, -1287)])])
RIPONNE_GARDEN = Polygon(next(q['p'] for q in json.loads((ROOT / 'pipeline/cover/riponne.json').read_text())['pieces'] if q['k'] == 'bed'))

for e in tagged:
    t = e['tags']
    if t.get('amenity') != 'bench' or 'artwork_type' in t or underground(t):      # (one is a sculpture to sit on: parks.json has it)
        continue
    x, z = pos(e)
    if not inside(x, z) or in_building(x, z) or height(x, z) <= META['lakeLevel'] + 0.05 or RIPONNE_GARDEN.contains(Point(x, z)) or TUNNEL_SQUARE.contains(Point(x, z)):
        continue
    p = nudge_off_road(x, z, 0.5)
    if not p:
        continue
    x, z = p
    d = str(t.get('direction', ''))
    n = nearest_way(x, z)
    if d in CARD:
        h = CARD[d]
    elif d.replace('.', '', 1).isdigit():
        h = float(d) % 360
    else:
        lake = lake_near(x, z)
        if lake is not None:
            h = lake
        elif n:
            h = heading_to(x, z, n[2], n[3])
        else:
            h = 180
    # a bench mapped on top of a path centreline is moved to its edge
    if n and n[1] < min(n[0]['half'], 1.5) * 0.8:
        k = math.radians(h)
        off = min(n[0]['half'], 1.5)
        x, z = x - math.sin(k) * off, z + math.cos(k) * off
    if not near_dock(Point(x, z), 0.95):
        points['bench'].append((x, z, h))

# Place de la Madeleine (report 127): the benches the map has not, on the gravel along the south edge, on the palace's side and at the bank (laser of 2025, photos of 2020)
for x, z, h in ((-43.2, -956.0, 13), (-46.6, -956.9, 13), (-50.0, -957.7, 13), (-54.9, -958.7, 13), (-43.8, -977.9, 205), (-20.1, -968.7, 253)):
    if all(math.dist((x, z), p[:2]) > 2 for p in points['bench']):
        points['bench'].append((x, z, h))

# Avenue du Tribunal-Federal (report 148): two benches beside each round shrub in the strip of lawn, their backs to the street (photo of 2023); the map has them up to a metre off
for q in json.loads((ROOT / 'pipeline/cover/tribunal.json').read_text())['pieces']:
    if q['n'] == 'place of two benches and a round shrub':
        a, b, d = np.array(q['p'][0]), np.array(q['p'][1]), np.array(q['p'][-1])      # street side: both ends; path side: the first
        two = [a + (b - a) * k + (d - a) * .23 for k in (1 / 6, 5 / 6)]
        points['bench'] = [p for p in points['bench'] if all(math.dist(p[:2], v) > 2 for v in two)] + [(*map(float, v), round(math.degrees(math.atan2(d[0] - a[0], a[1] - d[1])) % 360, 1)) for v in two]

# ---- bus shelters: measured one by one on the laser points of 2025 (w20z), shelters.json. What the maps have in their place gives way to them.
SHELTER_KINDS = ['city', 'pully', 'small', 'canopy']                                # src/world/props/shelter-plan.js
SHELTERS = json.loads((ROOT / 'pipeline/props/shelters.json').read_text())['shelters']


def shelter_uv(s, x, z):
    """(x, z) along a shelter (to the right of somebody who waits in it) and across it (towards its back), from the middle of its roof"""
    a = math.radians(s['h'])
    c, k, dx, dz = math.cos(a), math.sin(a), x - s['at'][0], z - s['at'][1]
    return dx * c + dz * k, -dx * k + dz * c


def shelter_at(s, u, v):
    a = math.radians(s['h'])
    c, k = math.cos(a), math.sin(a)
    return s['at'][0] + u * c - v * k, s['at'][1] + u * k + v * c


for s in SHELTERS:                       # two roofs in line: at which end of this one the other follows
    s['joined'] = ''
    for t in SHELTERS:
        (u, v), turn = shelter_uv(s, *t['at']), abs((s['h'] - t['h'] + 180) % 360 - 180)
        if t is not s and turn < 6 and abs(v) < 1.5 and abs(u) - (s['l'] + t['l']) / 2 < 1:
            s['joined'] = 'r' if u > 0 else 'l'
    s['desk'] = s.get('desk', s['kind'] in ('city', 'pully')) and s['joined'] != 'r'                # a ticket machine and a bin beside its right end (shelter-plan.js)


def in_shelter(x, z, r=0.0):
    """the shelter within r of (x, z), if there is one: its roof, its ticket machine and bin. (Under the long canopy things may stand.)"""
    for s in SHELTERS:
        if abs(x - s['at'][0]) < s['l'] + 2 and abs(z - s['at'][1]) < s['l'] + 2 and s['kind'] != 'canopy':
            (u, v), a, b = shelter_uv(s, x, z), s['l'] / 2, s['w'] / 2
            if abs(u) < a + r and abs(v) < b + r or s['desk'] and 0 < u < a + 1 + r and b - 0.9 - r < v < b - 0.3 + r:
                return s
    return None


def at_desk(x, z, r):
    """within r of the ticket machine and the bin that a shelter brings along"""
    return any(math.dist((x, z), shelter_at(s, s['l'] / 2 + u, s['w'] / 2 - 0.6)) < r for s in SHELTERS if s['desk'] for u in (0.02, 0.73))


points['bench'] = [q for q in points['bench'] if not in_shelter(*q[:2], 0.4)]

# ---- walls and fences
lines = {'wall': [], 'fence': []}
for k in ('ways_wall', 'ways_fence', 'ways_retaining_skipped', 'pieces_kept', 'pieces_skipped_corridor', 'ways_fully_skipped',
          'ways_metro_owned'):
    stats[k] = 0
# walls the metro layer draws itself (stairwell parapets: public/data/metro/metro.json "stairwells")
_metro = json.loads((ROOT / 'public/data/metro/metro.json').read_text())
METRO_OWNED = {i for s in _metro.get('stairwells', []) for i in s.get('osm', [])}
SEAT_H = 0.5           # m, walls standing free on a square


def seat_walls():
    """Untagged walls that stand free on a square: level paving on both sides and a public way within 7 m on each
    side. They are seats and planter edges (at the default 1.4 m they cut Place de la Gare in blocks, QA w13
    gare-07); garden walls and promenade parapets have a public side only once. A short wall that ends within 2 m of
    one of them (a stub: 8 m) belongs to it, and a small ring (or nearly one) is judged from the outside."""
    cand = [(e['id'], LineString(geom(e))) for e in OSM if e['type'] == 'way' and len(e.get('geometry', [])) > 1
            and e.get('tags', {}).get('barrier') == 'wall' and not {'height', 'wall'} & e['tags'].keys()
            and any(inside(*p) for p in geom(e))]

    def public(p, wall):
        for w, d in near_ways(Point(p), 7.0):
            if d <= 7.0 and w['kind'] not in ('service', 'track') and not w['indoor']:
                q = w['line'].interpolate(w['line'].project(Point(p)))
                if d < 1e-6 or not LineString([p, (q.x, q.y)]).intersects(wall):
                    return True
        return False

    def free_standing(line):
        ring = Polygon(line.coords).buffer(0) if len(line.coords) > 3 and line.length < 60 and math.dist(line.coords[0], line.coords[-1]) < 6 else None
        n = max(2, int(line.length / 1.5))
        ok = 0
        for k in range(n + 1):
            s = line.length * k / n
            a, b, c = line.interpolate(max(s - 0.5, 0)), line.interpolate(min(s + 0.5, line.length)), line.interpolate(s)
            L = math.dist((a.x, a.y), (b.x, b.y)) or 1
            nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
            sides = [(c.x + nx * d, c.y + nz * d) for d in (1.4, -1.4)]
            level = abs(height_at(*sides[0]) - height_at(*sides[1])) < 0.35
            open_ = [p for p in sides if not (ring and ring.contains(Point(p)))]
            ok += level and all(inside(*p) and not on_grass(*p, 0) and not in_building(*p) and public(p, line) for p in open_)
        return ok >= 0.6 * (n + 1)

    seat = {i for i, l in cand if free_standing(l)}
    ends = {i: [Point(l.coords[0]), Point(l.coords[-1])] for i, l in cand}
    lines_ = dict(cand)
    more = True
    while more:
        more = {i for i, l in cand if i not in seat and l.length < 30
                and any(lines_[j].distance(p) < (8 if l.length < 8 else 2) for j in seat for p in ends[i])}
        seat |= more
    return seat


def rails(w):
    """Where a railing stands on a wall: [(from, to)] in metres along its line (`r`: 1 or its height = all of it)."""
    r = w.get('r')
    return [tuple(q) for q in r] if isinstance(r, list) else [(0.0, math.inf)] if r else []


def retaining():
    """The faces drawn by the walls layer, each straight piece with a parapet or railing of its own (`drop`, `r`) or not."""
    lines_, own = [], []
    for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']:
        if w['k'] in ('osm', 'bank', 'drop', 'portal'):
            P = [(w['p'][k], w['p'][k + 1]) for k in range(0, len(w['p']), 4)]
            at, R = 0.0, rails(w)
            for a, b in zip(P, P[1:]):
                if a != b:
                    mid, at = at + math.dist(a, b) / 2, at + math.dist(a, b)
                    lines_.append(LineString([a, b][::w['s']])); own.append(w['k'] == 'drop' or any(q[0] <= mid <= q[1] for q in R))   # low side on the right
    return lines_, own, STRtree(lines_)


FACES, PARAPET, FACE_TREE = retaining()

CONCRETE = 100          # dm, added to the height of a garden wall of concrete (src/world/props/format.js)
_poured = [LineString(list(zip(w['p'][::4], w['p'][1::4]))) for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']
           if w['m'] == 1 and w['k'] not in ('portal', 'barrel') and not w.get('g')]
_poured_tree = STRtree(_poured)


def on_concrete(r):
    """(w20) A garden wall along the top of a concrete wall is its parapet, of concrete too: at Montbenon 100 m of rubble stood on it."""
    line = LineString(r)
    n = max(2, int(line.length))
    at = [line.interpolate(k / n, True) for k in range(n + 1)]
    return sum(any(_poured[i].distance(q) < 1.0 for i in _poured_tree.query(q.buffer(1.0))) for q in at) > 0.4 * len(at)

sys.path.append(str(ROOT / 'pipeline/walls'))
from theatre import MOVED as PLACED  # noqa: E402  (mapped walls that the walls layer draws where the laser has them)
SAME_WALL = 1.6        # m: a mapped wall this close to a retaining wall, along it, is that wall


def is_retaining(p0, p1):
    """w15: does the piece p0-p1 of a mapped wall or fence run at the foot of a retaining wall, or behind one that has its
    own parapet? It is the same wall, mapped a metre off, and stood in front of the face (417 m) or doubled the parapet."""
    n = 0
    for t in (0.1, 0.5, 0.9):
        x, z = p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t
        i = FACE_TREE.query_nearest(Point(x, z), max_distance=SAME_WALL)
        if not len(i):
            continue
        (ax, az), (bx, bz) = FACES[i[0]].coords
        L, l = math.dist((ax, az), (bx, bz)), math.dist(p0, p1)
        along = abs((bx - ax) * (p1[0] - p0[0]) + (bz - az) * (p1[1] - p0[1])) / (L * l)
        low = (bx - ax) * (z - az) - (bz - az) * (x - ax) > 0
        n += along > 0.9 and (low or PARAPET[i[0]])
    return n >= 2


# w19: a mapped line stands a little inside the way it runs along (the map is drawn from the middle of the wall or from an old photo, the way is
# measured): it goes to the edge of the way, not out of the game.
WALL_LINES = json.loads((ROOT / 'pipeline/props/wall_lines.json').read_text())      # where the laser points of 2025 have the wall (wall_lines.py)
EDGE_MOVE = 1.2        # m a line goes at most to stand beside a way
EASE = 0.3             # m to the side per metre along: how a moved stretch comes back to its line
GRAIN = 0.75           # m: the shortest piece beside a gate


def r1(p):
    return round(p[0] * 10) / 10, round(p[1] * 10) / 10       # (round first: the test checks exactly the stored geometry)


def edge_shift(p, u):
    """m to the left of u that p must go to stand beside the ways it runs along (0: it is free, or goes across them)"""
    n, o = (-u[1], u[0]), 0.0
    for _ in range(3):
        q = Point(p[0] + n[0] * o, p[1] + n[1] * o)
        worst = None
        for w, d in near_ways(q, WALL_MIN):
            s = w['line'].project(q)
            if not 0.3 < s < w['line'].length - 0.3:
                continue
            a, b, c = w['line'].interpolate(max(s - 0.5, 0)), w['line'].interpolate(min(s + 0.5, w['line'].length)), w['line'].interpolate(s)
            cos = abs((b.x - a.x) * u[0] + (b.y - a.y) * u[1]) / (math.hypot(b.x - a.x, b.y - a.y) or 1)
            need = max(w['half'] + BESIDE_MARGIN, BESIDE_MIN) if cos > 0.94 else max(w['half'] + WALL_MARGIN, WALL_MIN)
            if cos < 0.85 or d >= need:
                continue
            side = (q.x - c.x) * n[0] + (q.y - c.y) * n[1]
            if abs(side) > 0.2 and (worst is None or need - d > abs(worst)):
                worst = math.copysign(need - d + 0.12, side)        # (its points are rounded to 0.1 m, and the test measures the kerb from metre to metre)
        if worst is None:
            break
        o += worst
        if abs(o) > EDGE_MOVE:
            return 0.0
    return o


def laid(g, way):
    """pieces (p0, p1, moved) of the line of a mapped wall or fence, no longer than PIECE, on the measured line and beside the ways"""
    g = [tuple(p) for p in WALL_LINES.get(way, {}).get('p', g)]
    P, U, at, s = [], [], [], 0.0
    for a, c in zip(g, g[1:]):
        L = math.dist(a, c)
        if L < 0.05:
            continue
        n = max(1, math.ceil(L / PIECE))
        for i in range(n + 1):
            if i == 0 and P:                                    # a corner: one point, between the two directions
                v = (U[-1][0] + (c[0] - a[0]) / L, U[-1][1] + (c[1] - a[1]) / L)
                k = math.hypot(*v)
                U[-1] = (v[0] / k, v[1] / k) if k > 0.3 else U[-1]
                continue
            P.append((a[0] + (c[0] - a[0]) * i / n, a[1] + (c[1] - a[1]) * i / n)); U.append(((c[0] - a[0]) / L, (c[1] - a[1]) / L)); at.append(s + L * i / n)
        s += L
    o = np.array([edge_shift(p, u) for p, u in zip(P, U)])
    if len(o) and o.any():
        at = np.array(at)
        reach = np.abs(o)[None, :] - EASE * np.abs(at[:, None] - at[None, :])
        k = reach.argmax(1)
        o = np.where(o != 0, o, np.sign(o[k]) * np.maximum(reach.max(1), 0))
    Q = [r1((p[0] - u[1] * d, p[1] + u[0] * d)) for p, u, d in zip(P, U, o)]
    return [(a, b, bool(abs(o[i]) > 0.05 or abs(o[i + 1]) > 0.05)) for i, (a, b) in enumerate(zip(Q, Q[1:])) if a != b]


def refused(p0, p1, default, noise=False):
    """why a piece is not drawn (None: it is)"""
    if not (inside(*p0) and inside(*p1)):
        return 'outside'
    if not noise and is_retaining(p0, p1):                # (a noise barrier stands on top of it)
        return 'retaining'
    if default == 1.4 and open_edge(LineString([p0, p1])):
        return 'open_edge'
    if along_parapet([p0, p1], 0.9):
        return 'parapet'
    if default == 1.4 and on_front(p0, p1):
        return 'front'
    if near_dock(LineString([p0, p1])):
        return 'dock_or_spot'
    if across_stair(LineString([p0, p1])):
        return 'stair'
    return 'corridor' if in_the_way(LineString([p0, p1])) else None


# the houses as drawn
raw = (ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes()
raw = gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw
rings, ids, o = [], [], 8
for _ in range(struct.unpack_from('<I', raw, 4)[0]):
    bid, _, _, n = struct.unpack_from('<IffI', raw, o)
    o += 16
    rings.append(np.frombuffer(raw, '<f4', 2 * n, o).reshape(n, 2))
    ids.append(bid)
    o += 8 * n
fp = [Polygon(r) for r in rings if len(r) >= 3]
fp_house = [b for r, b in zip(rings, ids) if len(r) >= 3]      # a house may have several outlines, side by side
fp_tree = STRtree(fp)
ON_FRONT = 0.48         # m


def on_front(p0, p1):
    """w19 (Rue de Bourg, 25, -656): a mapped wall right along a house is the foot of its front. It stood 1.4 m high before the shop windows (812 m of walls)"""
    pts = [Point(p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t) for t in (0.15, 0.5, 0.85)]
    return any(all(fp[i].boundary.distance(q) < ON_FRONT for q in pts) for i in fp_tree.query(pts[1].buffer(ON_FRONT)))


def hits_building(p0, p1):
    l = LineString([p0, p1])
    return any(buildings[i].intersection(l).length > 0.3 for i in b_tree.query(l))


def not_there(way, p0, p1):
    """the laser found ground right across the line here: nothing to add"""
    x, z = (p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2
    return any(math.hypot(x - a, z - b) < 1.6 for a, b in WALL_LINES.get(str(way), {}).get('no', []))


def halves(p0, p1, default, moved):
    """the parts of a piece that stand beside the way that crosses it"""
    if math.dist(p0, p1) < 2 * GRAIN - 0.2:
        return []
    m, out = r1(((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)), []
    for a, b in ((p0, m), (m, p1)):
        why = refused(a, b, default)
        if why == 'corridor':
            out += halves(a, b, default, moved)
        elif why is None and not hits_building(a, b):
            out.append((a, b))
    return out


SEAT_WALLS = seat_walls()
stats['ways_seat_walls'] = len(SEAT_WALLS)
STAIR_BEDS = [LineString(np.array(f['p']).reshape(-1, 2)).buffer(f['w'] / 2 - 0.3, cap_style='flat')
              for f in json.loads((ROOT / 'public/data/stairs/stairs.json').read_bytes())['flights'] if f.get('tube')]
stair_beds = STRtree(STAIR_BEDS)


def drawn_ground(pts):
    """The ground as the game has it, cut along the walls: the plain grid climbs a wall over two metres on either side."""
    with tempfile.TemporaryDirectory() as d:
        np.asarray(pts, '<f8').tofile(d + '/p')
        subprocess.run(['node', str(ROOT / 'tools/ground-heights.mjs'), d + '/p', d + '/h'], check=True, cwd=ROOT)
        return np.fromfile(d + '/h', '<f4')


# w20y: how high the mapped walls are (wall_heights.json, laser 2025: the ground of the higher side and the top, every metre)
WALL_TOPS = {k: np.array(v) for k, v in json.loads((ROOT / 'pipeline/props/wall_heights.json').read_text()).items()}
UNSEEN = 1.0           # m: a wall nobody could measure, half of the others are 0.75 to 1.4 m high
KERB = 0.25            # m: less is no wall
LIP = 0.11             # m: the coping on top of a wall's own height (src/world/props/format.js)
NOISE = 20.0           # m, added to the height of a noise barrier (200 dm, format.js)
STEP = 0.5             # m from place to place along a wall
TALL = 2.4             # m: a higher one is a wall only 3 m long and more, and clear of the houses


def as_measured(mapped):
    """[(height, points)] of the mapped walls [(way, noise barrier?, points)], as high over the ground of the game as the laser has their tops.
    Nothing stands on the higher side: no wall, that edge is a retaining wall's (pipeline/walls) or a kerb; only where the ground of the game lies lower there and no
    such wall is near does it reach up to that edge. None inside a house: those are parapets round a roof. The line of a wall on top of a retaining wall may lie at
    its foot: it moves up there. Where nobody could see it, it goes on as it is up to 6 m further, else it is 1 m high."""
    Q = []
    for n, (_, _, run) in enumerate(mapped):
        line = LineString(run)
        k = max(1, round(line.length / STEP))
        for t in (np.arange(k) + 0.5) * line.length / k:
            (ax, az), (bx, bz) = (line.interpolate(min(max(t + e, 0), line.length)).coords[0] for e in (-0.2, 0.2))
            L = math.hypot(bx - ax, bz - az) or 1
            Q.append((n, t, *line.interpolate(t).coords[0], (bx - ax) / L, (bz - az) / L))
    Q, shifts = np.array(Q), (0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2)
    G = drawn_ground(np.concatenate([np.c_[Q[:, 2] - Q[:, 5] * o, Q[:, 3] + Q[:, 4] * o] for o in shifts])).reshape(len(shifts), -1)
    trees, out = {k: cKDTree(v[:, :2]) for k, v in WALL_TOPS.items()}, []
    flights = STRtree([LineString(np.array(f['p']).reshape(-1, 2)).buffer(f['w'] / 2 + 0.8, cap_style='flat')
                       for f in json.loads((ROOT / 'public/data/stairs/stairs.json').read_bytes())['flights']])
    for n, (way, noise, run) in enumerate(mapped):
        I = np.flatnonzero(Q[:, 0] == n)
        H, O = np.full(len(I), np.nan), np.zeros(len(I))
        for j, i in enumerate(I):
            x, z, g = *Q[i, 2:4], G[0, i]
            if len(fp_tree.query(Point(x, z), 'within')):
                H[j] = 0
                continue
            d, k = trees[way].query((x, z)) if way in trees else (9, 0)
            if d > 1.5:
                continue
            foot, top = WALL_TOPS[way][k, 2:]
            if top - foot > TALL and not noise and len(fp_tree.query(Point(x, z), 'dwithin', 0.8)):      # (the front of a house)
                continue
            if g >= foot - 0.6:
                H[j] = top - g if top > foot else 0
            elif top == foot:
                H[j] = foot - g if foot - g < 2.5 and not len(FACE_TREE.query(Point(x, z), 'dwithin', 1.2)) else 0
            elif any(w['bridge'] and d < w['half'] + 0.8 for w, d in near_ways(Point(x, z), 0.8)) or len(flights.query(Point(x, z), 'within')):
                H[j] = 0                                   # (the parapet of a footbridge or of a flight of stairs: those have their own)
            else:
                o = next((v for v in range(1, len(shifts)) if G[v, i] >= foot - 0.4), 0)
                H[j], O[j] = min(top - G[o, i], 8), shifts[o]
        tall = np.flatnonzero(np.diff(np.r_[False, H > TALL, False]))
        for a, b in zip(tall[::2], tall[1::2]):
            if not noise and (b - a) * STEP < 3:
                H[a:b] = np.nan
        seen = known = np.flatnonzero(~np.isnan(H))
        for j in np.flatnonzero(np.isnan(H)):
            k = known[np.abs(known - j).argmin()] if len(known) else j
            H[j], O[j] = (H[k], O[k]) if k != j and abs(k - j) * STEP <= 6 else (UNSEEN, 0)
        H = np.median(np.lib.stride_tricks.sliding_window_view(np.pad(H, 2, 'edge'), 5), axis=1)
        H[H < KERB] = 0
        O[H == 0] = 0
        parts = []                                          # [first place, last place, height, to the side]
        for j, (h, o) in enumerate(zip(H, O)):
            if parts and parts[-1][3] == o and (h == 0) == (parts[-1][2] == 0) and abs(h - parts[-1][2]) <= max(0.15, 0.08 * h):
                parts[-1][1] = j
                parts[-1][2] = float(np.median(H[parts[-1][0]:j + 1]))
            else:
                parts.append([j, j, float(h), o])
        k = 0
        while k < len(parts) and len(parts) > 1:            # a piece shorter than 1.5 m goes with the neighbour that is nearest in height
            if (parts[k][1] - parts[k][0] + 1) * STEP < 1.5:
                q = min((v for v in (k - 1, k + 1) if 0 <= v < len(parts)), key=lambda v: abs(parts[v][2] - parts[k][2]))
                parts[q][0], parts[q][1] = min(parts[q][0], parts[k][0]), max(parts[q][1], parts[k][1])
                del parts[k]
                k = 0
            else:
                k += 1
        for k, (a, b, h, o) in enumerate(parts):             # what stands alone where the rest is gone was a car, a bin
            if len(parts) > 1 and (b - a + 1) * STEP < 4 and not any(parts[v][2] for v in (k - 1, k + 1) if 0 <= v < len(parts)):
                parts[k][2] = 0
        line = LineString(run)
        ds = line.length / len(I)
        for a, b, h, o in parts:
            stats['walls_m_none' if h == 0 else 'walls_m_measured'] = round(stats.get('walls_m_none' if h == 0 else 'walls_m_measured', 0) + (b - a + 1) * ds, 1)
            if h == 0:
                continue
            piece, at = substring(line, a * ds, (b + 1) * ds), [line.project(Point(q)) for q in run]
            for g in ([piece.parallel_offset(abs(o), 'left' if o > 0 else 'right')] if o else []) + [
                    piece, substring(line, *(min(at, key=lambda v: abs(v - e)) for e in (a * ds, (b + 1) * ds)))]:      # (moved; as it is; cut only where its pieces were before: those are clear of the ways)
                p = [r1(q) for q in getattr(g, 'coords', [])]
                p = [q for i, q in enumerate(p) if not i or q != p[i - 1]]
                if len(p) > 1 and not any(in_the_way(LineString(q)) for q in zip(p, p[1:])):
                    break
            if len(p) > 1:
                out.append((NOISE + h if noise else max(h - LIP, 0.1), p, len(seen) > 0 and np.any((seen >= a) & (seen <= b))))
    # a stump: shorter than 1.5 m, or 4 m where nobody saw a wall, with no other wall, fence, retaining wall or house within 1 m of either end
    others = [LineString(p) for _, p, _ in out] + [LineString(r) for _, r in lines['fence']]
    tree = STRtree(others)

    def alone(i, p):
        return not any(len(fp_tree.query(Point(q), 'dwithin', 1.0)) or len(FACE_TREE.query(Point(q), 'dwithin', 1.0)) or any(k != i for k in tree.query(Point(q), 'dwithin', 1.0)) for q in (p[0], p[-1]))
    kept = [(h, p) for i, (h, p, known) in enumerate(out) if others[i].length >= (1.5 if known else 4) or not alone(i, p)]
    stats['walls_stumps'] = len(out) - len(kept)
    return kept


# parapets of a terrace on a roof, drawn by the house's model: mapped as walls, they stood on the pavement before its windows (w19: Avenue d'Ouchy 3)
ON_ROOF = {46785040}
# w20: the two sides of the west ramp of the Parking du Centre: hero-palud/car-parks.js draws its parapets; the mapped wall and the railings on it stood in them
RAMP_SIDES = {'1381214888', 'street-550836260l'}


def across_stair(g):
    """w19: a mapped wall or fence at the rim over a subway's mouth, a metre off, stood across the treads"""
    return any(STAIR_BEDS[i].intersection(g).length > 0.3 for i in stair_beds.query(g))


MAPPED = []            # walls whose height the map does not give
for e in OSM:
    t = e.get('tags', {})
    b = t.get('barrier')
    if e['type'] != 'way' or b not in ('wall', 'retaining_wall', 'fence', 'city_wall'):
        continue
    if e.get('id') in PLACED:
        continue
    if e.get('id') in METRO_OWNED:
        stats['ways_metro_owned'] += 1
        continue
    if e['id'] in LAID_ANEW or e['id'] in ON_ROOF or str(e['id']) in RAMP_SIDES:
        continue
    g = geom(e)
    if len(g) < 2 or not any(inside(*p) for p in g):
        continue
    if b == 'retaining_wall' or t.get('wall') == 'retaining_wall':
        stats['ways_retaining_skipped'] += 1
        continue
    if underground(t):
        continue
    if t.get('material') == 'glass':                      # (w20y) the glass round the way down at the Place de l'Europe is no wall of stone (hero-flon draws it)
        continue
    kind = 'fence' if b == 'fence' else 'wall'
    default = SEAT_H if e['id'] in SEAT_WALLS else {'fence': 1.1, 'wall': 1.4, 'city_wall': 4.0}[b]
    try:
        h = min(max(float(str(t.get('height', default)).split()[0]), 0.5), 4.0)
    except ValueError:
        h = default
    stats['ways_' + kind] += 1
    run, kept = [], 0

    def flush():
        global run
        if len(run) > 1:
            MAPPED.append((str(e['id']), t.get('wall') == 'noise_barrier', run)) if kind == 'wall' and 'height' not in t else lines[kind].append((h, run))
        run = []

    for p0, p1, moved in laid(g, str(e['id'])):
        why = refused(p0, p1, default, t.get('wall') == 'noise_barrier')
        if why == 'corridor' and not not_there(e['id'], p0, p1):      # a gate or a path crosses: only its own width stays open
            parts = halves(p0, p1, default, moved)
        else:
            parts = [(p0, p1)] if why is None and not (moved and hits_building(p0, p1)) else []
        L = math.dist(p0, p1)
        good = sum(math.dist(*p) for p in parts)
        stats['m_kept'] = stats.get('m_kept', 0) + good
        if L - good > 0.05 and why != 'outside':
            stats[f'm_{kind}_{why or "building"}'] = stats.get(f'm_{kind}_{why or "building"}', 0) + L - good
        if not parts and why != 'outside':
            stats['pieces_skipped_' + (why or 'building')] = stats.get('pieces_skipped_' + (why or 'building'), 0) + 1
        for q0, q1 in parts:
            if not run or run[-1] != q0:
                flush()
                run = [q0]
            run.append(q1)
        kept += len(parts) > 0
    flush()
    stats['pieces_kept'] += kept
    stats['ways_fully_skipped'] += kept == 0
lines['wall'] += as_measured(MAPPED)


RAIL_BACK = (0.25, 0.1, 0.0, -0.1)       # m behind the face of a wall: as far in as the way on top leaves room


def on_way(g):
    """g touches the surface of a way (test/props.test.js)"""
    return any(d < w['half'] + 0.06 for w, d in near_ways(g, 8) if not passes(w, g)) or len(street_tree.query(g, 'dwithin', 0.06)) > 0      # (the game thins a street's edge to 5 cm)


for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']:
    if str(w.get('id')) in RAMP_SIDES:
        continue
    for a, b in rails(w):     # w19: a railing on the coping of a retaining wall under a way or a square (walls/build.py guarded(), railings.py)
        whole = LineString(np.asarray(w['p'], float).reshape(-1, 4)[:, :2])
        face = substring(whole, a, min(b, whole.length))
        if face.length < 0.5:
            continue
        at = np.unique(np.r_[np.arange(0, face.length, 1.5), [face.project(Point(q)) for q in face.coords], face.length])
        P = np.array([face.interpolate(s).coords[0] for s in at])
        d = np.gradient(P, axis=0)
        d /= np.hypot(*d.T)[:, None] + 1e-9
        n, run = np.column_stack([-d[:, 1], d[:, 0]]) * w['s'], []
        for k in range(len(P) + 1):
            q = None
            for back in RAIL_BACK if k < len(P) else ():
                c = tuple(float(v) for v in np.round(P[k] - n[k] * back, 1))
                if not on_way(LineString([run[-1], c]) if run and run[-1] != c else Point(c)):
                    q = c
                    break
            if q is None:
                if len(run) > 1:
                    lines['fence'].append((1.0 if isinstance(w['r'], list) else float(w['r']), run))
                    stats['railings_on_walls'] = stats.get('railings_on_walls', 0) + 1
                    stats['railings_m'] = round(stats.get('railings_m', 0) + LineString(run).length, 1)
                run = []
            elif not run or q != run[-1]:
                run.append(q)


# ---------------------------------------------------------------- Wave 5: dressed streets
import random
rnd = random.Random(7)


def facade(x, z, reach):
    """Nearest building edge point and its outward unit normal, or None."""
    p, best = Point(x, z), None
    for i in fp_tree.query(p.buffer(reach)):
        ring = fp[i].exterior
        d = ring.distance(p)
        if d <= reach and (best is None or d < best[0]):
            s = ring.project(p)
            a, b, q = ring.interpolate(max(s - 0.4, 0)), ring.interpolate(min(s + 0.4, ring.length)), ring.interpolate(s)
            L = math.dist((a.x, a.y), (b.x, b.y)) or 1
            nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
            if fp[i].contains(Point(q.x + nx * 0.3, q.y + nz * 0.3)):
                nx, nz = -nx, -nz
            best = (d, q.x, q.y, nx, nz)
    return best


def in_fp(x, z):
    p = Point(x, z)
    return any(fp[i].contains(p) for i in fp_tree.query(p))


def fp_gap(x, z, reach=2.0):
    """Distance to the nearest footprint or OSM building outline (capped at reach)."""
    p, best = Point(x, z), reach
    for i in fp_tree.query(p.buffer(reach)):
        best = min(best, fp[i].exterior.distance(p))
    for i in b_tree.query(p.buffer(reach)):
        best = min(best, buildings[i].exterior.distance(p))
    return best


occupied = {}


def occupy(x, z, r):
    occupied.setdefault((int(x // 16), int(z // 16)), []).append((x, z, r))


def free(x, z, r):
    ix, iz = int(x // 16), int(z // 16)
    return not any(math.hypot(x - a, z - b) < r + c for i in (-1, 0, 1) for j in (-1, 0, 1) for a, b, c in occupied.get((ix + i, iz + j), []))


# hedges as drawn (the grass layer's last build): nothing stands inside one
HEDGES = np.frombuffer(gzip.decompress((ROOT / 'public/data/grass/hedges.bin.gz').read_bytes()),
                       np.dtype([('p', '<i2', 4), ('h', 'u1'), ('w', 'u1')]))
HEDGE_LINES = [LineString([(a / 10, b / 10), (c / 10, d / 10)]) for a, b, c, d in HEDGES['p'].tolist()]
HEDGE_TREE = STRtree(HEDGE_LINES)


def in_hedge(x, z, r):
    p = Point(x, z)
    return any(HEDGE_LINES[i].distance(p) < HEDGES['w'][i] * 0.005 + r for i in HEDGE_TREE.query(p.buffer(2.5 + r)))


def in_wall(x, z, r):
    """(w18) a thing of radius r would stand in a wall the walls layer draws"""
    return bool(len(FACE_TREE.query(Point(x, z), 'dwithin', r + 0.1)))


def walled_off(a, b):
    """(w18) a drawn wall runs between the two points: what stands at b is not on the pavement of the street at a"""
    return bool(len(FACE_TREE.query(LineString([a, b]), 'intersects')))


def clear(x, z, r, at_kerb=False, mapped=False):
    """A solid thing of radius r may stand here: matches the runtime guard (centreline >= r + 1.0)."""
    return (inside(x, z) and not on_tram(x, z, r) and not on_street(x, z, r, not mapped) and centre_dist(x, z, at_kerb) >= r + 1.05 and not in_corridor(Point(x, z), r, vehicles_only=True)
            and not near_dock(Point(x, z), r) and not in_building(x, z) and not in_fp(x, z) and not in_hedge(x, z, r) and not in_wall(x, z, r) and free(x, z, r)
            and height(x, z) > META['lakeLevel'] + 0.1)


def find(x, z, r, reach=3.0, mapped=False):
    if clear(x, z, r, mapped=mapped):
        return x, z
    for d in np.arange(0.5, reach + 0.01, 0.5):
        for a in range(0, 360, 30):
            px, pz = x + d * math.cos(math.radians(a)), z + d * math.sin(math.radians(a))
            if clear(px, pz, r, mapped=mapped):
                return px, pz
    return None


# trolleybus poles (traffic layer, pipeline/traffic/build_wires.py): nothing of ours may stand in one
_p = json.load(open(ROOT / 'public/data/traffic/wires.json'))['poles']
POLES = [(_p[i], _p[i + 1]) for i in range(0, len(_p), 4)]


def not_on_pole(x, z, r=0.9):
    return all(math.hypot(x - a, z - b) >= r for a, b in POLES)


points['lamp'] = [l for l in points['lamp'] if not_on_pole(*l[:2])]
# benches mapped twice (or closer than one bench length) clip into each other
_b = []
for p in points['bench']:
    if not_on_pole(*p[:2]) and all(math.dist(p[:2], q[:2]) >= 1.9 for q in _b):
        _b.append(p)
points['bench'] = [p for p in _b if all(math.dist(p[:2], f[:2]) > f[2] for f in fountains)]   # (one was mapped in the middle of a basin)
print('benches in a basin, left out', len(_b) - len(points['bench']))
for p in POLES:
    occupy(*p, 0.6)

for s in SHELTERS:
    if s['kind'] != 'canopy':
        a, b = -s['l'] / 2 + 0.5, s['l'] / 2 + (0.3 if s['desk'] else -0.5)
        for u in np.linspace(a, b, int((b - a) / 1.2) + 2):
            occupy(*shelter_at(s, u, 0), s['w'] / 2 + 0.25)
for k, rad in (('lamp', 0.2), ('bench', 0.9), ('fountain', None)):
    for it in points[k]:
        occupy(it[0], it[1], it[2] + (0.6 if it[3] in (4, 5) else 0) if rad is None else rad)      # (w28: one can walk round a fountain)

for b in BASINS:                      # nothing stands in a basin or on its steps
    x0, z0, x1, z1 = b.buffer(1).bounds
    for x in np.arange(x0, x1 + 1, 1.5):
        for z in np.arange(z0, z1 + 1, 1.5):
            if b.distance(Point(x, z)) < 1:
                occupy(float(x), float(z), 1.2)

MAJOR = ('primary', 'secondary', 'tertiary')
OLD = lambda x, z: -270 < x < 260 and -1200 < z < -560
lamp_style = []
for x, z, _ in points['lamp']:
    n = nearest_way(x, z, vehicles_only=True, reach=10)
    lamp_style.append(0 if n and n[0]['kind'].split('_')[0] in MAJOR and n[1] < n[0]['half'] + 3 else 2 if OLD(x, z) else 1)
    if PETIT_LINE.distance(Point(x, z)) < PETIT['reach'] and lamp_style[-1] != 0:
        lamp_style[-1] = 4

# rows of bicycles the photo of 2023 shows and the map has not: x, z, heading, which of the three rows
RACKS_SEEN = [(258.1, -538.9, 330, 1), (259.9, -539.3, 330, 2), (-301.0, -203.85, 17, 1), (-299.4, -203.4, 17, 2), (122.45, -824.55, 349, 1),      # (before the fence of the Gymnase de la Mercerie, w28)
              (-693.0, -482.05, 26, 0), (-690.9, -481.0, 26, 2), (-688.8, -479.95, 26, 1),      # (Avenue Louis-Ruchonnet, on the pavement over the stairs of Plateforme 10, w30)
              (-566.08, -419.19, 21.4, 1), (-563.95, -418.33, 21.4, 2), (-561.81, -417.47, 21.4, 0), (-557.55, -415.75, 21.4, 2), (-555.41, -414.89, 21.4, 0), (-553.28, -414.03, 21.4, 1)]      # (the 36 places before the concrete wall there: map, photo of March 2024; two trees stand in the row)
RACKS_GONE = [(112.2, -821.9, 1.0)]      # and where the map has a row nobody sees: x, z, r (at the wall of the same school)
extra = {k: [] for k in ('lanterns', 'bins', 'bollards', 'racks', 'signals', 'signs', 'tables', 'planters')}

# wall lanterns along the old-town lanes
for w in ways:
    if w['kind'] not in ('pedestrian', 'steps', 'living_street', 'footway', 'residential') or w['indoor'] or w['bridge']:
        continue
    s = 6.0
    while s < w['line'].length:
        c = w['line'].interpolate(s)
        s += 17.0
        if not OLD(c.x, c.y):
            continue
        f = facade(c.x, c.y, 6)
        if f and free(f[1] + f[3] * 0.3, f[2] + f[4] * 0.3, 6):
            x, z = f[1] + f[3] * 0.02, f[2] + f[4] * 0.02
            extra['lanterns'].append((x, z, heading_to(x, z, x + f[3], z + f[4])))
            occupy(x + f[3] * 0.3, z + f[4] * 0.3, 0.1)

# traffic lights: one pole per approach, on the right-hand kerb, facing the traffic
veh = [w for w in ways if w['kind'] not in FOOT and not w['bridge']]


def bank(x, z, r=0.4):
    """(w19) the ground rises like a wall within r: a pole there stands in it with its head"""
    return max(height_at(x + r * math.cos(k * math.pi / 4), z + r * math.sin(k * math.pi / 4)) for k in range(8)) - height_at(x, z) > .9


def roadside(x, z, way, direction, off=0.55):
    """(x, z, heading) right of traffic moving `direction` (+1/-1) along way at point (x, z)."""
    line = way['line']
    s = line.project(Point(x, z))
    a, b = line.interpolate(max(s - 1, 0)), line.interpolate(min(s + 1, line.length))
    L = math.dist((a.x, a.y), (b.x, b.y)) or 1
    tx, tz = (b.x - a.x) / L * direction, (b.y - a.y) / L * direction
    c = line.interpolate(s)
    for extra_off in (off, off + 0.8, off + 1.8, off + 3.0):
        px, pz = c.x - tz * (half_at(way, s) + extra_off), c.y + tx * (half_at(way, s) + extra_off)
        # never between two lanes, and the head (0.4 m wide, overhanging) never in a facade
        if clear(px, pz, 0.15, True) and not in_corridor(Point(px, pz), off - 0.1, vehicles_only=True) and fp_gap(px, pz) >= FACADE_GAP \
                and not in_wall(px, pz, 0.35) and not bank(px, pz):
            return px, pz, heading_to(0, 0, -tx, -tz)


# lights whose posts were seen on a photograph: node → [(x, z, heading)], instead of the places the rules below find
LIGHTS_SEEN = {
    # before the west front of the Tunnel de la Barre, right at the inner edge of either pillar (photo of 2020)
    14053047528: [(121.76, -1270.77, 90)], 566366614: [(121.76, -1270.77, 180), (121.12, -1258.69, 0)],
    # before the Rue du Grand-Chêne: the mast on the island, and the one at the kerb for buses and bicycles (aerial photo of 2023); the south end of the Pont Bessières
    561509507: [(-122.4, -606.1, 111), (-121.7, -613.5, 111)], 5340591751: [(226.5, -733.0, 318)],
}

for e in tagged:
    if e['type'] != 'node' or e['tags'].get('highway') != 'traffic_signals' or underground(e['tags']):
        continue
    if e['id'] in LIGHTS_SEEN:
        for r in LIGHTS_SEEN[e['id']]:
            extra['signals'].append(r)
            occupy(r[0], r[1], 0.3)
        continue
    x, z = pos(e)
    n = nearest_way(x, z, vehicles_only=True, reach=6)
    if not n or any(math.hypot(x - a, z - b) < 14 for a, b, _ in extra['signals']):
        continue
    for d in (1, -1):
        r = roadside(x, z, n[0], d)
        if r:
            extra['signals'].append(r)
            occupy(r[0], r[1], 0.3)

# pedestrian-crossing signs on main roads
for e in tagged:
    if e['type'] != 'node' or e['tags'].get('highway') != 'crossing' or len(extra['signs']) >= 110:
        continue
    x, z = pos(e)
    n = nearest_way(x, z, vehicles_only=True, reach=3)
    if not n or n[0]['kind'].split('_')[0] not in MAJOR or any(math.hypot(x - a, z - b) < 35 for a, b, *_ in extra['signs']):
        continue
    r = roadside(x, z, n[0], 1)
    if r:
        extra['signs'].append((*r, 0))
        occupy(r[0], r[1], 0.3)

# give-way signs on side streets, bollards at pedestrian-zone mouths
node_ways = {}
for w in ROADS:
    if not w['tunnel'] and not w['bridge']:
        for k, nid in enumerate(w['nodes']):
            node_ways.setdefault(nid, []).append((w, k))
for nid, lst in node_ways.items():
    kinds = {w['kind'] for w, _ in lst}
    for w, k in lst:
        if len(w['pts']) < 4 or len(w['pts']) // 2 != len(w['nodes']) or k not in (0, len(w['nodes']) - 1):
            continue
        way = street_line(w) if k == 0 else reverse(street_line(w))
        line = way['line']
        if line.length < 9:
            continue

for w in ways:
    if w['kind'] != 'pedestrian' or w['bridge'] or w['half'] < 1.5 or w['line'].length < 8 or len(extra['bollards']) > 250:
        continue
    for line in (w['line'], LineString(list(w['line'].coords)[::-1])):
        e0 = line.interpolate(0)
        if not nearest_way(e0.x, e0.y, vehicles_only=True, reach=5):
            continue
        for back in (1.0, 3.0, 5.0, 7.0):
            a, b, c = line.interpolate(back - 1), line.interpolate(back + 1), line.interpolate(back)
            L = math.dist((a.x, a.y), (b.x, b.y)) or 1
            nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
            row = [(c.x + nx * o * sd, c.y + nz * o * sd) for o in np.arange(1.3, w['half'] + 0.5, 1.4) for sd in (-1, 1)]
            row = [q for q in row if clear(*q, 0.1)]
            if row:
                for x, z in row:
                    extra['bollards'].append((x, z, 0))
                    occupy(x, z, 0.2)
                break

# cafe terraces
FOCUS = [(-50, -842, 90), (-50, -608, 110), (-300, -741, 130), (-480, 815, 170)]  # Palud, St-Francois, Flon, Ouchy


def focus(x, z):
    return any(math.hypot(x - a, z - b) < r for a, b, r in FOCUS)


# the best-known places have their own terrace (pipeline/signs/venues.mjs): nothing else stands on it, and no generic one
VEN = ROOT / 'public/data/venues/venues.json'
VEN = json.load(open(VEN)) if VEN.exists() else dict(seats=[], tents=[], planters=[], palms=[], hedges=[], venues=[])
KNOWN = {r['osm'] for f in ('venues', 'places') for r in json.load(open(ROOT / f'pipeline/signs/{f}.json'))[f] if r.get('terrace')}
for s in VEN['seats']:
    occupy(s[0], s[1], 1.15)
for s in VEN['planters'] + VEN['palms']:
    occupy(s[0], s[1], 0.6)
for x, z, h, w, d, *_ in VEN['tents']:
    occupy(x, z, max(w, d) / 2)
for x0, z0, x1, z1 in VEN['hedges']:
    for i in range(6):
        occupy(x0 + (x1 - x0) * i / 5, z0 + (z1 - z0) * i / 5, 0.7)
# the shop front (sign slot) of every place by its name (signs run before the props): a terrace stands before the front of its own house, not at the wall
# that happens to be nearest to the point on the map (w19, report 104: 37 of 121 tables stood more than 5 m from their front or had none)
SLOTS = ROOT / 'public/data/signs/shopfronts.json'
FRONTS = {}
for s in json.load(open(SLOTS))['shopfronts'] if SLOTS.exists() else []:
    FRONTS.setdefault(s['name'], []).append(LineString([(s['x0'], s['z0']), (s['x1'], s['z1'])]))
FRONT_NEAR, SEAT_REACH = 40, 5.0    # m: how far the front may be from the point on the map, a table from the front
FRONT_LIST = [q for l in FRONTS.values() for q in l]
FRONT_TREE = STRtree(FRONT_LIST) if FRONT_LIST else None


def own_front(name, x, z):
    p = Point(x, z)
    return min((q for q in FRONTS.get(name, []) if q.distance(p) < FRONT_NEAR), key=p.distance, default=None)


def before_another(slot, x, z, reach=2.6):
    """right before the front of the shop next door (w20: a table of the restaurant stood in the hairdresser's door)"""
    p = Point(x, z)
    return any(FRONT_LIST[i] is not slot and FRONT_LIST[i].distance(p) < min(reach, slot.distance(p)) for i in FRONT_TREE.query(p.buffer(reach)))


cafes = [(pos(e), e['tags']) for e in tagged if e['tags'].get('amenity') in ('cafe', 'restaurant', 'bar') and not underground(e['tags'])
         and f"{e['type'][0]}{e['id']}" not in KNOWN]
for (cx, cz), t in sorted(cafes, key=lambda c: not focus(*c[0])):
    if not (focus(cx, cz) or t.get('outdoor_seating') == 'yes'):
        continue
    slot = own_front(t.get('name'), cx, cz)
    if slot is None:                                    # no front, no sign: nobody would know whose tables these are
        continue
    m = slot.interpolate(0.5, normalized=True)
    f = facade(m.x, m.y, 4)
    if not f:
        continue
    _, qx, qz, nx, nz = f
    want, got, um = (5 if focus(cx, cz) else 2), [], 1 + rnd.randrange(3)
    for out_d in (1.7, 4.0, 6.3):
        for along in (0, -2.4, 2.4, -4.8, 4.8):
            x, z = qx + nx * out_d - nz * along, qz + nz * out_d + nx * along
            # umbrellas off the riding line; a terrace only on level paving
            if len(got) < want and clear(x, z, 0.85) and centre_dist(x, z) >= 3.0 and rect_relief(x, z, 0, -1.0, 1.0, -1.0, 1.0) <= TABLE_RELIEF \
                    and slot.distance(Point(x, z)) <= SEAT_REACH and not before_another(slot, x, z):
                got.append((x, z))
                occupy(x, z, 0.95)
                extra['tables'].append((x, z, heading_to(0, 0, nx, nz) + rnd.uniform(-25, 25), um if len(got) % 2 and focus(x, z) else 0))
    for x, z in got[:1] + got[-1:]:
        for side in (-1.5, 1.5):
            px, pz = x - nz * side, z + nx * side
            if clear(px, pz, 0.45):
                extra['planters'].append((px, pz, heading_to(0, 0, nx, nz)))
                occupy(px, pz, 0.5)
                break

for e in tagged:
    t = e['tags']
    if t.get('amenity') == 'waste_basket' and not underground(t) and not RIPONNE_GARDEN.contains(Point(pos(e))) and not at_desk(*pos(e), 2.5):
        p = find(*pos(e), 0.3)
        if p:
            extra['bins'].append((*p, rnd.uniform(0, 360)))
            occupy(*p, 0.35)
def relief(x, z):
    hs = [height(x + a, z + b) for a in (-1.5, 0, 1.5) for b in (-1.5, 0, 1.5)]
    return max(hs) - min(hs)


def outside(x, z, h, a, b, d):
    """No part of a thing that reaches from a to b along itself and d to both sides stands in a house (6 cm more: places are written in decimetres)."""
    c, s = math.cos(math.radians(h)), math.sin(math.radians(h))
    box = Polygon([(x + u * c - v * s, z + u * s + v * c) for u, v in ((a - 0.06, -d - 0.06), (b + 0.06, -d - 0.06), (b + 0.06, d + 0.06), (a - 0.06, d + 0.06))])
    return not any(fp[i].intersects(box) for i in fp_tree.query(box))


RACK_WIDE = ((-0.93, 1.17), (-1.17, 0.93), (-0.82, 1.17))      # m along the row, per variant (rack0 ... rack2 of src/world/props/geometry.js); its bicycles are 1.76 m long


def before_walls(x, z, h, variant):
    """(w36) A row of bicycles stands before the walls of the houses, not half inside them: 18 of 128 did, because only its middle was looked at."""
    a, b = RACK_WIDE[variant]
    return outside(x, z, h, a, b, 0.88)


def rack_stands(x, z):
    """The way a row of bicycles looks at (x, z), or None where it cannot stand: on the way of people, on grass, on a slope, far from street and house."""
    n = nearest_way(x, z)
    h = heading_to(x, z, n[2], n[3]) if n else 0
    if any(centre_dist(x + math.cos(math.radians(h)) * k, z + math.sin(math.radians(h)) * k) < 1.7 for k in (-0.65, 0.65)):
        return None
    kerbside = any(d <= w['half'] + 3.0 for w, d in near_ways(Point(x, z), 4)) or facade(x, z, 3.5)
    return None if on_grass(x, z) or relief(x, z) > 0.6 or not kerbside else h  # paved, level ground only


def off_walls(p, h, mapped, variant):
    """The free place for a row nearest to p that looks the same way, or else the one nearest to where the map has it, up to 4 m away."""
    for (x, z), most, way in ((p, 2.4, h), (mapped, 4.0, None)):
        for d in np.arange(0.1, most + 0.01, 0.1):
            for a in range(0, 360, 15):
                q = x + d * math.cos(math.radians(a)), z + d * math.sin(math.radians(a))
                own = rack_stands(*q) if (way is None or before_walls(*q, way, variant)) and clear(*q, 1.3) else None
                if own is not None and before_walls(*q, own if way is None else way, variant):
                    return (*q, own if way is None else way)
    return None


for e in tagged:
    t = e['tags']
    if t.get('amenity') == 'bicycle_parking' and not underground(t) and len(extra['racks']) < 220:
        p = find(*pos(e), 1.3, 4.0)
        h = rack_stands(*p) if p else None
        if h is not None:
            variant = rnd.randrange(3)
            q = (*p, h) if before_walls(*p, h, variant) else off_walls(p, h, pos(e), variant)
            if q:
                extra['racks'].append((*q, variant))
                occupy(*q[:2], 1.4)
            if not q or q[:2] != p:
                stats['racksOffWalls' if q else 'racksNoRoom'] = stats.get('racksOffWalls' if q else 'racksNoRoom', 0) + 1
for q in RACKS_SEEN:
    extra['racks'] = [r for r in extra['racks'] if math.dist(r[:2], q[:2]) > 1.6] + [q]
    occupy(*q[:2], 1.4)
extra['racks'] = [q for q in extra['racks'] if all(math.dist(q[:2], (a, b)) > r for a, b, r in RACKS_GONE)]

# the Fontaine de la Justice on the Palud
j = min(range(len(points['fountain'])), key=lambda i: math.hypot(points['fountain'][i][0] + 48.8, points['fountain'][i][1] + 843.3))
points['fountain'][j] = (*points['fountain'][j][:3], 2)


# ---------------------------------------------------------------- Wave 7: Swiss street furniture
CITY = json.load(open(ROOT / 'data-raw/props/city.json'))['elements']
extra.update({k: [] for k in ('stops', 'peds', 'plates', 'roadsigns', 'postboxes', 'recycling', 'ticketm', 'meters', 'hydrants', 'flags')})
extra['bollards'] = []  # real OSM bollards replace the generated rows
names = []


def name_id(n):
    if n not in names:
        names.append(n)
    return names.index(n)


def cpos(e):
    c = e.get('center', e)
    return local(c['lat'], c['lon'])


def put_point(key, e, r, *more, reach=2.5):
    p = find(*cpos(e), r, reach)
    if p:
        n = nearest_way(*p)
        h = heading_to(*p, n[2], n[3]) if n else 0
        extra[key].append((*p, h, *more))
        occupy(*p, r + 0.05)
    return p


# tl stops: one pole per point of busstops.json, named from OSM, lines from the route relations and the places of their stops
line_at = []
for e in ROUTES:
    for m in e['members']:
        if m['type'] == 'node' and e['tags'].get('ref') and ('stop' in m.get('role', '') or 'platform' in m.get('role', '')) and m['ref'] in ROUTE_NODES:
            line_at.append((local(ROUTE_NODES[m['ref']]['lat'], ROUTE_NODES[m['ref']]['lon']), e['tags']['ref']))
named = [(cpos(e), e['tags']) for e in CITY if e.get('tags', {}).get('name') and
         (e['tags'].get('highway') in ('bus_stop', 'platform') or e['tags'].get('public_transport') in ('platform', 'stop_position'))
         and e['tags'].get('subway') != 'yes' and e['tags'].get('train') != 'yes' and e['tags'].get('ferry') != 'yes']
named += [(p, {'name': name}) for p, name, _ in older.poles()]            # (stops as they were before the works: older.py)
line_at += [(p, ref) for p, _, refs in older.poles() for ref in refs]
STOP_SHIFTS = [0] + [s * k for k in (3, 6, 10, 15, 20, 25) for s in (1, -1)]    # m along the street
TOTEM_STEP = 0.6    # m: a totem stands on the pavement of its street, level with it


RAILS = STRtree([LineString(geom(e)) for e in OSM if e['type'] == 'way' and e.get('tags', {}).get('railway') == 'rail'
                 and not underground(e['tags']) and len(geom(e)) > 1])


def stop_street(x, z):
    """nearest_way for a bus stop: the nearest street level with the stop, not a car park ramp below its platform."""
    p, found = Point(x, z), []
    for w, d in near_ways(p, 15):
        if w['kind'] in FOOT:
            continue
        q = w['line'].interpolate(w['line'].project(p))
        found.append((abs(height_at(x, z) - height_at(q.x, q.y)) >= 1.0, d, q.x, q.y, w))
    if not found:
        return None
    found = [f for f in found if f[4]['kind'] != 'service' or f[4]['name']] or found       # no bus stops in a nameless drive (w19: the Royal Savoy's) while a street is near
    _, d, qx, qz, w = min(found, key=lambda f: f[:4])
    return w, d, qx, qz


def totem_spot(way, qx, qz, tx, tz, side):
    """(x, z, kerb x, kerb z) beside the street at its stop. Where the ground there is not the street's (a bridge deck,
    the bank of an underpass, a terrace, the railway over the street) the totem moves along the street, up to 25 m; None when nowhere fits."""
    for along in STOP_SHIFTS:
        if along:
            n = nearest_way(qx + tx * along, qz + tz * along, vehicles_only=True, reach=4)
            if not n or n[0]['name'] != way['name']:
                continue
            w, _, cx, cz = n
        else:
            w, cx, cz = way, qx, qz
        if w['bridge']:
            continue
        for off in (1.4, 2.0, 2.8, 3.8, 0.9):
            px, pz = cx - tz * side * (w['half'] + off), cz + tx * side * (w['half'] + off)
            if clear(px, pz, 0.12, True) and not walled_off((cx, cz), (px, pz)) and not len(RAILS.query(Point(cx, cz), 'dwithin', 8)) and abs(height_at(px, pz) - height_at(cx, cz)) < TOTEM_STEP:
                if along:
                    stats['stopsMoved'] = stats.get('stopsMoved', 0) + 1
                return px, pz, cx, cz
    stats['stopsNoSpot'] = stats.get('stopsNoSpot', 0) + 1
    return None


def lines_at(x, z, r):
    return ' '.join(sorted({ref for q, ref in line_at if math.dist((x, z), q) < r}, key=lambda t: (len(t), t))[:5])


for s in SHELTERS:                       # the stop a shelter belongs to: the nearest with a name
    s['name'] = s['lines'] = -1
    d, q, t = min((math.dist(s['at'], q), q, t['name']) for q, t in named)
    if s['kind'] in ('city', 'pully', 'small') and d < 60:
        s['name'], s['lines'] = name_id(t.replace('Lausanne, ', '')), name_id(lines_at(*s['at'], 30) or lines_at(*q, 25) or lines_at(*q, 60))


def at_shelter(x, z):
    """a totem here would stand before or beside a shelter that has the stop's name on it"""
    return any(abs(u) < s['l'] / 2 + 9 and -5 < v < 4 for s in SHELTERS if s['kind'] in ('city', 'pully') for u, v in [shelter_uv(s, x, z)])


for x, z in json.load(open(ROOT / 'public/data/roads/busstops.json'))['stops']:
    if not inside(x, z):
        continue
    close = [(math.dist((x, z), q), t) for q, t in named if math.dist((x, z), q) < 30]
    if not close:
        continue
    name = min(close, key=lambda c: c[0])[1]['name'].replace('Lausanne, ', '')
    n = stop_street(x, z)
    if not n:
        continue
    w, d, qx, qz = n
    line = w['line']
    a, b = line.interpolate(max(line.project(Point(x, z)) - 1, 0)), line.interpolate(line.project(Point(x, z)) + 1)
    L = math.dist((a.x, a.y), (b.x, b.y)) or 1
    nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
    side = 1 if d < 0.6 or (x - qx) * nx + (z - qz) * nz > 0 else -1
    spot = totem_spot(w, qx, qz, (b.x - a.x) / L, (b.y - a.y) / L, side)
    if spot:
        qx, qz, spot = spot[2], spot[3], spot[:2]
    # one totem per stop and direction: a second pole of the same name within 15 m is a mapping duplicate
    if not spot or any(math.dist(spot, (s[0], s[1])) < 8 or (names[s[3]] == name and math.dist(spot, (s[0], s[1])) < 15)
                       for s in extra['stops']):
        stats['stopsDuplicate'] = stats.get('stopsDuplicate', 0) + 1
        continue
    if at_shelter(*spot):
        stats['stopsWithShelter'] = stats.get('stopsWithShelter', 0) + 1
        continue
    h = heading_to(*spot, qx, qz)
    extra['stops'].append((*spot, h, name_id(name), name_id(lines_at(x, z, 25))))
    occupy(*spot, 0.3)

# pedestrian heads with push-buttons: both ends of every signalled crossing. The crossed road is the one the
# OSM crossing way runs across (near a junction the nearest centreline is often the side street, which turned the
# heads to face the traffic instead of the far kerb)
cross_dir = {}
for e in OSM:
    if e['type'] == 'way' and e.get('tags', {}).get('footway') == 'crossing' and len(e.get('geometry', [])) >= 2:
        g = geom(e)
        L = math.dist(g[0], g[-1])
        if L > 0.5:
            for nid in e.get('nodes', []):
                cross_dir[nid] = ((g[-1][0] - g[0][0]) / L, (g[-1][1] - g[0][1]) / L)


def crossed_way(x, z, d):
    """Vehicle way within 3 m of (x, z) most nearly perpendicular to the crossing direction d."""
    best = None
    for w, dist in near_ways(Point(x, z), 3):
        if w['kind'] in FOOT or dist > w['half'] + 3:
            continue
        line = w['line']
        s_ = line.project(Point(x, z))
        a, b = line.interpolate(max(s_ - 1, 0)), line.interpolate(min(s_ + 1, line.length))
        L = math.dist((a.x, a.y), (b.x, b.y)) or 1
        along = abs(((b.x - a.x) * d[0] + (b.y - a.y) * d[1]) / L)
        if best is None or (along, dist) < best[0]:
            best = ((along, dist), w)
    return best[1] if best else None


stats['pedsByCrossingWay'] = 0
for e in tagged:
    t = e['tags']
    if e['type'] != 'node' or t.get('highway') != 'crossing' or not (t.get('crossing') == 'traffic_signals' or t.get('crossing:signals') == 'yes'):
        continue
    if e['id'] in LIGHTS_SEEN:
        for r in LIGHTS_SEEN[e['id']]:
            extra['peds'].append(r)
            occupy(r[0], r[1], 0.2)
        continue
    x, z = pos(e)
    n = nearest_way(x, z, vehicles_only=True, reach=3)
    if not n or any(math.dist((x, z), (a, b)) < 6 for a, b, *_ in extra['peds']):
        continue
    w = n[0]
    if e['id'] in cross_dir:
        w = crossed_way(x, z, cross_dir[e['id']]) or w
        stats['pedsByCrossingWay'] += w is not n[0]
    s_ = w['line'].project(Point(x, z))
    a, b = w['line'].interpolate(max(s_ - 1, 0)), w['line'].interpolate(s_ + 1)
    L = math.dist((a.x, a.y), (b.x, b.y)) or 1
    nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
    q, half = w['line'].interpolate(s_), half_at(w, s_)
    for side in (-1, 1):
        px, pz = cross.off_corner(q.x + nx * side * (half + 0.65) + 1.6 * nz, q.y + nz * side * (half + 0.65) - 1.6 * nx, 0.4)
        if clear(px, pz, 0.1, True) and fp_gap(px, pz) >= FACADE_GAP:
            extra['peds'].append((px, pz, heading_to(0, 0, -nx * side, -nz * side)))
            occupy(px, pz, 0.2)

for i, p in enumerate(extra['peds']):
    s_ = min(extra['signals'], key=lambda q: math.dist(p[:2], q[:2]), default=None)
    if s_ and math.dist(p[:2], s_[:2]) < 3.0:
        extra['peds'][i] = (s_[0], s_[1], p[2])

# road signs. kinds: 0 one-way, 1 no entry, 2 pedestrian zone, 3 zone 30, 4 parking, 5 give way, 6 priority road, 7 stop, 8 meeting zone, 9 roundabout (under a give way sign, on its pole)
osm_ways = {e['id']: e for e in OSM if e['type'] == 'way' and 'highway' in e.get('tags', {})}


ZONE_BOARDS = [(o['x'], o['z']) for o in json.loads((ROOT / 'pipeline/props/places.json').read_text()) if o['k'] == 'meetingZone']      # (w19) boards of a 20 zone where they really stand
WALK_BOARDS = [(o['x'], o['z']) for o in json.loads((ROOT / 'pipeline/props/places.json').read_text()) if o['k'] == 'walkZoneBoard']      # (w28) and of a pedestrian zone
ZONE_GATES = [(o['x'], o['z'], o['t']) for o in json.loads((ROOT / 'pipeline/props/places.json').read_text()) if o['k'].startswith('zoneGate')]      # (w20x) and the green gates of the 30 zones with what hangs in them


def sign(kind, x, z, h, gap=20):
    if kind == 8 and any(math.dist((x, z), q) < 45 for q in ZONE_BOARDS) or kind == 2 and any(math.dist((x, z), q) < 25 for q in WALK_BOARDS):
        return
    if any((d := math.dist((x, z), q[:2])) < 30 and (kind == 3 or kind == 0 and 'oneway' in q[2] or kind == 1 and d < 16 and 'noentry' in q[2]) for q in ZONE_GATES):
        return
    if not any(k == kind and math.dist((x, z), (a, b)) < gap for a, b, _, k in extra['roadsigns']):
        extra['roadsigns'].append((x, z, h, kind))
        occupy(x, z, 0.3)


def end_sign(kind, w, at_start, facing_in, gap=25, dist=6.0):
    """Sign beside the end of a way, facing whoever comes from the junction (facing_in) or leaves it."""
    way = street_line(w) if at_start else reverse(street_line(w))
    if way['line'].length < dist + 4:
        return
    c = way['line'].interpolate(dist)
    r = roadside(c.x, c.y, way, 1 if facing_in else -1)
    if r:
        sign(kind, *r, gap)
    return bool(r)


ends = {}
for w in ROADS:
    if len(w['pts']) >= 4 and not w['tunnel'] and not w['bridge']:
        for nid in w['nodes']:
            ends.setdefault(nid, []).append(w)


def speed(w):
    v = osm_ways.get(w['id'], {}).get('tags', {}).get('maxspeed', '')
    return int(v) if v.isdigit() else None


CAR = ('primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'service')
for w in ROADS:
    if len(w['pts']) < 4 or w['tunnel'] or w['bridge'] or w['kind'] not in CAR + ('pedestrian',):
        continue
    for at_start in (True, False):
        others = [o for o in ends.get(w['nodes'][0 if at_start else -1], []) if o['id'] != w['id'] and o['kind'] in CAR]
        if not others:
            continue
        if w['oneway'] and w['kind'] in ('residential', 'tertiary', 'unclassified', 'secondary') and w['name'] and not any(o['name'] == w['name'] for o in others):
            end_sign(0 if at_start else 1, w, at_start, True, 40)
        if w['kind'] == 'pedestrian' and w['name']:
            any(end_sign(2, w, at_start, True, 25, d) for d in (2.5, 4.5, 7, 10, 13))      # (w20: behind the carriageway it begins at, not on it)
        v = speed(w)
        if v in (20, 30) and w['kind'] != 'service' and all((speed(o) or 50) > v for o in others):
            end_sign(3 if v == 30 else 8, w, at_start, True, 45)
for e in CITY:
    t = e.get('tags', {})
    if t.get('highway') in ('give_way', 'stop'):
        x, z = cpos(e)
        n = nearest_way(x, z, vehicles_only=True, reach=3) if inside(x, z) else None
        if not n:
            continue
        kind = 7 if t['highway'] == 'stop' else 5
        pts = list(n[0]['line'].coords)
        d = 1 if n[0]['line'].project(Point(x, z)) > n[0]['line'].length / 2 else -1  # drivers head for the nearer end
        r = roadside(x, z, n[0], d)
        if r:
            sign(kind, *r, 12)
            m = nearest_way(*(pts[-1] if d > 0 else pts[0]), vehicles_only=True, reach=2)
for x, z, *_ in list(extra['signs']):
    pass


# (w19) "Kreisverkehrsplatz" (2.41.1) with "kein Vortritt" over it, on one pole, at every way into a roundabout: the rings of the map and the small ones with a dome
RINGS = {i for i, w in osm_ways.items() if w['tags'].get('junction') in ('roundabout', 'circular')}
into_ring = {}                                                    # node of a ring -> m from there to where its outer edge is, about
for w in ROADS:
    if w['id'] in RINGS and w['kind'] in CAR:
        for nid in w['nodes']:
            into_ring[nid] = w['width'] / 2 + 1.0
into_ring.update({q['node']: q['out'] + 0.5 for q in DOMES})


def ways_in(nid, d0, line=None, seen=()):
    """The ways on which one drives towards a node: (way as it is driven, m along it where the ring begins). One that is too short for that: those before it."""
    for w in ends.get(nid, []):
        if w['id'] in RINGS or w['id'] in seen or w['kind'] not in CAR or w['kind'] == 'service' or w['nodes'][0] == w['nodes'][-1]:
            continue
        k = w['nodes'].index(nid)
        for on in (True, False):                                  # (towards the node along the way, and against it)
            if (w['oneway'] and not on) or k == (0 if on else len(w['nodes']) - 1):
                continue
            way = street_line(w) if on else reverse(street_line(w))
            if line is not None:                                  # (straight on only)
                (ax, az), (bx, bz) = way['line'].coords[-2:]
                (cx, cz), (dx, dz) = line.coords[:2]
                if (bx - ax) * (dx - cx) + (bz - az) * (dz - cz) < 0.7 * math.hypot(bx - ax, bz - az) * math.hypot(dx - cx, dz - cz):
                    continue
            to = way['line'].project(Point(w['pts'][2 * k], w['pts'][2 * k + 1])) if 0 < k < len(w['nodes']) - 1 else way['line'].length
            if to < d0 + 1:
                yield from ways_in(w['nodes'][0 if on else -1], d0 - to, way['line'], (*seen, w['id']))
            else:
                yield w, way, to - d0


stats['roundaboutSigns'], stats['roundaboutEntriesWithout'] = 0, []
for nid, d0 in into_ring.items():
    for w, way, at_ in ways_in(nid, d0):
        spot, c = None, way['line'].interpolate(at_)
        for side in (1, -1):                                      # right of the lane, there or up to 12 m before it; else on its left, if there is an island or a kerb near
            for e in np.arange(0, min(12.1, at_ - 1), 1.5):
                if spot is None:
                    p = way['line'].interpolate(at_ - e)
                    r = roadside(p.x, p.y, way, side)
                    if not r or side < 0 and math.dist(r[:2], (p.x, p.y)) >= 6:
                        continue
                    h_ = r[2] if side > 0 else (r[2] + 180) % 360
                    # (a give way sign of the same entry moves on to this pole, below; one for those who leave stays where it is)
                    if all(q[3] == 9 or q[3] == 5 and math.cos(math.radians(q[2] - h_)) > 0.6 or math.dist(q[:2], r[:2]) > 1.6 for q in extra['roadsigns']):
                        spot = (r[0], r[1], h_)
        if not spot:
            stats['roundaboutEntriesWithout'].append([w['id'], round(c.x, 1), round(c.y, 1)])
            continue
        if any(q[3] == 9 and math.dist(q[:2], spot[:2]) < 3 for q in extra['roadsigns']):
            continue
        # (the give way sign that stands there already moves on to this pole)
        extra['roadsigns'] = [q for q in extra['roadsigns'] if not (q[3] == 5 and math.dist(q[:2], (c.x, c.y)) < 14 and math.cos(math.radians(q[2] - spot[2])) > 0.6)] + [(*spot, 9)]
        occupy(spot[0], spot[1], 0.3)
        stats['roundaboutSigns'] += 1
for w in ROADS:  # priority road: along primaries, after junctions
    if w['kind'] == 'primary' and len(w['pts']) >= 4 and not w['bridge'] and not w['tunnel']:
        end_sign(6, w, True, False, 220, 14)

# street-name plates: on the facade right beside the building corner next to a junction
# spots where the game draws no wall behind the footprint (landmark models, open ground floors, closed-up blocks):
# measured in the running game by tools/wall-mounts.mjs --write
NO_WALL = json.load(open(ROOT / 'pipeline/props/no_wall.json')) if (ROOT / 'pipeline/props/no_wall.json').exists() else []


def goes_on(i, c, ux, uz, nx, nz):
    """Does the front of house i go straight on over the corner c, on another outline of the same house? Its windows run over that joint (report 7)"""
    x, z = c[0] - ux * 0.5, c[1] - uz * 0.5
    p = Point(x - nx * 0.3, z - nz * 0.3)
    return any(k != i and fp_house[k] == fp_house[i] and fp[k].contains(p) for k in fp_tree.query(p)) and not in_fp(x + nx * 0.3, z + nz * 0.3)


def corners(j, reach=16):
    """(distance, x, z, nx, nz) plate spots 0.45 m from each real footprint corner near j, facing the street."""
    out = []
    for i in fp_tree.query(Point(j).buffer(reach)):
        ring = list(fp[i].exterior.coords)[:-1]
        n = len(ring)
        for k in range(n):
            c = ring[k]
            if math.dist(c, j) > reach:
                continue
            for other, third in ((ring[k - 1], ring[(k + 1) % n]), (ring[(k + 1) % n], ring[k - 1])):
                L, M2 = math.dist(c, other), math.dist(c, third)
                if L < 1.4 or M2 < 1.0:
                    continue
                ux, uz = (other[0] - c[0]) / L, (other[1] - c[1]) / L
                vx, vz = (third[0] - c[0]) / M2, (third[1] - c[1]) / M2
                if ux * vx + uz * vz < -0.77:  # nearly straight: not a corner
                    continue
                x, z = c[0] + ux * 0.45, c[1] + uz * 0.45
                nx, nz = -uz, ux
                if fp[i].contains(Point(x + nx * 0.2, z + nz * 0.2)):
                    nx, nz = -nx, -nz
                if goes_on(i, c, ux, uz, nx, nz):
                    continue
                if any(math.dist((x, z), q[:2]) < (q[2] if len(q) > 2 else 0.3) for q in NO_WALL):
                    continue
                if in_fp(x + nx * 0.6, z + nz * 0.6) or (j[0] - x) * nx + (j[1] - z) * nz <= 0.5 or centre_dist(x + nx * 0.2, z + nz * 0.2) < 1.2:
                    continue
                out.append((math.dist((x, z), j), x + nx * 0.03, z + nz * 0.03, nx, nz))
    return sorted(out)


def walled(spots):
    """The spots with a drawn wall behind the plate (plate_walls.mjs), as a set of (x, z)."""
    out = subprocess.run(['node', str(ROOT / 'pipeline/props/plate_walls.mjs')], input=json.dumps(spots), capture_output=True, text=True, check=True)
    return {tuple(q[:2]) for q, ok in zip(spots, json.loads(out.stdout)) if ok}


def junction_xz(w, nid):
    k = w['nodes'].index(nid)
    return (w['pts'][2 * k], w['pts'][2 * k + 1]) if 2 * k + 1 < len(w['pts']) else None


# the mouth of a passage makes two corners in the outline of a house: no lantern and no plate in it or on its frame (w19)
_o = ROOT / 'public/data/buildings/openings.json'
_m = [LineString([m[:2], m[2:4]]) for o in (json.loads(_o.read_text())['openings'] if _o.exists() else []) for m in o.get('m', [])]
MOUTHS = STRtree(_m)


def off_mouths(x, z, d=0.6):
    return len(MOUTHS.query(Point(x, z), predicate='dwithin', distance=d)) == 0


at = {j for nid, lst in ends.items() for w in lst if w['name'] and (j := junction_xz(w, nid)) and inside(*j)}
WALLED = walled(sorted({q[1:] for j in at for q in corners(j) if off_mouths(*q[1:3])}))
done = []
for nid, lst in ends.items():
    if len({w['name'] for w in lst if w['name']}) < 2:
        continue
    for w in lst:
        if not w['name'] or w['kind'] == 'platform' or w['name'].split(' ')[0] in ('Tunnel', 'Parking'):      # (w20: a tunnel or a car park has no blue plate)
            continue
        j = junction_xz(w, nid)
        if not j or not inside(*j) or any(n == w['name'] and math.dist(j, q) < 55 for n, q in done):
            continue
        for _, x, z, nx, nz in corners(j):
            if (x, z) in WALLED and not any(math.dist((x, z), (a, b)) < 1.3 for a, b, *_ in extra['plates']):
                extra['plates'].append((x, z, heading_to(x, z, x + nx, z + nz), name_id(w['name'])))
                done.append((w['name'], j))
                break

# wall lanterns hang on the pier beside a building corner, never across a window
hung = []
for x, z, h in extra['lanterns']:
    j = (x + 2 * math.sin(math.radians(h)), z - 2 * math.cos(math.radians(h)))
    for _, cx, cz, nx, nz in corners(j, 9):
        if off_mouths(cx, cz) and all(math.dist((cx, cz), q[:2]) > 9 for q in hung) and all(math.dist((cx, cz), q[:2]) > 1.2 for q in extra['plates']):
            hung.append((cx, cz, heading_to(cx, cz, cx + nx, cz + nz)))
            break
# raised decks the DTM does not know (lantern would hang at deck/ankle height): Hotel des Postes west terrace
LANTERN_SKIP = [(-94.7, -577.5, 12.0), (112.0, -1131.0, 6.0), (-89.8, -836.3, 3.0), (104.0, -820.5, 6.0), (211.2, -1170.5, 3.0)]  # (the second: front of the Parlement, no lantern on any photo; the third: the light well beside the Passage de l'Hotel de Ville, w19; then the north front of the Gymnase de la Mercerie, none on the photograph; the west front of the police headquarters, none in the laser survey, w28)
extra['lanterns'] = [q for q in hung if all(math.dist(q[:2], (a, b)) > r for a, b, r in LANTERN_SKIP)]

# benches and bins: not through a tree trunk; benches only where both ends touch the ground
sys.path.append(str(ROOT / 'pipeline/trees'))
from trees_file import stems  # noqa: E402
TRUNKS = STRtree([Point(x, z) for x, z in stems(ROOT / 'public/data/trees/trees.bin.gz')])


def hits_trunk(g, d):
    return len(TRUNKS.query(g, predicate='dwithin', distance=d)) > 0


def bench_ok(x, z, h):
    """No trunk through it, and a bench you could sit on: the seat stays level, so the ground under it and in front
    of it (feet) may only fall BENCH_RELIEF (the legs reach 0.35 m below the seat frame, src/world/props/geometry.js)."""
    ux, uz = math.cos(math.radians(h)) * 0.85, math.sin(math.radians(h)) * 0.85
    a, b = (x - ux, z - uz), (x + ux, z + uz)
    return not on_street(x, z, 0.35) and not hits_trunk(LineString([a, b]), 0.6) and rect_relief(x, z, h, -1.0, 1.0, -0.9, 0.45) <= BENCH_RELIEF


def path_side(x, z, h):
    """A bench stands at the edge of a path, never on it (QA w13 ouchy-13: a seat in the middle of the Quai de
    Belgique): behind the edge of ways up to 6 m wide, on the side it was mapped on, facing the path. On wider
    ones (squares, pedestrian streets) it keeps its place 1.5 m clear of the riding line. None: no room."""
    def clash(a, b):
        return [(w, d) for w, d in near_ways(Point(a, b), 1.0)
                if not w['bridge'] and d < (w['half'] + 0.35 if w['half'] <= 3.0 else 1.5)]
    bad = clash(x, z)
    if not bad:
        return x, z, h
    w, _ = min(bad, key=lambda c: c[1])
    s = w['line'].project(Point(x, z))
    a, b, q = w['line'].interpolate(max(s - 0.5, 0)), w['line'].interpolate(min(s + 0.5, w['line'].length)), w['line'].interpolate(s)
    L = math.dist((a.x, a.y), (b.x, b.y)) or 1
    nx, nz = -(b.y - a.y) / L, (b.x - a.x) / L
    own = 1 if (x - q.x) * nx + (z - q.y) * nz >= 0 else -1
    gap = (w['half'] if w['half'] <= 3.0 else 1.1) + 0.45
    for side in (own, -own):
        for along in (0, 1.5, -1.5, 3, -3):
            px, pz = q.x + nx * side * gap - nz * along, q.y + nz * side * gap + nx * along
            face = heading_to(px, pz, px - nx * side, pz - nz * side)
            if (inside(px, pz) and not clash(px, pz) and not in_building(px, pz) and not in_fp(px, pz)
                    and height(px, pz) > META['lakeLevel'] + 0.05 and not near_dock(Point(px, pz), 0.95)
                    and not_on_pole(px, pz) and bench_ok(px, pz, face) and all(math.dist((px, pz), f[:2]) > f[2] + 1.25 for f in fountains if f[3] in (4, 5))):
                return px, pz, face
    return None


stats['benchesSteep'] = sum(not bench_ok(*p) for p in points['bench'])
_side = [path_side(*p) for p in points['bench']]
stats['benchesOffPath'] = sum(q is not None and q[:2] != p[:2] for p, q in zip(points['bench'], _side))
stats['benchesNoRoom'] = sum(q is None for q in _side)
points['bench'] = []
for q in _side:
    if q and all(math.dist(q[:2], p[:2]) >= 1.9 for p in points['bench']):
        points['bench'].append(q)
points['bench'] = [(*beside_parapet(x, z, 0.45), h) for x, z, h in points['bench']]      # (w19) none in the quay's parapet
points['bench'] = [p for p in points['bench'] if bench_ok(*p)]
BOATS = [LineString([(x - math.sin(math.radians(d)) * 1.6, z + math.cos(math.radians(d)) * 1.6), (x + math.sin(math.radians(d)) * 1.6, z - math.cos(math.radians(d)) * 1.6)])
         for x, z, d, _ in json.load(open(ROOT / 'pipeline/shore/traced.json'))['pedalos']]
points['bench'] = [p for p in points['bench'] if all(b.distance(Point(p[:2])) > 1.2 for b in BOATS)]      # one was mapped where the pedal boats lie
SEATS = [(o['x'], o['z'], o['h']) for o in json.loads((ROOT / 'pipeline/props/places.json').read_text()) if o['k'] == 'bench']      # (w28) benches seen on a photo stay where they stand, also on the asphalt of a path
points['bench'] = [p for p in points['bench'] if all(math.dist(p[:2], q[:2]) > 1.9 for q in SEATS)] + SEATS


def off_trunk(p, d, r, fits=lambda x, z, *_: True):
    """p, or where a trunk stands closer than d: the nearest free place up to 1.2 m aside (w20: such things were left out before), or None"""
    if not hits_trunk(Point(p[:2]), d):
        return p
    here = occupied.get((int(p[0] // 16), int(p[1] // 16)), [])
    own = next((c for c in here if c[:2] == p[:2]), None)
    if own:
        here.remove(own)
    for m in (0.3, 0.6, 0.9, 1.2):
        for a in range(0, 360, 30):
            x, z = p[0] + m * math.cos(math.radians(a)), p[1] + m * math.sin(math.radians(a))
            if not hits_trunk(Point(x, z), d) and clear(x, z, r) and not on_grass(x, z) and relief(x, z) <= 0.6 and fits(x, z, *p[2:]):
                occupy(x, z, own[2] if own else r)
                stats['offTrunk'] = stats.get('offTrunk', 0) + 1
                return (x, z, *p[2:])
    stats['atTrunk'] = stats.get('atTrunk', 0) + 1


for k, d, r in (('bins', 0.55, 0.25), ('tables', 1.0, 0.9), ('planters', 0.6, 0.4), ('racks', 1.0, 0.9)):
    extra[k] = [q for q in (off_trunk(p, d, r, *([before_walls] if k == 'racks' else [])) for p in extra[k]) if q]

_yard = json.loads((ROOT / 'public/data/hero-gare/gare.json').read_text())['frame']


def on_platforms(x, z):
    """on platforms 3 to 8 of the station: what stands there is measured and drawn with it (src/world/hero-gare/quay-plan.js)"""
    c, s, dx, dz = math.cos(_yard['theta']), math.sin(_yard['theta']), x - _yard['ox'], z - _yard['oz']
    return -30 < dx * c + dz * s < 262 and 38 < dz * c - dx * s < 82


# post boxes, recycling, machines, meters, hydrants, bollards
WASTE = [(o['x'], o['z']) for o in json.loads((ROOT / 'pipeline/props/places.json').read_text()) if o['k'] in ('wastePost', 'wasteBell', 'clothesBin', 'tinBin', 'wheelBin')]      # (w28) recycling points as the aerial photo of 2023 and the laser show them: they stand for the map's point
for e in CITY:
    t = e.get('tags', {})
    if not inside(*cpos(e)) or underground(t):
        continue
    if t.get('amenity') == 'post_box':
        put_point('postboxes', e, 0.3)
    elif t.get('amenity') == 'recycling' and t.get('recycling_type') != 'centre':
        if all(math.dist(cpos(e), q) > 9 for q in WASTE) and not on_platforms(*cpos(e)):
            put_point('recycling', e, 1.0)
    elif t.get('vending') == 'public_transport_tickets':
        if not at_desk(*cpos(e), 3.5):
            put_point('ticketm', e, 0.45)
    elif t.get('vending') == 'parking_tickets':
        if put_point('meters', e, 0.25):
            x, z = extra['meters'][-1][:2]
            r = find(x + 0.8, z + 0.8, 0.1, 2)
            if r:
                sign(4, *r, extra['meters'][-1][2], 15)
    elif t.get('emergency') == 'fire_hydrant' and t.get('fire_hydrant:type') not in ('underground', 'wall'):
        put_point('hydrants', e, 0.18)
PLAIN = {'meter': 'meters', 'hydrant': 'hydrants', 'bin': 'bins'}                     # (w20x) of the kinds the map has, where a photo shows one it does not have (places.json)
for o in json.loads((ROOT / 'pipeline/props/places.json').read_text()):
    if o['k'] in PLAIN:
        extra[PLAIN[o['k']]].append((o['x'], o['z'], o['h']))
# the blue P where one drives in to a public car park (OSM access=yes, 100 m2 and more; the park and rides have boards of their own): on the street before it
with open(ROOT / 'pipeline/roads/street_survey.json') as f:
    BAYS = [LineString(np.reshape(b[3:], (-1, 2))) for b in json.load(f)['bays']]
bay_tree = STRtree(BAYS)
for e in OSM:
    t = e.get('tags', {})
    if e['type'] != 'way' or t.get('amenity') != 'parking' or t.get('access') not in ('yes', 'public') or e['id'] in (24683929, 35827071) or underground(t) \
            or t.get('parking') in ('underground', 'multi-storey', 'rooftop') or len(e.get('geometry', [])) < 4:
        continue
    lot = Polygon(geom(e)).buffer(0)
    if lot.area < 100 or not inside(lot.centroid.x, lot.centroid.y):
        continue
    streets = sorted(((street_line(w)['line'].distance(lot), k) for k, w in enumerate(ROADS) if w['kind'] in CAR[:6] and not w['tunnel'] and not w['bridge']
                      and math.dist(w['pts'][:2], (lot.centroid.x, lot.centroid.y)) < 600))
    streets = [q for q in streets if q[0] < 40]
    done = False
    for _, k in streets[:3]:
        way = street_line(ROADS[k])
        line = way['line']
        s0 = line.project(lot.centroid)
        for back in (8, 14, 20, 26, 2, 32, 40):
            for d in ((1,) if ROADS[k]['oneway'] else (1, -1)):
                s_ = s0 - d * (back + math.sqrt(lot.area) / 4)
                if done or not 3 < s_ < line.length - 3:
                    continue
                c = line.interpolate(s_)
                r = roadside(c.x, c.y, way, d)
                if r and not lot.buffer(.5).contains(Point(r[:2])) and not len(bay_tree.query(Point(r[:2]).buffer(.7), 'intersects')):
                    n0 = len(extra['roadsigns'])
                    sign(4, *r, 25)
                    done = True
                    stats['parkingSigns'] = stats.get('parkingSigns', 0) + (len(extra['roadsigns']) > n0)
    if not done:
        print('no place for the P sign of', e['id'])
for e in CITY:
    if e.get('tags', {}).get('barrier') == 'bollard' and inside(*cpos(e)):
        x, z = cpos(e)
        if clear(x, z, 0.1, mapped=True):
            extra['bollards'].append((x, z, 0))
            occupy(x, z, 0.15)

for x, z, _ in PETIT['bollards']:
    if clear(x, z, 0.1, mapped=True):
        extra['bollards'].append((x, z, 0))
        occupy(x, z, 0.15)

# (w21) the row across the Rue du Petit-Rocher, on the aerial photo of 2023; the map has the one that sinks, in the middle of the street
ROWS_SEEN = [(-615.85, -1071.5), (-614.35, -1070.55), (-612.8, -1069.75), (-611.0, -1069.1)]
# (w30) and on the museums' square, along the railway, two rows of fifteen posts for bicycles (their shadows on the same photo; the map: bollards for 30 bicycles): from there every 1.0054 m, in the axes of the museum
_t = math.radians(19)
ROWS_SEEN += [(round(-744.5 + a * math.cos(_t) + 1.25 * math.sin(_t), 2), round(-437.5 + a * math.sin(_t) - 1.25 * math.cos(_t), 2)) for s in (-45.275, -25.975) for a in (s + 1.0054 * k for k in range(15))]
extra['bollards'] = [b for b in extra['bollards'] if min(math.dist(b[:2], q) for q in ROWS_SEEN) > 1.2] + [(x, z, 0) for x, z in ROWS_SEEN]
for x, z in ROWS_SEEN:
    occupy(x, z, 0.15)

# (w20u) posts on the refuges: street photos of 2024 and the laser (refuge_posts.json). They take the place of a bollard of the map; a mast that stands there already stays
REFUGES = [(x, z) for x, z, _ in json.loads((ROOT / 'pipeline/props/refuge_posts.json').read_text())['posts']]
extra['bollards'] = [b for b in extra['bollards'] if not any(math.dist(b[:2], q) < 0.9 for q in REFUGES)]
for x, z in REFUGES:
    occupy(x, z, 0.15)


extra['flags'] = []        # (the banner masts of Ouchy are measured: quay.json)

# the tall masts of the Place de la Navigation stand where OSM maps them
MASTS = []
for e in tagged:
    if e['type'] == 'node' and e['tags'].get('highway') == 'street_lamp':
        x, z = pos(e)
        if -745 < x < -640 and 760 < z < 865:
            MASTS.append((x, z, heading_to(x, z, x + 1, z - 1)))
keep = [(l, s) for l, s in zip(points['lamp'], lamp_style) if all(math.dist(l[:2], m[:2]) > 9 for m in MASTS)]
points['lamp'] = [l for l, _ in keep] + MASTS
lamp_style = [s for _, s in keep] + [3] * len(MASTS)
# (w20) and the one in the middle of a roundabout
for q in ROUND:
    if 'lamp' in q:
        points['lamp'].append((*q['at'], 0)); lamp_style.append(q['lamp'])
stats['masts'] = len(MASTS)

# ---- (w19) a slim post leaves PASS metres of pavement on its wider side. Where laser or photo show the post: posts.json. Else it moves back to the
# wall or out to the kerb if that makes room; a lamp we made up (not one of the MASTS) that finds none is not there.
PASS = 1.2
_barriers = [LineString(r) for k in ('wall', 'fence') for _, r in lines[k] if len(r) > 1]
_barrier_tree = STRtree(_barriers)


def pavement_at(x, z, far=6.0):
    """(metres to the kerb, metres to what stands behind, unit vector away from the kerb); None on a street or away from one."""
    p = Point(x, z)
    s = STREETS[street_tree.nearest(p)]
    ds = s.distance(p)
    if not 0 < ds < 3.5:
        return None
    q = nearest_points(s, p)[0]
    u = ((x - q.x) / ds, (z - q.y) / ds)
    ray = LineString([(x + u[0] * 0.02, z + u[1] * 0.02), (x + u[0] * far, z + u[1] * far)])
    back = far
    for tree, off in ((fp_tree, 0), (HEDGE_TREE, 0.35), (_barrier_tree, 0), (street_tree, 0), (FACE_TREE, 0)):
        for k in tree.query(ray, 'intersects'):
            back = min(back, max(ray.intersection(tree.geometries[k]).distance(p) - off, 0))
    return ds, back, u


def with_room(x, z):
    """Where the post stands so that one gets past it; None when there is no such place."""
    r = pavement_at(x, z)
    if r is None or max(r[:2]) >= PASS:
        return x, z
    ds, back, u = r
    for m in (back - 0.15, 0.3 - ds):       # against the wall; at the kerb
        if max(ds + m, back - m) >= PASS:
            return x + u[0] * m, z + u[1] * m
    return None


stats['posts'] = dict(seen=0, moved=0, dropped=0)
for _k, _l in [('lamp', points['lamp'])] + [(k, extra[k]) for k in ('signals', 'signs', 'roadsigns', 'peds', 'stops', 'meters')]:
    _known = {}
    for _q in (q for q in SEEN_POSTS if q['k'] == _k):
        _from = _q.get('from', _q['to'])
        i = min(range(len(_l)), key=lambda i: math.dist(_l[i][:2], _from))
        assert math.dist(_l[i][:2], _from) < 1.5, _q
        _known[i] = _q['to']
    _gone = set()
    for i, p in enumerate(_l):
        q = _known.get(i) or with_room(*p[:2])
        if q is None:
            if _k == 'lamp' and lamp_style[i] != 3:
                _gone.add(i)
            continue
        if math.dist(q, p[:2]) > 0.01:
            _l[i] = (*q, *p[2:])
            stats['posts']['seen' if i in _known else 'moved'] += 1
    stats['posts']['dropped'] += len(_gone)
    _l[:] = [p for i, p in enumerate(_l) if i not in _gone]
    if _k == 'lamp':
        lamp_style = [s for i, s in enumerate(lamp_style) if i not in _gone]
print('posts in the way', stats['posts'])

# (w20z) nothing stands in a bus shelter: what is mapped there moves out at the nearest side of it, off the street; a lamp that finds no place is not there
def out_of_shelter(x, z, r=0.3):
    s = in_shelter(x, z, r)
    if not s:
        return x, z
    (u, v), a, b = shelter_uv(s, x, z), s['l'] / 2 + r + 0.05, s['w'] / 2 + r + 0.05
    spots = [(abs(q - (u, v)[k]), shelter_at(s, *((q, v) if k == 0 else (u, q)))) for k, q in ((0, -a), (0, a + s['desk']), (1, -b), (1, b))]
    return next((q for _, q in sorted(spots) if not on_street(*q, 0.1) and not in_fp(*q) and not in_wall(*q, 0.1) and not in_shelter(*q, r)), None)


stats['outOfShelters'] = {}
for _k, _l in [('lamp', points['lamp'])] + [(k, extra[k]) for k in ('signals', 'signs', 'roadsigns', 'peds', 'stops', 'meters', 'hydrants', 'bollards', 'postboxes')]:
    _new = [out_of_shelter(*p[:2]) for p in _l]
    stats['outOfShelters'].update({_k: [sum(q is not None and math.dist(q, p[:2]) > 0.01 for p, q in zip(_l, _new)), sum(q is None for q in _new)]} if any(q != p[:2] for p, q in zip(_l, _new)) else {})
    if _k == 'lamp':
        lamp_style = [k for k, q in zip(lamp_style, _new) if q]
    _l[:] = [(*q, *p[2:]) for p, q in zip(_l, _new) if q]
print('out of the bus shelters (moved, gone)', stats['outOfShelters'])

# fences stop at tree trunks instead of slicing through them
split = []
for h, r in lines['fence']:
    run = [r[0]]
    for a, b in zip(r, r[1:]):
        if len(TRUNKS.query(LineString([a, b]), predicate='dwithin', distance=0.45)):
            split.append((h, run))
            run = [b]
        else:
            run.append(b)
    split.append((h, run))
stats['fenceTrunkCuts'] = len(split) - len(lines['fence'])
lines['fence'] = [(h, r) for h, r in split if len(r) > 1]

# w19: the edges of pavements measured by hand (edges.json; its hedges: grass/build_mask.py). They run on behind a trunk: nothing of theirs ends nowhere
KINDS = {'railing': 0.0, 'chainlink': 10.0, 'balustrade': 30.0}         # added to the height: a fence of wire mesh between steel posts, a balustrade of stone, else a railing (src/world/props/format.js)
HELD = []                                                               # (w20x) walls with a fence measured by hand: a parked car does not push them back


def edge_by_hand(e, run):
    """a measured edge among the walls or the fences, its kind in the number (format.js)"""
    if e['kind'] == 'wall':
        lines['wall'].append((max(e['h'] - 0.1, 0.2), run))              # (its coping comes on top)
    elif e['kind'] == 'wallfence':                                      # w: the height of the wall, h: of both
        lines['fence'].append((100 + round(e['w'] * 10) * 10 + e['h'], run))
        HELD.append(run)
    else:
        lines['fence'].append((e['h'] + KINDS[e['kind']], run))


SPORT = json.loads((ROOT / 'pipeline/props/sport.json').read_text())      # (w20) nets, hoops, goals and the high ball fences of the sports grounds, measured one by one
BY_HAND = [e for e in json.loads((ROOT / 'pipeline/props/edges.json').read_text())['lines'] if e['kind'] != 'hedge'] + SPORT['fences']
_own, _rest = unary_union([LineString(e['p']).buffer(0.7, cap_style=2) for e in BY_HAND]), []
for h, run in lines['fence']:                                           # no second railing beside one of them
    line = LineString(run)
    parts = [line] if not line.intersects(_own) else getattr(line.difference(_own), 'geoms', [line.difference(_own)])
    _rest += [(h, run if p is line else [tuple(round(v, 1) for v in q) for q in p.coords]) for p in parts if p is line or p.length > 0.6]
    stats['railings_m_beside_one_by_hand'] = round(stats.get('railings_m_beside_one_by_hand', 0) + line.length - sum(p.length for p in parts), 1)
# What is left of a fence between two walls or trunks, a post with two stumps of rail that touches no other fence, goes (guards.mjs closes what is a drop)
STUB = 1.2          # m
_ends = [(q, k) for k, (h, run) in enumerate(_rest) for q in (run[0], run[-1])]
_tree = STRtree([Point(q) for q, _ in _ends])
_lone = {k for k, (h, run) in enumerate(_rest) if LineString(run).length < STUB and all(_ends[int(i)][1] == k for q in (run[0], run[-1]) for i in _tree.query(Point(q), predicate='dwithin', distance=0.6))}
stats['fenceStubs'] = len(_lone)
lines['fence'] = [f for k, f in enumerate(_rest) if k not in _lone]
for e in BY_HAND:
    if e['kind'] == 'none':                                             # only takes away what lies there (its railing is part of a building's model)
        continue
    line, run = LineString(e['p']), []
    at = np.unique(np.r_[np.arange(0, line.length, 3.0), [line.project(Point(q)) for q in e['p']], line.length])
    for q in [tuple(round(v, 1) for v in line.interpolate(s).coords[0]) for s in at]:
        if run and (q == run[-1] or math.dist(q, run[-1]) < 0.5 and q != tuple(e['p'][-1])):
            continue
        if run and not e.get('outer') and on_way(LineString([run[-1], q])):      # (outer: fixed to the outer face of a wall whose top the way fills)
            stats['edges_m_on_a_way'] = round(stats.get('edges_m_on_a_way', 0) + math.dist(q, run[-1]), 1)
            if len(run) > 1:
                edge_by_hand(e, run)
            run = []
        run.append(q)
    if len(run) > 1:
        edge_by_hand(e, run)

# w20: low walls and fences at the back of the pavement, measured on the laser points of 2025 (borders.py). They give way to everything that stood here before:
# other walls and fences, ways, doors, docks, trunks; and what a terrace, a bench or a bicycle stand explains is no wall.
BESIDE_OWN = 0.9       # m
_there = unary_union([LineString(r).buffer(BESIDE_OWN) for k in lines for _, r in lines[k]] + [f.buffer(BESIDE_OWN) for f in FACES])
_doors = [LineString([(p[i], p[i + 1]) for i in range(1, len(p) - 1, 2)]).buffer(p[0] + 0.25, cap_style='flat')
          for p in json.loads(gzip.decompress((ROOT / 'public/data/terrain/doorpaths.json.gz').read_bytes()))['paths']]
_doors = unary_union(_doors)
_loose = STRtree([Point(p[:2]) for p in points['bench'] + extra['racks'] + extra['planters'] + extra['recycling'] + extra['tables']] + [Point(shelter_at(s, u, 0)) for s in SHELTERS for u in np.arange(-s['l'] / 2 + 0.5, s['l'] / 2, 1.5)])
BORDER = {'wall': 1.4, 'wallfence': 1.4, 'fence': 1.1}
for kind, hw, h, *c in json.loads((ROOT / 'pipeline/props/borders.json').read_text()):
    own = LineString(list(zip(c[::2], c[1::2])))
    if len(_loose.query(own, 'dwithin', 1.0)) * 3 > own.length:
        stats['borders_m_of_furniture'] = round(stats.get('borders_m_of_furniture', 0) + own.length, 1)
        continue
    free_ = own.difference(_there).difference(_doors)
    _no = lambda why, m: stats.__setitem__('borders_m_not_' + why, round(stats.get('borders_m_not_' + why, 0) + m, 1))
    _no('there_already', own.length - own.difference(_there).length)
    for part in getattr(free_, 'geoms', [free_]):
        if part.length < 1.2:
            continue
        run, runs_ = [], []
        for p0, p1, moved in laid(list(part.coords), ''):
            why = refused(p0, p1, BORDER[kind]) or ('front' if on_front(p0, p1) else None)
            parts = halves(p0, p1, BORDER[kind], moved) if why == 'corridor' else [] if why or hits_building(p0, p1) else [(p0, p1)]
            if not parts:
                _no(why or 'house', math.dist(p0, p1))
            for q0, q1 in parts:
                if len(TRUNKS.query(LineString([q0, q1]), predicate='dwithin', distance=0.7)):
                    continue
                if not run or run[-1] != q0:
                    run = [q0]
                    runs_.append(run)
                run.append(q1)
        for run in runs_:
            L = LineString(run).length
            if L < 1.2:
                continue
            stats['borders_m_' + kind] = round(stats.get('borders_m_' + kind, 0) + L, 1)
            if kind == 'wall':
                lines['wall'].append((max(h - 0.1, 0.2), run))                             # (its coping comes on top)
            else:                                                                        # the numbers: src/world/props/format.js
                lines['fence'].append((100 + round(hw * 10) * 10 + h if kind == 'wallfence' else h, run))

# the Gare's iron marquees (station frame, mirrors src/world/hero-gare/station.js): no mast or lamp head in them
_g = json.load(open(ROOT / 'public/data/hero-gare/gare.json'))
_f, _st = _g['frame'], _g.get('station', _g)
_c, _s = math.cos(_f['theta']), math.sin(_f['theta'])
_w, _hall, _ep = _st['wing'], _st['hall'], _st['eastPav']
# front edges as measured on the survey (MARQUEE in src/world/hero-gare/station-plan.js); before the hall 11.3 m, where its middle dome stands out
MARQUEES = [(_w['u0'], 90, -6.05), (124, _w['u1'], -6.2), (_hall['u0'] - 0.6, _hall['u1'] + 0.6, -11.3), (174, 197.8, -9.67)]


def off_marquee(x, z):
    """Push a lamp that stands within 2.9 m of a marquee's front edge (or under it) out to 2.9 m north of it."""
    u, v = (x - _f['ox']) * _c + (z - _f['oz']) * _s, -(x - _f['ox']) * _s + (z - _f['oz']) * _c
    edge = min((e for a, b, e in MARQUEES if a - 1.5 < u < b + 1.5 and e - 2.9 < v < _w['vN'] + 1), default=None)
    if edge is None:
        return x, z
    v = edge - 2.9
    return _f['ox'] + u * _c - v * _s, _f['oz'] + u * _s + v * _c


moved = []
for i, (x, z, h) in enumerate(points['lamp']):
    q = off_marquee(x, z)
    if q == (x, z):
        continue
    if in_corridor(Point(q), 0.3, vehicles_only=True):  # no room further out: a 4.5 m post-top stays clear of the glazing
        lamp_style[i] = 1
    else:
        points['lamp'][i] = (*q, h)
    moved.append((i, lamp_style[i]))
stats['lampsOffMarquee'] = len(moved)
print('marquee lamps (index, style)', moved)

# ---------------------------------------------------------------- Wave 19: chess boards, play equipment, sculptures (parks.py measured them)
PARK = [o for f in ('parks', 'theatre', 'quay', 'places', 'gates', 'tunnel') for o in json.loads((ROOT / f'pipeline/props/{f}.json').read_text())] + SPORT['things'] + [{**o, 'stay': True} for o in WELLS['things']] + TAPS     # (the fountains where laser and photo have them; a tap of the map goes where there is room) theatre: the round steps of the Promenade Jean Villard-Gilles, by hand
PARK = [o for o in PARK if o['k'] != 'picnicTable' or 'id' not in o or not TUNNEL_SQUARE.contains(Point(o['x'], o['z']))]      # (its tables are in tunnel.json, where the laser has them)
PARK = [o for o in PARK if o['k'] not in PLAIN and o['k'] != 'bench']      # (benches: SEATS)
_works = json.loads((ROOT / 'pipeline/props/statues.json').read_text())    # the statues, by hand after photos and laser: they take the place of what parks.py found under the same id
PARK = [o for o in PARK if not o.get('id') or o['id'] not in {w['id'] for w in _works}] + _works
# (w30) slabs, lamps and the green engine on the museums' square, measured one by one: the model's own module has the places
_square = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{ SQUARE_THINGS }} from {json.dumps((ROOT / 'src/world/props/museum-square.js').as_uri())}; console.log(JSON.stringify(SQUARE_THINGS))"],
                                    capture_output=True, text=True, check=True).stdout)
PARK = [o for o in PARK if o.get('id') not in {w['id'] for w in _square if 'id' in w}] + [{**o, 'stay': True} for o in _square]
# quay: the harbour front of Ouchy. Its pavilion stands where it was measured, its avenue lamps on the poles that carry the trolley wires
STAY = {'portPavilion', 'avenueLamp', 'avenueLampP',
        'majorMonument', 'seatedMuse', 'recliningWoman',               # (against the castle's wall; on a terrace of its own; between two paths, 3.3 m apart)
        'milestoneStone', 'castIronPlate', 'byronPlate', 'bonaparteTablet', 'sunkenPliers',   # (let into a wall or into the paving)
        'bandAmps', 'bandDrum', 'bandMic',                             # (in the basin of the Esplanade du Flon)
        'yardGate', 'yardWall',                                        # (the gate stands across the way it closes: report 80)
        'longBench',                                                   # (across the end of a street, over its stairs: laser)
        'croixRing', 'starMast6', 'starMast4',                         # (in the middle of roundabouts)
        'woodSeat', 'meetingZone', 'dryBasin', 'cornerSeat',           # (on the squares at the Avenue des Jordils: photo)
        *(o['k'] for o in SPORT['things'] if o['k'] != 'playTower'),   # (on their pitch: laser and photo)
        'casinoGarden', 'deckChair', 'fiveGlobe',                                   # (the hedge, the yews and the seats before the Casino de Montbenon: laser and aerial photo)
        'gateMonRepos', 'nicheFountain',                               # (across the way into the park; in the wall behind its court: laser and photo)
        'kerbStone', 'hydrantRail',                                    # (on the tip of a pavement: photo)
        *(o['k'] for o in json.loads((ROOT / 'pipeline/props/tunnel.json').read_text()) ),   # (the Place du Tunnel, piece by piece: laser and photo)
        'roundSeat', 'corolla'}                                        # (measured one by one; the mapped trees in their place are gone: trees/drawn.mjs)
AT_KERB = {'portalBollard', 'tubeLamp', 'quayMast', 'signTree'}       # (these do stand right behind the kerb)
PARK_MODELS = json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{ PARK }} from {json.dumps((ROOT / 'src/world/props/parks.js').as_uri())}; console.log(JSON.stringify(PARK))"],
                                        capture_output=True, text=True, check=True).stdout)
CLOSED = set(json.loads(subprocess.run(['node', '--input-type=module', '-e', f"import {{ CLOSED_WAYS }} from {json.dumps((ROOT / 'src/world/props/parks.js').as_uri())}; console.log(JSON.stringify([...CLOSED_WAYS]))"],
                                   capture_output=True, text=True, check=True).stdout))    # ways that lead nowhere: a statue stands on the end of some
PATHS = [(LineString(np.array(w['pts']).reshape(-1, 2)), min(w['width'] / 2, 1.25) + (0 if w['steps'] else 0.35)) for w in ROADS
         if w['id'] not in CLOSED and not w['tunnel'] and not w['bridge'] and not w.get('area') and not w.get('indoor') and len(w['pts']) >= 4]
path_tree = STRtree([l for l, _ in PATHS])

# paint on the ground of the harbour front: lines, stencils and crossings (no post stands on them)
_m = json.load(gzip.open(ROOT / 'public/data/roads/markings.json.gz'))
_box = lambda x, z: -780 < x < -240 and 630 < z < 1010
MARKS = [LineString(np.array(l[5:]).reshape(-1, 2)).buffer(l[1] / 2, cap_style='flat') for l in _m['lines'] if len(l) >= 9 and _box(l[5], l[6])]
MARKS += [LineString([z[:2], z[2:4]]).buffer(z[4] / 2, cap_style='flat') for z in _m['zebras'] if _box(z[0], z[1])] + [Point(g[1:3]).buffer(0.5) for g in _m['glyphs'] if _box(*g[1:3])]
MARK_TREE = STRtree(MARKS)


def park_solids(o, x, z):
    """the places a thing takes up on the ground (its colliders), as shapes; the whole model where one walks over it"""
    m = PARK_MODELS[o['k']]
    f = [a / b for a, b in zip(o['s'], m['s'])] if o['s'] else (1, 1, 1)
    c, s = math.cos(math.radians(o['h'])), math.sin(math.radians(o['h']))
    at = lambda u, v: (x + u * f[0] * c - v * f[2] * s, z + u * f[0] * s + v * f[2] * c)
    out = []
    for q in m['c'] or [[-m['s'][0] / 2, -m['s'][2] / 2, m['s'][0] / 2, m['s'][2] / 2, 0]]:
        if isinstance(q, dict):
            out.append(Polygon([at(*p) for p in q['p']]))
            continue
        out.append(Point(at(q[0], q[1])).buffer(q[2] * max(f[0], f[2])) if len(q) == 4 else Polygon([at(q[0], q[1]), at(q[2], q[1]), at(q[2], q[3]), at(q[0], q[3])]))
    return out


def park_clash(o, x, z):
    """what is in the way there, or None"""
    walk_over = not PARK_MODELS[o['k']]['c']
    for g in park_solids(o, x, z):
        if not all(inside(*p) for p in g.exterior.coords):
            return 'edge'
        if len(street_tree.query(g, 'dwithin', 0.05 if o['k'] in AT_KERB else 0.3)):
            return 'street'
        if walk_over:
            continue
        if len(MARK_TREE.query(g, 'dwithin', 0.02)):
            return 'mark'
        # the rider passes: 0.35 m beyond the walked middle of a path (the rider is 0.7 m wide); on a stair its own width
        if any(PATHS[i][0].distance(g) < PATHS[i][1] for i in path_tree.query(g.buffer(1.7))):
            return 'path'
        if len(FACE_TREE.query(g, 'dwithin', 0.1)):
            return 'wall'
        if any(fp[i].intersects(g) for i in fp_tree.query(g)):
            return 'house'
        if len(TRUNKS.query(g, 'dwithin', 0.3)):
            return 'tree'
        if any(r.distance(g) < 1.0 for r in DOCKS) or any(l.distance(g) < 1.3 for l in SPAWNS):
            return 'dock'
    return None


park, park_solid, park_text = [], [], []
for o in PARK:
    why = None if o['k'] in STAY or o.get('stay') else park_clash(o, o['x'], o['z'])
    spot = (o['x'], o['z']) if why is None else None
    for d in np.arange(0.25, 2.01, 0.25) if why else ():       # (the map and the measured path are not the same to the decimetre)
        spot = next(((o['x'] + d * math.sin(a), o['z'] - d * math.cos(a)) for a in np.radians(range(0, 360, 30))
                     if park_clash(o, o['x'] + d * math.sin(a), o['z'] - d * math.cos(a)) is None), None)
        if spot:
            stats['parkMoved'] = stats.get('parkMoved', 0) + 1
            print('moved', o['k'], o['x'], o['z'], why, d)
            break
    if not spot:
        stats['parkNoRoom_' + why] = stats.get('parkNoRoom_' + why, 0) + 1
        print('no room for', o['k'], o['x'], o['z'], why)
        if 'row' in o:
            points['fountain'][o['row']] = None
        continue
    if 'row' in o:
        points['fountain'][o['row']] = (*spot, *points['fountain'][o['row']][2:])
    f = [a / b for a, b in zip(o['s'], PARK_MODELS[o['k']]['s'])] if o['s'] else (1, 1, 1)
    park.append((o['k'], *spot, o['h'], *f))
    if o.get('t'):
        park_text.append([len(park) - 1, name_id(o['t'])])      # what hangs on it (src/world/props/panels.js)
    park_solid += [(g, o['k']) for g in park_solids(o, *spot) if PARK_MODELS[o['k']]['c']]
points['fountain'] = [f for f in points['fountain'] if f]
import objects  # noqa: E402  the small things of the street (objects.json)
_rows, _texts, stats['objectsNoRoom'], stats['objectsMoved'] = objects.place(globals())
park_text += [[len(park) + i, name_id(t)] for i, t in _texts]
park += _rows
# what the older rules put in the same place gives way: a measured thing beats a mapped or generated one
SOLID_TREE = STRtree([g for g, _ in park_solid])
for lst, r in [(points['bench'], 0.75), (extra['bins'], 0.25), (extra['racks'], 0.9), (extra['tables'], 0.9), (extra['planters'], 0.4), (extra['bollards'], 0.1), (extra['flags'], 0.2)]:
    n = len(lst)
    lst[:] = [p for p in lst if not len(SOLID_TREE.query(Point(p[:2]), 'dwithin', r))]
    stats['parkInstead'] = stats.get('parkInstead', 0) + n - len(lst)
# on the quay the lamps are known: the ones made up along the streets go (the masts of the square, style 3, are mapped)
QUAY_LAMPS = [p[1:3] for p in park if p[0] in ('tubeLamp', 'wingLamp', 'discLamp')]
AVENUE = LineString([p[1:3] for p in park if p[0].startswith('avenueLamp')])
GLOBES = [p[1:3] for p in park if p[0] in ('globeLamp', 'twinGlobe', 'fiveGlobe')]      # (w29: lamps with a model of their own; the map has some of them a metre beside)
keep = [st == 3 or (all(math.dist(l[:2], q) > 17 for q in QUAY_LAMPS) and AVENUE.distance(Point(l[:2])) > 15 and all(math.dist(l[:2], q) > 3 for q in GLOBES)) for l, st in zip(points['lamp'], lamp_style)]
stats['quayLamps'] = keep.count(False)
points['lamp'], lamp_style = [l for l, k in zip(points['lamp'], keep) if k], [st for st, k in zip(lamp_style, keep) if k]
park_kinds = sorted({p[0] for p in park})
stats['park'] = {k: sum(p[0] == k for p in park) for k in park_kinds}

# (w20u) on the refuges, but for those where a mast or a sign of the map stands already
_masts = [p[:2] for k in ('roadsigns', 'signals', 'signs', 'peds') for p in extra[k]] + [p[:2] for p in points['lamp']]
extra['refugeposts'] = [(x, z, 0) for x, z in REFUGES if all(math.dist(p, (x, z)) > 0.4 for p in _masts)]
# (w20u) where a car stood in a measured bay no post stands: lamps, signs and the like that a rule or the map puts into one go to the nearest place beside it, at most 0.9 m away
with open(ROOT / 'pipeline/roads/street_survey.json') as f:
    from shapely import affinity, box  # noqa: E402
    _cars = [affinity.translate(affinity.rotate(box(-min(W, 1.96) / 2, -min(L, 4.2) / 2, min(W, 1.96) / 2, min(L, 4.2) / 2), h, origin=(0, 0)), x, z)
             for _, _, L, W, *q in json.load(f)['stalls'] for x, z, h in zip(q[::3], q[1::3], q[2::3])]
_car_tree = STRtree(_cars)
# and a fence that ran through the end of one steps back behind the cars: 0.6 m at most, a railing on a wall no more than its coping is wide
stats['fencesBehindBays'] = 0
for k, (h, run) in enumerate(lines['fence']):
    if any(run is q for q in HELD):
        continue
    most, was = 0.25 if h == 1.0 else 0.6, [tuple(q) for q in run]
    run = list(was)
    for _ in range(3):
        for j in range(len(run) - 1):
            (ax, az), (bx, bz) = run[j], run[j + 1]
            size = math.hypot(bx - ax, bz - az)
            for i in _car_tree.query(LineString([run[j], run[j + 1]]), 'dwithin', 0.32) if size > 0.2 else ():
                nx, nz, m = (bz - az) / size, (ax - bx) / size, _cars[i].centroid
                if (m.x - ax) * nx + (m.y - az) * nz > 0:
                    nx, nz = -nx, -nz
                d = max((x - ax) * nx + (z - az) * nz for x, z in _cars[i].exterior.coords) + 0.34
                if 0 < d <= most:
                    for e in (j, j + 1):
                        run[e] = (round(run[e][0] + nx * d, 1), round(run[e][1] + nz * d, 1))
    if run != was and all(math.dist(p, q) <= most + 0.1 for p, q in zip(run, was)) and not on_way(LineString(run)) and not len(b_tree.query(LineString(run), 'dwithin', 0.05)):
        lines['fence'][k] = (h, run)
        stats['fencesBehindBays'] += 1
for lst, r in [(points['lamp'], 0.25), (extra['roadsigns'], 0.15), (extra['signs'], 0.15), (extra['hydrants'], 0.25), (extra['meters'], 0.3), (extra['racks'], 1.3), (extra['tables'], 0.9), (extra['bins'], 0.35)]:
    for i, p in enumerate(lst):
        near = lambda q: len(_car_tree.query(Point(q), 'dwithin', r + 0.31))
        if near(p[:2]):
            spot = next((q for d in np.arange(0.1, 0.95, 0.1) for a in range(16) for q in [(p[0] + d * math.cos(a * math.pi / 8), p[1] + d * math.sin(a * math.pi / 8))]
                         if not near(q) and not on_street(*q, r + 0.05) and not len(b_tree.query(Point(q), 'dwithin', r)) and (lst is not extra['racks'] or before_walls(*q, *p[2:]))), None)
            stats['besideBays' if spot else 'inBays'] = stats.get('besideBays' if spot else 'inBays', 0) + 1
            if spot:
                lst[i] = (*spot, *p[2:])

# (w36) Nothing stands in the wall of a house: what does steps out to the nearest free place, and what finds none within 3 m is not there. Of most things only the middle had been
# looked at, of lamps along the streets and of what steps aside for a parked car not even that (31 lamps, benches, hydrants, bins ...).
HALF = {'bench': (0.95, 0.35), 'lamp': (0.12, 0.12), 'bins': (0.22, 0.22), 'ticketm': (0.4, 0.3), 'meters': (0.15, 0.15), 'hydrants': (0.15, 0.15), 'postboxes': (0.25, 0.2), 'recycling': (0.9, 0.6),
        'tables': (0.8, 0.8), 'planters': (0.4, 0.4), 'signs': (0.1, 0.1), 'roadsigns': (0.08, 0.08), 'signals': (0.1, 0.1), 'peds': (0.08, 0.08), 'stops': (0.08, 0.08)}      # m, half its length and depth
_lists = {k: points[k] if k in points else extra[k] for k in HALF}
_all = [(k, i, p[:2]) for k, l in _lists.items() for i, p in enumerate(l)] + [('racks', i, p[:2]) for i, p in enumerate(extra['racks'])]
_all_tree = STRtree([Point(p) for _, _, p in _all])
stats['offHouses'], stats['inHouses'] = {}, {}
for _k, (_a, _b) in HALF.items():
    _r, _l, _gone = max(_a, _b), _lists[_k], set()
    for i, p in enumerate(_l):
        _h = p[2] if len(p) > 2 else 0
        if outside(*p[:2], _h, -_a, _a, _b) or any(q['k'] == _k and math.dist(q['to'], p[:2]) < 0.2 for q in SEEN_POSTS):      # (what laser or photo have there stays: posts.json)
            continue
        _near = lambda q: any(math.dist(_all[j][2], q) < _r + 0.5 for j in _all_tree.query(Point(q), 'dwithin', _r + 0.5) if _all[j][:2] != (_k, i))
        q = next((q for d in np.arange(0.1, 3.01, 0.1) for a in range(0, 360, 15) for q in [(p[0] + d * math.cos(math.radians(a)), p[1] + d * math.sin(math.radians(a)))]
                  if outside(*q, _h, -_a, _a, _b) and inside(*q) and not on_street(*q, _r + 0.05) and centre_dist(*q, _r < 0.3) >= _r + 0.45 and not in_wall(*q, _r) and not in_building(*q)
                  and (_r < 0.3 or all(d >= w['half'] + 0.35 for w, d in near_ways(Point(q), 1) if not w['pavement']))
                  and not hits_trunk(Point(q), _r + 0.25) and not len(_car_tree.query(Point(q), 'dwithin', _r + 0.3)) and abs(height(*q) - height(*p[:2])) < 0.6 and not _near(q)), None)
        stats['offHouses' if q else 'inHouses'].setdefault(_k, []).append([round(v, 1) for v in p[:2]])
        if q:
            _l[i] = (*q, *p[2:])
        else:
            _gone.add(i)
    if _k == 'lamp':
        lamp_style = [k for i, k in enumerate(lamp_style) if i not in _gone]
    _l[:] = [p for i, p in enumerate(_l) if i not in _gone]
print('out of the walls of houses', stats['offHouses'], 'no room', stats['inHouses'])

dm = lambda v: int(round(v * 10))


def shelter_row(s):
    """src/world/props/format.js SHELTER_ROW. Its roof is as high over its floor (shelter-plan.js shelterFloor) as the laser has it."""
    k = s['w'] / (2.75 if s['w'] > 2.4 else 2.1) if s['kind'] == 'city' else 1
    floor = float(np.median(drawn_ground(np.array([shelter_at(s, t * (s['l'] / 2 - 0.45), s['w'] / 2 - 1.45 * k) for t in (-1, -0.5, 0, 0.5, 1)]))))
    high = min(max(s['y'] - floor, 2.2), 3.0) if 'y' in s else 2.6
    return (*(round(v * 100) for v in s['at']), round(s['h'] * 10), round(s['l'] * 100), round(s['w'] * 100), round(high * 100), SHELTER_KINDS.index(s['kind']), ('', 'r', 'l').index(s['joined']) + 4 * bool(s['desk']), s['name'], s['lines'])


out = dict(version=1, unit=0.1,
           lamps=[v for x, z, h in points['lamp'] for v in (dm(x), dm(z), round(h))],
           benches=[v for x, z, h in points['bench'] for v in (dm(x), dm(z), round(h))],
           fountains=[v for x, z, r, s in points['fountain'] for v in (dm(x), dm(z), dm(r), s)],
           shelters=[v for s in SHELTERS for v in shelter_row(s)],
           walls=[[dm(h) + CONCRETE * (h < NOISE and on_concrete(r))] + [dm(v) for p in r for v in p] for h, r in lines['wall']],
           fences=[[dm(h)] + [dm(v) for p in r for v in p] for h, r in lines['fence']],
           lampStyle=lamp_style,
           **{k: [v for it in extra[k] for v in (dm(it[0]), dm(it[1]), round(it[2]) % 360, *it[3:])] for k in extra},
           names=names, parkKinds=park_kinds,
           parkText=park_text,
           park=[v for k, x, z, h, *f in park for v in (park_kinds.index(k), round(x * 100), round(z * 100), h, *(round(v * 100) for v in f))],
           stats=stats)
stats.update({k: len(v) for k, v in extra.items()})
stats.update(lamps=len(points['lamp']), benches=len(points['bench']), fountains=len(points['fountain']), shelters=len(SHELTERS))
f = ROOT / 'public/data/props/props.json'
f.write_text(json.dumps(out, separators=(',', ':')))
print(json.dumps(stats), f.stat().st_size, 'bytes')
