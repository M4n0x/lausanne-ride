"""What the shore of the lake is, stretch by stretch: reads traced.json for the steps that must know (quay walls, walls, fountains)."""
import json
import math
import os
import sys

import numpy as np
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(HERE, '..', 'terrain'))
TRACED = json.load(open(os.path.join(HERE, 'traced.json')))


def front(s):
    """The strip of stones or beach in front of the paving's edge (a polygon). The lake is on the right walking along `pts`."""
    if s.get('ring'):
        return Polygon(s['ring']).buffer(0)
    line = LineString([p[:2] for p in s['pts']])
    return line.buffer(s['w'] / 2, cap_style='flat') if s.get('both') else line.buffer(s['w'], single_sided=True)   # z grows southward: the lake on the right is shapely's left (w19: the strips lay on the land)


FRONTS = [front(s).buffer(1.2 if s.get('both') else 2.0) for s in TRACED['shores']] + [LineString([p[:2] for p in s['pts']]).buffer(3.5, cap_style='flat') for s in TRACED['shores'] if s.get('cope') or s.get('wall')]
OPEN_EDGE = [LineString([p[:2] for p in s['pts']]).buffer(6) for s in TRACED['shores'] if s['kind'] == 'riprap' or s.get('wall')]   # level paving, or the parapet that src/world/shore draws: no wall of the map on it


# (w19) The edges of the harbours measured on the laser of 2025, straight pieces with corners, the land on the right (`quays`, `moles`): the contour of the
# 2 m grid gives way to them wherever they run, and beside the stones of the moles, the ramps and the banks of rock.
EDGES = TRACED['quays'] + [{**m, 'pts': m['edge'], 'stone': 0.4} for m in TRACED['moles']]
FRONTS += [LineString([p[:2] for p in q['pts']]).buffer(7) for q in EDGES] + [LineString([p[:2] for p in m['back']]).buffer(8) for m in TRACED['moles']]
FRONTS += [LineString([r['a'][:2], r['b'][:2]]).buffer(r.get('w', 0) / 2 + 6) for r in TRACED['ramps'] + TRACED['rocks']]
OPEN_EDGE += [LineString([p[:2] for p in line]).buffer(4) for m in TRACED['moles'] for line in (m['edge'], m['back'])]


def no_quay(p):
    """No quay wall of the contour at this point of the shoreline: stones, a beach or a ramp lie there, or a measured edge runs near."""
    return any(f.contains(p) for f in FRONTS)


def on_ramp(r, x, z):
    """How far (m) towards the lake (x, z) lies from the measured line across a slipway, and how far outside of its sides."""
    a, b = r['a'], r['b']
    L = math.dist(a, b)
    d = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    u = (x - a[0]) * d[0] + (z - a[1]) * d[1]
    return (z - a[1]) * d[0] - (x - a[0]) * d[1], max(-u, u - L)             # (a to b has the lake on its right)


def under_edge(x, z, tol=1.2):
    """What lies before a quay's foot, metres over the lake: a slipway, or the bed of the harbour."""
    for r in TRACED['ramps']:
        o, side = on_ramp(r, x, z)
        if -r['up'] - 1 < o < r['out'] and side < tol:
            return round(r['y'] - r['fall'] * o, 2)
    return -0.4


def fine(pts, step):
    """The same line with a point at least every `step` metres, all columns interpolated."""
    out = [list(pts[0])]
    for a, b in zip(pts, pts[1:]):
        n = max(1, math.ceil(math.dist(a[:2], b[:2]) / step))
        out += [[p + (q - p) * k / n for p, q in zip(a, b)] for k in range(1, n + 1)]
    return out


def thin(pts, tol=0.012):
    """The same line without the points that lie on the straight between their neighbours, in every column."""
    out, i = [pts[0]], 0
    while i < len(pts) - 1:
        j = i + 1
        while j + 1 < len(pts):
            a, b = np.asarray(pts[i], float), np.asarray(pts[j + 1], float)
            L = math.dist(a[:2], b[:2]) or 1
            if any(np.abs(a + (b - a) * (math.dist(a[:2], pts[k][:2]) / L) - pts[k]).max() > tol for k in range(i + 1, j + 1)):
                break
            j += 1
        out.append(pts[j])
        i = j
    return out


def inside(m):
    """[x, z, height of the walk] along the wall of a mole; the last `rest` points are a kerb beside paving that lies at `level`."""
    n = len(m['back']) - m.get('rest', 0)
    return [[x, z, y - m['high'] if i < n else m['level']] for i, (x, z, y) in enumerate(m['back'])]


