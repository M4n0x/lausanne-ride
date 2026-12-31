#!/usr/bin/env python3
"""People pipeline: the walk network + seats / waiting spots of the people layer.

  .venv/bin/python pipeline/people/build.py        # ~10 s  -> public/data/people/people.bin.gz

Inputs (all already in the repo / shared cache):
  public/data/roads/roads.json      footways, sidewalks, crossings, steps, pedestrian lines + areas, bridges (ys)
  data-raw/osm/osm.json             buildings (keep-out), sidewalk=* tags of carriageways, grass
  public/data/props/props.json      benches, café tables (chairs)
  public/data/roads/busstops.json   bus stops
  public/data/terrain/height.bin    lake / slope tests
  public/data/hero-gare/gare.json   the halls of the station (`people`): ways under its roof that one walks, places where somebody stands or sits

Network:
  * walk lines: footway / pedestrian / steps / path / living_street / platform-free, not indoor (but in the halls of the station) / tunnel,
    densified to <= 10 m; OSM node ids shared -> junctions.
  * implicit pavements: carriageways (residential .. primary) get offset lines (the middle of the surveyed pavement; else width/2 + 1.1 m) on the sides
    OSM says (sidewalk=both/left/right; untagged -> both) unless a mapped sidewalk runs there already;
    pieces inside buildings or on the lake are cut.
  * free-walk grids (5 m) over open paved ground in busy places (Ouchy quays, Navigation, Flon, Riponne...).
  * dead ends linked to the nearest node within 6 m when the link does not cross a carriageway.
Busyness b (0..1) per place (ZONES / STREETS below) -> expected people per edge.

Output people.bin (gzipped), little endian:
  header  u32 magic 'PPL1', u32 version, u32 nNodes, u32 nEdges, u32 nAnchors, f32 unit (0.1)
  nodes   i16 x/unit, i16 z/unit, u16 deckY ((y-300)*100, 0 = on the terrain)       6 B
  edges   u32 a, u32 b, u16 people*1000 (expected count), u8 kind, u8 halfWidth*10  12 B
  anchors i16 x/unit, i16 z/unit, u16 deckY, u8 heading*256/2pi, u8 type, u8 occupancy*255, u8 busy*255  10 B
  kind: 0 path, 1 sidewalk, 2 steps, 3 square grid, 4 crossing, 5 pedestrian street, 6 implicit pavement
  anchor type: 0 bench seat, 1 café chair, 2 bus stop, 3 standing group (square), 4 café chair (3rd)
"""
import gzip
import json
import math
import struct
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
import shapely
from pyproj import Transformer
from shapely import STRtree
from shapely.geometry import LineString, MultiPoint, Point, Polygon, box
from shapely.ops import unary_union

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'pipeline/metro'))
from wells import OPEN, UNDERPASSES, footprint  # noqa: E402
sys.path.insert(0, str(ROOT / 'pipeline/roads'))
import older  # noqa: E402
import street as cross  # noqa: E402  (the real kerbs and pavements)
sys.path.insert(0, str(ROOT / 'pipeline/shore'))
from basins import basins  # noqa: E402
OUT = ROOT / 'public/data/people'
REPORT = ROOT / 'reports/people'
META = json.loads((ROOT / 'public/data/terrain/meta.json').read_text())
HF = np.fromfile(ROOT / 'public/data/terrain/height.bin', '<u2').reshape(META['rows'], META['cols']) * META['scale'] + META['offset']
LAKE = META['lakeLevel']
TR = Transformer.from_crs(4326, 2056, always_xy=True)
UNIT = 0.1
CORE = (-1250, -1500, 1250, 1500)

t0 = time.time()


def local(lat, lon):
    e, n = TR.transform(lon, lat)
    return e - 2538250, 1151750 - n


def height(x, z):
    i = (x - META['x0']) / META['res']
    j = (z - META['z0']) / META['res']
    i = min(max(i, 0), META['cols'] - 1.001)
    j = min(max(j, 0), META['rows'] - 1.001)
    i0, j0 = int(i), int(j)
    fi, fj = i - i0, j - j0
    h = HF[j0:j0 + 2, i0:i0 + 2]
    return float(h[0, 0] * (1 - fi) * (1 - fj) + h[0, 1] * fi * (1 - fj) + h[1, 0] * (1 - fi) * fj + h[1, 1] * fi * fj)


def slope(x, z):
    d = 2.0
    return max(abs(height(x + d, z) - height(x - d, z)), abs(height(x, z + d) - height(x, z - d))) / (2 * d)


def pools():
    """Water nobody wades through: the long basin with its steps, fountains with an outline (shore.json), round ones and troughs (props.json)."""
    P = json.loads((ROOT / 'public/data/props/props.json').read_text())
    F = np.array(P['fountains'], float).reshape(-1, 4) * P['unit']          # x, z, r, style (src/world/props/format.js)
    return [p.buffer(0.3) for p in basins(0)] + [Point(x, z).buffer(max(r, 0.4) + 0.3) for x, z, r, _ in F]


POOLS = pools()
pooltree, deeptree = STRtree(POOLS), STRtree([p.buffer(-0.6) for p in POOLS])       # (a way may end on the brim)


def on_lake(x, z):
    return height(x, z) < LAKE + 0.25 or len(pooltree.query(Point(x, z), 'intersects')) > 0


def crosses_pool(a, b):
    return len(deeptree.query(LineString([a, b]), 'intersects')) > 0


