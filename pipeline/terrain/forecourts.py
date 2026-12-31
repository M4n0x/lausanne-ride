#!/usr/bin/env python3
"""Ground of the forecourts that a model draws and carries (w19: Palais de Rumine, Synagogue, Palais de justice, Tribunal federal, Piscine de Mon-Repos).

    .venv/bin/python pipeline/terrain/forecourts.py [--dry]

Last step of condition_corridors.py, and runnable on its own on the shipped height.bin (it sets fixed levels, so a second run changes nothing).
Stairs and terraces of the model are decks; the 2 m grid under them only has to stay below every one of their steps, and close to them, because
people of the map's paths are put on the ground. Around them the grid takes the half-metre survey again: the corridors of the paths over the
stairs had smeared them into a slope out into the square.
Also here: the level ring round the old turntable of the station (`_PIT`, w30). The pit itself is a pool without water that src/world/shore/layout.js cuts out
of the drawn ground (`turntablePool`); the corners round its rim have to lie at 447.2, or slopes of the grid stand up inside the cut.
"""
import json
import os
import re
import subprocess
import sys

import numpy as np
import shapely
from shapely.geometry import Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')
UNDER = 0.1          # m below the lowest step within REACH of a vertex
REACH = 2.9          # m: a triangle of the grid is that long
POLES = 24

# Palais de Rumine, in the frame of src/world/hero-palud/perron.js (u along the front, c outwards; same numbers there)
RUMINE = dict(
    o=(5.23, -1094.92), t=(-0.41357, 0.91047), n=(-0.91047, -0.41357),
    top=[(43.2, 17.5), (43.7, 18.4), (48, 18.75), (52, 19.3), (57, 19.45), (61, 19.0), (64.6, 18.4), (65.0, 17.5)],
    toe=[(37.3, 17.5), (37.9, 23.6), (45, 24.0), (52, 23.3), (57, 23.3), (62, 23.4), (70.9, 23.3), (71.3, 17.5)],
    levels=(503.8, 501.0), steps=17,
    # the outer strip of the landings: a deck carries them, the grid has to go down to the steps that begin at their foot
    strips=[(35.3, 41.0, 14.6, 17.5), (66.6, 73.3, 14.6, 17.5)],
    # level pieces u0, u1, c0, c1, y, in this order: under the terrace and the stairs along the facade (also inside the pavilion, whose floor would come
    # out through the front), the two landings, the terrace of the south wing up to its wall, the bed below it
    flat=[(40.9, 66.9, 4.0, 17.51, 503.6), (35.3, 40.6, 11.0, 14.6, 505.6), (67.0, 73.3, 7.0, 14.6, 505.6), (73.3, 76.4, 3.0, 11.6, 505.7),
          (73.5, 86.0, 12.6, 17.2, 501.65)],
    square=dict(u=(38.5, 73.0), c=(21.5, 27.0), y=lambda u, c: 501.02 - 0.0095 * (u - 55) - 0.01 * (c - 24)),
    survey=[(27.0, 38.4, 17.8, 34.0), (38.4, 90.0, 24.5, 34.0), (71.5, 90.0, 17.2, 34.0)],
)

