"""Walls in the north-west of the map (x < -254, z < -588) on the classified laser points of 2025 (w19). build.py joins them to its lists (join()).

    .venv/bin/python -W ignore pipeline/walls/northwest.py <folder with pts.npy, cls.npy, off.npy> [name ...]      # -> northwest_faces.json

A list of all steps beside streets that have no wall, or one off its step (steps.py, check.py, terrain/ground_check.py), gave the places; SEEDS holds
a rough line along each. measure() finds the face on it every metre: the cut across the line with the largest step between the ground points 0.9 m
on both sides, both of them level. follow() goes on from both ends for as long as the step does. The file has (x, z, ground at the foot, ground on
top), the low side on the right. Reading it needs no raw data. The mapped lines lay up to 2 m off, the ways' levels were read across them, and at
bridge ends the ground fell away in front of the deck (their ends: DECK_PART in pipeline/roads/build_roads.py)."""
import json
import math
import os
import sys

import numpy as np

from even import straight  # noqa: E402

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'northwest_faces.json')
FACES = json.load(open(FILE)) if os.path.exists(FILE) else {}
# name: (rough line, m it is followed at most past each end, box (x0, z0, x1, z1) it stays in)
SEEDS = {
    'clochetons': ([(-1089.6, -1289.0), (-1060.5, -1260.0)], 60, None),            # Avenue d'Echallens over the Chemin des Clochetons
    'beaulieu-ecole': ([(-782.8, -1459.8), (-819.5, -1480.2)], 25, None),
    'pre-du-marche': ([(-320.2, -1148.7), (-323.2, -1163.4)], 25, None),
    'pre-du-marche-cour': ([(-292.3, -1182.0), (-295.7, -1178.0)], 25, None),
    'cotes-montbenon': ([(-391.4, -716.4), (-412.1, -721.2)], 8, None),            # along the pavement of the Avenue Jean-Jacques-Mercier
    'vigie': ([(-815.2, -839.3), (-822.3, -842.3)], 25, (-856, -857, -809, -834)),
    'vigie-ouest': ([(-874.0, -826.8), (-877.5, -821.8)], 25, None),
    'vigie-escalier': ([(-866.5, -858.9), (-871.5, -858.9), (-877.6, -860.4)], 0, None),
    'vigie-escalier-o': ([(-878.0, -860.8), (-878.1, -864.0)], 25, None),
    'collonges': ([(-1040.0, -1295.2), (-1025.0, -1282.2)], 25, (-1047, -1302, -1017, -1263)),
    'minoteries': ([(-929.2, -1224.3), (-933.0, -1227.6)], 60, None),              # with three footbridges on it
    'minoteries-e': ([(-912.0, -1210.7), (-905.5, -1205.2)], 60, None),
    'recordon-mur': ([(-1102.0, -608.8), (-1099.1, -610.0)], 60, None),
    'croisettes-mur': ([(-514.1, -575.6), (-511.9, -582.3)], 25, None),
    'boston-escalier': ([(-921.5, -1145.3), (-918.1, -1143.0)], 25, None),         # the stair beside boston-echallens: on the street's side ...
    'boston-escalier-bas': ([(-925.2, -1146.3), (-923.5, -1144.9), (-921.5, -1143.4), (-919.6, -1142.0)], 0, None),      # ... and on the park's
    'france-cour': ([(-1023.1, -1067.8), (-1018.0, -1069.6)], 25, None),
    'france-passage': ([(-1038.2, -1082.0), (-1035.3, -1081.4)], 0, None),
    'maupas-coin': ([(-837.5, -1192.7), (-846.0, -1201.4)], 25, None),
    'clochetons-escalier-o': ([(-1033.8, -1403.2), (-1031.0, -1400.7)], 0, None),
    'valency-mur': ([(-892.3, -661.7), (-889.4, -662.6)], 25, None),
    'morges-mur': ([(-1132.3, -1115.8), (-1111.2, -1100.1)], 25, None),
    'vaux-haut': ([(-942.0, -1032.6), (-936.0, -1031.2), (-932.0, -1030.3)], 40, None),
    'vaux-entre': ([(-944.3, -1041.0), (-944.5, -1035.0)], 14, None),
    'reservoir-s': ([(-1109.0, -991.4), (-1097.0, -990.8)], 60, None),
    'geneve-cour': ([(-625.8, -974.5), (-628.8, -970.5), (-628.8, -963.8)], 0, None),
    'geneve-cour-e': ([(-627.6, -962.2), (-624.0, -960.0), (-620.0, -958.6)], 12, None),
    'couvaloup': ([(-853.2, -1299.0), (-849.0, -1305.4), (-846.0, -1308.6)], 25, None),   # car park over the lane that ends below it
    'grand-chene-bas': ([(-324.5, -653.0), (-318.0, -650.9), (-311.0, -648.8)], 40, None),
    'grand-chene-haut': ([(-326.0, -650.3), (-321.0, -648.2), (-313.0, -644.0), (-306.0, -641.0)], 20, None),
    'ruchonnet': ([(-841.0, -801.5), (-838.8, -803.0), (-834.5, -804.9), (-830.0, -805.2)], 0, None),
    'maupas-rampe-o': ([(-404.0, -1464.0), (-401.3, -1468.0)], 25, None),
    'maupas-rampe-e': ([(-399.5, -1468.5), (-398.6, -1465.0)], 25, None),
    'rampe-geneve-o': ([(-585.6, -871.5), (-584.6, -874.0), (-582.9, -878.0)], 25, None),
    'rampe-geneve-e': ([(-580.5, -870.5), (-579.3, -874.0)], 25, None),
    'collonges-bas': ([(-983.0, -1401.0), (-983.0, -1397.8), (-981.1, -1396.2), (-981.0, -1393.5), (-983.0, -1391.8), (-985.0, -1389.8), (-987.0, -1387.8)], 0, None),
    'collonges-escalier': ([(-986.0, -1411.0), (-983.0, -1408.0), (-980.0, -1405.0), (-977.5, -1403.0), (-975.2, -1401.0)], 10, None),
    'collonges-jardin': ([(-961.5, -1409.0), (-965.0, -1405.0), (-965.2, -1402.0), (-967.0, -1399.0), (-969.0, -1397.2), (-973.0, -1396.2), (-975.0, -1395.4), (-977.0, -1393.2)], 0, None),
    'recordon-cour': ([(-1101.9, -784.5), (-1101.7, -775.8)], 0, None),
    'recordon-cour-n': ([(-1100.6, -774.4), (-1097.5, -775.4)], 0, None),
    'croisettes-cour': ([(-491.2, -600.0), (-491.6, -596.0), (-493.0, -594.0)], 10, None),
    'tunnel-nord': ([(-299.0, -1453.3), (-286.0, -1444.0)], 25, None),
    'tunnel-nord-bas': ([(-284.9, -1440.5), (-283.0, -1437.5), (-284.5, -1434.0), (-282.5, -1431.0), (-279.5, -1429.2)], 0, None),
    'echallens-passage': ([(-816.3, -1116.2), (-813.4, -1120.8)], 0, None),
    'tivoli-haut': ([(-952.8, -651.4), (-950.2, -651.4), (-949.5, -652.6), (-945.0, -652.8), (-943.5, -654.0), (-937.0, -654.4)], 25, None),
    'tivoli-bas': ([(-950.2, -649.2), (-949.0, -649.8), (-943.0, -650.8), (-938.0, -652.0)], 25, None),
    'couvaloup-cour': ([(-818.7, -1279.0), (-818.8, -1275.8), (-820.2, -1273.8), (-821.8, -1272.0), (-823.5, -1270.7), (-825.2, -1271.2), (-827.0, -1272.9), (-829.0, -1274.0)], 10, None),
    'collonges-cour': ([(-1018.4, -1271.5), (-1024.2, -1264.0)], 8, None),
    'boston-parc-o': ([(-952.0, -1114.6), (-943.8, -1111.6)], 5, (-960, -1120, -942.3, -1105)),
    'echallens-coin': ([(-1063.3, -1322.5), (-1061.3, -1324.8)], 10, None),
}
# Read off by hand, where a wall turns every few metres
HAND = {
    # Rue de Genève: three terraces of 1 m drawn as one face, on the middle one
    'geneve-nord': [(-653.2, -953.6, 478.8, 490.1), (-645.5, -950.1, 479.1, 490.1), (-641.5, -948.9, 479.2, 490.1), (-636.0, -947.5, 479.3, 490.1), (-634.3, -947.0, 479.3, 490.1)],
    # ... and on from the abutment of the Pont Chauderon (chauderon-ne) round the corner to that street
    'chauderon-ne-cour': [(-712.2, -990.5, 478.8, 491.4), (-711.2, -988.9, 478.6, 491.2), (-709.8, -987.4, 478.5, 490.2), (-708.3, -986.2, 478.5, 490.1), (-708.3, -983.0, 478.4, 490.2),
                          (-709.7, -981.4, 478.3, 490.2), (-709.8, -976.9, 477.8, 490.0), (-705.4, -975.9, 478.2, 490.1)],
    # on under the Pont Chauderon, to where the slope begins
    # under the Pont Chauderon the yard on its east side goes on, level, to a wall of 9 m along its west side; the arch of the m1 is open from the west (the survey of 2021 has a slope there)
    'chauderon-pont': [(-725.28, -954.73, 477.7, 479.7), (-731.46, -956.96, 477.5, 479.7), (-737.88, -957.73, 477.2, 479.8), (-748.09, -959.89, 476.2, 479.9), (-750.84, -960.49, 471.7, 479.9), (-751.63, -958.41, 470.3, 479.9),
                       (-766.79, -927.95, 470.2, 479.9), (-777.59, -906.5, 470.2, 479.9), (-779.42, -902.94, 470.2, 479.3), (-791.18, -879.74, 470.3, 479.2), (-792.53, -877.06, 470.4, 479.6),
                       (-805.1, -852.36, 470.4, 479.6), (-804.16, -851.17, 471.4, 479.6), (-806.56, -846.78, 471.4, 479.6)],
    'vigie-pont': [(-808.4, -834.4, 471.5, 479.6), (-809.3, -833.8, 471.6, 479.6), (-810.4, -834.2, 471.6, 479.6), (-810.5, -835.9, 471.9, 479.7), (-812.3, -836.5, 471.8, 479.8)],
    # the front over the Rue de Genève steps back by 1 m at a corner
    'reservoir': [(-1110.18, -1020.08, 460.41, 462.3), (-1109.91, -1018.99, 459.98, 462.3), (-1110.2, -1017.01, 458.67, 462.3), (-1110.57, -1016.02, 458.34, 462.25), (-1110.58, -1014.02, 456.94, 462.2), (-1110.86, -1012.01, 455.98, 462.2),
                  (-1110.8, -1009.0, 454.3, 462.2), (-1111.45, -1008.6, 454.25, 462.2), (-1111.5, -1003.0, 453.2, 462.2), (-1112.5, -1002.0, 450.5, 462.2), (-1112.5, -998.0, 448.05, 462.2), (-1112.5, -994.0, 447.15, 462.2), (-1112.9, -992.0, 446.75, 462.2)],
    # round the corner, along the front of the house over the Vigie
    'vigie-ouest-n': [(-879.4, -820.7, 472.1, 483.3), (-881.5, -820.2, 472.1, 483.5), (-884.6, -820.1, 472.1, 483.5)],
    # the wall over the steps ends where the terrace comes down to them; the steps' own wall over the tracks is `vigie-voie` (bumps on ways: both were one line across the steps)
    'vigie-escalier': [(-867.6, -858.6, 470.8, 471.5), (-868.6, -858.35, 470.3, 471.6), (-869.58, -858.55, 469.5, 471.5), (-872.56, -859.42, 467.83, 471.49), (-873.59, -859.52, 467.3, 471.55),
                       (-875.6, -859.96, 467.17, 471.49), (-877.49, -860.84, 467.21, 470.62)],
    'vigie-voie': [(-863.9, -859.35, 469.0, 471.3), (-865.2, -859.85, 468.7, 471.3), (-866.7, -860.35, 468.65, 471.25), (-867.5, -860.7, 468.6, 470.6), (-868.6, -860.9, 468.4, 470.0), (-869.4, -861.2, 468.2, 469.4)],
    # on round the foot of the garage ramp to where the path beside it comes down to its level
    'maupas-rampe-e': [(-400.03, -1468.36, 530.04, 533.11), (-398.86, -1466.8, 530.05, 533.07), (-398.55, -1465.01, 530.19, 532.81), (-398.95, -1464.5, 530.25, 532.6), (-399.5, -1463.8, 530.35, 532.2),
                       (-400.2, -1463.0, 530.45, 531.7), (-400.7, -1462.1, 530.6, 531.25)],
    'croisettes-est': [(-486.8, -617.0, 486.5, 489.5), (-486.8, -615.2, 486.1, 489.5), (-483.8, -615.2, 486.1, 489.3), (-483.8, -611.0, 486.1, 489.1), (-485.3, -610.9, 486.0, 489.1), (-485.3, -608.1, 486.0, 489.1),
                       (-491.2, -607.9, 485.1, 488.8), (-491.2, -604.7, 484.6, 489.0), (-487.2, -604.5, 484.8, 489.0), (-486.9, -603.2, 484.8, 489.0), (-482.4, -603.2, 484.9, 489.1), (-482.2, -601.8, 484.9, 489.2), (-479.3, -601.7, 484.9, 489.2)],
    # the stair down beside the Place Chauderon, open at its upper end
    'chauderon-escalier-o': [(-715.9, -1033.0, 491.9, 492.5), (-715.9, -1030.0, 490.2, 492.4), (-715.9, -1027.6, 489.0, 492.2), (-719.5, -1027.6, 489.0, 492.3), (-719.5, -1030.0, 490.2, 492.4), (-719.5, -1033.0, 491.9, 492.6)],
}


