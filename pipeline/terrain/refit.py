"""The free ground as the half-metre survey has it (w19), called near the end of condition_corridors.py.

The 2 m grid took its free vertices from the 2 m survey, and a dozen steps then smoothed, dug and raised them. What one saw from the
saddle were jagged banks: triangles that lean the other way than the slope does. Here every free vertex gets the height with which the
drawn triangles fit the 0.5 m survey best (`fitted`: least squares over 16 points per cell, only cells no wall runs through, so each side
of a wall is fitted by its own ground). The ways keep their height, and where one lies over or under the survey, the difference fades out
beside it with as little bending as possible (`fade`), never across a wall.
"""
import gzip
import json
import pathlib

import numpy as np
import shapely
from scipy import ndimage, sparse
from scipy.sparse.linalg import cg
from scipy.spatial import cKDTree
from shapely import STRtree

import ground25
import laser25
import shafts
from surface import bare, surface

ROOT = pathlib.Path(__file__).resolve().parents[2]
PULL = 0.03          # weight of a vertex's own survey height, against the 16 points of each cell round it
OWN, FLAT, BENT = 1.0, 1.5, 1.5   # fade(): what a correction costs, its slope and its bends
LEVEL = 1.5          # m: a way further than this off the survey is on another level than the ground beside it: nothing fades out from it
TILT = 0.05          # m: so much a way's surface may tilt towards the ground beside it
MOST = 3.0           # m: ...and so far a corner that hardly carries it may leave the way's level
N4 = ((0, 1), (1, 0), (1, 1), (1, -1))


def walls_in(meta):
    """The segments of the walls the ground is cut along (src/world/walls/cut.js): (ax, az, bx, bz)."""
    out = []
    for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']:
        if w['k'] == 'barrel' or w.get('nt'):
            continue
        p = np.asarray(w['p'], float).reshape(-1, 4)[:, :2]
        out.append(np.hstack([p[:-1], p[1:]]))
    return (np.concatenate(out) - np.tile([meta['x0'], meta['z0']], 2)) / meta['res']


def beyond(a, b, walls):
    """Between which of the points a and b (n, 2) does a wall stand? walls: STRtree of the walls' segments."""
    out = np.zeros(len(a), bool)
    if len(a):
        out[walls.query(shapely.linestrings(np.stack([a, b], 1)), predicate='intersects')[0]] = True
    return out


def crossed(shape, segs):
    """What the walls run through, in cell units: (cells, {(dj, di): edges from a vertex to its neighbour})."""
    rows, cols = shape
    cells, edges = np.zeros(shape, bool), {d: np.zeros(shape, bool) for d in N4}
    for ax, az, bx, bz in segs:
        t = np.linspace(0, 1, int(np.hypot(bx - ax, bz - az) * 16) + 2)
        i, j = np.floor(ax + (bx - ax) * t).astype(int), np.floor(az + (bz - az) * t).astype(int)
        ok = (i >= 0) & (j >= 0) & (i < cols) & (j < rows)
        cells[j[ok], i[ok]] = True
        i0, i1 = max(int(min(ax, bx)) - 1, 0), min(int(max(ax, bx)) + 2, cols - 1)
        j0, j1 = max(int(min(az, bz)) - 1, 0), min(int(max(az, bz)) + 2, rows - 1)
        if i1 < i0 or j1 < j0:
            continue
        J, I = np.mgrid[j0:j1 + 1, i0:i1 + 1]
        side = lambda x, z: (bx - ax) * (z - az) - (bz - az) * (x - ax)
        for (dj, di), e in edges.items():
            u = lambda x, z: dj * (x - I) - di * (z - J)
            e[j0:j1 + 1, i0:i1 + 1] |= (side(I, J) * side(I + di, J + dj) <= 0) & (u(ax, az) * u(bx, bz) <= 0)
    return cells, edges


def in_house(x, z, polys):
    """Which of the points lie in a building or within 0.2 m of one (the survey shows its wall there)?"""
    tree, out = STRtree(polys), np.zeros(np.size(x), bool)
    out[tree.query(shapely.points(np.ravel(x), np.ravel(z)), predicate='dwithin', distance=0.2)[0]] = True
    return out.reshape(np.shape(x))


_seen = None