# ------------------------------------------------------------------ busyness
# (x, z, radius, b): busy places (ARCHITECTURE §3 CONFIG.places + measured from OSM)
ZONES = [
    (-610, 815, 110, 1.0),   # Place de la Navigation / Ouchy metro
    (-500, 845, 120, 1.0),   # Château d'Ouchy, CGN landing, Quai de Belgique
    (-300, -741, 110, 0.65),  # Flon / Place de l'Europe
    (-215, -770, 70, 0.6),   # Flon esplanade
    (-50, -842, 45, 0.65),   # Palud
    (-13, -867, 30, 0.6),    # Escaliers du Marché (bottom)
    (49, -892, 45, 0.55),    # cathedral esplanade
    (61, -911, 55, 0.5),
    (-50, -1085, 85, 0.6),   # Riponne
    (-369, -314, 75, 0.65),  # Gare
    (-398, -345, 70, 1.0),   # Gare forecourt (Place de la Gare, in front of the hall; reality photos gare-1..3)
    (-290, -303, 30, 0.75),  # Gare, hall of the eastern pavilion: the shortest way to platform 1 and down to all others
    (-50, -608, 110, 0.8),   # St-François
    (-88, -586, 50, 0.95),   # St-François: colonnade pavement + bus stops (photo st-francois-1)
    (-40, -622, 45, 0.9),    # St-François church square
    (-209, -714, 55, 0.5),   # Grand-Pont
    (-349, -894, 50, 0.5),   # Bel-Air
    (-579, -1043, 50, 0.4),  # Chauderon
    (6, 626, 120, 0.55),     # Olympic museum park
    (137, -1173, 40, 0.35),  # Château St-Maire
]
STREETS = {  # busy shopping streets (name -> b)
    'Rue Centrale': 0.6, 'Rue du Pont': 0.65, 'Rue de Bourg': 0.65, 'Rue Saint-François': 0.6, 'Place Saint-François': 0.65,
    'Rue de la Madeleine': 0.5, 'Rue Saint-Laurent': 0.55, 'Rue de la Louve': 0.5, 'Rue du Petit-Chêne': 0.95,
    'Escaliers du Marché': 0.6, 'Rue Pépinet': 0.5, 'Rue du Grand-Chêne': 0.45, 'Rue de la Mercerie': 0.45,
    'Rue Haldimand': 0.45, 'Rue des Deux-Marchés': 0.4, 'Place de la Palud': 0.65, 'Place de la Riponne': 0.6,
    "Place de l'Europe": 0.65, 'Esplanade du Flon': 0.6, 'Rue de Genève': 0.4, 'Quai de Belgique': 1.0, "Quai d'Ouchy": 1.0,
    'Quai Jean-Pascal-Delamuraz': 0.8, 'Avenue de la Gare': 0.5, "Avenue d'Ouchy": 0.35, 'Place de la Navigation': 1.0,
    'Rue du Grand-Pont': 0.55, 'Place de la Gare': 0.85, 'Rue de la Paix': 0.35, 'Avenue Benjamin-Constant': 0.4,
    'Rue Cité-Devant': 0.45, 'Rue Cité-Derrière': 0.35, 'Place de la Cathédrale': 0.55, 'Rue Pierre-Viret': 0.35,
}
OLD_TOWN = box(-480, -1220, 260, -500)
LAKE_PROMENADE = box(-1250, 700, 400, 1150)


BUSY_LINES = []  # (LineString, b) of the busy named streets; filled once roads are loaded
BUSY_TREE = None


def busy_at(x, z, name=None):
    b = 0.08
    if OLD_TOWN.contains(Point(x, z)):
        b = 0.28
    if LAKE_PROMENADE.contains(Point(x, z)):
        b = max(b, 0.3)
    for zx, zz, r, zb in ZONES:
        d = math.hypot(x - zx, z - zz)
        if d < r:
            b = max(b, zb * (1 - 0.35 * (d / r) ** 2))
    if name and name in STREETS:
        b = max(b, STREETS[name])
    if BUSY_TREE is not None:  # pavements, crossings and squares inherit the busyness of the street they line
        p = Point(x, z)
        for i in BUSY_TREE.query(p.buffer(16)):
            ls, sb = BUSY_LINES[i]
            if sb > b:
                d = ls.distance(p)
                if d < 16:
                    b = max(b, sb * (1 - 0.3 * d / 16))
    return b


# ------------------------------------------------------------------ inputs
roads = json.loads((ROOT / 'public/data/roads/roads.json').read_text())
CLOSED = {342162505, 342162508, 1191917768, 1191917769, 1191917770, 1191917771}     # courtyards behind a locked gate, stubs that end at a statue (src/world/props/parks.js CLOSED_WAYS): nobody walks in there
roads['ways'] = [w for w in roads['ways'] if w['id'] not in CLOSED]
osm = older.elements(json.loads((ROOT / 'data-raw/osm/osm.json').read_text())['elements'])      # (the Place de la Gare as in 2020)
props = json.loads((ROOT / 'public/data/props/props.json').read_text())
stops = json.loads((ROOT / 'public/data/roads/busstops.json').read_text())['stops']

for w in roads['ways']:
    if w.get('name') in STREETS:
        pts = list(zip(w['pts'][::2], w['pts'][1::2]))
        if len(pts) >= 2:
            BUSY_LINES.append((LineString(pts), STREETS[w['name']]))
BUSY_TREE = STRtree([l for l, _ in BUSY_LINES])

osm_tags = {}
buildings, grass, rails = [], [], []
for e in osm:
    t = e.get('tags', {})
    if e['type'] == 'way' and 'highway' in t:
        osm_tags[e['id']] = t
    g = e.get('geometry')
    if e['type'] == 'way' and g and t.get('railway') in ('rail', 'light_rail', 'subway', 'narrow_gauge') and t.get('tunnel') not in ('yes',) and len(g) >= 2:
        rails.append(LineString([local(p['lat'], p['lon']) for p in g]))
        continue
    if e['type'] != 'way' or not g or len(g) < 4:
        continue
    if 'building' in t and t.get('building') not in ('roof', 'no') and t.get('layer', '0') in ('0', '1', '2'):
        pts = [local(p['lat'], p['lon']) for p in g]
        try:
            pg = Polygon(pts)
            if pg.is_valid and pg.area > 4:
                buildings.append(pg)
        except Exception:
            pass
    elif t.get('landuse') == 'grass' or t.get('leisure') in ('garden', 'pitch', 'playground') or t.get('natural') in ('water', 'scrub'):
        pts = [local(p['lat'], p['lon']) for p in g]
        try:
            pg = Polygon(pts)
            if pg.is_valid:
                grass.append(pg)
        except Exception:
            pass
btree = STRtree(buildings)
rtree = STRtree(rails)


def near_rail(x, z, r=2.8):
    p = Point(x, z)
    for i in rtree.query(p.buffer(r)):
        if rails[i].distance(p) < r:
            return True
    return False


gtree = STRtree(grass)
print(f'buildings {len(buildings)}, grass {len(grass)}  ({time.time() - t0:.1f}s)')


def in_building(x, z, pad=0.0):
    p = Point(x, z)
    q = p.buffer(pad) if pad else p
    for i in btree.query(q):
        if buildings[i].intersects(q):
            return True
    return False


