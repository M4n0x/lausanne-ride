#!/usr/bin/env python3
"""What the 2023 photo and the 2025 laser survey say about the ground, on one 0.25 m grid (row 0 = north, x -1250, z -1500).

    COVER_SRC=<folder with pts.npy cls.npy int.npy off.npy img/> COVER_WORK=<folder> .venv/bin/python pipeline/cover/features.py [part parts]

Writes flat u8 arrays of 12000 x 10000 cells to COVER_WORK: r g b (photo, mean), std (its grain at 10 cm), int (laser brightness of the
ground), rough (ground: mm off its plane / 2).
"""
import os, sys
import numpy as np
from multiprocessing import Pool
from PIL import Image
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None
SRC, WORK = os.environ['COVER_SRC'], os.environ['COVER_WORK']
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604          # cells of the sorted laser points
RES, W, H, TILE, PAD = .25, 10000, 12000, 125., 5.
NAMES = ('r', 'g', 'b', 'std', 'int', 'rough')
load = lambda n: np.load(f'{SRC}/{n}.npy', mmap_mode='r')
_img = {}


def photo(e, n):
    if (e, n) not in _img:
        p = f'{SRC}/img/swissimage-dop10_2023_{e}-{n}_0.1_2056.tif'
        _img[e, n] = np.asarray(Image.open(p)) if os.path.exists(p) else None
    return _img[e, n]


def sample(x, z):
    E, N = x + 2538250., 1151750. - z
    out = np.zeros(x.shape + (3,), np.uint8)
    ei, ni = np.floor(E / 1000).astype(int), np.floor(N / 1000).astype(int)
    for e in np.unique(ei):
        for n in np.unique(ni):
            a, m = photo(int(e), int(n)), (ei == e) & (ni == n)
            if a is None or not m.any():
                continue
            out[m] = a[np.clip(((n * 1000 + 1000 - N[m]) * 10).astype(int), 0, 9999), np.clip(((E[m] - e * 1000) * 10).astype(int), 0, 9999)]
    return out


def tile(k):
    P, K, O, I = load('pts'), load('cls'), load('off'), load('int')
    nx = int(2500 / TILE)
    x0, z0 = -1250 + (k % nx) * TILE - PAD, -1500 + (k // nx) * TILE - PAD
    size = TILE + 2 * PAD
    n = int(size / RES)
    g = (np.arange(n * 2) + .5) * RES / 2                   # 12.5 cm samples of the 10 cm photo
    im = sample(*np.meshgrid(x0 + g, z0 + g)).astype(np.float32)
    grey = im.mean(2)
    m1, m2 = ndi.uniform_filter(grey, 5), ndi.uniform_filter(grey ** 2, 5)
    std = np.sqrt(np.maximum(m2 - m1 ** 2, 0)).reshape(n, 2, n, 2).mean((1, 3))
    im = im.reshape(n, 2, n, 2, 3).mean((1, 3))
    p, c, it = [], [], []
    i0, i1 = max(int((x0 - X0) // C), 0), min(int((x0 + size - X0) // C), NX - 1)
    for j in range(max(int((z0 - Z0) // C), 0), min(int((z0 + size - Z0) // C), NZ - 1) + 1):
        a, b = O[j * NX + i0], O[j * NX + i1 + 1]
        p.append(np.array(P[a:b])); c.append(np.array(K[a:b])); it.append(np.array(I[a:b]))
    p, c, it = np.concatenate(p), np.concatenate(c), np.concatenate(it).astype(np.float32)
    u, v = np.floor((p[:, 0] - x0) / RES).astype(int), np.floor((p[:, 1] - z0) / RES).astype(int)
    ok = (u >= 0) & (v >= 0) & (u < n) & (v < n)
    p, c, it, cell = p[ok], c[ok], it[ok], (v * n + u)[ok]
    y0 = float(np.median(p[:, 2])) if len(p) else 0.
    y = p[:, 2] - y0
    q = c == 2
    grid = lambda w, m: np.bincount(cell[m], weights=w[m] if w is not None else None, minlength=n * n).reshape(n, n).astype(np.float32)
    N, S1, S2, B = grid(None, q), grid(y, q), grid(y ** 2, q), grid(it, q)
    def smooth(s):                                             # normalised: cells without a point do not count
        w = ndi.gaussian_filter(N, s) + 1e-6
        return w, ndi.gaussian_filter(S1, s) / w, ndi.gaussian_filter(B, s) / w
    w, _, bright = smooth(1.6)
    w4, _, bright4 = smooth(8)
    bright = np.where(w > .02, bright, bright4)
    _, base, _ = smooth(2.4)
    _, basefar, _ = smooth(12)
    ground = np.where(ndi.gaussian_filter(N, 2.4) > 1e-3, base, basefar)
    # off its plane: what is left of the height after the smooth ground under each point is taken away
    r = y - ndi.map_coordinates(ground, [(p[:, 1][:] - z0)[:] / RES - .5, (p[:, 0] - x0) / RES - .5], order=1, mode='nearest')
    R2 = grid(r ** 2, q)
    rough = np.sqrt(np.maximum(ndi.gaussian_filter(R2, 2.) / (ndi.gaussian_filter(N, 2.) + 1e-6), 0))
    e = int(PAD / RES); s = slice(e, n - e)
    out = [im[..., 0], im[..., 1], im[..., 2], std * 4, (bright - 24000) / 128, rough * 500]
    a, b = (k // nx) * int(TILE / RES), (k % nx) * int(TILE / RES)
    for name, arr in zip(NAMES, out):
        f = np.memmap(f'{WORK}/{name}.u8', np.uint8, 'r+', shape=(H, W))
        f[a:a + int(TILE / RES), b:b + int(TILE / RES)] = np.clip(arr[s, s], 0, 255).astype(np.uint8)
    return k


if __name__ == '__main__':
    part, parts = (int(v) for v in sys.argv[1:3]) if len(sys.argv) > 2 else (0, 1)
    for name in NAMES:
        f = f'{WORK}/{name}.u8'
        if not os.path.exists(f) or os.path.getsize(f) != W * H:
            with open(f, 'ab') as h:
                h.truncate(W * H)
    todo = np.array_split(np.arange(int(2500 / TILE) * int(3000 / TILE)), parts)[part]
    with Pool(4) as pool:
        for i, k in enumerate(pool.imap_unordered(tile, todo.tolist(), chunksize=4)):
            pass
    print('features', part, len(todo), 'tiles')
