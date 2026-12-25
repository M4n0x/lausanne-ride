"""The last small steps on the ways (w18), called at the end of condition_corridors.py.

Where two ways meet, or a path runs over the corner of a slope, the 2 m grid still made riders climb 0.3 to 0.6 m within a metre. The
vertices under such a spot move by the least that brings it under LIM: at most MOVE (HOLD where they were right), and never so that a step beside it, on the same way
or another, gets higher than it was. Real steps stay: anything over MOST, long steep stairs, and what the game sets itself at a wall
(src/world/walls/cut.js): the ground is looked at as drawn there (w19).
"""
import gzip
import json
import pathlib
import subprocess
import tempfile

import numpy as np
from scipy import ndimage, sparse

ROOT = pathlib.Path(__file__).resolve().parents[2]
LIM = 0.28       # m a rider may climb within a metre (on stairs within half a metre)
MOST = 0.9      # m: more is a wall or another level, not a flaw of the grid
LONG = 3.0       # m: a way that climbs like that for longer is as steep as that
MOVE = 0.4       # m
HOLD = 0.2       # m: ... where the ground lies as surveyed (w19: a level street was lifted by 0.4 m so that the path beside it could go down evenly)
DS = 0.25        # m between the points looked at
ROUNDS = 400
SKIP = {'elevator', 'platform', 'corridor', 'bus_stop'}
UNDER = {302056840, 1493604421, 1493604426}      # the covered stairs under the Rue Pierre-Viret: their model has its own floor, the street over them is level
STREETS = {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'primary_link', 'secondary_link',
           'tertiary_link', 'busway'}


def corners(meta, x, z):
    """The three vertices of the triangle each point lies on, and their weights (Heightfield.getHeight in src/core/heightfield.js)."""
    cols, res = meta['cols'], meta['res']
    fx, fz = (x - meta['x0']) / res, (z - meta['z0']) / res
    i, j = np.clip(np.floor(fx).astype(int), 0, cols - 2), np.clip(np.floor(fz).astype(int), 0, meta['rows'] - 2)
    u, v, k = fx - i, fz - j, j * cols + i
    near = u + v <= 1
    a = np.where(near, k, k + cols + 1)
    wb, wc = np.where(near, u, 1 - v), np.where(near, v, 1 - u)
    return np.stack([a, k + 1, k + cols], 1), np.stack([1 - wb - wc, wb, wc], 1)