def in_grass(x, z):
    p = Point(x, z)
    for i in gtree.query(p):
        if grass[i].contains(p):
            return True
    return False


MOTOR = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'primary_link', 'secondary_link', 'tertiary_link', 'busway', 'service'}
WALK = {'footway', 'pedestrian', 'steps', 'path', 'living_street', 'track', 'bridleway'}
carriage = []  # (LineString, halfwidth)
surface = []   # the asphalt between the kerbs
for w in roads['ways']:
    if w['kind'] in MOTOR and not w.get('tunnel') and w['kind'] != 'service':
        pts, half = cross.middle(w)
        for i in range(len(pts) - 1):
            if math.dist(pts[i], pts[i + 1]) > 0.01:
                carriage.append((LineString(pts[i:i + 2]), float(max(half[i], half[i + 1]))))
        surface.append(cross.outline(w) if w.get('e') else LineString(pts).buffer(w['width'] / 2))
ctree = STRtree([c[0] for c in carriage])
stree = STRtree(surface)
aisles = STRtree([cross.outline(w) for w in roads['ways'] if w['kind'] == 'service' and not w.get('tunnel') and w.get('e')])   # taxi lanes, parking aisles: one crosses them, nobody stops there for a chat


def crosses_carriage(a, b):
    seg = LineString([a, b])
    for i in ctree.query(seg):
        if carriage[i][0].intersects(seg):
            return True
    return False


def near_carriage(x, z, extra):
    if extra >= 0:
        return len(stree.query(Point(x, z), 'dwithin', extra)) > 0
    return any(surface[i].exterior.distance(Point(x, z)) > -extra for i in stree.query(Point(x, z), 'within') if surface[i].geom_type == 'Polygon')


# ------------------------------------------------------------------ graph
nodes = []      # [x, z, deckY]
node_key = {}
edges = {}      # (a, b) -> [kind, halfwidth, b]


def node(key, x, z, y=0.0):
    if key is not None and key in node_key:
        return node_key[key]
    nodes.append([x, z, y])
    i = len(nodes) - 1
    if key is not None:
        node_key[key] = i
    return i


# (w15) nobody walks across the open stairs of an underpass: the ground is cut away there
WELLS = [Polygon(footprint(w, 0.3, covered=False)) for w in OPEN]
WELL_WAYS = {i for w in UNDERPASSES for i in w.get('ways', [])}
# (w19) nor across a small roundabout (roads/roundabouts.json): the map lets two pedestrian streets end in its middle
ROUNDS = [Point(q['at']).buffer(q['out'] - 0.3) for q in cross.domes()]


# (w19) nobody walks through a sculpture, a climbing frame or a long bench either: across a square they take another way, a path goes round it
SOLIDS = [MultiPoint(r).convex_hull for r in json.loads(subprocess.run(['node', str(ROOT / 'pipeline/people/obstacles.mjs'), '--solids'], check=True, capture_output=True, text=True).stdout)]
SOLIDTREE = STRtree(SOLIDS)
rounds = {'round': 0, 'no way round': 0}


def way_round(p, q, solid):
    """The points between p and q on the shorter free way round a solid piece, 0.6 m off it; None: there is none."""
    ring = solid.buffer(0.6, join_style='mitre', mitre_limit=1.5)
    if ring.contains(Point(p)) or ring.contains(Point(q)):
        return None
    hull = list(MultiPoint([p, q, *ring.exterior.coords]).convex_hull.exterior.coords)[:-1]
    if tuple(p) not in hull or tuple(q) not in hull:
        return None
    i = hull.index(tuple(p)); hull = hull[i:] + hull[:i]
    k = hull.index(tuple(q))
    for way in sorted((hull[1:k], hull[:k:-1]), key=lambda w: LineString([p, *w, q]).length):
        line = LineString([p, *way, q])
        if not any(in_building(x, z, 0.3) or on_lake(x, z) for x, z in way) and not any(line.crosses(s) for s in WELLS) and not any(SOLIDS[j].intersects(line) for j in SOLIDTREE.query(line)):
            return way
    return None


def edge(a, b, kind, hw, busy):
    seg = LineString([nodes[a][:2], nodes[b][:2]])
    if any(p.intersects(seg) for p in WELLS + ROUNDS):
        return
    if a == b:
        return
    hit = [j for j in SOLIDTREE.query(seg) if SOLIDS[j].intersects(seg)]
    if hit:
        way = None if kind == 3 or nodes[a][2] or nodes[b][2] else way_round(tuple(nodes[a][:2]), tuple(nodes[b][:2]), shapely.union_all([SOLIDS[j] for j in hit]).convex_hull)
        rounds['round' if way else 'no way round'] += 1
        for q in way or ():
            n = node(None, *q)
            edge(a, n, kind, 0.25, busy)
            a = n
        if way:
            edge(a, b, kind, 0.25, busy)
        return
    k = (min(a, b), max(a, b))
    if k not in edges or edges[k][2] < busy:
        edges[k] = [kind, hw, busy]


def inside_core(x, z):
    return CORE[0] + 2 < x < CORE[2] - 2 and CORE[1] + 2 < z < CORE[3] - 2


def add_polyline(pts, ys, keys, kind, hw, name, max_seg=10.0):
    """pts [(x,z)], ys [deck y or 0], keys [node key or None]; densified; split at invalid points."""
    prev = None
    for i in range(len(pts)):
        x, z = pts[i]
        ok = inside_core(x, z)
        cur = node(keys[i], x, z, ys[i]) if ok else None
        if prev is not None and cur is not None:
            px, pz, py = nodes[prev]
            L = math.hypot(x - px, z - pz)
            n = max(1, math.ceil(L / max_seg))
            last = prev
            for k in range(1, n + 1):
                if k == n:
                    nxt = cur
                else:
                    t = k / n
                    yy = py + (ys[i] - py) * t if (py and ys[i]) else 0.0
                    nxt = node(None, px + (x - px) * t, pz + (z - pz) * t, yy)
                mx, mz = (nodes[last][0] + nodes[nxt][0]) / 2, (nodes[last][1] + nodes[nxt][1]) / 2
                edge(last, nxt, kind, hw, busy_at(mx, mz, name))
                last = nxt
        prev = cur


