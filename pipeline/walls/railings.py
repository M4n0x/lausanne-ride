#!/usr/bin/env python3
"""Railings on walls that no rule had given one (w19, report 70: "missing the fence" on the terrace south of the Palais de Rumine).

guarded() in build.py gives a railing to mapped walls under a way or a square; walls placed by hand had one only when somebody had noted it. Here
the data decide, for every wall that drops more than 1 m:
- laser (swissSURFACE3D 2025, all classes; a railing is "not classified"): points 0.6 to 1.3 m over the ground on top in at least 80 % of the 1.5 m
  pieces of a stretch of 6 m or more, seven in ten of them in one line (15 cm), nearly nothing in the 0.7 m above (that is a hedge, a roof, a tree);
- or a mapped `barrier=fence|railing|handrail` on it that the game had left out as "the same wall, mapped twice".
What the props layer already shows there stays as it is.

    <python with laspy> pipeline/walls/railings.py --laz <folder of the copc.laz tiles>     measures into railings.json; about 30 s
railings.json: [height over the ground on top, x, z, x, z ...] per railing. build.py: mark(walls) sets `r` where a measured line lies on a finished wall
people can walk on: a way, a square, or level ground that a way leads to (build.py walk_on_top)."""
import gzip
import json
import math
import pathlib
import sys

import numpy as np
from shapely import STRtree
from shapely.geometry import LineString, Point

ROOT = pathlib.Path(__file__).resolve().parents[2]
FILE = pathlib.Path(__file__).with_name('railings.json')
REACH = 4.0                      # m from the wall to the edge of the way or square on top, or of level ground behind it ...
AROUND = 40.0                    # ... that has a way on its level so near
END = 3.0
STEP, LEAST, DROP = 1.5, 6.0, 1.0
BAND, NEED, TIGHT, OVER, GREEN = (0.6, 1.3), 0.8, 0.7, 0.25, 0.3


# a model draws these: the edge of the sunken garden at mudac (src/world/hero-lakeside/mudac.js)
DRAWN = [Point(-762.4, -491.3)]


def lines():
    L = [(r[0], LineString(np.array(r[1:]).reshape(-1, 2))) for r in json.loads(FILE.read_text())]
    return [(h, l) for h, l in L if not any(l.distance(p) < 1 for p in DRAWN)]


def mark(walls, beside):
    """Notes on the finished walls where a measured railing stands: `r` = 1 on the whole wall, or [[from, to], ...] in metres along its line.
    beside(x, z, nx, nz), n towards the low side: is there a way or square on top? The walls stay whole: cut where a railing begins (as this did
    at first) they had other ends and neighbours, and the ground beside 3,000 corners moved with them."""
    L = lines()
    tree, n, m = STRtree([l for _, l in L]), set(), 0.0
    for w in walls:
        if isinstance(w.get('r'), list):
            del w['r']                                         # (from an earlier run on the same file)
        if w['k'] not in ('osm', 'bank') or w.get('r') or len(w['p']) < 8:
            continue
        p = np.asarray(w['p'], float).reshape(-1, 4)[:, :2]
        p = p[np.r_[True, np.hypot(*np.diff(p, axis=0).T) > 1e-6]]
        if len(p) < 2:
            continue
        c = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        at = np.linspace(0, c[-1], max(2, round(c[-1])) + 1)     # every metre
        P = np.column_stack([np.interp(at, c, p[:, 0]), np.interp(at, c, p[:, 1])])
        d = np.gradient(P, axis=0)
        d /= np.hypot(*d.T)[:, None] + 1e-9
        hit = np.full(len(P), -1)
        for k, q in enumerate(P):
            i = tree.query_nearest(Point(q), max_distance=0.6)
            if len(i):
                hit[k] = i[0]
        for i in set(hit) - {-1}:
            k = np.flatnonzero(hit == i)
            if np.mean([beside(P[j][0], P[j][1], -d[j][1] * w['s'], d[j][0] * w['s']) for j in k]) < 0.5:
                hit[k] = -1
        # up to END m beside it the railing goes on to the end of the wall or to the next railing: finer than that nothing was measured
        lab = np.r_[0, np.cumsum(np.diff(hit) != 0)]
        for g in range(lab[-1] + 1):
            k = np.flatnonzero(lab == g)
            a, b = max(k[0] - 1, 0), min(k[-1] + 1, len(P) - 1)
            if hit[k[0]] < 0 and at[b] - at[a] < END and max(hit[a], hit[b]) >= 0:
                hit[k] = max(hit[a], hit[b])
        lab, runs = np.r_[0, np.cumsum(np.diff(hit >= 0) != 0)], []
        for g in range(lab[-1] + 1):
            k = np.flatnonzero(lab == g)
            if hit[k[0]] >= 0 and len(k) > 1:
                runs.append([round(float(at[k[0]]), 1), round(float(at[k[-1]]), 1)])
                n.update(set(hit[k].tolist()))
                m += float(at[k[-1]] - at[k[0]])
        if runs:
            w['r'] = 1 if len(runs) == 1 and runs[0][0] < 0.5 and runs[0][1] > c[-1] - 0.5 else runs
    print(f'{len(n)} measured railings on walls that had none, {m:.0f} m')
    return walls


