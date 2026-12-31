"""Fronts as street photos show them (w25, `looks.json`): colour of the wall and of the ground floor, storeys, bays, shutters, balconies, awnings, stone.

One record per front, `line` from left to right as seen from the street, in local x / z. A record whose line is shorter than the wall it lies on is one house of
a row that swissBUILDINGS3D has as a single wall: the wall is cut there. How the records were made, and what is measured and what looked up: `about` in the file and
README.md, section "Fronts after street photos". HOUSE_LOOKS of build.py and podiums.json go first; houses that a model replaces have no record."""
import json
import os

import numpy as np
import shapely

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'looks.json')
SHUTTERS = ('none', 'white', 'grey', 'green', 'brown', 'red', 'blue', 'beige')        # facade.js LOOK_SHUTTERS
AWNINGS = ('red', 'green', 'blue', 'beige', 'grey', 'rust', 'white', 'striped')       # details.js AWNINGS
PLINTH = (3.5, 3.2, 4.3, 3.6, 3.1, 3.8, 3.5, 3.5)                                     # m by era, facade.js bDims
F_LOOK = 1 << 11                                                                      # with F_FACADE, on walls with windows
MODULE = 1.9                                                                          # m, the narrowest bay
WIDEST = 3.79


def pitch(seed):
    return 2.6 + 0.15 * (seed % 8)


def seed_of(height, storeys, era, shutters):
    """The six bits of a front: storey height in steps of 15 cm (from the number of storeys, the ground floor among them) | shutters << 3"""
    k = 2 if not storeys or storeys < 2 else int(np.clip(round(((height - PLINTH[era] - 0.5) / (storeys - 1) - 2.6) / 0.15), 0, 7))
    return k | SHUTTERS.index(shutters or 'none') << 3


with open(FILE) as _f:
    DATA = json.load(_f)


def mixture(age):
    """The wall colours of one age, a list with one entry per house on a photo."""
    return [c for c, _ in DATA['mixture'][age]]


def _look(r):
    a, b = np.array(r['line'], float)
    t = (b - a) / np.hypot(*(b - a))
    return dict(r, line=(tuple(a), tuple(b)), out=(-t[1], t[0]), ground=r.get('ground'), balcony=tuple(r['balcony']) if r.get('balcony') else None, photo=True)


LOOKS = [_look(r) for r in DATA['fronts']]
_tree = shapely.STRtree([shapely.LineString(r['line']) for r in LOOKS]) if LOOKS else None


def near(fp):
    """The records on the walls of one house: it lies behind them (the wall triangles do not all look outwards yet)."""
    if _tree is None:
        return []
    behind = lambda r: fp.distance(shapely.Point(np.mean(r['line'], axis=0) - 0.9 * np.array(r['out']))) < 0.15
    return [LOOKS[i] for i in sorted(_tree.query(fp, predicate='dwithin', distance=1.0)) if behind(LOOKS[i])]


def bays(L, n):
    """Width of the bays of a wall of L metres with n rows of windows, inside what the shader and its test allow."""
    if L < MODULE:
        return MODULE                                                                 # no window on so short a piece of wall
    n = max(int(np.ceil(L / WIDEST)), min(int(L / MODULE), n))
    return L / (n + 0.01)


def awnings(r, o, t, length):
    """The awnings on the photo of a front, [(middle, width, colour)] along a wall whose points are o + t * u, u up to `length`: they end where it ends."""
    a, b = np.array(r['line'], float)
    d, out = (b - a) / np.hypot(*(b - a)), []
    for f, e, colour in r.get('awnings') or ():
        u = np.clip(sorted(float((a + d * s - o) @ t) for s in (f, e)), 0.06, length - 0.06)
        if u[1] - u[0] > 0.8:
            out.append((float(u.mean()), float(u[1] - u[0]), AWNINGS.index(colour)))
    return out


def same_house(T, pid, vertical, fp, looks, homes):
    """{plane: record} for the walls without a record of a house that has one: they take its colours, storeys and shutters, not what was counted
    on the front (bays, balconies, awnings). `homes`: the places of the register of
    buildings in this block. In a block of several houses the nearest one decides whose wall it is; a row without them is left alone."""
    recs = [(r, np.array(r['line'])) for r in near(fp) if any(h is r for h in looks.values())]
    if not recs or len(homes) < 2 and any(r.get('cut') for r, _ in recs):
        return {}
    house = lambda p: int(np.argmin(((homes - p) ** 2).sum(axis=1))) if len(homes) > 1 else 0
    of, out, cen = {}, {}, T.mean(axis=1)[:, [0, 2]]
    for r, ln in sorted(recs, key=lambda q: np.hypot(*(q[1][1] - q[1][0]))):       # the longest front of a house comes last and counts
        of[house(ln.mean(axis=0))] = r
    for p in np.unique(pid[vertical]):
        if int(p) not in looks and (h := of.get(house(cen[(pid == p) & vertical].mean(axis=0)))) is not None:
            y = T[(pid == p) & vertical][:, :, 1]
            out[int(p)] = dict(h, bays=None, balcony=None, awnings=None, blind=None, side=True, photo=bool(y.max() - y.min() > 6))       # (low walls: the colour alone)
    return out
