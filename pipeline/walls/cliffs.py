"""Lines of the ground's own steps (w15). Used by build.py (cliff_walls). Owner: walls.

A retaining wall that no map has, standing further from a way than build.py looks, is one step between two
vertices of the 2 m height grid. Drawn as ground it follows the grid's staircase in plan: a row of pyramids.
trace() finds the line of steepest descent of every such step and smooths the staircase out of it, so that
build.py can stand a wall there and the ground is cut along it.

The line is where the second derivative of the (lightly smoothed) ground along its own gradient changes sign,
i.e. the ridge of the slope (the Canny / Haralick edge), found with marching squares: continuous lines, placed
between the grid's vertices.
"""
import numpy as np
from scipy import ndimage

SIGMA = 0.95       # grid cells: smoothing before the derivatives
SLOPE_MIN = 0.55   # least slope of the smoothed ground on the line (a 2 m step comes out as about 0.42 / cell)
DS = 1.0           # m between the points of a line
LINE_SIGMA = 1.8   # m: smoothing along the line (takes the grid's staircase out)


def _segments(Q, ok):
    """Marching squares at level 0 in the cells with ok: per cell up to two segments, each end on a grid edge.
    -> (edge id a, edge id b), {edge id: (x, z) in cells}. Edge ids: 2k = right of vertex k, 2k + 1 = below it."""
    rows, cols = Q.shape
    s = Q > 0
    seg, pos = [], {}

    def point(j, i, down):
        k = 2 * (j * cols + i) + down
        if k not in pos:
            a, b = Q[j, i], (Q[j + 1, i] if down else Q[j, i + 1])
            t = a / (a - b)
            pos[k] = (i, j + t) if down else (i + t, j)
        return k

    J, I = np.nonzero(ok)
    for j, i in zip(J.tolist(), I.tolist()):
        a, b, c, d = s[j, i], s[j, i + 1], s[j + 1, i], s[j + 1, i + 1]
        if a == b == c == d:
            continue
        e = []
        if a != b:
            e.append(point(j, i, 0))          # north edge
        if b != d:
            e.append(point(j, i + 1, 1))      # east
        if c != d:
            e.append(point(j + 1, i, 0))      # south
        if a != c:
            e.append(point(j, i, 1))          # west
        if len(e) == 2:
            seg.append((e[0], e[1]))
        else:                                  # saddle: the centre's sign says which corners connect
            m = Q[j:j + 2, i:i + 2].mean() > 0
            n_, e_, s_, w_ = e
            seg += [(n_, e_), (s_, w_)] if m == a else [(n_, w_), (e_, s_)]
    return seg, pos


def _chains(seg):
    """Segments -> lists of edge ids (open chains first, then loops)."""
    adj = {}
    for n, (a, b) in enumerate(seg):
        adj.setdefault(a, []).append(n)
        adj.setdefault(b, []).append(n)
    used = np.zeros(len(seg), bool)
    out = []

    def walk(start, n):
        line, at = [start], start
        while n is not None:
            used[n] = True
            a, b = seg[n]
            at = b if at == a else a
            line.append(at)
            n = next((m for m in adj[at] if not used[m]), None)
        return line

    for p, l in adj.items():
        if len(l) == 1 and not used[l[0]]:
            out.append(walk(p, l[0]))
    for n in range(len(seg)):
        if not used[n]:
            out.append(walk(seg[n][0], n))
    return out


def resample(P, ds=DS):
    P = np.asarray(P, float)
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    n = max(1, int(round(s[-1] / ds)))
    t = np.linspace(0, s[-1], n + 1)
    return np.column_stack([np.interp(t, s, P[:, 0]), np.interp(t, s, P[:, 1])])


def smooth(P, sigma=LINE_SIGMA / DS, closed=False):
    """Gaussian along the line; the ends keep their place (the line is mirrored through them)."""
    n = len(P)
    if n < 4:
        return P
    r = min(int(np.ceil(3 * sigma)), n - 1)
    if closed:
        E = np.vstack([P[-r - 1:-1], P, P[1:r + 1]])
    else:
        E = np.vstack([2 * P[0] - P[r:0:-1], P, 2 * P[-1] - P[-2:-r - 2:-1]])
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    return np.column_stack([np.convolve(E[:, c], k, 'valid') for c in (0, 1)])


