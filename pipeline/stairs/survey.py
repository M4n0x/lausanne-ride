#!/usr/bin/env python3
"""Measures every open flight of stairs in the 2025 laser survey -> pipeline/stairs/survey.json (committed; build.py reads it).

    .venv/bin/python -W ignore pipeline/stairs/survey.py <folder with pts.npy, cls.npy, off.npy>

Per way (highway=steps): `y` = [[s, height], ...], the line through the middle of the treads as straight pieces, landings level (s in metres
along the way of roads.json, `L` its length); `l`, `r` = the ground beside it, left and right, every 2 m (null: nothing to see there);
`tl`, `tr` = the top of a parapet there; `w` = width, where the ground beside shows the edges of the flight on both sides; `p` = its true
line, where the mapped one lies more than 0.2 m beside it. CHAINS: flights with level landings between them, measured as one.

    ... survey.py <folder> --sides        after build.py, which then runs once more

reads the ground beside the flights again, right beside the width they are drawn with (stairs.json: often narrower than what the survey took
for the flight, and `l`, `r` were the ground up to 2 m further out: the foot of the Calvaire stairs stood in a bank 1 m high) -> sides.json.
"""
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604      # the cells the points are sorted by
BIN, FLAT, LAND = 0.25, 0.13, 0.9                      # m along the flight; slope of a landing at most; m a landing is long at least


def load(folder):
    return (np.load(os.path.join(folder, 'pts.npy'), mmap_mode='r'), np.load(os.path.join(folder, 'cls.npy'), mmap_mode='r'), np.load(os.path.join(folder, 'off.npy')))


