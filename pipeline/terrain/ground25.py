"""The ground as the laser of 2025 saw it, wherever that differs from the bare-earth survey of 2021 (w19).

bare() smears every wall and every house front over 1 to 3 m, and knows nothing of what was built since: of the ground points of 2025 that lie
within 2 m of a house, 13 % were more than 1 m off it. `ground25.bin.gz` holds the 0.5 m cells (swissSURFACE3D, class 2, median of the cell)
that differ by 0.25 m or more and belong to the ground one can walk on: joined without a step to cells where both surveys agree. Flat roofs,
decks and floors seen under a bridge are not joined that way (TAKE and LEAVE: what a look at the aerial photo decided). Along a street the
smoother of the two surveys is right: so the trenches and heaps of the building sites of 2025 stay out, and a street under a bridge no longer
climbs onto it; the pits of SITES stay out as well. surface.bare() answers with these heights, lay() puts them on the raw 2 m grid; areas made by hand (laser25.json,
surface.REBUILT) come on top and are not in the file.

A second mask, seen(): cells beside houses where the laser saw the ground under eaves or a tree. There the bare earth is right as it is,
although the surface survey shows something else (refit.before_fronts).

  .venv/bin/python -I pipeline/terrain/ground25.py <points.npy: x, z, y> <classes.npy>     # makes the file anew (needs data-raw; 40 s)
Reading it needs no raw data."""
import gzip
import json
import os
import struct

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FILE = os.path.join(HERE, 'ground25.bin.gz')
X0, Z0, NX, NZ, STEP = -1250.0, -1500.0, 5000, 6000, 0.5
BASE, UNIT = 360.0, 0.02                 # heights in the file: steps of UNIT over BASE
NONE = -32768
# pavements that stand out over lower ground (outline): the laser sees the ground under them. The older survey has their level
HANGING = [[(212.5, -526.0), (216.0, -525.2), (224.0, -525.2), (224.0, -523.0), (229.5, -523.9), (232.0, -522.0), (233.0, -521.3), (237.4, -521.3), (238.3, -522.1), (247.1, -522.1),
            (249.4, -524.5), (250.3, -525.7), (255.5, -526.75), (262.0, -527.95), (267.0, -528.9), (270.5, -530.1), (270.9, -532.2), (262.0, -531.2), (256.0, -530.3), (252.0, -529.6),
            (248.6, -529.0), (248.6, -528.2), (212.5, -528.2)]]   # Avenue Benjamin-Constant, outside its two garage ramps
_grid = None


def _cells():
    global _grid
    if _grid is None:
        b = gzip.decompress(open(FILE, 'rb').read())
        n, = struct.unpack_from('<I', b, 4)
        assert b[:4] == b'CMG1'
        k = NX * NZ // 8
        m = np.unpackbits(np.frombuffer(b, 'u1', k, 8)).astype(bool)
        s = np.unpackbits(np.frombuffer(b, 'u1', k, 8 + k)).astype(bool)
        lo, hi = np.frombuffer(b, 'u1', n, 8 + 2 * k), np.frombuffer(b, 'u1', n, 8 + 2 * k + n)
        g = np.full(NX * NZ, NONE, 'i2')
        g[m] = np.cumsum((lo.astype('u2') | hi.astype('u2') << 8).astype('i2'), dtype='i4')
        g, s = g.reshape(NZ, NX), (s | m).reshape(NZ, NX)
        for ring in HANGING + SITES:
            import shapely
            (i0, j0), (i1, j1) = ((np.array(f(ring, axis=0)) - (X0, Z0)) // STEP for f in (np.min, np.max))
            j, i = np.mgrid[int(j0):int(j1) + 1, int(i0):int(i1) + 1]
            k = shapely.contains_xy(shapely.Polygon(ring), X0 + STEP * (i + .5), Z0 + STEP * (j + .5))
            g[j[k], i[k]], s[j[k], i[k]] = NONE, False
        _grid = g, s
    return _grid


def _at(x, z):
    x, z = np.broadcast_arrays(np.asarray(x, float), np.asarray(z, float))
    i, j = np.floor((x - X0) / STEP), np.floor((z - Z0) / STEP)
    ok = (i >= 0) & (j >= 0) & (i < NX) & (j < NZ)
    return np.where(ok, j, 0).astype(int), np.where(ok, i, 0).astype(int), ok


def over(x, z, y):
    """The heights y (array) at x, z, with those of 2025 in place of theirs where the file has them."""
    g, _ = _cells()
    j, i, ok = _at(x, z)
    v = g[j, i]
    return np.where(ok & (v != NONE), v * UNIT + BASE, y)


def seen(x, z):
    """Where did the laser of 2025 see the ground that bare() gives? (complete only beside houses)"""
    _, s = _cells()
    j, i, ok = _at(x, z)
    return ok & s[j, i]


def lay(H, meta):
    """A copy of the 2 m grid H, its vertices on the ground of 2025 where that differs: the median of the four cells round each."""
    g, _ = _cells()
    x, z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(meta['cols']), meta['z0'] + meta['res'] * np.arange(meta['rows']))
    v = np.stack([over(x + a, z + b, np.nan) for a in (-0.25, 0.25) for b in (-0.25, 0.25)])
    n = np.isfinite(v).sum(0)
    out = H.copy()
    m = n >= 2                              # (at a wall's edge a single cell says nothing about the vertex)
    out[m] = np.nanmedian(v[:, m], 0)
    return out