counts = {'lines': 0, 'implicit': 0, 'grid': 0, 'links': 0}
GARE = json.loads((ROOT / 'public/data/hero-gare/gare.json').read_text())
HALLS = GARE['people']                                      # (w29) one rides and walks into the great hall of the station and that of its eastern pavilion
ROOMS, HALL_WALLS = [Polygon(r) for r in HALLS['rooms']], [LineString([(q[0], q[1]), (q[2], q[3])]) for q in GARE['colliders']['walls']]
halltree = STRtree(HALL_WALLS)
sidewalk_lines = []
for w in roads['ways']:
    k = w['kind']
    if w.get('tunnel') or (w.get('indoor') and w['id'] not in HALLS['ways']) or w.get('area'):
        continue
    if k not in WALK or w['id'] in WELL_WAYS or w['id'] in HALLS['not']:
        continue
    pts = list(zip(w['pts'][::2], w['pts'][1::2]))
    ys = w.get('ys') or [0.0] * len(pts)
    fw = w.get('footway')
    kind = 2 if k == 'steps' else 4 if fw == 'crossing' else 1 if fw == 'sidewalk' else 5 if k in ('pedestrian', 'living_street') else 0
    hw = max(0.3, min(6.0, w['width'] / 2 - 0.5)) if k in ('pedestrian', 'living_street') else max(0.25, min(1.2, w['width'] / 2 - 0.3))
    add_polyline(pts, ys, [('osm', n) for n in w['nodes']], kind, hw, w.get('name'))
    if fw == 'sidewalk':
        sidewalk_lines.append(LineString(pts))
    counts['lines'] += 1
for line in HALLS['lines']:                                 # (their ends meet mapped nodes or one another within a decimetre)
    keys = [next((k_ for k_, i in node_key.items() if math.hypot(nodes[i][0] - x, nodes[i][1] - z) < 0.15), ('hall', round(x, 1), round(z, 1))) for x, z in line]
    add_polyline(line, [0.0] * len(line), keys, 0, 0.9, 'Gare')
swtree = STRtree(sidewalk_lines) if sidewalk_lines else None


def near_mapped_sidewalk(x, z, r=4.0):
    if swtree is None:
        return False
    p = Point(x, z)
    for i in swtree.query(p.buffer(r)):
        if sidewalk_lines[i].distance(p) < r:
            return True
    return False


# implicit pavements beside carriageways
for w in roads['ways']:
    k = w['kind']
    if k not in MOTOR or k in ('service', 'busway') or w.get('tunnel'):
        continue
    sec = cross.of(w)
    if sec.measured:                      # the survey knows where a pavement is
        sides = {-1, 1}
    else:
        t = osm_tags.get(w['id'], {})
        sw = t.get('sidewalk', t.get('sidewalk:both', ''))
        left = t.get('sidewalk:left', '')
        right = t.get('sidewalk:right', '')
        sides = set()
        if sw in ('both', 'yes'):
            sides = {-1, 1}
        elif sw == 'left':
            sides = {-1}
        elif sw == 'right':
            sides = {1}
        elif sw in ('separate', 'no', 'none'):
            sides = set()
        else:
            sides = {-1, 1}
        if left in ('yes', 'both'):
            sides.add(-1)
        if right in ('yes', 'both'):
            sides.add(1)
        if left in ('separate', 'no'):
            sides.discard(-1)
        if right in ('separate', 'no'):
            sides.discard(1)
    if not sides:
        continue
    ys = w.get('ys')
    at = np.unique(np.r_[sec.cum, np.arange(0, sec.L, 8.)])
    for side in sides:
        wide = sec.pavement(at, side) if sec.measured else np.full(len(at), 2.2)
        xs, zs = sec.point(at, side * (sec.kerb(at, side) + wide / 2))
        lvl = np.interp(at, sec.cum, ys) if ys and all(ys) else np.zeros(len(at))
        dens = [(float(x), float(z), float(y), float(v)) for x, z, y, v in zip(xs, zs, lvl, wide)]

        def valid(x, z, y, wide):
            if wide < 0.8 or not inside_core(x, z):
                return False
            if y == 0 and on_lake(x, z):
                return False
            if in_building(x, z, 0.4) or near_rail(x, z, 2.2):
                return False
            if near_mapped_sidewalk(x, z, 4.5):
                return False
            if near_carriage(x, z, min(0.4, wide / 2 - 0.15)):  # another carriageway's surface
                return False
            return True

        seg = []
        for item in dens + [None]:
            ok = item is not None and valid(*item)
            if ok:
                seg.append(item)
                continue
            if len(seg) >= 2:
                L = sum(math.hypot(seg[i + 1][0] - seg[i][0], seg[i + 1][1] - seg[i][1]) for i in range(len(seg) - 1))
                if L > 6:
                    first = dens.index(seg[0])
                    for q, (a, b) in enumerate(zip(seg, seg[1:]), first):       # (people spread over the width there is)
                        add_polyline([a[:2], b[:2]], [a[2], b[2]], [('pavement', w['id'], side, q), ('pavement', w['id'], side, q + 1)], 6,
                                     max(0.25, min(1.2, min(a[3], b[3]) / 2 - 0.35)), w.get('name'))
                    counts['implicit'] += 1
            seg = []
print(f'lines {counts["lines"]}, implicit pavements {counts["implicit"]}, nodes {len(nodes)}  ({time.time() - t0:.1f}s)')

# pedestrian area polygons + open paved squares in busy places -> free-walk grids
area_polys = []
for w in roads['ways']:
    if w.get('area') and not w.get('indoor') and not w.get('tunnel'):
        pts = list(zip(w['pts'][::2], w['pts'][1::2]))
        try:
            pg = Polygon(pts)
            if pg.is_valid and pg.area > 30:
                area_polys.append((pg, w.get('name')))
        except Exception:
            pass
GRID = 5.0
walk_lines = [LineString([(nodes[a][0], nodes[a][1]), (nodes[b][0], nodes[b][1])]) for (a, b) in edges]
wtree = STRtree(walk_lines)


def near_walk(x, z, r):
    p = Point(x, z)
    for i in wtree.query(p.buffer(r)):
        if walk_lines[i].distance(p) < r:
            return True
    return False


bench_pts = []
u = props['unit']
for i in range(0, len(props['benches']), 3):
    bench_pts.append((props['benches'][i] * u, props['benches'][i + 1] * u))
