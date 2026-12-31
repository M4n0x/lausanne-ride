#!/usr/bin/env python3
"""How high the mapped walls are, from all laser points of 2025 -> wall_heights.json (measured; only when the map or the survey is new; w20y).

    .venv/bin/python pipeline/props/wall_heights.py --lines <osm.json> <work>                               the lines of the mapped walls -> <work>/walls.json
    <python with laspy> pipeline/props/wall_heights.py --points <folder of the copc.laz tiles> <work>       every point near them -> <work>/walls.npy; 5 s
    .venv/bin/python -W ignore pipeline/props/wall_heights.py <work>                                        -> wall_heights.json; half a minute

The map says how high 7 of 266 walls are. The others were 1.4 m in the game; the laser has them at 0.5 to 1.4 m, the noise barriers of the railway at 2.5 to 3.3 m,
and along a third of the length nothing at all stands over the ground: the edge of a terrace, a kerb, a hedge, a wall that is gone.

A free-standing wall is in no class of the survey (1), a low one now and then ground (2); a house (6) beside it does not count, nor do plants. Every half metre: the ground
on each side (0.35 to 1.6 m off), and over the higher one the highest level in which many points lie, that is the coping: a fence on it or a branch is a few.
  "<way>": [[x, z, ground, top], ...]  m: every metre along the line as it is laid (wall_lines.json), the ground of the higher side, the top (the same: nothing stands there).
Left out: places where nobody can tell (under a roof, no ground seen)."""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT, LINES = os.path.join(HERE, 'wall_heights.json'), os.path.join(HERE, 'wall_lines.json')
X0, Z0, C, NX, NZ = -1260., -1510., 5., 504, 604      # the cells the points are sorted by
LEAST = 0.25          # m over the ground: less is a kerb
BAND, MANY, FEW = 0.1, 0.35, 4       # m; part of the fullest level; points


def lines(osm, work):
    """{way: its line} of the mapped walls that say nothing about their height"""
    from pyproj import Transformer
    tr, out = Transformer.from_crs(4326, 2056, always_xy=True), {}
    laid = json.load(open(LINES))
    for w in json.load(open(osm))['elements']:
        t = w.get('tags', {})
        if w['type'] != 'way' or t.get('barrier') not in ('wall', 'city_wall') or t.get('wall') == 'retaining_wall' or 'height' in t or not w.get('geometry'):
            continue
        E, N = tr.transform([p['lon'] for p in w['geometry']], [p['lat'] for p in w['geometry']])
        p = np.column_stack([np.array(E) - 2538250, 1151750 - np.array(N)])
        p = np.array(laid.get(str(w['id']), {}).get('p') or p, float)
        p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 0.05]]
        if len(p) > 1 and np.abs(p[:, 0]).max() < 1240 and np.abs(p[:, 1]).max() < 1490:
            out[str(w['id'])] = p.tolist()
    json.dump(out, open(work + '/walls.json', 'w'))
    print(len(out), 'walls')


def walls(work):
    return {k: np.array(p) for k, p in json.load(open(work + '/walls.json')).items()}


def along(p, step):
    """points every `step` m along a line and the direction there"""
    d = np.diff(p, axis=0)
    L = np.hypot(*d.T)
    S = np.r_[0, np.cumsum(L)]
    at = np.arange(step / 2, S[-1], step)
    i = np.clip(np.searchsorted(S, at, 'right') - 1, 0, len(L) - 1)
    u = d[i] / L[i][:, None]
    return p[i] + u * (at - S[i])[:, None], u


