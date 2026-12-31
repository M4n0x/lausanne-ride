#!/usr/bin/env python3
"""Rail layer data: the Gare de Lausanne and the main line through the core area.

  .venv/bin/python pipeline/rail/build.py            (reads data-raw/rail/overpass.json, see README.md)

Outputs
  public/data/rail/rail.json.gz   tracks, switches, buffer stops, platforms, catenary, bridges, train routes
                                  (fetched after `ready` by src/world/rail/index.js)
  public/data/rail/colliders.json fence segments along the track field (src/world/rail/colliders.js)
  reports/rail/pipeline.json      stats; reports/rail/plan.png  plan view over the orthophoto

Heights: the track bed level is the swissALTI3D ground along the track, closed over narrow dips (road
underpasses under rail bridges) and smoothed along the track. Rail top = bed + RAIL_TOP. Platform top =
rail top + 0.55 m (SBB P55).
"""
import gzip, json, math, os, sys
import numpy as np
import shapely
from pyproj import Transformer
from shapely.geometry import LineString, Point, Polygon, MultiPolygon, box
from shapely.ops import unary_union
from shapely.strtree import STRtree
from scipy.ndimage import gaussian_filter1d, grey_closing, grey_opening, maximum_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)
from hf import height as ground_height  # noqa: E402
sys.path.append(os.path.join(HERE, '..', 'walls'))
import ouchy  # noqa: E402
import southeast  # noqa: E402
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'metro'))
from wells import openings  # noqa: E402

OUT = os.path.join(ROOT, 'public/data/rail')
REP = os.path.join(ROOT, 'reports/rail')
os.makedirs(OUT, exist_ok=True); os.makedirs(REP, exist_ok=True)
T = Transformer.from_crs(4326, 2056, always_xy=True)
CLIP = box(-1240, -1490, 1240, 1490)
# (w19) a terrace 8 m over the yard beside the arch of the Avenue d'Ouchy: the mapped line of the siding along it runs on its very edge, and a bed taken from
# the ground there climbed up on it. Beside its wall the tracks lie at the foot.
TERRACE = [([p[:2] for p in southeast.WALLS['ouchy-terrasse'] if p[2] == 446.9], 446.9), ([(-152, -231.5), (-146, -226), (-141, -221), (-133, -213), (-126, -204)], 447.4)]
TERRACE = [(LineString(line).buffer(4), foot) for line, foot in TERRACE]


def dtm(x, z):
    h = np.asarray(ground_height(x, z), float)
    for side, foot in TERRACE:
        h = np.where(shapely.contains_xy(side, x, z), np.minimum(h, foot), h)
    return h


RAIL_TOP = 0.172           # rail top above the bed level (= sleeper top; ballast top is 5 cm lower)
PLATFORM_H = 0.55          # above rail top
EDGE = 1.68                # platform edge from track axis (SBB P55)
CW_H = 5.30                # contact wire above rail top
SYS_H = 1.40               # messenger above contact wire at supports
SPAN = 54.0                # nominal catenary span


def loc(p):
    E, N = T.transform(p['lon'], p['lat'])
    return (E - 2538250.0, 1151750.0 - N)


data = json.load(open(os.path.join(ROOT, 'data-raw/rail/overpass.json')))
els = data['elements']
node_tags = {}
node_pos = {}
for e in els:
    if e['type'] == 'node':
        node_tags[e['id']] = e.get('tags', {})
        node_pos[e['id']] = loc(e)

raw_ways = []
for e in els:
    t = e.get('tags', {})
    if e['type'] != 'way' or t.get('railway') != 'rail':
        continue
    if t.get('tunnel') in ('yes', 'building_passage') or t.get('gauge', '1435') != '1435':
        continue
    pts = [loc(p) for p in e['geometry']]
    for nid, p in zip(e['nodes'], pts):
        node_pos.setdefault(nid, p)
    raw_ways.append({'id': e['id'], 'tags': t, 'nodes': list(e['nodes']), 'pts': pts})

# ---------------------------------------------------------------- clip to the core (split at the edge)
ways = []
syn = [-1]
for w in raw_ways:
    cur_n, cur_p = [], []
    inside = [CLIP.contains(Point(p)) for p in w['pts']]
    for i, (nid, p) in enumerate(zip(w['nodes'], w['pts'])):
        if i > 0 and inside[i] != inside[i - 1]:
            seg = LineString([w['pts'][i - 1], p]).intersection(CLIP.exterior)
            q = (seg.x, seg.y) if seg.geom_type == 'Point' else (seg.geoms[0].x, seg.geoms[0].y)
            syn[0] -= 1
            node_pos[syn[0]] = q
            cur_n.append(syn[0]); cur_p.append(q)
            if not inside[i]:
                if len(cur_n) >= 2:
                    ways.append({**w, 'nodes': cur_n, 'pts': cur_p, 'edge': True})
                cur_n, cur_p = [], []
        if inside[i]:
            cur_n.append(nid); cur_p.append(p)
    if len(cur_n) >= 2:
        ways.append({**w, 'nodes': cur_n, 'pts': cur_p})
print('ways', len(raw_ways), '-> clipped', len(ways))

# ---------------------------------------------------------------- topology
deg = {}
for w in ways:
    for k, nid in enumerate(w['nodes']):
        end = k == 0 or k == len(w['nodes']) - 1
        deg[nid] = deg.get(nid, 0) + (1 if end else 2)