for i in range(0, len(props['tables']), 4):
    bench_pts.append((props['tables'][i] * u, props['tables'][i + 1] * u))
btree2 = STRtree([Point(p) for p in bench_pts])
grid_nodes = {}


def grid_ok(x, z, in_area):
    if not inside_core(x, z) or on_lake(x, z) or slope(x, z) > 0.14:
        return False
    if in_building(x, z, 1.0) or near_rail(x, z):
        return False
    if near_carriage(x, z, 1.6):
        return False
    if not in_area:
        if in_grass(x, z):
            return False
        # open ground must be near walkable things (paths, benches, café tables)
        if not near_walk(x, z, 14) and not len(btree2.query(Point(x, z).buffer(14))):
            return False
    return True


def grid_over(poly, busy_min, in_area, name=None):
    x0, z0, x1, z1 = poly.bounds
    gx0, gz0 = math.floor(x0 / GRID), math.floor(z0 / GRID)
    gx1, gz1 = math.ceil(x1 / GRID), math.ceil(z1 / GRID)
    for gi in range(gx0, gx1 + 1):
        for gj in range(gz0, gz1 + 1):
            if (gi, gj) in grid_nodes:
                continue
            # jittered sample (deterministic) so grids don't look like grids
            jx = ((gi * 7919 + gj * 104729) % 97) / 97 - 0.5
            jz = ((gi * 15485863 + gj * 32452843) % 89) / 89 - 0.5
            x, z = gi * GRID + jx * 2.0, gj * GRID + jz * 2.0
            if not poly.contains(Point(x, z)):
                continue
            b = busy_at(x, z, name)
            if b < busy_min or not grid_ok(x, z, in_area):
                continue
            grid_nodes[(gi, gj)] = (node(('g', gi, gj), x, z, 0.0), b)


for pg, name in area_polys:
    grid_over(pg, 0.0, True, name)
for zx, zz, r, zb in ZONES:
    if zb >= 0.5:
        grid_over(Point(zx, zz).buffer(r), 0.45, False)
# lakeside promenade strip (Ouchy -> Bellerive), 60 m from the lake
grid_over(box(-1000, 760, 350, 1000), 0.45, False)
for (gi, gj), (a, b) in grid_nodes.items():
    for di, dj in ((1, 0), (0, 1), (1, 1), (1, -1)):
        o = grid_nodes.get((gi + di, gj + dj))
        if not o:
            continue
        ax, az = nodes[a][0], nodes[a][1]
        bx, bz = nodes[o[0]][0], nodes[o[0]][1]
        mx, mz = (ax + bx) / 2, (az + bz) / 2
        if in_building(mx, mz, 0.5) or crosses_carriage((ax, az), (bx, bz)) or crosses_pool((ax, az), (bx, bz)):
            continue
        edge(a, o[0], 3, 1.2, (b + o[1]) / 2)
counts['grid'] = len(grid_nodes)
print('solid furniture in the way:', rounds)
print(f'grid nodes {len(grid_nodes)}  ({time.time() - t0:.1f}s)')

# links: grid nodes and dead ends -> nearest other node within reach
adj = [[] for _ in nodes]
for (a, b) in edges:
    adj[a].append(b)
    adj[b].append(a)
pts_arr = np.array([[n[0], n[1]] for n in nodes])
from scipy.spatial import cKDTree
kd = cKDTree(pts_arr)
grid_set = {v[0] for v in grid_nodes.values()}


def link(i, r):
    x, z = nodes[i][0], nodes[i][1]
    best = None
    for j in kd.query_ball_point([x, z], r):
        if j == i or j in adj[i]:
            continue
        if (i in grid_set) and (j in grid_set):
            continue
        if abs((nodes[i][2] or 0) - (nodes[j][2] or 0)) > 0.5 and (nodes[i][2] or nodes[j][2]):
            continue
        d = math.hypot(nodes[j][0] - x, nodes[j][1] - z)
        if best is None or d < best[0]:
            if crosses_carriage((x, z), (nodes[j][0], nodes[j][1])) or crosses_pool((x, z), (nodes[j][0], nodes[j][1])):
                continue
            if len(halltree.query(LineString([(x, z), nodes[j][:2]]), predicate='dwithin', distance=0.3)):  # (w29) nor through the station's walls
                continue
            best = (d, j)
    if best:
        j = best[1]
        edge(i, j, 3 if i in grid_set else 0, 0.4, busy_at(x, z))
        adj[i].append(j)
        adj[j].append(i)
        counts['links'] += 1


for i in range(len(nodes)):
    if i in grid_set:
        link(i, 4.5)
    elif len(adj[i]) == 1:
        link(i, 6.0)

# drop tiny disconnected components (< 40 m of walkway)
parent = list(range(len(nodes)))


def find(a):
    while parent[a] != a:
        parent[a] = parent[parent[a]]
        a = parent[a]
    return a


for (a, b) in edges:
    ra, rb = find(a), find(b)
    if ra != rb:
        parent[ra] = rb
comp_len = {}
for (a, b) in edges:
    L = math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1])
    r = find(a)
    comp_len[r] = comp_len.get(r, 0) + L
edges = {k: v for k, v in edges.items() if comp_len[find(k[0])] >= 40}

# expected people per edge: lines per metre, grids per m2
PER_M = lambda b: 0.006 + 0.2 * b ** 1.7  # busy pavements (Gare, Bourg, St-François) ~0.15–0.2 people/m
PER_M2 = lambda b: 0.0006 + 0.03 * b ** 1.6
edge_list = []
for (a, b), (kind, hw, bz) in edges.items():
    L = math.hypot(nodes[a][0] - nodes[b][0], nodes[a][1] - nodes[b][1])
    if kind == 3:
        ppl = PER_M2(bz) * GRID * GRID / 4 * (L / GRID if L < GRID * 1.6 else 1)
    else:
        ppl = PER_M(bz) * L * (0.6 if kind in (0, 6) else 1.0) * (1.4 if kind == 5 else 1)
    edge_list.append((a, b, ppl, kind, hw))

# compact the node list to the used nodes
used = sorted({e[0] for e in edge_list} | {e[1] for e in edge_list})
remap = {o: i for i, o in enumerate(used)}
nodes2 = [nodes[i] for i in used]
edge_list = [(remap[a], remap[b], p, k, hw) for (a, b, p, k, hw) in edge_list]
print(f'graph: {len(nodes2)} nodes, {len(edge_list)} edges, expected walkers total {sum(e[2] for e in edge_list):.0f}  ({time.time() - t0:.1f}s)')

