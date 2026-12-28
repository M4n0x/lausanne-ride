#!/usr/bin/env python3
"""Streets, drives and pavements end where the hedge begins: corrects the edges of street_survey.json by the hedges of the laser survey.

    GREENS_RAW=<folder of pipeline/trees/rasters.py> .venv/bin/python pipeline/roads/hedge_edges.py found.json          # looks, 6 s
    ... hedge_edges.py found.json --put                                                                                # and corrects the survey

After build_roads.py (it reads the edges as drawn). Across every measured street, metre by metre, from its open middle outwards: where does dense growth of 0.5 to 4.2 m
begin (the points themselves, strips of 10 cm)? Where a clear kerb stands right at a hedge the growth begins OVER m before it: leaves hang out over the edge. An edge drawn more than
SLACK m behind that place moves there: the pavement gets narrower, or, where less than NARROW m of it would be left, the kerb moves. Edges only ever move inwards.
Not moved: under boughs (the light still reaches the ground), inside paint, bays and crossings, and the places of hedge_edges.json, looked at one by one. (w20t) A real kerb under a hedge
moves too: nobody sees it there, and a hedge that stands over a drawn street is left out of the game."""
import json
import os
import pathlib
import sys
from multiprocessing import Pool

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
SURVEY, EYE = ROOT / 'pipeline/roads/street_survey.json', ROOT / 'pipeline/roads/hedge_edges.json'
RAW = pathlib.Path(os.environ.get('GREENS_RAW', '/nowhere'))
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604          # cells of ground.npy and veg.npy
B, NB = .1, 260                                            # strips across, m, and how many: 13 m to each side
OVER, SLACK, NARROW, LONG = .25, .3, .6, 4.               # m
_p = _paint = _keep = None


def points(name):
    global _p
    if _p is None:
        _p = {k: (np.load(RAW / f'{k}.npy', mmap_mode='r'), np.load(RAW / f'{k}-off.npy')) for k in ('ground', 'veg')}
    return _p[name]


def along(pts, X, reach=NB * B / 2):
    """(s, t) of points: m along the line and across it, right > 0; None beyond its ends"""
    d = np.diff(pts, axis=0)
    L = np.hypot(*d.T)
    cum = np.r_[0, np.cumsum(L)]
    best, s, t = np.full(len(X), reach ** 2), np.full(len(X), -1.), np.zeros(len(X))
    for i in range(len(L)):
        u, r = d[i] / L[i], X[:, :2] - pts[i]
        a, v = r @ u, u[0] * r[:, 1] - u[1] * r[:, 0]
        k = np.clip(a, 0, L[i])
        q = (a - k) ** 2 + v ** 2
        m = q < best
        best[m], s[m], t[m] = q[m], (cum[i] + k)[m], np.copysign(np.sqrt(q[m]), v[m])
    return s, t, cum[-1]


