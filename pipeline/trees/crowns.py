#!/usr/bin/env python3
"""The lowest boughs and the real width of every crown (w23) -> two more numbers per tree in measured.json.gz: [..., low, wide] (m; low is over the ground at the stem).

    GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/crowns.py       # about 20 s; a second run gives the same

A laser point belongs to the crown it lies deepest in. The crown is cut into layers of half a metre; how much of each the points cover (cells of half a metre) says where it is
widest. From there down the boughs end where a layer covers less than SHARE of that; a hedge or shrubs below stand under a gap, or under the thinnest layer between the two.
low = -1: too few points. wide: from the narrow axis of the crown seen from above, for two crowns that touch were measured as one long one."""
import gzip, json, os, pathlib
import numpy as np
from multiprocessing import Pool
from scipy.spatial import cKDTree

ROOT, RAW = pathlib.Path(__file__).resolve().parents[2], pathlib.Path(os.environ['GREENS_RAW'])
FILE = ROOT / 'pipeline/trees/measured.json.gz'
NX, NZ, STEP, LAYERS = 504, 604, .5, 100          # the cells of veg.npy (rasters.py); half metres up
SHARE, LEAST = .15, 12


def part(rows):
    """points of these rows of cells -> tree, layer, cell (packed), and the sums for the width"""
    P, O, G = (np.load(RAW / f'{k}.npy', mmap_mode='r') for k in ('veg', 'veg-off', 'G')); q = np.asarray(P[O[rows[0] * NX]:O[rows[1] * NX]])
    q = q[(abs(q[:, 0]) < 1249.5) & (abs(q[:, 1]) < 1499.5)]
    if not len(q): return np.zeros(0, np.int64)
    T = TREES; d, k = cKDTree(T[:, :2]).query(q[:, :2], k=5, distance_upper_bound=13, workers=1); k = np.minimum(k, len(T) - 1); deep = np.where(np.isfinite(d), d / (T[k, 3] + .5), 9); b = deep.argmin(1); a = np.arange(len(q))
    t, d, deep = k[a, b], d[a, b], deep[a, b]; i, j = ((q[:, 0] + 1250) * 2).astype(int), ((q[:, 1] + 1500) * 2).astype(int); y = q[:, 2] - T[t, 4]
    m = (deep < 1.1) & (y > .3) & (y < T[t, 2] + 1) & (q[:, 2] - np.asarray(G[j.min():j.max() + 1])[j - j.min(), i] > .4) & ((d > .5) | (y > .6 * T[t, 2]))      # (the stem is no bough)
    return np.unique(((t[m] * LAYERS + np.minimum(y[m] / STEP, LAYERS - 1).astype(np.int64)) * 6000 + j[m]) * 5000 + i[m])


def lowest(cover, h):
    """layers of half a metre -> m from the ground to the lowest boughs"""
    c = np.convolve(np.r_[cover[0], cover, 0], [.25, .5, .25], 'valid'); top = min(len(c) - 1, int(h / STEP)); m = int(c[:top + 1].argmax()); full = c[m]
    if m * STEP < 1.5 and c[m:].max() > 0:         # a hedge wider than the crown over it
        gap = [k for k in range(1, top) if c[k] < .5 * c[k + 1:top + 1].max() and c[k] <= c[k - 1]]
        if gap: m = gap[0] + 1 + int(c[gap[0] + 1:top + 1].argmax()); full = c[m]
    k = m
    while k > 0 and c[k - 1] >= SHARE * full: k -= 1
    if k * STEP < 1.5:                             # down to the ground, or shrubs that reach up into it: the thinnest layer, if it is much thinner than both
        for v in range(2, min(m, 11)):
            if c[v] == c[max(0, v - 2):v + 3].min() and c[v] < .4 * full and c[v] < .6 * c[:v].max(): k = v
    return k * STEP


def init(t): global TREES; TREES = t


def main():
    rows = json.loads(gzip.decompress(FILE.read_bytes())); G = np.load(RAW / 'G.npy', mmap_mode='r'); a = np.array([r[:4] for r in rows], float)
    foot = np.asarray(G)[np.clip(((a[:, 1] + 1500) * 2).astype(int), 0, 5999), np.clip(((a[:, 0] + 1250) * 2).astype(int), 0, 4999)]; T = np.c_[a, foot]
    with Pool(8, init, (T,)) as p: key = np.unique(np.concatenate(p.map(part, [(k, min(k + 19, NZ)) for k in range(0, NZ, 19)], chunksize=1)))
    cell, tl = key % 30_000_000, key // 30_000_000; t, layer = tl // LAYERS, tl % LAYERS; n = len(T)
    cover = np.bincount(tl, minlength=n * LAYERS).reshape(n, LAYERS); low = np.array([lowest(c, h) if c.sum() >= LEAST else -1. for c, h in zip(cover, a[:, 2])])
    up = layer * STEP >= low[t]; seen = np.unique(t[up] * 30_000_000 + cell[up]); s = seen // 30_000_000; x, z = (seen % 5000) / 2, (seen % 30_000_000 // 5000) / 2; k = np.maximum(np.bincount(s, minlength=n), 1)
    mean = lambda v: np.bincount(s, v, n) / k
    mx, mz = mean(x), mean(z); xx, zz, xz = mean((x - mx[s]) ** 2), mean((z - mz[s]) ** 2), mean((x - mx[s]) * (z - mz[s])); narrow = (xx + zz) / 2 - np.sqrt(((xx - zz) / 2) ** 2 + xz ** 2)
    wide = np.where(low < 0, a[:, 3], np.minimum(a[:, 3], np.maximum(1, 2 * np.sqrt(np.maximum(narrow, 0)) + .15)))
    FILE.write_bytes(gzip.compress(json.dumps([r[:9] + [float(v), round(float(w), 1)] for r, v, w in zip(rows, low, wide)], separators=(',', ':')).encode(), 9, mtime=0))
    ok = low >= 0; print('trees', n, 'measured', int(ok.sum()), 'lowest boughs', np.quantile(low[ok], [.1, .25, .5, .75, .9]), 'of the height', np.quantile((low / a[:, 2])[ok], [.1, .25, .5, .75, .9]).round(2), 'width x', np.quantile((wide / a[:, 3])[ok], [.05, .25, .5]).round(2), 'bytes', FILE.stat().st_size)


if __name__ == '__main__': main()
