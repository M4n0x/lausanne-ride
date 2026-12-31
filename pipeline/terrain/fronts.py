#!/usr/bin/env python3
"""The ground in front of houses as surveyed (w19), called near the end of condition_corridors.py.

The ground is a 2 m grid. A triangle with one corner inside a house and one before it crosses the front as a slope: a tooth of ground over a door,
or a trench at the foot of the wall. One rule for every front puts that right, in two steps:

- `corners`: the free corners of the grid in front of a house take the surveyed ground there, where they are more than OFF away from it. Ways, what
  another stage laid on purpose and what lies across a wall stay.
- `cells`: a corner hidden in a house takes the level of the ground before the fronts beside it. Where it stands between two levels (a row of garages
  with a garden 4 m higher right behind it) or on a way that ends at the wall, one height cannot serve both sides: the cells on the other side get heights
  of their own for it, in public/data/walls/fronts.json.gz (src/world/walls/fronts.js). The step between two such cells lies inside the house. Where
  a thin house parts one cell, that cell is cut along a line inside the house. Ground that is higher than the roof behind the front (garages built into
  a slope) ends right behind that front: `under_roof()`.

The outlines of houses that touch are joined first: a party wall is no front. Reference: the ground both half-metre surveys see within 3 m before the
front (house_check.py measures against the same); where a roof's edge or a tree hides it from the later one, the older one, if it is level there.
An open corner where the laser of 2025 saw the ground itself keeps that level (`own` in corners()), and a front before which nobody saw the ground
counts with the ground the game has there (as_drawn()): a hidden corner that knew only the garden behind the house came out before the door as a spike.
Ground across a wall is not the ground before a front, in the survey and in the game (wall_before())."""
import gzip
import json
import pathlib
import sys

import numpy as np
import shapely
from shapely import STRtree
from shapely.geometry import LineString

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import forecourts  # noqa: E402
import ground25  # noqa: E402
import laser25  # noqa: E402
import mounds  # noqa: E402
import under_roofs  # noqa: E402
from surface import bare, surface  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/walls/fronts.json.gz'
TOUCH = 0.15          # m: houses closer than twice this are one block
AT = np.arange(0.5, 3.01, 0.5)   # m before the front: where the survey is read
SAME, STEP, LEVEL = 0.3, 0.6, 0.35  # m: both surveys see the same ground; the ground before a front is on one level; ... where one survey alone has to do
OFF = 0.2             # m a corner may be off
REACH = 2.9           # m: corners of the cells a front runs through
SEEN, AHEAD = 4, 0.25     # of nine looks at the survey round a corner; how squarely before a front a corner has to lie to take its level
KEPT = [(46, -906, 61, -890),     # x0, z0, x1, z1: edges laid by hand (the terrace of the cathedral)
        (44, -846, 50, -842)]     # (the lane beside the houses under the landing of the stair 342145006, Rue Pierre-Viret)
SEEN_INTO = [((501.5, -648.6), (545.7, -621.4), (519.6, -579.1), (475.5, -606.3))]     # halls one sees into (the pool of Mon-Repos): the ground inside stays under the floor
# entrances set back behind the front of a model, where the survey has open ground under the floor above and reads it too high: the corners by hand
# (`hand` in path_levels.json) are the ground there, no cell gets heights of its own
SET_BACK = [((331.72, -566.7), (328.5, -567.5), (328.02, -565.55), (331.24, -564.76))]     # Rue Etraz 4, its step is at 503.57
TIGHT = 0.3           # m from a wall
CLOSE = 0.8           # m before a front its level goes before what the laser saw right at the corner
SLOT = 1.6            # m ... where the laser saw deeper down: a light trench along the house stays closed, one corner in it would be a hole
SMEAR = 0.8           # m beside a wall the survey is smeared
KERB = 0.35           # m a corner is raised over a way beside it at most
THROUGH = 2.5         # m a way runs on inside a house: a passage, no front
HIGH = 2.5            # m a deck is over the ground before a front that is a front all the same
PARTS = 0.35          # m between two levels round a corner that are two
SHOWS = 0.25          # m a hidden corner is off for a cell to get a height of its own
BEHIND = 0.15         # m behind the front: where the ground ends that would come out through a roof
UNDER = 3.0           # m a corner inside a house stays under its roof, where the ground outside is higher (the roof of the game may lie lower than the real one)
SMALL = 5.0           # m2: a smaller piece of a house has no front of its own (8 until w19: a house cut down to its walls fell below it in every second build, and the hill stood before its door)
CRUMB = 0.01          # m2: a piece of open ground smaller than this in a cell does not count
BASE = 30000          # cm, in the file


