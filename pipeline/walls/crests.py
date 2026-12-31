#!/usr/bin/env python3
"""The edge of a wall as it stands: a parapet of stone, and how high, or only a railing (w20).

By rule every wall under a street had a stone parapet of 1 m, every one under a path a railing on a coping, the others neither. Of 10 km of such
parapets 3 km are steel railings in reality (Avenue Benjamin-Constant, Avenue de Rumine), 2 km of the railings are stone, and 9 km of garden and
terrace walls rise 0.3 to 1.4 m over the ground behind them. The laser tells them apart (swissSURFACE3D 2025, 15 points per m2): counted metre by metre along
the wall, the points of its edge 0.25 to 1.75 m over the ground behind. As many of them within 14 cm of height as on 0.2 m2 of ground or more: stone (the terrace
of the cathedral: 0.5 m wide, 1.0 m high); hardly any: a railing or nothing. Checked against street photos at eight places, right at all eight.

    <python with laspy> pipeline/walls/crests.py --laz <folder of the copc.laz tiles>     measures into crests.json; about 30 s
crests.json: `stone` [height over the ground behind, x, z, y of its top, x, z, y ...], `none` [x, z, x, z ...], per stretch.
build.py: mark(walls) notes on the finished walls, which keep their line, their ends and the ground's cut: `t` = [[from, to, dy], ...]: from there to there (m along
the line) the wall's top stands dy m higher than `p` says; and `r`, the railing, where there is no stone or less than HIGH of it."""
import gzip
import json
import math
import pathlib
import sys

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
FILE = pathlib.Path(__file__).with_name('crests.json')
WALLS = ROOT / 'public/data/walls/walls.json.gz'
PARAPET, EDGE = 1.0, 0.1         # m: a `drop` wall's top over the way (build.py); what is left of it where no stone stands
COPING = 0.15                    # m: any other wall's top over the ground behind it (build.py)
TRUST = 0.35                     # m
HIGH = 0.75                      # m: stone this high needs no railing
REACH, ALONG = 0.8, 0.9          # a measured stretch belongs to a wall this near to it (m) and this parallel (cosine)
LEAST = 4                        # m: no shorter stretch
NEAR = 8.0                       # m: so far a measured metre speaks for one that could not be told (a tree over it, a hedge)
SAME = 0.12                      # m: a top this near to the measured one is right
KINDS = ('osm', 'drop', 'bank')
# drawn by a model or in another way: behind a front, by a hero, under a bridge, round a stairwell, over a room
OWN = 'ghufo'
KEEP = {'riponne-terrasse-n', 'riponne-terrasse-s'}     # src/world/riponne/parking.js cuts these two itself
# (w28) No stone on these, though the laser counts them as 1.33 m of it: the grille of the Pont Bessières goes on along them, 13 bars to a metre (photos of 2017), on a
# sill of its own. src/world/roads/bessieres-top.js draws both and holds a rider back; the wall ends under the pavement behind it.
GRILLE, UNDER = {'bessieres-no', 'bessieres-so'}, 0.05


def line(w):
    p = np.asarray(w['p'], float).reshape(-1, 4)
    return p[np.r_[True, np.hypot(*np.diff(p[:, :2], axis=0).T) > 1e-6]]


def length(p):
    return np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]


# ------------------------------------------------------------------------------------------------ marking
def bent(v, s, most=0.15, least=LEAST):
    """[(from, to, value)]: the values v at s as steps, each within `most` of what it stands for."""
    if s[-1] - s[0] < 2 * least or np.percentile(np.abs(v - np.median(v)), 80) <= most:
        return [(s[0], s[-1], float(np.median(v)))]
    k = len(s) // 2
    return bent(v[:k + 1], s[:k + 1], most, least) + bent(v[k:], s[k:], most, least)


