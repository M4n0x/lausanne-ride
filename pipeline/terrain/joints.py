"""The ends of the bridges (w17).

The bare-earth survey has the bridges taken out, and with them the first metres of the street in front: at 48 of 100 ends the road
dipped 0.2-5 m right before the deck, or showed a hole. The surface survey of 2025 runs on from the street over the deck.
  ends()       every end of a deck where one gets on from the ground
  lay()        the ground in front of them as that survey has it (survey_fixes.py calls it, on the raw grid)
  settle()     the same once more over the last metres, when the bake is done: its steps read the street's profile across the end of the
               deck, from the ground under it (condition_corridors.py calls it last)
Under each end stands the abutment: a wall right up to the deck (pipeline/walls/build.py, abutments()).
"""
import json
import math
import pathlib
import warnings

import numpy as np
import shapely
from shapely.geometry import Point, Polygon

from surface import surface

ROOT = pathlib.Path(__file__).resolve().parents[2]
FILE = ROOT / 'public/data/roads/bridges.json'
STEP = 0.7         # m: the survey just outside is within this of the deck where one gets on
FLAT = 0.13        # m: open ground stays this close to a plane over 2 m (a kerb does, a car does not)
STEEP = 0.35       # and no steeper than this
AGREE = 0.10       # m: from where on the two surveys agree again
NEAR, FAR = 2.5, 30.0   # m in front of the deck, at least and at most (Avenue Juste-Olivier: 23)
WIDE, BESIDE = 0.6, 3.0   # m beyond the deck's edges: the street itself, and what lies beside it at its level
LOST = 0.6         # m: still so far apart at the far end: that is no street
# Decks the map ends metres behind the joint, where their railing or girder ends: m from each end that lie on the ground (laser of 2025: the street counts as
# ground up to there and as a bridge from there on). The ground runs on SUNK m under that part, its abutment stands at the joint (w20)
SOLID = {'chain/25748535': (0, 7.45),      # Avenue Juste-Olivier over the railway: the girder beside the west pavement runs on over the street
         'chain/281308703': (3.9, 3.9),    # Chemin du Trabandan
         'chain/24811789': (2.5, 2.15),    # Chemin du Château-Sec
         'chain/32114115': (0, 2.45)}      # the footbridge beside the metro over the Avenue Edouard-Dapples: it ends on a platform of masonry
SUNK = 0.35


def _structures():
    if not FILE.exists():
        return []
    return json.loads(FILE.read_text())['structures']


def _outline(s):
    """The deck seen from above."""
    q = [s['stations'][k:k + 5] for k in range(0, len(s['stations']), 5)]
    L, R = [], []
    for k, a in enumerate(q):
        u, v = q[max(0, k - 1)], q[min(len(q) - 1, k + 1)]
        l = math.hypot(v[0] - u[0], v[1] - u[1]) or 1.0
        tx, tz = (v[0] - u[0]) / l, (v[1] - u[1]) / l
        L.append((a[0] - tz * a[3], a[1] + tx * a[3])); R.append((a[0] - tz * a[4], a[1] + tx * a[4]))
    return Polygon(L + R[::-1]).buffer(0)


def _level(s, x, z):
    q = np.asarray(s['stations'], float).reshape(-1, 5)
    return float(q[np.argmin(np.hypot(q[:, 0] - x, q[:, 1] - z)), 2])


def _side(s, end):
    """(point, direction away from the deck, its left and right edge seen along that, the deck's height by m from this end) at one end of a structure"""
    q = np.asarray(s['stations'], float).reshape(-1, 5)
    run = np.r_[0, np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))]
    back = run if end == 0 else (run[-1] - run)[::-1]
    p = q if end == 0 else q[::-1]
    d = p[0, :2] - p[np.argmin(np.abs(back - 2.0)), :2]
    l, r = (-p[0, 4], -p[0, 3]) if end == 0 else (p[0, 3], p[0, 4])
    return p[0], d / max(np.hypot(*d), 1e-9), l, r, lambda m: np.interp(m, back, p[:, 2])


