"""Paths keep the level the laser of 2025 has on them (w19). Last step of condition_corridors.py.

    .venv/bin/python -W ignore pipeline/terrain/path_levels.py <folder with pts.npy, cls.npy>        # measures again on the ground as baked -> path_levels.json (about a minute)

A corner of the 2 m grid beside a path stood on another level than the path: on the bank above, in the yard below, at the foot of a flight. Whoever rode there met
a ledge of up to 4 m across a way that is even in reality. `path_levels.json` holds those corners with the height measured there: [x, z, height];
its list `hand` those measuring leaves out, read from the laser by hand (the path beside the end of the Pont-du-Diable: the ground there is under the bridge's deck).

A corner is taken where a public way steps by more than STEP within 0.7 m in the game and the ground points of the laser along it do not (EVEN; a stair: by more than STEP
otherwise than the laser), if no wall stands between the corner and the way, and it lies more than OFF, but no more than FAR from the laser. On the way itself (half its
width and a little) it takes the way's level, further out the ground's own. What the laser cannot see (under a roof, a bridge, a tree) stays as it is. Squares and the
ground under a deck are other steps' work. Where a step is left, a second round follows: walls no longer count then (some are drawn a
little off the edge they stand for), and streets with surveyed kerbs are looked at too.
Then every way is ridden on the new ground (tools/way-audit.mjs): corners beside a place that got worse are left out, until there is none.
"""
import gzip
import json
import os
import subprocess
import sys
import tempfile

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '..', '..', 'public', 'data')
FILE = os.path.join(HERE, 'path_levels.json')
STEP, EVEN, OFF, FAR, FAR_LOOSE, BESIDE, REACH, RUN = 0.4, 0.3, 0.25, 4.0, 7.0, 0.7, 2.9, 2.1


def corners(rows, meta):
    q, r = np.array(rows, float).reshape(-1, 3), meta['res']
    return np.round((q[:, 1] - meta['z0']) / r).astype(int), np.round((q[:, 0] - meta['x0']) / r).astype(int), q[:, 2]


def quay(meta):
    """The promenade along the quay's parapet and the bank under its steps (pipeline/shore/shore.py `quay_ground`)."""
    sys.path.insert(0, os.path.join(HERE, '..', 'shore'))
    from shore import quay_ground
    return quay_ground(meta)


def entries(meta):
    """Rows, columns and heights of the measured corners."""
    q = json.load(open(FILE)) if os.path.exists(FILE) else dict(corners=[])
    return corners(q['corners'] + q.get('hand', []) + quay(meta)[0], meta)


def measured(meta, shape):
    """Mask of those corners: no later step moves them."""
    m = np.zeros(shape, bool)
    m[entries(meta)[:2]] = m[corners(quay(meta)[1], meta)[:2]] = True
    return m


def lay(H, meta, log=print):
    """H with those corners on their level."""
    j, i, y = entries(meta)
    H = H.copy()
    d = np.abs(H[j, i] - y)
    H[j, i] = y
    j, i, low = corners(quay(meta)[1], meta)
    np.minimum.at(H, (j, i), low)
    log(f'path levels: {int((d > .05).sum())} of {len(y)} corners beside paths back on the level of the laser, up to {d.max(initial=0):.1f} m')
    return H


def under(H, meta, log=print):
    """The very last step: inside the houses of the list `under` no corner stands higher than `max` (p: outline [x, z], clear of the wall behind them)."""
    import shapely
    q = json.load(open(FILE)).get('under', []) if os.path.exists(FILE) else []
    x, z = np.meshgrid(meta['x0'] + meta['res'] * np.arange(H.shape[1]), meta['z0'] + meta['res'] * np.arange(H.shape[0]))
    new = H.copy()
    for u in q:
        g = shapely.Polygon(u['p']); assert g.is_valid, u['why']
        m = shapely.contains_xy(g, x, z)
        new[m] = np.minimum(new[m], u['max'])
    log(f'under houses built into a slope: {int((H - new > .05).sum())} corners lowered, up to {(H - new).max(initial=0):.1f} m')
    return new


