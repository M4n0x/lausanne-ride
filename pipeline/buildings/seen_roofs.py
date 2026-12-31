"""Roofs the laser of 2025 saw standing over the ground (w19, report 77).

A roof level with the ground beside it is either a lawn or a car park on a garage, which is drawn as ground with the roof under it, or the roof of a
shop at the foot of a street's wall, which has to be seen. The 2 m grid cannot tell the two apart: under a house it climbs from the lower level to the
upper one and comes near the roof somewhere. That took the roofs of the shops along the Avenue Jean-Jacques-Mercier, then their outline, and with
it the only thing that holds the ground under a roof (pipeline/terrain/under_roofs.py). The surveys can: the laser files its points as ground or as
building, and the bare ground of 2021 lies on a garden, but not on a shop.

`seen_roofs.bin.gz` holds the metre cells that are building on top, without areas at least WIDE cells wide where the ground of 2021 lies on
that roof (gardens, car parks, courts), and without roofs one walks onto from beside (flush()): u32 rows, u32 columns, then one bit per cell, from (X0, Z0) on.

  .venv/bin/python -W ignore pipeline/buildings/seen_roofs.py <folder with pts.npy, cls.npy, off.npy>     # makes it (a few seconds)"""
import gzip
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'seen_roofs.bin.gz')
X0, Z0, NX, NZ = -1260, -1510, 2520, 3020
LAYER = 0.4         # m: the points this close under the top one of a cell are its surface
ON, WIDE = 0.6, 5   # m between the ground of 2021 and a roof it lies on; cells: a narrower strip is the slope that climbs through the roof
MOST = 0.6          # so much of a cell's surface has to be building
LEVEL, SHARE, MEET = 0.4, 0.15, 5   # m; share of a roof's edge; m of its edge: where the ground beside it is as high, one walks onto it
# Halls whose roof lies level with a path along one side and a storey and more over the yard on the other: [why, outline]. Both rules below hold them for gardens
HALLS = [['the gym hall at the sports field of the Elysée school: 7 m over the pitch, its planted roof was laid under the ground in pieces (w27)',
          [(-247.9, 609.6), (-177.9, 629.5), (-173.6, 614.05), (-243.4, 593.7)]]]
_grid = None


def grid():
    global _grid
    if _grid is None:
        b = gzip.decompress(open(FILE, 'rb').read())
        nz, nx = struct.unpack_from('<II', b)
        _grid = np.unpackbits(np.frombuffer(b, np.uint8, offset=8), count=nz * nx).reshape(nz, nx).astype(bool)
    return _grid


def seen(x, z):
    """Is there a roof on top at x, z (arrays)?"""
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    i, j = np.floor(x - X0).astype(int), np.floor(z - Z0).astype(int)
    ok = (i >= 0) & (j >= 0) & (i < NX) & (j < NZ)
    return ok & grid()[np.where(ok, j, 0), np.where(ok, i, 0)]


_B = np.array([((i + 1 / 3) / 6, (j + 1 / 3) / 6) for i in range(6) for j in range(6 - i)])
_B = np.column_stack([1 - _B.sum(axis=1), _B])


def share(T):
    """How much of each triangle [n, 3, xyz] the laser saw as a roof."""
    P = np.einsum('kj,tjc->tkc', _B, T)
    return seen(P[:, :, 0], P[:, :, 2]).mean(axis=1) if len(T) else np.zeros(0)


def flush(roof, top, ground):
    """Roofs one walks onto from beside (w19): a yard on a garage goes on level with the ground next to it, a shop's roof lies under its street. Pieces
    of roof at one level are taken whole, where the ground meets SHARE of their edge within LEVEL of their height."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    no = np.full(roof.shape, -1, np.int64)
    no[roof] = np.arange(int(roof.sum()))
    n, pairs, edge, level = int(roof.sum()), [], np.zeros(int(roof.sum())), np.zeros(int(roof.sum()))
    for dj, di in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        J, I = np.nonzero(roof)
        a, b = J + dj, I + di
        ok = (a >= 0) & (b >= 0) & (a < roof.shape[0]) & (b < roof.shape[1])
        J, I, a, b = J[ok], I[ok], a[ok], b[ok]
        step = np.abs(top[a, b] - top[J, I])
        same = roof[a, b] & (step < LEVEL)
        if dj + di > 0:
            pairs.append((no[J, I][same], no[a, b][same]))
        np.add.at(edge, no[J, I][~same], 1)
        near = ground[a, b] & (step < LEVEL)
        np.add.at(level, no[J, I][near], 1)
    p, q = (np.concatenate(k) for k in zip(*pairs))
    _, piece = connected_components(coo_matrix((np.ones(len(p), bool), (p, q)), shape=(n, n)), directed=False)
    e, f = np.bincount(piece, edge), np.bincount(piece, level)
    out = np.zeros(roof.shape, bool)
    out[roof] = (f >= np.maximum(MEET, SHARE * e))[piece]
    return out


def make(folder):
    import shapely
    from scipy import ndimage
    sys.path.insert(0, os.path.join(HERE, '..', 'terrain'))
    from surface import bare
    P, K = np.load(os.path.join(folder, 'pts.npy'), mmap_mode='r'), np.load(os.path.join(folder, 'cls.npy'), mmap_mode='r')
    top = np.full(NZ * NX, -np.inf, np.float32)
    nr, n = np.zeros(NZ * NX, np.int32), np.zeros(NZ * NX, np.int32)
    for step in (0, 1):
        for a in range(0, len(P), 10_000_000):
            q, k = np.asarray(P[a:a + 10_000_000]), np.asarray(K[a:a + 10_000_000])
            i, j = np.floor(q[:, 0] - X0).astype(int), np.floor(q[:, 1] - Z0).astype(int)
            ok = (i >= 0) & (j >= 0) & (i < NX) & (j < NZ) & ((k == 2) | (k == 6) | (k == 26))
            c, y, k = (j * NX + i)[ok], q[ok, 2], k[ok]
            if step == 0:
                np.maximum.at(top, c, y)
            else:
                m = y > top[c] - LAYER
                n += np.bincount(c[m], minlength=len(n))
                nr += np.bincount(c[m & (k != 2)], minlength=len(n))
    roof = ((nr >= MOST * n) & (n >= 3)).reshape(NZ, NX)
    laser = roof.copy()
    X, Z = np.meshgrid(X0 + np.arange(NX) + 0.5, Z0 + np.arange(NZ) + 0.5)
    on = roof & (np.abs(top.reshape(NZ, NX) - bare(X, Z)) < ON)
    roof &= ~ndimage.binary_propagation(ndimage.binary_opening(on, np.ones((WIDE, WIDE))), mask=on)
    roof &= ~flush(roof, top.reshape(NZ, NX), (n >= 3).reshape(NZ, NX) & ~((nr >= MOST * n)).reshape(NZ, NX))
    for _, ring in HALLS:
        roof |= laser & shapely.contains_xy(shapely.Polygon(ring), X, Z)
    with open(FILE, 'wb') as f:
        f.write(gzip.compress(struct.pack('<II', NZ, NX) + np.packbits(roof).tobytes(), 9, mtime=0))
    print(f'{int(roof.sum())} m2 of roofs, {os.path.getsize(FILE) / 1e3:.0f} KB')


if __name__ == '__main__':
    make(sys.argv[1])