def blocks(polys):
    """The houses, those that touch as one. In a fixed order, each from a fixed corner on (w20): both hung on all the houses of the town, and with them where
    every metre along a front begins; one hut more at its edge moved 20 corners elsewhere, by up to 5 m."""
    g = shapely.union_all([p.buffer(TOUCH, join_style='mitre') for p in polys]).buffer(-TOUCH, join_style='mitre')
    return sorted((shapely.normalize(p) for p in getattr(g, 'geoms', [g]) if p.area > SMALL), key=lambda p: p.bounds)


def stations(rings):
    """Every metre along closed rings (house on the left): s, x, z, n out of the house, ring, metres it stands for; and per ring (points, s of each)"""
    rows, out = [], []
    for g in rings:
        P = np.asarray(g.coords)[:-1]
        if len(P) < 3:
            continue
        Q = np.vstack([P, P[:1]])
        L = np.hypot(*np.diff(Q, axis=0).T)
        s0 = np.r_[0.0, np.cumsum(L)]
        for k in np.flatnonzero(L >= 0.05):
            m = max(1, int(round(L[k])))
            q, t = (np.arange(m) + 0.5) / m, (Q[k + 1] - Q[k]) / L[k]
            rows.append(np.column_stack([s0[k] + q * L[k], Q[k] + (Q[k + 1] - Q[k]) * q[:, None], np.tile([t[1], -t[0], len(out), L[k] / m], (m, 1))]))
        out.append((P, s0))
    return np.concatenate(rows), out


def both(X, Z):
    """The ground and the surface of 2025. Where an area of laser25 was measured for a front (`front`) the surface has nothing to add: with a bush
    right before it the level behind the next wall, 2.5 m higher, was taken for the ground before house 169."""
    g, now = bare(X, Z), surface(X, Z)
    for a in json.load(open(laser25.FILE))['areas']:
        if a.get('front'):
            now = np.where((now > g) & shapely.contains_xy(shapely.Polygon(a['poly']), X, Z), g, now)
    return g, now


class Fronts:
    """Every metre along the fronts (f, see stations())."""
    def __init__(self, polys):
        self.blocks = blocks(polys)
        orient = shapely.geometry.polygon.orient
        self.f, _ = stations([q for h in self.blocks for p in getattr(h.simplify(0.1), 'geoms', [h.simplify(0.1)]) for q in (orient(p).exterior, *orient(p).interiors)])

    def survey(self, walls):
        """(level of the ground before each front, sure): sure where both surveys see it on one level. What lies across a wall is not before the front:
        the terrace 0.6 m behind a house at its foot came out through the tiles as a green tip (at the bastion of the cathedral)."""
        _, x, z, nx, nz, _, _ = self.f.T
        X, Z = x[:, None] + nx[:, None] * AT, z[:, None] + nz[:, None] * AT
        g, now = both(X, Z)
        far = wall_before(walls, x, z, nx, nz)[:, None] < AT
        g = np.where(far, np.nan, g)
        g0 = g
        with np.errstate(all='ignore'):
            g = np.where((np.abs(now - g) < SAME) | (now < g - 0.5), np.minimum(now, g), np.nan)
            n = np.isfinite(g).sum(1)
            sure = (n >= 2) & (np.nanmax(g, 1) - np.nanmin(g, 1) < STEP)
            first = np.nanmedian(np.where(np.abs(g - np.take_along_axis(g, np.argmax(np.isfinite(g), 1)[:, None], 1)) < SAME, g, np.nan)[:, :4], 1)
            blocked = (now > g0 + 0.5) | ~np.isfinite(now)          # a roof's edge, a tree: only the older survey says something there
            flat = np.isfinite(g0).all(1) & ~(now < g0 - 0.5).any(1)
            whole = flat & (np.ptp(g0, axis=1) < LEVEL)
            tail = flat & (np.ptp(g0[:, 2:], axis=1) < 0.6 * LEVEL) & blocked[:, :2].any(1)      # it banks up against a front where it sees no ground
            y = np.where(sure, (np.nanmedian(g, 1) + np.nanmedian(np.where(np.cumsum(np.isfinite(g), 1) <= 3, g, np.nan), 1)) / 2,
                         np.where(whole, np.median(g0, 1), np.where(tail, np.median(g0[:, 2:], 1), first)))
        return y, sure | whole | tail