# ------------------------------------------------------------------ anchors
anchors = []  # x, z, y, heading, type, occ, busy


# street furniture + dock footprints (from the props / docks parsers): standing spots keep 0.6 m clear of them
OBST = json.loads(subprocess.run(['node', str(ROOT / 'pipeline/people/obstacles.mjs')], check=True, capture_output=True, text=True).stdout)
(ROOT / 'data-raw/people').mkdir(parents=True, exist_ok=True)
(ROOT / 'data-raw/people/obstacles.json').write_text(json.dumps(OBST))
otree = STRtree([Point(o[0], o[1]) for o in OBST])
CLEAR = 0.6
spot_fix = {'moved': 0, 'dropped': 0, 'off_wall': 0, 'wall': 0}


def clear_of_props(x, z):
    """(x, z) pushed out of nearby footprints (r + CLEAR), or None when it cannot be freed within 3 tries."""
    for _ in range(3):
        hit = None
        for i in otree.query(Point(x, z).buffer(CLEAR + 1.0)):
            ox, oz, r = OBST[i]
            d = math.hypot(x - ox, z - oz)
            if d < r + CLEAR and (hit is None or d - r < hit[0]):
                hit = (d - r, ox, oz, r, d)
        if hit is None:
            return x, z
        _, ox, oz, r, d = hit
        if d < 1e-3:
            return None
        k = (r + CLEAR + 0.02) / d
        x, z = ox + (x - ox) * k, oz + (z - oz) * k
    return None


# retaining walls: a line along the face, the body half a metre deep behind it. Nobody waits in one, and no lane runs through one (w19)
WALL_CLEAR = 0.85
WALLS = [LineString([(p[i], p[i + 1]) for i in range(0, len(p), 4)]) for w in json.load(gzip.open(ROOT / 'public/data/walls/walls.json.gz'))['walls']
         if w['k'] in ('drop', 'bank', 'osm') and len(p := w['p']) >= 8]
from shore import PARAPET  # noqa: E402
WALLS += PARAPET                                             # the quay's (w19): its lake face, half a metre before the inner one
wtree = STRtree(WALLS)


def off_wall(x, z, h):
    """(x, z) moved WALL_CLEAR off the nearest wall, to the side somebody there looks at (h); None: no room there."""
    k = wtree.query_nearest(Point(x, z))[0]
    ln, p = WALLS[k], Point(x, z)
    d = ln.distance(p)
    if d >= WALL_CLEAR:
        return x, z
    s = ln.project(p)
    a, b, q = ln.interpolate(max(0, s - .3)), ln.interpolate(min(ln.length, s + .3)), ln.interpolate(s)
    l = math.hypot(b.x - a.x, b.y - a.y) or 1
    nx, nz = -(b.y - a.y) / l, (b.x - a.x) / l
    if nx * math.sin(h) - nz * math.cos(h) < 0:
        nx, nz = -nx, -nz
    x, z = q.x + nx * WALL_CLEAR, q.y + nz * WALL_CLEAR
    if wtree.query(Point(x, z), predicate='dwithin', distance=WALL_CLEAR - .1).size or any(l.distance(Point(x, z)) < hw for l, hw in (carriage[i] for i in ctree.query(Point(x, z).buffer(12)))):
        return None
    return x, z


def add_anchor(x, z, h, typ, occ, y=0.0, sure=False):
    if not inside_core(x, z):
        return
    if typ in (2, 3) and not sure:  # standing (bus stop, group): never inside a wall, rack, bin, shelter, dock...
        q = off_wall(x, z, h)
        if q is None:
            spot_fix['wall'] += 1
            return
        if q != (x, z):
            spot_fix['off_wall'] += 1
            x, z = q
        q = clear_of_props(x, z)
        if q is not None and off_wall(*q, h) != q:
            q = None
        if q is None or (q != (x, z) and (in_building(q[0], q[1], 0.3) or on_lake(q[0], q[1]))):
            spot_fix['dropped'] += 1
            return
        if q != (x, z):
            spot_fix['moved'] += 1
            x, z = q
    anchors.append((x, z, y, h % (2 * math.pi), typ, max(0.0, min(1.0, occ)), busy_at(x, z)))


B = props['benches']
for i in range(0, len(B), 3):
    bx, bz, h = B[i] * u, B[i + 1] * u, math.radians(B[i + 2])
    b = busy_at(bx, bz)
    for sx in (-0.5, 0.5):
        # local (sx, 0, +0.0) -> world: x' = x cos h - z sin h, z' = x sin h + z cos h
        # y = terrain at the bench centre: the props layer levels the seat there (instance y = that - 0.03)
        add_anchor(bx + sx * math.cos(h), bz + sx * math.sin(h), h, 0, 0.12 + 0.55 * b, y=height(bx, bz))
for x, z, h, typ, often in HALLS['spots']:                  # in the halls of the station, by hand (test/gare-halls.test.js)
    add_anchor(x, z, h, typ, often, y=height(x, z) if typ == 0 else 0.0, sure=True)
T = props['tables']
for i in range(0, len(T), 4):
    tx, tz, h, umb = T[i] * u, T[i + 1] * u, math.radians(T[i + 2]), T[i + 3]
    b = busy_at(tx, tz)
    chairs = [(0.56, 0.02, -1, 0), (-0.56, -0.02, 1, 0)] + ([(0.03, 0.56, 0, -1)] if not umb else [])
    for k, (lx, lz, dx, dz) in enumerate(chairs):
        wx = tx + lx * math.cos(h) - lz * math.sin(h)
        wz = tz + lx * math.sin(h) + lz * math.cos(h)
        ddx = dx * math.cos(h) - dz * math.sin(h)
        ddz = dx * math.sin(h) + dz * math.cos(h)
        add_anchor(wx, wz, math.atan2(ddx, -ddz), 1 if k < 2 else 4, 0.3 + 0.45 * b)
