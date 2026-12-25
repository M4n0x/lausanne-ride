#!/usr/bin/env python3
"""Every tree of the 2025 laser survey -> measured.json.gz (committed): [x, z, height, crown radius, peaked, evergreen, r, g, b].

    GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/measure.py       # about 40 s

The survey names its green points itself: no colour test (it lost copper beeches, bare crowns and trees in shade). Bare crowns of April are thin: gaps up to
a metre belong to them. The top is the highest point; the photo of 2023 gives the colour only."""
import gzip, json, os, pathlib, sys
import numpy as np
from multiprocessing import Pool
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from lidar import ROOT, RES, mask_polys, ortho

RAW = pathlib.Path(os.environ['GREENS_RAW'])
load = lambda k: np.load(RAW / f'{k}.npy')
W = 5000


def trunks(rows):
    """Trunks the laser hit under the bare crowns: a column of green points from 0.6 to 2.85 m, thin and with air round it -> x, z."""
    X0, Z0, C, NX, B = -1260., -1510., 5., 504, .25; P, O, G = (np.load(RAW / f'{k}.npy', mmap_mode='r') for k in ('veg', 'veg-off', 'G'))
    q = np.asarray(P[O[rows[0] * NX]:O[rows[1] * NX]]); q = q[(abs(q[:, 0]) < 1249.5) & (abs(q[:, 1]) < 1499.5)]
    if not len(q): return np.zeros((0, 2))
    y = q[:, 2] - np.asarray(G[int((q[:, 1].min() + 1500) * 2):int((q[:, 1].max() + 1500) * 2) + 1])[((q[:, 1] + 1500) * 2).astype(int) - int((q[:, 1].min() + 1500) * 2), ((q[:, 0] + 1250) * 2).astype(int)]
    z0 = Z0 + rows[0] * C; i, j = ((q[:, 0] + 1250) / B).astype(int), ((q[:, 1] - z0) / B).astype(int); levels = np.zeros((int((rows[1] - rows[0]) * C / B) + 1, 10000), np.int8)
    for k in range(5):
        m = (y > .6 + .45 * k) & (y <= 1.05 + .45 * k); one = np.zeros(levels.shape, bool); one[j[m], i[m]] = True; levels += ndi.maximum_filter(one, 3)
    lab, n = ndi.label(levels >= 4, np.ones((3, 3)))
    if not n: return np.zeros((0, 2))
    size = np.bincount(lab.ravel())[1:]; at = np.array(ndi.center_of_mass(lab > 0, lab, np.arange(1, n + 1))); air = ndi.uniform_filter((levels >= 2).astype(np.float32), 13)
    ok = (size * B * B < 1.2) & (air[at[:, 0].astype(int), at[:, 1].astype(int)] < .3)
    return np.c_[(at[ok, 1] + .5) * B - 1250, z0 + (at[ok, 0] + .5) * B]


