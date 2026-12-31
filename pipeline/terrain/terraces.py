"""Level ground reaches the face of its wall (w19, report 55), called near the end of condition_corridors.py.

The half-metre survey is rounded at an edge: right beside a wall it lies between both levels. A vertex of the 2 m grid less than two metres
behind the face took such a height, and a trough ran along the parapet behind a level terrace (Place du Chateau: 2.3 m deep, black, with a
tooth of ground at every other vertex). In front of a wall the same made a heap at its foot.

A vertex within REACH of a wall whose ground further away from the wall is level (at both distances BEYOND from the vertex the same within
EVEN) and on the wall's own level (within OWN) gets that ground's height, where it differs by more than LEAST, but not where a stair, a ramp
or a bank runs along the wall: there the ground beyond is not level. Vertices in `keep` (ways, houses, water, what a stage set) stay.

A wall whose levels were set by hand on the laser points (`l` in walls.json) says itself how high the ground beside it is, where the survey
is smeared or older than the wall and the ground beyond climbs on (given(): behind the wall ouest777, beside the rails, it lay 2 m deep behind its top)."""
import gzip
import json
import os

import numpy as np
import shapely
from scipy import ndimage

import laser25
from surface import bare

REACH, OFF, BEYOND, EVEN, OWN, LEAST = 3.0, 0.15, (2.2, 3.8), 0.25, 0.7, 0.3
COPING, PARAPET, FOOT = 0.15, 1.0, 0.4            # m the top of a wall stands over the ground behind it, with a parapet; its base under the ground
NEAR, CLOSE, SMEARED, WAY = 2.3, 0.55, 0.15, 1.5   # given(): m from the face; closer to it a vertex may stand on either side; share of the wall's height it is off
THROUGH, LOST = 5.0, 1.0                                       # across(): m from the face, m off the survey
FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'data', 'walls', 'walls.json.gz')


def floors(H, meta, house, walls):
    """Ground that lies less than 0.6 m over the floor of an open tunnel (a passage that runs on level under shops) comes down to it: it showed
    through the paving. Higher ground is the hill above the tunnel."""
    r, n = meta['res'], 0
    for w in walls:
        if w['k'] != 'barrel':
            continue
        P, half = np.asarray(w['p'], float).reshape(-1, 4), w['open'][0] / 2 + 1.5
        for (ax, az, ay, _), (bx, bz, by, _) in zip(P, P[1:]):
            L = max(np.hypot(bx - ax, bz - az), 1e-6)
            i, j = (np.arange(max(0, int(np.ceil((min(a, b) - half - o) / r))), min(m - 1, int((max(a, b) + half - o) / r)) + 1)
                    for a, b, o, m in ((ax, bx, meta['x0'], H.shape[1]), (az, bz, meta['z0'], H.shape[0])))
            jj, ii = np.meshgrid(j, i, indexing='ij')
            x, z = meta['x0'] + ii * r - ax, meta['z0'] + jj * r - az
            t, d = (x * (bx - ax) + z * (bz - az)) / L ** 2, np.abs(x * (bz - az) - z * (bx - ax)) / L
            y = ay + np.clip(t, 0, 1) * (by - ay)
            on = (t >= 0) & (t <= 1) & (d < half) & (H[jj, ii] > y) & (H[jj, ii] < y + 0.6) & ~house[jj, ii]
            H[jj[on], ii[on]] = y[on]
            n += int(on.sum())
    print(f'tunnels: {n} vertices down to their floor')
    return H