def lines(ways):
    """[(x, z, apart, main)]: points DS m apart along each way a rider may use; the pairs to look at are `apart` points apart. main: its
    own line, not one of the two beside it."""
    for w in ways:
        if any(w.get(k) for k in ('bridge', 'tunnel', 'indoor', 'ys', 'area')) or w['kind'] in SKIP or w['id'] in UNDER:
            continue
        p = np.asarray(w['pts'], float).reshape(-1, 2)
        s = np.r_[0.0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        if s[-1] < 0.5:
            continue
        q = np.append(np.arange(0.0, s[-1], DS), s[-1])
        x, z = np.interp(q, s, p[:, 0]), np.interp(q, s, p[:, 1])
        tx, tz = np.gradient(x), np.gradient(z)
        tl = np.hypot(tx, tz) + 1e-9
        for o in (0.0, -0.6, 0.6) if w['kind'] in STREETS else (0.0,):
            t = o * (w.get('width') or 2.0) / 2
            yield x - tz / tl * t, z + tx / tl * t, 2 if w['kind'] == 'steps' else 4, o == 0


def as_drawn(H, meta, X, Z):
    """The heights of the vertices once the game has cut the ground along the walls, and the cells it cuts (tools/ground-heights.mjs)."""
    u, v = np.array([0.2, 0.6, 0.2, 0.8, 0.8, 0.4]), np.array([0.2, 0.2, 0.6, 0.8, 0.4, 0.8])
    near = np.zeros(H.shape, bool)
    for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls']:
        p = np.asarray(w['p'], float).reshape(-1, 4)[:, :2]
        for a, b in zip(p, p[1:]):
            q = a + (b - a) * np.linspace(0, 1, int(np.hypot(*(b - a))) + 2)[:, None]
            near[np.clip(((q[:, 1] - meta['z0']) / 2).astype(int), 0, H.shape[0] - 1), np.clip(((q[:, 0] - meta['x0']) / 2).astype(int), 0, H.shape[1] - 1)] = True
    near = ndimage.binary_dilation(near, np.ones((3, 3)), iterations=3)
    J, I = np.nonzero(near)
    x = np.concatenate([X[J, I], (X[J, I][:, None] + 2 * u).ravel()])
    z = np.concatenate([Z[J, I], (Z[J, I][:, None] + 2 * v).ravel()])
    with tempfile.TemporaryDirectory() as d:
        np.column_stack([x, z]).astype('<f8').tofile(d + '/p')
        H.astype('<f4').tofile(d + '/g')
        subprocess.run(['node', str(ROOT / 'tools/ground-heights.mjs'), d + '/p', d + '/h', '--grid', d + '/g'], check=True, cwd=ROOT)
        y = np.fromfile(d + '/h', '<f4').astype(float)
    G, cut = H.astype(float).copy(), np.zeros(H.shape, bool)
    G[J, I] = y[:len(J)]
    k, f = corners(meta, x[len(J):], z[len(J):])
    cut[J, I] = (np.abs((G.ravel()[k] * f).sum(1) - y[len(J):]) > 0.02).reshape(-1, 6).any(1)
    return G, cut


def ease(H, meta, fixed, survey):
    """H (rows, cols) with the small steps on the ways eased. fixed: vertices that must keep their height. survey: the ground as measured."""
    shape, n = H.shape, H.size
    X, Z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(meta['cols']), meta['z0'] + meta['res'] * np.arange(meta['rows']))
    G, cut = as_drawn(H, meta, X, Z)
    fixed = fixed | (np.abs(G - H) > 0.02)       # (the game sets those itself, beside a wall)
    free = ~fixed.ravel()
    h0 = G.ravel().astype(np.float64)
    ids, wts, limit, todo = [], [], [], []
    roads = json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']
    for x, z, apart, main in lines(roads):
        k, f = corners(meta, x, z)
        y = (h0[k] * f).sum(1)
        if len(y) <= apart:
            continue
        d = np.abs(y[apart:] - y[:-apart])
        flaw = (d > LIM) & (d < MOST)
        num, _ = ndimage.label(d > LIM)
        long = np.bincount(num, minlength=num.max() + 1) * DS > LONG + apart * DS
        c = cut[np.clip(((z - meta['z0']) / meta['res']).astype(int), 0, shape[0] - 1), np.clip(((x - meta['x0']) / meta['res']).astype(int), 0, shape[1] - 1)]
        c = c[apart:] | c[:-apart]               # (in a cell a wall runs through the height is the wall's word)
        flaw &= ~long[num] & main & ~c
        ids.append(np.concatenate([k[apart:], k[:-apart]], 1)); wts.append(np.concatenate([f[apart:], -f[:-apart]], 1))
        limit.append(np.where(flaw, LIM, np.maximum(LIM, d))); todo.append(flaw)
        limit[-1][c] = np.inf
    ids, wts, limit, todo = (np.concatenate(v) for v in (ids, wts, limit, todo))
    # only round the spots: their vertices and those up to 3 cells off, and the pairs that feel them
    spot = np.zeros(n, bool)
    spot[ids[todo].ravel()] = True
    free &= ndimage.binary_dilation(spot.reshape(shape), np.ones((3, 3)), iterations=3).ravel()
    row = free[ids].any(1)
    ids, wts, limit, todo = ids[row], wts[row], limit[row], todo[row]
    A = sparse.csr_matrix((wts.ravel(), ids.ravel(), np.arange(0, ids.size + 1, ids.shape[1])), shape=(len(ids), n))
    A.sum_duplicates()
    F = A @ sparse.diags(free.astype(float))
    F.eliminate_zeros()
    share = np.maximum(np.bincount(F.indices, minlength=n), 1.0)             # pairs each vertex has a part in
    norm = np.maximum(F.multiply(F) @ share, 1e-9)
    most = np.where(np.abs(h0 - survey.ravel()) < 0.12, HOLD, MOVE)
    h = h0.copy()
    for _ in range(ROUNDS):
        v = A @ h
        over = np.sign(v) * np.maximum(np.abs(v) - limit, 0)
        if np.abs(over).max() < 0.002:
            break
        h = np.clip(h - 1.6 * (F.T @ (over / norm)), h0 - most, h0 + most)
    was, now = np.abs(A @ h0)[todo], np.abs(A @ h)[todo]
    print(f'ease: {int((np.abs(h - h0) > 0.01).sum())} vertices moved, most {np.abs(h - h0).max():.2f} m; '
          f'{int((was > 0.3).sum())} places over 0.3 m on the ways, now {int((now > 0.3).sum())}')
    return H + (h - h0).reshape(shape)
