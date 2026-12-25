#!/usr/bin/env python3
"""What stands in parks and squares, measured: OpenStreetMap says what and where, the laser survey of 2025 (class 1: neither ground,
house nor tree) where exactly, how big and which way round, the photo of 2023 what kind of play equipment it is.

    .venv/bin/python pipeline/props/parks.py <osm.json> <points folder>

<osm.json>: Overpass `out body geom` of the tags in KINDS below. <points folder>: u_pts.npy (x, z, y; class 1), u_off.npy, pts.npy, cls.npy,
off.npy (ground), sorted into 5 m cells. Writes pipeline/props/parks.json, which build.py reads: neither input is needed for a rebuild.
Each entry: k kind (src/world/props/parks.js), x, z metres, h heading (degrees, the way the model faces), s size [width, height, depth] in
metres or null (as the model is), by: 'laser' | 'map' | 'photo' (what the place comes from), id: the OSM element or 0.
"""
import json, math, pathlib, sys
import numpy as np
from pyproj import Transformer
from scipy import ndimage
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from shapely.geometry import LineString, MultiPoint, Polygon

HERE = pathlib.Path(__file__).resolve().parent
OSM = json.load(open(sys.argv[1]))['elements']
D = pathlib.Path(sys.argv[2])
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604
UP, UO = np.load(D / 'u_pts.npy', mmap_mode='r'), np.load(D / 'u_off.npy')
GP, GK, GO = np.load(D / 'pts.npy', mmap_mode='r'), np.load(D / 'cls.npy', mmap_mode='r'), np.load(D / 'off.npy')
TR = Transformer.from_crs(4326, 2056, always_xy=True)