def today(x, z):
    """The bare-earth survey of 2021, but where the one of 2025 sees something lower, level with the ground round it: between two houses the
    older one ran up to the height of their roof terraces. (A building site's pit is lower than all round it, and stays filled.)"""
    global _seen
    if _seen is None:          # per vertex: the level of the nearest one both surveys agree on, within 12 m
        X, Z = np.meshgrid(np.arange(-1249.0, 1250.0, 2), np.arange(-1499.0, 1500.0, 2))
        B = bare(X, Z)
        d, (j, i) = ndimage.distance_transform_edt(~(np.abs(surface(X, Z) - B) < 0.15), return_indices=True)
        _seen = np.where(d <= 6, B[j, i], np.nan)
    x, z = np.asarray(x, float), np.asarray(z, float)
    g, s = bare(x, z), surface(x, z)
    n = _seen[np.clip(np.rint((z + 1499) / 2).astype(int), 0, 1499), np.clip(np.rint((x + 1249) / 2).astype(int), 0, 1249)]
    with np.errstate(invalid='ignore'):
        return np.where((s < g - 0.5) & (np.abs(s - n) < 1.2) & ~shafts.inside(x, z), s, g)      # (a closed shaft is lower only in the survey)


def before_fronts(x, z, g, polys, walls):
    """(weight, height) of the points (k, 16) of cells a front runs through. The bare-earth survey ran its ground up to where a house stands
    from both sides and joined them: right before the front it banks up or falls off. Where the later survey does not see that ground, the
    nearest one it does see counts, but none beyond a wall: a path between a house and the wall of a street lay on the level of the street
    (Rue Pierre-Viret, 7 m); nor one behind the house or garage itself, if there is another. Where the ground points of 2025 show it (laser25.py, ground25.py) it is seen."""
    no = in_house(x, z, polys)
    sure = ~no & ((np.abs(surface(x, z) - g) < 0.3) | laser25.inside(x, z) | ground25.seen(x, z))
    r = np.arange(-4.0, 4.01, 1.0)
    X, Z = np.unique(np.round(np.stack([np.repeat(x.mean(1), 81) + np.tile(np.repeat(r, 9), len(x)), np.repeat(z.mean(1), 81) + np.tile(r, 9 * len(x))]) * 2) / 2 + 0.25, axis=1)
    G = today(X, Z)
    ok = np.isfinite(G) & ((np.abs(surface(X, Z) - G) < 0.3) | laser25.inside(X, Z) | ground25.seen(X, Z))
    ok[ok] = ~in_house(X[ok], Z[ok], polys)
    q = ~no & ~sure
    P, Q, was = np.column_stack([X[ok], Z[ok]]), np.column_stack([x[q], z[q]]), g[q]
    D, K = cKDTree(P).query(Q, k=64, distance_upper_bound=4.0)
    # (w20) On a grid two points are often equally near, before a front and behind it. Which one the tree named first hung on all the other points of the
    # town: a change at its edge moved 900 corners elsewhere, by up to 8 m. The one nearest to the older survey in height counts; the last word has their place
    far = ~np.isfinite(D)
    o = np.lexsort((K, np.where(far, 0, np.abs(G[ok][np.where(far, 0, K)] - was[:, None])), np.where(far, 9, np.round(D, 3))))
    D, K = np.take_along_axis(D, o, 1), np.take_along_axis(K, o, 1)
    d, k = np.full(len(Q), np.inf), np.zeros(len(Q), int)
    for shut in ((walls, STRtree(polys)), (walls,)):       # the nearest one with neither wall nor house between, else the nearest on this side of the walls
        open_ = np.flatnonzero(~np.isfinite(d))
        for n in range(K.shape[1]):
            open_ = open_[np.isfinite(D[open_, n])]
            if not len(open_):
                break
            cut = np.any([beyond(Q[open_], P[K[open_, n]], t) for t in shut], 0)
            here = open_[~cut]
            d[here], k[here], open_ = D[here, n], K[here, n], open_[cut]
    near = np.isfinite(d)
    to = np.where(near, G[ok][np.where(near, k, 0)], was)
    g = g.copy()
    g[q] = np.where(np.abs(was - to) > 0.5 + 0.15 * np.where(near, d, 0), to, was)
    return np.where(no, 0.0, np.where(sure, 1.0, 0.2)), g