def resample(pts, step):
    P = np.asarray(pts, float)
    seg = np.hypot(*np.diff(P, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    n = max(2, int(math.ceil(s[-1] / step)) + 1)
    ss = np.linspace(0, s[-1], n)
    return np.stack([np.interp(ss, s, P[:, 0]), np.interp(ss, s, P[:, 1])], 1), ss


def catmull(pts, step=1.0):
    """Centripetal Catmull-Rom through the OSM nodes (passes through every node), sampled ~step m."""
    P = np.asarray(pts, float)
    if len(P) < 3:
        return resample(P, step)[0]
    ext = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = [P[0]]
    for i in range(1, len(ext) - 2):
        p0, p1, p2, p3 = ext[i - 1], ext[i], ext[i + 1], ext[i + 2]
        d = np.linalg.norm(p2 - p1)
        n = max(1, int(math.ceil(d / step)))
        t01 = max(np.linalg.norm(p1 - p0) ** 0.5, 1e-4); t12 = max(d ** 0.5, 1e-4); t23 = max(np.linalg.norm(p3 - p2) ** 0.5, 1e-4)
        m1 = (p2 - p1 + t12 * ((p1 - p0) / t01 - (p2 - p0) / (t01 + t12)))
        m2 = (p2 - p1 + t12 * ((p3 - p2) / t23 - (p3 - p1) / (t12 + t23)))
        for k in range(1, n + 1):
            t = k / n
            h00 = 2 * t ** 3 - 3 * t ** 2 + 1; h10 = t ** 3 - 2 * t ** 2 + t; h01 = -2 * t ** 3 + 3 * t ** 2; h11 = t ** 3 - t ** 2
            out.append(h00 * p1 + h10 * m1 + h01 * p2 + h11 * m2)
    return np.array(out)


# dense geometry + raw heights
for w in ways:
    D = catmull(w['pts'], 1.0)
    D, s = resample(D, 1.0)
    w['D'], w['s'] = D, s
    w['bridge'] = w['tags'].get('bridge') == 'yes'
    w['h0'] = dtm(D[:, 0], D[:, 1])

# bed level: along each point's tangent, close narrow dips in the DTM (road underpasses under rail
# bridges: bare-earth DTM has no bridges), then smooth along the track
OFF = np.arange(-28, 29, 1.0)
for w in ways:
    D = w['D']
    tg = np.gradient(D, axis=0); tg /= (np.linalg.norm(tg, axis=1)[:, None] + 1e-9)
    X = D[:, 0][:, None] + tg[:, 0][:, None] * OFF[None, :]
    Z = D[:, 1][:, None] + tg[:, 1][:, None] * OFF[None, :]
    prof = dtm(X.ravel(), Z.ravel()).reshape(X.shape)
    cl = grey_closing(prof, size=(1, 29))
    h = cl[:, len(OFF) // 2]
    if len(h) > 3:
        h = gaussian_filter1d(h, 4.0, mode='nearest')
    w['h'] = h

# continuity at shared nodes: average the end values, blend corrections over 40 m
node_h = {}
for w in ways:
    for k in (0, -1):
        node_h.setdefault(w['nodes'][k], []).append(w['h'][k])
node_h = {k: float(np.mean(v)) for k, v in node_h.items()}
for w in ways:
    s, L = w['s'], w['s'][-1]
    a = node_h[w['nodes'][0]] - w['h'][0]
    b = node_h[w['nodes'][-1]] - w['h'][-1]
    fa = np.clip(1 - s / min(40, L), 0, 1); fb = np.clip(1 - (L - s) / min(40, L), 0, 1)
    if L < 80:
        fa, fb = 1 - s / L, s / L
    w['h'] = w['h'] + a * fa + b * fb
for w in ways:
    if w['bridge']:
        s = w['s']; w['h'] = w['h'][0] + (w['h'][-1] - w['h'][0]) * s / s[-1]
    # the stones (3 cm under the sleepers' top) lie over the rendered terrain across the whole bed. pipeline/terrain/rail_beds.py has taken
    # the bumps out of it (w30); what still stands more than 0.2 m higher beside the axis is a wall's foot or a road and must not lift the track
    D = w['D']
    tg = np.gradient(D, axis=0); tg /= (np.linalg.norm(tg, axis=1)[:, None] + 1e-9)
    nx, nz = -tg[:, 1], tg[:, 0]
    mid = grey_opening(w['h0'], size=15) if len(D) > 15 else w['h0']
    across = np.array([dtm(D[:, 0] + nx * o, D[:, 1] + nz * o) for o in (-1.25, -0.6, 0.0, 0.6, 1.25)])
    top = np.maximum(mid, np.where(across <= mid + 0.2, across, -1e9).max(axis=0))
    n = len(D)
    even = gaussian_filter1d(top, min(10, n / 4), mode='nearest')
    floor = even + maximum_filter1d(top - even, 7, mode='nearest') + 0.07      # the highest corners of the ground say how high, not each of them for itself
    h = np.maximum(w['h'], floor)
    if n > 3:
        h = gaussian_filter1d(h, 3.0, mode='nearest')
    w['h'] = np.maximum(h, top + 0.06)

# dead ends (track continuing into a tunnel or under a building: those parts are excluded; buffer stops): the
# DTM climbs the hillside there and would drag the bed and the catenary up. Grade-limit the last 80 m, from
# the inside towards the end (only lowers).
G_MAX = 0.03
node_count = {}
for w in ways:
    for nd in w['nodes']:
        node_count[nd] = node_count.get(nd, 0) + 1
n_graded = 0
for w in ways:
    h, s = w['h'].copy(), w['s']
    for end in (0, -1):
        nd = w['nodes'][end]
        if nd < 0 or node_count.get(nd, 0) > 1:
            continue          # synthetic clip node at the core edge, or connected
        idx = range(1, len(h)) if end == -1 else range(len(h) - 2, -1, -1)
        for i in idx:
            j = i - 1 if end == -1 else i + 1
            d_end = (s[-1] - s[i]) if end == -1 else s[i]
            if d_end > 80:
                continue
            lim = h[j] + G_MAX * abs(s[i] - s[j])
            if h[i] > lim:
                h[i] = lim
    dl = w['h'] - h
    n_graded += int((dl > 0.05).sum())
    if dl.max() > 0.5:
        k = int(dl.argmax()); print('  graded', w['id'], w['tags'].get('ref', ''), 'max %.1f m at' % dl[k], np.round(w['D'][k]))
    w['h'] = h
print('grade-limited points', n_graded)

# Steps left where the floor lifted a way but not its neighbour (typically next to a rail bridge whose end node
# was averaged with the underpass dip): raise-only grade limit (fill), then re-join the ways at their shared end
# nodes (max) and redraw the bridges straight between them; a few rounds.
G_FILL = 0.03
for _round in range(4):
    for w in ways:
        h, s = w['h'], w['s']
        for i in range(1, len(h)):
            h[i] = max(h[i], h[i - 1] - G_FILL * (s[i] - s[i - 1]))
        for i in range(len(h) - 2, -1, -1):
            h[i] = max(h[i], h[i + 1] - G_FILL * (s[i + 1] - s[i]))
    node_h2 = {}
    for w in ways:
        for k in (0, -1):
            node_h2[w['nodes'][k]] = max(node_h2.get(w['nodes'][k], -1e9), float(w['h'][k]))
    for w in ways:
        s = w['s']
        a0 = node_h2[w['nodes'][0]] - w['h'][0]; a1 = node_h2[w['nodes'][-1]] - w['h'][-1]
        if w['bridge']:
            w['h'] = node_h2[w['nodes'][0]] + (node_h2[w['nodes'][-1]] - node_h2[w['nodes'][0]]) * s / s[-1]
        elif a0 > 1e-4 or a1 > 1e-4:
            L = s[-1]
            fa = np.clip(1 - s / min(30, L), 0, 1); fb = np.clip(1 - (L - s) / min(30, L), 0, 1)
            w['h'] = w['h'] + a0 * fa + a1 * fb


# ---------------------------------------------------------------- simplify for output
def rdp(P, eps):
    keep = np.zeros(len(P), bool); keep[0] = keep[-1] = True
    stack = [(0, len(P) - 1)]
    while stack:
        i, j = stack.pop()
        if j <= i + 1:
            continue
        a, b = P[i], P[j]
        ab = b - a; L = np.linalg.norm(ab[:2]) + 1e-9
        seg = P[i + 1:j]
        t = np.clip(((seg[:, :2] - a[:2]) @ ab[:2]) / L ** 2, 0, 1)
        proj = a + t[:, None] * ab
        d = np.linalg.norm(seg[:, :2] - proj[:, :2], axis=1) + 0.5 * np.abs(seg[:, 2] - proj[:, 2])
        k = int(np.argmax(d))
        if d[k] > eps or (j - i) > 18:
            m = i + 1 + k if d[k] > eps else (i + j) // 2
            keep[m] = True; stack += [(i, m), (m, j)]
    return keep


kind_code = {'': 0, 'main': 0, 'branch': 0, 'siding': 1, 'yard': 2, 'spur': 3, 'crossover': 4}
tracks = []
for w in ways:
    P = np.column_stack([w['D'], w['h']])
    keep = rdp(P, 0.025)
    Q = P[keep]
    t = w['tags']
    tracks.append({
        'id': w['id'],
        'ref': t.get('railway:track_ref', ''),
        'k': kind_code.get(t.get('service', t.get('usage', '')), 0),
        'e': 1 if t.get('electrified', 'no') != 'no' else 0,
        'b': 1 if w['bridge'] else 0,
        'n0': w['nodes'][0], 'n1': w['nodes'][-1],
        'P': Q,
    })
    w['Q'] = Q
total_len = sum(w['s'][-1] for w in ways)
print('track length %.1f km, output vertices %d' % (total_len / 1000, sum(len(t['P']) for t in tracks)))

lines = {w['id']: LineString(w['D']) for w in ways}
all_tracks = unary_union([LineString(w['D']) for w in ways])


def bed_at(x, z):
    """Track bed level of the nearest track (m)."""
    best, by = 1e9, None
    p = Point(x, z)
    for w in ways:
        L = lines[w['id']]
        d = L.distance(p)
        if d < best:
            best = d; s = L.project(p); by = float(np.interp(s, w['s'], w['h']))
    return by, best


# ---------------------------------------------------------------- switches & buffer stops
switches = []
for nid, dg in deg.items():
    if dg >= 3 and nid > 0:
        x, z = node_pos[nid]
        # heading of the track through the node
        best = None
        for w in ways:
            if nid in w['nodes']:
                k = w['nodes'].index(nid)
                a = w['pts'][max(0, k - 1)]; b = w['pts'][min(len(w['pts']) - 1, k + 1)]
                best = math.atan2(b[0] - a[0], -(b[1] - a[1]))
                break
        y, _ = bed_at(x, z)
        switches.append([round(x, 2), round(z, 2), round(y, 2), round(best, 3)])
buffers = []
for w in ways:
    for k in (0, -1):
        nid = w['nodes'][k]
        if nid < 0 or deg.get(nid, 0) != 1:
            continue
        tg = node_tags.get(nid, {})
        if tg.get('railway') not in ('buffer_stop', None) and tg.get('railway') != 'derail':
            pass
        D = w['D']
        a, b = (D[1], D[0]) if k == 0 else (D[-2], D[-1])
        hd = math.atan2(b[0] - a[0], -(b[1] - a[1]))
        buffers.append([round(float(b[0]), 2), round(float(b[1]), 2), round(float(w['h'][k]), 2), round(hd, 3)])
print('switches', len(switches), 'buffer stops', len(buffers))

# ---------------------------------------------------------------- signals (Swiss type N: black screen heads)
signals = []
for w in ways:
    for k, nid in enumerate(w['nodes']):
        tg = node_tags.get(nid, {})
        if tg.get('railway') != 'signal':
            continue
        L = LineString(w['D'])
        x, z = node_pos[nid]
        sp = L.project(Point(x, z))
        a = np.array(L.interpolate(max(0, sp - 2)).coords[0]); b = np.array(L.interpolate(min(L.length, sp + 2)).coords[0])
        tv = (b - a) / (np.linalg.norm(b - a) + 1e-9)
        sg = -1 if tg.get('railway:signal:direction') == 'backward' else 1
        dv = tv * sg
        left = np.array([dv[1], -dv[0]])
        pos = tg.get('railway:signal:position', 'right')
        y = float(np.interp(sp, w['s'], w['h']))
        face = math.atan2(-dv[0], dv[1])           # heading the screen faces (towards approaching trains)
        if pos == 'bridge':
            signals.append([round(x, 2), round(z, 2), round(y, 2), round(face, 3), 1, round(float(np.arctan2(dv[0], -dv[1])), 3)])
        else:
            o = left * (2.4 if pos == 'left' else -2.4)
            signals.append([round(x + o[0], 2), round(z + o[1], 2), round(y, 2), round(face, 3), 0, 0])
print('signals', len(signals))

# ---------------------------------------------------------------- platforms
# Island platforms between adjacent station tracks (gap 9.5..16 m), the side platform north of track 1
# (along the station building) and the short platform of track 9; extents clipped per platform by hand
# from the orthophoto (OSM has no platform areas at the Gare).
STATION = {'1', '2', '3', '4', '5', '6', '7', '8', '9'}
by_ref = {}
for w in ways:
    r = w['tags'].get('railway:track_ref', '')
    if r in STATION:
        by_ref.setdefault(r, []).append(w)


def ref_line(r, more=()):
    ls = [LineString(w['D']) for w in by_ref.get(r, []) + [w for w in ways if w['id'] in more]]
    from shapely.ops import linemerge
    m = linemerge(unary_union(ls))
    if m.geom_type == 'MultiLineString':
        m = max(m.geoms, key=lambda g: g.length)
    return m


def heading_west_to_east(L):
    c = list(L.coords)
    return L if c[0][0] < c[-1][0] else LineString(c[::-1])


PLATFORM_DEFS = json.load(open(os.path.join(HERE, 'platforms.json')))
CONCRETE = set(json.load(open(os.path.join(HERE, 'sleepers.json')))['concrete'])      # (w30) tracks on pale sleepers
platforms = []
for pd in PLATFORM_DEFS['platforms']:
    A = heading_west_to_east(ref_line(pd['a'], pd.get('more', ())))
    B = heading_west_to_east(ref_line(pd['b'], pd.get('more', ()))) if pd.get('b') else None
    x0, x1 = pd['x0'], pd['x1']
    left, right = [], []
    xs = np.arange(x0, x1 + 0.01, 3.0)
    if xs[-1] < x1:
        xs = np.append(xs, x1)
    for x in xs:
        cut = LineString([(x, -3000), (x, 3000)])
        ia = A.intersection(cut)
        if ia.is_empty:
            continue
        pa = np.array([ia.x, ia.y]) if ia.geom_type == 'Point' else np.array(ia.geoms[0].coords[0])
        sa = A.project(Point(pa))
        q = np.array(A.interpolate(min(A.length, sa + 1)).coords[0]) - np.array(A.interpolate(max(0, sa - 1)).coords[0])
        q /= np.linalg.norm(q)
        nrm = np.array([-q[1], q[0]])     # left of the west->east direction (north side)
        side = pd.get('side', 1)          # +1: platform on the north (left) side of track a
        ya, _ = bed_at(*pa)
        if B is not None:
            ib = B.intersection(cut)
            if ib.is_empty:
                continue
            pb = np.array([ib.x, ib.y]) if ib.geom_type == 'Point' else np.array(ib.geoms[0].coords[0])
            yb, _ = bed_at(*pb)
            gap = np.dot(pb - pa, nrm)
            if not (pd.get('gmin', 8.5) <= abs(gap) <= pd.get('gmax', 16.5)):
                continue
            s = np.sign(gap)
            e1 = pa + nrm * s * (EDGE + float(np.interp(x, *zip(*pd.get('in', [(0, 0)])))))
            e2 = pb - nrm * s * EDGE
            left.append((*e1, ya)); right.append((*e2, yb))
        else:
            e1 = pa + nrm * side * EDGE
            e2 = pa + nrm * side * (EDGE + float(np.interp(x, *zip(*pd['w']))))
            left.append((*e1, ya)); right.append((*e2, ya))
    if len(left) < 2:
        print('platform failed', pd); continue
    platforms.append({'name': pd['name'], 'L': left, 'R': right, 'edges': pd.get('edges', 'both' if B is not None else 'L'), 'house': pd.get('house'), 'open': openings(pd['name'])})
    if pd.get('top'):                      # surveyed
        platforms[-1]['T'] = np.interp([p[0] for p in left], *zip(*pd['top']))
print('platforms', len(platforms))
plat_polys = [Polygon([p[:2] for p in pl['L']] + [p[:2] for p in pl['R'][::-1]]).buffer(0) for pl in platforms]

# ---------------------------------------------------------------- canopies (drawn by the buildings layer) — no masts under them
roofs = []
for e in els:
    t = e.get('tags', {})
    if e['type'] == 'way' and t.get('building') == 'roof' and len(e.get('geometry', [])) >= 4:
        pg = Polygon([loc(p) for p in e['geometry']])
        if pg.is_valid and pg.area > 150 and pg.distance(all_tracks) < 5:
            roofs.append(pg)
canopy = unary_union(roofs).buffer(2.0) if roofs else Polygon()

# ---------------------------------------------------------------- road bridges over the tracks (roads layer data)
# Masts, portals and wire supports stand clear of road/foot bridge decks; wires pass under them (reduced system
# height where the deck is low, as on the real line under Avenue Juste-Olivier, Pont de Chauderon ...).
DECK_PAD = 0.8            # mast/portal clearance around a deck footprint (m)
SYS_LO = 0.15             # messenger above contact wire at a low-clearance (bridge) support
DECK_HEAD_FOOT = 2.6      # no catenary steel this far above a footbridge deck (railing, people)
DECK_HEAD_ROAD = 4.6      # ... above a road deck (vehicles)
road_decks = []
try:
    _rb = json.load(open(os.path.join(ROOT, 'public/data/roads/bridges.json')))
except FileNotFoundError:
    _rb = {'structures': []}
for st in _rb.get('structures', []):
    S_ = np.array(st['stations'], float).reshape(-1, 5)
    if len(S_) < 2:
        continue
    ch = LineString(S_[:, :2])
    if ch.distance(all_tracks) > 15:
        continue
    hw = float(np.max(np.abs(S_[:, 3:5])))
    ds = np.r_[0.0, np.cumsum(np.hypot(*np.diff(S_[:, :2], axis=0).T))]
    road_decks.append({'name': st.get('name') or st['id'], 'ch': ch, 'ds': ds, 'y': S_[:, 2],
                       'thick': float(st.get('thick', 1.0)), 'foot': Polygon(ch.buffer(hw, cap_style=2)),
                       # clear space above the deck: railings and walkers on a footbridge, vehicles on a road
                       'head': DECK_HEAD_FOOT if st.get('style') == 'foot' else DECK_HEAD_ROAD,
                       'env': ch.buffer(hw + DECK_PAD, cap_style=2)})


def deck_levels(pt, env='env'):
    """[(underside, top, deck)] of the road decks over the point (m)."""
    out = []
    for d in road_decks:
        if d[env].contains(pt):
            y = float(np.interp(d['ch'].project(pt), d['ds'], d['y']))
            out.append((y - d['thick'], y, d))
    return out


def deck_clash(pt, y0, y1, env='env'):
    """True when a deck (from its underside up to its headroom) over pt overlaps the height range [y0, y1]."""
    return any(u < y1 and t + d['head'] > y0 for u, t, d in deck_levels(pt, env))


def deck_over_line(ln, y0, y1):
    for d in road_decks:
        if d['env'].intersects(ln):
            x = d['env'].intersection(ln)
            for t in np.linspace(0, 1, 7):
                pt = x.interpolate(t, normalized=True) if x.geom_type == 'LineString' else x.representative_point()
                if deck_clash(pt, y0, y1):
                    return True
    return False


deck_moved = {'support': 0, 'mast': 0, 'portal': 0, 'portalNear': 0}
PORTAL_STANDOFF = 12.0    # portal girder at least this far (plan) from a deck it reaches above


def portal_near_deck(girder, ytop):
    (gx0, gz0), (gx1, gz1) = girder.coords[0], girder.coords[-1]
    gu = np.array([gx1 - gx0, gz1 - gz0]); gu /= np.linalg.norm(gu) + 1e-9
    for d in road_decks:
        if d['foot'].distance(girder) < PORTAL_STANDOFF:
            # only a girder running alongside the deck (within 30 deg) reads as part of it
            k = d['ch'].project(girder.centroid)
            a_, b_ = d['ch'].interpolate(max(0.0, k - 2)), d['ch'].interpolate(min(d['ch'].length, k + 2))
            du = np.array([b_.x - a_.x, b_.y - a_.y]); du /= np.linalg.norm(du) + 1e-9
            if abs(float(gu @ du)) < math.cos(math.radians(30)):
                continue
            near = d['ch'].interpolate(k)
            yd = float(np.interp(d['ch'].project(near), d['ds'], d['y']))
            if ytop > yd - d['thick'] - 1.0:
                return True
    return False


def support_clash(g, yr):
    """Wire support (cantilever / hanger hardware) at track point g, rail top yr, under or in a deck."""
    return bool(road_decks) and deck_clash(Point(g), yr + CW_H - 0.3, yr + CW_H + SYS_H + 1.0)


def arm_clash(c, g, s2, w2):
    """Cantilever arm from mast c to track point g runs through a deck."""
    if not road_decks:
        return False
    yr = float(np.interp(s2, w2['s'], w2['h'])) + RAIL_TOP
    return deck_over_line(LineString([c, g]), yr + CW_H - 0.3, yr + CW_H + SYS_H + 1.0)

# ---------------------------------------------------------------- catenary
elec = [w for w in ways if w['tags'].get('electrified', 'no') != 'no']
elec_lines = [(w, LineString(w['D'])) for w in elec]
supports = {w['id']: [] for w in elec}     # per track: arc positions (m) of wire supports
masts = []        # [x, z, y, heading(rad, the side it faces), height]
portals = []      # [xa, za, ya, xb, zb, yb, beamHeightAboveRail(abs y)]
cants = []        # cantilevers: [xMast, zMast, yRail, xTrack, zTrack, yRailTrack] (arm from mast to wire)
occupied = []


def add_mast(c, yc, yr, hd):
    """New single mast at c, or an existing one within 2 m (it then carries a second cantilever)."""
    top = yr + RAIL_TOP + CW_H + SYS_H + 0.7
    for m in masts:
        if math.hypot(m[0] - c[0], m[1] - c[1]) < 2.0:
            m[4] = round(max(m[2] + m[4], top) - m[2], 2)
            return np.array(m[:2])
    masts.append([round(c[0], 2), round(c[1], 2), round(min(yc, yr), 2), round(hd, 3), round(top - min(yc, yr), 2)])
    return c


# (w19) the streets, service ways and paths on the ground: no mast stands in one
way_lines, way_half = [], []
for rw in json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']:
    if not (rw['bridge'] or rw['tunnel'] or rw.get('area') or rw.get('indoor')) and len(rw['pts']) >= 4:
        way_lines.append(LineString(np.array(rw['pts'], float).reshape(-1, 2)))
        e = rw.get('e') or []      # surveyed: cm to its two kerbs, every few metres
        way_half.append(max([rw['width'] / 2, *(v / 100 for k in (1, 2) for v in e[k::5])]))
way_tree = STRtree(way_lines)


def in_way(pt, room=0.35):
    return any(way_lines[i].distance(pt) < way_half[i] + room for i in way_tree.query(pt.buffer(12)))


def clear_spot(p):
    pt = Point(p)
    if all_tracks.distance(pt) < 2.9:
        return False
    if in_way(pt):
        return False
    if road_decks and deck_levels(pt):
        yb = bed_at(*p)[0]
        if deck_clash(pt, yb - 1.0, yb + RAIL_TOP + CW_H + SYS_H + 1.5):
            deck_moved['mast'] += 1
            return False
    # on a platform only along its middle (masts stand on the island platforms at Lausanne)
    for pp in plat_polys:
        if pp.buffer(0.3).contains(pt) and pp.exterior.distance(pt) < 2.2:
            return False
    return True


order = sorted(elec, key=lambda w: (w['tags'].get('usage') != 'main', -w['s'][-1]))
for w in order:
    L = LineString(w['D'])
    have = supports[w['id']]
    s = 10.0
    while s < w['s'][-1] - 5:
        if any(abs(s - h) < SPAN * 0.6 for h in have):
            s += 6.0; continue
        p = np.array(L.interpolate(s).coords[0])
        if canopy.contains(Point(p)):
            s += 6.0; continue
        if support_clash(p, float(np.interp(s, w['s'], w['h'])) + RAIL_TOP):
            deck_moved['support'] += 1
            s += 6.0; continue
        q = np.array(L.interpolate(min(L.length, s + 2)).coords[0]) - np.array(L.interpolate(max(0, s - 2)).coords[0])
        q /= np.linalg.norm(q); n = np.array([-q[1], q[0]])
        cut = LineString([p - n * 90, p + n * 90])
        hits = []
        for w2, L2 in elec_lines:
            x = L2.intersection(cut)
            if x.is_empty:
                continue
            pts = [x] if x.geom_type == 'Point' else [g for g in getattr(x, 'geoms', []) if g.geom_type == 'Point']
            for g in pts:
                off = float(np.dot(np.array([g.x, g.y]) - p, n))
                s2 = L2.project(g)
                hits.append((off, w2, s2, (g.x, g.y)))
        hits.sort(key=lambda h: h[0])
        # contiguous group around offset 0 (gaps <= 16 m: tracks and platforms)
        i0 = min(range(len(hits)), key=lambda i: abs(hits[i][0]))
        lo = hi = i0
        while lo > 0 and hits[lo][0] - hits[lo - 1][0] < 16: lo -= 1
        while hi < len(hits) - 1 and hits[hi + 1][0] - hits[hi][0] < 16: hi += 1
        grp = [h for h in hits[lo:hi + 1] if not any(abs(h[2] - o) < SPAN * 0.5 for o in supports[h[1]['id']]) or h[1] is w]
        grp = hits[lo:hi + 1]
        y0 = float(np.interp(s, w['s'], w['h'])) + RAIL_TOP
        # mast positions: 3.2 m outside the outer tracks, pushed out to a clear spot
        def find(off0, dirn):
            for k in range(0, 8):
                o = off0 + dirn * (3.2 + 0.5 * k)
                c = p + n * o
                if clear_spot(c) and not canopy.contains(Point(c)):
                    return c
            return None
        ca = find(grp[0][0], -1)
        cb = find(grp[-1][0], +1)
        ytop = None
        if len(grp) >= 3 and ca is not None and cb is not None:
            ytop = max(h[1]['h'][min(len(h[1]['h']) - 1, int(h[2]))] for h in grp) + RAIL_TOP + CW_H + SYS_H + 1.0
            if road_decks and (deck_over_line(LineString([ca, cb]), ytop - 2.5, ytop + 0.8)
                               or any(support_clash(h[3], float(np.interp(h[2], h[1]['s'], h[1]['h'])) + RAIL_TOP) for h in grp)):
                deck_moved['portal'] += 1
                ytop = None
            elif road_decks and portal_near_deck(LineString([ca, cb]), ytop):
                # a lattice portal alongside a bridge reads as running through it: single masts there instead
                deck_moved['portalNear'] += 1
                ytop = None
        if ytop is not None:
            ya = bed_at(*ca)[0] if True else y0
            yb = bed_at(*cb)[0]
            portals.append([round(ca[0], 2), round(ca[1], 2), round(ya, 2), round(cb[0], 2), round(cb[1], 2), round(yb, 2), round(ytop, 2)])
            for off, w2, s2, gp in grp:
                supports[w2['id']].append(s2)
        else:
            # single masts: one per track, on the free side
            for off, w2, s2, gp in grp:
                if any(abs(s2 - o) < SPAN * 0.5 for o in supports[w2['id']]):
                    continue
                L2 = LineString(w2['D'])
                g2 = np.array(gp)
                if support_clash(g2, float(np.interp(s2, w2['s'], w2['h'])) + RAIL_TOP):
                    deck_moved['support'] += 1
                    continue
                q2 = np.array(L2.interpolate(min(L2.length, s2 + 2)).coords[0]) - np.array(L2.interpolate(max(0, s2 - 2)).coords[0])
                q2 /= np.linalg.norm(q2); n2 = np.array([-q2[1], q2[0]])
                c = None
                for sd in (1, -1) if off >= 0 else (-1, 1):
                    for k in range(0, 4):
                        cc = g2 + n2 * sd * (3.0 + 0.4 * k)
                        if clear_spot(cc) and not canopy.contains(Point(cc)) and not arm_clash(cc, g2, s2, w2):
                            c = cc; break
                    if c is not None:
                        break
                if c is None:
                    continue
                yr = float(np.interp(s2, w2['s'], w2['h']))
                yc = bed_at(*c)[0]
                hd = math.atan2(g2[0] - c[0], -(g2[1] - c[1]))
                c = add_mast(c, yc, yr, hd)
                cants.append([round(c[0], 2), round(c[1], 2), round(g2[0], 2), round(g2[1], 2), round(yr + RAIL_TOP, 2)])
                supports[w2['id']].append(s2)
        have = supports[w['id']]
        s += SPAN if any(abs(s - h) < 1 for h in have) else 6.0

# portal cantilevers: one hanger per track under the beam
port_hangers = []

# wires: per electrified track, supports sorted; under canopies supports every SPAN (hung from the roof)
wires = []
for w in elec:
    S = sorted(set(round(v, 1) for v in supports[w['id']]))
    L = w['s'][-1]
    pts = [0.0] + S + [L]
    full = []
    for a, b in zip(pts[:-1], pts[1:]):
        n = max(1, int(math.ceil((b - a) / SPAN)))
        full += list(np.linspace(a, b, n + 1)[:-1])
    full.append(L)
    full = sorted(set(round(v, 1) for v in full))
    sup = []
    for k, s in enumerate(full):
        x = float(np.interp(s, w['s'], w['D'][:, 0])); z = float(np.interp(s, w['s'], w['D'][:, 1]))
        y = float(np.interp(s, w['s'], w['h'])) + RAIL_TOP
        sup.append([round(x, 2), round(z, 2), round(y, 2), 1 if s in S else 0])
    wires.append({'id': w['id'], 'sup': sup, 'w': w})

# Every wire run must hang from something: supports in the open that only interpolate a long gap get a mast;
# a run that ends (dead end / tunnel portal / track no longer electrified) ends at an anchor mast with tension
# weights (flag 2), or is trimmed back to its last mast. Ends at the core edge (synthetic nodes) or where another
# electrified track continues stay as they are (the wire carries on there).
elec_nodes = {}
for w in elec:
    for nd in w['nodes']:
        elec_nodes[nd] = elec_nodes.get(nd, 0) + 1


def place_single(w2, s2, prefer=None):
    L2 = LineString(w2['D'])
    g2 = np.array(L2.interpolate(s2).coords[0])
    q2 = np.array(L2.interpolate(min(L2.length, s2 + 2)).coords[0]) - np.array(L2.interpolate(max(0, s2 - 2)).coords[0])
    q2 /= np.linalg.norm(q2) + 1e-9; n2 = np.array([-q2[1], q2[0]])
    if support_clash(g2, float(np.interp(s2, w2['s'], w2['h'])) + RAIL_TOP):
        deck_moved['support'] += 1
        return None
    for sd in ((1, -1) if (prefer or 1) > 0 else (-1, 1)):
        for k in range(0, 5):
            cc = g2 + n2 * sd * (3.0 + 0.4 * k)
            if clear_spot(cc) and not canopy.contains(Point(cc)) and not arm_clash(cc, g2, s2, w2):
                yr = float(np.interp(s2, w2['s'], w2['h']))
                yc = bed_at(*cc)[0]
                hd = math.atan2(g2[0] - cc[0], -(g2[1] - cc[1]))
                cc = add_mast(cc, yc, yr, hd)
                cants.append([round(cc[0], 2), round(cc[1], 2), round(g2[0], 2), round(g2[1], 2), round(yr + RAIL_TOP, 2)])
                return cc
    return None


anchors = []      # [xMast, zMast, yRailTop, xWireEnd, zWireEnd]
n_fill = n_anchor = n_trim = 0
for wr in wires:
    w, sup = wr['w'], wr['sup']
    S = [None] * len(sup)
    # arc position of each support
    Lw = LineString(w['D'])
    for k, sp in enumerate(sup):
        S[k] = Lw.project(Point(sp[0], sp[1]))
    # interior floating supports in the open
    for k in range(1, len(sup) - 1):
        if sup[k][3] == 0 and not canopy.contains(Point(sup[k][0], sup[k][1])):
            if place_single(w, S[k]) is not None:
                sup[k][3] = 1; n_fill += 1
    # ends
    for end in (0, -1):
        nd = w['nodes'][end]
        if nd < 0 or elec_nodes.get(nd, 0) > 1 or sup[end][3]:
            continue
        if canopy.contains(Point(sup[end][0], sup[end][1])):
            continue
        # anchor a little before the end of the track (buffer stop / portal)
        s_end = S[end]
        s_a = max(0.0, s_end - 4.0) if end == -1 else min(Lw.length, s_end + 4.0)
        c = place_single(w, s_a)
        if c is not None:
            x = float(np.interp(s_a, w['s'], w['D'][:, 0])); z = float(np.interp(s_a, w['s'], w['D'][:, 1]))
            y = float(np.interp(s_a, w['s'], w['h'])) + RAIL_TOP
            sup[end] = [round(x, 2), round(z, 2), round(y, 2), 2]
            anchors.append([round(c[0], 2), round(c[1], 2), round(y, 2), round(x, 2), round(z, 2)])
            n_anchor += 1
        else:
            # trim back to the last real support (which becomes the anchor point)
            ks = [k for k in range(len(sup)) if sup[k][3]]
            if not ks:
                sup[:] = []; n_trim += 1; continue
            if end == -1:
                del sup[ks[-1] + 1:]; sup[-1][3] = 2
            else:
                del sup[:ks[0]]; sup[0][3] = 2
            n_trim += 1
wires = [wr for wr in wires if len(wr['sup']) >= 2]

# wires under road decks: where the messenger (rail + CW + SYS at supports, sagging to + 0.45) would touch a deck,
# the span gets two bridge supports at the deck edges (flag 3) with a reduced system height in between.
deck_low = {}
n_lo = 0
# floating supports (wire continues on another track) under or right next to a deck become bridge supports
for wr in wires:
    for sp in wr['sup']:
        if sp[3] != 0:
            continue
        pt = Point(sp[0], sp[1])
        for d in road_decks:
            if d['foot'].distance(pt) < 4.5:
                u = float(np.interp(d['ch'].project(pt), d['ds'], d['y'])) - d['thick']
                if sp[2] + 2.0 < u < sp[2] + CW_H + SYS_H + 0.3:
                    sp[3] = 3; n_lo += 1
                    break
for wr in wires:
    sup = wr['sup']
    out = [sup[0]]
    for a_, b_ in zip(sup[:-1], sup[1:]):
        A, B = np.array(a_[:2]), np.array(b_[:2])
        Ls = float(np.hypot(*(B - A)))
        n_ = max(2, int(Ls / 0.5))
        sa = SYS_LO if a_[3] == 3 else SYS_H
        sb = SYS_LO if b_[3] == 3 else SYS_H
        inside = []
        for i_ in range(n_ + 1):
            t = i_ / n_
            pt = Point(*(A + (B - A) * t))
            yr = a_[2] + (b_[2] - a_[2]) * t
            ym = yr + CW_H + sa + (sb - sa) * t - max(0.0, min(sa, sb) - 0.45) * 4 * t * (1 - t)
            lv = deck_levels(pt, 'foot') if road_decks else []
            hit = [(u, d) for u, tp, d in lv if yr + 2.0 < u < ym + 0.3]
            if hit:
                u, d = min(hit, key=lambda h: h[0])
                inside.append(t)
                k_ = d['name']
                deck_low[k_] = min(deck_low.get(k_, 99.0), round(u - (yr + CW_H), 2))
        if inside and Ls > 4:
            t0 = max(0.0, min(inside) - 2.0 / Ls); t1 = min(1.0, max(inside) + 2.0 / Ls)
            for t in (t0, t1):
                if 0.04 < t < 0.96:
                    q = [round(a_[j] + (b_[j] - a_[j]) * t, 2) for j in range(3)] + [3]
                    out.append(q); n_lo += 1
                elif t <= 0.04 and a_[3] == 0:
                    a_[3] = 3; n_lo += 1
                elif t >= 0.96 and b_[3] == 0:
                    b_[3] = 3; n_lo += 1
        out.append(b_)
    wr['sup'] = out
# wires joining at a node share the support height
lo_pts = {(round(sp[0], 1), round(sp[1], 1)) for wr in wires for sp in wr['sup'] if sp[3] == 3}
for wr in wires:
    for sp in wr['sup']:
        if sp[3] == 0 and (round(sp[0], 1), round(sp[1], 1)) in lo_pts:
            sp[3] = 3
print('wire clearance under road decks (deck underside - contact wire, m):', deck_low)
print('deck clashes avoided:', deck_moved, 'bridge supports', n_lo)
print('portals', len(portals), 'masts', len(masts), 'wires', len(wires), 'filled', n_fill, 'anchors', n_anchor, 'trimmed', n_trim)

# ---------------------------------------------------------------- rail bridges (decks + parapets)
bridges = []
for w in ways:
    up = (w['h'] - w['h0']) > 0.8
    if w['bridge']:
        up[:] = True
    if not up.any():
        continue
    # merge short gaps, extend 2 m each side
    idx = np.where(up)[0]
    runs = []
    a = b = idx[0]
    for i in idx[1:]:
        if i - b <= 3:
            b = i
        else:
            runs.append((a, b)); a = b = i
    runs.append((a, b))
    for a, b in runs:
        a = max(0, a - 2); b = min(len(w['h']) - 1, b + 2)
        if b - a < 3:
            continue
        if ouchy.OPENING.buffer(4).contains(LineString([w['D'][k] for k in range(a, b + 1)]).centroid):   # w19: the edges of that deck: src/world/underpass
            continue
        sl = slice(a, b + 1, 2)
        pts = [[round(float(x), 2), round(float(z), 2), round(float(y), 2)] for (x, z), y in zip(w['D'][sl], w['h'][sl])]
        if (b - a) % 2:
            pts.append([round(float(w['D'][b][0]), 2), round(float(w['D'][b][1]), 2), round(float(w['h'][b]), 2)])
        bridges.append(pts)
print('bridge decks', len(bridges))

# ---------------------------------------------------------------- train routes through the station
# Directed graph over dense way geometry: node -> list of (way, dir). Path search with a no-reversal rule.
adj = {}
for wi, w in enumerate(ways):
    adj.setdefault(w['nodes'][0], []).append((wi, 1))
    adj.setdefault(w['nodes'][-1], []).append((wi, -1))
# interior nodes of ways are junctions too
for wi, w in enumerate(ways):
    for k, nid in enumerate(w['nodes'][1:-1], 1):
        if deg.get(nid, 0) >= 3:
            adj.setdefault(nid, [])


def way_dir_at(w, end):
    D = w['D']
    v = (D[1] - D[0]) if end == 0 else (D[-1] - D[-2])
    return v / (np.linalg.norm(v) + 1e-9)


# split ways at interior junction nodes so that the graph is edge-based
segs = []
for w in ways:
    cuts = [0] + [k for k, nid in enumerate(w['nodes'][1:-1], 1) if deg.get(nid, 0) >= 3] + [len(w['nodes']) - 1]
    for a, b in zip(cuts[:-1], cuts[1:]):
        pa = np.array(w['pts'][a]); pb = np.array(w['pts'][b])
        L = LineString(w['D'])
        sa = L.project(Point(pa)); sb = L.project(Point(pb))
        if sb - sa < 0.5:
            continue
        m = (w['s'] >= sa - 1e-6) & (w['s'] <= sb + 1e-6)
        D = w['D'][m]; H = w['h'][m]
        if len(D) < 2:
            D = np.array([pa, pb]); H = np.array([np.interp(sa, w['s'], w['h']), np.interp(sb, w['s'], w['h'])])
        segs.append({'way': w, 'a': w['nodes'][a], 'b': w['nodes'][b], 'D': D, 'H': H, 'len': sb - sa,
                     'ref': w['tags'].get('railway:track_ref', ''), 'kind': w['tags'].get('service', 'main')})
nadj = {}
for si, sg in enumerate(segs):
    nadj.setdefault(sg['a'], []).append((si, 1))
    nadj.setdefault(sg['b'], []).append((si, -1))


def seg_dir(si, d, at_start):
    D = segs[si]['D']
    if d == -1:
        D = D[::-1]
    v = (D[min(3, len(D) - 1)] - D[0]) if at_start else (D[-1] - D[max(0, len(D) - 4)])
    return v / (np.linalg.norm(v) + 1e-9)


import heapq


def route(start_nodes, goal_nodes, via_ref, penalty_yard=3.0):
    """Shortest path (no reversal at junctions) from an edge node to another passing a platform track."""
    best = None
    for sn in start_nodes:
        # state: (seg, dir, passed_via)
        pq = []
        for si, d in nadj.get(sn, []):
            heapq.heappush(pq, (segs[si]['len'], si, d, segs[si]['ref'] == via_ref, [(si, d)]))
        seen = set()
        while pq:
            cost, si, d, via, path = heapq.heappop(pq)
            key = (si, d, via)
            if key in seen:
                continue
            seen.add(key)
            end = segs[si]['b'] if d == 1 else segs[si]['a']
            if end in goal_nodes and via:
                if best is None or cost < best[0]:
                    best = (cost, path)
                break
            vin = seg_dir(si, d, False)
            for sj, dj in nadj.get(end, []):
                if sj == si:
                    continue
                vout = seg_dir(sj, dj, True)
                if np.dot(vin, vout) < 0.94:
                    continue
                sg = segs[sj]
                c = sg['len'] * (penalty_yard if sg['kind'] in ('yard', 'siding', 'spur') else 1.0)
                heapq.heappush(pq, (cost + c, sj, dj, via or sg['ref'] == via_ref, path + [(sj, dj)]))
    return best


def path_poly(path):
    P = []
    for si, d in path:
        D = np.column_stack([segs[si]['D'], segs[si]['H']])
        if d == -1:
            D = D[::-1]
        P.extend(D if not P else D[1:])
    return np.array(P)


edge_nodes = {}
for w in ways:
    for k in (0, -1):
        nid = w['nodes'][k]
        if nid < 0:
            x, z = node_pos[nid]
            side = 'W' if x < -1000 else ('E_N' if z < 100 else 'E_S') if x > 1000 else None
            if side and w['tags'].get('usage') == 'main':
                edge_nodes.setdefault(side, set()).add(nid)
print('edges', {k: len(v) for k, v in edge_nodes.items()})

routes = []
for ref in ['1', '3', '4', '5', '6', '7', '8', '9']:
    for east in ('E_N', 'E_S'):
        r = route(edge_nodes['W'], edge_nodes[east], ref)
        if r is None:
            print('no route', ref, east); continue
        P = path_poly(r[1])
        # resample at 4 m and find the platform stop (middle of the platform track's run)
        Ls = LineString(P[:, :2])
        n = int(Ls.length / 4) + 1
        ss = np.linspace(0, Ls.length, n)
        seg = np.hypot(*np.diff(P[:, :2], axis=0).T); sc = np.concatenate([[0], np.cumsum(seg)])
        RP = np.column_stack([np.interp(ss, sc, P[:, 0]), np.interp(ss, sc, P[:, 1]), np.interp(ss, sc, P[:, 2]) + RAIL_TOP])
        # platform centre: projection of the platform polygon centroid nearest this ref
        best = None
        for pl, pg in zip(platforms, plat_polys):
            d = pg.distance(LineString(RP[:, :2]))
            if best is None or d < best[0]:
                best = (d, pg)
        mid = Ls.project(best[1].centroid) if best and best[0] < 4 else Ls.length / 2
        routes.append({'ref': ref, 'east': east, 'stop': round(mid, 1), 'len': round(Ls.length, 1), 'P': RP})
        print('route', ref, east, 'len %.0f stop %.0f' % (Ls.length, mid))

# ---------------------------------------------------------------- stabled trains in the east sidings
stabled = []
for w in ways:
    if w['tags'].get('service') == 'yard' and w['s'][-1] > 120 and w['D'][:, 0].mean() > 300 and w['tags'].get('electrified', 'no') != 'no':
        stabled.append(w)

# ---------------------------------------------------------------- fences / colliders
field = unary_union([LineString(w['D']).buffer(3.3, cap_style=2) for w in ways] + [pg.buffer(0.3) for pg in plat_polys])
field = field.buffer(0.5).buffer(-0.5)
fences = []
fence_vis = []
# (w30) Where the real fence is drawn by a model, no wire mesh: Plateforme 10, from the art museum's corner round the two sidings and along the mudac (src/world/hero-palud/arcades-plan.js RAILSIDE).
FENCED = [Polygon([(-744.5 + a * 0.94552 - b * 0.32557, -437.5 + a * 0.32557 + b * 0.94552) for a, b in ((-146.5, -13.6), (0.6, -13.6), (0.6, 0.7), (-146.5, 0.7))])]
# Where a street or path (roads layer data, tunnels excluded) crosses the fence line, leave a gap: there
# are no level crossings on the SBB tracks inside the core, so such crossings are streets passing under a
# rail bridge or paths clipping the 3.3 m buffer beside the tracks.
road_doc = json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))
road_lines = []
for rw in road_doc['ways']:
    if rw.get('tunnel'):
        continue      # tunnels pass below the fence extent (bridges are kept: their ramps land at grade)
    pts = rw['pts']
    if len(pts) >= 4:
        road_lines.append((LineString(list(zip(pts[0::2], pts[1::2]))), float(rw.get('width') or 3.0)))
road_tree = STRtree([g for g, _ in road_lines])
bridge_lines = [LineString([(p[0], p[1]) for p in b]) for b in bridges if len(b) >= 2]
n_gaps = n_bridge_skip = 0
polys = list(field.geoms) if field.geom_type == 'MultiPolygon' else [field]
pieces = []
# (w29) A platform along the station ("house"): its walls close that side, one walks and rides out of the halls onto it, so the outline has no fence there. Everywhere else the
# platform's own edge, EDGE_IN behind it, keeps one off the tracks where it is not the outline itself (before, one met an invisible fence in two of the four doors of the halls, and
# rode through the others onto the tracks).
EDGE_IN = 0.4
outline = unary_union([LineString(pg.exterior.coords) for pg in polys])
building = []
for pl in platforms:
    if pl['house']:
        L, R = np.array(pl['L'])[:, :2], np.array(pl['R'])[:, :2]
        k = (R[:, 0] > pl['house'][0]) & (R[:, 0] < pl['house'][1])
        building.append(LineString(R[k]).buffer(1.2, cap_style=2))
        own = np.vstack([L + (R - L) / np.linalg.norm(R - L, axis=1)[:, None] * EDGE_IN, R[::-1]])
        own = LineString(np.vstack([own, own[:1]])).difference(unary_union([outline.buffer(0.45), *building]))
        pieces += [np.array(l.simplify(0.1).coords) for l in getattr(own, 'geoms', [own]) if l.length > 0.05]
    elif pl['open']:                                             # (w30) an island one reaches by its own stairs: both of its edges and both ends
        L, R = np.array(pl['L'])[:, :2], np.array(pl['R'])[:, :2]
        u = (R - L) / np.linalg.norm(R - L, axis=1)[:, None] * EDGE_IN
        own = Polygon(np.vstack([L + u, (R - u)[::-1]]))
        for P, Q in ((L, R), (L[::-1], R[::-1])):                 # (its ends are slanting: across it where it has its full width)
            t = (P[1] - P[0]) / math.dist(P[1], P[0]); n = np.array([-t[1], t[0]])
            c = t * (max(P[0] @ t, Q[0] @ t) + 0.5) + n * (P[0] @ n)
            own = own.intersection(Polygon([c - 1e3 * n, c + 1e3 * n, c + 1e3 * n + 3e3 * t, c - 1e3 * n + 3e3 * t]))
        pieces += [np.array(own.exterior.simplify(0.1).coords)]
for pg in polys:
    ring = LineString(np.array(LineString(np.array(pg.exterior.coords)).simplify(0.3).coords))
    gaps = list(building)
    for i in road_tree.query(ring.buffer(3.0)):
        g, wd = road_lines[int(i)]
        if g.distance(ring) > wd / 2 + 0.8:
            continue
        # crossings get a gap of the road width + 1.5 m each side; paths hugging the fence line open it
        gaps.append(g.buffer(wd / 2 + 0.8))
        x = ring.intersection(g)
        for pt in getattr(x, 'geoms', [x]):
            if pt.geom_type == 'Point':
                gaps.append(pt.buffer(wd / 2 + 1.5))
        n_gaps += 1
    if gaps:
        rest = ring.difference(unary_union(gaps))
        pieces += [np.array(l.coords) for l in getattr(rest, 'geoms', [rest]) if l.geom_type == 'LineString' and l.length > 0.05]
    else:
        pieces.append(np.array(ring.coords))
for ring in pieces:
    for a, b in zip(ring[:-1], ring[1:]):
        L = math.hypot(*(b - a))
        if L < 0.05:
            continue
        nseg = max(1, int(math.ceil(L / 12)))
        for k in range(nseg):
            p = a + (b - a) * k / nseg; q = a + (b - a) * (k + 1) / nseg
            m = (p + q) / 2
            y, _ = bed_at(*m)
            if abs(m[0]) > 1235 or abs(m[1]) > 1485:
                continue      # map edge (the core bounds wall is there anyway)
            # over rail bridges (ground well below the deck) no fence: whatever is down there passes under
            if float(dtm(*m)) < y - 2.0 and any(bl.distance(Point(m)) < 5.0 for bl in bridge_lines):
                n_bridge_skip += 1
                continue
            fences.append([round(p[0], 2), round(p[1], 2), round(q[0], 2), round(q[1], 2), round(y - 1.0, 2), round(y + 2.6, 2)])
            near_pl = any(pg.distance(Point(m)) < 1.0 for pg in plat_polys)
            if not near_pl and not canopy.contains(Point(m)) and not any(r.contains(Point(m)) for r in FENCED):
                g0 = float(dtm(p[0], p[1])); g1 = float(dtm(q[0], q[1]))
                fence_vis.append([round(p[0], 2), round(p[1], 2), round(max(g0, y - 0.8), 2), round(q[0], 2), round(q[1], 2), round(max(g1, y - 0.8), 2)])
print('fence segments', len(fences), 'road gaps', n_gaps, 'bridge spans open', n_bridge_skip)


# ---------------------------------------------------------------- encode
def enc_poly(P, scale=100):
    """[x0,z0,y0, dx,dz,dy, ...] in cm (delta-coded)."""
    Q = np.round(np.asarray(P) * scale).astype(np.int64)
    out = list(Q[0]) + list((Q[1:] - Q[:-1]).ravel())
    return [int(v) for v in out]


doc = {
    'version': 1,
    'railTop': RAIL_TOP, 'platformH': PLATFORM_H, 'edge': EDGE, 'cwH': CW_H, 'sysH': SYS_H, 'sysLo': SYS_LO,
    'tracks': [{'id': t['id'], 'ref': t['ref'], 'k': t['k'], 'e': t['e'], 'b': t['b'], **({'c': 1} if t['id'] in CONCRETE else {}), 'p': enc_poly(t['P'])} for t in tracks],
    'switches': switches,
    'buffers': buffers,
    'platforms': [{'name': p['name'], 'edges': p['edges'], 'L': enc_poly(p['L']), 'R': enc_poly(p['R']), **({'T': [int(round(v * 100)) for v in p['T']]} if 'T' in p else {}), **({'open': p['open']} if p['open'] else {})} for p in platforms],
    'masts': masts, 'cants': cants, 'portals': portals,
    'wires': [{'id': w['id'], 'sup': enc_poly([s[:3] for s in w['sup']]), 'm': [s[3] for s in w['sup']]} for w in wires],
    'anchors': anchors,
    'bridges': [enc_poly(b) for b in bridges],
    'routes': [{'ref': r['ref'], 'east': r['east'], 'stop': r['stop'], 'p': enc_poly(r['P'][::1])} for r in routes],
    'signals': signals,
    'fences': fence_vis,
    'stabled': [{'id': w['id'], 'p': enc_poly(np.column_stack([w['D'][::4], w['h'][::4] + RAIL_TOP]))} for w in stabled[:6]],
}
raw = json.dumps(doc, separators=(',', ':')).encode()
with gzip.open(os.path.join(OUT, 'rail.json.gz'), 'wb', compresslevel=9) as f:
    f.write(raw)
col = {'version': 1, 'fences': fences}
json.dump(col, open(os.path.join(OUT, 'colliders.json'), 'w'), separators=(',', ':'))
sz = os.path.getsize(os.path.join(OUT, 'rail.json.gz')); sc = os.path.getsize(os.path.join(OUT, 'colliders.json'))
stats = {'trackKm': round(total_len / 1000, 2), 'tracks': len(tracks), 'switches': len(switches), 'buffers': len(buffers),
         'platforms': len(platforms), 'portals': len(portals), 'masts': len(masts), 'routes': len(routes),
         'fences': len(fences), 'deckClashesAvoided': deck_moved, 'bridgeSupports': n_lo, 'railJsonRaw': len(raw), 'railJsonGz': sz, 'collidersJson': sc}
json.dump(stats, open(os.path.join(REP, 'pipeline.json'), 'w'), indent=1)
print(stats)

# ---------------------------------------------------------------- plan view
if '--plan' in sys.argv:
    from ortho import ortho
    from PIL import ImageDraw
    x0, z0, x1, z1, mpp = -700, -480, -80, -120, 0.4
    if '--east' in sys.argv:
        x0, z0, x1, z1, mpp = -150, -300, 1240, 400, 1.2
    im = ortho(x0, z0, x1, z1, mpp); dr = ImageDraw.Draw(im)
    Pp = lambda x, z: ((x - x0) / mpp, (z - z0) / mpp)
    for t in tracks:
        dr.line([Pp(p[0], p[1]) for p in t['P']], fill=(255, 255, 0) if t['e'] else (255, 128, 0), width=1)
    for pl in platforms:
        dr.polygon([Pp(p[0], p[1]) for p in pl['L']] + [Pp(p[0], p[1]) for p in pl['R'][::-1]], outline=(0, 255, 255))
    for m in masts:
        x, y = Pp(m[0], m[1]); dr.ellipse([x - 2, y - 2, x + 2, y + 2], fill=(255, 0, 0))
    for p in portals:
        dr.line([Pp(p[0], p[1]), Pp(p[3], p[4])], fill=(255, 0, 255), width=2)
    for b in buffers:
        x, y = Pp(b[0], b[1]); dr.rectangle([x - 2, y - 2, x + 2, y + 2], outline=(255, 255, 255))
    for f in fences:
        dr.line([Pp(f[0], f[1]), Pp(f[2], f[3])], fill=(0, 255, 0), width=1)
    im.save(os.path.join(REP, 'plan-east.png' if '--east' in sys.argv else 'plan.png'))

if '--diag' in sys.argv:
    rows = []
    for w in ways:
        d = w['h'] - w['h0']
        k = int(np.argmax(np.abs(d)))
        k = int(np.argmin(d)) if '--neg' in sys.argv else k
        rows.append((abs(d[k]), d[k], w['id'], w['tags'].get('bridge', ''), tuple(np.round(w['D'][k]))))
    rows.sort(reverse=True)
    for r in rows[:15]:
        print('diag', r)