# ------------------------------------------------------------------------------------------------ measuring
def tile_points(folder, walls):
    """All points within 1.4 m of a wall and 0.8 m under to 3 m over its top: x, z, y, class."""
    import laspy
    S, X0, Z0 = 0.25, -1260.0, -1510.0
    nx, nz = int(2520 / S), int(3020 / S)
    top = np.full((nz, nx), -1e9, np.float32)
    for p in walls:
        for a, b in zip(p[:-1], p[1:]):
            for q in np.linspace(a, b, max(2, int(math.dist(a[:2], b[:2]) / S) + 1)):
                i, j = int((q[0] - X0) / S), int((q[1] - Z0) / S)
                s = (slice(max(0, j - 6), j + 7), slice(max(0, i - 6), i + 7))
                top[s] = np.maximum(top[s], q[3])
    out = []
    for f in sorted(pathlib.Path(folder).glob('*.laz')):
        with laspy.open(f) as t:
            for c in t.chunk_iterator(6_000_000):
                x, z = np.asarray(c.x) - 2538250, 1151750 - np.asarray(c.y)
                i, j = ((x - X0) / S).astype(int), ((z - Z0) / S).astype(int)
                k = np.flatnonzero((i >= 0) & (j >= 0) & (i < nx) & (j < nz))
                h = np.asarray(c.z)[k] - top[j[k], i[k]]
                k = k[(h > -0.8) & (h < 3)]
                out.append(np.c_[x[k], z[k], np.asarray(c.z)[k], np.asarray(c.classification)[k]])
    return np.concatenate(out)


