"""Single corners of the ground beside walls keep the level the laser of 2025 has there (w20).

    .venv/bin/python -W ignore pipeline/terrain/beside_walls.py <folder with pts.npy, cls.npy>      # measures on finished ground -> beside_walls.json (half a minute)

The 2 m grid stands on both levels of a wall, and every step of the bake that moves corners (ways, stairs, fronts, joints) left some of them on the wrong one: a dent
in the lawn behind a wall, a heap on the pavement before it, 0.6 to 8 m. `beside_walls.json` holds those corners: x, z, height. condition_corridors.py lays them after
the corners beside paths; `kept` in meta.json names them to the game, which leaves them where they are when it settles the ground along the walls (walls/cut.js).

A corner is taken where it lies more than OFF from the laser's ground points on its own side of all walls, while most corners round it on that side lie on theirs: one
wrong corner among right ones is a slip, a whole patch is somebody's decision (a shaft closed, a pit of a building site left out). It must lie nearer to them afterwards: a bed
or a step smaller than the grid would only be a spike in it. It must be clear which level it belongs to, and it stays as it is where the ground was laid by hand (survey_fixes, shafts, laser25, forecourts, path_levels), at stairs, wells, tunnel mouths, decks and houses.
Then every way is ridden on the new ground (path_levels.proven): corners beside a place that got worse are left out."""
import gzip
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'data')
FILE = os.path.join(HERE, 'beside_walls.json')
OFF, SAME, SPREAD, ROUND = 0.6, 0.35, 0.45, 0.55      # m: off the laser; on it; between the laser's points round a corner; how far round it they lie
RIGHT = 0.6                                           # share of the corners round it that lie on the laser
CLEAR = 0.35                                          # m from a wall: closer, its face as drawn may stand on the other side of the corner
EDGE = 10.0                                           # m from the edge of the map: the ground beyond it carries on from the last corners


def entries(meta):
    """Rows, columns and heights of the corners."""
    q = np.array(json.load(open(FILE))['corners'] if os.path.exists(FILE) else [], float).reshape(-1, 3)
    return np.round((q[:, 1] - meta['z0']) / meta['res']).astype(int), np.round((q[:, 0] - meta['x0']) / meta['res']).astype(int), q[:, 2]


def lay(H, meta, log=print):
    j, i, y = entries(meta)
    H = H.copy()
    log(f'beside walls: {int((np.abs(H[j, i] - y) > .05).sum())} of {len(y)} corners on the level of the laser')
    H[j, i] = y
    return H


def measured(meta, shape):
    """Mask of those corners: no later step moves them."""
    m = np.zeros(shape, bool)
    m[entries(meta)[:2]] = True
    return m


def kept(meta):
    """Their places in the grid (row * columns + column) as the game reads them: each as the step from the one before."""
    j, i, _ = entries(meta)
    return steps_of(j * meta['cols'] + i)


def steps_of(k):
    return [int(v) for v in np.diff(np.sort(np.asarray(k, int)), prepend=0)]


def by_hand(meta):
    """Mask: where the ground was decided by hand, and 2 m round it."""
    from scipy import ndimage
    import forecourts
    import laser25
    import path_levels
    import shafts
    import survey_fixes
    from condition_corridors import ORIG
    quiet = lambda *_, **__: None
    H = meta['offset'] + np.fromfile(ORIG, '<u2').reshape(meta['rows'], meta['cols']).astype(float) * meta['scale']
    import ground25
    G = ground25.lay(H, meta)
    m = np.abs(shafts.lay(laser25.lay(G, meta), meta) - G) > .1
    m |= np.abs(survey_fixes.apply(H, meta, log=quiet) - shafts.lay(laser25.lay(G, meta), meta)) > .1
    live = meta['offset'] + np.fromfile(os.path.join(OUT, 'terrain', 'height.bin'), '<u2').reshape(H.shape).astype(float) * meta['scale']
    m |= np.abs(forecourts.lay(live + 5, meta, log=quiet) - live - 5) > .1      # (it only lowers)
    return ndimage.binary_dilation(m, np.ones((3, 3))) | path_levels.measured(meta, H.shape)


def clear(pts, shapes):
    """Which of the points lie in none of the shapes?"""
    import shapely
    ok = np.ones(len(pts), bool)
    if shapes:
        ok[shapely.STRtree(shapes).query(pts, predicate='within')[0]] = False
    return ok


