#!/usr/bin/env python3
"""Low walls and fences between the pavement and the front gardens (w20), measured on the laser points of 2025 -> borders.json.

    <python with laspy> pipeline/props/borders.py --points <folder of the copc.laz tiles> <work>   the "not classified" points up to 4 m high -> <work>/thin.npy
    .venv/bin/python -W ignore pipeline/props/borders.py <work>                                    -> borders.json; about 40 s on 12 cores

COVER_SRC = folder with pts.npy cls.npy off.npy img/ (pipeline/cover/features.py), TREES_SRC = folder with G.npy veg.npy veg-off.npy (pipeline/trees/rasters.py).
Only needed when the survey or the streets are new. build.py reads borders.json and keeps every piece off ways, doors, houses and what stands there already.

How (each step below): 1. every half metre along both sides of every way, the line of 0.3 m in which most of the points stand that hang 0.2 to 2.6 m over the street;
2. such lines in a row are one run; 3. straight pieces through the points of a run, its true ends and heights; 4. `why_not`: a car, a bicycle or a hoarding is
no wall: points beside the line, holes in it, a roof over it; 5. each place once, corners closed. Limits were set on 40 places known from street photos and
tried on others (README, "Borders")."""
import gzip
import json
import math
import os
import pathlib
import struct
import sys
from multiprocessing import Pool

import numpy as np

ROOT = pathlib.Path(__file__).resolve().parents[2]
X0, Z0, C, NX, NZ = -1260.0, -1510.0, 5.0, 504, 604                                   # the cells the points are sorted by
LOW, HIGH = 0.2, 2.6                                                                 # m over the street
SKIP = {'steps', 'platform', 'elevator', 'bus_stop'}
FOOT = {'footway', 'path', 'pedestrian', 'cycleway', 'service', 'track'}
LEAST = 2.4                                                                          # m, the shortest one