def edge_segments(step=2.0):
    """[x0, z0, x1, z1, top] of every measured edge in short pieces (pipeline/water/build_quays.py)."""
    return [[*a[:2], *b[:2], (a[2] + b[2]) / 2] for q in EDGES for f in [fine(q['pts'], step)] for a, b in zip(f, f[1:])]


def open_edge(line):
    """The map's `barrier=wall` on a promenade with riprap in front is the quay's own edge: a coping level with the paving, or the
    parapet of 0.7 to 0.9 m that the laser shows from the harbour to past the Olympic Museum (`wall`), drawn by the shore layer."""
    return any(f.contains(line) for f in OPEN_EDGE)


OUTLINED = {f['osm'] for f in TRACED['fountains']} | {TRACED['basin']['osm']}   # fountains the shore layer draws with their outline


def resample(pts, step):
    p = np.asarray(pts, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    t = np.linspace(0, s[-1], max(2, int(round(s[-1] / step)) + 1))
    return np.c_[np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])]


def quay_steps():
    """The steps down to the water at the openings of the quay's parapet: middle of the top edge a, of the foot b, width, top and foot over
    the lake, number of steps, way of the map (measured: they fall 45 cm a metre, eight are 1.9 m wide, the two at the round platform wider)."""
    Q = TRACED['quaysteps']
    return [{'a': [x, z], 'b': [round(x + dx * Q['tread'] * n, 2), round(z + dz * Q['tread'] * n, 2)], 'd': [dx, dz], 'w': w[0] if w else Q['w'], 'top': top, 'foot': round(top - Q['rise'] * n, 2), 'n': n, 'id': i}
            for x, z, dx, dz, top, n, i, *w in Q['at']]


def cheeks():
    """The slim walls that go down beside those steps, on the side away from the long wall (photos of 2020 and 2023, at every one of them):
    [x0, z0, top over the lake at the head, x1, z1, top at the foot, thickness], along their middle."""
    thick, high = TRACED['quaysteps']['cheek']
    out = []
    for q in quay_steps():
        n = (-q['d'][1], q['d'][0])
        off = lambda p, s: [p[k] + n[k] * s * (q['w'] + thick) / 2 for k in (0, 1)]
        side = max((1, -1), key=lambda s: min(w.distance(Point(off(q['b'], s))) for w in PARAPET))
        a, b = off(q['a'], side), off(q['b'], side)
        out.append([round(v, 2) for v in (*a, q['top'] + high, *b, q['foot'] + high, thick)])
    return out


def quay_flights(lake=372.13, landing=0.5):
    """The same as flights of the stairs layer (pipeline/stairs/build.py), each with the bit of paving in the opening."""
    out = []
    for q in quay_steps():
        L = math.dist(q['a'], q['b'])
        p = [q['a'][k] - q['d'][k] * landing for k in (0, 1)] + q['b']
        y = [0, lake + q['top'], landing, lake + q['top'], landing + L, lake + q['foot']]
        out.append({'id': q['id'], 'p': [round(c, 2) for c in p], 'w': q['w'], 'y': [round(c, 2) for c in y], 'n': [0, q['n']], 'm': 0, 'h': 0, 'fixed': 1})
    return out


def _runs():
    """The parapet from end to end, over its openings too: [x, z, height of the paving over the lake] every 0.5 m."""
    P = [[(x, z, y - s['high']) for x, z, y in s['pts']] for s in TRACED['shores'] if s.get('wall')]
    p = np.array([q for piece in P for q in piece])
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
    t = np.arange(0, s[-1], 0.5)
    p = np.c_[tuple(np.interp(t, s, p[:, k]) for k in range(3))]
    g = np.gradient(p[:, :2], axis=0)
    g /= np.hypot(*g.T)[:, None]
    return p, np.c_[-g[:, 1], g[:, 0]]


PARAPET = [LineString([p[:2] for p in s['pts']]) for s in TRACED['shores'] if s.get('wall')]     # lake face of every run; the wall is 0.55 m thick, inland of it


def along_parapet(pts, r=1.5):
    """Does this line (a wall or a fence of the map, the edge of a pavement) run where the quay's parapet stands?"""
    line = LineString(pts)
    k = np.linspace(0, line.length, max(2, int(line.length) + 1))
    return np.mean([min(q.distance(line.interpolate(s)) for q in PARAPET) < r for s in k]) >= 0.6