def points(data, x0, z0, x1, z1):
    P, K, O = data
    q, k = [], []
    a, b = max(0, int((x0 - X0) // C)), min(NX - 1, int((x1 - X0) // C))
    for j in range(max(0, int((z0 - Z0) // C)), min(NZ - 1, int((z1 - Z0) // C)) + 1):
        s = slice(O[j * NX + a], O[j * NX + b + 1])
        q.append(np.asarray(P[s], float)); k.append(np.asarray(K[s]))
    return np.concatenate(q), np.concatenate(k)


def along(pts, Q):
    """s, t (right +) of points beside a line; ok = not past its ends"""
    seg = np.diff(pts, axis=0); L = np.hypot(*seg.T); S = np.r_[0, np.cumsum(L)]
    best = np.full(len(Q), 1e9); s = np.zeros(len(Q)); t = np.zeros(len(Q)); ok = np.zeros(len(Q), bool)
    for i in range(len(L)):
        if L[i] < 1e-3:
            continue
        d = seg[i] / L[i]; r = Q[:, :2] - pts[i]; u = r @ d; v = d[0] * r[:, 1] - d[1] * r[:, 0]
        c = np.clip(u, 0, L[i]); D = np.hypot(u - c, v); m = D < best
        best[m] = D[m]; s[m] = S[i] + c[m]; t[m] = (np.where(v < 0, -1, 1) * D)[m]
        ok[m] = ~(((i == 0) & (u < -0.02)) | ((i == len(L) - 1) & (u > L[i] + 0.02)))[m]
    return S[-1], s, t, ok


def pieces(s, y, L):
    """The profile as straight pieces: level landings, and between them flights of one slope each"""
    if len(s) < 4:
        return None
    g = np.arange(0, L + 1e-6, 0.1); f = np.interp(g, s, y)
    k = 5                                              # (slope over a metre: longer than a tread)
    sl = np.array([np.polyfit(g[max(0, i - k):i + k + 1], f[max(0, i - k):i + k + 1], 1)[0] for i in range(len(g))])
    flat = np.abs(sl) < FLAT
    runs, i = [], 0
    while i < len(g):
        j = i
        while j + 1 < len(g) and flat[j + 1] == flat[i]:
            j += 1
        if flat[i] and g[j] - g[i] >= (LAND - 0.45 if i and j + 1 < len(g) else 0.3):
            m = (g >= g[i]) & (g <= g[j])
            runs.append([max(0, g[i] - (0.25 if i else 0)), min(L, g[j] + (0.25 if j + 1 < len(g) else 0)), float(np.median(f[m]))])
        i = j + 1
    kn = []
    for a, b, h in runs:
        kn += [[a, h], [b, h]]
    if not kn or kn[0][0] > 0.05:
        first = kn[0][0] if kn else L
        m = s <= max(first, 1.2); kn.insert(0, [0, float(np.polyval(np.polyfit(s[m], y[m], 1), 0)) if m.sum() > 3 else float(y[0])])
    if kn[-1][0] < L - 0.05:
        last = kn[-1][0]
        m = s >= min(last, L - 1.2); kn.append([L, float(np.polyval(np.polyfit(s[m], y[m], 1), L)) if m.sum() > 3 else float(y[-1])])
    # one more knot where a flight between two landings is not straight
    for _ in range(4):
        e = np.abs(np.interp(g, [q[0] for q in kn], [q[1] for q in kn]) - f); i = int(np.argmax(e))
        if e[i] < 0.14 or min(abs(g[i] - q[0]) for q in kn) < 0.8:
            break
        kn = sorted(kn + [[float(g[i]), float(f[i])]])
    return [[round(a, 2), round(h, 2)] for a, h in kn]


# flights and the landings between them that lie in one cut, bottom to top: the first is the id, the others go with it
CHAINS = {949415049: [949415040, 949415048, 949415041, 306299643]}      # Escalier de Bel-Air


def rough(p, Q, G, climb=0.):
    """How badly the ground along a line fits a flight: spread across it, jumps between neighbouring strips, and what is missing of `climb` (m)"""
    L, s, t, ok = along(p, Q)
    m = ok & G & (np.abs(t) < 0.55); n = max(3, int(round(L / 0.4)))
    if m.sum() < 3 * n * 0.4:
        return 9.
    b = np.clip((s[m] / L * n).astype(int), 0, n - 1); z = Q[m, 2]
    o = np.lexsort((z, b)); b, z = b[o], z[o]; a = np.searchsorted(b, np.arange(n)); c = np.searchsorted(b, np.arange(n), 'right')
    k = c - a >= 3
    if k.sum() < 3:
        return 9.
    md = z[(a + c)[k] // 2]; sp = z[np.minimum(c - 1, a + (9 * (c - a)) // 10)[k]] - z[(a + (c - a) // 10)[k]]
    st = np.nonzero(k)[0]; ju = np.abs(np.diff(md)) / np.diff(st)
    return float(np.mean(np.maximum(sp - 0.2, 0)) + np.sum(np.maximum(ju - 0.32, 0)) + 0.5 * (1 - k.mean()) + 0.4 * max(0., 0.75 * climb - (md.max() - md.min())))


def shifted(p, a, b):
    """The line moved to its right, by a at its start and b at its end"""
    d = np.diff(p, axis=0); L = np.hypot(*d.T); S = np.r_[0, np.cumsum(L)]; u = d / np.maximum(L, 1e-6)[:, None]
    n = np.r_[u[:1], (u[1:] + u[:-1]) / 2, u[-1:]] if len(u) > 1 else np.r_[u, u]
    n = np.c_[-n[:, 1], n[:, 0]] / np.maximum(np.hypot(*n.T), 1e-6)[:, None]
    return p + n * (a + (b - a) * S / S[-1])[:, None]


def true_line(p, Q, K, climb):
    G = K == 2; r0 = rough(p, Q, G, climb)
    if r0 < 0.12 or len(p) > 6:
        return p, r0, r0
    best = (r0 - 0.05, 0., 0.)
    for a in np.arange(-1.6, 1.61, 0.2):
        for b in np.arange(-1.6, 1.61, 0.2):
            r = rough(shifted(p, a, b), Q, G, climb) + 0.02 * (abs(a) + abs(b))
            if r < best[0]:
                best = (r, a, b)
    return shifted(p, best[1], best[2]), r0, best[0]


def edges(Q, K, s, t, ok, L, hw):
    """Distance of the left and right edge from the line, in the first and in the second half: [l, r, l, r], or None"""
    c = np.round(s / 0.25); m = ok & (K == 2) & (np.abs(t) < 0.5); u = np.unique(c[m])
    if len(u) < 4:
        return None
    y = np.array([np.median(Q[m & (c == v), 2]) for v in u]); d = Q[:, 2] - np.interp(s, u * 0.25, y); out = []
    for lo, hi in ((0.2, L / 2), (L / 2, L - 0.2)):
        for sd in (-1, 1):
            e = None
            for a in np.arange(0.4, 4.5, 0.1):
                k = ok & (K != 5) & (t * sd >= a) & (t * sd < a + 0.1) & (s > lo) & (s < hi)
                if k.sum() >= 4 and np.mean(np.abs(d[k]) < 0.25) < 0.45:
                    e = a; break
            out.append(e)
    return None if None in out else out


def measure(w, data):
    p = np.array(w['pts'], float).reshape(-1, 2); mapped = p
    x0, z0 = p.min(0) - 5; x1, z1 = p.max(0) + 5
    Q, K = points(data, x0, z0, x1, z1)
    p, before, after = true_line(p, Q, K, (w.get('stepCount') or 0) * 0.16)
    for _ in range(3):                                 # onto the middle between its edges
        L, s, t, ok = along(p, Q); e = edges(Q, K, s, t, ok, L, w['width'] / 2)
        if e is None or max(abs(e[1] - e[0]), abs(e[3] - e[2])) / 2 < 0.1 or abs(e[1] - e[0]) + abs(e[3] - e[2]) > 4 or len(p) > 6:
            break
        q = shifted(p, (e[1] - e[0]) / 2, (e[3] - e[2]) / 2)
        if rough(q, Q, K == 2) > rough(p, Q, K == 2) + 0.03:
            break
        p = q
    L, s, t, ok = along(p, Q)
    hw, g = w['width'] / 2, ok & (K == 2)
    out = dict(L=round(L, 2))
    if np.abs(p - mapped).max() > 0.2:
        out['p'] = np.round(p, 2).ravel().tolist()
    n = max(2, int(round(L / BIN)))
    e = np.linspace(0, L, n + 1); c = (e[1:] + e[:-1]) / 2
    mid = g & (np.abs(t) < min(0.8, 0.7 * hw))
    b = np.clip(np.searchsorted(e, s, 'right') - 1, 0, n - 1)
    med = np.array([np.median(Q[mid & (b == i), 2]) if (mid & (b == i)).sum() >= 3 else np.nan for i in range(n)])
    have = np.isfinite(med)
    out['seen'] = round(float(have.mean()), 2)
    if have.sum() >= 4 and have.mean() > 0.35:
        out['raw'] = [None if np.isnan(v) else round(float(v), 2) for v in med]
        out['y'] = pieces(c[have], med[have], L)
        prof = lambda q: np.interp(q, [k[0] for k in out['y']], [k[1] for k in out['y']])
        # the edges: out from the middle, the first 10 cm strip that no longer lies on the treads
        d = Q[:, 2] - prof(s); lim = []
        for sd in (-1, 1):
            edge = None
            for a in np.arange(0.4, 4.5, 0.1):
                m = ok & (K != 5) & (t * sd >= a) & (t * sd < a + 0.1) & (s > 0.3) & (s < L - 0.3)
                if m.sum() < 5:
                    continue
                if np.mean(np.abs(d[m]) < 0.28) < 0.45:
                    edge = a; break
            lim.append(edge)
        if None not in lim:
            out['w'], out['off'] = round(float(sum(lim)), 1), round(float((lim[1] - lim[0]) / 2), 2)
        hl, hr = (lim[0] or hw), (lim[1] or hw)
    else:
        hl = hr = hw
    m2 = max(2, int(round(L / 2)) + 1); at = np.linspace(0, L, m2)
    for nm, top, sd, h in (('l', 'tl', -1, hl), ('r', 'tr', 1, hr)):
        side, up = [], []
        for a in at:
            m = g & (np.abs(s - a) < 1.0) & (t * sd > h + 0.45) & (t * sd < h + 1.6)
            side.append(round(float(np.median(Q[m, 2])), 2) if m.sum() >= 6 else None)
            m = ok & ~np.isin(K, (3, 4, 5)) & (np.abs(s - a) < 1.0) & (t * sd > h - 0.05) & (t * sd < h + 0.45)
            up.append(round(float(np.percentile(Q[m, 2], 85)), 2) if m.sum() >= 6 else None)
        out[nm], out[top] = side, up
    return out


def start(folder):
    global DATA
    DATA = load(folder)


def one(w):
    return measure(w, DATA)


def beside(f):
    """`l`, `r` of a flight of stairs.json at its own line and width"""
    p = np.array(f['p'], float).reshape(-1, 2); x0, z0 = p.min(0) - 5; x1, z1 = p.max(0) + 5
    Q, K = points(DATA, x0, z0, x1, z1); L, s, t, ok = along(p, Q); g = ok & (K == 2); out = {}
    for k, sd in (('l', -1), ('r', 1)):
        v = []
        for a in np.linspace(0, L, max(2, int(round(L / 2)) + 1)):
            u = t * sd - f['w'] / 2; m = g & (np.abs(s - a) < 0.7) & (u > 0.35) & (u < 1.25)
            y = Q[m, 2] - np.polyval(np.polyfit(s[m] - a, Q[m, 2], 1), s[m] - a) if m.sum() >= 5 else None
            # (where a wall or a step lies in that strip there is no one level: the wider look of measure() stays)
            v.append(round(float(np.median(Q[m, 2])), 2) if y is not None and np.ptp(np.percentile(y, (10, 90))) < 0.4 else None)
        out[k] = v
    return dict(w=f['w'], p=f['p'], **out)


def sides():
    with open(os.path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json')) as f:
        fl = [q for q in json.load(f)['flights'] if not q.get('own') and not q.get('fixed')]
    with open(os.path.join(ROOT, 'pipeline', 'stairs', 'by_hand.json')) as f:
        hand = json.load(f)['flights']
    fl = [q for q in fl if str(q['id']) not in hand]
    with Pool(6, initializer=start, initargs=(sys.argv[1],)) as pool:
        out = dict(zip((str(q['id']) for q in fl), pool.map(beside, fl, chunksize=8)))
    with open(os.path.join(ROOT, 'pipeline', 'stairs', 'sides.json'), 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(len(out), 'flights')


def main():
    if '--sides' in sys.argv:
        return sides()
    with open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')) as f:
        every = json.load(f)['ways']
    ways = [w for w in every if w['kind'] == 'steps' and not w['bridge'] and not w['tunnel']]
    by = {w['id']: w for w in every}
    for first, rest in CHAINS.items():
        w = by[first] = dict(by[first], stepCount=None, pts=list(by[first]['pts']))
        for i in rest:
            w['pts'] += by[i]['pts'][2:]
        ways = [w if v['id'] == first else v for v in ways if v['id'] not in rest]
    ways = [w for w in ways if len(w['pts']) >= 4]
    with Pool(6, initializer=start, initargs=(sys.argv[1],)) as pool:
        out = dict(zip((str(w['id']) for w in ways), pool.map(one, ways, chunksize=8)))
    p = os.path.join(ROOT, 'pipeline', 'stairs', 'survey.json')
    with open(p, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    print(len(out), 'flights,', sum('y' in v for v in out.values()), 'with a profile,', sum('w' in v for v in out.values()), 'with both edges;', os.path.getsize(p) // 1024, 'KB')


if __name__ == '__main__':
    main()
