"""Where the driving lanes of a way lie (w18): m to the right of the way's line, seen in the direction of travel, the rightmost lane first.

The survey has the real lanes (roads.json `lc`: [[centres against the way], [centres along it]], cm, right > 0; roads/street.py Lanes), and
the traffic drives in as many as it has. Without a survey, and for a bus lane against a one-way street that is not painted, the lanes
share the room between the kerbs, less the strips of parked cars."""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'roads'))
import street  # noqa: E402

CLEAR = 1.25      # m from a lane's centre to the kerb or to the parked cars


def edges(rec, s0=None, s1=None):
    """(left, right): m from the way's line to its kerbs, the median between s0 and s1 m along it"""
    c = street.of(rec)
    s = np.linspace(0 if s0 is None else s0, c.L if s1 is None else s1, 25)
    return float(np.median(c.kerb(s, -1))), float(np.median(c.kerb(s, 1)))


def count(rec, turned=False, most=4):
    """(lanes along, lanes against, bus lane along, bus lane against) of a surveyed street in the direction the traffic network has it, or None"""
    if not rec.get('lc'):
        return None
    (b, f), (bb, bf) = (len(v) for v in rec['lc']), rec.get('bus') or (0, 0)
    if turned:
        f, b, bf, bb = b, f, bb, bf
    return min(f, most), min(b, most), bool(bf and f > 1), bool(bb and b > 1)


def offsets(rec, lf, lb, park=(0., 0.), s0=None, s1=None, turned=False):
    """(left, right, [lanes along], [lanes against]) for lf lanes along and lb against the way; park: strips of parked cars (right, left);
    turned: the traffic network has the way's points in reverse order (all sides in its direction then)."""
    left, right = edges(rec, s0, s1)
    lc = rec.get('lc') or [[], []]
    against, along = [v / 100 for v in lc[0]], [v / 100 for v in lc[1]]
    if turned:
        left, right = right, left
        against, along = [-v for v in along], [-v for v in against]
    r, l = right - park[0], left - park[1]                     # what is left of the road on both sides of the line
    known = sorted(along, reverse=True)[-lf:] if lf else [], sorted((-v for v in against), reverse=True)[-lb:] if lb else []
    if len(known[0]) == lf and len(known[1]) == lb:
        return left, right, [round(v, 2) for v in known[0]], [round(v, 2) for v in known[1]]
    else:
        total = lf + lb
        lane = max(2. if any(park) else 2.5, min(3.4, (l + r) / max(total, 1)))
        mid = (r - l) / 2
        if lf and lb:                                          # the line between the directions where the number of lanes puts it
            f = [(lb - lf) * lane / 2 + max(.95, (lf - k - .5) * lane) + mid for k in range(lf)]
            b = [(lf - lb) * lane / 2 + max(.95, (lb - k - .5) * lane) - mid for k in range(lb)]
        else:
            f = [lf * lane / 2 - (k + .5) * lane + mid for k in range(lf)]
            b = [lb * lane / 2 - (k + .5) * lane - mid for k in range(lb)]
    hold = lambda v, far, near: min(max(v, CLEAR - near), max(far - CLEAR, (far - near) / 2))
    f, b = [hold(v, r, l) for v in f], [hold(v, l, r) for v in b]
    return left, right, [round(v, 2) for v in (known[0] if lf and len(known[0]) == lf else f)], [round(v, 2) for v in (known[1] if lb and len(known[1]) == lb else b)]