def ride(H, meta, extra=None):
    """All ways as the game rides them on this ground (public/data is as before afterwards)."""
    raw, about = (os.path.join(OUT, 'terrain', f) for f in ('height.bin', 'meta.json'))
    old, old_meta = open(raw, 'rb').read(), open(about).read()
    with tempfile.TemporaryDirectory() as d:
        try:
            m = json.loads(old_meta)
            m.pop('encoded', None)                      # (the game then reads height.bin itself)
            m.update(extra or {})
            json.dump(m, open(about, 'w'))
            np.round((H - meta['offset']) / meta['scale']).astype('<u2').tofile(raw)
            subprocess.run(['node', os.path.join(HERE, '..', '..', 'tools', 'way-audit.mjs'), os.path.join(d, 'r.json')], check=True, capture_output=True)
            return json.load(open(os.path.join(d, 'r.json')))
        finally:
            open(raw, 'wb').write(old)
            open(about, 'w').write(old_meta)


def steps(w):
    """The largest rise or fall within 0.7 m from every station of a way."""
    s, y = (np.array([q[k] for q in w['S']], float) for k in (0, 3))
    return np.abs(y[np.minimum(np.searchsorted(s, s + .7), len(s) - 1)] - y) if len(s) else y


def proven(want, meta, H, before, extra=lambda kept: None):
    """Only the corners that make no way worse. `extra`: what meta.json says about them."""
    kept, r = dict(want), meta['res']
    for near in (3.5, 3.5, 4, 5, 6, 7, 8, 8):
        T = H.copy()
        for (i, j), (_, t) in kept.items():
            T[j, i] = t
        bad = []
        for a, b in zip(before, ride(T, meta, extra(kept))):
            if len(a['S']) == len(b['S']) and len(a['S']):
                d, e = steps(a), steps(b)
                bad += [b['S'][k][1:3] for k in np.flatnonzero((e > .45) & (e > d + .1))]
        if not bad:
            break
        bad = np.array(bad, float)
        drop = [k for k in kept if np.hypot(bad[:, 0] - meta['x0'] - k[0] * r, bad[:, 1] - meta['z0'] - k[1] * r).min() < near]
        print(len(bad), 'stations worse,', len(drop), 'corners left out')
        for k in drop:
            kept.pop(k)
    return kept