def given(H, meta, keep, walls, ways=None):
    """The vertices nearest to a wall with given levels, up to NEAR from its face, take them: behind it none lies lower than its top's ground,
    in front none higher than its foot. Ground that climbs on behind it or falls away before it stays. A way's vertex (`ways`) moves only if it
    lies on the wrong side's level: off by more than half the wall."""
    r, x0, z0 = meta['res'], meta['x0'], meta['z0']
    best, to = np.full(H.shape, np.inf), np.full(H.shape, np.nan)
    side_, high = np.zeros(H.shape), np.zeros(H.shape)
    for w in walls:
        if w['k'] == 'barrel' or w.get('nt'):
            continue
        P = np.asarray(w['p'], float).reshape(-1, 4)
        for k, ((ax, az, ab, at_), (bx, bz, bb, bt)) in enumerate(zip(P, P[1:])):
            L = np.hypot(bx - ax, bz - az)
            if L < 1e-6:
                continue
            i = np.arange(max(0, int(np.ceil((min(ax, bx) - NEAR - x0) / r))), min(H.shape[1] - 1, int((max(ax, bx) + NEAR - x0) / r)) + 1)
            j = np.arange(max(0, int(np.ceil((min(az, bz) - NEAR - z0) / r))), min(H.shape[0] - 1, int((max(az, bz) + NEAR - z0) / r)) + 1)
            if not len(i) or not len(j):
                continue
            jj, ii = (v.ravel() for v in np.meshgrid(j, i, indexing='ij'))
            x, z = x0 + ii * r - ax, z0 + jj * r - az
            t = (x * (bx - ax) + z * (bz - az)) / L ** 2
            d = (z * (bx - ax) - x * (bz - az)) / L * w['s']          # + before the wall
            c = np.clip(t, 0, 1)
            far = np.hypot(x - c * (bx - ax), z - c * (bz - az))
            on = (far <= NEAR) & (far < best[jj, ii])
            jj, ii, t, d, c, far = (v[on] for v in (jj, ii, t, d, c, far))
            best[jj, ii] = far
            beyond = (k == 0) & (t < -0.02) | (k == len(P) - 2) & (t > 1.02)      # past its ends the ground is free
            top, foot = at_ + c * (bt - at_) - (PARAPET if w['k'] == 'drop' else COPING), ab + c * (bb - ab) + FOOT
            to[jj, ii] = np.where(beyond | (np.abs(d) < np.maximum(CLOSE, 0.7 * far)) | (not w.get('l')), np.nan, np.where(d < 0, top, foot))
            side_[jj, ii], high[jj, ii] = np.sign(d), top - foot
    with np.errstate(invalid='ignore'):
        off = (H - to) * side_                                             # + too high before the wall, too low behind it
        go = np.isfinite(to) & ~keep & (off > np.maximum(SMEARED * high, LEAST))
        if ways is not None:
            go &= ~ways | (off > np.maximum(0.5 * high, WAY))
    # (a wall may end higher than the ground behind it, or its foot lie under the ramp before it: where the laser of 2025 has measured the ground itself, it stays)
    j, i = np.nonzero(go)
    x, z = x0 + i * r, z0 + j * r
    go[j, i] = ~(laser25.inside(x, z) & (np.abs(bare(x, z) - H[j, i]) < OWN))
    print(f'terraces: {int(go.sum())} vertices beside walls set by hand on their levels, up to {np.abs(H - to)[go].max(initial=0):.1f} m')
    return np.where(go, to, H)


def across(H, survey, meta, keep, walls):
    """Beside a wall with given levels, up to THROUGH from its face, a vertex the survey has on the level of its own side (within OWN), but which lies over LOST off that now,
    goes back to the survey: the band of a street reaches 5 m to either side, through the wall, and pulled the ground behind it down (or the ground before it up), a pit at
    every other vertex. Of 273 such vertices in the west 10 were within 0.5 m of the laser of 2025, 237 are with the survey's height.
    Where the edge of a street (a `drop`) stands between the wall and the vertex, the vertex is the street's own: behind the north abutment of the Pont Bessieres two fell 9 m,
    to the level of the terrace on its other side."""
    r, x0, z0 = meta['res'], meta['x0'], meta['z0']
    best, own = np.full(H.shape, np.inf), np.full(H.shape, np.nan)
    fx, fz = np.zeros(H.shape), np.zeros(H.shape)                       # the place of the wall nearest to the vertex
    for w in walls:
        if w['k'] == 'barrel' or w.get('nt') or not w.get('l'):
            continue
        P = np.asarray(w['p'], float).reshape(-1, 4)
        for k, ((ax, az, ab, at_), (bx, bz, bb, bt)) in enumerate(zip(P, P[1:])):
            L = np.hypot(bx - ax, bz - az)
            if L < 1e-6:
                continue
            i, j = (np.arange(max(0, int(np.ceil((min(a, b) - THROUGH - o) / r))), min(m - 1, int((max(a, b) + THROUGH - o) / r)) + 1)
                    for a, b, o, m in ((ax, bx, x0, H.shape[1]), (az, bz, z0, H.shape[0])))
            jj, ii = (v.ravel() for v in np.meshgrid(j, i, indexing='ij'))
            x, z = x0 + ii * r - ax, z0 + jj * r - az
            t, d = (x * (bx - ax) + z * (bz - az)) / L ** 2, (z * (bx - ax) - x * (bz - az)) / L * w['s']      # d: + before the wall
            c = np.clip(t, 0, 1)
            far = np.hypot(x - c * (bx - ax), z - c * (bz - az))
            on = (far <= THROUGH) & (far < best[jj, ii])
            jj, ii, t, d, c, far = (v[on] for v in (jj, ii, t, d, c, far))
            best[jj, ii], fx[jj, ii], fz[jj, ii] = far, ax + c * (bx - ax), az + c * (bz - az)
            past = (k == 0) & (t < -0.02) | (k == len(P) - 2) & (t > 1.02)
            lv = np.where(d < 0, at_ + c * (bt - at_) - (PARAPET if w['k'] == 'drop' else COPING), ab + c * (bb - ab) + FOOT)
            own[jj, ii] = np.where(past | (np.abs(d) < 0.7 * far), np.nan, lv)
    with np.errstate(invalid='ignore'):
        go = (np.abs(H - survey) > LOST) & (np.abs(survey - own) < OWN) & ~keep
    edges = shapely.STRtree([shapely.LineString(np.asarray(w['p'], float).reshape(-1, 4)[:, :2]) for w in walls if w['k'] == 'drop' and len(w['p']) > 4])
    for j, i in np.argwhere(go):
        x, z, f = x0 + i * r, z0 + j * r, max(0., 1 - 0.3 / max(best[j, i], 1e-6))
        go[j, i] = not len(edges.query(shapely.LineString([(x, z), (x + (fx[j, i] - x) * f, z + (fz[j, i] - z) * f)]), predicate='intersects'))
    print(f'terraces: {int(go.sum())} vertices a street across the wall had moved are back on the survey')
    return np.where(go, survey, H)