def closed_to(F, polys, ways, bridges, stairs, y, sure):
    """Where no line may run: another house, a deck, a passage, the opening of a stair right before the front. A deck HIGH over the ground that both
    surveys see before the front (y, sure: see survey()) closes nothing: under a footbridge 10 m up two cones of rock stood before the windows."""
    _, x, z, nx, nz, _, _ = F.f.T
    at = shapely.points(x + nx, z + nz)
    no = np.zeros(len(x), bool)
    tree = STRtree(polys)
    no[tree.query(at, predicate='within')[0]] = True
    spans = [np.asarray([q[:3] for q in b['pts']], float) for b in bridges if len(b.get('pts') or []) > 1]
    decks = [LineString(p[:, :2]).buffer((b.get('width') or 6) / 2 + 1) for p, b in zip(spans, (b for b in bridges if len(b.get('pts') or []) > 1))]
    flights = [LineString(np.reshape(f['p'], (-1, 2))).buffer(f['w'] / 2 + 0.6, cap_style='flat') for f in stairs['flights']]
    i, k = STRtree(decks).query(at, predicate='within')
    over = np.array([level_over(spans[b], x[a] + nx[a], z[a] + nz[a]) for a, b in zip(i, k)])
    no[i[~(sure[i] & (over > y[i] + HIGH))]] = True
    no[STRtree(flights).query(at, predicate='within')[0]] = True
    no[STRtree(forecourts.rings()).query(at, predicate='within')[0]] = True        # (the survey shows the terrace the model draws there, not the ground under it)
    no[STRtree([shapely.Polygon(h).buffer(3) for h in SEEN_INTO]).query(at, predicate='within')[0]] = True
    lines = [LineString(np.reshape(w['pts'], (-1, 2))) for w in ways if len(w['pts']) > 3 and not w.get('area')]
    wide = [w.get('width') or 2 for w in ways if len(w['pts']) > 3 and not w.get('area')]
    b = STRtree([p.boundary for p in polys])
    own = STRtree(shapely.points(x, z))
    for i, k in b.query(lines, predicate='intersects').T:
        run = lines[i].intersection(polys[k])
        if run.length < THROUGH:
            continue
        for q in getattr(lines[i].intersection(polys[k].boundary), 'geoms', [lines[i].intersection(polys[k].boundary)]):
            no[own.query(q.centroid, predicate='dwithin', distance=wide[i] / 2 + 1.0)] = True
    return no


def level_over(pts, x, z):
    """The height of a deck (its axis x, z, y) at the point nearest to x, z"""
    line = LineString(pts[:, :2])
    return float(np.interp(line.project(shapely.Point(x, z)), np.r_[0.0, np.cumsum(np.hypot(*np.diff(pts[:, :2], axis=0).T))], pts[:, 2]))


def wall_before(walls, x, z, nx, nz):
    """How far before each front the first wall stands (m), inf where none does within 3 m"""
    ahead = shapely.linestrings(np.stack([np.column_stack([x + nx * 0.05, z + nz * 0.05]), np.column_stack([x + nx * 3, z + nz * 3])], 1))
    a, b = walls.query(ahead, predicate='intersects')
    d = np.full(len(x), np.inf)
    np.minimum.at(d, a, shapely.distance(shapely.points(x[a], z[a]), shapely.intersection(ahead[a], walls.geometries[b])))
    return d


def walls_of(meta):
    from refit import walls_in
    w = walls_in(meta) * meta['res'] + np.tile([meta['x0'], meta['z0']], 2)
    return STRtree(shapely.linestrings(w.reshape(-1, 2, 2)))


