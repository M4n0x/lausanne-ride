#!/usr/bin/env python3
"""Ground of the forecourts that a model draws and carries (w19: Palais de Rumine, Synagogue, Palais de justice, Tribunal federal, Piscine de Mon-Repos).

    .venv/bin/python pipeline/terrain/forecourts.py [--dry]

Last step of condition_corridors.py, and runnable on its own on the shipped height.bin (it sets fixed levels, so a second run changes nothing).
Stairs and terraces of the model are decks; the 2 m grid under them only has to stay below every one of their steps, and close to them, because
people of the map's paths are put on the ground. Around them the grid takes the half-metre survey again: the corridors of the paths over the
stairs had smeared them into a slope out into the square.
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
            m = (np.abs(U) < 40) & (np.abs(C) < 40); m[m] = shapely.contains_xy(Polygon(ring), U[m], C[m])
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
        near = (np.abs(U) < 70) & (np.abs(C) < 70); k = 0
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
