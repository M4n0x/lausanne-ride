"""Heaps of ground beside houses (w20), called by fronts.lay().

A raised bed, a landing before a door, the corner of a small terrace: a few square metres that stand higher than everything one can walk to from
them. A low wall or some steps hold them in reality. Where the game has neither, the 2 m grid can only draw a heap of earth against the house
(the riders' most frequent complaint about the ground: 449 of them near streets, up to 7 m high). Such a patch comes down to the level at which it
meets the ground around it; walls and houses are borders, so what a wall holds stays.

The patch of a corner at a level: all free corners and fronts of houses one gets to without going below that level. The level at which the patch
reaches LARGE is where the ground there really is; what stands more than RISE over it is a heap. More than MOST is none: a yard high over the
street, a terrace over shops, held by houses and by walls the game does not know; those stay and are listed.

A bank that is one in reality stays too (banks()): the survey has it as high, and from some side the way up is a slope, no step (a garden that rises
to the house), or walls hold most of its edge. So does what was measured and laid by hand with its own walls: the areas of tops.json and laser25.json."""
import os
import sys

import numpy as np
import shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components, minimum_spanning_tree
from shapely import STRtree

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import laser25  # noqa: E402
import tops  # noqa: E402
from surface import bare  # noqa: E402

LARGE = 40.0        # m2: a larger patch is a terrace, not a heap
CORNER, METRE = 4.0, 1.0       # m2 a corner of the grid stands for, a metre of front
RISE = 0.4          # m over the ground around it
MOST = 2.5
REACH = 2.9         # m from a front to the corners before it
SAME = 0.3          # m: as high as the survey has it
SLOPE = 0.55        # of the way up at most within 0.67 m: a slope; more: a step, held by a wall or a few stairs
SOME = 0.3          # of the ways up to a bank are slopes (on its other sides it may end at a wall)
UP = 0.35           # m between two corners that say something about the way up


def levels(h, area, a, b, large=LARGE):
    """For nodes of height h and the pairs (a, b) one can go between: the highest level at which each node's patch is `large` (nan: never)"""
    n = len(h)
    top = float(h.max()) + 1.0
    t = minimum_spanning_tree(coo_matrix((top - np.minimum(h[a], h[b]), (a, b)), shape=(n, n)).tocsr()).tocoo()      # (of all ways between two nodes the highest)
    o = np.argsort(t.data, kind='stable')
    up, size, flat, mine = list(range(n)), area.tolist(), np.full(n, np.nan), {}

    def root(i):
        while up[i] != i:
            up[i] = up[up[i]]
            i = up[i]
        return i

    for i, j, w in zip(t.row[o].tolist(), t.col[o].tolist(), (top - t.data[o]).tolist()):
        i, j = root(i), root(j)
        if size[i] < size[j]:
            i, j = j, i
        s = size[i] + size[j]
        if s >= large:
            for k in (i, j):
                if size[k] < large:
                    flat[mine.pop(k, [k])] = w
        else:
            mine.setdefault(i, [i]).extend(mine.pop(j, [j]))
        up[j], size[i] = i, s
    return flat


def banks(P, h, heap, patch, a, b, aw, bw):
    """Per patch: is it a bank in reality? P, h: place and height of the corners; heap: those that stand too high; (a, b): the pairs one can go between;
    (aw, bw): those a wall parts. As high as in the survey, and either a slope leads up to it or walls hold more of its edge than lies open."""
    n = patch.max() + 1
    c = np.flatnonzero(heap)
    with np.errstate(invalid='ignore'):
        same = np.bincount(patch[c], np.abs(h[c] - bare(*P[c].T)) < SAME, n) >= 0.5 * np.maximum(1, np.bincount(patch[c], minlength=n))
    a, b = np.r_[a, b], np.r_[b, a]
    k = heap[a] & ~heap[b] & (h[a] - h[b] > UP)
    a, b = a[k], b[k]
    t = np.linspace(0, 1, 7)
    s = bare(P[a, :1] + (P[b, :1] - P[a, :1]) * t, P[a, 1:] + (P[b, 1:] - P[a, 1:]) * t)          # the ground on the way down, every third of a metre
    drop = s[:, 0] - s[:, -1]
    with np.errstate(invalid='ignore', divide='ignore'):
        steep = np.where(drop > 0.3, (s[:, :-2] - s[:, 2:]).max(1) / drop, np.nan)
    out, ok = np.zeros(n, bool), np.isfinite(steep)
    for q in np.unique(patch[a[ok]]):
        w = steep[ok & (patch[a] == q)]
        out[q] = same[q] and len(w) > 1 and (w < SLOPE).mean() >= SOME
    aw, bw = np.r_[aw, bw], np.r_[bw, aw]
    k = heap[aw] & (patch[aw] != patch[bw]) & (h[aw] - h[bw] > UP)
    held = np.bincount(patch[aw[k]], minlength=n)
    return out | (same & (held > 0) & (held >= np.bincount(patch[a], minlength=n)))