def fitted(meta, near, no, house, polys=(), walls=None):
    """Heights of the vertices `near` with which the triangles fit the survey best. no: cells a wall runs through; house: vertices in
    buildings. Of the cells a front runs through only the points in front of it count (polys: the footprints): the vertices inside the
    house come to lie so that the ground meets the front where the street is, and does not come out through it."""
    rows, cols, res = meta['rows'], meta['cols'], meta['res']
    cell = near.copy()
    cell[:-1] &= near[1:]; cell[:, :-1] &= near[:, 1:]; cell[:-1, :-1] &= near[1:, 1:]     # (all its corners are looked for)
    h = house.copy()
    h[:-1] |= house[1:]; h[:, :-1] |= house[:, 1:]; h[:-1, :-1] |= house[1:, 1:]
    cell &= ~no & (~h if not len(polys) else True)
    cell[-1] = cell[:, -1] = False
    j, i = np.nonzero(cell)
    q = (np.arange(4) + 0.5) / 4
    u, v = np.tile(q, 4), np.repeat(q, 4)
    g = today(meta['x0'] + res * (i[:, None] + u), meta['z0'] + res * (j[:, None] + v))
    good = np.isfinite(g).all(1)
    j, i, g, k = j[good], i[good], g[good], (j * cols + i)[good]
    says = np.ones(g.shape)
    f = np.flatnonzero(h[j, i])
    if len(f) and len(polys):
        x, z = meta['x0'] + res * (i[f, None] + u), meta['z0'] + res * (j[f, None] + v)
        says[f], g[f] = before_fronts(x, z, g[f], polys, walls)
    n = rows * cols
    M, rhs = sparse.csr_matrix((n, n)), np.zeros(n)
    for w, W in (((0, 1, cols), np.stack([1 - u - v, u, v], 1)), ((cols + 1, cols, 1), np.stack([u + v - 1, 1 - u, 1 - v], 1))):
        on = np.where(u + v < 0.999, 1.0, np.where(u + v > 1.001, 0.0, 0.5))
        W = W * (on if w[0] == 0 else 1 - on)[:, None] ** 0.5
        N, b = np.einsum('ks,sa,sc->kac', says, W, W, optimize=True), (says * g * (on if w[0] == 0 else 1 - on) ** 0.5) @ W
        for a in range(3):
            rhs += np.bincount(k + w[a], b[:, a], n)
            for c in range(3):
                M = M + sparse.coo_matrix((N[:, a, c], (k + w[a], k + w[c])), shape=(n, n)).tocsr()
    f = np.flatnonzero(near)
    x, z = meta['x0'] + res * (f % cols), meta['z0'] + res * (f // cols)
    own = np.stack([today(x + a, z + b) for a in (-1, -0.5, 0, 0.5, 1) for b in (-1, -0.5, 0, 0.5, 1)])
    lo, hi, mid = own.min(0), own.max(0), own[12]
    if len(polys):             # at a front: between the heights before it, whatever the survey made up under the house
        t = np.flatnonzero(h[j, i])
        a, b, c, e = np.full(n, np.inf), np.full(n, -np.inf), np.zeros(n), np.zeros(n)
        for w in (0, 1, cols, cols + 1):
            np.minimum.at(a, k[t] + w, np.where(says[t] > 0, g[t], np.inf).min(1)); np.maximum.at(b, k[t] + w, np.where(says[t] > 0, g[t], -np.inf).max(1))
            np.add.at(c, k[t] + w, (says[t] * g[t]).sum(1)); np.add.at(e, k[t] + w, says[t].sum(1))
        at = e[f] > 0
        lo, hi, mid = np.where(at, a[f], lo), np.where(at, b[f], hi), np.where(at, c[f] / np.maximum(e[f], 1e-9), mid)
    s = np.full(n, np.nan)
    M = M[f][:, f] + PULL * sparse.eye(len(f))
    s[f], _ = cg(M, rhs[f] + PULL * mid, x0=mid, rtol=1e-7, maxiter=200, M=sparse.diags(1 / M.diagonal()))
    s[f] = np.clip(s[f], lo, hi)     # (at a step without a wall the best fit swings over on both sides)
    return s.reshape(rows, cols)


def fade(D, free, edges):
    """D (NaN: says nothing) carried from the fixed vertices into the free ones: small, level and without bends."""
    shape, n = D.shape, D.size
    use = free | np.isfinite(D)
    idx = np.arange(n).reshape(shape)
    a, b, w = [], [], []
    for (dj, di), cut in edges.items():
        J, I = np.nonzero(use & ~cut)
        ok = (J + dj < shape[0]) & (I + di < shape[1]) & (I + di >= 0)
        J, I = J[ok], I[ok]
        ok = use[J + dj, I + di] & (free[J, I] | free[J + dj, I + di])
        J, I = J[ok], I[ok]
        a.append(idx[J, I]); b.append(idx[J + dj, I + di]); w.append(np.full(len(J), 1.0 if dj * di == 0 else 0.5))
    a, b, w = (np.concatenate(v) for v in (a, b, w))
    G = sparse.coo_matrix((np.r_[w, w], (np.r_[a, b], np.r_[b, a])), shape=(n, n)).tocsr()
    deg = np.asarray(G.sum(1)).ravel()
    L = sparse.diags(deg) - G
    B = sparse.diags(free.ravel() / np.maximum(deg, 1)) @ L     # bend at a free vertex: itself against the mean of its neighbours
    A = OWN * sparse.eye(n) + FLAT * L / 4 + BENT * 4 * (B.T @ B)
    f, x = np.flatnonzero(free), np.where(free, 0.0, np.nan_to_num(D)).ravel()
    A = A.tocsr()[f]
    r = -(A @ x)
    A = A[:, f]
    y, _ = cg(A, r, rtol=1e-6, maxiter=300, M=sparse.diags(1 / A.diagonal()))
    x[f] = y
    return x.reshape(shape)


def rests(meta, ways):
    """How much of the ways' surface rests on each vertex: its largest share (0..1) in the height of a point on a way. Every corner of a
    cell that a path only just touches used to be held at the path's level: the bank beside it began on the grid's staircase. Beyond a wall
    a vertex carries nothing of it (the ground is cut there): the second answer are the vertices that have a share only across walls."""
    rows, cols, res = meta['rows'], meta['cols'], meta['res']
    out, over = np.zeros(rows * cols), np.zeros(rows * cols, bool)
    segs = walls_in(meta)
    walls = STRtree(shapely.linestrings(segs.reshape(-1, 2, 2)))            # (in cell units, as fx, fz)
    cut = crossed((rows, cols), segs)[0].ravel()

    def carry(v, share, fx, fz):
        c = cut[np.floor(fz).astype(int) * cols + np.floor(fx).astype(int)] & (share > 1e-9)
        c[c] = beyond(np.column_stack([fx[c], fz[c]]), np.column_stack([v[c] % cols, v[c] // cols]).astype(float), walls)
        over[v[c]] = True
        np.maximum.at(out, v[~c], share[~c])
    for W in ways:
        p = np.asarray(W['pts'], float)
        s = np.r_[0.0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        q = np.append(np.arange(0.0, s[-1], 0.5), s[-1])
        x, z = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])
        tx, tz = np.gradient(x), np.gradient(z)
        l = np.hypot(tx, tz) + 1e-9
        lo, hi = (np.full(len(q), v * W['hw']) for v in (-1, 1)) if W['band'] is None else (np.interp(q, W['ss'], v) for v in W['band'])
        for o in np.linspace(0, 1, max(3, int(np.ceil((hi - lo).max() / 0.5)) + 1)):
            t = lo + o * (hi - lo)
            fx, fz = (x - tz / l * t - meta['x0']) / res, (z + tx / l * t - meta['z0']) / res
            i, j = np.floor(fx).astype(int), np.floor(fz).astype(int)
            ok = (i >= 0) & (j >= 0) & (i < cols - 1) & (j < rows - 1)
            u, v, k = (fx - i)[ok], (fz - j)[ok], (j * cols + i)[ok]
            low = u + v <= 1
            carry(np.where(low, k, k + cols + 1), np.abs(1 - u - v), fx[ok], fz[ok])
            carry(k + 1, np.where(low, u, 1 - v), fx[ok], fz[ok])
            carry(k + cols, np.where(low, v, 1 - u), fx[ok], fz[ok])
    return out.reshape(rows, cols), (over & (out == 0)).reshape(rows, cols)


def refit(H, meta, free, house, floor, share=None, polys=()):
    """H with the vertices `free` on the survey. house: vertices in buildings; floor: no vertex goes below. share (rests(), NaN elsewhere):
    vertices of the ways that may leave their level as far as the ways' own surface rises or falls by TILT at most."""
    segs = walls_in(meta)
    cells, edges = crossed(H.shape, segs)
    near = ndimage.binary_dilation(free, np.ones((3, 3)), iterations=2)
    walls = STRtree(shapely.linestrings(segs.reshape(-1, 2, 2) * meta['res'] + [meta['x0'], meta['z0']]))
    S = fitted(meta, near, cells, house, polys, walls)
    free = free & np.isfinite(S)
    room = np.zeros(H.shape) if share is None else np.where(np.isfinite(share), np.minimum(TILT / np.maximum(share, 1e-6), MOST), 0.0)
    loose = (room > 0.05) & np.isfinite(S) & ~free
    held, out = ~free & ~loose, H.copy()
    for _ in range(3):         # what would go past its room stays at the limit, and the rest is spread again
        D = np.where(near & held & ~house, out - S, np.nan)
        D[np.abs(D) > LEVEL] = np.nan
        new = np.where(held, out, S + fade(D, ~held, edges))
        past = loose & ~held & (np.abs(new - H) > room)
        out = np.where(free, np.maximum(new, floor), np.where(loose, np.clip(new, H - room, H + room), H))
        held = held | past
        if not past.any():
            break
    free = free | loose
    m = np.abs(out - H)[free]
    print(f'refit: {int(free.sum())} free vertices on the half-metre survey, {int((m > 0.3).sum())} moved over 0.3 m, mean {m.mean():.2f} m')
    return out
