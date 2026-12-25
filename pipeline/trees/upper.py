#!/usr/bin/env python3
"""Shrubs on the edge of a terrace that measure.py put at the foot of its wall (w19): moves them up in measured.json.gz.

    GREENS_RAW=<folder of rasters.py> .venv/bin/python pipeline/trees/upper.py       # about 2 s; a second run changes nothing

A hedge on a garden leans out over the drive below. Its middle lies over the drive, so it became a conifer of nine metres before the garage door (report 28).
The laser tells: below such a plant there is not a leaf between the drive and the level of the garden. Only where the plant is lower over the terrace than
one and a half times the step: a tall tree at the foot of a low wall may well have its first leaves as high as the wall."""
import gzip, json, os, pathlib
import numpy as np

ROOT, RAW = pathlib.Path(__file__).resolve().parents[2], pathlib.Path(os.environ['GREENS_RAW'])
X0, Z0, C, NX = -1260., -1510., 5., 504          # the cells of veg.npy (rasters.py)
STEP, BACK, LEAST = 2.5, 0.75, 2.0               # m: the least step, how far behind it a stem stands, and the lowest plant that is a tree (the bushes have the rest)


def main():
    file = ROOT / 'pipeline/trees/measured.json.gz'; trees = json.loads(gzip.decompress(file.read_bytes()))
    G, P, O = np.load(RAW / 'G.npy'), np.load(RAW / 'veg.npy', mmap_mode='r'), np.load(RAW / 'veg-off.npy')
    yy, xx = np.mgrid[-32:33, -32:33] * .5; out, up = [], []
    for t in trees:
        x, z, h, r = t[:4]; i, j = int((x + 1250) * 2), int((z + 1500) * 2); out.append(t)
        if not (34 <= i < 4966 and 34 <= j < 5966): continue
        n = int(np.ceil((min(r, 11.5) + 3) * 2)); g = G[j - n:j + n + 1, i - n:i + n + 1]; q = slice(32 - n, 32 + n + 1); d = np.hypot(xx[q, q], yy[q, q]); s = g[n, n]
        high = (g > s + STEP) & (d <= r + 1.5)
        if high.sum() < 8: continue
        span = lambda v, k: slice(int((v - r - k) // C), int((v + r - k) // C) + 1)
        a, b = span(x, X0), span(z, Z0); p = np.concatenate([np.asarray(P[O[k * NX + a.start]:O[k * NX + a.stop]]) for k in range(b.start, b.stop)])
        p = p[np.hypot(p[:, 0] - x, p[:, 1] - z) <= r]
        under = p[G[((p[:, 1] + 1500) * 2).astype(int), ((p[:, 0] + 1250) * 2).astype(int)] < s + 1, 2]
        level = float(np.median(g[high])); tall = float(p[:, 2].max()) - level if len(p) else 0
        if len(under) < 8 or abs(np.percentile(under, 5) - level) > 1 or tall > 1.5 * (level - s): continue
        if tall < LEAST: up.append(t[:3]); out.pop(); continue
        # the nearest place on the terrace with BACK m of it all round
        k = int(BACK * 2 + .5); near = np.abs(g - level) < 1; room = near.copy()
        for a in range(-k, k + 1):
            for b in range(-k, k + 1): room &= np.roll(near, (a, b), (0, 1))
        room[:k] = room[-k:] = False; room[:, :k] = room[:, -k:] = False
        if not room.any(): continue
        m = np.argmin(np.where(room, d, 99)); dx, dz = xx[q, q].ravel()[m], yy[q, q].ravel()[m]
        if np.hypot(dx, dz) > r + 2.5: continue
        up.append(t[:3]); out[-1] = [round(x + dx, 1), round(z + dz, 1), round(tall, 1), round(min(r, .6 * tall + .6), 1)] + t[4:]
    file.write_bytes(gzip.compress(json.dumps(out, separators=(',', ':')).encode(), 9, mtime=0))
    print(len(up), 'plants stand on the terrace now,', len(trees) - len(out), 'of them too low for a tree'); return up, out


if __name__ == '__main__':
    main()
