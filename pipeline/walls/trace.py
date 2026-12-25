#!/usr/bin/env python3
"""Walls measured where they stand (w19): from a seed the face of a wall is followed both ways on the classified laser points of 2025, metre by
metre, and the stretches where the game's ground is wrong beside it are written into a table that build.py joins to its lists (east.py).

    .venv/bin/python -W ignore pipeline/walls/trace.py <folder with pts.npy, cls.npy, off.npy> <seeds.json> <faces.json>

seeds.json: {name: [x, z] or [x, z, metres each way]}, near a wall. A station is a cut across the line: the medians of the ground points on both sides of the
place where they differ most. It counts as a wall where the step is LEAST or more and SHEER of it lies within 0.4 m (a bank is not). Left out are
stations in a house, on a street or across a path, under a deck, beside walls placed by hand, and stretches where the game already shows both levels.
Each line is (x, z, ground at its foot, ground on top), the low side on the right. Points are the same as in mapped.py."""
import json
import math
import multiprocessing
import os
import sys

import numpy as np
from scipy import ndimage

LEAST, SHEER = 1.0, 0.6
AGREE, FRONT = 0.8, 0.9          # m: the survey of 2021 shows both levels too, so near; room to a house: the laser takes flat roofs and canopies for ground
WRONG, BESIDE = 0.4, 0.9        # m: the game's ground this far off a level, this far beside the face
AROUND, HOLE, RUN = 5, 10, 4    # stations: a wrong stretch reaches this much further; so much between two of them is measured too; shortest line