FACES = {**{n: straight(q) for n, q in FACES.items()}, **HAND}
for _a, _b in (('minoteries', 'minoteries-e'), ('reservoir', 'reservoir-s'), ('vigie', 'vigie-pont'), ('vigie-ouest', 'vigie-ouest-n'), ('recordon-cour', 'recordon-cour-n')):      # one wall: past the first of three bridges, round a corner
    if _a in FACES and _b in FACES:
        _p, _q = FACES[_a], FACES.pop(_b)
        FACES[_a] = _p + _q if math.dist(_p[-1][:2], _q[0][:2]) < math.dist(_q[-1][:2], _p[0][:2]) else _q + _p
RAIL = {'clochetons', 'chauderon-pont', 'cotes-montbenon', 'vigie', 'vigie-escalier', 'vigie-voie', 'vigie-escalier-o', 'minoteries', 'boston-escalier', 'reservoir', 'couvaloup', 'geneve-nord', 'collonges-cour', 'maupas-rampe-o',
        'maupas-rampe-e', 'rampe-geneve-o', 'rampe-geneve-e', 'chauderon-escalier-o', 'collonges-escalier'}      # people walk on top: a railing stands on them
MOVED = {1333223173, 46882059}                  # the mapped lines they replace


def join(spots, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py."""
    taken = ({name for name, _ in spots} | set(levels)) & set(FACES)
    assert not taken, f'two walls of one name: {taken}'
    for name, pts in FACES.items():
        spots.append((name, [tuple(p[:2]) for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(FACES)
    fine |= set(FACES)
    moved |= MOVED


def without_notches(Q, near=4.5, least=0.3):
    """A dip in the top or a bump at the foot, a few metres long and with higher (lower) ground on both sides along the wall, is a car, a bush or a gap in the points."""
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q[:, :2], axis=0).T))]
    out = Q.copy()
    for c, up in ((2, -1), (3, 1)):
        for k in range(1, len(Q) - 1):
            a, b = Q[(s < s[k]) & (s > s[k] - near), c] * up, Q[(s > s[k]) & (s < s[k] + near), c] * up
            if len(a) and len(b) and Q[k, c] * up < min(a.max(), b.max()) - least:
                out[k, c] = min(a.max(), b.max()) * up
    return out


def beside_ends(name, pts, spots, near=0.8):
    """Where a bridge ends on one of these walls its abutment is the wall (build.py, abutments()): (points with the abutment's corners, which stay)."""
    from shapely.geometry import LineString, Point
    keep = [True] * len(pts)
    if name not in FACES:
        return pts, keep
    line = LineString(pts)
    for n, g in spots:
        if not str(n).startswith('culee-') or line.distance(LineString(g)) > near:
            continue
        a, b = sorted(line.project(Point(q)) for q in (g[0], g[-1]))
        if b - a < 0.5 or max(line.distance(Point(q)) for q in (g[0], g[-1])) > near:
            continue
        s = [line.project(Point(q)) for q in pts]
        new = sorted([(v, tuple(q), k) for v, q, k in zip(s, pts, keep)] + [(v, line.interpolate(v).coords[0], True) for v in (a, b)])
        pts, keep = [q for _, q, _ in new], [k and not a + 0.01 < v < b - 0.01 for v, _, k in new]
    return pts, keep


# ---- measuring
DS, HALF, SIDE, LEAST, EVEN = 1.0, 0.6, 0.9, 0.8, 0.3      # m: between stations; half a station's width; read on both sides of the face; least step; so level both are


class Laser:
    X0, Z0, C, NX = -1260., -1510., 5., 504

    def __init__(self, folder):
        self.p, self.k, self.o = (np.load(os.path.join(folder, f), mmap_mode='r') for f in ('pts.npy', 'cls.npy', 'off.npy'))

    def ground(self, x0, z0, x1, z1):
        out = []
        for j in range(int((z0 - self.Z0) // self.C), int((z1 - self.Z0) // self.C) + 1):
            a, b = (j * self.NX + int((x - self.X0) // self.C) for x in (x0, x1))
            s = slice(self.o[a], self.o[b + 1])
            p, k = np.asarray(self.p[s]), np.asarray(self.k[s])
            out.append(p[k == 2])
        return np.concatenate(out)

    def face(self, q, t, reach, pull=0.0):
        """The largest step across the line at q (direction t): (x, z, level on the right, level on the left, share of the points that are level) or None."""
        n = np.array([-t[1], t[0]])
        g = self.ground(q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4)
        d = g[:, :2] - q
        s, u = d @ t, d @ n
        m = (np.abs(s) < HALF) & (np.abs(u) < reach + 1.3)
        u, y, best = u[m], g[m, 2], None
        for e in np.arange(-reach, reach + .01, .05):
            l, r = y[(u < e) & (u > e - SIDE)], y[(u >= e) & (u < e + SIDE)]
            if len(l) < 4 or len(r) < 4:
                continue
            a, b = np.median(l), np.median(r)
            w = ((np.abs(l - a) < EVEN).sum() + (np.abs(r - b) < EVEN).sum()) / (len(l) + len(r))
            v = (a - b if pull else abs(a - b)) * w * w - pull * abs(e)
            if best is None or v > best[0]:
                best = (v, e, b, a, w)
        if best is None or abs(best[3] - best[2]) < LEAST:
            return None
        return np.array([q[0] + n[0] * best[1], q[1] + n[1] * best[1], best[2], best[3], best[4]])


def resample(line):
    L = np.asarray(line, float)
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]
    q = np.linspace(0, s[-1], max(2, round(s[-1] / DS) + 1))
    return np.column_stack([np.interp(q, s, L[:, 0]), np.interp(q, s, L[:, 1])])


def steady(Q):
    """A single station off the line of its neighbours (a post, a bush) goes back onto it."""
    Q = np.asarray(Q, float).copy()
    for _ in range(2):
        for k in range(1, len(Q) - 1):
            M = (Q[k - 1] + Q[k + 1]) / 2
            if np.hypot(*(Q[k - 1] - Q[k + 1])[:2]) < 3.2 and (np.hypot(*(Q[k] - M)[:2]) > .35 or np.abs(Q[k] - M)[2:4].max() > .4):
                Q[k] = M
    return Q


def fewest(Q, exz=0.13, ey=0.15):
    """The fewest points that keep the line within exz and its levels within ey."""
    keep = {0, len(Q) - 1}

    def go(a, b):
        if b - a < 2:
            return
        A, B, m = Q[a], Q[b], Q[a + 1:b]
        v = (B - A)[:2]
        f = np.clip(((m[:, :2] - A[:2]) @ v) / (v @ v + 1e-9), 0, 1)[:, None]
        e = np.maximum(np.hypot(*(m[:, :2] - A[:2] - f * v).T) / exz, np.abs(m[:, 2:4] - A[2:4] - f * (B - A)[2:4]).max(1) / ey)
        k = int(np.argmax(e))
        if e[k] > 1:
            keep.add(a + 1 + k)
            go(a, a + 1 + k)
            go(a + 1 + k, b)
    go(0, len(Q) - 1)
    return Q[sorted(keep)]


def trace(laser, line, most, box, houses):
    P = resample(line)
    T = np.gradient(P, axis=0)
    T /= np.hypot(*T.T)[:, None]
    m = [q for q in (laser.face(p, t, 1.2) for p, t in zip(P, T)) if q is not None]
    Q = np.array(m)[:, :4]
    if np.median(Q[:, 3] - Q[:, 2]) < 0:                                       # the low side on the right
        Q = Q[::-1][:, [0, 1, 3, 2]]
    Q = list(steady(Q))
    for _ in range(2):                                                         # on from its end, then from its start
        n = miss = 0
        flip = _ == 1
        while n < most and miss <= 2:
            t = (Q[-1] - Q[-min(4, len(Q))])[:2]
            t /= np.hypot(*t) + 1e-9
            q = Q[-1][:2] + t * (1 + miss) * DS
            if houses(q):
                break
            r = laser.face(q, -t if flip else t, 0.8, 0.25)
            if r is None or r[3] - r[2] < LEAST or r[4] < .55:
                miss += 1
                continue
            Q.append(r[:4])
            miss, n = 0, n + 1
        Q = Q[::-1]
    Q = steady(Q)
    if box:
        k = np.flatnonzero((Q[:, 0] >= box[0]) & (Q[:, 0] <= box[2]) & (Q[:, 1] >= box[1]) & (Q[:, 1] <= box[3]))
        Q = Q[k[0]:k[-1] + 1]
    return fewest(Q)


if __name__ == '__main__':
    import shapely
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'terrain'))
    from house_check import fronts
    G = [g for f in fronts()[1] for g in getattr(f, 'geoms', [f])]
    tree = shapely.STRtree(G)
    laser, out = Laser(sys.argv[1]), json.load(open(FILE)) if os.path.exists(FILE) else {}
    out = {k: v for k, v in out.items() if k in SEEDS}
    for name, (line, most, box) in SEEDS.items():
        if sys.argv[2:] and name not in sys.argv[2:]:
            continue
        Q = trace(laser, line, most, box, lambda q: len(tree.query(shapely.Point(q), predicate='intersects')) > 0)
        Q = without_notches(np.asarray(Q))
        out[name] = [[round(float(v), 2) for v in q] for q in Q]
        print(f"{name}: {sum(math.dist(a[:2], b[:2]) for a, b in zip(Q, Q[1:])):.0f} m, {len(Q)} points, step {np.median(Q[:, 3] - Q[:, 2]):.1f} m")
    open(FILE, 'w').write('{\n' + ',\n'.join(f'"{k}": {json.dumps(v, separators=(",", ":"))}' for k, v in out.items()) + '\n}\n')
