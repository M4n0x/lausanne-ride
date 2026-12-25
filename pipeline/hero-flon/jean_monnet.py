"""Writes jean_monnet.json: the Terrasse Jean-Monnet at Bel-Air as measured (w19). Run by hand after a change: python3 pipeline/hero-flon/jean_monnet.py

Laser points of 2025 (swissSURFACE3D): railing, beds and decks, canopy and lift, crowns, the escalators, all heights. Aerial photo of 2023 (SWISSIMAGE):
which side of a bed has the deck, colours, the open edge, bins, the tent (a market tent: the laser of 2025 does not have it)."""
import json, os
import math

Y = 493.55                                     # the paving
rail = lambda *p: [list(q) for q in p]
# middle line of the railing, round the terrace from the kerb at Bel-Air
NE = rail((-333.8, -854.75), (-331.2, -852.45), (-326.0, -848.3), (-321.5, -844.3), (-317.2, -840.2), (-313.2, -835.8), (-310.2, -832.35), (-307.7, -829.4),
          (-304.7, -825.95), (-301.95, -822.3), (-298.3, -817.3), (-295.25, -813.2), (-291.75, -808.4), (-289.2, -804.65), (-286.9, -801.5))
SOUTH = rail((-291.2, -796.85), (-293.8, -798.9), (-299.4, -803.6), (-306.3, -809.4), (-311.0, -812.95), (-315.85, -816.45), (-319.9, -819.4), (-326.45, -823.4),
             (-331.0, -826.05), (-336.35, -828.8), (-341.0, -831.05), (-346.5, -833.5), (-350.7, -835.4), (-356.4, -837.5), (-363.0, -839.85), (-370.1, -842.4), (-374.7, -844.0))
WEST = rail((-373.1, -850.85), (-371.3, -858.1), (-369.05, -868.1))
COURT = rail((-369.05, -868.1), (-350.1, -861.55), (-348.75, -864.3))
# the escalators: line of the opening (pipeline/stairs/by_hand.json 55346682), foot to head
A, B, HALF = (-355.22, -870.63), (-346.97, -865.19), 1.5
L = math.hypot(B[0] - A[0], B[1] - A[1]); t = ((B[0] - A[0]) / L, (B[1] - A[1]) / L); n = (-t[1], t[0])
at = lambda s, u: [round(A[0] + t[0] * s + n[0] * u, 2), round(A[1] + t[1] * s + n[1] * u, 2)]
head_r, head_l = at(L, HALF), at(L, -HALF)
# the edge without a railing: level with the pavement of Bel-Air (x, z, height), and the line behind it from which the terrace is level
EDGE = [[*head_l, 493.56], [-343.8, -863.85, 493.53], [-341.3, -861.55, 493.49], [-337.8, -858.5, 493.49], [-333.8, -854.75, 493.52]]
INNER = [head_r, [-346.3, -862.3], [-343.9, -859.6], [-340.4, -856.8], [-336.4, -853.6]]


def bed(N, E, S, W, *decks):
    """corners N, E, S, W; decks: (edge from corner, to corner, m from the first, m from the second, depth inwards)"""
    C = dict(N=N, E=E, S=S, W=W); m = [sum(c[k] for c in C.values()) / 4 for k in (0, 1)]; D = []
    for a, b, s0, s1, d in decks:
        p, q = C[a], C[b]; l = math.hypot(q[0] - p[0], q[1] - p[1]); u = ((q[0] - p[0]) / l, (q[1] - p[1]) / l); v = (-u[1], u[0])
        if (m[0] - p[0]) * v[0] + (m[1] - p[1]) * v[1] < 0:
            v = (-v[0], -v[1])
        D.append([[round(p[0] + u[0] * s + v[0] * w, 2), round(p[1] + u[1] * s + v[1] * w, 2)] for s, w in ((s0, 0), (l - s1, 0), (l - s1, d), (s0, d))])
    return dict(ring=[list(c) for c in (N, E, S, W)], decks=D)


BEDS = [bed((-366.5, -864.5), (-355.5, -861.0), (-358.5, -846.7), (-366.5, -848.7), ('N', 'W', 3.4, 0, 2.2)),
        bed((-337.3, -855.0), (-329.7, -847.9), (-336.6, -836.7), (-344.6, -839.5), ('E', 'S', 2.3, 0, 2.0), ('W', 'N', 0, 14.0, 2.8)),
        bed((-326.9, -845.8), (-319.5, -838.5), (-328.1, -827.8), (-333.9, -831.0), ('E', 'S', 2.3, 0, 2.0)),
        bed((-317.2, -836.3), (-309.9, -827.8), (-316.4, -822.0), (-323.9, -827.4), ('E', 'S', 2.3, 0, 2.0)),
        bed((-307.6, -825.3), (-297.7, -812.2), (-301.6, -809.6), (-313.7, -819.1), ('N', 'W', 3.0, 0, 2.6), ('W', 'S', 2.6, 6.0, 1.3))]
TREES = [[-362.5, -848.8], [-341.35, -843.95], [-339.15, -839.85], [-332.3, -831.95], [-321.4, -829.0], [-318.15, -824.85], [-304.3, -812.7]]

out = dict(
    y=Y, bedY=494.08, deckY=493.86, railH=1.05,
    outline=[p[:2] for p in EDGE[:-1]] + NE + SOUTH + WEST + COURT[1:] + [head_r],
    edge=EDGE, inner=INNER, kerb=[[-337.8, -858.5], [-333.8, -854.75]],
    rails=[dict(k='wall', p=NE), dict(k='ledge', p=[NE[-1], *SOUTH, *WEST]), dict(k='glass', p=COURT)],
    beds=BEDS, trees=TREES, crown=dict(top=497.05, r=2.65, rgb=[74, 96, 48]),
    lift=dict(canopy=[[-354.22, -849.14], [-349.73, -847.5], [-353.17, -838.05], [-357.66, -839.69]], y=[496.4, 496.65], shaft=[[-354.9, -843.55], [-352.45, -842.65], [-353.45, -839.85], [-355.9, -840.75]], top=497.8),
    tent=dict(ring=[[-342.5, -853.1], [-339.7, -852.3], [-340.5, -849.3], [-343.5, -850.3]], eave=2.1, top=3.0),
    bins=[[-355.1, -860.3], [-358.2, -849.2], [-338.9, -853.1], [-359.4, -862.8]],
    escalators=dict(p=[*A, *B], half=HALF, y=[[0, 488.98], [1.05, 488.98], [9.15, 493.56], [round(L, 2), 493.56]], court=[488.97, 9.0]))
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'jean_monnet.json'), 'w'), separators=(',', ':'))
