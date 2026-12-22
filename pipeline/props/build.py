#!/usr/bin/env python3
"""Street furniture: OSM + roads.json -> public/data/props/props.json (local frame, decimetres)."""
import json, math, pathlib
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon
from shapely.strtree import STRtree

ROOT = pathlib.Path(__file__).resolve().parents[2]
OSM = json.load(open(ROOT / 'data-raw/osm/osm.json'))['elements']
ROADS = json.load(open(ROOT / 'public/data/roads/roads.json'))['ways']
META = json.load(open(ROOT / 'public/data/terrain/meta.json'))
HF = np.fromfile(ROOT / 'public/data/terrain/height.bin', '<u2').reshape(META['rows'], META['cols']) * META['scale'] + META['offset']
TR = Transformer.from_crs(4326, 2056, always_xy=True)

XMAX, ZMAX = 1245, 1495
WALL_MARGIN = 0.6      # clearance beyond the half width of every way (rider radius + corner cutting)
WALL_MIN = 1.7         # minimum wall/fence distance from any centreline (narrow footways)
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


# ---- ways (tunnels are not rideable at ground level)
ways = []
for w in ROADS:
    if w['tunnel'] or len(w['pts']) < 4:
        continue
    pts = list(zip(w['pts'][::2], w['pts'][1::2]))
    ways.append(dict(line=LineString(pts), half=w['width'] / 2, kind=w['kind'], bridge=w['bridge'],
                     indoor=w.get('indoor', False)))
way_tree = STRtree([w['line'] for w in ways])
MAXHALF = max(w['half'] for w in ways)


def near_ways(g, extra):
    for i in way_tree.query(g.buffer(MAXHALF + extra)):
        yield ways[i], ways[i]['line'].distance(g)


DOCKS = []
for d in json.load(open(ROOT / 'public/data/docks/docks.json'))['docks']:
    # mirrors src/world/docks/layout.js
    h, half = d['heading'], (d['capacity'] - 1) * 0.9 / 2
    u, n = (math.sin(h), -math.cos(h)), (math.cos(h), math.sin(h))
    at = lambda a, b: (d['x'] + u[0] * a + n[0] * b, d['z'] + u[1] * a + n[1] * b)
    DOCKS.append(Polygon([at(-half - 1.5, -0.35), at(half + 0.4, -0.35), at(half + 0.4, 1.9), at(-half - 1.5, 1.9)]))


# spots where tools/robot.mjs still got stuck (square crossings, way-to-way links): keep them clear
CLEAR_FILE = ROOT / 'pipeline/props/clear.json'
CLEAR = [Point(p) for p in json.loads(CLEAR_FILE.read_text())] if CLEAR_FILE.exists() else []
CLEAR_R = 2.5


def near_dock(g, size=0.0):
    """g (grown by `size`) comes within DOCK_CLEAR of a dock."""
    return (any(r.distance(g) < DOCK_CLEAR + size for r in DOCKS)
            or any(c.distance(g) < CLEAR_R + size for c in CLEAR))


def in_corridor(g, margin, vehicles_only=False, minimum=0.0):
    for w, d in near_ways(g, max(margin, minimum)):
        if vehicles_only and w['kind'] in FOOT:
            continue
        if d < max(w['half'] + margin, minimum):
            return True
    return False


def centre_dist(x, z):
    return min((d for _, d in near_ways(Point(x, z), 12)), default=99.0)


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
    return any(buildings[i].contains(p) for i in b_tree.query(p))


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


stats = {}
points = {k: [] for k in ('lamp', 'bench', 'fountain', 'shelter')}
tagged = [e for e in OSM if e.get('tags')]

# ---- lamps: OSM, then every LAMP_STEP along the major roads
lamps = []  # (x, z, heading)


def lamp_ok(x, z):
    return inside(x, z) and centre_dist(x, z) > POST_CLEAR and not near_dock(Point(x, z), 0.2) and not in_corridor(Point(x, z), 0.2, vehicles_only=True) and not in_building(x, z)


for e in tagged:
    if e['type'] == 'node' and e['tags'].get('highway') == 'street_lamp' and not underground(e['tags']):
        x, z = pos(e)
        if lamp_ok(x, z):
            n = nearest_way(x, z)
            lamps.append((x, z, heading_to(x, z, n[2], n[3]) if n else 0))
stats['lamps_osm'] = len(lamps)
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
            x, z = c.x + nx * sd * (w['half'] + off), c.y + nz * sd * (w['half'] + off)
            if lamp_ok(x, z) and not crowded(x, z, 19):
                lamps.append((x, z, heading_to(x, z, c.x, c.y)))
                put(x, z)
                break
        side = -side
        s += LAMP_STEP
points['lamp'] = lamps

# ---- fountains: basins mapped as areas first, then nodes (merged when close)
fountains = []  # (x, z, r, style) style 0 = stone fountain with pillar, 1 = wide basin


def add_fountain(x, z, r):
    if not inside(x, z) or in_building(x, z):
        return
    if any(math.hypot(x - a, z - b) < max(4, r + rr) for a, b, rr, _ in fountains):
        return
    p = nudge_off_road(x, z, r)
    if p and not near_dock(Point(p), r):
        fountains.append((p[0], p[1], r, 1 if r > 3.0 else 0))


for e in tagged:
    t = e['tags']
    if e['type'] == 'way' and t.get('amenity') == 'fountain' and not underground(t):
        g = geom(e)
        if len(g) >= 4:
            x, z = pos(e)
            add_fountain(x, z, min(max(math.sqrt(Polygon(g).area / math.pi), 0.8), 9.0))
