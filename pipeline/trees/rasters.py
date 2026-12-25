#!/usr/bin/env python3
"""Laser survey of April 2025 -> half-metre rasters of what grows (GREENS_RAW=<folder>, about 1 min and 1.6 GB of downloads, 5000 x 6000, x from -1250, z from -1500).

    sh pipeline/trees/fetch_laser.sh $GREENS_RAW/laz && <python with laspy> pipeline/trees/rasters.py points && .venv/bin/python pipeline/trees/rasters.py

G ground (m), T highest green point over it, nhi / base: number of green points over 3 m and the height of the lowest ones, nlo / Hlo / Mlo: number of those
from 0.4 to 3 m and their height (90 % and middle one), Gn: ground points (many under a crown = no leaves in April)."""
import glob, os, sys
import numpy as np
from multiprocessing import Pool

R = os.environ['GREENS_RAW'] + '/'
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604
W, H, RES = 5000, 6000, .5


def tile(f):
    import laspy
    out = []
    with laspy.open(f) as r:
        for p in r.chunk_iterator(4_000_000):
            c = np.asarray(p.classification); m = (c == 2) | (c == 3)
            x, z = np.asarray(p.x)[m] - 2538250, 1151750 - np.asarray(p.y)[m]; q = (x > X0) & (x < X0 + NX * C) & (z > Z0) & (z < Z0 + NZ * C)
            out.append(np.c_[x, z, np.asarray(p.z)[m], c[m]][q].astype(np.float32))
    return np.concatenate(out)


def points():
    with Pool(4) as p: a = np.concatenate(p.map(tile, sorted(glob.glob(R + 'laz/*.laz'))))
    for k, name in ((2, 'ground'), (3, 'veg')):
        q = a[a[:, 3] == k, :3]; c = ((q[:, 1] - Z0) // C).astype(np.int64) * NX + ((q[:, 0] - X0) // C).astype(np.int64); o = np.argsort(c, kind='stable')
        np.save(R + name + '.npy', q[o]); np.save(R + name + '-off.npy', np.searchsorted(c[o], np.arange(NX * NZ + 1))); print(name, len(q))


def part(name, a):
    P, O = np.load(R + name + '.npy', mmap_mode='r'), np.load(R + name + '-off.npy'); p = np.asarray(P[O[a[0] * NX]:O[a[1] * NX]])
    i, j = np.floor((p[:, 0] + 1250) / RES).astype(int), np.floor((p[:, 1] + 1500) / RES).astype(int); m = (i >= 0) & (i < W) & (j >= 0) & (j < H)
    return (j * W + i)[m], p[m, 2].astype(np.float64)


def ground(a):
    c, y = part('ground', a)
    if not len(c): return None
    j0 = c.min() // W; n = (c.max() // W + 1 - j0) * W; k = np.bincount(c - j0 * W, minlength=n)
    return j0, np.bincount(c - j0 * W, y - 400, n).reshape(-1, W), k.reshape(-1, W)


def veg(a):
    c, y = part('veg', a)
    if not len(c): return None
    j0 = c.min() // W; n = (c.max() // W + 1 - j0) * W; y = y - np.asarray(np.load(R + 'G.npy', mmap_mode='r')[j0:j0 + n // W]).ravel()[c - j0 * W]
    g = (y > .4) & (y < 60); c, y = c[g] - j0 * W, y[g]; o = np.lexsort((y, c)); c, y = c[o], y[o]; T = np.zeros(n, np.float32); T[c] = y

    def pick(m, q):
        cc, yy = c[m], y[m]; k = np.bincount(cc, minlength=n); r = np.zeros(n, np.float32); u = k > 0
        r[u] = yy[(np.searchsorted(cc, np.arange(n)) + ((k - 1) * q).astype(int))[u]]; return k.astype(np.uint16).reshape(-1, W), r.reshape(-1, W)
    nlo, Hlo = pick(y <= 3, .9); _, Mlo = pick(y <= 3, .5); nhi, base = pick(y > 3, .08)
    return j0, dict(T=T.reshape(-1, W), nlo=nlo, Hlo=Hlo, Mlo=Mlo, nhi=nhi, base=base)


def rasters():
    from scipy import ndimage as ndi
    rows = [(k, min(k + 38, NZ)) for k in range(0, NZ, 38)]; S, N = np.zeros((H, W)), np.zeros((H, W), np.int64)
    with Pool(8) as pool:
        for r in pool.imap(ground, rows):
            if r: S[r[0]:r[0] + len(r[1])] += r[1]; N[r[0]:r[0] + len(r[1])] += r[2]
        G = np.where(N > 0, S / np.maximum(N, 1), np.nan); hole = np.isnan(G); F = G[tuple(ndi.distance_transform_edt(hole, return_distances=False, return_indices=True))]
        np.save(R + 'G.npy', (np.where(hole, ndi.uniform_filter(F, 5), G) + 400).astype(np.float32)); np.save(R + 'Gn.npy', np.minimum(N, 255).astype(np.uint8)); out = {}
        for r in pool.imap(veg, rows):
            for k, a in (r[1] if r else {}).items():
                o = out.setdefault(k, np.zeros((H, W), a.dtype)); s = slice(r[0], r[0] + len(a)); o[s] = np.maximum(o[s], a)       # two parts share a row of cells
    for k, o in out.items(): np.save(R + k + '.npy', o)
    print('crowns', round((out['nhi'] > 0).sum() * .25 / 1e4, 1), 'ha')


if __name__ == '__main__':
    points() if 'points' in sys.argv else rasters()