# --------------------------------------------------------------------------------------------------------------- making the file
AGREE, SPREAD, SMOOTH, LAKE = 0.25, 0.6, (0.12, 0.3), 373.4   # m: both surveys agree; a cell on a wall's edge; a step over a distance r may be a + b r
BIG = 100.0                               # m2: larger places need more than a touch of agreed ground
TAKE = [                                  # larger places the rules leave out and a look at the aerial photo takes in: (x, z)
    (286, -860), (298, -837),             # garden and path beside the houses east of the Rue Couvaloup
    (98, -211), (941, -202), (993, 805),  # raised gardens
    (469, -648), (-221, 684), (-301, 720),   # terraces of restaurants and hotels
    (-448, -1494), (649, -720),           # a square; the football pitch over a sports hall
    (-631, -1112)]                        # the yard on a deck behind the Place Chauderon
LEAVE = [(-150, 5), (59, -35)]            # a building site; a car park that is a building with a deck in the game
# building sites of 2025 (outline): photo and older survey show what stands there otherwise
SITES = [[(-706.0, -350.0), (-692.0, -372.0), (-574.0, -326.0), (-552.0, -312.0), (-552.0, -284.0), (-600.0, -284.0), (-706.0, -332.0)],   # the station's pit, beside the Avenue Fraisse
         [(546.0, -66.0), (560.0, -84.0), (574.0, -92.0), (604.0, -92.0), (612.0, -13.0), (590.0, -13.0), (546.0, -19.0)],   # a car park north of the Avenue du Léman and the trees behind it, dug up
         [(983.0, -1184.0), (1003.0, -1184.0), (1003.0, -1165.0), (983.0, -1165.0)],   # Chemin des Allières 5bis: pulled down in 2025, a new house since 2026 (register of buildings)
         [(808.0, 478.0), (832.0, 478.0), (832.0, 503.0), (808.0, 503.0)],   # Chemin de Pierraz-Portay 6: pulled down in 2025, being built
         # the tram on the Rue de Genève, 9 m to each side of its tracks: trenches and shafts of up to 5.6 m, closed since (w20: one stood open beside the stop Port-Franc)
         [(-1080.0, -1039.7), (-1060.3, -1033.7), (-1039.1, -1028.8), (-968.1, -1013.6), (-904.2, -1001.4), (-754.8, -969.2), (-731.3, -963.1), (-719.1, -958.9),
          (-624.5, -919.7), (-589.6, -903.9), (-397.3, -834.4), (-355.9, -816.5), (-338.5, -807.9), (-329.9, -802.6), (-312.8, -789.9), (-297.7, -775.3), (-290.0, -766.4),
          (-290.0, -798.3), (-298.6, -806.2), (-314.0, -817.9), (-326.4, -825.9), (-337.2, -831.7), (-371.0, -846.9), (-390.4, -854.9), (-505.5, -896.0), (-581.7, -924.1),
          (-611.6, -937.6), (-715.5, -980.6), (-734.9, -986.6), (-746.8, -989.5), (-897.8, -1021.9), (-964.2, -1034.9), (-1042.1, -1051.6), (-1057.3, -1055.3), (-1080.0, -1062.4)],
         [(-290.0, -772.0), (-270.0, -772.0), (-270.0, -744.0), (-290.0, -744.0)]]           # ... and the Place de l'Europe round its terminus


