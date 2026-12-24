"""Lines on the ground, [x0, z0, x1, z1, ...] or [(x, z), ...]: where is what along them."""
import math

import numpy as np

from common import r2


class Line:
    """Polyline helper: arc length, point / tangent at s, sub-line and lateral offset."""

    def __init__(self, pts):
        self.p = np.asarray(pts, dtype=float).reshape(-1, 2)
        d = np.diff(self.p, axis=0)
        self.seg = np.hypot(d[:, 0], d[:, 1])
        self.cum = np.concatenate([[0], np.cumsum(self.seg)])
        self.L = float(self.cum[-1])

    def at(self, s):
        s = min(max(s, 0.0), self.L)
        i = int(np.clip(np.searchsorted(self.cum, s, side='right') - 1, 0, len(self.seg) - 1))
        l = self.seg[i] or 1e-9
        f = (s - self.cum[i]) / l
        a, b = self.p[i], self.p[i + 1]
        t = (b - a) / l
        return a + (b - a) * f, t

    def sub(self, a, b, lat=0.0, step=None):
        """Points of the line between arc lengths a..b, shifted lat metres to the right (+)."""
        if b - a < 0.05:
            return []
        ss = [a] + [float(c) for c in self.cum if a < c < b] + [b]
        if step:
            dense = []
            for s0, s1 in zip(ss[:-1], ss[1:]):
                n = max(1, int(math.ceil((s1 - s0) / step)))
                dense += [s0 + (s1 - s0) * k / n for k in range(n)]
            ss = dense + [b]
        out = []
        for s in ss:
            p, t = self.at(min(max(s, 1e-4), self.L - 1e-4) if 0 < s < self.L else s)
            # averaged tangent at vertices (smooth offset round corners)
            p2, t2 = self.at(min(s + 0.5, self.L))
            p1, t1 = self.at(max(s - 0.5, 0))
            tt = t1 + t2
            n = np.hypot(*tt) or 1
            tt = tt / n
            out.append((p[0] - tt[1] * lat, p[1] + tt[0] * lat))   # right of travel = (-tz, tx)
        return out


def flat(pts):
    return [r2(v) for p in pts for v in p]