def corners(H, meta, F, y, no, held, ways, log=print):
    """The free corners of the grid in front of the houses on the surveyed ground."""
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    rows, cols = H.shape
    _, x, z, nx, nz, _, _ = F.f.T
    use = np.isfinite(y) & ~no
    tree = STRtree(shapely.points(x[use], z[use]))
    fx, fz, fnx, fnz, fy = x[use], z[use], nx[use], nz[use], y[use]
    near = np.zeros(H.shape, bool)
    i, j = np.floor((x - x0) / res).astype(int), np.floor((z - z0) / res).astype(int)
    for a in (-1, 0, 1, 2):
        for b in (-1, 0, 1, 2):
            ok = (i + a >= 0) & (i + a < cols) & (j + b >= 0) & (j + b < rows)
            near[j[ok] + b, i[ok] + a] = True
    j, i = np.nonzero(near & ~held & ~ways)
    P = np.column_stack([x0 + i * res, z0 + j * res]).astype(float)
    out = np.ones(len(P), bool)
    out[STRtree(F.blocks).query(shapely.points(P), predicate='intersects')[0]] = False       # (cells() has those; one 5 cm before a wall is free)
    j, i, P = j[out], i[out], P[out]
    # the survey at the corner itself, where both see the same ground all round it
    q = np.stack([(a, b) for a in (-0.5, 0, 0.5) for b in (-0.5, 0, 0.5)])
    X, Z = P[:, :1] + q[:, 0], P[:, 1:] + q[:, 1]
    g, now = both(X, Z)
    walls = walls_of(meta)
    with np.errstate(all='ignore'):
        g = np.where((np.abs(now - g) < SAME) | (now < g - 0.5), np.minimum(now, g), np.nan)
        b0 = bare(X, Z)
        to = np.where((np.isfinite(g).sum(1) >= SEEN) & (np.nanmax(g, 1) - np.nanmin(g, 1) < STEP), np.nanmedian(g, 1), np.nan)
        alone = np.where((np.ptp(b0, axis=1) < LEVEL) & ~(now < b0 - 0.5).any(1), np.median(b0, 1), np.nan)
        # where the laser of 2025 saw the ground right at the corner, that is its level: a front 2 m further may stand on another one
        q = np.array([(-0.25, -0.25), (0.25, -0.25), (-0.25, 0.25), (0.25, 0.25)])
        own = np.where(ground25.seen(P[:, :1] + q[:, 0], P[:, 1:] + q[:, 1]), bare(P[:, :1] + q[:, 0], P[:, 1:] + q[:, 1]), np.nan)
        own = np.where((np.isfinite(own).sum(1) >= 3) & (np.nanmax(own, 1) - np.nanmin(own, 1) < STEP), np.nanmedian(own, 1), np.nan)
    smeared = np.zeros(len(P), bool)
    smeared[walls.query(shapely.points(P), predicate='dwithin', distance=SMEAR)[0]] = True
    # ... else the level before the nearest front it stands in front of
    a, b = tree.query(shapely.points(P), predicate='dwithin', distance=REACH)
    d = P[a] - np.column_stack([fx[b], fz[b]])
    ahead = d[:, 0] * fnx[b] + d[:, 1] * fnz[b]
    r = np.hypot(*d.T)
    tight = np.zeros(len(P), bool)         # right at a wall the survey is a mix of both its sides: the level before that wall
    tight[STRtree(F.blocks).query(shapely.points(P), predicate='dwithin', distance=TIGHT)[0]] = True
    ok = (ahead > AHEAD * r) | (tight[a] & (ahead > 0) & (r < 0.8))
    a, b, r = a[ok], b[ok], r[ok]
    o = np.lexsort([fz[b], fx[b], np.round(r, 3), a])      # (equally near: always the same one)
    a, b = a[o], b[o]
    first = np.r_[True, a[1:] != a[:-1]] if len(a) else np.zeros(0, bool)
    a, b = a[first], b[first]
    free = np.ones(len(a), bool)
    free[walls.query(shapely.linestrings(np.stack([P[a], np.column_stack([fx[b] + fnx[b] * 0.1, fz[b] + fnz[b] * 0.1])], 1)), predicate='intersects')[0]] = False
    a, b = a[free], b[free]
    fill = np.full(len(P), np.nan)
    fill[a] = fy[b]
    to = np.where(np.isfinite(to) & ~(tight & np.isfinite(fill)), to, np.where(np.isfinite(fill), fill, alone))     # (under the eaves the older survey makes up its ground: the front's level first)
    gap = shapely.distance(shapely.points(P), np.array(F.blocks, object)[STRtree(F.blocks).nearest(shapely.points(P))])
    to = np.where(np.isfinite(own) & ~(np.isfinite(fill) & (gap < np.where(own < fill - STEP, SLOT, CLOSE))), own, to)
    # never far over a way beside it, unless a wall stands between
    cap = np.full(len(P), np.inf)
    for dj in (-1, 0, 1):
        for di in (-1, 0, 1):
            jj, ii = np.clip(j + dj, 0, rows - 1), np.clip(i + di, 0, cols - 1)
            w = ways[jj, ii]
            if w.any():
                cut = np.zeros(int(w.sum()), bool)
                cut[walls.query(shapely.linestrings(np.stack([P[w], np.column_stack([x0 + ii[w] * res, z0 + jj[w] * res])], 1)), predicate='intersects')[0]] = True
                k = np.flatnonzero(w)[~cut]
                cap[k] = np.minimum(cap[k], H[jj[k], ii[k]] + KERB)
    was = H[j, i]
    want = to
    to = np.where(to > was, np.minimum(to, np.maximum(cap, was)), to)
    go = np.isfinite(to) & (np.abs(to - was) > OFF) & ~smeared & (was > meta['lakeLevel'] + 0.6) & (to > meta['lakeLevel'] + 0.6)
    global WHY      # (for a look at single corners)
    WHY = (j, i, np.where(smeared, 1, np.where(~np.isfinite(to), 2, np.where(np.abs(to - was) <= OFF, 3, 4))), np.where(want > to + 0.2, 1, 0))
    H = H.copy()
    H[j[go], i[go]] = to[go]
    d = (to - was)[go]
    log(f'fronts: {int(go.sum())} free corners before houses on the surveyed ground ({int((d < 0).sum())} lowered, {int((d > 0).sum())} raised), mean {np.abs(d).mean() if go.any() else 0:.2f} m')
    return H