# Terraces and flights of models that carry themselves: the grid must not come out through them. o, t, n as above (frame of the model), then
# [ring [(u, c), ...], (y at u = 0, c = 0; per m of u; per m of c)]: no vertex in the ring lies higher than this plane.
_ROUND = [(4.5 * np.cos(a), 3.0 + 4.5 * np.sin(a)) for a in np.linspace(np.pi, 0, 13)]
# axes of the tracks along the platforms of the station (track number: [(u, v), ...], u to the east along its building, v to the south), and the strip between two such lines
_AXIS = {
    1: [(-63, 21.8), (-40, 24.5), (-20, 26.9), (0, 29.2), (17, 30.5), (41, 31.5), (66, 31.6), (127, 31.1), (225, 31.2), (238, 31.6), (250, 32.4), (260, 33.7), (270, 35.3), (280, 37.1), (290, 39.5),
        (300, 42.4), (310, 45.9), (320, 49.6), (330, 53.8), (340, 58.7), (350, 63.9), (360, 69.8), (370, 76.2), (380, 83.2)],
    3: [(-100, 26.6), (-80, 28.9), (-40, 33.6), (0, 38.1), (20, 40.0), (44, 40.8), (69, 40.7), (106, 40.0), (190, 39.4), (230, 39.8), (240, 40.5), (250, 41.5), (260, 43.0), (270, 45.1), (280, 47.4), (290, 50.2),
        (300, 53.6), (310, 57.4), (320, 61.6), (332, 67.4)],
    4: [(-100, 35.8), (-80, 38.2), (-40, 42.9), (0, 47.4), (190, 50.5), (230, 50.5), (240, 51.1), (250, 52.0), (260, 53.5), (270, 55.3), (280, 57.2), (290, 59.8), (300, 62.8), (310, 66.2), (320, 70.2), (332, 75.4)],
    5: [(-102, 40.2), (-80, 42.7), (-40, 47.4), (0, 51.9), (190, 55.0), (230, 55.2), (240, 55.6), (250, 56.5), (260, 57.9), (270, 59.8), (280, 61.7), (290, 64.3), (304, 69.0)],
    6: [(-102, 47.9), (-90, 50.2), (-60, 54.6), (-20, 59.8), (0, 62.1), (190, 66.2), (240, 66.1), (250, 66.4), (260, 67.0), (270, 68.3), (280, 69.8), (290, 71.4), (304, 74.9)],
    7: [(-60, 59.2), (-20, 63.9), (0, 66.2), (190, 70.4), (240, 70.6), (260, 71.2), (270, 72.4), (280, 74.1), (290, 76.1), (300, 78.6)],
    8: [(-60, 64.8), (-50, 67.4), (-40, 69.6), (-20, 73.0), (0, 76.0), (20, 79.5), (57, 80.9), (190, 80.1), (260, 79.9), (270, 80.8), (280, 81.9), (290, 83.2), (300, 84.9)],
}
# behind platform 1, east of the building: over the siding, up to the wall of the post office and, from u 334 on, to the foot of the car park 8 m above
_BEHIND = [(232, 18.5), (240, 18.8), (250, 19.3), (260, 20.3), (270, 21.7), (280, 23.6), (290, 26.2), (300, 29.1), (310, 32.6), (320, 37.0), (326, 40.0), (332, 43.5), (334, 47.2), (338, 49.7), (344, 52.6), (350, 56.4),
           (356, 60.0), (362, 64.6), (368, 68.8), (374, 73.7), (380, 78.7)]


def _along(A, B, u0, u1, da, db):
    """Ring from u0 to u1 between the lines A (moved by da) and B (moved by db)"""
    us = sorted({u0, u1, *[u for L in (A, B) for u, _ in L if u0 < u < u1]})
    side = lambda L, d: [(u, float(np.interp(u, *zip(*L))) + d) for u in us]
    return side(A, da) + side(B, db)[::-1]