def beside_wall(Q, tree_cells, p, s):
    """Points along a wall as (metres along it, metres to its low side, height over the ground on top, class)."""
    order, keys = tree_cells
    out, S = [], 0.0
    for a, b in zip(p[:-1], p[1:]):
        L = math.dist(a[:2], b[:2])
        if L < 0.05:
            continue
        u = (b[:2] - a[:2]) / L
        n = np.array([-u[1], u[0]]) * s
        x0, x1 = sorted((a[0], b[0])); z0, z1 = sorted((a[1], b[1]))
        idx = [order[np.searchsorted(keys, i * 2000 + int((z0 + 1598.5) // 5)):np.searchsorted(keys, i * 2000 + int((z1 + 1601.5) // 5), side='right')]
               for i in range(int((x0 + 1298.5) // 5), int((x1 + 1301.5) // 5) + 1)]
        q = Q[np.concatenate(idx)]
        r = q[:, :2] - a[:2]
        al, t = r @ u, r @ n
        m = (al >= 0) & (al <= L) & (t > -1.3) & (t < 0.45)
        out.append(np.c_[S + al[m], t[m], q[m, 2] - (a[3] - 0.15 + (b[3] - a[3]) * al[m] / L), q[m, 3]])
        S += L
    return (np.concatenate(out) if out else np.zeros((0, 4))), S


def stretches(pts, S, drop, band=BAND):
    """[(first piece, last piece, height)] of the railings along one wall."""
    n = len(drop)
    s, t, h, c = pts.T
    b = np.clip((s / S * n).astype(int), 0, n - 1)
    count = lambda m: np.bincount(b[m], minlength=n)
    wide = lambda v: np.convolve(np.asarray(v, float), np.ones(5))[2:2 + n]
    rail = (c == 1) & (h > band[0]) & (h < band[1])
    has = count(rail) > 0
    over = count((c == 1) & (h > band[1] + 0.1) & (h < band[1] + 0.8)) > 0
    green = count(np.isin(c, (3, 26)) & (h > 0.3) & (h < 2.4)) > 3
    ok = (wide(has) >= 0.6 * wide(np.ones(n))) & (wide(over) <= OVER * wide(np.ones(n))) & (drop >= DROP)
    out, i = [], 0
    while i < n:
        if not ok[i]:
            i += 1
            continue
        j = i
        while j + 1 < n and ok[j + 1]:
            j += 1
        a, e, i = i, j, j + 1
        while a <= e and not has[a]:
            a += 1
        while e >= a and not has[e]:
            e -= 1
        if (e - a + 1) * S / n < max(4.0, min(LEAST, 0.95 * S)) or has[a:e + 1].mean() < NEED or green[a:e + 1].mean() > GREEN:
            continue
        q = rail & (b >= a) & (b <= e)
        o = np.argsort(s[q])
        tt, hh = t[q][o], h[q]
        mid = np.array([np.median(tt[max(0, k - 3):k + 4]) for k in range(len(tt))])
        if (np.abs(tt - mid) < 0.15).mean() >= TIGHT:
            out.append((a, e, float(np.percentile(hh, 75))))
    return out


def main():
    folder = sys.argv[sys.argv.index('--laz') + 1]
    W = [w for w in json.loads(gzip.decompress((ROOT / 'public/data/walls/walls.json.gz').read_bytes()))['walls'] if w['k'] in ('osm', 'bank')]
    P = [np.array(w['p'], float).reshape(-1, 4) for w in W]
    props = json.loads((ROOT / 'public/data/props/props.json').read_text())
    shown = STRtree([LineString(np.array(f[1:]).reshape(-1, 2) / 10) for f in props['fences'] + props['walls'] if len(f) > 4])
    kept = STRtree([l for _, l in lines()] if FILE.exists() else [])       # found by an earlier run: shown because of it
    from pyproj import Transformer
    tr = Transformer.from_crs(4326, 2056, always_xy=True)
    xz = lambda g: [(e - 2538250, 1151750 - n) for e, n in zip(*tr.transform([p['lon'] for p in g], [p['lat'] for p in g]))]
    mapped = STRtree([LineString(xz(e['geometry'])) for e in json.loads((ROOT / 'data-raw/osm/osm.json').read_text())['elements']
                      if e['type'] == 'way' and e.get('tags', {}).get('barrier') in ('fence', 'railing', 'handrail') and len(e.get('geometry', [])) > 1])
    Q = tile_points(folder, P)
    keys = np.floor((Q[:, 0] + 1300) / 5).astype(int) * 2000 + np.floor((Q[:, 1] + 1600) / 5).astype(int)
    order = np.argsort(keys, kind='stable')
    out, n = [], {'laser': 0, 'mapped': 0, 'control': 0}
    for w, p in zip(W, P):
        p = p[np.r_[True, np.hypot(*np.diff(p[:, :2], axis=0).T) > 1e-6]]
        if len(p) < 2:
            continue
        pts, S = beside_wall(Q, (order, keys[order]), p, w['s'])
        k = max(1, round(S / STEP))
        at = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, :2], axis=0).T))]
        grid = lambda v: np.stack([np.interp(v, at, p[:, c]) for c in range(4)], 1)
        mid = grid((np.arange(k) + 0.5) * S / k)
        drop = mid[:, 3] - mid[:, 2] - 0.55
        near = lambda tree, q, r: len(tree.query(Point(q[:2]), 'dwithin', r)) > 0
        n['control'] += len(stretches(pts, S, drop, (1.4, 2.1)))
        osm = [near(mapped, q, 0.8) and dr >= DROP for q, dr in zip(mid, drop)]
        found = stretches(pts, S, drop)
        runs = [('laser', *r) for r in found]
        i = 0
        while i < k:
            j = i
            while j < k and osm[j] == osm[i]:
                j += 1
            if osm[i] and (j - i) * S / k >= 4 and not any(a <= j and e >= i for a, e, _ in found):
                runs.append(('mapped', i, j - 1, 1.0))
            i = j
        for kind, a, e, h in runs:
            if np.mean([near(shown, q, 1.2) and not near(kept, q, 0.5) for q in mid[a:e + 1]]) >= 0.5:
                continue
            s0, s1 = a * S / k, (e + 1) * S / k
            q = grid(np.r_[s0, at[(at > s0) & (at < s1)], s1])
            out.append([round(h, 2)] + [round(float(v), 2) for r in q for v in r[:2]])
            n[kind] += 1
    out.sort(key=lambda r: (r[1], r[2]))
    FILE.write_text('[' + ',\n'.join(json.dumps(r, separators=(',', ':')) for r in out) + ']\n')
    print(f"{len(out)} railings, {sum(LineString(np.array(r[1:]).reshape(-1, 2)).length for r in out):.0f} m: {n['laser']} from the laser, {n['mapped']} mapped; the same rule 0.8 m higher, where none should be: {n['control']}")


if __name__ == '__main__':
    main()