def solid(structures):
    """[(outline of the deck, outline of the part of it that lies on the ground, height of the ground there at (x, z))] for every end in SOLID"""
    out = []
    for s in structures:
        for end, back in zip((0, -1), SOLID.get(s['id'], ())):
            if not back:
                continue
            p, n, l, r, level = _side(s, end)
            t = np.array([-n[1], n[0]])          # to the right of n
            c = p[:2]
            part = Polygon([c + t * l, c + t * r, c + t * r - n * back, c + t * l - n * back])
            out.append((_outline(s), part, lambda x, z, c=c, n=n, level=level: level(-((x - c[0]) * n[0] + (z - c[1]) * n[1])) - SUNK))
    return out


def ends():
    """[{id, end (0 | -1), x, z, y, nx, nz (away from the deck), l, r (its edges, m to the right of n), span, solid (m of it that lie on the ground), yj (its
    height at that joint)}]"""
    S = _structures()
    area = [_outline(s) for s in S]
    out = []
    for k, s in enumerate(S):
        q = np.asarray(s['stations'], float).reshape(-1, 5)
        run = np.r_[0, np.cumsum(np.hypot(np.diff(q[:, 0]), np.diff(q[:, 1])))]
        for end in (0, -1):
            e = q[end]
            far = np.argmin(np.abs(run - 2.0)) if end == 0 else np.argmin(np.abs(run - (run[-1] - 2.0)))
            d = e[:2] - q[far][:2]
            if np.hypot(*d) < 0.3:
                continue
            nx, nz = d / np.hypot(*d)
            # edges are offsets to the right of the axis; seen along n (which runs against the axis at its start) they swap sides
            l, r = (-e[4], -e[3]) if end == 0 else (e[3], e[4])
            px, pz = e[0] + nx * 0.8, e[1] + nz * 0.8
            if any(j != k and area[j].contains(Point(px, pz)) and abs(_level(S[j], px, pz) - e[2]) < 1.2 for j in range(len(S))):
                continue      # it goes on as another deck
            out.append(dict(id=s['id'], name=s.get('name'), end=end, x=float(e[0]), z=float(e[1]), y=float(e[2]), nx=float(nx), nz=float(nz),
                            l=float(l), r=float(r), span=float(run[-1]), solid=(back := SOLID.get(s['id'], (0, 0))[end]), yj=float(_side(s, end)[4](back))))
    return out


def at(e, d, u):
    """d m in front of the deck's end, u m to the right of it."""
    return e['x'] + e['nx'] * d - e['nz'] * u, e['z'] + e['nz'] * d + e['nx'] * u


def open_ground(x, z):
    """(height, slope) of the 2025 survey at the points: a plane through the 2 m round each, NaN where that is no open ground."""
    x, z = np.asarray(x, float), np.asarray(z, float)
    o = np.arange(-1.0, 1.01, 0.5)
    dx, dz = np.tile(o, 5), np.repeat(o, 5)
    v = surface(x[..., None] + dx, z[..., None] + dz)
    h, gx, gz = v.mean(-1), (v * dx).sum(-1) / (dx ** 2).sum(), (v * dz).sum(-1) / (dz ** 2).sum()
    off = np.abs(v - h[..., None] - gx[..., None] * dx - gz[..., None] * dz).max(-1)
    g = np.hypot(gx, gz)
    return np.where((off < FLAT) & (g < STEEP), h, np.nan), g


def approaches(height):
    """[(end, reach, closes, worst)]: the ends in front of which the raw ground `height(x, z)` is not the street of 2025, how far that goes
    (m), whether the two agree from there on, and the worst difference (m)."""
    out = []
    for e in ends():
        U = np.linspace(e['l'] + 0.4, e['r'] - 0.4, 5) if e['r'] - e['l'] > 1.2 else np.array([0.0])
        D = np.arange(0.5, FAR + 3, 0.5)
        X, Z = at(e, D[:, None], U[None])
        s, _ = open_ground(X, Z)
        s = np.where(np.abs(s - e['y']) < room(D[:, None]), s, np.nan)
        first = s[:4][np.isfinite(s[:4])]
        if len(first) < 3 or abs(np.median(first) - e['y']) > STEP:
            continue
        with warnings.catch_warnings():
            warnings.simplefilter('ignore')          # (a row where something stands on all of the street)
            gap = np.nanmax(np.abs(s - height(X, Z)), 1)
        seen = np.nonzero(np.isfinite(gap))[0]
        k = next((i for n, i in enumerate(seen[:-3]) if (gap[seen[n:n + 4]] < AGREE).all()), seen[-1])
        if np.nanmax(gap[:k + 1]) < AGREE:
            continue
        reach = float(np.clip(D[k], NEAR, FAR))
        rest = float(np.median(gap[seen[np.argsort(np.abs(D[seen] - reach))[:4]]]))
        if rest > LOST:                    # it ends on a roof or a terrace: that is not the ground
            continue
        out.append((e, reach, rest < 1.5 * AGREE, float(np.nanmax(gap[:k + 1]))))
    return out