CAPS = [
    # Synagogue (src/world/hero-palud/synagogue.js): round terrace and strip along the front, 3.7 m over the street; stairs on both sides
    dict(name='Synagogue', o=(280.34, -230.89), t=(-0.8192, 0.5736), n=(-0.5736, -0.8192), caps=[
        ([(-4.5, -1.6), (-4.5, 1.0)] + _ROUND + [(8.8, 3.2), (10.9, 1.3), (10.9, 0.8), (8.2, 0.8), (8.2, -1.0)], (474.1, 0, 0)),
        ([(8.6, -4.4), (8.6, 1.0), (11.0, 1.0), (11.0, -4.4)], (476.9, 0, 0.606)),
        ([(-8.2, 2.0), (-8.2, 4.8), (-4.3, 4.8), (-4.3, 2.0)], (479.5, 0.487, 0))]),
    # Palais de justice de Montbenon (src/world/hero-palud/justice.js): landing and the stairs before it
    dict(name='Palais de justice', o=(-547.545, -700.117), t=(0.95106, 0.309), n=(-0.309, 0.95106), caps=[
        ([(-8.4, -1), (-8.4, 5.9), (8.4, 5.9), (8.4, -1)], (493.05, 0, 0)),
        ([(-8.2, 5.9), (-8.2, 11.2), (8.2, 11.2), (8.2, 5.9)], (493.05 + 0.3575 * 5.9, 0, -0.3575))]),
    # Tribunal federal (src/world/hero-palud/tribunal.js): floor of the portico and the stairs before it
    dict(name='Tribunal federal', o=(783.795, -591.875), t=(0.81669, 0.57707), n=(-0.57707, 0.81669), caps=[
        ([(-9.8, -1), (-9.8, 6.95), (9.8, 6.95), (9.8, -1)], (530.4, 0, 0)),
        ([(-9.8, 6.95), (-9.8, 14.3), (9.8, 14.3), (9.8, 6.95)], (530.3 + 0.414 * 6.95, 0, -0.414))]),
    # Piscine de Mon-Repos (src/world/hero-palud/piscine.js): one looks through its glass onto the floor of the hall, 512.12; the terrace of the restaurant
    dict(name='Piscine de Mon-Repos', o=(511.88, -616.37), t=(0.85154, 0.52428), n=(-0.52428, 0.85154), caps=[
        ([(-23.6, -25.6), (-23.6, -18.0), (-29.5, -18.0), (-29.5, 0.4), (-25.2, 0.4), (-25.2, 27.5), (25.0, 27.5), (25.0, -25.6)], (511.6, 0, 0))]),
    dict(name='Piscine de Mon-Repos, terrace', o=(468.71, -651.17), t=(0.85154, 0.52428), n=(-0.52428, 0.85154), caps=[
        ([(-7.4, -7.4), (-7.4, 8.1), (6.4, 8.1), (6.4, -7.4)], (517.85, 0, 0))]),
    # Saint-Laurent (src/world/hero-palud/landmarks.js, SL_PLAN): the ground had climbed over the lower steps
    dict(name='Saint-Laurent', o=(-243.5, -906.7), t=(-0.05916, 0.99825), n=(-0.99825, -0.05916), caps=[
        ([(0.4, -1.0), (0.4, 3.5), (13.1, 3.5), (13.1, -1.0)], (499.8, 0, 0)),
        ([(0.4, 3.5), (0.4, 5.0), (13.1, 5.0), (13.1, 3.5)], (499.8 + 0.5424 * 3.5, 0, -0.5424)),
        ([(0.4, 5.0), (0.4, 8.6), (13.1, 8.6), (13.1, 5.0)], (498.45, 0, 0))]),
    # Piscine de Montchoisi (w24, src/world/hero-palud/montchoisi-plan.js): decks and water are drawn and carried by the model, water at 417.2
    dict(name='Piscine de Montchoisi', o=(-34.7, 360.8), t=(0.79282, 0.60945), n=(-0.60945, 0.79282), caps=[
        ([(-6.5, -1.0), (-6.5, 48.3), (65.5, 48.3), (65.5, -1.0)], (416.9, 0, 0))]),
    # Yard of the station (w30), in the frame of its building (public/data/hero-gare/gare.json). No laser gets under the roofs over the platforms: the survey bridged the big hall from
    # platform to platform, and the tracks in between lay 0.4 to 0.75 m too high. Outside, the platforms themselves are in the grid and buried the rails beside them. In 2025 all beds
    # lie between 446.82 and 447.03, as far as the laser sees them; here nothing is higher. The platforms are drawn and carried by src/world/rail and src/world/hero-gare.
    dict(name='Gare, yard', o=(-470.4, -349.578), t=(0.976378, 0.216067), n=(-0.216067, 0.976378), reach=400, caps=[
        (_along(_AXIS[3], _AXIS[8], -6, 196, -1.0, 1.0), (446.93, 0, 0)),
        *[(_along(_AXIS[a], _AXIS[b], u0, u1, 0.3, -0.3), (446.95, 0, 0)) for a, b, w, e in ((3, 4, -96, 331), (5, 6, -101, 303), (7, 8, -57, 300)) for u0, u1 in ((w, -6), (196, e))],
        # the building: from the square up to platform 1, whose asphalt lies at 447.53 to 447.64
        ([(-1.0, -1.0), (-1.0, 22.05), (216.0, 22.05), (216.0, -1.0)], (447.46, 0, 0.003)), ([(-1.0, 22.05), (-1.0, 23.4), (232.0, 23.4), (232.0, 22.05)], (447.5, 0, 0)), ([(-9.0, 16.5), (-9.0, 20.0), (-1.0, 23.4), (-1.0, 16.5)], (447.45, 0, 0)),
        # platform 1; east of the building from the siding behind it
        (_along([(-63, 14.7), (-60.2, 14.7), (-60, 11.9), (-40, 14.8), (-6, 18.8), (-1, 23.4), (232, 23.4)], _AXIS[1], -63, 232, 0, -0.4), (446.95, 0, 0)),
        (_along(_BEHIND, _AXIS[1], 232, 379, 0, -0.4), (446.95, 0, 0))]),
]