def make(points, classes):
    import shapely
    from scipy import ndimage, sparse
    from scipy.sparse.csgraph import connected_components
    import condition_corridors as cc
    import laser25
    import surface
    keys, ys = [], []
    for a in range(0, len(points), 12_000_000):
        q = np.asarray(points[a:a + 12_000_000])[np.asarray(classes[a:a + 12_000_000]) == 2]
        i, j = np.floor((q[:, 0] - X0) / STEP).astype(np.int64), np.floor((q[:, 1] - Z0) / STEP).astype(np.int64)
        ok = (i >= 0) & (j >= 0) & (i < NX) & (j < NZ)
        keys.append((j * NX + i)[ok]); ys.append(q[ok, 2].astype('f4'))
    k, y = np.concatenate(keys), np.concatenate(ys)
    o = np.lexsort((y, k)); k, y = k[o], y[o]
    u, a, n = np.unique(k, return_index=True, return_counts=True)
    G, D = np.full(NX * NZ, np.nan, 'f4'), np.zeros(NX * NZ, 'f4')
    G[u], D[u] = y[a + n // 2], y[a + n - 1] - y[a]
    G, D = G.reshape(NZ, NX), D.reshape(NZ, NX)
    x, z = X0 + STEP * (np.arange(NX) + .5), Z0 + STEP * (np.arange(NZ) + .5)
    B, T, hand = np.empty(G.shape, 'f4'), np.empty(G.shape, 'f4'), np.zeros(G.shape, bool)
    for a in range(0, NZ, 500):
        X, Z = np.meshgrid(x, z[a:a + 500])
        B[a:a + 500], T[a:a + 500] = surface.bare(X, Z, today=False), surface.surface(X, Z)
        hand[a:a + 500] = laser25.inside(X, Z)
        for r in [r['poly'] for r in surface.REBUILT] + SITES:
            hand[a:a + 500] |= shapely.contains_xy(shapely.Polygon(r), X, Z)
    some = np.isfinite(G) & np.isfinite(B) & (D < SPREAD)
    agreed = some & (np.abs(G - B) < AGREE)
    other = some & ~agreed & ~hand & (G > LAKE) & (B > LAKE)
    cj, ci = np.nonzero(other); n = len(cj)
    idx = np.full(G.shape, -1, 'i4'); idx[cj, ci] = np.arange(n)
    ea, eb, touch = [], [], np.zeros(n, bool)
    for dj in range(-3, 4):
        for di in range(-3, 4):
            r = np.hypot(dj, di) * STEP
            if r == 0 or r > 1.5:
                continue
            j, i = cj + dj, ci + di
            ok = (j >= 0) & (i >= 0) & (j < NZ) & (i < NX)
            j, i, k = j[ok], i[ok], np.flatnonzero(ok)
            flat = np.abs(G[j, i] - G[cj[k], ci[k]]) < SMOOTH[0] + SMOOTH[1] * r
            touch[k[flat & agreed[j, i]]] = True
            q = flat & (idx[j, i] > k); ea.append(k[q]); eb.append(idx[j, i][q])
    a, b = np.concatenate(ea), np.concatenate(eb)
    nc, L = connected_components(sparse.coo_matrix((np.ones(len(a), 'i1'), (a, b)), shape=(n, n)), directed=False)
    g, t, cx, cz = G[cj, ci], T[cj, ci], x[ci], z[cj]
    size = np.bincount(L, minlength=nc)
    share = lambda v: np.bincount(L, v, nc) / size
    houses = shapely.union_all([p for p, _ in cc.load_footprints()]); shapely.prepare(houses)
    off, area = share(g - B[cj, ci]), size * STEP * STEP
    good = (share(touch) >= np.where(area > BIG, 0.12, 0.06)) & (share((t > g + 1.5) & (np.abs(t - B[cj, ci]) < 1.0)) < 0.5) & (share(shapely.contains_xy(houses, cx, cz)) < 0.5)
    good &= (area <= BIG) | (np.abs(off) <= 2.5)
    mid = np.column_stack([share(cx), share(cz)])
    big = np.flatnonzero(area > BIG)
    for places, yes in ((TAKE, True), (LEAVE, False)):
        for p in places:
            if hand[int((p[1] - Z0) / STEP), int((p[0] - X0) / STEP)]:
                continue                  # laid by hand since (laser25.json)
            d = np.hypot(*(mid[big] - p).T); q = big[np.argmin(d)]
            assert d.min() < 6, f'no large place near {p}'
            good[q] = yes
    # on a street the smoother survey is right: trenches and heaps of the building sites of 2025 (tram, pipes) stay out, a bridge the older
    # survey took for the street under it goes. Bend of a line: how far it leaves the straight one from 4 m before the place to 4 m behind it
    where = np.full(G.shape, -1, 'i4'); where[cj, ci] = L
    bend, at = np.zeros((nc, 2)), lambda v: ((v[1] - Z0) / STEP).astype(int).clip(0, NZ - 1) * NX + ((v[0] - X0) / STEP).astype(int).clip(0, NX - 1)
    for w in json.load(open(os.path.join(HERE, '..', '..', 'public', 'data', 'roads', 'roads.json')))['ways']:
        if w.get('bridge') or w.get('tunnel') or w.get('area') or w.get('indoor') or len(w['pts']) < 4:
            continue
        p = np.asarray(w['pts'], float).reshape(-1, 2)
        s = np.r_[0.0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        q = np.arange(0.25, s[-1], 0.5)
        k = at((np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])))
        c, g_, b_ = where.ravel()[k], G.ravel()[k], B.ravel()[k]
        for n in np.unique(c[c >= 0]):
            r = np.flatnonzero(c == n)
            if len(r) < 6:
                continue
            f, t_ = max(r[0] - 8, 0), min(r[-1] + 8, len(q) - 1)
            ya, yb = b_[f] if c[f] != n else g_[f], b_[t_] if c[t_] != n else g_[t_]
            if not np.isfinite([ya, yb]).all():
                continue
            line = ya + (yb - ya) * (q[r] - q[f]) / max(q[t_] - q[f], 1e-6)
            bend[n] = np.maximum(bend[n], [np.nanmax(np.abs(b_[r] - line)), np.nanmax(np.abs(g_[r] - line))])
    site = bend[:, 1] > bend[:, 0] + 0.15
    print(f'left out as trenches and heaps on ways: {int((site & good).sum())} places, {int(size[site & good].sum())} cells; taken although a way bends less today: {int((good & (bend[:, 0] > bend[:, 1] + 0.15)).sum())}')
    good &= ~site
    under_ = (bend[:, 0] > bend[:, 1] + 0.5) & (area <= BIG) & (share(touch) >= 0.06)          # (a street under a bridge)
    print(f'streets and paths under a bridge or a deck: {int((under_ & ~good).sum())}')
    good |= under_
    put = np.zeros(G.shape, bool); put[cj, ci] = good[L]
    v = np.round((G[put] - BASE) / UNIT).astype('i4')
    d = np.diff(v, prepend=0).astype('<i2').view('u1')
    under = agreed & (np.abs(T - G) >= 0.3)
    under[under] = shapely.dwithin(houses, shapely.points(x[np.nonzero(under)[1]], z[np.nonzero(under)[0]]), 5.0)
    raw = b'CMG1' + struct.pack('<I', len(v)) + np.packbits(put).tobytes() + np.packbits(under).tobytes() + d[::2].tobytes() + d[1::2].tobytes()
    with open(FILE, 'wb') as f:
        f.write(gzip.compress(raw, 9, mtime=0))
    print(f'{int(put.sum())} cells in {int(good.sum())} places on the ground of 2025 ({(area[good] > BIG).sum()} over {BIG:.0f} m2), {int(under.sum())} seen under eaves and trees; {os.path.getsize(FILE)} B')
    return put, G


if __name__ == '__main__':
    import sys
    sys.path.insert(0, HERE)
    make(np.load(sys.argv[1], mmap_mode='r'), np.load(sys.argv[2], mmap_mode='r'))