def room(d):
    """How far the street may lie from the deck's level d m in front of it."""
    return 0.4 + 0.2 * d


def lay(H, meta, log=print):
    """Lays the approaches into the raw heights H (in place)."""
    from survey_fixes import membrane
    x0, z0, res = meta['x0'], meta['z0'], meta['res']
    rows, cols = H.shape

    def height(x, z):
        fx, fz = (np.asarray(x, float) - x0) / res, (np.asarray(z, float) - z0) / res
        i, j = np.clip(fx.astype(int), 0, cols - 2), np.clip(fz.astype(int), 0, rows - 2)
        u, v = fx - i, fz - j
        return (H[j, i] * (1 - u) + H[j, i + 1] * u) * (1 - v) + (H[j + 1, i] * (1 - u) + H[j + 1, i + 1] * u) * v

    decks = shapely.union_all([_outline(s) for s in _structures()] or [Point()])
    for e, reach, closes, worst in approaches(height):
        q = [at(e, d, u) for d in (0, reach) for u in (e['l'] - BESIDE, e['r'] + BESIDE)]
        i0, i1 = int((min(p[0] for p in q) - x0) // res) - 1, int((max(p[0] for p in q) - x0) // res) + 2
        j0, j1 = int((min(p[1] for p in q) - z0) // res) - 1, int((max(p[1] for p in q) - z0) // res) + 2
        i0, j0, i1, j1 = max(i0, 1), max(j0, 1), min(i1, cols - 2), min(j1, rows - 2)
        X, Z = np.meshgrid(x0 + res * np.arange(i0, i1 + 1), z0 + res * np.arange(j0, j1 + 1))
        dx, dz = X - e['x'], Z - e['z']
        d, u = dx * e['nx'] + dz * e['nz'], dz * e['nx'] - dx * e['nz']
        sub = H[j0:j1 + 1, i0:i1 + 1]
        inn = (d > 0) & (d < reach) & (u > e['l'] - BESIDE) & (u < e['r'] + BESIDE) & ~shapely.contains_xy(decks, X, Z)
        core = inn & (u > e['l'] - WIDE) & (u < e['r'] + WIDE)
        s, _ = open_ground(X, Z)
        o = np.arange(-1.0, 1.01, 0.5)
        mid = np.median(surface(X[..., None] + np.tile(o, 5), Z[..., None] + np.repeat(o, 5)), -1)
        ok = inn & np.isfinite(s) & (np.abs(s - e['y']) < room(d))
        # something stands there (a car, a tree): laid through between the others. Beside the street only where the ground is near its level
        free = inn & ~ok & ~(mid < e['y'] - room(d) - 0.3) & (core | (np.abs(sub - e['y']) < 1.0))
        w = np.ones_like(d) if closes else np.clip((reach - d) / 6, 0, 1)
        val = np.where(ok, sub + w * (np.where(ok, s, 0) - sub), sub)
        rim = ~inn & (d > 0) & (np.abs(sub - e['y']) < room(np.maximum(d, 0)))
        new = membrane(val, ok, free, rim)
        diff = new - sub
        log(f"approach {e['id']} {e['name'] or ''} ({e['x']:.0f}, {e['z']:.0f}): {reach:.1f} m, {int(ok.sum())} vertices from the survey of 2025, "
            f"{int(free.sum())} between them, change {diff.min():+.2f} to {diff.max():+.2f} m{'' if closes else ' (fades out)'}")
        H[j0:j1 + 1, i0:i1 + 1] = new


LAST = 6.0         # m before a deck that settle() looks at; it fades out over the second half
OFF = 0.08         # m: smaller differences are the street's own
CUT = -0.05        # m: here the ground is cut in front of the abutment (its face 0.08 m under the deck, src/world/walls/cut.js)


def settle(H, raw, meta, keep, log=print):
    """The last metres before each deck in the finished ground `H` (in place): `raw` where that is the street (lay() put it there), a
    smooth surface between the deck and the street elsewhere. `keep`: vertices nothing may move (buildings, the lake, docks)."""
    from fixed_walls import FixedWalls
    from survey_fixes import membrane
    x0, z0, res = meta['x0'], meta['z0'], meta['res']
    rows, cols = H.shape
    walls = FixedWalls()
    # (the ground is cut 0.05 m on this side of the deck's end, pipeline/walls ABUTMENT: a vertex between the two is the street's)
    decks = shapely.union_all([_outline(s) for s in _structures()] or [Point()]).buffer(-0.1)
    moved, places = 0, []
    for e in ends():
        q = [at(e, d, u) for d in (-3, LAST + 3) for u in (e['l'] - 3, e['r'] + 3)]
        i0, i1 = int((min(p[0] for p in q) - x0) // res) - 1, int((max(p[0] for p in q) - x0) // res) + 2
        j0, j1 = int((min(p[1] for p in q) - z0) // res) - 1, int((max(p[1] for p in q) - z0) // res) + 2
        if i0 < 1 or j0 < 1 or i1 > cols - 2 or j1 > rows - 2:
            continue
        sl = np.s_[j0:j1 + 1, i0:i1 + 1]
        X, Z = np.meshgrid(x0 + res * np.arange(i0, i1 + 1), z0 + res * np.arange(j0, j1 + 1))
        dx, dz = X - e['x'], Z - e['z']
        d, u = dx * e['nx'] + dz * e['nz'], dz * e['nx'] - dx * e['nz']
        across = (u > e['l'] - WIDE) & (u < e['r'] + WIDE)
        near = np.abs(raw[sl] - e['y']) < room(np.maximum(d, 0))        # the street, not a bank or a yard beside it
        street = (d > 0) & (d < LAST + 3) & across & near
        if street.sum() < 2 or near[(d > 0) & (d < 3) & across].mean() < 0.5:
            continue                                                    # nobody gets on here: a roof, a slope
        # nothing beyond a wall beside the street
        cu = np.clip(u, e['l'] + 0.3, e['r'] - 0.3) if e['r'] - e['l'] > 0.7 else 0 * u
        px, pz = at(e, np.maximum(d, 0.3), cu)
        free = (d > CUT) & (d < LAST) & across & ~keep[sl] & ~shapely.contains_xy(decks, X, Z) \
            & ~walls.across(X, Z, px, pz).reshape(X.shape)
        if not free.any():
            continue
        deck = (d <= CUT) & (d > -2.9) & across                          # the street goes on on the deck, at its level
        sub = H[sl]
        val = np.where(deck, e['y'], np.where(free & near, raw[sl], sub))
        ok = (free & near) | deck
        new = membrane(val, ok, free & ~near, (d >= LAST) & (d < LAST + 3) & across & (np.abs(sub - e['y']) < room(d)))
        w = np.clip((LAST - d) / (LAST / 2), 0, 1)
        diff = w * (new - sub)
        # (where the survey has no street, only a hollow in the middle of it is filled)
        go = free & (np.abs(new - sub) > OFF) & (near | ((new > sub) & (u > e['l'] - 0.1) & (u < e['r'] + 0.1)))
        H[sl] = np.where(go, sub + diff, sub)
        if go.any():
            moved += int(go.sum())
            k = np.argmax(np.where(go, np.abs(diff), 0))
            places.append((abs(diff.flat[k]), f"{e['id'].split('/')[1]}{'a' if e['end'] == 0 else 'z'} {diff.flat[k]:+.2f}"))
    places.sort(reverse=True)
    log(f"ends of bridges: {moved} vertices before {len(places)} decks set to the street's level: {', '.join(p for _, p in places[:14])}")


if __name__ == '__main__':
    import survey_fixes
    meta = json.loads((ROOT / 'public/data/terrain/meta.json').read_text())
    H = np.fromfile(ROOT / 'data-raw/terrain/height.orig.bin', '<u2').reshape(meta['rows'], meta['cols']) * meta['scale'] + meta['offset']
    print(len(_structures()), 'decks,', len(ends()), 'ends on the ground')
    survey_fixes.apply(H, meta, log=lambda t: print(t) if t.startswith('approach') else None)