def spans(on, at):
    """[[from, to], ...] of the pieces of a wall where `on` holds."""
    lab, out = np.r_[0, np.cumsum(np.diff(on.astype(int)) != 0)], []
    for g in range(lab[-1] + 1):
        k = np.flatnonzero(lab == g)
        if on[k[0]]:
            a, b = at[max(k[0] - 1, 0)] if k[0] else 0.0, at[k[-1]]
            out.append([(a + at[k[0]]) / 2 if k[0] else 0.0, (b + at[k[-1] + 1]) / 2 if k[-1] + 1 < len(at) else b])
    return out


def mark(walls, crossed):
    """crossed(line of a wall as [[x, z, top], ...], metres along it) -> per point: does a way lead over the wall there?"""
    from shapely import STRtree
    from shapely.geometry import LineString, Point
    d = json.loads(FILE.read_text())
    S = [(q[0], np.array(q[1:]).reshape(-1, 3)) for q in d['stone']] + [(0.0, np.array(q).reshape(-1, 2)) for q in d['none']]
    L = [LineString(q[:, :2]) for _, q in S]
    tree, m = STRtree(L), {'stone instead of a railing': 0.0, 'a railing instead of stone': 0.0, 'lower stone with a railing': 0.0, 'higher edge': 0.0}
    for w in walls:
        w.pop('t', None)
        if w.get('id') in GRILLE:
            w.pop('r', None)
            w['t'] = [[0, round(float(length(line(w))[-1]), 1), -PARAPET - UNDER]]
            continue
        if w['k'] not in KINDS or any(w.get(k) for k in OWN) or w.get('nt') or w.get('id') in KEEP or isinstance(w.get('r'), float) and w['r'] > 1.05:
            continue
        p = line(w)
        if len(p) < 2 or not len(tree.query(LineString(p[:, :2]), 'dwithin', REACH)):
            continue
        c = length(p)
        at = np.linspace(0, c[-1], max(2, round(c[-1] / 0.5)) + 1)
        P = np.stack([np.interp(at, c, p[:, k]) for k in (0, 1, 3)], 1)
        u = np.gradient(P[:, :2], axis=0)
        u /= np.hypot(*u.T)[:, None] + 1e-9
        hit, dy = np.full(len(at), -1), np.zeros(len(at))
        over = crossed(P, at)
        for k, q in enumerate(P):
            if over[k]:
                continue
            best = None
            for i in tree.query(Point(q[:2]), 'dwithin', REACH):
                s = L[i].project(Point(q[:2]))
                a, b = (np.array(L[i].interpolate(v).coords[0]) for v in (max(0, s - 0.3), min(L[i].length, s + 0.3)))
                if abs((b - a) @ u[k]) < ALONG * math.dist(a, b):
                    continue
                e = L[i].distance(Point(q[:2]))
                if best is None or e < best[0]:
                    best = (e, i, s)
            if best:
                hit[k] = best[1]
                if S[best[1]][0]:
                    l = S[best[1]][1]
                    dy[k], over_ground = np.interp(best[2], length(l), l[:, 2]) - q[2], S[best[1]][0] - (PARAPET if w['k'] == 'drop' else COPING)
                    if abs(dy[k] - over_ground) > TRUST:     # (the game's ground lies otherwise than the laser's there: so high over that one)
                        dy[k] = over_ground
        if w['k'] == 'drop' and (hit >= 0).any():        # what could not be told is as the nearest that could: no metre of parapet left over between railings
            known = np.flatnonzero(hit >= 0)
            for k in np.flatnonzero((hit < 0) & ~over):
                j = known[np.argmin(np.abs(at[known] - at[k]))]
                if abs(at[j] - at[k]) < NEAR:
                    hit[k], dy[k] = hit[j], dy[j]
        h = np.array([S[i][0] if i >= 0 else np.nan for i in hit])
        drop, had = w['k'] == 'drop', np.zeros(len(at), bool)
        for a, b in w['r'] if isinstance(w.get('r'), list) else [(0, 1e9)] if w.get('r') else []:
            had |= (at >= a) & (at <= b)
        rail, tops = had.copy(), []
        step = at[1] - at[0]
        for a, b in spans(h > 0, at):
            k = np.flatnonzero((at >= a) & (at <= b))
            if b - a < 1.5:
                continue
            tops += [[*q[:2], q[2]] for q in bent(dy[k], np.r_[a, at[k[1:-1]], b] if len(k) > 2 else np.array([a, b])[:len(k)])] if len(k) > 1 else []
        low = h == 0
        if drop:
            tops += [[a, b, EDGE - PARAPET] for a, b in spans(low, at) if b - a >= 1.5]
            rail |= low | (h > 0) & (h < HIGH)
            m['a railing instead of stone'] += step * low.sum()
            m['lower stone with a railing'] += step * ((h > 0) & (h < HIGH)).sum()
        else:
            m['stone instead of a railing'] += step * (had & (h >= HIGH)).sum()
            m['higher edge'] += step * (~had & (h > 0)).sum()
        rail &= ~(h >= HIGH)
        tops = [[round(float(a), 1), round(float(b), 1), round(round(float(v) / 0.05) * 0.05, 2)] for a, b, v in sorted(tops) if abs(v) >= SAME]
        if tops:
            w['t'] = tops
        R = [[round(float(a), 1), round(float(b), 1)] for a, b in spans(rail, at) if b - a >= 1.0]
        w.pop('r', None) if not R else w.update(r=1 if len(R) == 1 and R[0][0] < 0.5 and R[0][1] > c[-1] - 0.5 else R) if not np.array_equal(rail, had) else None
    print('edges of walls as measured: ' + ', '.join(f'{v:.0f} m {k}' for k, v in m.items()))
    return walls


