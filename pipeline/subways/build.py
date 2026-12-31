#!/usr/bin/env python3
"""Subways for people on foot -> public/data/subways/subways.json (format: src/world/subways/layout.js).

    .venv/bin/python -W ignore pipeline/subways/build.py

From subways.json (by hand, on the laser points of 2025). The ends come from what stands there: the foot of a flight (stairs.json), of a cut
(metro.json), a headwall or a wall (walls.json.gz). Runs after the walls, the ground, the stairs and the metro.
"""
import gzip
import json
import math
import os

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PARAPET, HEAD, DOOR = 0.2, 2.7, 2.2        # m: src/world/metro/entrances.js, src/world/stairs/mesh.js
ROUND, BEND = 0.5, 20.0                    # m, degrees: corners sharper than this get an arc, this much wider than half the width
SNAP = 3.0                                 # m: an opening looks for its wall this far along its line
CHUNK = 250                                 # m: squares of the ground, their edges at 250 k + 1
SKIRT = 12                                  # m: no skirt is deeper
OUT, INTO = 2.9, 4.0                       # m: the ground is cut away so far in front of a mouth and behind it
CHORD = 0.2                                # m: so far a bend may lie from the straight line of its cut


def read(*p):
    with (gzip.open if p[-1].endswith('.gz') else open)(os.path.join(ROOT, *p)) as f:
        return json.load(f)


def rounded(P, w):
    """Corners as arcs, so that the walls on the inner side do not fold: points [x, z, y, piece]"""
    out = [[*P[0], 0]]
    for k in range(1, len(P) - 1):
        a, b, c = (np.array(q[:2], float) for q in P[k - 1:k + 2])
        la, lc = np.hypot(*(b - a)), np.hypot(*(c - b))
        u, v = (b - a) / la, (c - b) / lc
        t = math.atan2(u[0] * v[1] - u[1] * v[0], u @ v)
        if abs(t) < math.radians(BEND):
            out.append([*P[k], k])
            continue
        h = math.tan(abs(t) / 2)
        q = min((w / 2 + ROUND) * h, 0.48 * la, 0.48 * lc)
        r, n = q / h, max(2, math.ceil(abs(t) / math.radians(15)))
        o = b - u * q + np.array([-u[1], u[0]]) * r * math.copysign(1, t)
        s = b - u * q - o
        for i in range(n + 1):
            f = t * i / n
            x = o + np.array([s[0] * math.cos(f) - s[1] * math.sin(f), s[0] * math.sin(f) + s[1] * math.cos(f)])
            y0, y1, y2 = P[k - 1][2], P[k][2], P[k + 1][2]                 # (even along the arc between the levels where it starts and ends)
            ya, yc = y1 + (y0 - y1) * q / la, y1 + (y2 - y1) * q / lc
            out.append([float(x[0]), float(x[1]), ya + (yc - ya) * i / n, k])
    return out + [[*P[-1], len(P) - 1]]


def crossing(walls, p, u):
    """Where the line through p along u meets a wall: [m along u], the nearest within SNAP"""
    best = None
    for w in walls:
        q = np.array(w['p'], float).reshape(-1, 4)
        for a, b in zip(q, q[1:]):
            d = b[:2] - a[:2]
            den = u[0] * d[1] - u[1] * d[0]
            if abs(den) < 1e-6:
                continue
            r = a[:2] - p
            s, t = (r[0] * d[1] - r[1] * d[0]) / den, (r[0] * u[1] - r[1] * u[0]) / den
            if 0 <= t <= 1 and abs(s) < SNAP and (best is None or abs(s) < abs(best[0])):
                best = [s]
    return best