def points(laz, work):
    import glob
    import laspy
    out = []
    for f in sorted(glob.glob(laz + '/*.laz')):
        with laspy.open(f) as r:
            for p in r.chunk_iterator(4_000_000):
                c = np.asarray(p.classification)
                x, z, y = np.asarray(p.x) - 2538250, 1151750 - np.asarray(p.y), np.asarray(p.z)
                G = np.load(os.environ['TREES_SRC'] + '/G.npy', mmap_mode='r')
                i, j = np.floor((x + 1250) * 2).astype(int), np.floor((z + 1500) * 2).astype(int)
                m = np.flatnonzero((c == 1) & (i >= 0) & (i < 5000) & (j >= 0) & (j < 6000))
                h = y[m] - np.asarray(G)[j[m], i[m]]
                m = m[(h > -1) & (h < 4)]
                out.append(np.c_[x[m], z[m], y[m]].astype(np.float32))
    A = np.concatenate(out)
    k = ((A[:, 1] - Z0) // C).astype(int) * NX + ((A[:, 0] - X0) // C).astype(int)
    o = np.argsort(k, kind='stable')
    np.save(work + '/thin.npy', A[o])
    np.save(work + '/thin-off.npy', np.searchsorted(k[o], np.arange(NX * NZ + 1)))
    print(len(A), 'points')


if __name__ == '__main__' and sys.argv[1] == '--points':
    points(*sys.argv[2:])
    sys.exit()

import shapely                                                                       # noqa: E402
from PIL import Image                                                                # noqa: E402
import shapely.ops                                                                   # noqa: E402
from shapely.geometry import LineString, Point, Polygon                              # noqa: E402

Image.MAX_IMAGE_PIXELS = None
SRC, TREES, WORK = os.environ.get('COVER_SRC', ''), os.environ.get('TREES_SRC', ''), sys.argv[1] if len(sys.argv) > 1 else ''
S = None


def load():
    global S
    if S is None:
        S = [(np.load(a, mmap_mode='r'), np.load(b), k) for a, b, k in (
            (f'{SRC}/pts.npy', f'{SRC}/off.npy', np.load(f'{SRC}/cls.npy', mmap_mode='r')), (f'{WORK}/thin.npy', f'{WORK}/thin-off.npy', 1), (f'{TREES}/veg.npy', f'{TREES}/veg-off.npy', 3))]
    return S


def box(x0, z0, x1, z1):
    """[x, z, y, class] of the points in a box; classes 1 (not classified), 2 ground, 3 plants, 6 houses, 17 bridges, 26 other built things"""
    out = []
    for j in range(max(0, int((z0 - Z0) // C)), min(NZ - 1, int((z1 - Z0) // C)) + 1):
        a, b = j * NX + max(0, int((x0 - X0) // C)), j * NX + min(NX - 1, int((x1 - X0) // C)) + 1
        for P, O, k in load():
            if O[b] > O[a]:
                q = np.asarray(P[O[a]:O[b], :3], float)
                out.append(np.c_[q, np.asarray(k[O[a]:O[b]]) if not isinstance(k, int) else np.full(len(q), k)])
    q = np.concatenate(out) if out else np.zeros((0, 4))
    return q[(q[:, 0] >= x0) & (q[:, 0] < x1) & (q[:, 1] >= z0) & (q[:, 1] < z1)]


def built(q, h, behind):
    """points of a wall or fence: not classified or a built thing; or `ground` that stands 0.2 m over the ground on both sides (a low wall)"""
    return ((q[:, 3] == 1) | (q[:, 3] == 26) | ((q[:, 3] == 2) & (h > max(0, behind) + 0.2))) & (h > LOW) & (h < HIGH)


# ---- 1. the best line beside every half metre of every way
TILT = np.tan(np.radians([-14, -9, -5, -2, 0, 2, 5, 9, 14]))
BIN, HALF = 0.05, 1.25


def ways():
    out = []
    for w in json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']:
        if w['tunnel'] or w.get('area') or w['bridge'] or w['kind'] in SKIP or w.get('indoor'):
            continue
        p = np.array(w['pts'], float).reshape(-1, 2)
        p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 1e-3]]
        if len(p) > 1:
            out.append((w['kind'], p, np.array(w['e'], float).reshape(-1, 5) if w.get('e') else None, w['width'] / 2))
    return sorted(out, key=lambda a: -np.hypot(*np.diff(a[1], axis=0).T).sum())


def rows(a):
    """per side: rows [s, t, tilt, points, points within 1 m, eighths filled, points 2.6 m up and more, back edge, level of the street, x, z]"""
    kind, p, e, half = a
    seg = np.diff(p, axis=0)
    L = np.hypot(*seg.T)
    cum = np.r_[0, np.cumsum(L)]
    if cum[-1] < 3:
        return []
    s = np.arange(0.25, cum[-1], 0.5)
    k = np.clip(np.searchsorted(cum, s, 'right') - 1, 0, len(L) - 1)
    u = seg[k] / L[k, None]
    c, out = p[k] + u * (s - cum[k])[:, None], []
    for side in (-1, 1):
        kerb, pave = np.full(len(s), half), np.zeros(len(s))
        if e is not None:
            kerb = np.interp(s, e[:, 0] / 10, e[:, 1 if side < 0 else 2] / 100)
            pave = np.maximum(0, np.interp(s, e[:, 0] / 10, np.maximum(0, e[:, 3 if side < 0 else 4]) / 100))
        n = np.c_[-u[:, 1], u[:, 0]] * side
        R, far, near, big, pts = [], None, None, None, None
        for i in range(len(s)):
            if int(s[i] // 30) != far:                       # the points of 30 m, then of 4 m
                far, near = int(s[i] // 30), None
                m = (s // 30) == far
                r = (kerb[m] + pave[m]).max() + 5
                big = box(*(c[m].min(0) - r), *(c[m].max(0) + r))
            if int(s[i] // 4) != near:
                near = int(s[i] // 4)
                m = (s // 4) == near
                q = np.r_[c[m] + n[m] * (kerb[m] + pave[m] + 3.8)[:, None], c[m] + n[m] * np.maximum(0, kerb[m] - 2.6)[:, None]]
                q = np.r_[q, q + np.tile(u[m], (2, 1)) * 1.3, q - np.tile(u[m], (2, 1)) * 1.3]
                lo, hi = q.min(0), q.max(0)
                pts = big[(big[:, :2] > lo).all(1) & (big[:, :2] < hi).all(1)]
            back = kerb[i] + pave[i]
            t0 = (kerb[i] + 0.5 if pave[i] > 0.8 else kerb[i] - 0.3) if e is not None else kerb[i] - 0.4
            t1 = back + 2.2
            d = pts[:, :2] - c[i]
            S_, T = d @ u[i], d @ n[i]
            m = (abs(S_) < HALF) & (T > t0 - 1.5) & (T < t1 + 1.5)
            if m.sum() < 8:
                continue
            q, S_, T = pts[m], S_[m], T[m]
            g = (q[:, 3] == 2) | (q[:, 3] == 17)
            m = g & (T < back + 0.2) & (T > t0 - 1.2)
            if m.sum() < 4:
                continue
            y0 = np.median(q[m, 2])
            h = q[:, 2] - y0
            m = g & (T > back + 0.9) & (T < back + 2.2)
            low = built(q, h, np.median(h[m]) if m.sum() > 4 else 9.0)
            m = low & (T > t0) & (T < t1)
            if m.sum() < 3:
                continue
            best = (0, 0.0, 0.0)
            for tilt in TILT:                               # the fullest 0.3 m, straight along the way or a little across
                H = np.convolve(np.bincount(((T[m] - tilt * S_[m] - t0 + 1) / BIN).astype(int), minlength=80), np.ones(6, int), 'valid')
                if H.max() > best[0] * 1.08 or H.max() >= best[0] and abs(tilt) < abs(best[2]):
                    best = (H.max(), (int(np.flatnonzero(H == H.max()).mean()) + 3) * BIN + t0 - 1, tilt)
            _, t, tilt = best
            v = T - t - tilt * S_
            if (low & (abs(v) < 0.17)).sum() < 3:
                continue
            t += float(np.median(v[low & (abs(v) < 0.17)]))
            v = T - t - tilt * S_
            on = low & (abs(v) < 0.16)
            if on.sum() < 3:
                continue
            R.append((s[i], t, tilt, on.sum(), (low & (abs(v) < 1)).sum(), len(np.unique(((S_[on] + HALF) / 0.25).astype(int))), ((h > HIGH) & (h < 4) & (abs(v) < 0.6)).sum(), back, y0, *(c[i] + n[i] * t)))
        if R:
            out.append((kind, side, np.array(R, float)))
    return out


# ---- 2. rows that go on from each other
def runs(kind, side, R):
    R = R[(R[:, 3] >= 3) & (R[:, 5] >= 3) & (R[:, 3] >= 0.5 * R[:, 4]) & (R[:, 6] < 4)]
    out, cur = [], []
    for a in [*R, None]:
        if cur and a is not None:
            b = cur[-1]
            ds = a[0] - b[0]
            if ds <= 1.6 and abs(a[1] - b[1] - (b[2] + a[2]) / 2 * ds) < 0.12 + 0.1 * ds:
                cur.append(a)
                continue
        if cur and cur[-1][0] - cur[0][0] + 1 >= 2.5 and len(cur) >= 0.6 * ((cur[-1][0] - cur[0][0]) * 2 + 1):
            out.append((kind, side, np.array(cur)))
        cur = [a]
    return out


# ---- 3. the line through the points of a run
def corners(P, tol):
    if len(P) < 3:
        return [0, len(P) - 1]
    d = P[-1] - P[0]
    h = np.abs((P[:, 0] - P[0, 0]) * d[1] - (P[:, 1] - P[0, 1]) * d[0]) / (np.hypot(*d) or 1e-9)
    k = int(h.argmax())
    return [0, len(P) - 1] if h[k] <= tol else corners(P[:k + 1], tol)[:-1] + [k + i for i in corners(P[k:], tol)]


def straight(q, a, b):
    """the line through the points q near a-b: a point of it, its direction"""
    d, c = (b - a) / np.hypot(*(b - a)), a
    for r in (0.25, 0.15, 0.12):
        m = abs((q - c) @ np.array([-d[1], d[0]])) < r
        if m.sum() < 5:
            break
        c = q[m].mean(0)
        x = np.linalg.svd(q[m] - c, full_matrices=False)[2][0]
        x = x if x @ d > 0 else -x
        if x @ d < 0.97:
            break
        d = x
    return c, d


_photo = {}


def photo(x, z):
    """how green the photo of 2023 is"""
    E, N, out = x + 2538250.0, 1151750.0 - z, np.zeros(x.shape)
    for e, n in set(zip((E // 1000).astype(int).ravel().tolist(), (N // 1000).astype(int).ravel().tolist())):
        if (e, n) not in _photo:
            f = pathlib.Path(SRC) / f'img/swissimage-dop10_2023_{e}-{n}_0.1_2056.tif'
            _photo[e, n] = np.asarray(Image.open(f)) if f.exists() else None
        if _photo[e, n] is not None:
            m = (E // 1000 == e) & (N // 1000 == n)
            q = _photo[e, n][np.clip(((n * 1000 + 1000 - N[m]) * 10).astype(int), 0, 9999), np.clip(((E[m] - e * 1000) * 10).astype(int), 0, 9999)].astype(int)
            out[m] = 2 * q[:, 1] - q[:, 0] - q[:, 2]
    return out


def shape(a):
    kind, side, R = a
    xz, y0 = R[:, 9:11], R[:, 8]
    sm = np.array([np.median(xz[max(0, i - 1):i + 2], axis=0) for i in range(len(xz))]) if len(xz) > 4 else xz
    B = box(*(xz.min(0) - 2), *(xz.max(0) + 2))
    near = np.concatenate([((b[:, None, :2] - xz[None]) ** 2).sum(2).argmin(1) for b in np.array_split(B, 1 + len(B) * len(xz) // 2_000_000)])
    h = B[:, 2] - y0[near]
    q = B[((B[:, 3] == 1) | (B[:, 3] == 26)) & (h > LOW) & (h < HIGH), :2]
    V = sm[corners(sm, 0.15)]
    keep = [0]
    for i in range(1, len(V) - 1):                          # no legs under 1.2 m
        if math.dist(V[i], V[keep[-1]]) > 1.2 and math.dist(V[-1], V[i]) > 1.2:
            keep.append(i)
    V = V[keep + [len(V) - 1]].copy()
    V[0] -= (V[1] - V[0]) / math.dist(V[1], V[0]) * 0.6
    V[-1] += (V[-1] - V[-2]) / math.dist(V[-1], V[-2]) * 0.6
    fit = []
    for a_, b_ in zip(V, V[1:]):
        l = math.dist(a_, b_)
        d = (b_ - a_) / l
        r = q - a_
        m = (r @ d > -0.1) & (r @ d < l + 0.1) & (abs(r @ np.array([-d[1], d[0]])) < 0.4)
        fit.append(straight(q[m], a_, b_) if m.sum() > 4 else (a_, d))
    W = [fit[0][0] + fit[0][1] * ((V[0] - fit[0][0]) @ fit[0][1])]
    for (p0, d0), (p1, d1), v in zip(fit, fit[1:], V[1:]):
        det, x = d0[0] * d1[1] - d0[1] * d1[0], (p1 + d1 * ((v - p1) @ d1) + p0 + d0 * ((v - p0) @ d0)) / 2
        if abs(det) > 0.1:
            y = p0 + d0 * (((p1 - p0)[0] * d1[1] - (p1 - p0)[1] * d1[0]) / det)
            x = y if math.dist(y, v) < 0.6 else v
        W.append(x)
    W = np.array(W + [fit[-1][0] + fit[-1][1] * ((V[-1] - fit[-1][0]) @ fit[-1][1])])
    # everything beside it: s along, v towards the garden
    s, v, j, at = [], [], [], 0.0
    for a_, b_ in zip(W, W[1:]):
        l = max(1e-6, math.dist(a_, b_))
        d = (b_ - a_) / l
        r = B[:, :2] - a_
        m = np.flatnonzero((r @ d >= 0) & (r @ d < l) & (abs(r @ np.array([-d[1], d[0]])) < 2))
        s.append(at + r[m] @ d), v.append(r[m] @ np.array([-d[1], d[0]]) * side), j.append(m)
        at += l
    s, v, j = map(np.concatenate, (s, v, j))
    h, c = h[j], B[j, 3]
    m = (c == 2) & (v > 0.4) & (v < 1.5)
    low = built(B[j], h, np.median(h[m]) if m.sum() > 5 else 9.0)
    on = low & (abs(v) < 0.15)
    if on.sum() < 5:
        return []
    o = np.sort(s[on])
    ends, line = [(o[1], o[-2])], LineString(W)
    # a wall that gets higher or lower is two
    for a_, b_ in ends:
        n = int((b_ - a_) / 2)
        T = [np.percentile(h[on & (s >= a_ + 2 * i) & (s < a_ + 2 * i + 2)], 95) if (on & (s >= a_ + 2 * i) & (s < a_ + 2 * i + 2)).sum() > 2 else np.nan for i in range(n)]
        step = [(abs(np.nanmedian(T[:i]) - np.nanmedian(T[i:])), i) for i in range(2, n - 1)]
        if step and np.nanmax([x for x, _ in step]) > 0.3:
            i = max(step, key=lambda x: np.nan_to_num(x[0]))[1]
            ends.append((a_, a_ + 2 * i)), ends.append((a_ + 2 * i, b_))
            ends[ends.index((a_, b_))] = None
    out = []
    for e in ends:
        if not e or e[1] - e[0] < 0.5:
            continue
        a_, b_ = e
        L, m = b_ - a_, (s >= a_) & (s <= b_)
        w, thin = on & m, low & m
        if w.sum() < 5:
            continue
        x = lambda q: float((q & m).sum() / L)              # points per metre
        mode, peak, top = [], [], []
        for i in range(max(1, round(L / 2))):
            q = h[w & (s >= a_ + L * i / max(1, round(L / 2))) & (s <= a_ + L * (i + 1) / max(1, round(L / 2)))]
            if len(q) > 2:
                H = np.convolve(np.histogram(q, np.arange(0.2, 2.71, 0.05))[0], [1, 1, 1, 1], 'valid')
                mode.append(0.3 + 0.05 * H.argmax()), peak.append(H.max() / len(q)), top.append(np.percentile(q, 95))
        if not top:
            continue
        ground = lambda q: float(np.median(h[(c == 2) & m & q])) if ((c == 2) & m & q).sum() > 5 else math.nan
        P = shapely.ops.substring(line, a_, b_)
        ss = np.arange(a_, b_, 0.2)
        p0, p1 = (np.array([line.interpolate(max(0, t + o_)).coords[0] for t in ss]) for o_ in (-0.1, 0.1))
        d = (p1 - p0) / np.maximum(1e-6, np.hypot(*(p1 - p0).T))[:, None]
        nn, vv = np.c_[-d[:, 1], d[:, 0]] * side, np.arange(0.4, 1.4, 0.1)[:, None]
        f = dict(L=L, density=x(w), gaps=1 - float((np.histogram(s[w], np.arange(a_, b_ + 0.01, 0.5))[0] > 0).mean()) if L >= 0.51 else 0, narrow=w.sum() / max(1, (thin & (abs(v) < 1)).sum()),
                 beside=x(thin & (v < -0.25) & (v > -1.5)) + x(thin & (v > 0.25) & (v < 1.5)), under=x((c != 1) & (c != 3) & (abs(v) < 0.12) & (h < 0.2)), top=float(np.median(top)), mode=float(np.median(mode)),
                 peak=float(np.median(peak)), above=float((h[w] > np.median(mode) + 0.35).mean()), high=float(np.percentile(h[w & (h > np.median(mode) + 0.35)], 80)) if (h[w] > np.median(mode) + 0.35).any() else 0,
                 loose=float((c[w] == 1).mean()), over=x((h > HIGH) & (h < 4.5) & (c != 3) & (abs(v) < 0.8)), roof=x((c == 6) & (abs(v) < 1)), plants=x((c == 3) & (h > 0.25) & (h < HIGH) & (v > -0.25) & (v < 1.5)),
                 rise=np.nan_to_num(ground((v > 0.4) & (v < 1.5)) - ground((v < -0.3) & (v > -1.2))), off=float(np.median(R[:, 1] - R[:, 7])), first=int(np.histogram(h[w], np.arange(0.2, 1.21, 0.2))[0].argmax()),
                 green=float((photo(p0[None, :, 0] + nn[None, :, 0] * vv, p0[None, :, 1] + nn[None, :, 1] * vv) > 12).mean()) if len(ss) else 0)
        out.append(dict(f, street=kind not in FOOT, kind=kind, p=[list(q) for q in P.coords]))
    return out


# ---- 4. is it a wall or a fence that stands there for good, and which
def what(f):
    """(kind, m of wall, m in all): no ground seen through it = a wall; points far above its top = a fence on it"""
    if f['under'] < max(0.8, 0.12 * f['density']):
        if f['top'] - f['mode'] < 0.3 and f['top'] < 1.5:
            if f['mode'] < 0.95 and f['above'] > 0.06 and 0.9 < f['high'] < 2.2:       # thin bars: the laser meets one here and there
                return 'wallfence', f['mode'], f['high']
            return 'wall', f['top'], f['top']
        return 'wallfence', min(0.9, 0.3 + 0.2 * f['first']), f['top']
    return 'fence', 0.0, f['top']


def why_not(f):
    L, garden = f['L'], f['green'] > 0.4 or abs(f['rise']) > 0.12 or f['plants'] > 1.5
    if L < LEAST:
        return 'short'
    if f['gaps'] > (0.2 if L < 5 else 0.35 if L < 10 or f['narrow'] < 0.65 else 0.55):
        return 'holes'
    if f['narrow'] < 0.48 or f['beside'] > 1.1 * f['density']:
        return 'wide'                                       # a car, bicycles, a terrace
    if not 0.3 <= f['top'] <= 2.3:
        return 'height'
    if f['loose'] < 0.4 and not (f['under'] < 0.12 * f['density'] and f['top'] > 0.38 and L > 4 and f['roof'] == 0 and f['plants'] < 1 and f['peak'] > 0.7):
        return 'class'
    if f['over'] > 0.6:
        return 'roof'                                       # a bus shelter, a scaffold
    if not (-0.75 < f['off'] < 1.25 or -1.6 < f['off'] < 2.2 and L > 7 and garden):
        return 'place'
    k = what(f)[0]
    if L < 3.5 and not (f['street'] and (garden and f['narrow'] > 0.6 or f['narrow'] > 0.7 and f['density'] > 6)):
        return 'alone'                                      # a bench in a park, two motorbikes
    if k == 'fence' and f['off'] < -0.45 and f['green'] < 0.4:
        return 'site'                                       # a barrier on the pavement, paving on both sides
    if k == 'fence' and f['top'] > 1.85 and not garden:
        return 'site'                                       # the fence of a building site
    if k == 'fence' and L > 10 and f['narrow'] > 0.5 and f['beside'] < 0.6 * f['density']:
        return ''
    if k == 'fence' and (L < (3.5 if garden else 5) or f['narrow'] < (0.6 if garden else 0.7)):
        return 'fence'
    if k != 'fence' and L < 4 and not garden and f['narrow'] < 0.55:
        return 'wall'
    return ''


# ---- 5. each place once, and not where the game has something
def have():
    """what stands there already: retaining walls, the outlines of houses, hedges (as the last run left them)"""
    w = json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']
    walls = [LineString(np.array(q['p']).reshape(-1, 4)[:, :2]) for q in w if len(q['p']) > 4]
    raw, o, houses = gzip.decompress((ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes()), 8, []
    for _ in range(struct.unpack_from('<I', raw, 4)[0]):
        n = struct.unpack_from('<IffI', raw, o)[3]
        if n > 2:
            houses.append(Polygon(np.frombuffer(raw, '<f4', 2 * n, o + 16).reshape(n, 2)))
        o += 16 + 8 * n
    return shapely.STRtree([g.buffer(0.9) for g in walls]), shapely.STRtree([g.buffer(0.45) for g in houses])


def painted_places():
    """the painted places for cars: a line along the side of one is the car that stood there"""
    P = []
    for _, _, L, W, *q in json.loads((ROOT / 'pipeline/roads/street_survey.json').read_text())['stalls']:
        for x, z, h in zip(q[::3], q[1::3], q[2::3]):
            s, c = math.sin(math.radians(h)), math.cos(math.radians(h))
            P.append(Polygon([(x + s * a * L / 2 + c * b * W / 2, z - c * a * L / 2 + s * b * W / 2) for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))]).buffer(0.35))
    return shapely.STRtree(P)


def on_place(g, tree):
    near = tree.geometries[tree.query(g)]
    return len(near) > 0 and g.intersection(shapely.union_all(near)).length > 0.6 * g.length


def tidy(F):
    trees, out = have(), []
    F.sort(key=lambda f: (f['kind'] in FOOT, f['kind'] == 'service', -f['L'], f['p']))
    for f in F:
        g = LineString(f['p'])
        near = [t.geometries[i] for t in trees for i in t.query(g, 'intersects')] + [q[1].buffer(0.6) for q in out if q[1].distance(g) < 0.6]
        g = g.difference(shapely.union_all(near)) if near else g
        for q in getattr(g, 'geoms', [g]):
            if q.length >= (LEAST if q.length < f['L'] - 0.1 and not near else 1.5):
                out.append([f, q])
    P = [[np.array(c) for c in q.coords] for _, q in out]
    ends = [(k, i) for k in range(len(P)) for i in (0, -1)]
    tree, done = shapely.STRtree([Point(P[k][i]) for k, i in ends]), set()
    for a, (k, i) in enumerate(ends):                       # corners: two ends within 1.3 m of each other meet where their lines cross
        for b in tree.query(Point(P[k][i]), 'dwithin', 1.3):
            m, j = ends[b]
            if b <= a or m == k or a in done or int(b) in done:
                continue
            p, q = P[k][i], P[m][j]
            d, e = p - P[k][1 if i == 0 else -2], q - P[m][1 if j == 0 else -2]
            d, e = d / np.hypot(*d), e / np.hypot(*e)
            det, x = d[0] * e[1] - d[1] * e[0], (p + q) / 2
            if abs(det) > 0.35:
                x = p + d * (((q - p)[0] * e[1] - (q - p)[1] * e[0]) / det)
            elif math.dist(p, q) > 0.6:
                continue                                    # (a gate in a straight line)
            if math.dist(x, p) < 1.3 and math.dist(x, q) < 1.3:
                P[k][i], P[m][j] = x, x
                done |= {a, int(b)}
    return [(f, p) for (f, _), p in zip(out, P)]


if __name__ == '__main__':
    with Pool(12) as pool:
        R = [q for o in pool.imap_unordered(rows, ways(), chunksize=8) for r in o for q in runs(*r)]
        F = [f for o in pool.imap_unordered(shape, R, chunksize=16) for f in o]
    if os.environ.get('WHY'):
        import pickle
        pickle.dump(F, open(os.environ['WHY'], 'wb'))
    NO = json.loads(pathlib.Path(__file__).with_name('borders-not.json').read_text())
    works = shapely.union_all([LineString(np.array(w['pts']).reshape(-1, 2)).buffer(m) for w in json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways'] for n, m, _ in NO['streets'] if w.get('name') == n])
    cars = painted_places()
    not_ = lambda g: on_place(g, cars) or any(g.interpolate(0.5, True).distance(Point(x, z)) < r for x, z, r, _ in NO['places']) or g.intersection(works).length > 0.5 * g.length
    good = [f for f in F if not why_not(f) and not not_(LineString(f['p']))]
    lines, metres = [], {}
    for f, p in tidy(good):
        if not_(LineString(p)):
            continue
        k, w, h = what(f)
        top = [t for x, z, t, _ in NO['topped'] if LineString(p).distance(Point(x, z)) < 2]
        k, w, h = ('wallfence', f['mode'] if k == 'wallfence' else h, max(top[0], h)) if top and k != 'fence' else (k, w, h)
        m = sum(math.dist(a, b) for a, b in zip(p, p[1:]))
        metres[k] = metres.get(k, 0) + m
        lines.append([k, round(w, 1), round(h, 1)] + [round(float(v), 1) for q in p for v in q])
    lines.sort(key=lambda q: (q[0], q[3], q[4]))
    pathlib.Path(__file__).with_name('borders.json').write_text('[\n' + ',\n'.join(json.dumps(q, separators=(',', ':')) for q in lines) + '\n]\n')
    print(len(R), 'runs', len(F), 'pieces', len(good), 'good', len(lines), 'lines', {k: round(v) for k, v in metres.items()})