def beside_parapet(x, z, clear):
    """(x, z), moved inland where it stands nearer than `clear` to the wall, in it or just before it."""
    p = Point(x, z)
    q = min(PARAPET, key=p.distance)
    s = q.project(p)
    if not 0 < s < q.length or q.distance(p) > 2.5:
        return x, z
    a, b, c = q.interpolate(max(0, s - 0.3)), q.interpolate(min(q.length, s + 0.3)), q.interpolate(s)
    L = math.dist((a.x, a.y), (b.x, b.y))
    n = -(b.y - a.y) / L, (b.x - a.x) / L                       # towards the lake
    v, back = (x - c.x) * n[0] + (z - c.y) * n[1], 0.55 + clear
    return (x, z) if v <= -back or v > 1.2 else (round(c.x - n[0] * back, 2), round(c.y - n[1] * back, 2))


def quay_ground(meta, lake=372.13, inland=3.3):
    """Corners of the ground along the parapet (pipeline/terrain/path_levels.py) -> (rows [x, z, y] to lay, rows not to rise above).
    The promenade is level up to the wall (laser of 2025: 2 cm lower at its foot than 2 m inland), where the survey of 2021 already falls
    towards the stones; it slopes to the head of the steps, 5 to 15 cm lower; under the steps the bank lies low."""
    from scipy.spatial import cKDTree
    p, n = _runs()
    tree, r = cKDTree(p[:, :2]), meta['res']
    x = np.arange(np.floor((p[:, 0].min() - 6 - meta['x0']) / r), np.ceil((p[:, 0].max() + 6 - meta['x0']) / r)) * r + meta['x0']
    z = np.arange(np.floor((p[:, 1].min() - 6 - meta['z0']) / r), np.ceil((p[:, 1].max() + 6 - meta['z0']) / r)) * r + meta['z0']
    G = np.stack(np.meshgrid(x, z), -1).reshape(-1, 2)
    d, i = tree.query(G, distance_upper_bound=inland)
    G, i = G[np.isfinite(d)], i[np.isfinite(d)]
    out = ((G - p[i, :2]) * n[i]).sum(1)
    lay = [[*g, round(lake + p[k, 2] - 0.01, 2)] for g, k, o in zip(G.tolist(), i, out) if o < 0]
    low = []
    for q in quay_steps():
        a, b = np.array(q['a']), np.array(q['b'])
        L = np.hypot(*(b - a))
        u, v = (G - a) @ (b - a) / L, (G - a) @ np.array([-(b - a)[1], (b - a)[0]]) / L
        head = {tuple(g) for g, s, t in zip(G.tolist(), u, v) if -1.8 < s <= 0 and abs(t) < q['w'] / 2 + 0.9}      # else a slit of that height across the opening (report 120)
        lay = [[x, z, round(float(lake + q['top'] - 0.01), 2)] if (x, z) in head else [x, z, y] for x, z, y in lay]
        for g, s, t, o in zip(G.tolist(), u, v, out):
            if o >= 0 and -1.5 < s < L + 1.5 and abs(t) < q['w'] / 2 + 1.7:
                low.append([*g, round(lake + max(0.0, q['top'] - (q['top'] - q['foot']) * max(0, s + 1) / L - 0.35), 2)])
    e_lay, e_low = edge_ground(meta, lake)
    return lay + e_lay, low + e_low


BANK = ([0, 1, 2, 3, 4, 5.5], [1.0, 0.8, 0.4, -0.1, -0.6, -1.2])     # m from the wall of a mole -> what its stones lie on, over the lake (laser less half a metre of stone)
SUNK, DEEP = 0.015, 0.6                                                 # m: the ground lies this far under the measured paving; the harbour's bed under the lake