def lay(H, meta, F, y, no, held, ways, walls, log=print):
    """(H without the heaps, y: the level before each front, nan where it has to be read from the ground again)"""
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    rows, cols = H.shape
    tree = STRtree(F.blocks)
    _, x, z, nx, nz, _, _ = F.f.T
    # the corners within 14 m of a front
    near = np.zeros(H.shape, bool)
    i, j = np.floor((x - x0) / res).astype(int), np.floor((z - z0) / res).astype(int)
    for q in range(-7, 9):
        for p in range(-7, 9):
            ok = (i + p >= 0) & (i + p < cols) & (j + q >= 0) & (j + q < rows)
            near[j[ok] + q, i[ok] + p] = True
    J, I = np.nonzero(near)
    P = np.column_stack([x0 + I * res, z0 + J * res]).astype(float)
    out = np.ones(len(P), bool)
    out[tree.query(shapely.points(P), predicate='intersects')[0]] = False
    J, I, P = J[out], I[out], P[out]
    no_ = np.full(H.shape, -1)
    no_[J, I] = np.arange(len(J))
    # who gets to whom: neighbours in the grid ...
    A, B = [], []
    for q, p in ((0, 1), (1, 0), (1, 1), (1, -1)):
        ok = (J + q < rows) & (I + p < cols) & (I + p >= 0)
        a = np.flatnonzero(ok)
        b = no_[J[a] + q, I[a] + p]
        A.append(a[b >= 0]), B.append(b[b >= 0])
    # ... and every front with the corners before it and the next metre of front
    f = np.flatnonzero(np.isfinite(y) & ~no)
    n = len(P)
    a, b = STRtree(shapely.points(P)).query(shapely.points(x[f], z[f]), predicate='dwithin', distance=REACH)
    ok = (P[b, 0] - x[f][a]) * nx[f][a] + (P[b, 1] - z[f][a]) * nz[f][a] > 0.05
    A.append(n + a[ok]), B.append(b[ok])
    S = np.column_stack([x[f] + nx[f] * 0.05, z[f] + nz[f] * 0.05])
    a, b = STRtree(shapely.points(S)).query(shapely.points(S), predicate='dwithin', distance=1.5)
    A.append(n + a[a < b]), B.append(n + b[a < b])
    A, B, Q = np.concatenate(A), np.concatenate(B), np.vstack([P, S])
    line = shapely.linestrings(np.stack([Q[A], Q[B]], 1))
    free = np.ones(len(A), bool)
    free[walls.query(line, predicate='intersects')[0]] = False
    wall = ~free
    free[tree.query(line, predicate='intersects')[0]] = False
    h = np.r_[H[J, I], y[f]]
    flat = levels(h, np.r_[np.full(n, CORNER), np.full(len(f), METRE)], A[free], B[free])
    heap = h - flat > RISE
    k = free & heap[A] & heap[B]
    _, patch = connected_components(coo_matrix((np.ones(int(k.sum())), (A[k], B[k])), shape=(len(h), len(h))), directed=False)
    most = np.zeros(patch.max() + 1)
    np.maximum.at(most, patch[heap], (h - flat)[heap])
    high = heap & (most[patch] > MOST)
    heap &= ~high
    both, ends = (A < n) & (B < n), []
    for k in (free & both, wall & both):
        ends += [A[k], B[k]]
    real = banks(P, h[:n], heap[:n], patch[:n], *ends)
    bank = heap & np.r_[real, np.zeros(max(0, patch.max() + 1 - len(real)), bool)][patch]
    heap &= ~bank
    by_hand = np.zeros(len(h), bool)
    laid = [g.buffer(0.5) for g in (*(a[1] for a in laser25.areas()), *(tops.outline(a) for a in tops.records()))]
    by_hand[STRtree(shapely.points(Q)).query(laid, predicate='contains')[1]] = True
    fixed = np.r_[held[J, I] | ways[J, I], np.zeros(len(f), bool)] | by_hand
    go = heap & ~fixed
    H = H.copy()
    H[J[go[:n]], I[go[:n]]] = flat[:n][go[:n]]
    y = y.copy()
    y[f[go[n:]]] = flat[n:][go[n:]]
    d = (h - flat)[go]
    log(f'mounds: {int(go[:n].sum())} corners and {int(go[n:].sum())} m of front of heaps beside houses brought down, mean {d.mean() if len(d) else 0:.2f} m, most {d.max() if len(d) else 0:.1f} m; {int((heap & fixed)[:n].sum())} stay (set by hand, or a way), {int(bank[:n].sum())} are a bank in the survey too')
    u, at = np.unique(patch[:n][high[:n]], return_index=True)
    log(f'mounds: {len(u)} patches stand more than {MOST} m over their surroundings and stay: ' + ' '.join(f'({P[q, 0]:.0f},{P[q, 1]:.0f})' for q in np.flatnonzero(high[:n])[at][:12]))
    return H, y
