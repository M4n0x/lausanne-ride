#!/usr/bin/env python3
"""Surveyed deck lines of the bridges -> pipeline/roads/deck_survey.json (read by build_roads.py and test/bridges.test.js).

  python pipeline/roads/deck_survey.py        (needs laspy[lazrs] + requests besides the pipeline's packages, and the net)

Source: swissSURFACE3D 2025, the classified laser points (swisstopo, open data). Its 0.5 m raster and swissALTI3D drop
most narrow footbridges; the points have them (class 17, or 1 where nobody classified the deck).

A bridge has a deck line only when somebody looked at its points: DECKS holds the line read off the side view (`seed`, arc
length and height), the tool then takes the median of the points within TOL of it. Never seed from the highest surface:
that is a tree, a roof or the bridge above (the walk 46829069 has a glass roof at 552 m
over its deck at 549 m; it stays as the solver draws it). Points only read windows around the decks (cached in data-raw/roads-survey).
"""
import json
import math
import os
import sys

import numpy as np

import surveyed

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import OUT, RAW_OSM, to_local  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
CACHE = os.path.join(ROOT, 'data-raw', 'roads-survey')
URL = ('https://data.geo.admin.ch/ch.swisstopo.swisssurface3d/swisssurface3d_2025_{e}-{n}/'
       'swisssurface3d_2025_{e}-{n}_2056_5728.copc.laz')
TOL = 0.4          # m around the seed line in which points count
VEG = (3, 4, 5)
MOTOR = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service', 'living_street'}