def cut(job):
    """A stand without separate tops -> evenly spread crowns (k-means): clipped rows stand close, free crowns are wide."""
    i, pts, h, flat, seen = job; area = len(pts) * RES * RES; one = min(20 + 2.2 * h if flat else 30 + 5.5 * h, 6 + .85 * h * h)      # a low tree is no wider than it is high
    long = np.sqrt(np.divide(*np.linalg.eigvalsh(np.cov(pts.T))[::-1]))                    # a row of crowns that touch: as many as it is longer than wide
    k = max(int(round(area / one)) if area >= 1.7 * one else 1, int(long + .4) if long > 1.6 else 1)
    fixed = []                                                                             # trunks 3 m or more apart are trees of their own
    for t in seen:
        if all(np.hypot(*(t - o)) > 3 / RES for o in fixed): fixed.append(t)
    k = max(min(k, int(area / 7)), len(fixed) if area > 9 * len(fixed) else 1)
    if k < 2: return i, None
    fixed = np.array(fixed[:k], np.float32).reshape(-1, 2); rng = np.random.default_rng(i); c = pts[rng.choice(len(pts), k, replace=False)]; thin = pts[::max(1, len(pts) // (120 * k))]; c[:len(fixed)] = fixed
    for _ in range(8):
        lab = cKDTree(c).query(thin)[1]; n = np.bincount(lab, minlength=k); u = n > 0
        c[u] = np.stack([np.bincount(lab, thin[:, a], k)[u] / n[u] for a in (0, 1)], 1); c[:len(fixed)] = fixed
    return i, cKDTree(c).query(pts)[1]


def main():
    T, nhi, nlo, Gn = load('T'), load('nhi'), load('nlo'), load('Gn')
    seen = (nhi >= 2) | (T > 2.4)
    canopy = ndi.binary_opening(ndi.binary_closing(seen, iterations=2), structure=np.ones((3, 3)))
    # a bare crown is a cloud of twigs: the surface through its highest points
    top = ndi.maximum_filter(np.where(T > 2, T, 0), size=3); raw = np.where(canopy, top, 0)
    # tall trees have wide crowns, and their boughs are no trees of their own: smoother and with a wider window (0.4 of the height across)
    smooth = np.zeros_like(raw); peaks = np.zeros_like(canopy)
    for lo, hi, sigma, size in ((2., 6, 1.4, 5), (6, 9, 1.6, 7), (9, 13, 2., 11), (13, 18, 2.2, 11), (18, 24, 2.7, 15), (24, 60, 3.2, 19)):
        f = ndi.gaussian_filter(raw, sigma) / np.maximum(ndi.gaussian_filter(canopy.astype(np.float32), sigma), .35); m = (raw >= lo) & (raw < hi); smooth[m] = f[m]
        yy, xx = np.ogrid[-(size // 2):size // 2 + 1, -(size // 2):size // 2 + 1]
        peaks |= (f >= ndi.maximum_filter(f, footprint=xx * xx + yy * yy <= (size / 2) ** 2)) & (f >= lo) & (f < hi)
    peaks &= canopy
    marks, n = ndi.label(peaks, structure=np.ones((3, 3))); marks = marks.astype(np.int32); marks[~canopy] = -1
    seg = ndi.watershed_ift((255 - np.clip(smooth * 6, 0, 254)).astype(np.uint8), marks, structure=np.ones((3, 3))); seg[seg < 0] = 0
    at = np.flatnonzero(seg); lab = seg.ravel()[at]; o = np.argsort(lab, kind='stable'); at, lab = at[o], lab[o]          # the green cells, tree by tree
    first = np.searchsorted(lab, np.arange(1, n + 2)); tops = top.ravel()[at]; jobs = []
    with Pool(6) as pool: stems = np.concatenate(pool.map(trunks, [(k, min(k + 38, 604)) for k in range(0, 604, 38)]))
    cell = ((stems[:, 1] + 1500) / RES).astype(int) * W + ((stems[:, 0] + 1250) / RES).astype(int); of = seg.ravel()[cell]; inside = {}
    for t, k in zip(stems, of): inside.setdefault(int(k), []).append(((t[1] + 1500) / RES - .5, (t[0] + 1250) / RES - .5))
    print('trunks', len(stems), 'under a crown', int((of > 0).sum()))
    for i in np.flatnonzero(np.diff(first) >= 60):
        q = slice(first[i], first[i + 1]); h = float(np.median(tops[q])); flat = 1 - float(tops[q].mean()) / float(tops[q].max()) < .22
        jobs.append((int(i), np.c_[at[q] // W, at[q] % W].astype(np.float32), min(h, 24), flat, np.array(inside.get(int(i) + 1, []), np.float32).reshape(-1, 2)))
    with Pool(6) as pool:
        for i, part in pool.imap_unordered(cut, jobs, chunksize=40):
            if part is not None: q = slice(first[i], first[i + 1]); lab[q] = np.where(part == 0, i + 1, n + part); n += int(part.max())
    k = np.bincount(lab, minlength=n + 1)[1:]; per = lambda v: np.bincount(lab, v, n + 1)[1:] / np.maximum(k, 1); take = lambda a: a.ravel()[at].astype(np.float64)
    area = k * RES * RES; o = np.lexsort((take(smooth), lab)); last = np.searchsorted(lab[o], np.arange(1, n + 1), side='right') - 1; peak = at[o][last]
    high = np.zeros(n + 1); np.maximum.at(high, lab, take(T)); high = high[1:]; mean, pts, cz, cx = per(tops), per(take(nhi)) * k, per(at // W + 0.), per(at % W + 0.)
    roof = per(take(mask_polys(1)))
    # leaves in April: the laser hardly reaches the ground under them (yew, cedar, spruce, laurel)
    g = np.minimum(take(Gn), 40); open_ = per(g) / np.maximum(per(g + np.minimum(take(nhi), 200) + take(nlo)), .1)
    rgb = ortho(); col = np.stack([per(take(rgb[..., c])) for c in range(3)], 1)
    whole = np.zeros(W * 6000, np.int32); whole[at] = lab; stem = {}
    for t, k in zip(stems, whole[cell]): stem.setdefault(int(k), []).append(t)
    out, gone = [], dict(small=0, roof=0, pole=0)
    for i in range(n):
        r = float(np.sqrt(area[i] / np.pi)); h = float(high[i])
        if area[i] < 2 or h < 3.2: gone['small'] += 1; continue
        if roof[i] > .6: gone['roof'] += 1; continue
        if (r < 1. and h > 7) or (r < 1.4 and h > 13) or pts[i] < 6 and h > 3.5: gone['pole'] += 1; continue      # a mast, a cable, a crane
        x, z = (cx[i] * .6 + (peak[i] % W) * .4 + .5) * RES - 1250, (cz[i] * .6 + (peak[i] // W) * .4 + .5) * RES - 1500
        t = min(stem.get(i + 1, []), key=lambda t: np.hypot(t[0] - x, t[1] - z), default=None)                        # its own trunk, where the laser hit it
        if t is not None and np.hypot(t[0] - x, t[1] - z) < max(2.5, .8 * r): x, z = t; gone['stem'] = gone.get('stem', 0) + 1
        out.append([round(float(x), 1), round(float(z), 1), round(h, 1), round(r, 1), round(float(1 - mean[i] / max(h, 1)), 2), round(1 - float(open_[i]), 2)] + [int(v) for v in col[i]])
    (ROOT / 'pipeline/trees/measured.json.gz').write_bytes(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
    print('trees', len(out), gone, 'bytes', (ROOT / 'pipeline/trees/measured.json.gz').stat().st_size)


if __name__ == '__main__':
    main()
