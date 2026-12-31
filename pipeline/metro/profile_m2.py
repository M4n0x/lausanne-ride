"""Heights of the m2's rails where the ground does not show them: tunnels, covered trenches, stations, and the line outside the map.

build.py reads the open pieces off the ground and the laser points; everything else it used to draw as a straight line between them (CHUV lay
387 m under its street). One can ride along now, so the profile below follows the line as built.

PROFILE = [(m along the track from Ouchy, m above the sea of the rails)], straight between its rows, rounded off by a vertical curve of 2 x CURVE m.
A platform lies FLOOR over the rails (Grancy, in the open: door 426.9 m, bed 425.9 m).

measured   Jordils and Délices: the floors before the doors to the platforms, at the foot of the stairs and ramps, in the laser points of 2025 (wells.py):
           393.04 at s 290 and 393.49 at s 303; 408.73 at s 574. Grancy: its floor. Ouchy-Olympique: the pavement before its two doors, 374.8 and 375.0.
published  article "Ligne M2 du métro de Lausanne" of the French Wikipedia (CC BY-SA), section "Tracé": the slope in the stations (Ouchy 14, Jordils, Délices
           and Grancy 44, Gare 114, Flon level, Ours 25, CHUV 40, Fourmi 60, Vennes 30, Croisettes 40 per mille); of the tunnels: single track under the
           railway 238 m at 51, Gare - Flon 246 m at 114, trench Haldimand 41 m at 110, Perdonnet 63 m at 68, Hôpitaux 69 m at 113, bridge before Sallaz 60;
           heights: Lausanne-Flon 473 m, Croisettes 711 m; depths: 5 to 15 m under the street, Ours 20 m, Fourmi 25 m.
from these the Gare (between Grancy and Flon with their slopes), Bessières (level with its bridge), Ours (depth).
guessed    Riponne (platform 5.5 m under its door on the Rue de la Madeleine), CHUV (one storey under its hall), the tunnel under the Tribunal fédéral
           (just deep enough: the ground dips to 511 m there), and everything beyond CHUV between the published numbers (ground there: swisstopo).
"""
import numpy as np

FLOOR, CURVE, BLEND, MOUTH = 0.95, 28.0, 40.0, 5.0
PROFILE = [
    (0, 373.8), (35, 374.3), (120, 380.0), (284, 391.8), (318, 393.3), (355, 394.75), (547, 406.4), (593, 408.45),   # Ouchy-Olympique, Jordils, Délices
    (850, 424.7), (901, 427.0), (950, 428.75), (1135, 437.35), (1183, 442.87), (1395, 467.04), (1425, 469.9), (1450, 471.6), (1465, 472.0), (1512, 472.05),   # Grancy, under the railway, Gare, Flon
    (1845, 482.0), (1886, 486.5), (1926, 487.2), (2227, 500.2), (2310, 500.6), (2322, 501.0), (2340, 501.5),    # Haldimand, Riponne, the bridge, Bessières
    (2520, 505.0), (2648, 508.6), (2700, 512.55), (2757, 513.97), (3226, 563.1), (3295, 570.45), (3355, 573.0), # Tribunal fédéral, Ours, CHUV
    (3865, 599.5), (4021, 608.9), (4120, 609.5), (4165, 609.8), (4894, 633.0), (4928, 635.0), (5488, 687.0), (5523, 688.05), (5850, 708.7), (5890, 710.3),
]


def along(p):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]


def project(p, s, x, z):
    """m along the polyline p of the point nearest to (x, z)"""
    a, d = p[:-1, :2], np.diff(p[:, :2], axis=0)
    L = (d ** 2).sum(1) + 1e-9
    t = np.clip(((np.array([x, z]) - a) * d).sum(1) / L, 0, 1)
    i = np.hypot(*(a + d * t[:, None] - [x, z]).T).argmin()
    return s[i] + np.sqrt(L[i]) * t[i]


def lay(tracks):
    """tracks of the m2 as build_track() returns them, the first one from Ouchy up: new heights wherever the track is not in the open inside the map"""
    P = [np.array(t['pts'], float).reshape(-1, 3) for t in tracks]
    S = [along(p) for p in P]
    seen = [np.array([f & 9 == 9 for f in t['flags']]) for t in tracks]
    # the grade line: the table, and in the open the track as it lies
    q, h = np.array(PROFILE, float).T
    ends = [np.r_[f[:1], f[1:] | (f[:-1] & (np.abs(np.diff(p[:, 2])) < 0.7))] for f, p in zip(seen, P)]  # a flag covers the piece that starts at its point: the far
    for f, p, s, t in zip(ends, P, S, tracks):                             # the first metres outside a tunnel were levelled with the mouth: they join the line too
        dark = np.array([g & 8 == 8 and g & 1 == 0 for g in t['flags']])
        deck = np.array([g & 2 == 2 for g in t['flags']])
        dark[1:] |= dark[:-1]
        for i in np.flatnonzero(f & ~deck):
            f[i] = np.abs(s[dark] - s[i]).min() >= MOUTH
    a = ends[0]                                                             # end counts too, unless its height already is one drawn through the hill (St-Martin)
    keep = np.ones(len(q), bool)
    for lo, hi in runs(S[0], a):
        keep &= ~((q > lo - 3) & (q < hi + 3))
    order = np.argsort(np.r_[q[keep], S[0][a]])
    q, h = np.r_[q[keep], S[0][a]][order], np.r_[h[keep], P[0][a, 2]][order]
    grid = np.arange(-60, max(s[-1] for s in S) + 61, 1.0)
    line = np.interp(grid, q, h)
    for side, k in ((grid < q[0], 0), (grid > q[-1], -2)):                 # straight on beyond both ends
        line[side] = h[k if k == 0 else -1] + (grid[side] - q[0 if k == 0 else -1]) * (h[k + 1] - h[k]) / (q[k + 1] - q[k])
    n = int(CURVE)
    soft = np.convolve(np.pad(line, n, mode='edge'), np.ones(2 * n + 1) / (2 * n + 1), mode='valid')
    for k, (t, p, s) in enumerate(zip(tracks, P, S)):
        fixed = ends[k]
        at = s if k == 0 else np.array([project(P[0], S[0], x, z) for x, z in p[:, :2]])
        y = np.interp(at, grid, soft)
        off = p[fixed, 2] - y[fixed]
        for i in np.flatnonzero(~fixed):                                   # at a mouth it meets the track outside exactly
            d = np.abs(s[fixed] - s[i])
            j = d.argmin()
            p[i, 2] = y[i] + off[j] * max(0.0, 1 - d[j] / BLEND)
        t['pts'][2::3] = [round(float(v), 2) for v in p[:, 2]]


def runs(s, on):
    out, i = [], 0
    while i < len(on):
        if on[i]:
            j = i
            while j + 1 < len(on) and on[j + 1]:
                j += 1
            out.append((s[i], s[j]))
            i = j
        i += 1
    return out