def cells(P, O, x, z, h, K=None):
    q = []
    for j in range(max(0, int((z - h - Z0) // C)), min(NZ - 1, int((z + h - Z0) // C)) + 1):
        a, b = O[j * NX + max(0, int((x - h - X0) // C))], O[j * NX + min(NX - 1, int((x + h - X0) // C)) + 1]
        p = np.asarray(P[a:b]).astype(float)
        m = (abs(p[:, 0] - x) < h) & (abs(p[:, 1] - z) < h)
        q.append(p[m & (np.asarray(K[a:b]) == 2)] if K is not None else p[m])
    return np.concatenate(q)


def things(x, z, h, lo=.22, hi=12, eps=.75, mn=4):
    """what stands on the ground around (x, z): centre, length, width, bearing of the long side, height"""
    n = int(2 * (h + 2) / .5) + 1
    g, u = cells(GP, GO, x, z, h + 2, GK), cells(UP, UO, x, z, h)
    if not len(g) or not len(u):
        return []
    at = lambda p: (((p[:, 1] - z + h + 2) / .5).astype(int), ((p[:, 0] - x + h + 2) / .5).astype(int))
    G = np.full((n, n), np.inf)
    np.minimum.at(G, at(g), g[:, 2])
    G = G[tuple(ndimage.distance_transform_edt(np.isinf(G), return_distances=False, return_indices=True))]
    y = u[:, 2] - G[at(u)]
    m = (y > lo) & (y < hi)
    p, y = u[m], y[m]
    if len(p) < mn:
        return []
    T = cKDTree(np.c_[p[:, :2], p[:, 2] * .3])
    k, l = connected_components(T.sparse_distance_matrix(T, eps), False)
    out = []
    for i in range(k):
        s = l == i
        r = MultiPoint(p[s, :2]).minimum_rotated_rectangle
        if s.sum() < mn or r.geom_type != 'Polygon':
            continue
        c = np.array(r.exterior.coords)
        a, b = c[1] - c[0], c[2] - c[1]
        la, lb = np.hypot(*a), np.hypot(*b)
        v = a if la >= lb else b
        out.append(dict(x=r.centroid.x, z=r.centroid.y, l=max(la, lb), w=min(la, lb), a=math.degrees(math.atan2(v[0], -v[1])) % 180,
                        h=float(np.percentile(y[s], 98)), med=float(np.median(y[s])), n=int(s.sum()), p=p[s]))
    return out


def near(x, z, r, ok=lambda q: True, **k):
    t = [q for q in things(x, z, r + 8, **k) if math.hypot(q['x'] - x, q['z'] - z) < r and ok(q)]
    return min(t, key=lambda q: math.hypot(q['x'] - x, q['z'] - z), default=None)


def loc(p):
    e, n = TR.transform(p['lon'], p['lat'])
    return e - 2538250, 1151750 - n


ALL = []
for e in OSM:
    t = e.get('tags') or {}
    if e['type'] == 'node':
        g, (x, z) = None, loc(e)
    elif e.get('geometry'):
        g = [loc(p) for p in e['geometry']]
        c = (Polygon(g) if len(g) > 3 else LineString(g)).centroid
        x, z = c.x, c.y
    else:
        continue
    if abs(x) < 1240 and abs(z) < 1490:
        ALL.append((e['id'], x, z, t, g))
BY = {a[0]: a for a in ALL}
out = []


def add(k, x, z, h, s=None, by='map', i=0):
    out.append(dict(k=k, x=round(x, 2), z=round(z, 2), h=round(h) % 360, s=s and [round(v, 2) for v in s], by=by, id=i))


def long_side(g):
    c = np.array(Polygon(g).minimum_rotated_rectangle.exterior.coords)
    a, b = c[1] - c[0], c[2] - c[1]
    v = a if np.hypot(*a) >= np.hypot(*b) else b
    return math.degrees(math.atan2(v[0], -v[1])) % 180, max(np.hypot(*a), np.hypot(*b)), min(np.hypot(*a), np.hypot(*b))


def towards_way(x, z):
    """bearing of the nearest way of the game: which side of a board people stand on"""
    best = min(((math.hypot(q[0] - x, q[1] - z), q) for q in WAYPTS if abs(q[0] - x) < 40 and abs(q[1] - z) < 40), default=None)
    return 180 if best is None else math.degrees(math.atan2(best[1][0] - x, -(best[1][1] - z))) % 360


WAYPTS = []
for w in json.load(open(HERE.parents[1] / 'public/data/roads/roads.json'))['ways']:
    if not w['tunnel'] and not w.get('area'):
        p = np.array(w['pts']).reshape(-1, 2)
        for a, b in zip(p, p[1:]):
            WAYPTS += [tuple(a + (b - a) * t) for t in np.linspace(0, 1, max(2, int(np.hypot(*(b - a)) / 2)))]

# ---- chess boards; pieces stand on the two boards where the photo shows a game
GAMES = {338766514: 0, 338766515: 90}
for i, x, z, t, g in ALL:
    if t.get('sport') == 'chess':
        a, l, w = long_side(g)
        side = (l + w) / 2
        add('chessBoard', x, z, a, [side, .02, side], 'map', i)
        if i in GAMES:
            add('chessSet', x, z, a + GAMES[i], [side, .7, side], 'photo', i)
    elif t.get('sport') == 'boules':
        a, l, w = long_side(g)
        add('boulesFrame', x, z, a - 90, [l, .12, w], 'map', i)
    elif t.get('sport') == 'table_tennis':
        q = near(x, z, 3.6, lambda q: 1.8 < q['l'] < 5.5 and 1.2 < q['w'] < 2.7 and .5 < q['med'] < .95)
        a = q['a'] if q else long_side(g)[0] if g else towards_way(x, z)
        # someone at the table makes the cluster longer: the middle of the points at the height of the top
        if q and q['l'] > 3.3:
            x, z = (float(np.median(q['p'][:, j])) for j in (0, 1))
        elif q:
            x, z = q['x'], q['z']
        add('pingPong', x, z, a - 90, None, 'laser' if q else 'map', i)
    elif t.get('leisure') == 'picnic_table':
        q = near(x, z, 2.5, lambda q: 1.5 < q['l'] < 3.2 and .7 < q['w'] < 2.4 and .6 < q['h'] < 1.2)
        add('picnicTable', *((q['x'], q['z'], q['a'] - 90) if q else (x, z, towards_way(x, z))), None, 'laser' if q else 'map', i)
# tables mapped twice as neighbours snap to one: the second keeps its mapped place
for k in ('picnicTable', 'pingPong'):
    seen = []
    for o in out:
        if o['k'] == k:
            if any(math.hypot(o['x'] - a, o['z'] - b) < 1.5 for a, b in seen):
                _, x, z, *_ = BY[o['id']]
                o.update(x=round(x, 2), z=round(z, 2), by='map', twin=any(math.hypot(x - a, z - b) < 1.6 for a, b in seen))
            seen.append((o['x'], o['z']))
out = [o for o in out if not o.pop('twin', False)]

# ---- the long concrete seats of the Quai des Savoyards: arcs, cut into pieces of 2.4 m
for q in things(-612, 857, 24, lo=.3, hi=.62, eps=.6):
    if q['l'] < 4 or q['w'] > 2.2:
        continue
    r = math.radians(q['a'])
    u, v = np.array([math.sin(r), -math.cos(r)]), np.array([math.cos(r), math.sin(r)])
    d = q['p'][:, :2] - [q['x'], q['z']]
    f = np.polyfit(d @ u, d @ v, 2)
    wide = np.std(d @ v - np.polyval(f, d @ u)) * math.sqrt(12)
    if wide > 1.5:
        continue
    lo, hi = np.percentile(d @ u, [1, 99])
    n = max(1, round((hi - lo) / 2.4))
    for j in range(n):
        s = lo + (hi - lo) * (j + .5) / n
        c = np.array([q['x'], q['z']]) + u * s + v * np.polyval(f, s)
        add('seatWall', *c, q['a'] + math.degrees(math.atan(np.polyval(np.polyder(f), s))) - 90, [(hi - lo) / n + .04, .5, min(wide, 1.1)], 'laser')

# ---- playgrounds: kind (from the photo), place near it, and what the laser measured there
PLAY = [  # kind, x, z, size taken from the laser?
    ('springRider', -735.8, -1198.8), ('springRider', -733.8, -1198.7), ('springRider', -744.5, -1187.4), ('playTower', -696.5, 629.4), ('springRider', -690.3, 630.0), ('sandpit', -690.2, 632.9),
    ('playHouse', -306.3, -1056.9), ('springRider', -299.6, -1058.1), ('springRider', -305.5, -1068.1),
    ('swing', 888.9, 69.9), ('playHouse', 914.0, 64.6), ('picnicTable', 928.9, 66.1), ('picnicTable', 931.5, 66.9), ('picnicTable', 933.5, 68.3), ('springRider', 888.1, 74.1), ('springRider', 928.2, 74.5),
    ('climbNet', -842.3, -140.6), ('playHouse', -791.3, -130.5), ('nestSwing', -776.0, -130.3), ('slide', -789.2, -124.3), ('playTower', -804.1, -117.1), ('seesaw', -850.5, -125.1), ('springRider', -850.4, -134.3), ('springRider', -850.0, -130.1),
    ('slide', 336.1, 861.5), ('playHouse', 331.5, 864.6), ('beams', 330.2, 869.9), ('swing', 341.2, 872.1), ('slide', 347.6, 873.5), ('swing', 344.2, 877.3), ('springRider', 338.2, 876.4),
    ('playTower', 556.5, 921.8), ('swing', 548.9, 941.9), ('slide', 1005.3, -156.6), ('playTower', -639.0, 436.3), ('playHouse', -1165.9, -396.6), ('springRider', -1163.2, -399.6),
    ('playTower', -654.0, -1405.6), ('swing', -650.6, -1403.9), ('slide', -654.2, -1401.8), ('nestSwing', -1088.0, -1376.3), ('springRider', -1107.3, -1394.8), ('springRider', -1107.3, -1400.3),
    ('playTower', 110.5, 239.0), ('slide', -583.8, 295.5), ('playTower', -80.6, -1285.9),
    ('playTower', 243.1, -1291.2), ('playTower', 251.3, -1286.9), ('swing', 262.7, -1285.1), ('roundabout', 270.0, -1282.4), ('playHouse', 277.3, -1281.0), ('slide', 250.5, -1277.2), ('springRider', 276.5, -1283.9),
    ('climbNet', -914.0, -1122.3), ('slide', -909.8, -1119.5), ('swing', -921.6, -1116.8), ('slide', -921.2, -1112.1), ('swing', -902.0, -1106.0), ('springRider', -920.2, -1106.7),
    ('pingPong', -490.2, 25.1), ('climbNet', -479.8, 25.8), ('swing', -488.9, 33.7), ('swing', -484.7, 33.7), ('nestSwing', 202.0, -515.8), ('playTower', 961.7, -913.0), ('swing', 948.3, -905.1),
    ('swing', -650.4, -1380.8), ('swing', 107.2, -365.7), ('swing', -558.5, 835.4), ('swing', 428.1, 182.0), ('climbNet', 415.6, 191.5), ('climbNet', 416.3, 185.8), ('beams', 419.8, 189.9), ('roundabout', 436.6, 183.9), ('sandpit', 419.2, 176.3),
    ('springRider', 428.4, 195.6), ('springRider', 430.8, 196.3), ('playTower', 17.7, 138.6), ('swing', -299.3, 370.0), ('nestSwing', 778.4, 622.8), ('playTower', 775.1, 628.9), ('playTower', 559.7, -136.1), ('springRider', -885.9, 561.0),
]
KEEP = {'springRider', 'sandpit', 'roundabout', 'pingPong', 'picnicTable', 'seesaw'}     # one size
LIMIT = dict(swing=(2.4, 8.5), nestSwing=(2.8, 5), playTower=(3.6, 7.5), climbNet=(3.4, 6), slide=(2.8, 5.2), playHouse=(1.6, 3), beams=(4.5, 10))
BASE = dict(swing=(3.6, 2.4, 1.6), nestSwing=(3.2, 2.5, 1.8), playTower=(5, 3.4, 2.2), climbNet=(5, 4, 5), slide=(3.8, 2.6, .9), playHouse=(2, 2.2, 1.6), beams=(8, .9, 3.6))
for k, x, z in PLAY:
    q = near(x, z, 1.0, eps=.9) or near(x, z, 1.0) or near(x, z, 1.6, eps=.6)
    if q is None:
        print('no laser for', k, x, z)
        continue
    s = None
    if k not in KEEP:
        l = min(max(q['l'], LIMIT[k][0]), LIMIT[k][1])
        if k == 'climbNet':
            l = min(max((q['l'] + q['w']) / 2, 3.4), 6)
        b = BASE[k]
        w = b[2] * min(max(q['w'] / b[2], .75), 1.35) if k != 'climbNet' else l
        s = [l, min(max(q['h'], b[1] * .8), b[1] * 1.35), w]
    add(k, q['x'], q['z'], q['a'] - 90, s, 'laser')
# seen on the photo only (under trees, or gone from the laser's cluster)
for k, x, z, h, s in [('hillSlide', -585.8, 862.4, 147, [3.6, 1.6, .7]), ('hillSlide', -585.4, 863.9, 140, [3.4, 1.6, .7]), ('hillSlide', -585.3, 865.0, 128, [5.2, 1.8, .7]),
                      ('maypole', -561.7, 832.5, 0, None), ('seesaw', 109.5, -365.8, -75, None), ('springRider', 111.8, -366.0, 40, None), ('sandpit', 1179.6, -913.7, 20, None), ('slide', -482.4, 34.8, -10, None),
                      ('beams', 545.6, -1487.0, 90, None), ('flowerClock', -517.0, 949.8, 180, None)]:
    add(k, x, z, h, s, 'photo')
# single pieces of equipment in the map that the list above has not
EQUIP = dict(swing='swing', slide='slide', springy='springRider', seesaw='seesaw', roundabout='roundabout', basketswing='nestSwing', playhouse='playHouse', climbingframe='climbNet', structure='playTower', balancebeam='beams')
for i, x, z, t, g in ALL:
    k = EQUIP.get(t.get('playground'))
    if k and i != 921839427 and not (t['playground'] == 'slide' and math.hypot(x + 582, z - 860) < 15) and not any(o['k'] == k and math.hypot(o['x'] - x, o['z'] - z) < 4 for o in out) and all(math.hypot(o['x'] - x, o['z'] - z) > 1.8 for o in out):
        small = k in KEEP
        q = None if small else near(x, z, 2.5, lambda q: q['l'] > 1.5 and 1.2 < q['h'] < 5 and q['l'] < 9)
        a = q['a'] - 90 if q else towards_way(x, z)
        add(k, q['x'] if q else x, q['z'] if q else z, a, [3.6, 2.8, 3.6] if k == 'climbNet' else None, 'laser' if q else 'map', i)
for i, x, z, t, g in ALL:
    if t.get('leisure') == 'fitness_station':
        add(dict(horizontal_bar='highBar', wall_bars='wallBars').get(t.get('fitness_station'), 'parallelBars'), x, z, 20 if x < 0 else 55, None, 'map', i)
    elif t.get('information') == 'map' and t.get('map_type') != 'toposcope' or t.get('information') == 'board' and t.get('indoor') != 'yes':
        q = near(x, z, 2.2, lambda q: .5 < q['l'] < 2.2 and q['w'] < 1 and 1.2 < q['h'] < 2.8)
        add('infoBoard', q['x'] if q else x, q['z'] if q else z, q['a'] - 90 if q and q['l'] > 1.7 * q['w'] else towards_way(x, z), None, 'laser' if q else 'map', i)
    elif t.get('amenity') == 'binoculars':
        add('binoculars', x, z, 180, None, 'map', i)
    elif i == 269563033:
        add('bookBooth', x, z, towards_way(x, z), None, 'map', i)

# ---- sculptures: OSM id -> kind, heading; the place is the middle of the laser cluster within `r` m (r 0: as given)
ART = {
    1244880343: ('windArc', 88, 1.2, None), 3458070061: ('steelStar', 64, 0, (-649.8, 1037.6)), 3459071459: ('gratefulWoman', 194, 1.2, None), 3459077566: ('generalOnHorse', 161, 1.5, None),
    3817926828: ('ladyOnDrum', 180, 2, None), 8555363628: ('voluptuousWoman', 151, 3, None), 11859491230: ('bronzeWing', 122, 1.5, None), 11990179238: ('totemPole', 141, 1.5, None),
    11752468156: ('mosaicSnake', 298, 4, None), 561213898: ('seatedScholar', 110, 1.5, None), 564160891: ('archerAndSon', 201, 2.5, None),
    582971868: ('lionOnBlock', 197, 1.5, None), 582971883: ('lionOnBlock', 200, 1.5, None), 11199102431: ('bronzeColumn', 193, 1.5, None), 11199129044: ('voluptuousWoman', 200, 0, (7.6, 764.0)),
    11065686370: ('cyclists', 98, 1.2, None), 11065686371: ('athlete', 200, 0, None), 11065686372: ('runner', 200, 1.2, None), 11065686373: ('runner', 200, 0, None), 11065686374: ('athlete', 200, 0, None),
    11990179211: ('athlete', 200, 1.0, None), 11990179212: ('flagMast', 200, 0, None), 11990179213: ('flameBowl', 200, 1.0, None), 11990179214: ('footballers', 270, 1.5, None), 11990179215: ('jumpingHorse', 200, 1.0, None),
    11990179216: ('heavyTorso', 294, 1.5, None), 11990179219: ('tallPlayers', 174, 1.5, None), 11990179226: ('gymnast', 189, 1.5, None), 11990179236: ('standingGentleman', 200, 0, None),
    3631354621: ('frog', 200, 1.2, None), 13911933409: ('athlete', 180, 0, (149.7, -528.2)), 2484951292: ('recliningWoman', 187, 1.2, None), 6403445356: ('kneelingBather', 200, 1.5, None),
    744464506: ('greenEngine', 28, 2, None), 1380917030: ('wireRock', 0, 1, None), 968929484: ('countdownClock', 152, 1.5, None), 564149034: ('stele', 290, 0, None), 6425120003: ('stele', 200, 0, None),
    6184560048: ('majorMonument', 180, 0, (143.1, -1160.3)), 10540205092: ('standingStatesman', 201, 1.5, None), 2484951279: ('stele', 220, 0, (704.6, -637.0)), 6465330069: ('athlete', 200, 0, None),
}
for i, (k, h, r, at) in ART.items():
    _, x, z, t, g = BY[i]
    q = near(x, z, r) if r else None
    if at:
        x, z = at
    elif q:
        x, z = q['x'], q['z']
    elif r:
        print('no laser for', k, t.get('name'))
    add(k, x, z, h, [1.7, 1.2, .9] if i == 8555363628 else None, 'laser' if q or at else 'map', i)
# four discs on poles round a plinth beside the museums' square
for x, z in ((-740.0, -495.7), (-736.6, -499.1), (-736.8, -495.3), (-740.2, -499.0)):
    add('discMast', x, z, 0, None, 'laser', 11752468157)
# dark stone balls in the park above the Vallée du Flon: unnamed artworks of one size (0.6-0.9 m, 0.8 m high)
for i, x, z, t, g in ALL:
    if t.get('tourism') == 'artwork' and i not in ART and -845 < x < -750 and -760 < z < -688:
        q = near(x, z, 2.2, lambda q: q['l'] < 1.1 and .7 < q['h'] < 1.05)
        if q:
            add('stoneBall', q['x'], q['z'], 0, None, 'laser', i)

out.sort(key=lambda o: (o['k'], o['x'], o['z']))
(HERE / 'parks.json').write_text('[\n' + ',\n'.join(json.dumps(o, separators=(',', ':')) for o in out) + '\n]\n')
n = {}
for o in out:
    n.setdefault(o['k'], dict(laser=0, map=0, photo=0))[o['by']] += 1
print(len(out), n)
