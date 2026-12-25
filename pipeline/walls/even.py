"""One clean line for a wall found in the survey (w19). The half-metre survey shows a straight wall as a staircase: its line jumped up to
0.4 m from one metre to the next, back and forth, and so did the wall. Where a line does that, `evened()` lays a new one: as few straight
pieces as possible, close to the middle of the step as the survey shows it, off every way and house. Corners stay where they are."""
import numpy as np
from scipy import ndimage

BEND = 12.0      # degrees: two bends of more than this, one left and one right ...
WITHIN = 4.0     # ... within this many metres are a zigzag
AROUND = 8       # m on either side of one that are laid anew with it
OFFS = np.round(np.arange(-0.8, 0.81, 0.1), 1)   # m to the side that are tried
CORNER = 30.0    # degrees between the directions of the CORNER_LEG m before and after: a real corner
CORNER_LEG = 5
LONGEST = 30     # m: longest single piece (it goes on in the same direction if that fits best)
PIECE = 5.0      # what one more piece costs, against (m off the step / OFF)^2 per metre, at most MOST
OFF, MOST = 0.35, 2.0


def zigzag(P, bend=BEND, within=WITHIN):
    """[(s0, s1), ...]: the stretches of the line P (n, 2) that bend back and forth, in metres along it"""
    P = np.asarray(P, float)
    P = P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 0.05]]
    if len(P) < 4:
        return []
    d = np.diff(P, axis=0)
    s = np.r_[0.0, np.cumsum(np.hypot(*d.T))]
    a = np.degrees(np.arctan2(d[:, 1], d[:, 0]))
    t = (np.diff(a) + 180) % 360 - 180
    out = []
    for i in np.flatnonzero(np.abs(t) > bend):
        for j in range(i + 1, len(t)):
            if s[j + 1] - s[i + 1] > within:
                break
            if t[i] * t[j] < 0 and abs(t[j]) > bend:
                if out and s[i + 1] <= out[-1][1]:
                    out[-1] = (out[-1][0], max(out[-1][1], s[j + 1]))
                else:
                    out.append((s[i + 1], s[j + 1]))
    return out


STRAIGHT = 0.15, 0.3, 0.45      # m: a traced point this close to the straight between two others is the raster of the points, no bend; the next one where the line still runs back and forth


def straight(Q):
    """The traced line without its small bends back and forth: the points move onto as few straight pieces as run within STRAIGHT of them, heights as read."""
    from shapely.geometry import LineString, Point
    P = [tuple(q[:2]) for q in Q]
    if not zigzag(P):
        return Q
    for off in STRAIGHT:
        line = LineString(P).simplify(off)
        s = np.maximum.accumulate([line.project(Point(q)) for q in P])
        corners = [line.project(Point(q)) for q in line.coords]
        at = np.unique(np.round(np.r_[[v for v in s if min(abs(v - c) for c in corners) > 0.4], corners], 2))
        out = [(*(round(v, 2) for v in line.interpolate(t).coords[0]), *(round(float(np.interp(t, s, [q[k] for q in Q])), 2) for k in (2, 3))) for t in at]
        if not zigzag([q[:2] for q in out]):
            break
    return out


def step_at(P, N, bare, reach=1.25):
    """m along N (towards the low side) from each point to the middle of the survey's step, NaN where there is none of 0.8 m"""
    o = np.arange(-reach, reach + 0.01, 0.1)
    V = bare(P[:, :1] + N[:, :1] * o, P[:, 1:] + N[:, 1:] * o)
    out = np.full(len(P), np.nan)
    with np.errstate(all='ignore'):
        hi, lo = np.nanmedian(V[:, :4], 1), np.nanmedian(V[:, -4:], 1)
    for k in np.flatnonzero(hi - lo > 0.8):
        m = (hi[k] + lo[k]) / 2
        c = np.flatnonzero((V[k, :-1] >= m) & (V[k, 1:] < m))
        if len(c):
            c = c[np.abs(o[c]).argmin()]
            out[k] = o[c] + 0.1 * (V[k, c] - m) / (V[k, c] - V[k, c + 1])
    return out


