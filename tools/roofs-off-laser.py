"""Places where a building of 2025 is missing in the game or more than 2.5 m too low, and where the game has a roof over nothing, the largest first (w19).

  node tools/drawn-roofs.mjs <roofs.f32> && node tools/drawn-ground.mjs <ground.f32>
  .venv/bin/python -W ignore tools/roofs-off-laser.py <folder with pts.npy (x, z, y) and cls.npy> <roofs.f32> <ground.f32> [--lines 40] [--all] [--json out.json] [--samples out.gz]

missing   building points (class 6, two or more in a square metre) more than 2.5 m over everything the game draws within a metre, and over 2 m above the ground
gone      a roof of the game more than 2.5 m over the ground and over everything solid the laser sees there (ground, buildings and what stands on
          them): terraces and planted roofs are filed as ground, so class 6 alone says too much (--strict counts that way, as before)
Places meant so (another layer draws them, a hero's model, something put up for a season) are in pipeline/buildings/roofs_off_laser.json with their
reason and left out; --all shows them too. The first run counts the points (20 s) and keeps the result in the temporary folder."""
import argparse
import gzip
import hashlib
import json
import os
import tempfile

import numpy as np
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
KNOWN = os.path.join(ROOT, 'pipeline', 'buildings', 'roofs_off_laser.json')
W, H = 2500, 3000                 # cells of 1 m from x -1250, z -1500
OFF, LEAST = 2.5, 12              # m, m2
LEAVES = (1, 3, 4, 5, 7)          # unclassified, plants, noise: nothing solid


def laser(folder):
    """Per cell: building points, their mean height, solid points, the highest of them."""
    files = [os.path.join(folder, n) for n in ('pts.npy', 'cls.npy')]
    key = hashlib.md5(repr([(os.path.abspath(f), os.path.getmtime(f)) for f in files]).encode()).hexdigest()[:10]
    keep = os.path.join(tempfile.gettempdir(), f'laser-roofs-{key}.npz')
    if os.path.exists(keep):
        q = np.load(keep)
        return q['n6'], q['y6'], q['n'], q['top']
    P, K = (np.load(f, mmap_mode='r') for f in files)
    n6, n, s6, top = np.zeros(W * H, 'i4'), np.zeros(W * H, 'i4'), np.zeros(W * H), np.full(W * H, -np.inf, 'f4')
    for a in range(0, len(K), 8_000_000):
        k, p = np.asarray(K[a:a + 8_000_000]), np.asarray(P[a:a + 8_000_000], 'f4')
        i, j = np.floor(p[:, 0] + 1250).astype(int), np.floor(p[:, 1] + 1500).astype(int)
        ok = (i >= 0) & (i < W) & (j >= 0) & (j < H) & ~np.isin(k, LEAVES)
        c, k, y = (j * W + i)[ok], k[ok], p[ok, 2]
        n += np.bincount(c, minlength=W * H).astype('i4')
        m = k == 6
        n6 += np.bincount(c[m], minlength=W * H).astype('i4')
        s6 += np.bincount(c[m], weights=y[m], minlength=W * H)
        o = np.argsort(y)                            # (the last one written is the highest)
        t = np.full(W * H, -np.inf, 'f4')
        t[c[o]] = y[o]
        top = np.maximum(top, t)
    y6 = np.where(n6 > 0, s6 / np.maximum(n6, 1), np.nan).astype('f4')
    out = [v.reshape(H, W) for v in (n6, y6, n, top)]
    np.savez(keep, n6=out[0], y6=out[1], n=out[2], top=out[3])
    return out


def compare(folder, roofs, ground, strict=False):
    """(missing, gone, roof heights, owners, laser heights): the two masks are opened by a metre, so that eaves and edges do not count."""
    n6, y6, n, top = laser(folder)
    R, own = np.fromfile(roofs, 'f4').reshape(2, H, W)
    g = np.full((H, W), np.nan, 'f4')
    g[1:-1, 1:-1] = np.fromfile(ground, 'f4').reshape(H - 2, W - 2)
    b, r = n6 >= 2, R > 0
    missing = b & (nd.maximum_filter(R, 3) < y6 - OFF) & (y6 - g > 2)
    seen = np.where(b, y6, 0) if strict else np.where(n > 0, top, 0)
    gone = r & (n > 0) & (R - g > OFF) & (nd.maximum_filter(seen, 3) < nd.minimum_filter(np.where(r, R, 0), 3) - OFF)
    return nd.binary_opening(missing), nd.binary_opening(gone), R, own, np.where(b, y6, np.where(n > 0, top, np.nan)), g