# way id: seed [(s, y)...] along the OSM line; `off` = deck axis beside the OSM line (+ = right of its direction), `w` = clear
# width, `par` = stone (solid parapet) / rail, `ends` = what closes a dead end ('door' of a house, 'gate'; `back` m before it), `ext` = metres the
# deck goes on past the first / last node (- = stops before it), `land` = metres of the mapped bridge at its start / end that lie on the ground (w19), `path` = the real plan where OSM drew another one (first
# and last point keep their nodes), `guess` = nothing to measure (built after the flight), `piers` = where they stand (m along the way, [] none: a house carries it), `skip` = arc length range whose
# points are something else (a lift cabin), `solid` = tower inside the stairs, which nobody rides, `tower` = one beside the deck
# ([ring, y0, y1]: colliders)
def flon_stairs():
    """Stairs around the lift tower at the south end of 33819043. The points show the tower (2.6 x 4.9 m, top 494.3 m) and five
    flights on its long sides between level landings: 490.5, 488.4, 486.25, 483.65, 481.55, 479.0 m."""
    c, t, n = np.array([-650.95, -915.85]), np.array([-0.34, 0.94]), np.array([0.94, 0.34])
    P = [(-650.3, -918.0, 490.49)]
    Y = [490.49, 488.4, 486.25, 483.65, 481.55, 479.0]
    for k in range(5):
        side, way = (-1, 1) if k % 2 == 0 else (1, -1)     # down the west side southwards, down the east side northwards
        for a, y in ((-3.2, Y[k]), (-2.1, Y[k]), (2.1, Y[k + 1]), (3.2, Y[k + 1])):
            q = c + side * 2.1 * n + way * a * t
            P.append((round(float(q[0]), 2), round(float(q[1]), 2), y))
    P.append((-650.2, -912.6, 478.95))
    solid = [[round(float(v), 2) for v in c + a * 1.3 * n + b * 2.45 * t] for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    return dict(xyz=P, w=1.3, ends=('', 'gate'), back=1.9, solid=[solid, 478.0, 494.3], why='stairs around the lift tower at the Flon end')


DECKS = {
    # --- level footbridges whose far end was tied to the ground below
    33819043: dict(seed=[(0, 490.6), (10, 490.9), (25, 490.9), (37.7, 490.5)], w=3.1, par='stone', ends=('', 'gate'),
                   ext=(0, -5.35), why='Terreaux terrace to the lift and stair tower at the Flon'),
    33819042: flon_stairs(),
    414813179: dict(seed=[(0, 494.7), (8.4, 494.8)], off=1.1, w=1.8, par='stone', ends=('', 'gate'), ext=(0, -3.6),
                    why='car park terrace to the roof terrace of building 1124 (east)'),
    1330192747: dict(seed=[(0, 494.7), (12, 494.75)], off=-0.25, w=2.1, par='stone', ends=('', 'gate'), ext=(0, -5.2),
                     why='car park terrace to the roof terrace of building 1124 (west)'),
    32270967: dict(seed=[(0, 465.6), (4.2, 465.6), (6, 466.4), (9, 466.4), (28.6, 466.25)], off=0.2, w=2.2,
                   why='footbridge over the railway at Bonne-Esperance'),
    32270971: dict(seed=[(0, 466.25), (1.3, 466.2), (7.3, 463.05), (13, 463.05), (18.7, 459.95), (20.3, 459.9)], w=2.2,
                   split=3, why='its stairs: two flights, the rest of the way lies on the slope'),
    126788604: dict(seed=[(0, 579.45), (66.9, 579.5)], off=0.6, w=3.2, ends=('', 'door'), why='hospital, Chemin du Calvaire'),
    375289921: dict(seed=[(0, 491.6), (5, 491.55), (21.5, 491.4)], off=-0.5, w=3.0, ends=('', 'gate'), piers=[],
                    why='Rotillon, Rue du Rotillon to the terrace of building 893'),
    375289903: dict(seed=[(0, 491.3), (6.2, 491.3)], off=-0.6, w=1.6, ends=('gate', 'gate'), ext=(0, -1.25), why='Rotillon, upper walkway'),
    375289912: dict(seed=[(0, 491.3), (11.7, 491.3)], off=-0.7, w=1.6, ends=('gate', 'gate'), ext=(0, -1.15), why='Rotillon, upper walkway'),
    53636731: dict(seed=[(0, 504.95), (1.8, 504.95), (8.8, 505.05)], off=0.2, w=3.2, ends=('', 'door'), ext=(0, -0.95), land=(2.5, 0), why='house entrance'),
    53636725: dict(seed=[(0, 504.95), (1.8, 504.95), (9, 505.05)], off=0.2, w=3.2, ends=('', 'door'), ext=(0, -1.05), land=(2.4, 0), why='house entrance'),
    46893424: dict(seed=[(0, 505.0), (8.6, 504.95)], off=-0.2, w=3.2, ends=('door', ''), ext=(-0.6, 0), land=(0, 2.7), why='house entrance'),
    241870268: dict(seed=[(0, 541.65), (23.9, 539.25)], off=1.05, w=1.6, ends=('', 'door'), piers=[9.0, 21.5],
                    why='path on the slope to the house, 8 m over the roof of the garage'),
    1425301684: dict(seed=[(0, 443.5), (5.0, 443.5)], path=[(-442.6, -243.0), (-443.8, -238.2)], w=2, guess=True, why='passage under the station to the new stairs'),
    1425301685: dict(seed=[(0, 443.5), (3.3, 443.5)], w=2, guess=True, ends=('gate', ''), why='landing between lift and stairs'),
    1425301687: dict(seed=[(0, 443.5), (12.6, 437.4)], w=2.2, guess=True, why='stairs down to Rue du Simplon'),
    1492555168: dict(seed=[(0, 489.65), (5.4, 492.0)], w=2.2, guess=True, why='Place Chauderon, 14 steps from the walk up over the way to the subway'),
    1492555169: dict(seed=[(0, 492.0), (3.4, 491.95)], w=2.2, guess=True, why='... and on to the sidewalk'),
    344984078: dict(seed=[(0, 400.05), (6.7, 400.13)], off=0.5, w=2.7, ends=('', 'door'), ext=(0, 0.4),
                    why='garden to the house, over the outside stairs'),
    242600613: dict(seed=[(-2.6, 513.8), (1.2, 515.9), (9, 515.95)], w=3.0, ends=('', 'door'), ext=(2.6, 1.0),
                    why='Villa Mon-Repos, east gangway'),
    242600609: dict(seed=[(-0.9, 516.0), (6.3, 515.93), (10.2, 513.8)], off=-0.7, w=3.0, ends=('door', ''), ext=(0.8, 0.7),
                    why='Villa Mon-Repos, west gangway'),
    110450763: dict(seed=[(0, 521.15), (13.6, 521.1)], off=1.6, w=1.4, ends=('', 'door'), ext=(0, 1.4),
                    why='slope to the back of the Palais de Rumine'),
    46785016: dict(seed=[(0, 449.3), (7, 449.25)], w=2.7, ends=('', 'door'), ext=(0, 0.8), why='house entrance'),
    1355620605: dict(seed=[(0, 432.1), (20.7, 432.15)], w=2, why='sidewalk of the Chemin du Trabandan bridge'),
    # one footbridge in three mapped ways: from the car park below Avenue de Savoie, forked, to two house doors
    46532123: dict(xyz=[(-781.6, -574.6, 467.05), (-782.7, -572.4, 466.3)], w=2.4,   # (a few steps, too short for a bend)
                   why='car park to the houses below Avenue de Savoie'),
    46532121: dict(seed=[(0, 466.3), (2.4, 466.3), (4.5, 465.6), (14, 465.6)], path=[(-782.7, -572.4), (-789.3, -572.9), (-792.3, -566.3)],
                   w=2.0, ends=('', 'door'), why='its west arm'),
    46532124: dict(seed=[(0, 466.3), (1.0, 466.25), (3.4, 465.55), (14, 465.55)], path=[(-782.7, -572.4), (-779.0, -568.9), (-782.2, -561.4)],
                   w=2.0, ends=('', 'door'), why='its east arm'),
    # --- stairs and lifts that join a deck
    44385864: dict(seed=[(0, 492.75), (4.85, 492.75)], path=[(-270.2, -716.4), (-274.8, -717.85)], w=6.4, ends=('', 'gate'),
                   why='Passerelle Lucy-Dutoit, hall before the lift: its floor up to the closed doors (laser 2025)',
                   # the red lift tower as src/world/hero-flon draws it (flon.json interface.tower), without the hall
                   tower=[[[-278.48, -715.05], [-277.36, -721.48], [-274.42, -720.66], [-275.44, -714.21]], 479.0, 498.1]),
    909930463: dict(seed=[(0, 492.5), (5.5, 492.5), (9.0, 490.5), (10.5, 490.5), (15.6, 487.4), (17.4, 487.4),
                          (23.6, 484.4), (32.8, 484.5)],
                    path=[(-252.5, -767.3), (-256.3, -765.0), (-259.9, -754.2), (-258.3, -753.7), (-256.5, -759.6), (-254.9, -768.9)],
                    w=1.6, why='stairs from the Passerelle Lucy-Dutoit: upper flight beside the deck, lower flight under it'),
    700077601: dict(seed=[(0, 480.1), (3.6, 480.1)], w=2, ends=('gate', ''), why='Chauderon lifts, landing at the lift doors'),
    700077602: dict(seed=[(0, 480.1), (8.5, 480.05), (20.9, 479.9)], w=2, ends=('gate', ''), land=(0, 0.9), why='Chauderon lifts, lower walkway'),
    83629360: dict(seed=[(0, 488.55), (14, 488.55), (14.7, 488.35), (21.1, 488.45)], w=2, ends=('gate', ''), skip=(0, 3.4),
                   why='Chauderon lifts, upper walkway'),
    # --- three flights that make one arched footbridge
    24814170: dict(seed=[(0, 415.6), (4.0, 418.0), (4.3, 418.0)], w=2.2, why='Rue Voltaire, east stairs'),
    1163460895: dict(seed=[(0, 418.0), (3.9, 418.0)], w=2.2, why='Rue Voltaire, deck'),
    315763508: dict(seed=[(0, 415.4), (0.4, 415.5), (4.7, 418.0), (5, 418.0)], w=2.2, why='Rue Voltaire, west stairs'),
    # --- deck height or arch
    44613019: dict(seed=[(0, 492.35), (3.5, 492.35), (5, 492.45), (21, 492.9), (33, 493.0), (45, 492.92), (80, 492.9), (93, 493.0),
                         (107, 492.93)], off=0.5, w=3.6, piers=[70.7], why='Passerelle du Grand-Pont'),     # (house 974 carries it up to 58 m)
    44647283: dict(seed=[(0, 492.4), (3, 492.5), (45, 492.7), (90.7, 492.95)], off=0.8, w=5.0, why='Passerelle Lucy-Dutoit'),
    23406978: dict(seed=[(0, 492.93), (4, 492.95), (9, 493.1), (21, 494.0), (33, 495.2), (45, 496.4), (47.5, 496.4), (52.6, 496.05)],
                   off=0.55, w=2.2, why='Passerelle du Grand-Pont, ramp up to Montbenon'),
    25748535: dict(seed=[(0, 454.15), (10, 453.85), (20, 453.2), (30, 452.15), (35, 451.5), (41.9, 450.45)], why='Avenue Juste-Olivier'),
    1356397820: dict(seed=[(0, 454.35), (10, 454.05), (20, 453.3), (33.5, 451.85), (41.3, 450.8)], why='its west sidewalk'),
    1356399201: dict(seed=[(0, 450.55), (7, 451.6), (15, 452.7), (25, 453.6), (35, 454.1), (42.1, 454.25)], why='its east sidewalk'),
    1266059880: dict(seed=[(0, 446.5), (16, 446.4)], w=3.2, why='driveway'),
    32851945: dict(seed=[(0, 374.25), (10.5, 375.65), (16.8, 375.75)], w=2.8, why='Quai de la Nautique, harbour footbridge'),
    688498040: dict(seed=[(0, 375.75), (7.5, 375.65), (18.9, 374.1), (19.6, 374.0)], w=2.8, why='Quai de la Nautique, its other half'),
    24717834: dict(seed=[(0, 375.6), (3, 375.8), (6.5, 375.95), (10, 375.8), (15, 375.1), (19.5, 374.3)], off=0.5, w=2.2,
                   why='footbridge over the basin of the Place de la Navigation'),
    24717832: dict(seed=[(0, 375.84), (2, 375.8), (3.5, 375.76), (5, 375.66), (6.5, 375.5), (8, 375.33), (9.5, 375.12), (11, 374.85), (12.5, 374.5), (14.2, 374.33)], w=2.2,
                   why='the first one, by the metro station'),
    24717836: dict(seed=[(0, 375.41), (2, 375.48), (3.5, 375.53), (5, 375.52), (6.5, 375.45), (8, 375.31), (9.5, 375.15), (11, 374.93), (12.5, 374.6), (14.7, 374.31)], w=2.2,
                   why='the last one, by the restaurant'),
    24717830: dict(seed=[(0, 375.82), (2, 375.78), (3.5, 375.71), (5, 375.62), (6.5, 375.51), (8, 375.39), (9.5, 375.27), (11, 375.12), (12.5, 374.95), (14, 374.78), (15.5, 374.6), (17, 374.39), (19, 374.24)], w=6.4, par='stone',
                   why='the wide one, 7 m between solid parapets'),
    # landing stage 2 of the harbour: level, from its lake end to the quay (the last OSM piece lies on the ground)
    68906789: dict(seed=[(0, 373.55), (59.4, 373.55)], w=5.7, split=2, skip=(2.5, 30), ends=('gate', ''),   # (skip: benches)
                   why='Debarcadere d\'Ouchy, landing stage 2'),
    24838233: dict(seed=[(0, 374.28), (16, 373.65)], w=2.1, why='wooden footbridge over the Vuachere'),
    85200445: dict(seed=[(0, 374.1), (9.5, 374.05)], off=1.4, w=1.6, why='Sentier des Rives du Lac'),
    85200449: dict(seed=[(0, 376.7), (3, 376.95), (5, 376.7), (7.2, 376.6)], why='Chemin de la Vuachere'),
    5119055: dict(seed=[(0, 515.6), (7.9, 515.85)], why='Pont Charles-Bessieres, east end'),
    1576963663: dict(seed=[(0, 515.85), (8, 516.1), (20, 516.3), (36, 516.5), (55, 516.25), (75.6, 515.75), (77.8, 515.66)],
                     why='Pont Charles-Bessieres: the deck arches by 0.7 m (road and both sidewalks alike, no traffic in it); its north end is the joint beside the obelisks'),
    24811789: dict(seed=[(0, 441.65), (6.1, 441.69), (14.2, 442.1), (24.3, 442.6), (34.5, 443.08)], why='Chemin de Chateau-Sec: it begins to climb 6 m behind its south end'),
    281308703: dict(seed=[(0, 432.03), (5.6, 431.94), (10.7, 431.94), (21.2, 431.98), (25.1, 432.06)], why='Chemin de Trabandan'),
}


def points(x0, x1, z0, z1):
    """Laser points in a window of game coordinates: x, z, y, class."""
    f = os.path.join(CACHE, f'{x0:.0f}_{x1:.0f}_{z0:.0f}_{z1:.0f}.npy')
    if os.path.exists(f):
        return np.load(f)
    from laspy.copc import Bounds, CopcReader
    e0, e1, n0, n1 = x0 + 2538250, x1 + 2538250, 1151750 - z1, 1151750 - z0
    out = []
    for e in range(int(e0 // 1000), int(e1 // 1000) + 1):
        for n in range(int(n0 // 1000), int(n1 // 1000) + 1):
            if (e, n) not in points.tiles:
                points.tiles[e, n] = CopcReader.open(URL.format(e=e, n=n))
            p = points.tiles[e, n].query(Bounds(mins=np.array([e0, n0]), maxs=np.array([e1, n1])))
            out.append(np.c_[np.array(p.x) - 2538250, 1151750 - np.array(p.y), np.array(p.z), np.array(p.classification)])
    a = np.concatenate(out).astype(float)
    os.makedirs(CACHE, exist_ok=True)
    np.save(f, a)
    return a


points.tiles = {}


class Line:
    """Plan line with its end segments going on past the ends."""

    def __init__(self, P):
        self.P = np.asarray(P, float)
        d = np.diff(self.P, axis=0)
        self.l = np.hypot(*d.T)
        self.t = d / self.l[:, None]
        self.n = np.c_[-self.t[:, 1], self.t[:, 0]]     # right-hand side in plan (x east, z south)
        self.s = np.r_[0, np.cumsum(self.l)]

    def at(self, s):
        k = int(np.clip(np.searchsorted(self.s, s, side='right') - 1, 0, len(self.l) - 1))
        return self.P[k] + self.t[k] * (s - self.s[k]), self.n[k], self.t[k]


def measure(line, seed, off, step=0.5, half=0.7):
    """Deck height every `step` m: median of the points near the seed line; NaN where there are none (roof, tree)."""
    a = seed[0][0]
    b = seed[-1][0]
    S = np.linspace(a, b, max(2, int(round((b - a) / step)) + 1))
    Y0 = np.interp(S, *zip(*seed))
    lo, hi = line.P.min(0) - 5, line.P.max(0) + 5
    q = points(math.floor(lo[0]), math.ceil(hi[0]), math.floor(lo[1]), math.ceil(hi[1]))
    q = q[~np.isin(q[:, 3], VEG)]
    Y = np.full(len(S), np.nan)
    for i, (s, y0) in enumerate(zip(S, Y0)):
        p, n, t = line.at(s)
        d = q[:, :2] - p - n * off
        m = (np.abs(d @ n) < half) & (np.abs(d @ t) < 0.5) & (np.abs(q[:, 2] - y0) < TOL)
        # (points of a sloping deck, brought to this station with the seed's slope)
        if m.sum() >= 5:
            Y[i] = np.median(q[m, 2] - (np.interp(s + d[m] @ t, *zip(*seed)) - y0))
    return S, Y0, Y


def thin(S, Y, keep, tol=0.07):
    """Fewest breaks that stay within tol of the line (Douglas-Peucker), always with the stations in `keep`."""
    idx = {0, len(S) - 1} | {int(np.argmin(np.abs(S - k))) for k in keep}

    def cut(a, b):
        if b - a < 2:
            return
        f = Y[a] + (Y[b] - Y[a]) * (S[a:b + 1] - S[a]) / (S[b] - S[a])
        k = int(np.argmax(np.abs(Y[a:b + 1] - f)))
        if abs(Y[a + k] - f[k]) > tol:
            idx.add(a + k)
            cut(a, a + k)
            cut(a + k, b)
    e = sorted(idx)
    for a, b in zip(e, e[1:]):
        cut(a, b)
    return sorted(idx)


def main():
    osm = {e['id']: e for e in json.load(open(RAW_OSM))['elements'] if e['type'] == 'way'}
    lines, nodes = {}, {}
    for wid, c in DECKS.items():
        e = osm[wid]
        x, z = to_local([p['lon'] for p in e['geometry']], [p['lat'] for p in e['geometry']])
        P, N = list(zip(np.round(x, 1), np.round(z, 1))), list(e['nodes'])
        if c.get('path'):
            P, N = c['path'], [N[0]] + [0] * (len(c['path']) - 2) + [N[-1]]
        if c.get('xyz'):
            P, N = [q[:2] for q in c['xyz']], [N[0]] + [0] * (len(c['xyz']) - 2) + [N[-1]]
        k = c.get('split')
        lines[wid], nodes[wid] = Line(P[:k + 1] if k else P), N[:k + 1] if k else N
    # nodes moved onto the real axis: each deck that meets in a node asks for its own offset (least squares)
    want = {}
    road = {n for e in osm.values() if (e.get('tags') or {}).get('highway') in MOTOR for n in e['nodes']}   # streets stay put
    for wid, c in DECKS.items():
        L = lines[wid]
        for i, n in enumerate(nodes[wid]):
            for k in {max(0, i - 1), min(len(L.l) - 1, i)}:
                if n and n not in road and not c.get('path') and not c.get('xyz'):
                    want.setdefault(n, []).append((L.n[k], c.get('off', 0.0)))
    move = {n: np.linalg.lstsq(np.array([a for a, _ in q]), np.array([b for _, b in q]), rcond=0.2)[0]
            for n, q in want.items() if any(abs(b) >= 0.15 for _, b in q)}

    out = {}
    print('   way        length  measured  biggest correction of the seed')
    for wid, c in DECKS.items():
        L, off = lines[wid], c.get('off', 0.0)
        if c.get('xyz'):
            c = {**c, 'guess': True, 'seed': [(s, q[2]) for s, q in zip(L.s, c['xyz'])]}
        ext = c.get('ext', (0, 0))
        s0, s1 = -ext[0], L.s[-1] + ext[1]
        if c.get('guess'):
            S = np.array([a for a, _ in c['seed']], float)
            Y, share, corr = np.array([b for _, b in c['seed']], float), 0.0, 0.0
        else:
            S, Y0, Y = measure(L, c['seed'], off)
            if c.get('skip'):
                Y[(S >= c['skip'][0]) & (S <= c['skip'][1])] = np.nan
            ok = np.isfinite(Y)
            share, corr = float(ok.mean()), float(np.nanmax(np.abs(Y - Y0))) if ok.any() else 0.0
            Y = Y0 + (np.interp(S, S[ok], (Y - Y0)[ok]) if ok.sum() > 1 else 0.0)
            Y = np.convolve(np.pad(Y, 1, mode='edge'), [0.25, 0.5, 0.25], mode='valid') if len(Y) > 8 else Y
        # the stations wanted: the seed's breaks and the nodes, then only what the line needs
        ks = [s for s in L.s if s0 <= s <= s1]
        g = np.unique(np.round(np.r_[S[(S >= s0) & (S <= s1)], ks, s0, s1], 3))
        yg = np.interp(g, S, Y)
        inner = [k for k, s in enumerate(L.s) if s0 + 0.02 < s < s1 - 0.02]
        first = nodes[wid][0]
        last = nodes[wid][-1] if s1 >= L.s[-1] - 0.02 or not inner or L.s[inner[-1]] < s1 - 0.3 else nodes[wid][inner.pop()]
        pts = []
        for i in thin(g, yg, [L.s[k] for k in inner] + [s0, s1]):
            p, n, _ = L.at(g[i])
            j = [k for k in inner if abs(L.s[k] - g[i]) < 0.02]
            nid = first if i == 0 else last if i == len(g) - 1 else nodes[wid][j[0]] if j else 0
            nid = 0 if 0 < i < len(g) - 1 and nid in (first, last) else nid
            q = p + (move[nid] if nid in move else n * (off if nid not in road else 0))
            pts.append([round(float(q[0]), 1), round(float(q[1]), 1), round(float(yg[i]), 2), int(nid)])
        # vertices closer than 0.4 m to an OSM node say nothing new
        pts = [q for k, q in enumerate(pts) if q[3] or k in (0, len(pts) - 1)
               or min(math.dist(q[:2], r[:2]) for r in pts if r[3]) > 0.4 or not any(r[3] for r in pts)]
        e = {'pts': pts, 'ends': list(c.get('ends', ('', ''))), 'src': 'guess' if DECKS[wid].get('guess') else 'laser', 'why': c['why']}
        if c.get('w'):
            e['width'] = c['w']
        if c.get('par'):
            e['parapet'] = c['par']
        if c.get('solid'):
            e['solid'] = c['solid']
        for k in ('split', 'piers', 'tower'):
            if c.get(k) is not None:
                e[k] = c[k]
        out[wid] = surveyed.ashore(e, *c['land']) if c.get('land') else e
        print(f'{wid:>11} {L.s[-1]:7.1f} {100 * share:7.0f} %  {corr:6.2f}   {len(pts)} pts  {pts[0][2]} .. {pts[-1][2]}')
    # the other bridges: their line as built, where the survey confirms it (only for the test)
    check = {}
    for w in json.load(open(os.path.join(OUT, 'roads.json')))['ways']:
        if not w.get('bridge') or not w.get('ys') or w['id'] in DECKS or w['id'] not in osm:
            continue
        P = np.reshape(w['pts'], (-1, 2))
        if len(P) < 2 or np.hypot(*np.diff(P, axis=0).T).min() < 0.05 or np.abs(P[:, 0]).max() > 1240 or np.abs(P[:, 1]).max() > 1490:
            continue
        L = Line(P)
        if L.s[-1] < 6:
            continue
        S, Y0, Y = measure(L, list(zip(L.s, w['ys'])), 0.0, step=2.0)
        ok = np.isfinite(Y)
        if ok.mean() > 0.6:
            check[w['id']] = [[round(float(v), 2) for v in (*L.at(s)[0], y)] for s, y in zip(S[ok], Y[ok])]
    print('confirmed as built:', len(check))
    with open(os.path.join(HERE, 'deck_survey.json'), 'w') as f:
        f.write('{\n"source": "swissSURFACE3D 2025 laser points (swisstopo), written by deck_survey.py",\n"decks": {\n')
        f.write(',\n'.join(f'"{k}": {json.dumps(v)}' for k, v in out.items()))
        f.write('\n},\n"confirmed": {\n' + ',\n'.join(f'"{k}": {json.dumps(v)}' for k, v in check.items()) + '\n}\n}\n')


if __name__ == '__main__':
    main()