def level(w, crest):
    """`t` of a wall given by hand whose stone ends at heights of its own, [(m along it, y), ...]: a garden wall 1 to 3 m higher than the lane that falls
    behind it, more than is looked for here."""
    p, (s, y) = line(w), np.array(crest, float).T
    c = length(p)
    dy = np.interp(c / c[-1], s / s[-1], y) - p[:, 3]
    w.pop('r', None)
    w['t'] = [[round(float(a), 1), round(float(b), 1), round(float(u), 2), round(float(v), 2)] for a, b, u, v in zip(c, c[1:], dy, dy[1:])]


# ------------------------------------------------------------------------------------------------ measuring
OUT, IN, BACK = 1.8, -0.9, -2.2             # m across: how far before and behind the line the edge is looked for, and the ground behind it
WIDE, TALL = 0.45, 0.14                     # m: the edge lies in a strip so wide, its top within so much


def points(folder, walls):
    """All points within 2.65 m of a wall: x, z, y, class."""
    R, X0, Z0 = 0.25, -1270.0, -1520.0
    nx, nz = int(2540 / R), int(3040 / R)
    near = np.zeros((nz, nx), bool)
    for w in walls:
        p = line(w)
        for a, b in zip(p[:-1], p[1:]):
            q = a[:2] + (b[:2] - a[:2]) * np.linspace(0, 1, max(2, int(math.dist(a[:2], b[:2]) / 0.2) + 1))[:, None]
            near[((q[:, 1] - Z0) / R).astype(int), ((q[:, 0] - X0) / R).astype(int)] = True
    j, i = np.nonzero(near)
    k = int(2.65 / R)
    for dj in range(-k, k + 1):
        for di in range(-k, k + 1):
            if math.hypot(dj, di) * R <= 2.65:
                near[np.clip(j + dj, 0, nz - 1), np.clip(i + di, 0, nx - 1)] = True
    from multiprocessing import Pool
    with Pool(4) as pool:
        return np.concatenate(pool.starmap(tile, [(f, near, R, X0, Z0) for f in sorted(pathlib.Path(folder).glob('*.laz'), key=lambda f: -f.stat().st_size)], 1))