def places(mask, value, own, known=()):
    out = []
    L, _ = nd.label(mask, np.ones((3, 3)))
    for k, s in enumerate(nd.find_objects(L), 1):
        c = L[s] == k
        a = int(c.sum())
        if a < LEAST:
            continue
        z, x = np.argwhere(c).mean(0) + (s[0].start - H / 2, s[1].start - W / 2)
        why = next((q['why'] for q in known if np.hypot(q['at'][0] - x, q['at'][1] - z) < q.get('r', 6)), None)
        o = np.unique(own[s][c], return_counts=True)
        out.append(dict(m2=a, x=round(x), z=round(z), off=round(float(np.nanmedian(value[s][c])), 1), house=int(o[0][o[1].argmax()]) - 1, why=why))
    return sorted(out, key=lambda q: (-q['m2'], q['x']))


def samples(M_known, folder, out):
    """What test/roofs-laser.test.js compares the game with: every third metre of the map, i16 decimetres: buildings (0 = none, an edge, or a
    place meant so), then the highest solid thing within a metre."""
    n6, y6, n, top = laser(folder)
    b = n6 >= 2
    k = np.zeros((H, W), bool)
    for q in M_known:
        r = int(q.get('r', 6)) + 4
        x, z = int(q['at'][0] + W / 2), int(q['at'][1] + H / 2)
        k[max(0, z - r):z + r, max(0, x - r):x + r] = True
    whole = nd.binary_erosion(b, np.ones((3, 3))) & ~k                          # (not on an edge)
    v = np.where(whole, y6, 0)[1::3, 1::3]
    t = np.where((n > 0) & ~k, nd.maximum_filter(np.where(n > 0, top, -np.inf), 3), 0)[1::3, 1::3]
    with gzip.GzipFile(out, 'wb', mtime=0) as f:
        f.write(np.stack([np.round(v * 10), np.round(t * 10)]).astype('<i2').tobytes())


def main():
    A = argparse.ArgumentParser()
    A.add_argument('laser'), A.add_argument('roofs'), A.add_argument('ground'), A.add_argument('--lines', type=int, default=40), A.add_argument('--json')
    A.add_argument('--samples', help='write the heights for the test (pipeline/buildings/laser_roofs.bin.gz)')
    A.add_argument('--all', action='store_true'), A.add_argument('--strict', action='store_true')
    a = A.parse_args()
    K = json.load(open(KNOWN)) if os.path.exists(KNOWN) else {}
    M, G, R, own, y, g = compare(a.laser, a.roofs, a.ground, a.strict)
    if a.samples:
        samples(K.get('missing', []) + K.get('gone', []), a.laser, a.samples)
    out = {}
    for name, mask, v in (('missing', M, y - np.where(R > 0, R, g)), ('gone', G, R - y)):
        q = places(mask, v, own, K.get(name, ()))
        out[name], left = q, [p for p in q if a.all or not p['why']]
        meant = [p for p in q if p['why']]
        print(f"{name}: {len(left)} places, {sum(p['m2'] for p in left)} m2" + ('' if a.all else f" (and {len(meant)} meant so, {sum(p['m2'] for p in meant)} m2)"))
        for p in left[:a.lines]:
            print(f"  {p['m2']:5d} m2 {p['off']:+6.1f} m  ({p['x']}, {p['z']})  " + (f"house {p['house']}" if p['house'] >= 0 else 'model' if p['house'] < -1 else 'no house') + (f"  {p['why']}" if p['why'] else ''))
    if a.json:
        out['hidden'] = json.load(open(a.roofs + '.json'))['parts']           # (what models by hand take away of a block: laser_parts.py keeps off)
        json.dump(out, open(a.json, 'w'))


if __name__ == '__main__':
    main()