def fewest(B, N, want, free, first=None, last=None):
    """The offsets (index into OFFS) and stations of the best chain of straight pieces from the first station to the last, or None.
    want: m where the step is (NaN: unknown); free: (station, offset) where a wall may stand; first, last: offsets that are given."""
    n, m = len(B), len(OFFS)
    cost, frm = np.full((n, m), np.inf), np.zeros((n, m, 2), int)
    cost[0, free[0] if first is None else [first]] = 0.0
    C = B[:, None] + N[:, None] * OFFS[None, :, None]                        # (station, offset, xz)
    for j in range(1, n):
        for i in range(max(0, j - LONGEST), j):
            if not np.isfinite(cost[i]).any():
                continue
            k = np.arange(i + 1, j + 1)
            u = ((k - i) / (j - i))[:, None, None, None]
            Q = C[i][None, :, None] * (1 - u) + C[j][None, None, :] * u      # (between, from, to, xz)
            o = ((Q - B[k][:, None, None]) * N[k][:, None, None]).sum(-1)
            at = np.rint((o - OFFS[0]) * 10).astype(int)
            ok = ((at >= 0) & (at < m) & free[k[:, None, None], np.clip(at, 0, m - 1)])
            if j == n - 1 and last is not None:
                ok[-1] = True                                                # (its end is given)
            w = np.nan_to_num(np.minimum(((o - want[k][:, None, None]) / OFF) ** 2, MOST), nan=0.0).sum(0)
            c = np.where(ok.all(0), w, np.inf) + PIECE + cost[i][:, None]
            q = c.argmin(0)
            v = c[q, np.arange(m)]
            b = v < cost[j]
            cost[j, b] = v[b]
            frm[j, b, 0], frm[j, b, 1] = i, q[b]
    q = int(cost[-1].argmin()) if last is None else last
    if not np.isfinite(cost[-1, q]):
        return None
    chain, j = [(n - 1, q)], n - 1
    while j > 0:
        j, q = (int(v) for v in frm[j, q])
        chain.append((j, q))
    return chain[::-1]


def evened(pts, bare, allowed, tied=(False, False)):
    """The line pts (points about 1 m apart, its low side on the right) with its zigzags laid straight. allowed(points (n, 2), normals) ->
    may a wall stand there; tied: an end that meets another wall stays. Returns the line and how many metres are new."""
    P = np.asarray(pts, float)
    P = P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 0.05]]
    Z = zigzag(P)
    if not Z:
        return pts, 0.0
    s = np.r_[0.0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    n = max(int(round(s[-1])), 2)
    S = np.linspace(0, s[-1], n + 1)
    R = np.column_stack([np.interp(S, s, P[:, c]) for c in (0, 1)])
    soft = ndimage.gaussian_filter1d(R, 1.5, axis=0, mode='nearest')
    # real corners split the line
    k = np.arange(n + 1)
    a, b = soft[np.maximum(k - CORNER_LEG, 0)], soft[np.minimum(k + CORNER_LEG, n)]
    u, v = soft - a, b - soft
    turn = np.degrees(np.abs(np.arctan2(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0], (u * v).sum(1))))
    turn[:3] = turn[-3:] = 0
    top = (turn > CORNER) & (turn == ndimage.maximum_filter1d(turn, 2 * CORNER_LEG - 1))
    new = np.zeros(n + 1, bool)
    for z0, z1 in Z:
        new[(S > z0 - AROUND) & (S < z1 + AROUND)] = True
    out, done, k = [], 0.0, 0
    cuts = sorted({0, n} | set(np.flatnonzero(top).tolist()) | set((np.flatnonzero(np.diff(new.astype(int))) + 1).tolist()))
    for i, j in zip(cuts, cuts[1:]):
        line = [tuple(q) for q in R[i:j + 1]]
        if new[i:j + 1].mean() > 0.5 and j - i >= 3:
            B = soft[i:j + 1].copy()
            L = np.r_[0.0, np.cumsum(np.hypot(*np.diff(B, axis=0).T))]
            T = np.gradient(B, axis=0)
            T /= np.hypot(*T.T)[:, None] + 1e-9
            N = np.stack([-T[:, 1], T[:, 0]], 1)
            B[0], B[-1] = R[i], R[j]
            want = step_at(B, N, bare)
            C = (B[:, None] + N[:, None] * OFFS[None, :, None]).reshape(-1, 2)
            free = allowed(C, np.repeat(N, len(OFFS), 0)).reshape(len(B), -1)
            mid = len(OFFS) // 2
            chain = fewest(B, N, want, free, mid if i > 0 or tied[0] else None, mid if j < n or tied[1] else None)
            if chain:
                V = [B[a] + N[a] * OFFS[q] for a, q in chain]
                fit = [V[0]]
                for (a, _), (b, _), p, q in zip(chain, chain[1:], V, V[1:]):
                    fit += [p + (q - p) * t for t in np.arange(1, b - a + 1) / (b - a)]
                if len(zigzag(np.array(fit))) <= len(zigzag(np.array(line))):
                    line, done = [tuple(map(float, q)) for q in fit], done + L[-1]
        out += line if not out else line[1:]
    return out, done