def as_drawn(H, meta, F, y, no, walls):
    """y, and before a front where nobody saw the ground (an awning, a tree, a car) the level it has in the game now: the nearest free corner before it.
    Without it a hidden corner knows only its other fronts, and a garden behind the house comes out before the door as a spike."""
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    k = np.flatnonzero(~np.isfinite(y) & ~no)
    _, x, z, nx, nz, _, _ = F.f[k].T
    i, j = np.floor((x - x0) / res).astype(int), np.floor((z - z0) / res).astype(int)
    best, at = np.full(len(k), np.inf), np.full(len(k), np.nan)
    tree = STRtree(F.blocks)
    for b in (-1, 0, 1, 2):
        for a in (-1, 0, 1, 2):
            jj, ii = np.clip(j + b, 0, H.shape[0] - 1), np.clip(i + a, 0, H.shape[1] - 1)
            dx, dz = x0 + ii * res - x, z0 + jj * res - z
            r = np.hypot(dx, dz)
            free = np.ones(len(k), bool)
            free[tree.query(shapely.points(x + dx, z + dz), predicate='intersects')[0]] = False
            free[walls.query(shapely.linestrings(np.stack([np.column_stack([x + nx * 0.05, z + nz * 0.05]), np.column_stack([x + dx, z + dz])], 1)), predicate='intersects')[0]] = False
            ok = free & (dx * nx + dz * nz > 0.3 * r) & (r < best) & (r < REACH)
            best[ok], at[ok] = r[ok], H[jj, ii][ok]
    y = y.copy()
    y[k] = at
    return y


def levels(v, y, w):
    """Stations (y, weight w) sorted into the levels round each corner v: (level's number of each station, corner of each level, its height, its weight)"""
    o = np.lexsort([y, v])
    new = np.r_[True, (np.diff(v[o]) != 0) | (np.diff(y[o]) > PARTS)]
    g = np.cumsum(new) - 1
    n = g[-1] + 1
    own = np.empty(len(v), int)
    own[o] = g
    weight = np.bincount(own, w, n)
    return own, v[o][new], np.bincount(own, w * y, n) / weight, weight