def points(laz, work):
    import glob

    import laspy
    near = np.zeros((int(NZ * C * 2), int(NX * C * 2)), bool)
    for p in walls(work).values():
        X, _ = along(p, 0.25)
        for dx in np.arange(-2.5, 2.6, 0.5):
            for dz in np.arange(-2.5, 2.6, 0.5):
                near[((X[:, 1] + dz - Z0) * 2).astype(int), ((X[:, 0] + dx - X0) * 2).astype(int)] = True
    out = []
    for f in sorted(glob.glob(laz + '/*.laz')):
        with laspy.open(f) as r:
            for q in r.chunk_iterator(4_000_000):
                x, z = np.asarray(q.x) - 2538250, 1151750 - np.asarray(q.y)
                i, j = np.floor((x - X0) * 2).astype(int), np.floor((z - Z0) * 2).astype(int)
                k = np.flatnonzero((i >= 0) & (i < near.shape[1]) & (j >= 0) & (j < near.shape[0]))
                k = k[near[j[k], i[k]]]
                out.append(np.c_[x[k], z[k], np.asarray(q.z)[k], np.asarray(q.classification)[k]].astype(np.float32))
    A = np.concatenate(out)
    k = ((A[:, 1] - Z0) // C).astype(int) * NX + ((A[:, 0] - X0) // C).astype(int)
    o = np.argsort(k, kind='stable')
    np.save(work + '/walls.npy', A[o])
    np.save(work + '/walls-off.npy', np.searchsorted(k[o], np.arange(NX * NZ + 1)))
    print(len(A), 'points')


def coping(h):
    """(the highest level with many points in it, how many) of heights over the ground"""
    n = np.histogram(h, np.arange(-0.3, 6.01, BAND))[0]
    two = n + np.r_[n[1:], 0]
    if two.max() < FEW:
        return np.nan, 0
    lo = -0.3 + BAND * np.flatnonzero(two >= max(FEW, MANY * two.max())).max()
    v = h[(h > lo - 1e-6) & (h < lo + 2 * BAND + 1e-6)]
    return float(np.percentile(v, 70)), len(v)


def measure(p, box):
    """[x, z, ground of the higher side, top] every half metre, nan where nobody can tell"""
    X, U = along(p, 0.5)
    out = np.full((len(X), 4), np.nan)
    out[:, :2] = X
    for k, (a, u) in enumerate(zip(X, U)):
        q = box(a - 2.4, a + 2.4)
        s, t = (q[:, :2] - a) @ u, (q[:, 1] - a[1]) * u[0] - (q[:, 0] - a[0]) * u[1]
        m = np.abs(s) < 0.6
        t, y, c = t[m], q[m, 2], q[m, 3]
        beside = [y[(c == 2) & (t * d > 0.35) & (t * d < 1.6)] for d in (-1, 1)]
        beside = [np.percentile(v, 30) for v in beside if len(v) > 5]
        if not beside:
            continue
        ground, best = max(beside), (np.nan, 0)
        for off in (0, -0.15, 0.15, -0.3, 0.3):      # (the line of the map may be a little off: only if nothing stands on it)
            h = y[(np.abs(t - off) < 0.22) & np.isin(c, (1, 2, 26))] - ground
            top, n = coping(h[(h > -0.3) & (h < 6)])
            if n and (np.isnan(best[0]) or best[0] < LEAST <= top and n >= 0.7 * best[1]):
                best = top, n
        if not np.isnan(best[0]):
            out[k, 2:] = ground, ground + (best[0] if best[0] >= LEAST else 0)
    return out


def steady(r, reach=3):
    """the middle of the heights over the ground of 3.5 m: one branch, bin or parked car is no wall, one gap no gate"""
    h = r[:, 3] - r[:, 2]
    w = np.lib.stride_tricks.sliding_window_view(np.pad(h, reach, constant_values=np.nan), 2 * reach + 1)
    r = r.copy()
    r[:, 3] = r[:, 2] + np.where(np.isnan(h), np.nan, np.nanmedian(w, axis=1))
    return r


def main(work):
    A, O = np.load(work + '/walls.npy', mmap_mode='r'), np.load(work + '/walls-off.npy')

    def box(a, b):
        i0, i1 = max(0, int((a[0] - X0) // C)), min(NX - 1, int((b[0] - X0) // C)) + 1
        return np.concatenate([np.asarray(A[O[j * NX + i0]:O[j * NX + i1]]) for j in range(max(0, int((a[1] - Z0) // C)), min(NZ - 1, int((b[1] - Z0) // C)) + 1)]).astype(float)
    out, seen, m = {}, [], 0
    for way, p in walls(work).items():
        r = steady(measure(p, box))
        m += len(r) / 2
        r = r[::2][~np.isnan(r[::2, 3])]
        if len(r):
            out[way] = [[round(float(v), 1) for v in q[:2]] + [round(float(v), 2) for v in q[2:]] for q in r]
            seen += list(r[:, 3] - r[:, 2])
    with open(OUT, 'w') as f:
        f.write('{\n' + ',\n'.join(f'"{k}": {json.dumps(v, separators=(",", ":"))}' for k, v in out.items()) + '\n}\n')
    h = np.array(seen)
    print(f'{len(out)} walls, {len(h)} of {m:.0f} m measured: nothing stands on {np.mean(h < LEAST):.0%}; the rest is {np.median(h[h >= LEAST]):.2f} m high in the middle, a quarter each under '
          f'{np.percentile(h[h >= LEAST], 25):.2f} and over {np.percentile(h[h >= LEAST], 75):.2f}')


if __name__ == '__main__':
    {'--lines': lines, '--points': points}.get(sys.argv[1], main)(*[a for a in sys.argv[1:] if a[:2] != '--'])