def cells(folder):
    """Median height of the laser's ground points per half metre, [rows, cols] from (-1260, -1510)."""
    cls = np.load(os.path.join(folder, 'cls.npy'), mmap_mode='r')
    p = np.asarray(np.load(os.path.join(folder, 'pts.npy'), mmap_mode='r')[np.flatnonzero(np.asarray(cls) == 2)], np.float32)
    i, j = np.floor((p[:, 0] + 1260) / .5).astype(np.int64), np.floor((p[:, 1] + 1510) / .5).astype(np.int64)
    ok = (i >= 0) & (j >= 0) & (i < 5040) & (j < 6040)
    c, y = (j * 5040 + i)[ok], p[ok, 2]
    order = np.argsort(c * 65536 + ((y - 300) * 100).astype(np.int64))      # (by cell, then by height in cm)
    c, y = c[order], y[order]
    at, n = np.unique(c, return_index=True, return_counts=True)[1:]
    G = np.full(5040 * 6040, np.nan, np.float32)
    G[c[at]] = (y[at + (n - 1) // 2] + y[at + n // 2]) / 2
    return G.reshape(6040, 5040)


def measure(folder):
    import shapely
    G = cells(folder)
    meta = json.load(open(os.path.join(OUT, 'terrain', 'meta.json')))
    H = meta['offset'] + meta['scale'] * np.fromfile(os.path.join(OUT, 'terrain', 'height.bin'), '<u2').reshape(meta['rows'], meta['cols']).astype(float)
    walls = [w for w in json.loads(gzip.open(os.path.join(OUT, 'walls', 'walls.json.gz')).read())['walls'] if w['k'] != 'barrel' and len(w['p']) > 7]
    lines = [shapely.LineString(np.reshape(w['p'], (-1, 4))[:, :2]) for w in walls]
    tree = shapely.STRtree(lines)
    flights = [shapely.LineString(np.reshape(f['p'], (-1, 2))).buffer(f['w'] / 2 - .1, cap_style='flat') for f in json.load(open(os.path.join(OUT, 'stairs', 'stairs.json')))['flights']]
    pits = shapely.STRtree(flights)
    at = lambda x, z: G[((z + 1510) / .5).astype(int), ((x + 1260) / .5).astype(int)]
    r, x0, z0, lake = meta['res'], meta['x0'], meta['z0'], meta['lakeLevel']
    from ground25 import SITES                          # (a trench of a building site is no path's level)
    for site in SITES:
        (a, b), (c, d) = np.min(site, 0), np.max(site, 0)
        j, i = np.mgrid[max(0, int((b + 1510) / .5)):int((d + 1510) / .5) + 1, max(0, int((a + 1260) / .5)):int((c + 1260) / .5) + 1]
        k = shapely.contains_xy(shapely.Polygon(site), i * .5 - 1259.75, j * .5 - 1509.75)
        G[j[k], i[k]] = np.nan
    kept = {}
    for loose in (False, True):                         # (the second round looks at the steps the first one left)
        far, want, before = FAR_LOOSE if loose else FAR, {}, ride(H, meta)
        for w in before:
            if not w['public'] or w['br'] or w['ys'] or w['kerbs'] and not loose or len(w['S']) < 4:
                continue
            s, x, z, y = (np.array([q[k] for q in w['S']], float) for k in range(4))
            deck = np.array([bool(q[5]) for q in w['S']])
            with np.errstate(all='ignore'):
                l = at(x, z)
            seen = np.isfinite(l)
            if seen.sum() < 4:
                continue
            b = np.minimum(np.searchsorted(s, s + .7), len(s) - 1)
            fill = np.interp(s, s[seen], l[seen])
            stair = w['kind'] == 'steps'
            for k in np.flatnonzero((np.abs(y[b] - y - (fill[b] - fill if stair else 0)) > STEP) & ~deck & ~deck[b]):
                near = seen & (s > s[k] - 1.2) & (s < s[b[k]] + 1.2)
                if near.sum() < 4 or np.abs(np.diff(l[near])).max() > EVEN + .1 * stair or np.abs(l[near] - y[near]).max() > far or l[near].min() < lake + .6:
                    continue
                run = np.flatnonzero(seen & (s > s[k] - RUN) & (s < s[b[k]] + RUN))
                # corners round that stretch
                ii = np.arange(int((x[run].min() - REACH - x0) // r), int((x[run].max() + REACH - x0) // r) + 2)
                jj = np.arange(int((z[run].min() - REACH - z0) // r), int((z[run].max() + REACH - z0) // r) + 2)
                for j in jj[(jj >= 0) & (jj < meta['rows'])]:
                    for i in ii[(ii >= 0) & (ii < meta['cols'])]:
                        if H[j, i] <= lake + .5:
                            continue                    # (the lake and its shore stay as surveyed)
                        X, Z = x0 + i * r, z0 + j * r
                        d = np.hypot(x[run] - X, z[run] - Z)
                        n = run[d.argmin()]
                        d = d.min()
                        p = shapely.Point(X, Z)
                        if d > REACH or len(pits.query(p, predicate='within')):
                            continue
                        if not loose and d > .05 and len(tree.query(shapely.LineString([(X, Z), (x[n], z[n])]), predicate='intersects')):
                            continue
                        own = np.asarray(G[int((Z + 1510) / .5) - 1:int((Z + 1510) / .5) + 1, int((X + 1260) / .5) - 1:int((X + 1260) / .5) + 1])
                        own = float(np.nanmedian(own)) if np.isfinite(own).any() else np.nan
                        if d <= w['w'] / 2 + BESIDE:
                            t = float(l[n])
                        elif np.isfinite(own):
                            t = own
                        else:
                            continue
                        if OFF < abs(t - H[j, i]) < far and (d, t) < want.get((i, j), (9e9, 0)):
                            want[i, j] = (d, t)
        want = proven(want, meta, H, before)
        kept.update(want)
        for (i, j), (_, t) in want.items():
            H[j, i] = t
    out = sorted([int(x0 + i * r), int(z0 + j * r), round(t, 2)] for (i, j), (_, t) in kept.items())
    was = json.load(open(FILE)) if os.path.exists(FILE) else {}
    old, hand = was.get('corners', []) if '--add' in sys.argv else [], was.get('hand', [])
    keep = {(a, b): c for a, b, c in old}
    keep.update({(a, b): c for a, b, c in out})
    json.dump({'source': 'swissSURFACE3D (c) swisstopo 2025: ground points; corners of the 2 m grid beside public ways, x, z, height in m', 'corners': [[a, b, c] for (a, b), c in sorted(keep.items())], 'hand': hand},
              open(FILE, 'w'), separators=(',', ':'))
    print(len(out), 'corners measured,', len(keep), 'in the file')


if __name__ == '__main__':
    measure(sys.argv[1])