def cuts(Q, w, h):
    """The openings in the ground along the line Q of a passage w wide and h high: one for as much of a bend as lies within CHORD of it, wider by
    as much, and longer at both ends, so that no wedge stays between two of them. (w19: one for every step of a bend, 9 at the Place Chauderon; a
    square of the ground has 24 slots.)"""
    def off(i, j):                                              # how far the points between lie from the chord, in the plan or in height
        a, d = np.array(Q[i]), np.subtract(Q[j], Q[i])
        l = np.hypot(*d[:2])
        return max([max(abs((q - a)[0] * d[1] - (q - a)[1] * d[0]) / l, 2 * abs((q - a)[2] - d[2] * (q - a)[:2] @ d[:2] / l ** 2)) for q in np.array(Q[i + 1:j])], default=0.0)
    I = [0]
    while I[-1] < len(Q) - 1:
        j = I[-1] + 1
        while j + 1 < len(Q) and off(I[-1], j + 1) <= CHORD:
            j += 1
        I.append(j)
    D = [np.subtract(Q[j], Q[i]) / math.dist(Q[i][:2], Q[j][:2]) for i, j in zip(I, I[1:])]      # one metre along each
    turn = [0.0] + [math.acos(max(-1.0, min(1.0, float(p[:2] @ q[:2])))) for p, q in zip(D, D[1:])] + [0.0]
    out = []
    for k, (i, j) in enumerate(zip(I, I[1:])):
        r = w / 2 + 0.1 + off(i, j)
        A, B = Q[i] - D[k] * min(1.5, r * math.tan(turn[k] / 2)), Q[j] + D[k] * min(1.5, r * math.tan(turn[k + 1] / 2))
        out.append([round(float(v), 2) for v in (*A[:2], *B[:2], r, A[2] + h, h + 0.25, 0, 0, B[2] + h)])
    return out


def within(h, g):
    """Is all that the level opening h cuts away cut away by the opening g already?"""
    a, b, c = np.array(h[:2], float), np.array(h[2:4], float), np.array(g[:2], float)
    l, d = math.dist(g[:2], g[2:4]), math.dist(h[:2], h[2:4])
    t, u = (np.array(g[2:4]) - c) / l, (b - a) / d
    P = [e + np.array([-u[1], u[0]]) * r - c for e in (a, b) for r in (-h[4], h[4])]
    return len(h) == 9 and not any(h[7:9]) and h[5] <= g[5] and h[5] - h[6] >= g[5] - g[6] and all(0 <= p @ t <= l and abs(p[0] * t[1] - p[1] * t[0]) <= g[4] for p in P)


def joined(H):
    """Two level openings in one line that run into each other, equally wide and high, are one: behind the mouths of two flights that face each other. (A square of the ground has 24 slots.)"""
    H = list(H)
    for i in range(len(H)):
        for j in range(len(H) - 1, i, -1):
            a, b = H[i], H[j]
            if len(a) + len(b) > 18 or any(a[7:9]) or any(b[7:9]) or max(abs(a[k] - b[k]) for k in (4, 5, 6)) > 0.06:
                continue
            o, l = np.array(a[:2], float), math.dist(a[:2], a[2:4])
            u = (np.array(a[2:4]) - o) / l
            P = [np.array(q) - o for q in (b[:2], b[2:4])]
            t = sorted(float(p @ u) for p in P)
            if max(abs(p[0] * u[1] - p[1] * u[0]) for p in P) > 0.03 or t[0] > l or t[1] < 0:
                continue
            H[i] = [*(round(float(c), 2) for c in (*(o + u * min(0, t[0])), *(o + u * max(l, t[1])))), *(max(a[k], b[k]) for k in (4, 5, 6)), 0, 0]
            H.pop(j)
    return H