# Open-air pools (w24, src/world/water/pools-plan.js: one JSON record per line): the ground stays under their water, 0.1 m below the rim;
# `cells`: all corners of every grid cell the outline touches, or the grid climbs through the water along the edge
POOLS = [json.loads(m) for m in re.findall(r'^\s*(\{"id".*\}),$', open(os.path.join(ROOT, 'src', 'world', 'water', 'pools-plan.js')).read(), re.M)]
CAPS += [dict(name=f"pool {p['id']}", o=tuple(p['ring'][0]), t=(1, 0), n=(0, 1), caps=[([(x - p['ring'][0][0], z - p['ring'][0][1]) for x, z in p['ring']], (p['rim'] - 0.18, 0, 0))], cells=True) for p in POOLS]


# Fronts of models set back from the outline of the survey: the ground under the house fell off behind them, and the bilinear grid drew it out through the
# front (1.3 m deep before the windows of the Parlement). In the ring no vertex lies lower than the plane.
FLOORS = [
    # Parlement (src/world/hero-palud/parlement.js): from the low wall to the corner, up to 3 m in; its steps begin at 541.75
    dict(name='Parlement', o=(105, -1130), t=(-0.94303, -0.33271), n=(0.33271, -0.94303), floors=[
        ([(-12.2, -3.0), (-12.2, 1.9), (11.9, 1.9), (11.9, -3.0)], (541.45, -0.005, 0))]),
    # Notre-Dame du Valentin (src/world/hero-palud/notredame.js): its terrace, 511.15. The laser looks 2.6 m down into a slot between two parts of the house below
    dict(name='Notre-Dame', o=(-213.8, -1038.8), t=(0.64947, -0.76038), n=(0.76038, 0.64947), floors=[
        ([(3.0, 2.0), (3.0, 9.5), (15.0, 9.5), (15.0, 2.0)], (511.05, 0, 0))]),
]

# Landing between the wide steps and the portico of the Tribunal federal (w20, report 148): even to 2 cm in the laser. The drive mapped across it had left bumps of 12 cm, bright
# and dark triangles in the low sun along the top step. Every vertex lies on the plane.
_LANDING = [([(-20.2, 14.3), (-20.2, 23.2), (20.2, 23.2), (20.2, 14.3)], (528.075, 0, -0.019))]
_LANDING = dict(name='Tribunal federal, landing', o=(783.795, -591.875), t=(0.81669, 0.57707), n=(-0.57707, 0.81669), caps=_LANDING, floors=_LANDING)
CAPS.append(_LANDING); FLOORS.append(_LANDING)