def measure(folder):
    import shapely
    from scipy.spatial import cKDTree
    import path_levels
    from ground25 import HANGING, SITES
    meta = json.load(open(os.path.join(OUT, 'terrain', 'meta.json')))
    x0, z0, r, cols, rows = (meta[k] for k in ('x0', 'z0', 'res', 'cols', 'rows'))
    load = lambda *p: json.loads((gzip.open if p[-1].endswith('.gz') else open)(os.path.join(OUT, *p)).read())
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, 'c.f32')
        subprocess.run(['node', os.path.join(HERE, 'beside_walls.mjs'), f], check=True)
        R = np.fromfile(f, '<f4').reshape(-1, 6).astype(float)
    xz, y, side, foot, top = R[:, :2], R[:, 2], R[:, 3], R[:, 4], R[:, 5]
    P, C = np.load(os.path.join(folder, 'pts.npy'), mmap_mode='r'), np.asarray(np.load(os.path.join(folder, 'cls.npy'), mmap_mode='r'))
    g, deck = np.asarray(P[C == 2], float), np.asarray(P[C == 17], float)
    T = cKDTree(g[:, :2])
    walls = [w for w in load('walls', 'walls.json.gz')['walls'] if len(w['p']) > 7]
    face = [shapely.LineString(np.reshape(w['p'], (-1, 4))[k:k + 2, :2]) for w in walls if w['k'] not in ('portal', 'barrel') for k in range(len(w['p']) // 4 - 1)]
    tree = shapely.STRtree(face)

    # what the laser has at each corner, by the points on its own side of all walls
    L = np.full(len(R), np.nan)
    for n, near in enumerate(T.query_ball_point(xz, ROUND, workers=-1)):
        if len(near) < 4:
            continue
        q = g[near]
        if np.ptp(q[:, 2]) > SPREAD:
            p = shapely.points(xz[n])
            w = [face[k] for k in tree.query(p.buffer(ROUND), predicate='intersects')]
            if w:
                q = q[~shapely.intersects(shapely.linestrings(np.stack([np.repeat(xz[n][None], len(q), 0), q[:, :2]], 1))[:, None], np.array(w)[None]).any(1)]
        if len(q) >= 4 and np.ptp(np.percentile(q[:, 2], [10, 90])) < SPREAD:
            L[n] = np.median(q[:, 2])
    seen, off = np.isfinite(L), np.abs(y - L)
    want = np.flatnonzero(seen & (off > OFF))
    print(len(R), 'corners beside walls,', int(seen.sum()), 'seen by the laser,', len(want), f'more than {OFF} m off')
    said = lambda n, ok: print(f'  {n:42s} {int((~ok).sum()):5d} out') or ok
    pts, step = shapely.points(xz[want]), (top - foot)[want]
    own = np.where(side[want] >= 0, foot[want], top[want])
    up = np.where(side[want] >= 0, L[want] - foot[want] < .4 * step, L[want] - foot[want] > .6 * step)
    ok = said('may be the other level', up | (np.abs(L[want] - own) < .5))
    ok &= said('right at the wall', np.abs(side[want]) >= CLEAR)
    ok &= said('at the edge of the map', (np.minimum(xz[want] - (x0, z0), (x0 + (cols - 1) * r, z0 + (rows - 1) * r) - xz[want]) > EDGE).all(1))
    at = {(int(round((a - x0) / r)), int(round((b - z0) / r))): n for n, (a, b) in enumerate(xz)}
    round_, evens = np.ones(len(want), bool), np.ones(len(want), bool)
    for n, w in enumerate(want):
        i, j = int(round((xz[w, 0] - x0) / r)), int(round((xz[w, 1] - z0) / r))
        near = [at.get((i + a, j + b)) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]
        near = [k for k in near if k is not None and seen[k] and not len(tree.query(shapely.linestrings([xz[w], xz[k]]), predicate='intersects'))]
        round_[n] = len(near) >= 2 and (off[near] < SAME).sum() >= RIGHT * len(near)
        evens[n] = len(near) >= 2 and abs(L[w] - np.median(y[near])) < abs(y[w] - np.median(y[near])) - SAME
    ok &= said('a whole patch is off', round_)
    ok &= said('would stand out, not even out', evens)
    i, j = np.round((xz[want] - (x0, z0)) / r).astype(int).T
    ok &= said('laid by hand', ~by_hand(meta)[j, i])
    ok &= said('at a stair', clear(pts, [shapely.LineString(np.reshape(f['p'], (-1, 2))).buffer(f['w'] / 2 + 2) for f in load('stairs', 'stairs.json')['flights']]))
    ok &= said('at a stair well', clear(pts, [shapely.LineString([w['a'], w['b']]).buffer(w['w'] / 2 + 4) for w in load('metro', 'metro.json')['stairwells']]))
    ok &= said('at a tunnel', clear(pts, [shapely.LineString(np.reshape(w['p'], (-1, 4))[:, :2]).buffer(6) for w in walls if w['k'] in ('portal', 'barrel')]))
    ok &= said('building sites, hanging pavements', clear(pts, [shapely.Polygon(s).buffer(4) for s in SITES + HANGING]))
    ok &= said('at a deck', np.array([not k for k in cKDTree(deck[:, :2]).query_ball_point(xz[want], 4, workers=-1)]))
    want = want[ok]
    print(len(want), 'corners left;', int((y[want] > L[want]).sum()), 'were too high,', int((y[want] < L[want]).sum()), 'too low')

    # and no way gets worse
    H = meta['offset'] + np.fromfile(os.path.join(OUT, 'terrain', 'height.bin'), '<u2').reshape(rows, cols).astype(float) * meta['scale']
    rows_ = {(int(round((xz[w, 0] - x0) / r)), int(round((xz[w, 1] - z0) / r))): (0, float(L[w])) for w in want}
    rows_ = path_levels.proven(rows_, meta, H, path_levels.ride(H, meta), lambda q: {'kept': steps_of([j * cols + i for i, j in q])})
    out = sorted([int(x0 + i * r), int(z0 + j * r), round(t, 2)] for (i, j), (_, t) in rows_.items())
    json.dump({'source': 'swissSURFACE3D (c) swisstopo 2025: ground points; corners of the 2 m grid beside walls, x, z, height in m', 'corners': out}, open(FILE, 'w'), separators=(',', ':'))
    print(len(out), 'corners in the file')


if __name__ == '__main__':
    measure(sys.argv[1])