def main():
    src = read('pipeline', 'subways', 'subways.json')
    flights = {f['id']: f for f in read('public', 'data', 'stairs', 'stairs.json')['flights']}
    metro = read('public', 'data', 'metro', 'metro.json')
    wells = metro['stairwells'] + metro.get('platformStairs', [])
    walls = read('public', 'data', 'walls', 'walls.json.gz')['walls']
    portals = {w['id']: w for w in walls if w['k'] == 'portal'}
    cut = [(*h['a'], *h['b'], h['w'] / 2, h['top'], h['h']) for h in metro.get('platformHoles', [])]     # the ground is gone under the platforms of the Gare (metro/wells.py)
    solid = [w for w in walls if w['k'] not in ('portal', 'barrel') and not w.get('nt')]
    m = read('public', 'data', 'terrain', 'meta.json')
    H = np.fromfile(os.path.join(ROOT, 'public', 'data', 'terrain', 'height.bin'), '<u2').reshape(m['rows'], m['cols']) * m['scale'] + m['offset']
    ground = lambda x, z: float(H[int(round((z - m['z0']) / m['res'])), int(round((x - m['x0']) / m['res']))])
    out = []
    for S in src['subways']:
        rec = {k: S[k] for k in ('id', 'name', 'ways', 'h', 'look') if S.get(k)}
        rec['lines'], rec['mouths'], rec['holes'] = [], [], []
        for L in S['lines']:
            P, w = [list(q) for q in L['p']], L['w']
            ends, to = {}, None
            for e, i, j in (('a', 0, 1), ('b', -1, -2)):
                E = L[e]
                u = np.array(P[i][:2], float) - P[j][:2]
                u /= np.hypot(*u)                                # out of the subway
                fit = None
                if E['k'] == 'flight':
                    f = flights[E['id']]
                    low = 0 if f['y'][1] < f['y'][-1] else -1
                    P[i][:2] = f['p'][:2] if low == 0 else f['p'][-2:]
                    P[i][2] = f['y'][1] if low == 0 else f['y'][-1]
                    fit = [f['w'] / 2, DOOR]
                elif E['k'] == 'well':
                    c = [q for q in wells if q['name'] == E['name']][E.get('n', 0)]
                    if not any(P[i][:2]):                        # (given as [0, 0, 0]: it leaves along the stair)
                        u = np.array(c['a'], float) - c['b']
                        u /= np.hypot(*u)
                    P[i] = [*c['b'], c['prof'][-1][1]]
                    to = c.get('platform')                       # (its number hangs in the arm: src/world/subways/station.js)
                    fit = [c['w'] / 2 - c.get('wall', PARAPET), c.get('head', HEAD)]
                elif E['k'] == 'portal':
                    q = portals[E['id']]
                    P[i] = [(q['p'][0] + q['p'][-4]) / 2, (q['p'][1] + q['p'][-3]) / 2, q['y0']]
                    fit = [q['open'][0] / 2, q['open'][1]]
                    u = np.array([-(q['p'][-3] - q['p'][1]), q['p'][-4] - q['p'][0]])
                    u /= np.hypot(*u)
                elif E['k'] == 'wall':
                    c = None if E.get('at') else crossing(solid, np.array(P[i][:2], float), u)
                    if c:
                        P[i][:2] = [float(v) for v in np.array(P[i][:2]) + u * c[0]]
                    print(f"  {S['id']} {e}: {'wall %.1f m off' % c[0] if c else 'as given' if E.get('at') else 'no wall, in the bank'}")
                x, z, y = P[i]
                if E['k'] in ('portal', 'wall'):
                    ap = E.get('apron', 0)
                    o = ap or OUT
                    rec['holes'].append([round(v, 2) for v in (x, z, x - u[0] * E.get('into', INTO), z - u[1] * E.get('into', INTO), w / 2 + 0.02, y + S['h'] + 0.05, S['h'] + 0.05, o, 0 if ap else 1)])
                    g = ground(x + u[0] * (o + 0.5), z + u[1] * (o + 0.5))
                    if abs(g - y) > 0.4:
                        print(f"  {S['id']} {e}: the ground in front lies at {g:.2f}, the floor at {y:.2f}")
                if E['k'] == 'flight':                           # (the 2 m grid of the ground sinks towards the opening of the stair)
                    rec['holes'].append([round(v, 2) for v in (x, z, x - u[0] * INTO, z - u[1] * INTO, w / 2 + 0.15, y + S['h'] + 0.1, S['h'] + 0.4, 0, 0)])
                if E['k'] != 'join':
                    M = dict(k=E['k'], x=x, z=z, y=y, ux=float(u[0]), uz=float(u[1]), w=w)
                    if fit:
                        M['fit'] = fit
                    M.update({k: E[k] for k in ('apron', 'own', 'top', 'wide', 'frame') if k in E})
                    rec['mouths'].append({k: round(v, 3) if isinstance(v, float) else [round(q, 2) for q in v] if isinstance(v, list) else v for k, v in M.items()})
                    ends[e] = 1
            R = rounded(P, w)
            s = [0.0]
            for a, b in zip(R, R[1:]):
                s.append(s[-1] + math.dist(a[:2], b[:2]))
            y, n, st = [], [], L.get('steps', {})
            for k, q in enumerate(R):
                y += [round(s[k], 2), round(q[2], 3)]
                if k + 1 < len(R):
                    n.append(st.get(str(q[3]), 0) if R[k + 1][3] == q[3] + 1 else 0)
            rec['lines'].append(dict(p=[round(v, 2) for q in R for v in q[:2]], w=w, y=y, **({'n': n} if any(n) else {}), ends=[ends.get('a', 0), ends.get('b', 0)], **{k: L[k] for k in ('escalator', 'lift', 'lane') if k in L}, **({'to': to} if to else {})))
            own = {e: next((h for h in rec['holes'] if ends.get(e) and h[:2] == [round(v, 2) for v in R[k][:2]]), None) for e, k in (('a', 0), ('b', -1))}  # the holes of its mouths
            for k in range(len(R) - 1):                          # the skirts of the ground's squares hang down along their edges, through the ceiling
                A, B = R[k], R[k + 1]
                for i in (0, 1):
                    for e in range(math.ceil((min(A[i], B[i]) - 1) / CHUNK) * CHUNK + 1, int(max(A[i], B[i])) + 1, CHUNK):
                        t = (e - A[i]) / ((B[i] - A[i]) or 1)
                        q, u = [a + (b - a) * t for a, b in zip(A[:3], B[:3])], np.subtract(B[:2], A[:2]) / math.dist(A[:2], B[:2])
                        r = 0.3 + w / 2 * abs(u[1 - i] / u[i])   # (the edge may run across it aslant)
                        if ground(*q[:2]) > q[2] + S['h'] + SKIRT:
                            continue
                        d = s[k] + t * (s[k + 1] - s[k])
                        for h, d, v, y0 in ((own['a'], d, u, R[0][2]), (own['b'], s[-1] - d, -u, R[-1][2])):
                            l = math.dist(h[:2], h[2:4]) if h else 0
                            if h and d - r < l + 0.3 and math.dist(h[:2], q[:2]) > d - 0.01 and abs(q[2] - y0) < 0.04:    # just behind a mouth, straight and level as far as there: its own hole goes on
                                h[2:4] = [round(float(c), 2) for c in q[:2] + v * r] if d + r > l else h[2:4]
                                break
                        else:
                            rec['holes'].append([round(c, 2) for c in (*(q[:2] - u * r), *(q[:2] + u * r), w / 2 + 0.05, q[2] + S['h'] + 0.05, S['h'] + 0.3, 0, 0)])
            for e, k0 in (('a', 0), ('b', -1)):                  # the floor may climb or fall behind a mouth, and the hole's top with it
                h = own[e]
                if h:
                    d = math.dist(h[:2], h[2:4])
                    y1 = float(np.interp(d if e == 'a' else s[-1] - d, s, [r[2] for r in R])) - R[k0][2]
                    if abs(y1) > 0.04:
                        h.append(round(h[5] + y1, 2))
            def bare(d):                                         # does the ground show under the ceiling d m along it, where no hole takes it away?
                q = [np.interp(d, s, [r[i] for r in R]) for i in (0, 1, 2)]
                f = lambda v, o: (v - o) / m['res']
                x, z, r = q[0], q[1], w / 2
                j0, i0 = int(f(z - r, m['z0'])), int(f(x - r, m['x0']))
                N = H[j0:int(f(z + r, m['z0'])) + 2, i0:int(f(x + r, m['x0'])) + 2]
                if w > 6:                       # (the square round a wide hall reaches far beside it: only the corners whose ground it touches)
                    k = min(int(np.searchsorted(s, d, side='right')) - 1, len(R) - 2)
                    c, v = np.subtract(R[k + 1][:2], R[k][:2]) / (s[k + 1] - s[k])
                    J, I = np.mgrid[:N.shape[0], :N.shape[1]]
                    X, Z = m['x0'] + (i0 + I) * m['res'] - x, m['z0'] + (j0 + J) * m['res'] - z
                    N = N[(abs(X * v - Z * c) < r + m['res']) & (abs(X * c + Z * v) < m['res'])]
                if N.min() > q[2] + S['h']:     # (what lies on the ceiling stays: it is the square above)
                    return False
                for x0, z0, x1, z1, *_ in rec['holes']:
                    l = math.dist((x0, z0), (x1, z1))
                    c, v = (x1 - x0) / l, (z1 - z0) / l
                    if -0.05 <= (x - x0) * c + (z - z0) * v <= l + 0.05 and abs((x - x0) * v - (z - z0) * c) < 0.1:
                        return False
                return True
            D = [d for d in np.arange(0, s[-1], 0.25) if bare(d)]
            while D:
                a = D.pop(0)
                b = a
                while D and D[0] - b < 0.3:
                    b = D.pop(0)
                a, b = max(0.0, a - 0.5), min(s[-1], b + 0.5)
                rec['holes'] += cuts([[float(np.interp(v, s, [r[i] for r in R])) for i in (0, 1, 2)] for v in [a] + [v for v in s if a + 0.3 < v < b - 0.3] + [b]], w, S['h'])
                print(f"  {S['id']}: the ground is cut away from {a:.1f} to {b:.1f} m")
            for k in range(0, int(s[-1]), 2):                    # does the ground come down into it?
                q = [np.interp(k, s, [r[i] for r in R]) for i in (0, 1, 2)]
                if 4 < k < s[-1] - 4 and ground(*q[:2]) < q[2] + S['h'] + 0.15:
                    print(f"  {S['id']}: only {ground(*q[:2]) - q[2]:.2f} m of ground over the floor at {q[0]:.0f}, {q[1]:.0f}")
        if S.get('lifts'):                                        # shafts that stand in it: [x, z, floor, x, z of a unit vector along the passage, m across, m along, side of the doors]
            u = np.subtract(rec['lines'][0]['p'][2:4], rec['lines'][0]['p'][:2])
            u /= np.hypot(*u)
            R = np.array([[*rec['lines'][0]['p'][2 * k:2 * k + 2], rec['lines'][0]['y'][2 * k + 1]] for k in range(len(rec['lines'][0]['p']) // 2)])
            t = (R[:, :2] - R[0, :2]) @ u
            rec['lifts'] = [[*l['at'], round(float(np.interp((np.array(l['at']) - R[0, :2]) @ u, t, R[:, 2])), 2), round(float(u[0]), 4), round(float(u[1]), 4), l['w'], l['d'], l['door']] for l in S['lifts']]
        rec['holes'] = joined([h for h in rec['holes'] if not any(within(h, g) for g in cut)])
        print(f"{S['id']}: {sum(l['y'][-2] for l in rec['lines']):.0f} m")
        out.append({k: v for k, v in rec.items() if v})
    path = os.path.join(ROOT, 'public', 'data', 'subways', 'subways.json')
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w') as f:
        json.dump(dict(subways=out), f, separators=(',', ':'))
    print(f'{len(out)} subways, {os.path.getsize(path) / 1024:.1f} KB')


if __name__ == '__main__':
    main()