# The old turntable on the museums' square (w30, src/world/hero-gare/turntable-plan.js): its rim lies level with the asphalt round it. The survey has the pit without its wall, a slope out into the
# square, and later a hall over it. The pit itself is an opening in the ground (groundPools). Every vertex to 14.3 m from its pivot lies on the plane.
_PIT = [([(14.3 * np.cos(a), 14.3 * np.sin(a)) for a in np.arange(24) * np.pi / 12], (447.2, 0, 0))]
_PIT = dict(name='Gare, old turntable', o=(-535.69, -385.35), t=(0.99087, -0.13485), n=(0.13485, 0.99087), caps=_PIT, floors=_PIT)
CAPS.append(_PIT); FLOORS.append(_PIT)

# The yard behind the art museum, between its wall and the low wall along the tracks (w30; frame of src/world/hero-lakeside/mcba.js): level to 1 cm in the laser of 2025, 447.12.
# The survey of 2021 has it with the bumps of the building years, a wavy line along the foot of the brick wall.
_YARD = [([(101.3, -1.5), (101.3, 10.0), (147.5, 10.0), (147.5, -1.5)], (447.12, 0, 0))]
_YARD = dict(name='Plateforme 10, yard behind the museum', o=(-744.5, -437.5), t=(0.94552, 0.32557), n=(-0.32557, 0.94552), caps=_YARD, floors=_YARD, reach=160)      # (reach: how far from the origin the steps below look; the yard lies 101 m and more along the museum)
CAPS.append(_YARD); FLOORS.append(_YARD)


def rings():
    """The areas of CAPS and FLOORS on the map: what the model draws there hides the survey, no later step may go by it (fronts.py)."""
    out = []
    for P in CAPS + FLOORS:
        o, t, n = (np.array(P[k]) for k in 'otn')
        out += [Polygon([tuple(o + u * t + c * n) for u, c in ring]) for ring, _ in P.get('caps', []) + P.get('floors', [])]
    return out


def floor(H, meta, log=print):
    H = H.copy(); res = meta['res']
    jj, ii = np.mgrid[0:H.shape[0], 0:H.shape[1]]
    X, Z = meta['x0'] + ii * res, meta['z0'] + jj * res
    for P in FLOORS:
        o, t, n = (np.array(P[k]) for k in 'otn')
        U, C = (X - o[0]) * t[0] + (Z - o[1]) * t[1], (X - o[0]) * n[0] + (Z - o[1]) * n[1]; k = 0
        for ring, (y, du, dc) in P['floors']:
            m = (np.abs(U) < P.get('reach', 40)) & (np.abs(C) < P.get('reach', 40)); m[m] = shapely.contains_xy(Polygon(ring), U[m], C[m])
            lim = y + du * U + dc * C; m &= H < lim; H[m] = lim[m]; k += int(m.sum())
        log(f"forecourt {P['name']}: {k} vertices raised")
    return H


def cap(H, meta, log=print):
    H = H.copy(); res = meta['res']
    jj, ii = np.mgrid[0:H.shape[0], 0:H.shape[1]]
    X, Z = meta['x0'] + ii * res, meta['z0'] + jj * res
    for P in CAPS:
        o, t, n = (np.array(P[k]) for k in 'otn')
        U, C = (X - o[0]) * t[0] + (Z - o[1]) * t[1], (X - o[0]) * n[0] + (Z - o[1]) * n[1]
        far = P.get('reach', 70); near = (np.abs(U) < far) & (np.abs(C) < far); k = 0
        for ring, (y, du, dc) in P['caps']:
            m = near.copy(); m[near] = shapely.contains_xy(Polygon(ring), U[near], C[near])
            if P.get('cells'):
                x, z = X[near], Z[near]; q = np.zeros(len(x), bool)
                R = Polygon([(o[0] + u * t[0] + c * n[0], o[1] + u * t[1] + c * n[1]) for u, c in ring])
                for sx in (-res, 0):
                    for sz in (-res, 0):
                        q |= shapely.intersects(shapely.box(x + sx, z + sz, x + sx + res, z + sz + res), R)
                m[near] = q
            lim = y + du * U + dc * C; m &= H > lim; H[m] = lim[m]; k += int(m.sum())
        log(f"forecourt {P['name']}: {k} vertices lowered")
    return H