# guests on the terraces of the best-known places (pipeline/signs/venues.mjs; chairs as in src/world/venues/format.js)
VENUES = ROOT / 'public/data/venues/venues.json'
CHAIRS = {0: [(0.62, 0), (-0.62, 0), (0, 0.62), (0, -0.62)], 1: [(0.35, 0.62), (-0.35, 0.62), (0.35, -0.62), (-0.35, -0.62)]}
if VENUES.exists():
    for sx, sz, hd, kind, _, _, *up in json.load(open(VENUES))['seats']:
        h, b = math.radians(hd), busy_at(sx, sz)
        for k, (a, f) in enumerate(CHAIRS[0 if kind in (0, 2) else 1]):
            if kind == 3:
                a *= 0.55 / 0.35
            wx, wz = sx + a * math.cos(h) + f * math.sin(h), sz + a * math.sin(h) - f * math.cos(h)
            la, lf = (0, -f) if kind in (1, 3) else (-a, -f)       # looking at the table
            dx, dz = la * math.cos(h) + lf * math.sin(h), la * math.sin(h) - lf * math.cos(h)
            add_anchor(wx, wz, math.atan2(dx, -dz), 1 if k < 2 else 4, 0.35 + 0.45 * b, y=up[0] if up else 0.0)
    # ... and who serves them, behind the counter of a bar (THINGS 4 of format.js; its box is an obstacle to everybody else)
    for tx, _, tz, hd, kind, _ in json.load(open(VENUES))['things']:
        if kind == 4:
            h = math.radians(hd)
            for a, f in ((-1.35, -0.45), (0.65, -0.5)):
                add_anchor(tx + a * math.cos(h) + f * math.sin(h), tz + a * math.sin(h) - f * math.cos(h), h, 3, 1.0, sure=True)
# OSM platform ways mark the kerb where people actually wait (and where tl buses halt); the stop node itself sits on
# the carriageway centre line, so its side is ambiguous
platforms = [LineString([(w['pts'][k], w['pts'][k + 1]) for k in range(0, len(w['pts']), 2)])
             for w in roads['ways'] if w.get('kind') == 'platform' and len(w.get('pts', [])) >= 4]
ptree = STRtree(platforms) if platforms else None
nstop = nplat = 0
for s in stops:
    sx, sz = s[0], s[1]
    best = None
    for i in ctree.query(Point(sx, sz).buffer(25)):
        ls, hw = carriage[i]
        d = ls.distance(Point(sx, sz))
        if best is None or d < best[0]:
            best = (d, i)
    if best is None:
        continue
    ls, hw = carriage[best[1]]
    pr = ls.interpolate(ls.project(Point(sx, sz)))
    vx, vz = sx - pr.x, sz - pr.y
    L = math.hypot(vx, vz)
    plat = None
    if ptree is not None:
        for i in ptree.query(Point(sx, sz).buffer(25)):
            d = platforms[i].distance(Point(sx, sz))
            if d <= 25 and (plat is None or d < plat[0]):
                plat = (d, i)
    if plat is not None:  # wait on the side of the nearest platform
        q = platforms[plat[1]].interpolate(platforms[plat[1]].project(pr))
        wx, wz = q.x - pr.x, q.y - pr.y
        if math.hypot(wx, wz) > 0.5:
            vx, vz, L = wx, wz, math.hypot(wx, wz)
            nplat += 1
    if L < 0.5:  # stop on the centre line, no platform near: pick a side
        p2 = ls.interpolate(min(ls.length, ls.project(pr) + 1))
        tx, tz = p2.x - pr.x, p2.y - pr.y
        tl = math.hypot(tx, tz) or 1
        vx, vz, L = -tz / tl, tx / tl, 1
    vx, vz = vx / L, vz / L
    off = max(L, hw + 1.6)
    # along the road
    ax, az = -vz, vx
    h = math.atan2(-vx, vz)  # face the road
    nstop += 1
    # busy stops (St-François, Gare, Bel-Air...) get a second row of waiting spots
    bs = busy_at(pr.x + vx * (off + 1), pr.y + vz * (off + 1))
    nspot = 4 + int(round(6 * min(1, max(0, (bs - 0.35) / 0.5))))
    for k in range(nspot):
        row, kk = divmod(k, 5)
        along = (kk - 2) * 1.5 + ((k * 37) % 7) / 7 - 0.5
        back = off + 0.3 + row * 1.1 + ((k * 53) % 5) / 5
        x, z = pr.x + vx * back + ax * along, pr.y + vz * back + az * along
        if in_building(x, z, 0.3) or on_lake(x, z):
            continue
        add_anchor(x, z, h + (((k * 29) % 9) / 9 - 0.5) * 1.2, 2, [0.75, 0.6, 0.45, 0.3, 0.5, 0.65, 0.55, 0.45, 0.4, 0.35][k] * (0.6 + 0.5 * busy_at(x, z)))
# standing groups on busy squares: every ~4th grid node in busy places gets a slot pair
ng = 0
for (gi, gj), (a, b) in grid_nodes.items():
    if b < 0.45 or (gi * 31 + gj * 17) % 5:
        continue
    x, z = nodes[a][0], nodes[a][1]
    if len(aisles.query(Point(x, z), 'dwithin', 0.6)):
        continue
    if len(SOLIDTREE.query(Point(x, z), predicate='within')):  # in a pedal boat, a climbing frame, ...
        continue
    h = ((gi * 977 + gj * 131) % 628) / 100
    for k in range(2):
        hh = h + k * math.pi
        add_anchor(x + math.sin(hh) * 0.45, z - math.cos(hh) * 0.45, hh + math.pi, 3, 0.28 * b)
        ng += 1
print(f"platform-sided stops {nplat}; standing spots clear of props: moved {spot_fix['moved']}, dropped {spot_fix['dropped']}; off walls {spot_fix['off_wall']}, no room beside one {spot_fix['wall']}"); print(f'anchors {len(anchors)} (bus stops {nstop}, group slots {ng})  ({time.time() - t0:.1f}s)')

