"""What the shore of the lake is, stretch by stretch: reads traced.json for the steps that must know (quay walls, walls, fountains)."""
import json
import math
import os

import numpy as np
from shapely.geometry import LineString, Point, Polygon

HERE = os.path.dirname(os.path.abspath(__file__))
TRACED = json.load(open(os.path.join(HERE, 'traced.json')))


def front(s):
    """The strip of stones or beach in front of the paving's edge (a polygon). The lake is on the right walking along `pts`."""
    if s.get('ring'):
        return Polygon(s['ring']).buffer(0)
    line = LineString([p[:2] for p in s['pts']])
    return line.buffer(s['w'] / 2, cap_style='flat') if s.get('both') else line.buffer(s['w'], single_sided=True)   # z grows southward: the lake on the right is shapely's left (w19: the strips lay on the land)


FRONTS = [front(s).buffer(1.2 if s.get('both') else 2.0) for s in TRACED['shores']] + [LineString([p[:2] for p in s['pts']]).buffer(3.5, cap_style='flat') for s in TRACED['shores'] if s.get('cope') or s.get('wall')]
OPEN_EDGE = [LineString([p[:2] for p in s['pts']]).buffer(6) for s in TRACED['shores'] if s['kind'] == 'riprap' or s.get('wall')]   # level paving, or the parapet that src/world/shore draws: no wall of the map on it


def no_quay(p):
    """No quay wall at this point of the shoreline: stones, a beach or a ramp lie there."""
    return any(f.contains(p) for f in FRONTS)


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
    return lay, low