class Points:
    """The laser's ground points round a place, in 2 m cells."""
    X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604

    def __init__(self, folder, x, z, r):
        P, K, O = (np.load(os.path.join(folder, n + '.npy'), mmap_mode='r') for n in ('pts', 'cls', 'off'))
        a, b = (int(np.clip((v - self.X0) // self.C, 0, self.NX - 1)) for v in (x - r, x + r))
        q = []
        for j in range(int(max(0, (z - r - self.Z0) // self.C)), int(min(self.NZ - 1, (z + r - self.Z0) // self.C)) + 1):
            s = slice(O[j * self.NX + a], O[j * self.NX + b + 1])
            q.append(np.asarray(P[s])[np.asarray(K[s]) == 2])
        p = np.concatenate(q).astype(float)
        self.x, self.z = p[:, 0].min(), p[:, 1].min()
        self.n, self.m = int((p[:, 0].max() - self.x) // 2) + 1, int((p[:, 1].max() - self.z) // 2) + 1
        k = ((p[:, 1] - self.z) // 2).astype(int) * self.n + ((p[:, 0] - self.x) // 2).astype(int)
        o = np.argsort(k, kind='stable')
        self.p, self.o = p[o], np.searchsorted(k[o], np.arange(self.n * self.m + 1))

    def near(self, x, z, r):
        i0, i1 = max(0, int((x - r - self.x) // 2)), min(self.n - 1, int((x + r - self.x) // 2))
        rows = range(max(0, int((z - r - self.z) // 2)), min(self.m - 1, int((z + r - self.z) // 2)) + 1)
        return np.concatenate([self.p[:0]] + [self.p[self.o[j * self.n + i0]:self.o[j * self.n + i1 + 1]] for j in rows if i1 >= i0])


def cut(P, x, z, t, reach, up=1, half=0.8):
    """The best face across t at x, z: (step, its offset to the right, level on the right, level on the left), or None. up: -1 looks for the high side on the right."""
    q = P.near(x, z, reach + 2.2)
    r = q[:, :2] - (x, z)
    m = np.abs(r @ t) < half
    v, y = (t[0] * r[:, 1] - t[1] * r[:, 0])[m], q[m, 2]
    o = np.argsort(v)
    v, y, best = v[o], y[o], []
    for w in (0.8, 1.6):                         # (the wider look bridges a hedge along the edge)
        for c in np.arange(-reach, reach + .01, .1):
            i = np.searchsorted(v, (c - w, c - .4, c - .05, c + .05, c + .4, c + w))
            if i[2] - i[0] > 3 and i[5] - i[3] > 3:
                a, b = np.median(y[i[0]:i[2]]), np.median(y[i[3]:i[5]])
                d = (a - b) * up
                if d > LEAST and i[2] - i[1] > 1 and i[4] - i[3] > 1 and (np.median(y[i[1]:i[2]]) - np.median(y[i[3]:i[4]])) * up < SHEER * d:
                    continue                     # a bank
                best.append((d - .12 * abs(c), c, b, a))
        if best and max(best)[0] > LEAST:
            break
    if not best or max(best)[0] < LEAST:
        return None
    near = [b for b in best if b[0] > max(best)[0] - .12]
    return near[len(near) // 2]


def follow(P, x, z, t, most, up=1):
    out, miss, L = [], 0, 0
    while L < most:
        c = None
        for th in (0, 20, -20, 45, -45, 70, -70, 95, -95):
            a = math.radians(th)
            u = np.array([t[0] * math.cos(a) - t[1] * math.sin(a), t[0] * math.sin(a) + t[1] * math.cos(a)])
            b = cut(P, x + u[0] * (1 + miss), z + u[1] * (1 + miss), u, .5 + .15 * miss, up)
            if b:
                s = min(b[0], 3) - abs(th) * .012 - .3 * abs(b[1])
                if c is None or s > c[0]:
                    c = s, u, b, 1 + miss
                if th == 0 and b[0] > 1.2:
                    break
        L += 1
        if c is None:
            miss += 1
            if miss > 3:
                break
            continue
        _, u, b, k = c
        n = np.array([x + u[0] * k - u[1] * b[1], z + u[1] * k + u[0] * b[1]])
        d = (n - (x, z)) / max(np.hypot(*(n - (x, z))), 1e-6)
        if len(out) > 6 and min(math.dist(n, q[:2]) for q in out[:-4]) < .8:
            break                                # round a block, or back on itself
        t = .5 * t + .5 * d if t @ d > .5 else d
        t, (x, z), miss = t / np.hypot(*t), n, 0
        out.append((x, z, b[2], b[3]))
    return out


def trace(folder, x, z, most=60, reach=4.0):
    """[(x, z, foot, top)] about every metre, the low side on the right"""
    P, best = Points(folder, x, z, most + 8), None
    for a in np.radians(np.arange(0, 360, 15)):
        t = np.array([math.cos(a), math.sin(a)])
        b = cut(P, x, z, t, reach, 1, 1.2)
        if b and (best is None or b[0] - .15 * abs(b[1]) > best[0]):
            best = b[0] - .15 * abs(b[1]), t, b
    if best is None:
        return []
    _, t, b = best
    x, z = x - t[1] * b[1], z + t[0] * b[1]
    back = [(p, q, h, l) for p, q, l, h in follow(P, x, z, -t, most, -1)]     # (seen the other way the high side is on the right)
    return back[::-1] + [(x, z, b[2], b[3])] + follow(P, x, z, t, most)


def tidy(Q):
    """Smoothed a little, but not its corners; the fewest points that stay within 0.16 m in plan and 0.3 m in height."""
    Q = np.array(Q, float)
    for c in (2, 3):                                 # (a hedge or a bank on the edge is no battlement)
        Q[:, c] = ndimage.uniform_filter1d(ndimage.median_filter(Q[:, c], min(7, len(Q) // 2 * 2 - 1), mode='nearest'), 3, mode='nearest')
    if len(Q) > 4:
        S, d = Q.copy(), np.diff(Q[:, :2], axis=0)
        S[1:-1] = .25 * Q[:-2] + .5 * Q[1:-1] + .25 * Q[2:]
        d /= np.hypot(*d.T)[:, None] + 1e-9
        sharp = np.r_[False, (d[1:] * d[:-1]).sum(1) < .77, False]
        Q = np.where(sharp[:, None], Q, S)
    return fewest(Q)


def fewest(Q, wide=1):
    keep, todo = {0, len(Q) - 1}, [(0, len(Q) - 1)]
    while todo:
        i, j = todo.pop()
        if j - i > 1:
            v = Q[j] - Q[i]
            f = np.clip((Q[i + 1:j, :2] - Q[i, :2]) @ v[:2] / max(v[:2] @ v[:2], 1e-9), 0, 1)[:, None]
            e = np.abs(Q[i + 1:j] - Q[i] - v * f)
            e = np.maximum(np.hypot(e[:, 0], e[:, 1]) / .16, e[:, 2:].max(1) / .3)
            if e.max() > wide:
                m = i + 1 + int(e.argmax())
                keep.add(m)
                todo += [(i, m), (m, j)]
    return [[round(float(v), 2) for v in Q[k]] for k in sorted(keep)]


def unlooped(r, Q):
    """The stations r without those of a loop."""
    from shapely.geometry import LineString
    i = 0
    while i < len(r) - 3:
        s = LineString(Q[[r[i], r[i + 1]], :2])
        j = next((j for j in range(len(r) - 2, i + 1, -1) if s.intersects(LineString(Q[[r[j], r[j + 1]], :2]))), None)
        if j is not None:
            r = r[:i + 1] + r[j + 1:]
        i += 1
    return r


def drawn(folder, lines, log=print):
    """Lines drawn by eye on a picture of the laser ground, set on the face they mean: {name: [[x, z], ...]} -> the same as places(), low side on the right"""
    out = {}
    for name, line in lines.items():
        L = np.array(line, float)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(L, axis=0).T))]
        S = np.linspace(0, s[-1], max(int(round(s[-1])) + 1, 2))
        C = np.stack([np.interp(S, s, L[:, k]) for k in (0, 1)], 1)
        T = np.array([L[k + 1] - L[k] for k in np.clip(np.searchsorted(s, S, 'right') - 1, 0, len(L) - 2)])
        T /= np.hypot(*T.T)[:, None]
        P = Points(folder, *C.mean(0), s[-1] / 2 + 12)
        got = np.array([b[1:] if (b := cut(P, *q, t, 1.2)) else (np.nan,) * 3 for q, t in zip(C, T)], float)
        off, corner = got[:, 0], np.r_[True, (T[1:] * T[:-1]).sum(1) < .9, True]
        for a, c in zip(np.flatnonzero(corner), np.flatnonzero(corner)[1:]):
            k = np.arange(a, c)[np.isfinite(off[a:c])]      # one side of the wall: its face is even
            if len(k):
                off[a:c] = np.interp(np.arange(a, c), k, ndimage.median_filter(off[k], min(7, len(k)), mode='nearest'))
        Q = np.column_stack([C + np.stack([-T[:, 1], T[:, 0]], 1) * np.nan_to_num(off)[:, None], got[:, 1:]])
        ok = np.isfinite(Q[:, 2])
        if ok.sum() < 2:
            log(f'{name}: no face there')
            continue
        ends = np.flatnonzero(ok)[[0, -1]]
        for c in (2, 3):
            Q[:, c] = np.interp(S, S[ok], Q[ok, c])
        Q = Q[max(ends[0] - 1, 0):ends[1] + 2]
        log(f'{name}: {int(ok.sum())} of {len(S)} stations on a face, up to {np.hypot(*(Q[:, :2] - C[max(ends[0] - 1, 0):ends[1] + 2]).T).max():.1f} m from the line drawn')
        out[name] = tidy(Q[unlooped(list(range(len(Q))), Q)])
    return out


def beside(faces, better):
    """The traced lines without the stretches that run within 1.3 m of a drawn one"""
    from shapely.geometry import MultiLineString, Point
    out = dict(better)
    if better:
        near = MultiLineString([[p[:2] for p in v] for v in better.values()]).buffer(1.3)
    for name, line in faces.items():
        V = np.array(line, float)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(V[:, :2], axis=0).T))]
        S = np.unique(np.r_[s, np.arange(0, s[-1], .5)])
        Q = np.stack([np.interp(S, s, V[:, k]) for k in range(4)], 1)
        ok = np.array([not (better and near.contains(Point(q[:2]))) for q in Q])
        if ok.all():
            out[name] = line
            continue
        runs = [r for r in np.split(np.arange(len(Q)), np.flatnonzero(np.diff(ok.astype(int))) + 1) if ok[r[0]] and S[r[-1]] - S[r[0]] > 2.5]
        out.update({f'{name}/{chr(112 + m)}': fewest(Q[r]) for m, r in enumerate(runs)})
    return out


def join_ends(faces, reach=2.6, log=print):
    """Lines that end where the next one starts are one wall: through a slit between them the ground slumps"""
    out, n = {k: [list(p) for p in v] for k, v in faces.items()}, 0
    for a in list(out):
        while a in out:
            e = out[a][-1]
            near = [(math.dist(e[:2], v[0][:2]), b) for b, v in out.items() if b != a and abs(e[2] - v[0][2]) < 1.2 and abs(e[3] - v[0][3]) < 1.2]
            if not near or min(near)[0] > reach:
                break
            b = min(near)[1]
            v = out.pop(b)
            out[a] += v[1:] if math.dist(e[:2], v[0][:2]) < .3 else v
            n += 1
    log(f'{n} ends joined')
    return out


def give_way(faces, log=print):
    """The lines clear of the ways as they are drawn now (build_roads.py has moved the paths aside as far as they go): up to 1.1 m a line moves
    off a way's surface, a way that leads through it leaves a gap."""
    import build as b
    from shapely.geometry import LineString, Point
    out, moved, gaps = {}, 0, 0
    for name, line in faces.items():
        V = np.array(line, float)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(V[:, :2], axis=0).T))]
        S = np.unique(np.r_[s, np.arange(0, s[-1], .5)])
        Q = np.stack([np.interp(S, s, V[:, k]) for k in range(4)], 1)
        N, ok, whole = Q.copy(), np.ones(len(Q), bool), LineString(V[:, :2])
        for i in b._all_tree.query(whole.buffer(8)):
            L, way = b._all_lines[i], b._path_ways[i]
            if not way['ground'] or way['w'].get('area'):
                continue
            along = lambda l, p: (np.array(l.interpolate(min(l.project(p) + .5, l.length)).coords[0]) - l.interpolate(max(l.project(p) - .5, 0)).coords[0])
            through = [] if not L.crosses(whole) else [Point(g.representative_point()) for g in getattr(L.intersection(whole), 'geoms', [L.intersection(whole)])]
            path = way['kind'] in b.PATHS                      # (one drawn along the wall, over it, moves aside: it leaves no gap)
            through = [p for p in through if not path or abs(np.linalg.det([u := along(L, p), v := along(whole, p)])) > .5 * np.hypot(*u) * np.hypot(*v)]
            for k in range(len(Q)):
                p = Point(N[k, :2])
                gap = b.way_gap(i, p)
                if not way['w'].get('e'):                      # (as wide as it is drawn)
                    gap = min(gap, L.distance(p) - way['w']['width'] / 2)
                if gap > -.07:
                    continue
                c = np.array(L.interpolate(L.project(p)).coords[0])
                d = N[k, :2] - c
                if any(p.distance(t) < .9 - gap for t in through) or not path and (gap < -1.1 or np.hypot(*d) < .05):
                    ok[k] = False
                elif path and (gap < -.6 or np.hypot(*d) < .05):
                    continue
                else:
                    N[k, :2] += d / np.hypot(*d) * (-gap - .04)
        for i in b._all_tree.query(whole.buffer(3)):              # (between two streets that meet no room is left: open there)
            way = b._path_ways[i]
            if way['ground'] and not way['w'].get('area') and way['kind'] not in b.PATHS:
                gap = lambda p: b.way_gap(i, p) if way['w'].get('e') else min(b.way_gap(i, p), b._all_lines[i].distance(p) - way['w']['width'] / 2)
                ok &= [gap(Point(q[:2])) > -.09 for q in N]
        if ok.all() and np.abs(N - Q).max() < .01:
            out[name] = line
            continue
        moved += int((np.abs(N - Q).max(1) > .01).sum())
        runs = [r for r in np.split(np.arange(len(Q)), np.flatnonzero(np.diff(ok.astype(int))) + 1) if ok[r[0]] and S[r[-1]] - S[r[0]] > 2.5]
        gaps += int((~ok).sum())
        for m, r in enumerate(runs):
            out[name if len(runs) == 1 else f'{name}/{chr(97 + m)}'] = fewest(N[r])
    log(f'{moved} places moved off a way, {gaps} left open for one')
    return out


def straightened(faces, log=print):
    """The lines that bend back and forth (even.py, zigzag) in fewer pieces, up to 0.4 m beside the face, where no way's surface is under them then"""
    import build as b
    from even import zigzag
    from shapely.geometry import LineString
    out, n = {}, 0
    bends = lambda Q: sum(q - p for p, q in zigzag(np.array(Q)[:, :2]))
    clear = lambda Q: not any(b._path_ways[i]['ground'] and not b._path_ways[i]['w'].get('area') and b.way_gap(i, LineString(np.array(Q)[:, :2]).interpolate(d)) < -.09
                              for i in b._all_tree.query(LineString(np.array(Q)[:, :2]).buffer(8)) for d in np.arange(0, LineString(np.array(Q)[:, :2]).length, .5))
    for name, line in faces.items():
        out[name] = line
        if bends(line) > 0:
            tries = [q for t in (1.5, 2, 2.5) if clear(q := fewest(np.array(line, float), t))]
            best = min(tries, key=bends, default=line)
            if bends(best) < bends(line):
                out[name], n = best, n + 1
    log(f'{n} lines laid straighter')
    return out


def places(folder, seeds, keepout=(), old=(), log=print):
    """{name: line} of the stretches worth a wall of their own. old: the lines so far; along them the ground is right because of them: they stay"""
    import build as b
    import shapely
    from shapely.geometry import LineString, Point
    from ground_check import heights
    from laser25 import inside
    from surface import bare

    class Now:
        grid = walls = None
    mine = set(seeds) | {n.split('/')[0] for n in old}
    kept = shapely.STRtree([LineString([q[:2] for q in v]) for v in dict(old).values()])
    hand = [LineString(g) for n, g in b.SPOTS + b.SPOT_DROPS if n.split('/')[0] not in mine and len(g) > 1]
    hand += [LineString([(w['p'][k], w['p'][k + 1]) for k in range(0, len(w['p']), 4)]) for w in json.loads(b.gzip.decompress(b.OUT.read_bytes()))['walls'] if w['k'] == 'portal' or w.get('u')]
    hand_tree = shapely.STRtree(hand)

    def stands(q, t):
        p, n = Point(q), np.array([-t[1], t[0]])
        if any(math.dist(q, k[:2]) < k[2] for k in keepout) or len(hand_tree.query(p, predicate='dwithin', distance=1.6)) or b.decks_at(*q):
            return False
        if any(b.fps[i].distance(p) < FRONT for i in b.fp_tree.query(p.buffer(FRONT))):
            return False
        for i in b._all_tree.query(p.buffer(12.0)):
            v, L = b._path_ways[i], b._all_lines[i]
            gap = b.way_gap(i, p)
            if gap >= 0 or not v['ground']:
                continue
            s = L.project(p)
            a, c = np.array(L.interpolate(max(s - .5, 0)).coords[0]), np.array(L.interpolate(min(s + .5, L.length)).coords[0])
            across = abs((c - a) @ n) > .6 * np.hypot(*(c - a))
            if across or gap < (-1.0 if v['kind'] in b.PATHS else -.2 if v['kind'] == 'steps' else -.5):
                return False
        return True

    def way_between(p, q):
        s, d = LineString([p, q]), (q - p) / (math.dist(p, q) + 1e-9)
        for i in b._all_tree.query(s):
            L = b._all_lines[i]
            if b._path_ways[i]['ground'] and L.intersects(s):
                m = L.project(L.intersection(s).representative_point())
                a, c = (np.array(L.interpolate(v).coords[0]) for v in (max(m - .5, 0), min(m + .5, L.length)))
                if b._path_ways[i]['kind'] not in b.PATHS or abs((c - a) @ d) < .87 * math.dist(a, c):      # (a path along the wall, drawn across it, moves aside)
                    return True
        return False

    with multiprocessing.Pool(4) as pool:
        found = pool.starmap(trace, [(folder, *s) for s in seeds.values()], chunksize=8)
    lines = {}
    for name, line in zip(seeds, found):
        lines[name] = np.array(line, float).reshape(-1, 4)
        if len(lines[name]) < RUN:
            log(f'{name}: no wall')
    lines = {k: v for k, v in lines.items() if len(v) >= RUN}
    dirs = {}
    for k, Q in lines.items():
        T = np.gradient(Q[:, :2], axis=0)
        dirs[k] = T / (np.hypot(*T.T)[:, None] + 1e-9)
    A = np.concatenate([np.concatenate([Q[:, :2] + np.stack([-T[:, 1], T[:, 0]], 1) * o for o in (BESIDE, -BESIDE)]) for Q, T in zip(lines.values(), dirs.values())])
    h, at, out, taken = heights(A[:, 0], A[:, 1], Now), 0, {}, np.zeros((0, 4))
    for name, Q in lines.items():
        T, n = dirs[name], len(Q)
        lo, hi = h[at:at + n], h[at + n:at + 2 * n]
        at += 2 * n
        bad = (np.abs(lo - Q[:, 2]) > WRONG) | (np.abs(hi - Q[:, 3]) > WRONG)
        if len(kept.geometries):
            bad |= np.array([len(kept.query(Point(q[:2]), predicate='dwithin', distance=.8)) > 0 for q in Q])
        ok = np.array([stands(q[:2], t) for q, t in zip(Q, T)])
        N = np.stack([-T[:, 1], T[:, 0]], 1)
        level = lambda want, side: np.min([np.abs(bare(*(Q[:, :2] + N * o * side).T) - want) for o in (.9, 1.5, 2.2)], 0)
        ok &= (level(Q[:, 2], 1) < AGREE) & (level(Q[:, 3], -1) < AGREE) | inside(Q[:, 0], Q[:, 1], 1.0)
        if len(taken):
            d = np.hypot(Q[:, None, 0] - taken[None, :, 0], Q[:, None, 1] - taken[None, :, 1])
            k = d.argmin(1)
            ok &= ~((d.min(1) < 1.3) & ((T * taken[k, 2:]).sum(1) > .5)) & (d.min(1) > .6)
        wide = ndimage.maximum_filter1d(bad & ok, 2 * AROUND + 1, mode='constant')
        k = np.flatnonzero(wide)
        for a, c in zip(k, k[1:]):
            wide[a:c] |= c - a <= HOLE
        use, runs = wide & ok, []
        for i in np.flatnonzero(use):
            if runs and i - runs[-1][-1] <= 2 and math.dist(Q[i, :2], Q[runs[-1][-1], :2]) < 3.2 and not (way_between(Q[runs[-1][-1], :2], Q[i, :2])):
                runs[-1].append(i)
            else:
                runs.append([i])
        m = 0
        for r in runs:
            r = unlooped(r, Q)
            if len(r) < RUN or bad[r].sum() < 2:
                continue
            out[name + (f'/{m}' if m else '')] = tidy(Q[r])
            taken = np.vstack([taken, np.hstack([Q[r, :2], T[r]])])
            m += 1
        log(f'{name}: {n} m followed, {int(bad.sum())} wrong, {int((bad & ~ok).sum())} of these cannot have a wall, {m} lines')
    return out


if __name__ == '__main__':
    folder, seeds, file = sys.argv[1:4]
    seeds = json.load(open(seeds))
    old = json.load(open(file)) if os.path.exists(file) else {}
    faces = {k: v for k, v in places(folder, seeds['seeds'], seeds.get('keepout', ()), old).items() if k not in seeds.get('drop', ())}
    faces = straightened(give_way(join_ends(beside(faces, drawn(folder, seeds.get('lines', {}))))))
    faces.update(seeds.get('hand', {}))         # read off the points by hand, foot and top too: they stay as they are
    with open(file, 'w') as f:
        f.write('{\n' + ',\n'.join(f'"{k}": {json.dumps(v)}' for k, v in faces.items()) + '\n}\n')
    print(len(faces), 'lines,', round(sum(math.dist(a[:2], c[:2]) for v in faces.values() for a, c in zip(v, v[1:]))), 'm')