def tile(f, near, R, X0, Z0):
    import laspy
    out, (nz, nx) = [np.zeros((0, 4))], near.shape
    with laspy.open(f) as t:
        for c in t.chunk_iterator(6_000_000):
            x, z = np.asarray(c.x) - 2538250, 1151750 - np.asarray(c.y)
            i, j = ((x - X0) / R).astype(int), ((z - Z0) / R).astype(int)
            k = np.flatnonzero((i >= 0) & (j >= 0) & (i < nx) & (j < nz))
            k = k[near[j[k], i[k]]]
            out.append(np.c_[x[k], z[k], np.asarray(c.z)[k], np.asarray(c.classification)[k]])
    return np.concatenate(out)


def metres(Q, order, keys, w):
    """Per metre of a wall: middle (x, z), metres along, 'S' stone, 'R' none, '?' cannot say; height of the stone, height of its top."""
    p = line(w)
    c = length(p)
    n = max(1, round(c[-1]))
    step, al, ac, hy, cl = c[-1] / n, [], [], [], []
    for a, b, s0 in zip(p[:-1], p[1:], c):
        L = math.dist(a[:2], b[:2])
        u = (b[:2] - a[:2]) / L
        v = np.array([-u[1], u[0]]) * w['s']
        x0, x1 = sorted((a[0], b[0]))
        z0, z1 = sorted((a[1], b[1]))
        q = Q[np.concatenate([order[np.searchsorted(keys, i * 2000 + int((z0 + 1597) // 5)):np.searchsorted(keys, i * 2000 + int((z1 + 1603) // 5), side='right')]
                              for i in range(int((x0 + 1297) // 5), int((x1 + 1303) // 5) + 1)])]
        r = q[:, :2] - a[:2]
        s, t = r @ u, r @ v
        m = (s >= 0) & (s < L) & (t > BACK) & (t < OUT)
        al.append(s0 + s[m]), ac.append(t[m]), hy.append(q[m, 2]), cl.append(q[m, 3])
    al, ac, hy, cl = map(np.concatenate, (al, ac, hy, cl))
    o = np.argsort(al, kind='stable')
    al, ac, hy, cl = al[o], ac[o], hy[o], cl[o]
    cut, out = np.searchsorted(al, np.arange(n + 1) * step), []
    for k in range(n):
        s = (k + 0.5) * step
        at = [np.interp(s, c, p[:, 0]), np.interp(s, c, p[:, 1]), s]
        t, y, g = ac[cut[k]:cut[k + 1]], hy[cut[k]:cut[k + 1]], cl[cut[k]:cut[k + 1]]
        back = t < IN
        ground = y[back & (g == 2)]
        if len(ground) < 4:
            out.append([*at, '?', 0, 0])
            continue
        y0 = float(np.median(ground))
        dense = max((back & (np.abs(y - y0) < 0.4)).sum() / (IN - BACK) / step, 1.0)
        up = ~back & (y - y0 > 0.25) & (y - y0 < 1.75)
        h, across, best = y[up] - y0, t[up], (0, 0.0, 0.0, 0)
        for x in np.arange(IN, OUT - WIDE + 0.01, 0.15) if len(h) > 1 else ():
            hs = np.sort(h[(across >= x) & (across < x + WIDE)])
            if len(hs) <= best[0]:
                continue
            count = np.searchsorted(hs, hs + TALL, side='right') - np.arange(len(hs))
            j = int(np.argmax(count))
            if count[j] > best[0]:
                best = (int(count[j]), hs[j] + TALL / 2, x + WIDE / 2, int(((h >= hs[j]) & (h <= hs[j] + TALL)).sum()))
        wide, plants = best[0] / dense / step, (g[up] == 3).mean() if up.any() else 0
        kind = '?' if dense < 4 or plants >= 0.5 else 'R' if wide < 0.15 else \
            'S' if wide >= 0.22 and best[3] < 1.6 * best[0] and 0.3 <= best[1] <= 1.45 and -0.75 <= best[2] <= 1.0 else '?'
        out.append([*at, kind, float(best[1]), y0 + float(best[1])])
    return out, step


def settle(t):
    """The kinds of a wall's metres as stretches: most of five, unknown ones as the nearest known within 6 m, nothing shorter than LEAST."""
    n, u = len(t), t.copy()
    for i in range(n):
        w = t[max(0, i - 2):i + 3]
        s, r = (w == 'S').sum(), (w == 'R').sum()
        if s + r >= 2 and s != r:
            u[i] = 'S' if s > r else 'R'
    known = np.flatnonzero(u != '?')
    for i in np.flatnonzero(u == '?') if len(known) else ():
        j = known[np.argmin(np.abs(known - i))]
        if abs(j - i) <= 6:
            u[i] = u[j]
    while True:
        lab = np.r_[0, np.cumsum(u[1:] != u[:-1])]
        runs = [np.flatnonzero(lab == g) for g in range(lab[-1] + 1)]
        short = [k for k in runs if len(k) < min(LEAST, n)]
        if not short or len(runs) == 1:
            return u, runs
        k = min(short, key=len)
        a, b = k[0] - 1, k[-1] + 1
        u[k] = u[a] if b >= n or a >= 0 and (lab == lab[a]).sum() >= (lab == lab[b]).sum() else u[b]


def main():
    walls = [w for w in json.loads(gzip.decompress(WALLS.read_bytes()))['walls'] if w['k'] in KINDS and not any(w.get(k) for k in OWN) and len(w['p']) >= 8]
    Q = points(sys.argv[sys.argv.index('--laz') + 1], walls)
    keys = np.floor((Q[:, 0] + 1300) / 5).astype(int) * 2000 + np.floor((Q[:, 1] + 1600) / 5).astype(int)
    order = np.argsort(keys, kind='stable')
    keys = keys[order]
    from shapely.geometry import LineString
    stone, none, total = [], [], {'S': 0.0, 'R': 0.0}
    for w in walls:
        if length(line(w))[-1] < 1.5:
            continue
        M, step = metres(Q, order, keys, w)
        t = np.array([q[3] for q in M])
        if (t != '?').sum() < 3:
            continue
        real = t == 'S'
        t, runs = settle(t)
        for k in runs:
            if t[k[0]] == 'S' and real[k].sum() >= 3:
                j = k[real[k]]
                h = float(np.median([M[i][4] for i in j]))
                top = np.interp(k, j, [np.median([M[i][5] for i in j if abs(i - q) <= 2]) for q in j])
                l = LineString([(M[i][0], M[i][1], y) for i, y in zip(k, top)]) if len(k) > 1 else None
                if l is None:
                    continue
                keep, a = [0], 0        # as few points as hold line and top to 8 cm
                P = np.array(l.coords)
                for b in range(2, len(P)):
                    s = np.arange(a + 1, b)
                    if np.abs(P[a] + (P[b] - P[a]) * ((s - a) / (b - a))[:, None] - P[s]).max() > 0.08:
                        a = b - 1
                        keep.append(a)
                stone.append([round(h, 2)] + [round(float(v), 2) for q in P[[*keep, len(P) - 1]] for v in q])
                total['S'] += len(k) * step
            elif t[k[0]] == 'R' and (w['k'] == 'drop' or w.get('r') or str(w.get('id')).startswith('street-')) and len(k) > 1:
                none.append([round(float(v), 1) for q in LineString([(M[i][0], M[i][1]) for i in k]).simplify(0.1).coords for v in q])
                total['R'] += len(k) * step
    FILE.write_text(json.dumps({'source': 'swissSURFACE3D 2025 (c) swisstopo', 'stone': stone, 'none': none}, separators=(',', ':')).replace('],[', '],\n['))
    print(f"{len(stone)} stretches with stone {total['S']:.0f} m, {len(none)} without {total['R']:.0f} m -> {FILE.name} ({FILE.stat().st_size} B)")


if __name__ == '__main__':
    main()