def cells(H, meta, F, y, no, held, ways, log=print):
    """H with the hidden corners on the level before their fronts, and [(cell, line or None, [4 heights or nan] per side)]: see above"""
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    rows, cols = H.shape
    _, x, z, nx, nz, _, _ = F.f.T
    use = np.isfinite(y) & ~no
    # the open ground of every cell a front runs through, in pieces
    px, pz = (np.concatenate([a[use] + n[use] * o + t[use] * q for o in (0.02, 0.35, 0.8) for q in (-0.35, 0, 0.35)]) for a, n, t in ((x, nx, -nz), (z, nz, nx)))
    py, po = np.tile(y[use], 9), np.repeat([0.02, 0.35, 0.8], 3 * int(use.sum()))
    i, j = np.floor((px - x0) / res).astype(int), np.floor((pz - z0) / res).astype(int)
    ok = (i >= 1) & (j >= 1) & (i < cols - 2) & (j < rows - 2)
    px, pz, py, po, c = px[ok], pz[ok], py[ok], po[ok], (j * cols + i)[ok]
    K = np.unique(c)
    kx, kz = x0 + (K % cols) * res, z0 + (K // cols) * res
    box = shapely.box(kx, kz, kx + res, kz + res)
    a, b = STRtree(F.blocks).query(box, predicate='intersects')
    clip = shapely.intersection(np.array(F.blocks, object)[b], box[a])
    o = np.argsort(a, kind='stable')
    house = np.full(len(K), shapely.Polygon(), object)
    u, first = np.unique(a[o], return_index=True)
    house[u] = [shapely.union_all(q) if len(q) > 1 else q[0] for q in np.split(clip[o], first[1:])]
    part, cell = shapely.get_parts(shapely.difference(box, house), return_index=True)
    big = shapely.area(part) > CRUMB
    part, cell = part[big], cell[big]
    # every look before a front belongs to one of them
    q, p = STRtree(part).query(shapely.points(px, pz), predicate='intersects')
    q, p = q[cell[p] == np.searchsorted(K, c[q])], p[cell[p] == np.searchsorted(K, c[q])]
    _, one = np.unique(q, return_index=True)
    q, p = q[one], p[one]
    # the levels round each corner; which of them a piece of ground is on, and its own height for each corner of its cell
    P4 = np.repeat(p, 4)
    dv = np.tile([0, 1, cols, cols + 1], len(q))
    v = np.repeat(c[q], 4) + dv
    d2 = (np.repeat(px[q], 4) - x0 - (v % cols) * res) ** 2 + (np.repeat(pz[q], 4) - z0 - (v // cols) * res) ** 2 + 0.05
    w = 1 / d2 / (1 + np.repeat(po[q], 4))
    lev, lv, ly, lw = levels(v, np.repeat(py[q], 4), w)
    key = P4 * 4 + np.tile(np.arange(4), len(q))
    o = np.lexsort([-w, key])
    ku, at = np.unique(key[o], return_index=True)
    mine = np.full((len(part), 4), -1)
    mine.ravel()[ku] = lev[o][at]
    want = np.where(mine >= 0, ly[mine], np.nan)
    V = K[cell][:, None] + np.array([0, 1, cols, cols + 1])
    vx, vz = x0 + (V % cols) * res, z0 + (V // cols) * res
    hidden = np.zeros(H.size, bool)
    cand = np.unique(V)
    hit = STRtree(F.blocks).query(shapely.points(x0 + (cand % cols) * res, z0 + (cand // cols) * res), predicate='intersects')[0]
    hidden[cand[hit]] = True
    open_ = shapely.intersects(part[:, None], shapely.points(vx, vz)) & ~hidden[V]       # the corner lies in this very piece: it keeps its height (on the wall itself it has none)
    want[open_] = np.nan
    # the grid itself: a hidden corner takes the level most of its fronts are on, but stays under the roof
    free = hidden & ~held.ravel() & ~ways.ravel()
    # a cell without heights of its own beside it (a wall runs through, a passage): the corner has to serve that one
    alone = np.unique((np.floor((z[~use] - z0) / res) * cols + np.floor((x[~use] - x0) / res)).astype(int))
    alone = np.r_[alone, K[np.unique(walls_of(meta).query(box, predicate='intersects')[0])]]
    fixed = np.zeros(H.size, bool)
    for q in (0, 1, cols, cols + 1):
        fixed[np.clip(alone + q, 0, H.size - 1)] = True
    o = np.lexsort([-lw, lv])
    u, at = np.unique(lv[o], return_index=True)
    f = free[u]
    H = H.copy()
    was = H.ravel()[u[f]]
    to = ly[o][at][f]
    roof = under_roofs.roof(x0 + (u[f] % cols) * res, z0 + (u[f] // cols) * res)
    deep = (to > roof - 0.3) & ~fixed[u[f]]       # (the ground behind a house that is lower than it)
    to = np.where(deep, np.minimum(to, roof - UNDER), to)
    shore = meta['lakeLevel'] + 0.6
    H.ravel()[u[f]] = np.where((was > shore), np.maximum(to, shore + 0.1), was)
    n = int((np.abs(H.ravel()[u[f]] - was) > 0.05).sum())
    # the cells where that does not do
    G = H.ravel()[V]
    with np.errstate(invalid='ignore'):
        bad = np.abs(want - G) > SHOWS
    out, roofs = [], 0
    order = np.argsort(cell, kind='stable')
    lo = np.flatnonzero(np.r_[True, np.diff(cell[order]) != 0])
    for t in np.split(order, lo[1:]):
        if not bad[t].any():
            continue
        k = int(K[cell[t[0]]])
        t = t[np.isfinite(want[t]).any(1) | open_[t].any(1)]
        full = np.where(np.isfinite(want[t]), want[t], np.where(open_[t], G[t], np.nan))        # what each piece asks of the four corners
        if len(t) > 1:
            size = shapely.area(part[t])
            m = int(np.argmax(size))
            apart = np.nanmax(np.abs(full - full[m]), 1, initial=0)
            other = np.flatnonzero(apart > SHOWS)
            if len(other):
                e = other[np.argmax(size[other])]
                cut = between(part[t[m]], part[t[e]], x0 + (k % cols) * res, z0 + (k // cols) * res, res)
                if cut is not None:
                    two = [t[m], t[e]]
                    for a, b in (two, two[::-1]):       # the higher one ends at its front, where it would come out through the roof
                        c = under_roof(part[a], house[cell[a]], np.where(np.isfinite(want[a]), want[a], G[a]), x0 + (k % cols) * res, z0 + (k // cols) * res, res)
                        if c is not None and ((np.asarray(part[b].exterior.coords) - (x0 + (k % cols) * res, z0 + (k // cols) * res)) / res @ c[:2] + c[2] < 0).all():
                            cut, two = c, [a, b]
                            break
                    out.append((k, cut, [want[q].copy() for q in two]))
                    continue
                t = t[[m]]
            else:
                t = t[[m]] if bad[t[m]].any() else t[bad[t].any(1)][:1]
        if bad[t[0]].any():
            e, low = t[0], G[t[0]][hidden[V[t[0]]]]
            cut = under_roof(part[e], house[cell[e]], np.where(np.isfinite(want[e]), want[e], G[e]), x0 + (k % cols) * res, z0 + (k // cols) * res, res) if len(low) else None
            out.append((k, cut, [want[e].copy()] if cut is None else [want[e].copy(), np.full(4, low.min())]))
            roofs += cut is not None
    for e, (k, cut, sides) in enumerate(out):         # heights that are the same to the millimetre: else there is a slit
        g = H.ravel()[[k, k + 1, k + cols, k + cols + 1]]
        for h in sides:
            h[np.abs(h - g) < 0.05] = np.nan
        if len(sides) > 1:
            same = np.abs(sides[1] - sides[0]) < 0.05
            sides[1][same] = sides[0][same]
            a, b = (np.where(np.isfinite(h), h, g) for h in sides)
            if np.abs(a - b).max() < 0.05:
                out[e] = (k, None, sides[:1])
    out = [c for c in out if any(np.isfinite(h).any() for h in c[2])]
    log(f'fronts: {n} corners inside houses on the level before their front; {len(out)} cells with heights of their own, {sum(l is not None for _, l, _ in out) - roofs} of them parted by a house, {roofs} end at the front under a low roof')
    return H, out


def under_roof(a, house, h, x, z, res):
    """The line BEHIND the front of open ground `a`, as between(), where the ground with corner heights h would come out through the roof; else None"""
    o = (np.arange(10) + 0.5) / 10
    fx, fz = (v.ravel() for v in np.meshgrid(o, o))
    q = shapely.contains_xy(house, x + fx * res, z + fz * res)
    fx, fz = fx[q], fz[q]
    y = np.where(fx + fz <= 1, h[0] + (h[1] - h[0]) * fx + (h[2] - h[0]) * fz, h[3] + (h[2] - h[3]) * (1 - fx) + (h[1] - h[3]) * (1 - fz))
    P = np.column_stack([fx, fz])[y > under_roofs.roof(x + fx * res, z + fz * res) - 0.3]
    if not len(P):
        return None
    A, best = (np.asarray(a.exterior.coords) - (x, z)) / res, None
    for r in np.radians(np.arange(0, 360, 7.5)):            # all of the open ground on its own side, as much of the rest as possible not
        n = np.array([np.cos(r), np.sin(r)])
        c = BEHIND / res - (A @ n).min()
        away = int((P @ n + c < 0).sum())
        if best is None or away > best[0]:
            best = (away, n, c)
    return (float(best[1][0]), float(best[1][1]), float(best[2])) if best[0] else None


def between(a, b, x, z, res):
    """(a, b, c): the line through the middle of the house between two pieces of open ground, a·fx + b·fz + c > 0 on the side of the first; None: they touch"""
    p, q = np.asarray(shapely.shortest_line(a, b).coords)
    d = p - q
    if np.hypot(*d) < 0.05:
        return None
    ca, cb = np.asarray(a.centroid.coords)[0], np.asarray(b.centroid.coords)[0]
    best, m = None, (p + q) / 2
    for r in np.radians(np.arange(0, 180, 7.5)):          # the direction that leaves both most on their own side
        n = np.array([np.cos(r), np.sin(r)])
        n = n if n @ (ca - cb) > 0 else -n
        A, B = (np.asarray(g.exterior.coords) - m for g in (a, b))
        wrong = max(0, -(A @ n).min()) + max(0, (B @ n).max())
        if best is None or wrong < best[0]:
            best = (wrong, n)
    n = best[1]
    return float(n[0]), float(n[1]), float(((x - m[0]) * n[0] + (z - m[1]) * n[1]) / res)


def write(found, path=OUT):
    """fronts.json.gz: one flat list of numbers, see src/world/walls/fronts.js"""
    d, k0, y0 = [], 0, BASE
    for k, cut, sides in sorted(found, key=lambda c: c[0]):
        flags = sum(1 << (4 * s + c) for s, h in enumerate(sides) for c in range(4) if np.isfinite(h[c])) + (256 if cut else 0)
        d += [k - k0, flags]
        k0 = k
        if cut:
            d += [round(v * 500) for v in cut]
        for h in sides:
            for v in h[np.isfinite(h)]:
                v = int(round(v * 100))
                d.append(v - y0)
                y0 = v
    path.write_bytes(gzip.compress(json.dumps({'version': 1, 'source': 'swissALTI3D, swissSURFACE3D, swissBUILDINGS3D (c) swisstopo', 'base': BASE, 'cells': d}, separators=(',', ':')).encode(), 9, mtime=0))


def read(name):
    b = (ROOT / 'public/data' / name).read_bytes()
    return json.loads(gzip.decompress(b) if name.endswith('.gz') else b)


def lay(H, meta, held, ways, footprints, log=print, out=OUT):
    polys = [g for p in footprints for g in getattr(p[0], 'geoms', [p[0]]) if g.area > SMALL]
    F = Fronts(polys)
    walls = walls_of(meta)
    y, sure = F.survey(walls)
    roads = [w for w in read('roads/roads.json')['ways'] if not w['tunnel'] and not w['bridge']]
    no = closed_to(F, polys, roads, read('roads/bridges.json')['decks'], read('stairs/stairs.json'), y, sure)
    held = held.copy()
    for x0, z0, x1, z1 in KEPT:
        held[int((z0 - meta['z0']) / meta['res']):int((z1 - meta['z0']) / meta['res']) + 1, int((x0 - meta['x0']) / meta['res']):int((x1 - meta['x0']) / meta['res']) + 1] = True
    X, Z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(H.shape[1]), meta['z0'] + meta['res'] * np.arange(H.shape[0]))
    held |= shapely.contains_xy(shapely.union_all(forecourts.rings()), X, Z)
    H = corners(H, meta, F, y, no, held, ways, log)
    H, y = mounds.lay(H, meta, F, y, no, held, ways, walls, log)
    H, found = cells(H, meta, F, as_drawn(H, meta, F, y, no, walls), no, held, ways, log)
    back, n = shapely.union_all([shapely.Polygon(p) for p in SET_BACK]), H.shape[1]
    found = [f for f in found if not back.intersects(shapely.box(X[0, f[0] % n], Z[f[0] // n, 0], X[0, f[0] % n] + meta['res'], Z[f[0] // n, 0] + meta['res']))]
    write(found, out)
    log(f'fronts: {out.name}, {out.stat().st_size} B')
    return H