def profile(pts):
    """per metre along a way and strip of 10 cm across: ground (m over the way's line), number of ground points, growth 0.3-1.2, 0.5-4.2 and over 4.2 m"""
    d = np.hypot(*np.diff(pts, axis=0).T)
    cum = np.r_[0, np.cumsum(d)]
    q = np.arange(0, cum[-1] + 2, 2.)
    ci, cj = (np.interp(q, cum, pts[:, 0]) - X0) // C, (np.interp(q, cum, pts[:, 1]) - Z0) // C
    cells = sorted({(int(j) + b) * NX + int(i) + a for i, j in set(zip(ci, cj)) for a in range(-3, 4) for b in range(-3, 4) if 0 <= i + a < NX and 0 <= j + b < NZ})
    X = {}
    for name in ('ground', 'veg'):
        P, O = points(name)
        part = [P[O[k]:O[k + 1]] for k in cells if O[k + 1] > O[k]]
        X[name] = np.concatenate(part).astype(float) if part else np.zeros((0, 3))
    n = int(cum[-1])
    if n < 3 or len(X['ground']) < 50:
        return None
    key = {}
    for name, x in X.items():
        s, t, L = along(pts, x)
        m = (s > 0) & (s < min(L, n))
        key[name] = (s[m].astype(int), np.clip(((t[m] + NB * B / 2) / B).astype(int), 0, NB - 1), x[m, 2])
    si, ti, y = key['ground']
    N = n * NB
    cnt = np.bincount(si * NB + ti, minlength=N).reshape(n, NB).astype(float)
    y0 = np.median(y)
    tot = np.bincount(si * NB + ti, y - y0, N).reshape(n, NB)
    mid = np.s_[NB // 2 - 15:NB // 2 + 15]
    a, b = np.convolve(cnt[:, mid].sum(1), np.ones(3), 'same'), np.convolve(tot[:, mid].sum(1), np.ones(3), 'same')
    ok = a > 5
    if ok.sum() < 2:
        return None
    lev = np.interp(np.arange(n), np.nonzero(ok)[0], b[ok] / a[ok])
    G = np.where(cnt > 0, tot / np.maximum(cnt, 1) - lev[:, None], np.nan)
    F = G.copy()                                                 # the ground under the growth: that of the nearest strip towards the line
    for j in range(NB // 2 + 1, NB):
        F[:, j] = np.where(np.isnan(F[:, j]), F[:, j - 1], F[:, j])
    for j in range(NB // 2 - 1, -1, -1):
        F[:, j] = np.where(np.isnan(F[:, j]), F[:, j + 1], F[:, j])
    si, ti, y = key['veg']
    h = y - y0 - lev[si] - np.nan_to_num(F)[si, ti]
    count = lambda lo, hi: np.bincount((si * NB + ti)[(h > lo) & (h <= hi)], minlength=N).reshape(n, NB).astype(float)
    return np.stack([np.nan_to_num(G), cnt, count(.3, 1.2), count(.5, 4.2), count(4.2, 60)])


def fronts(P, left, right):
    """For both sides, every metre: how far from the line the hedge begins (nan: none), and what tells a hedge from boughs"""
    n = P.shape[1]
    W = np.stack([np.apply_along_axis(np.convolve, 0, q, np.ones(5), 'same') for q in np.stack([P[1], P[2], P[3], P[4]])]) if n >= 5 else np.repeat(P[1:].sum(1, keepdims=True), n, 1)
    span = np.convolve(np.ones(n), np.ones(5), 'same') if n >= 5 else np.full(n, float(n))
    g = np.apply_along_axis(np.convolve, 1, W[2], np.ones(3) / 3, 'same') / (span[:, None] * B)                          # points a square metre
    out = np.full((2, n, 5), np.nan)                          # front, depth of the hedge, light under it, crown over it, share of low growth
    for s in range(n):
        lo, hi = NB // 2 - int(left[s] / B), NB // 2 + int(right[s] / B)
        free = np.convolve(g[s], np.ones(12) / 12, 'same')   # 1.2 m without growth to start from: the nearest to the middle of the street as drawn
        c = [j for j in range(max(lo + 5, 7), min(hi - 4, NB - 7)) if free[j] < .8 and W[0][s, j - 6:j + 7].sum() > 4 * span[s]]
        if not c:
            continue
        c = min(c, key=lambda j: abs(j - (lo + hi) / 2))
        for k, step in ((0, -1), (1, 1)):
            q = np.arange(c, NB - 1 if step > 0 else 0, step)
            v, light, low, over = g[s, q], W[0][s, q], W[1][s, q], W[3][s, q]
            for j in range(3, len(q) - 12):
                if v[j] < 2:
                    continue
                full = np.percentile(v[j:j + 10], 80)
                if full >= 5 and v[j] >= .4 * full and v[j:j + 5].min() >= .3 * full:
                    e = j + 5
                    while e < len(q) and v[e] >= .3 * full:
                        e += 1
                    before = light[max(0, j - 12):max(1, j - 2)].mean()
                    a = np.s_[j + 3:j + 10]
                    if over[a].sum() > 1.5 * v[a].sum() * span[s] * B and light[a].mean() > .5 * before:
                        continue                          # boughs with the paving in the light under them: the hedge may stand behind
                    out[k, s] = (abs(q[j] + (step < 0) - NB / 2) * B * (1 if (q[j] - NB / 2) * step >= 0 else -1), (e - j) * B, light[a].mean() / max(before, .1),
                                 over[j:j + 20].sum() / max(W[2][s, q][j:j + 20].sum(), 1), low[a].sum() / max(W[2][s, q][a].sum(), 1))
                    break
    return out


def step(P, s0, s1, side, t0, t1):
    """the clearest rise of the ground between t0 and t1 m outwards, over the metres s0 to s1: (where, m high)"""
    q = NB // 2 + np.arange(int(round(t0 / B)), int(round(t1 / B)))
    q = q if side > 0 else NB - 1 - q
    q = q[(q >= 0) & (q < NB)]
    n, h = P[1][s0:s1][:, q].sum(0), (P[0][s0:s1][:, q] * P[1][s0:s1][:, q]).sum(0)
    best = (None, 0.)
    for j in range(3, len(q) - 3):
        a, b = np.s_[j - 3:j], np.s_[j + 1:j + 4]
        if n[a].sum() >= 8 and n[b].sum() >= 6 and (d := h[b].sum() / n[b].sum() - h[a].sum() / n[a].sum()) > best[1]:
            best = (round(t0 + (j + .5) * B, 2), round(float(d), 3))
    return best


def groups(ok, gap):
    """[(from, to)] of the true ones, holes of up to `gap` closed"""
    k = np.flatnonzero(ok)
    if not len(k):
        return []
    cut = np.flatnonzero(np.diff(k) > gap + 1)
    return list(zip(k[np.r_[0, cut + 1]], k[np.r_[cut, len(k) - 1]] + 1))


def paint():
    """every painted stroke of the survey as points, one every 0.3 m: (n, 2), sorted by x"""
    global _paint
    if _paint is not None:
        return _paint
    S, out = json.load(open(SURVEY, encoding='utf-8')), []
    first = dict(bays=3, yellow=2, white=4, guides=3, tracks=3, strips=2, zigzags=1, bars=2, slabs=1)
    lines = [(q[i:]) for k, i in first.items() for q in S[k]] + [q[5] for q in S['lines']] + [q[1] for k in ('halts', 'noparking', 'boxes') for q in S[k]] + [q[3] for q in S['red']]
    for q in lines:
        a = np.array(q[:len(q) // 2 * 2], float).reshape(-1, 2)
        out.append(a)
        L = np.hypot(*np.diff(a, axis=0).T)
        out += [a[i] + (a[i + 1] - a[i]) * np.arange(.3, l, .3)[:, None] / l for i, l in enumerate(L) if .3 < l < 8]
    out += [np.array([q[2:4], q[4:6]], float) for q in S['zebras']] + [np.array([q[1:3], q[3:5]], float) for q in S['teeth']]
    out += [np.array([q[1:3]], float) for k in ('arrows', 'signs', 'words', 'zones') for q in S[k]]
    _paint = np.concatenate(out)
    _paint = _paint[np.argsort(_paint[:, 0])]
    return _paint


def look(w):
    pts = np.array(w['pts'], float).reshape(-1, 2)
    pts = pts[np.r_[True, np.hypot(*np.diff(pts, axis=0).T) > 1e-6]]
    P = profile(pts) if len(pts) > 1 else None
    if P is None:
        return []
    n = P.shape[1]
    S, e = np.arange(n) + .5, np.array(w['e'], float).reshape(-1, 5)
    at = lambda k: np.interp(S, e[:, 0] / 10, e[:, k] / 100)
    kerb, pave = (at(1), at(2)), (np.maximum(at(3), 0), np.maximum(at(4), 0))
    F, out = fronts(P, *(np.maximum(k, .8) for k in kerb)), []
    for k, side in ((0, -1), (1, 1)):
        f, depth, light, crown, low = F[k].T
        edge = kerb[k] + pave[k]
        hedge = np.isfinite(f) & (depth >= .5) & (crown < 1.5)
        near = np.r_[False, np.abs(np.diff(f)) < .5] | np.r_[np.abs(np.diff(f)) < .5, False]
        free = np.array([not by_eye(w['id'], side, s) for s in range(n)])
        for a, b in groups(hedge & near & (f < edge - SLACK) & free, 2):
            if b - a < LONG:
                continue
            q = f[a:b].copy()
            q[~(hedge & near)[a:b]] = np.nan
            q = np.interp(np.arange(b - a), np.flatnonzero(np.isfinite(q)), q[np.isfinite(q)])
            smooth = np.array([np.median(q[max(0, i - 3):i + 4]) for i in range(len(q))])
            m = np.s_[a:b]
            # nothing of a tree over it or right behind it; or else the ground under it lies in its shade, or it is green down to the foot: boughs let the light through
            if np.nanmedian(crown[m]) > .1 and not (np.nanmedian(light[m]) < .5 or np.nanmedian(low[m]) > .2):
                continue
            kb, pv = float(np.median(kerb[k][m])), float(np.median(pave[k][m]))
            fr = float(np.median(smooth))
            out.append(propose(P, a, b, k, smooth, kerb[k][m], pave[k][m], painted(pts, a, b, side)) | dict(way=w['id'], name=w.get('name'), kind=w['kind'], side=side, s=[int(a), int(b)], front=[round(float(v), 2) for v in smooth], kerb=round(kb, 2), pave=round(pv, 2),
                            deep=round(float(np.median(edge[m] - smooth)), 2), depth=round(float(np.nanmedian(depth[m])), 2), light=round(float(np.nanmedian(light[m])), 2), crown=round(float(np.nanmedian(crown[m])), 2),
                            low=round(float(np.nanmedian(low[m])), 2), step=step(P, a, b, side, fr - .4, fr + .9), at_kerb=step(P, a, b, side, kb - .5, kb + .5),
                            width=round(float(np.median((kerb[0] + kerb[1])[m])), 2), xz=[round(float(v), 1) for v in place(pts, (a + b) / 2, side * fr)]))
    return out


def painted(pts, a, b, side):
    """how far out the paint of the street lies, every metre from a to b (0: none on that side)"""
    X, lo, hi = paint(), pts.min(0) - NB * B / 2, pts.max(0) + NB * B / 2
    X = X[np.searchsorted(X[:, 0], lo[0]):np.searchsorted(X[:, 0], hi[0])]
    s, t, _ = along(pts, X[(X[:, 1] > lo[1]) & (X[:, 1] < hi[1])])
    m = (s >= 0) & (t * side > 0)
    s, t = s[m], t[m] * side
    return np.array([max(t[(s > i - 1) & (s < i + 2)], default=0.) for i in range(a, b)])


def propose(P, a, b, k, front, kerb, pave, paint_):
    """the new kerb and pavement of each metre of a stretch: `new` [[kerb, pavement], ...], `how`: what moves"""
    side, fr = (-1, 1)[k], float(np.median(front))
    edge = kerb + pave
    at, high = step(P, a, b, side, fr - .3, fr + .9)
    over = float(np.clip(at - fr, 0, .6)) if at is not None and .06 < high < .5 and at - fr < .65 else OVER              # the kerb or the edging itself, where the ground shows it
    held = np.where(paint_ > 0, paint_ + .1, 0)                                      # an edge never moves inside its paint
    new = np.minimum(np.maximum(front + over, held), edge)
    real, rise = step(P, a, b, side, float(np.median(kerb)) - .4, float(np.median(kerb)) + .4)
    walk = pave > .3
    if walk.mean() > .5:
        left = new - kerb
        if np.median(left) >= NARROW:
            return dict(how='pavement', new=[[round(float(q), 2), round(max(float(v), NARROW), 2) if o > .3 else 0] for q, v, o in zip(kerb, left, walk)], over=round(over, 2), paint=round(float(np.median(paint_)), 2))
        at, high = step(P, a, b, side, fr - 2.2, fr + over - NARROW + .1)              # the kerb before the pavement that is left
        if at is not None and .05 < high < .25 and at > np.percentile(paint_, 90):
            q = new - (fr + over - at)
            return dict(how='both', new=[[round(float(v), 2), round(float(n - v), 2)] for v, n in zip(q, new)], over=round(over, 2), paint=round(float(np.median(paint_)), 2))
    how = 'kerb gone' if walk.mean() > .5 else 'edge'
    if 'edge' == how and .06 < rise < .3 and np.median(edge - front) < 1 and (at is None or high < .06 or abs(real - at) < .15):
        how = 'real kerb'
    return dict(how=how, new=[[round(float(v), 2), -1 if how == 'kerb gone' else None] for v in new], over=round(over, 2), paint=round(float(np.median(paint_)), 2))


def lone(r):
    """a lone tree, tub or bush that stands on the paving: short and far from the drawn edge, or short and the ground under it in full light"""
    m, move = r['s'][1] - r['s'][0], [r['kerb'] + r['pave'] - k - max(p or 0, 0) for k, p in r['new']]
    if r['deep'] < 1.5 and r['depth'] > r['deep'] + .3 and r['light'] < .6 and r['crown'] < .1:
        return False                                            # (w20t: it goes on behind the drawn edge, dark below: the end of a hedge)
    return float(np.median(move)) > 1 and m < 8 or r['light'] >= .8 and m <= 16


def by_eye(way, side, s):
    global _keep
    if _keep is None:
        _keep = json.load(open(EYE, encoding='utf-8'))['keep']
    return any(k[0] == way and k[1] == side and k[2] <= s < k[3] for k in _keep)


def place(pts, s, t):
    L = np.hypot(*np.diff(pts, axis=0).T)
    cum = np.r_[0, np.cumsum(L)]
    i = min(int(np.searchsorted(cum, s, 'right')) - 1, len(L) - 1)
    u = (pts[i + 1] - pts[i]) / L[i]
    return pts[i] + u * (s - cum[i]) + np.array([-u[1], u[0]]) * t


RAMP, TOL, LANE, LEAST = 10, .1, 2.6, .12                  # dm in which an edge goes over to the old one; m; m between two hedges at least; m an edge moves at least


def arcs(S):
    """places along the kerbs that a rounded corner of the survey ends on: the kerb stays there"""
    out = []
    for _, qx, qz, ux, uz, vx, vz, r in S['corners']:
        T = r / np.tan(np.arccos(np.clip(ux * vx + uz * vz, -1, 1)) / 2)
        out += [(qx + x * k, qz + z * k) for x, z in ((ux, uz), (vx, vz)) for k in np.arange(0, min(T, 30) + .6, .5)]
    return np.array(out)


def thinned(s, v):
    """the rows that say something (Douglas-Peucker over all columns)"""
    keep, todo = {0, len(s) - 1}, [(0, len(s) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = np.abs(v[a + 1:b] - v[a] - (v[b] - v[a]) * ((s[a + 1:b] - s[a]) / (s[b] - s[a]))[:, None]).max(1)
        if d.max() > TOL:
            k = a + 1 + int(d.argmax())
            keep.add(k)
            todo += [(a, k), (k, b)]
    return sorted(keep)


def put(R):
    """the stretches into the survey: rows only where an edge changes; the other side and all other rows stay as they are"""
    raw = open(SURVEY, encoding='utf-8').read()
    S = json.loads(raw)
    dump = lambda v: json.dumps(v, separators=(',', ':'), ensure_ascii=False)
    assert dump(S) == raw, 'the survey is written in another way than expected'
    W, corner, sides = {w['id']: w for w in json.load(open(ROOT / 'public/data/roads/roads.json'))['ways']}, arcs(S), {}
    for r in sorted(R, key=lambda r: r['s'][0]):
        if r['how'] != 'lone' and np.median([r['kerb'] + r['pave'] - k - max(p or 0, 0) for k, p in r['new']]) >= LEAST and str(r['way']) in S['ways']:
            sides.setdefault((r['way'], r['side']), []).append(r)
    for (way, side), runs in sides.items():
        rows, c = np.array(S['ways'][str(way)]).reshape(-1, 5), 1 if side < 0 else 2
        pts, end = np.array(W[way]['pts'], float).reshape(-1, 2), int(rows[-1, 0])
        pts = pts[np.r_[True, np.hypot(*np.diff(pts, axis=0).T) > 1e-6]]
        val = lambda q, k, A=rows: float(np.interp(q, A[:, 0], A[:, k]))
        flag = lambda q, k, A=rows: int(A[max(0, np.searchsorted(A[:, 0], q, 'right') - 1), k])

        def at(q, A=rows):                                                       # the row there; no pavement stays none up to the next row
            q = min(max(int(q), 0), end)
            hit = np.flatnonzero(A[:, 0] == q)
            return [int(v) for v in A[hit[0]]] if len(hit) else [q, round(val(q, 1, A)), round(val(q, 2, A)), *(flag(q, k, A) if flag(q, k, A) <= 0 else max(round(val(q, k, A)), 0) for k in (3, 4))]
        parts = []                                                                # [stations, [kerb, pavement]] of each piece, cm
        for r in runs:
            q = np.unique(np.minimum(10 * np.arange(*r['s']) + 5, end))
            v = np.zeros((len(q), 2))
            for i, (kerb, pave) in enumerate(r['new'][:len(q)]):
                old = at(q[i])
                kerb, reach = min(round(100 * kerb), old[c]), old[c] + max(old[c + 2], 0)
                if r['how'] != 'pavement' and np.hypot(*(corner - place(pts, q[i] / 10, side * old[c] / 100)).T).min() < .8:
                    kerb, pave = old[c], old[c + 2] / 100 if old[c + 2] > 0 else None                    # (a rounded corner ends there)
                v[i] = kerb, old[c + 2] if pave is None else min(100 * pave, reach - kerb) if pave > 0 else pave
            if len(q) < 2:
                continue
            k = thinned(q, np.c_[v[:, 0], v[:, 0] + np.maximum(v[:, 1], 0), 100 * (v[:, 1] <= 0)] / 100)
            if parts and q[0] - parts[-1][0][-1] <= 2 * RAMP + 10:                                       # a gate, a gap: straight on to the next hedge
                parts[-1] = [np.r_[parts[-1][0], q[k]], np.r_[parts[-1][1], v[k]]]
            else:
                parts.append([q[k], v[k]])
        new = {}
        for r in rows:                                                             # (two rows at one station are a jump: the second half a step later)
            new[int(r[0]) + .5 * (int(r[0]) in new)] = [int(v) for v in r]
        inner = set()
        for q, v in parts:
            a, b = int(q[0]) - RAMP, int(q[-1]) + RAMP
            ends = [(e, at(e)[c], at(e)[c + 2]) for e in (a, b) if 0 < e < end]
            pins = sorted([(int(x), *y) for x, y in zip(q, v)] + ends + ([(0, *v[0])] if a <= 0 and q[0] > 0 else []) + ([(end, *v[-1])] if b >= end and q[-1] < end else []))
            P = np.array(pins, float)
            for x in sorted(set(P[:, 0].astype(int)) | {x for x in new if P[0, 0] <= x <= P[-1, 0]}):
                row = new[x][:] if x in new else at(x)
                kerb, i = min(round(float(np.interp(x, P[:, 0], P[:, 1]))), row[c]), max(0, int(np.searchsorted(P[:, 0], x, 'right')) - 1)
                pave = P[i, 2] if P[i, 2] <= 0 else np.interp(x, P[:, 0], np.maximum(P[:, 2], 0))
                pave = row[c + 2] if row[c + 2] <= 0 else pave                     # (where none was measured none begins)
                reach, kerb = row[c] + max(row[c + 2], 0), max(kerb, min(row[c], 100 * LANE - row[3 - c]))
                row[c], row[c + 2] = kerb, int(pave) if pave <= 0 else max(0, min(round(float(pave)), reach - kerb))
                new[x] = row
                inner |= {x} - set(int(e) for e in P[:, 0])
        out = [new[x] for x in sorted(new)]
        t = [out[0]]
        for q, n in zip(out[1:-1], out[2:]):                                       # an old row between new ones: only if it still says something
            p = t[-1]
            f = (q[0] - p[0]) / max(n[0] - p[0], 1)
            if q[0] not in inner or q[0] in (p[0], n[0]) or any(np.sign(p[k]) != np.sign(q[k]) or np.sign(n[k]) != np.sign(q[k]) or abs(p[k] + (n[k] - p[k]) * f - q[k]) > 2 for k in (1, 2, 3, 4)):
                t.append(q)
        S['ways'][str(way)] = [int(v) for q in t + [out[-1]] for v in q]
    done = dump(S)
    open(SURVEY, 'w', encoding='utf-8').write(done)


def main():
    W = [w for w in json.load(open(ROOT / 'public/data/roads/roads.json'))['ways'] if w.get('e') and not w.get('tunnel') and not w.get('area') and not w.get('bridge')]
    with Pool(10) as p:
        R = [r for q in p.imap(look, W, chunksize=8) for r in q]
    for r in R:
        if lone(r):
            r['how'] = 'lone'
    json.dump(R, open(sys.argv[1], 'w'), separators=(',', ':'))
    m = lambda q: sum(r['s'][1] - r['s'][0] for r in q)
    print(len(R), 'stretches,', m(R), 'm; deeper than 1 m', m([r for r in R if r['deep'] > 1]), 'than 2 m', m([r for r in R if r['deep'] > 2]))
    for how in sorted({r['how'] for r in R}):
        print(f"  {how}: {sum(r['how'] == how for r in R)}, {m([r for r in R if r['how'] == how])} m")
    if '--put' in sys.argv:
        put(R)


if __name__ == '__main__':
    main()