for kind, r in (('fountain', 1.15), ('drinking_water', 0.65)):
    for e in tagged:
        if e['type'] == 'node' and e['tags'].get('amenity') == kind and not underground(e['tags']):
            add_fountain(*pos(e), r)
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


for e in tagged:
    t = e['tags']
    if t.get('amenity') != 'bench' or underground(t):
        continue
    x, z = pos(e)
    if not inside(x, z) or in_building(x, z) or height(x, z) <= META['lakeLevel'] + 0.05:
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

# ---- bus shelters: shelter areas, plus stops tagged shelter=yes without one
shelters = []


def add_shelter(x, z, axis=None):
    if not inside(x, z) or any(math.hypot(x - a, z - b) < 9 for a, b, _ in shelters):
        return
    p = nudge_off_road(x, z, 0.9)
    if not p:
        return
    x, z = p
    n = nearest_way(x, z, vehicles_only=True)
    if not n:
        return
    h = heading_to(x, z, n[2], n[3])
    if axis is not None:  # front is perpendicular to the long side, on the road's side
        a, b = (axis + 90) % 360, (axis - 90) % 360
        h = min((a, b), key=lambda c: abs((c - h + 180) % 360 - 180))
    if not near_dock(Point(x, z), 1.9):
        shelters.append((x, z, h))


for e in tagged:
    t = e['tags']
    if e['type'] == 'way' and t.get('shelter_type') == 'public_transport' and not underground(t):
        g = geom(e)
        if len(g) >= 4:
            r = list(Polygon(g).minimum_rotated_rectangle.exterior.coords)
            a, b = max(zip(r, r[1:]), key=lambda s: math.dist(*s))
            add_shelter(*pos(e), heading_to(*a, *b))
for e in tagged:
    t = e['tags']
    if (t.get('highway') == 'bus_stop' or (t.get('public_transport') == 'platform' and t.get('bus') == 'yes')) \
            and t.get('shelter') == 'yes' and not underground(t):
        g = geom(e) if e['type'] == 'way' else []
        x, z = pos(e) if not g or g[0] == g[-1] else g[len(g) // 2]
        axis = heading_to(*g[0], *g[-1]) if len(g) > 1 and g[0] != g[-1] else None
        add_shelter(x, z, axis)
points['shelter'] = shelters

# ---- walls and fences
lines = {'wall': [], 'fence': []}
for k in ('ways_wall', 'ways_fence', 'ways_retaining_skipped', 'pieces_kept', 'pieces_skipped_corridor', 'ways_fully_skipped'):
    stats[k] = 0
for e in OSM:
    t = e.get('tags', {})
    b = t.get('barrier')
    if e['type'] != 'way' or b not in ('wall', 'retaining_wall', 'fence', 'city_wall'):
        continue
    g = geom(e)
    if len(g) < 2 or not any(inside(*p) for p in g):
        continue
    if b == 'retaining_wall' or t.get('wall') == 'retaining_wall':
        stats['ways_retaining_skipped'] += 1
        continue
    if underground(t):
        continue
    kind = 'fence' if b == 'fence' else 'wall'
    default = {'fence': 1.1, 'wall': 1.4, 'city_wall': 4.0}[b]
    try:
        h = min(max(float(str(t.get('height', default)).split()[0]), 0.5), 4.0)
    except ValueError:
        h = default
    stats['ways_' + kind] += 1
    run, kept = [], 0

    def flush():
        global run
        if len(run) > 1:
            lines[kind].append((h, run))
        run = []

    for a, c in zip(g, g[1:]):
        n = max(1, math.ceil(math.dist(a, c) / PIECE))
        for i in range(n):
            # round first: the test checks exactly the stored geometry
            p0, p1 = [tuple(round((a[k] + (c[k] - a[k]) * j / n) * 10) / 10 for k in (0, 1)) for j in (i, i + 1)]
            if p0 == p1:
                continue
            if not (inside(*p0) and inside(*p1)):
                flush()
            elif near_dock(LineString([p0, p1])):
                stats['pieces_skipped_dock_or_spot'] = stats.get('pieces_skipped_dock_or_spot', 0) + 1
                flush()
            elif in_corridor(LineString([p0, p1]), WALL_MARGIN, minimum=WALL_MIN):
                stats['pieces_skipped_corridor'] += 1
                flush()
            else:
                if not run or run[-1] != p0:
                    flush()
                    run = [p0]
                run.append(p1)
                kept += 1
    flush()
    stats['pieces_kept'] += kept
    stats['ways_fully_skipped'] += kept == 0

dm = lambda v: int(round(v * 10))
out = dict(version=1, unit=0.1,
           lamps=[v for x, z, h in points['lamp'] for v in (dm(x), dm(z), round(h))],
           benches=[v for x, z, h in points['bench'] for v in (dm(x), dm(z), round(h))],
           fountains=[v for x, z, r, s in points['fountain'] for v in (dm(x), dm(z), dm(r), s)],
           shelters=[v for x, z, h in points['shelter'] for v in (dm(x), dm(z), round(h))],
           walls=[[dm(h)] + [dm(v) for p in r for v in p] for h, r in lines['wall']],
           fences=[[dm(h)] + [dm(v) for p in r for v in p] for h, r in lines['fence']],
           stats=stats)
stats.update(lamps=len(points['lamp']), benches=len(points['bench']), fountains=len(points['fountain']), shelters=len(points['shelter']))
f = ROOT / 'public/data/props/props.json'
f.write_text(json.dumps(out, separators=(',', ':')))
print(json.dumps(stats), f.stat().st_size, 'bytes')