def level(H, meta, keep, house, walls=None, ways=None, survey=None):
    """H with those vertices moved; house: vertices whose height says nothing (buildings, water); ways: vertices that carry one."""
    walls = walls if walls is not None else json.loads(gzip.open(FILE).read())['walls'] if os.path.exists(FILE) else []
    if survey is not None:
        H = across(H, survey, meta, keep, walls)
    hard, keep = keep, keep if ways is None else keep | ways
    r, x0, z0 = meta['res'], meta['x0'], meta['z0']
    known = np.where(house, np.nan, H)
    at = lambda x, z: ndimage.map_coordinates(known, [(z - z0) / r, (x - x0) / r], order=1, mode='nearest')
    out, best, n = H.copy(), np.full(H.shape, np.inf), [0, 0]
    for w in walls:
        if w['k'] in ('portal', 'barrel') or w.get('nt') or w.get('u'):
            continue
        P = np.asarray(w['p'], float).reshape(-1, 4)
        for (ax, az, ab, at_), (bx, bz, bb, bt) in zip(P, P[1:]):
            L = np.hypot(bx - ax, bz - az)
            if L < 1e-6:
                continue
            ux, uz = (bx - ax) / L, (bz - az) / L
            nx, nz = -uz * w['s'], ux * w['s']                         # towards the low side
            i = np.arange(max(0, int(np.ceil((min(ax, bx) - REACH - x0) / r))), min(H.shape[1] - 1, int((max(ax, bx) + REACH - x0) / r)) + 1)
            j = np.arange(max(0, int(np.ceil((min(az, bz) - REACH - z0) / r))), min(H.shape[0] - 1, int((max(az, bz) + REACH - z0) / r)) + 1)
            if not len(i) or not len(j):
                continue
            jj, ii = (v.ravel() for v in np.meshgrid(j, i, indexing='ij'))
            x, z = x0 + ii * r, z0 + jj * r
            t, d = ((x - ax) * ux + (z - az) * uz) / L, (x - ax) * nx + (z - az) * nz
            on = (t >= -0.02) & (t <= 1.02) & (np.abs(d) <= REACH) & (np.abs(d) > OFF) & ~keep[jj, ii] & (np.abs(d) < best[jj, ii])
            jj, ii, x, z, t, d = (v[on] for v in (jj, ii, x, z, t, d))
            if not len(x):
                continue
            side = np.sign(d)                                          # 1: before the wall, -1: behind it
            own = np.where(side < 0, at_ + t * (bt - at_) - (PARAPET if w['k'] == 'drop' else COPING), ab + t * (bb - ab) + FOOT)
            a, b = (at(x + side * nx * q, z + side * nz * q) for q in BEYOND)
            h = H[jj, ii]
            with np.errstate(invalid='ignore'):
                go = (np.abs(a - b) < EVEN) & (np.abs(a - own) < OWN) & ((h - a) * side > LEAST)
            out[jj[go], ii[go]] = a[go]
            best[jj[go], ii[go]] = np.abs(d[go])
            for k, s in enumerate((-1, 1)):
                n[k] += int((go & (side == s)).sum())
    m = np.abs(out - H)
    print(f'terraces: {int((m > 0).sum())} vertices beside walls on the level of the ground beyond them, up to {m.max():.1f} m (behind {n[0]}, before {n[1]})')
    return floors(given(out, meta, hard, walls, ways), meta, house, walls)