def bands(P):
    """The areas inside each edge between two steps, from the terrace down: [(polygon, level of the step below it)]"""
    a, b, n = np.array(P['top']), np.array(P['toe']), P['steps'] - 1
    rise = (P['levels'][0] - P['levels'][1]) / P['steps']
    return [(Polygon(a + (b - a) * k / n).buffer(0), P['levels'][0] - rise * k) for k in range(n + 1)]


def lay(H, meta, log=print):
    from surface import bare
    H = H.copy(); P = RUMINE; res = meta['res']
    o, t, n = (np.array(P[k]) for k in 'otn')
    jj, ii = np.mgrid[0:H.shape[0], 0:H.shape[1]]
    X, Z = meta['x0'] + ii * res, meta['z0'] + jj * res
    U, C = (X - o[0]) * t[0] + (Z - o[1]) * t[1], (X - o[0]) * n[0] + (Z - o[1]) * n[1]
    new, m0 = H.copy(), np.zeros(H.shape, bool)
    for u0, u1, c0, c1 in P['survey']:
        m = (U >= u0) & (U <= u1) & (C >= c0) & (C <= c1)
        v = bare(X[m], Z[m]); ok = np.isfinite(v); w = new[m]; w[ok] = v[ok]; new[m] = w; m0 |= m
    q = P['square']; m = (U >= q['u'][0]) & (U <= q['u'][1]) & (C >= q['c'][0]) & (C <= q['c'][1])
    new[m] = q['y'](U[m], C[m]); m0 |= m
    # under the flight: below the lowest step a triangle at this vertex reaches
    B = bands(P); foot = B[-1][0]
    p = shapely.points(U, C); m = (np.abs(U - 54) < 25) & (np.abs(C - 20) < 12) & (C > 17.4)
    m[m] = shapely.distance(foot, p[m]) == 0
    strip = np.zeros(H.shape, bool)
    for u0, u1, c0, c1 in P['strips']:
        strip |= (U >= u0) & (U <= u1) & (C >= c0) & (C <= c1)
    m |= strip
    a = np.arange(POLES) * 2 * np.pi / POLES
    for j, i in zip(*np.nonzero(m)):
        r = np.concatenate([[0.0], np.full(POLES, REACH), np.full(POLES, REACH / 2)])
        u, c = U[j, i] + r * np.concatenate([[0], np.cos(a), np.cos(a)]), C[j, i] + r * np.concatenate([[0], np.sin(a), np.sin(a)])
        if strip[j, i]:
            u, c = u[c >= 17.5], c[c >= 17.5]
        c = np.maximum(17.5, c)
        y = np.full(len(u), q['y'](U[j, i], C[j, i]))
        for poly, lv in reversed(B):
            y[shapely.contains_xy(poly, u, c)] = lv - (B[0][1] - B[1][1])
        y[shapely.contains_xy(B[0][0], u, c)] = B[0][1]
        new[j, i] = min(y.min(initial=P['levels'][0]) - UNDER, P['levels'][0] - 0.2)
    m0 |= m
    for u0, u1, c0, c1, y in P['flat']:
        m = (U >= u0) & (U <= u1) & (C >= c0) & (C <= c1); new[m] = y; m0 |= m
    log(f'forecourt Rumine: {int(m0.sum())} vertices, change {float((new - H)[m0].min()):+.1f} to {float((new - H)[m0].max()):+.1f} m')
    return floor(cap(new, meta, log), meta, log)


def main():
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    p = os.path.join(OUT, 'height.bin')
    q = np.fromfile(p, '<u2').reshape(meta['rows'], meta['cols'])
    H = lay(meta['offset'] + q.astype(np.float64) * meta['scale'], meta)
    if '--dry' not in sys.argv:
        np.round((H - meta['offset']) / meta['scale']).astype('<u2').tofile(p)
        subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