def trace(H, x0, z0, res, sigma=SIGMA, slope_min=SLOPE_MIN, min_len=4.0):
    """-> [N x 2 arrays of points in metres, about DS apart], the high side on a fixed side of the direction."""
    S = ndimage.gaussian_filter(H, sigma)
    gz, gx = np.gradient(S, res)
    gxz, gxx = np.gradient(gx, res)
    gzz, _ = np.gradient(gz, res)
    m = np.hypot(gx, gz)
    Q = (gx * gx * gxx + 2 * gx * gz * gxz + gz * gz * gzz) / np.maximum(m * m, 1e-9)
    steep = m > slope_min
    ok = steep[:-1, :-1] | steep[:-1, 1:] | steep[1:, :-1] | steep[1:, 1:]
    seg, pos = _segments(Q, ok)
    out = []
    for c in _chains(seg):
        P = np.array([pos[k] for k in c]) * res + (x0, z0)
        closed = len(c) > 3 and c[0] == c[-1]
        P = resample(P)
        if (len(P) - 1) * DS < min_len:
            continue
        P = smooth(P, closed=closed)
        # direction: the high ground on the left (right-hand normal = down). Where a second step begins or ends beside the first,
        # the line turns back between the two: each stretch gets its own direction (w18: before, the middle point's held for all
        # of a line, and the other stretches got no wall: 14 m of rock beside the Pont Bessieres)
        d = np.gradient(P, axis=0)
        i, j = np.clip(np.rint((P - (x0, z0)) / res).astype(int), 0, (H.shape[1] - 1, H.shape[0] - 1)).T
        left = d[:, 0] * gz[j, i] - d[:, 1] * gx[j, i] <= 0
        left = np.convolve(np.pad(left.astype(int), 2, 'edge'), np.ones(5, int), 'valid') > 2
        cut = np.concatenate([[0], np.nonzero(np.diff(left))[0] + 1, [len(P)]])
        for a, b in zip(cut, cut[1:]):
            if (b - a - 1) * DS >= min_len or len(cut) == 2:
                out.append(P[a:b] if left[a] else P[a:b][::-1])
    return out


def _keep(P, tol):
    """Douglas-Peucker: indices kept."""
    keep, stack = {0, len(P) - 1}, [(0, len(P) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        d = P[b] - P[a]
        L = np.hypot(*d)
        q = P[a + 1:b] - P[a]
        e = np.abs(q[:, 0] * d[1] - q[:, 1] * d[0]) / L if L > 1e-6 else np.hypot(*q.T)
        k = int(np.argmax(e))
        if e[k] > tol:
            keep.add(a + 1 + k)
            stack += [(a, a + 1 + k), (a + 1 + k, b)]
    return sorted(keep)


def _cross(f, g, corner):
    """Where two fitted lines (point, direction) meet, or None when they are nearly parallel."""
    den = f[1][0] * g[1][1] - f[1][1] * g[1][0]
    if abs(den) <= np.sin(np.radians(corner)):
        return None
    d = g[0] - f[0]
    return f[0] + f[1] * ((d[0] * g[1][1] - d[1] * g[1][0]) / den)


def straighten(P, tol=0.55, corner=12.0, reach=3.2, short=6.0):
    """City walls are straight pieces with corners; the smoothed line has wavy sides and round corners.
    Split it (Douglas-Peucker, tol m), fit a line to each piece, let the pieces that only round a corner go
    (shorter than `short`, their neighbours cross within `reach`), and meet the neighbours where they cross."""
    P = np.asarray(P, float)
    if len(P) < 5:
        return P[[0, -1]]
    k = _keep(P, tol)

    def fit(a, b):
        cut = min(2, (b - a - 2) // 2) if b - a > 3 else 0     # the round ends do not pull on the fit
        Q = P[a + (cut if a else 0):b + 1 - (cut if b < len(P) - 1 else 0)]
        c = Q.mean(0)
        _, _, V = np.linalg.svd(Q - c)
        return (c, V[0] if V[0] @ (P[b] - P[a]) >= 0 else -V[0])

    pieces = [(a, b, fit(a, b)) for a, b in zip(k, k[1:])]
    while True:
        best = None
        for n in range(1, len(pieces) - 1):
            a, b, _ = pieces[n]
            L = np.hypot(*(P[b] - P[a]))
            p = _cross(pieces[n - 1][2], pieces[n + 1][2], 25.0) if L < short else None
            if p is not None and np.hypot(*(P[a:b + 1] - p).T).min() < reach and (best is None or L < best[0]):
                best = (L, n)
        if best is None:
            break
        n = best[1]
        a, b, _ = pieces[n]
        m = (a + b) // 2
        pieces[n - 1:n + 2] = [(pieces[n - 1][0], m, pieces[n - 1][2]), (m, pieces[n + 1][1], pieces[n + 1][2])]
    foot = lambda f, p: f[0] + f[1] * ((p - f[0]) @ f[1])
    out = [foot(pieces[0][2], P[0])]
    for (_, m, f), (_, _, g) in zip(pieces, pieces[1:]):
        p = _cross(f, g, corner)
        if p is not None and np.hypot(*(p - P[m])) > reach + 1.0:
            p = None
        out.append((foot(f, P[m]) + foot(g, P[m])) / 2 if p is None else p)
    out.append(foot(pieces[-1][2], P[-1]))
    return np.array(out)