# ------------------------------------------------------------------ clearances
_grid = {}
def add_pt(x, z):
    _grid.setdefault((int(x // 1), int(z // 1)), []).append((x, z))
def near_pts(x, z):
    gx, gz = int(x // 1), int(z // 1)
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            yield from _grid.get((gx + i, gz + j), ())
# lanes: centre line +- halfWidth must stay 0.35 m off façades (walkers spread across the width)
# a line that runs along a wall, nearer than a body is wide, moves off it (its nodes on the ground; not those of stairs and gates that cross it)
nwall = 0
through = {n for a, b, *_ in edge_list for n in (a, b) if wtree.query(LineString([nodes2[a][:2], nodes2[b][:2]]), predicate='intersects').size}
for n, (x, z, y) in enumerate(nodes2):
    if y or n in through:
        continue
    j = wtree.query_nearest(Point(x, z))[0]
    q = WALLS[j].interpolate(WALLS[j].project(Point(x, z)))
    d = math.hypot(x - q.x, z - q.y)
    if 1e-3 < d < WALL_CLEAR:
        u, v = q.x + (x - q.x) * WALL_CLEAR / d, q.y + (z - q.y) * WALL_CLEAR / d
        if not in_building(u, v, 0.3) and not wtree.query(Point(u, v), predicate='dwithin', distance=d).size:
            nodes2[n] = (u, v, y)
            nwall += 1
print(f'nodes moved off walls {nwall}')
nclamp = 0
for k, (a, b, p, kd, hw) in enumerate(edge_list):
    if hw <= 0:
        continue
    seg = LineString([(nodes2[a][0], nodes2[a][1]), (nodes2[b][0], nodes2[b][1])])
    d = min((HALL_WALLS[i].distance(seg) + 0.05 for i in halltree.query(seg.buffer(hw + 0.4))), default=99)
    if not any(r.intersects(seg) for r in ROOMS):           # (in a hall one walks between its walls, whatever the outline of the house says)
        d = min((d, *(buildings[i].distance(seg) for i in btree.query(seg.buffer(hw + 0.4)))))
    ws = [WALLS[i] for i in wtree.query(seg, predicate='dwithin', distance=hw + 0.9)]
    if ws and not any(w.intersects(seg) for w in ws) and not (nodes2[a][2] and nodes2[b][2]):
        d = min(d, min(w.distance(seg) for w in ws) - 0.5)
    # street furniture too (benches as their 1.8 x 0.5 m footprint, racks, bins, shelters, docks...): 0.4 m clear
    for i in otree.query(seg.buffer(hw + 1.4)):
        ox, oz, r = OBST[i]
        d = min(d, seg.distance(Point(ox, oz)) - r + 0.35 - 0.4)
    # and whatever one walks round, parked cars first of all: a shoulder's width (0.3 m) from its side (w20)
    if not (nodes2[a][2] and nodes2[b][2]):
        d = min((d, *(SOLIDS[i].distance(seg) + 0.05 for i in SOLIDTREE.query(seg, predicate='dwithin', distance=hw + 0.3))))
    if d < hw + 0.35:
        edge_list[k] = (a, b, p, kd, max(0.0, d - 0.35))
        nclamp += 1
# standing / sitting spots never share a body's space (adjacent benches, a group slot next to a stop spot)
keep = []
for an in sorted(anchors, key=lambda t: t[4] not in (0, 1, 4)):  # seats first
    x, z = an[0], an[1]
    if any(math.hypot(x - u, z - v) < 0.55 for (u, v) in near_pts(x, z)):
        continue
    keep.append(an); add_pt(x, z)
ndup = len(anchors) - len(keep)
anchors = keep
print(f'lanes clamped off façades {nclamp}, overlapping spots dropped {ndup}')

# ------------------------------------------------------------------ write
OUT.mkdir(parents=True, exist_ok=True)
REPORT.mkdir(parents=True, exist_ok=True)
buf = bytearray()
buf += struct.pack('<4sIIIIf', b'PPL1', 1, len(nodes2), len(edge_list), len(anchors), UNIT)
q = lambda v: int(round(v / UNIT))
dy = lambda y: 0 if not y else max(1, min(65535, int(round((y - 300) * 100))))
for x, z, y in nodes2:
    buf += struct.pack('<hhH', q(x), q(z), dy(y))
for a, b, p, k, hw in edge_list:
    buf += struct.pack('<IIHBB', a, b, min(65535, int(round(p * 1000))), k, min(255, int(round(hw * 10))))
for x, z, y, h, typ, occ, b in anchors:
    buf += struct.pack('<hhHBBBB', q(x), q(z), dy(y), int(h / (2 * math.pi) * 256) % 256, typ, int(occ * 255), int(b * 255))
raw = bytes(buf)
gz = gzip.compress(raw, 9, mtime=0)
(OUT / 'people.bin.gz').write_bytes(gz)
src = {
    'layer': 'people',
    'assets': [
        {'what': 'people: bodies, clothes, textures, animation (avatars.bin.gz)', 'source': 'Microsoft Rocketbox Avatar Library, © Microsoft Corporation, https://github.com/microsoft/Microsoft-Rocketbox (19 avatars and 18 clips, converted by pipeline/people/avatars/)', 'licence': 'MIT (LICENSE-rocketbox.txt)'},
        {'what': 'backpacks, shopping bags, phones', 'source': 'own work (src/world/people/accessories.js)', 'licence': 'project licence (our own work)'},
        {'what': 'walk network, squares, crossings, steps', 'source': 'OpenStreetMap contributors via public/data/roads/roads.json', 'licence': 'ODbL'},
        {'what': 'benches, café tables', 'source': 'public/data/props/props.json (OSM + own placement)', 'licence': 'ODbL / own work'},
        {'what': 'bus stops', 'source': 'public/data/roads/busstops.json (OSM)', 'licence': 'ODbL'},
        {'what': 'stop sides, prop clearance', 'source': 'public/data/roads/roads.json platforms, public/data/props/props.json, public/data/docks/docks.json (OSM)', 'licence': 'ODbL'},
    ],
    'notes': 'People: Microsoft Rocketbox avatars, © Microsoft Corporation, MIT License.',
}
(OUT / 'source.json').write_text(json.dumps(src, indent=1, ensure_ascii=False) + '\n')
kinds = {}
for e in edge_list:
    kinds[e[3]] = kinds.get(e[3], 0) + 1
types = {}
for a in anchors:
    types[a[4]] = types.get(a[4], 0) + 1
rep = {'nodes': len(nodes2), 'edges': len(edge_list), 'anchors': len(anchors), 'edgeKinds': kinds, 'anchorTypes': types,
       'expectedWalkers': round(sum(e[2] for e in edge_list)), 'bytesRaw': len(raw), 'bytesGz': len(gz), 'counts': counts,
       'seconds': round(time.time() - t0, 1)}
(REPORT / 'pipeline.json').write_text(json.dumps(rep, indent=1) + '\n')
print(json.dumps(rep))