def edge_ground(meta, lake=372.13, reach=3.3, wide=6.2):
    """Corners of the ground along the measured edges, the moles, the slipways and the banks of rock, as quay_ground(): the paving runs up to the edge on its
    own height, the bed lies low right before it, the stones of a mole lie on a bank."""
    from scipy.spatial import cKDTree
    from surface import bare
    r = meta['res']
    P, N, Y, kind, R, F = [], [], [], [], [], []
    walks = [Polygon([p[:2] for p in m['edge'][m.get('from', 0):] + m['back'][:len(m['back']) - m.get('rest', 0)]]).buffer(0) for m in TRACED['moles']]
    lines = [(q['pts'], 0, q.get('up', 0), q.get('reach', reach), q.get('flat', 2.8)) for q in TRACED['quays']]   # `reach`: so far inland the survey has a pit where the laser has paving; `flat`: a landing so wide before the next terrace
    for m in TRACED['moles']:                                             # edge and wall are one line round the mole
        back = inside(m)
        lines.append((m['edge'] + back[1 if math.dist(m['edge'][-1][:2], back[0][:2]) < 0.1 else 0:], len(m['edge']) - 1, 0, reach, 2.8))
    for pts, corner, up, far, flat in lines:
        split = pts[corner][:2] if corner else None
        f = np.array(fine(pts, 0.25))
        g = np.diff(f[:, :2], axis=0)
        g = g / np.hypot(*g.T)[:, None]
        n = np.c_[-g[:, 1], g[:, 0]]
        n = np.vstack([n[:1], n[1:] + n[:-1], n[-1:]])
        k = 0 if not split else int(np.argmin(np.hypot(*(f[:, :2] - split).T)))
        P.append(f[:, :2]); N.append(n / np.hypot(*n.T)[:, None]); Y.append(f[:, 2] - up); R.append(np.full(len(f), far)); F.append(np.full(len(f), flat))
        t = np.zeros(len(f), int); t[k + 1:] = 1 if corner else 0
        ends = np.zeros(len(f), int); ends[[0, -1]] = 2
        kind.append(t + ends)
    P, N, Y, kind, R, F = np.vstack(P), np.vstack(N), np.concatenate(Y), np.concatenate(kind), np.concatenate(R), np.concatenate(F)
    ax = lambda k, o: meta[o] + r * np.arange(np.floor((P[:, k].min() - 12 - meta[o]) / r), np.ceil((P[:, k].max() + 24 - meta[o]) / r))
    G = np.stack(np.meshgrid(ax(0, 'x0'), ax(1, 'z0')), -1).reshape(-1, 2)
    G = G[(G[:, 0] >= meta['x0']) & (G[:, 1] >= meta['z0']) & (G[:, 0] <= meta['x0'] + r * (meta['cols'] - 1)) & (G[:, 1] <= meta['z0'] + r * (meta['rows'] - 1))]
    d, i = cKDTree(P).query(G, distance_upper_bound=wide)
    level = bare(G[:, 0], G[:, 1]) - lake
    lay, low = {}, {}
    for a in TRACED['rocks']:
        A, B, L = np.array(a['a']), np.array(a['b']), math.dist(a['a'][:2], a['b'][:2])
        t = np.clip(((G - A[:2]) @ (B - A)[:2]) / L ** 2, 0, 1)
        o = np.hypot(*(G - A[:2] - t[:, None] * (B - A)[:2]).T) - a['w'] / 2
        for k in np.nonzero(o < 5)[0]:
            y = A[2] + (B - A)[2] * t[k]
            lay[tuple(G[k])] = y if o[k] <= 0.4 else max(np.interp(o[k], *BANK), np.nan_to_num(level[k], nan=-9) - 0.45, lay.get(tuple(G[k]), -9))
    for k in np.nonzero(np.isfinite(d))[0]:
        g, e = tuple(G[k]), i[k]
        side = (G[k] - P[e]) @ N[e]                                      # + on land
        if kind[e] >= 2 and abs((G[k] - P[e]) @ np.array([N[e][1], -N[e][0]])) > (1.6 if side >= 0 else 0.4):
            continue                                                       # past the end of the line
        if any(w.covers(Point(g)) for w in walks if w.distance(Point(g)) < 1):
            lay[g] = Y[e] - 0.06                                           # under the slab of the walk
        elif side >= 0:
            if d[k] < R[e]:
                v, y = level[k], Y[e]
                if not y - 0.15 < v < y + 1.2:
                    v = y
                if d[k] < F[e]:                                            # paving: hardly up or down from the stone, so no step at its back
                    v = y if d[k] < 1.2 else np.clip(v, y - 0.006 * d[k], y + 0.016 * d[k])
                lay[g] = v - SUNK
        elif kind[e] % 2 and d[k] > 5.4:
            continue
        elif kind[e] % 2:                                                  # the stones of a mole
            lay[g] = max(float(np.interp(d[k], *BANK)), lay.get(g, -9))
        elif d[k] < reach and g not in lay:
            low[g] = -DEEP
    for q in TRACED['ramps']:
        for k in range(len(G)):
            o, out = on_ramp(q, *G[k])
            if -q['up'] < o < q['out'] and out < 0.05:
                lay[tuple(G[k])] = q['y'] - q['fall'] * o
                low.pop(tuple(G[k]), None)
    f = lambda q: [[x, z, round(float(lake + y), 2)] for (x, z), y in q.items()]
    return f(lay), f({g: y for g, y in low.items() if g not in lay})
