#!/usr/bin/env python3
"""Fill the hollows the 2 m survey makes of an open stairwell (w15).

    .venv/bin/python pipeline/terrain/level_wells.py [--dry]

Last step of condition_corridors.py, and runnable on its own on the shipped height.bin (idempotent: a full bake moves
some 1500 cells elsewhere on every run, this moves only the cells round the wells). For every cut of
pipeline/metro/wells.py with `level` = m: the grid cells within m metres of its footprint rise to the surveyed ground
(data-raw/terrain/height.orig.bin), which is itself filled with the harmonic surface through its surroundings on the
cells the pit has blurred (BLUR m round the footprint). Nothing is ever lowered. The pit itself is cut out of the ground when it is
drawn (src/world/terrain/ground-shader.js), its walls follow this ground.
"""
import json
import os
import subprocess
import sys

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'metro'))
from wells import STAIRWELLS  # noqa: E402

BLUR = 2.5
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')


def distance(w, x, z):
    """Metres from the footprint of a cut (0 inside)."""
    a, b = np.array(w['a']), np.array(w['b'])
    L = np.hypot(*(b - a)); t = (b - a) / L
    u, v = (x - a[0]) * t[0] + (z - a[1]) * t[1], (z - a[1]) * t[0] - (x - a[0]) * t[1]
    return np.hypot(np.maximum(np.maximum(-u, u - L), 0), np.maximum(np.abs(v) - w['w'] / 2, 0))


def level_wells(H, meta, log=print):
    """H (rows x cols, metres) with the hollows filled; [(name, i, j, before, after)] of the cells that rose."""
    H = H.copy(); moved = []
    q = np.fromfile(os.path.join(ROOT, 'data-raw', 'terrain', 'height.orig.bin'), '<u2').reshape(H.shape)
    survey = meta['offset'] + q.astype(np.float64) * meta['scale']
    groups = {}
    for w in STAIRWELLS:
        if w.get('level'):
            groups.setdefault(w.get('group', w['name']), []).append(w)
    for name, ws in groups.items():
        P = np.array([p for w in ws for p in (w['a'], w['b'])]); m = max(w['level'] for w in ws) + max(w['w'] for w in ws) + 6
        i0, i1 = (int(v) for v in ((P[:, 0].min() - m - meta['x0']) // meta['res'], (P[:, 0].max() + m - meta['x0']) // meta['res']))
        j0, j1 = (int(v) for v in ((P[:, 1].min() - m - meta['z0']) // meta['res'], (P[:, 1].max() + m - meta['z0']) // meta['res']))
        jj, ii = np.mgrid[j0:j1 + 1, i0:i1 + 1]
        x, z = meta['x0'] + ii * meta['res'], meta['z0'] + jj * meta['res']
        old = H[j0:j1 + 1, i0:i1 + 1].copy()
        d = np.min([distance(w, x, z) for w in ws], axis=0)
        S, pit = np.min([distance(w, x, z) - w['level'] for w in ws], axis=0) <= 0, d <= BLUR
        raw = survey[j0:j1 + 1, i0:i1 + 1]
        h = np.where(pit, np.median(raw[~pit]), raw)
        for _ in range(3000):
            n = h.copy(); n[1:-1, 1:-1] = (h[:-2, 1:-1] + h[2:, 1:-1] + h[1:-1, :-2] + h[1:-1, 2:]) / 4
            h = np.where(pit, n, raw)
        new = np.where(S & (h > old + 0.02), h, old)
        new = np.round((new - meta['offset']) / meta['scale']) * meta['scale'] + meta['offset']
        up = new > old + 0.005
        H[j0:j1 + 1, i0:i1 + 1] = np.where(up, new, old)
        moved += [(name, int(a), int(b), round(float(c), 2), round(float(d), 2)) for a, b, c, d in zip(ii[up], jj[up], old[up], new[up])]
        log(f'level {name}: {int(up.sum())} cells raised, up to {float((new - old).max()):.2f} m, ground {new[S].min():.2f}-{new[S].max():.2f}')
    return H, moved


def main():
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    p = os.path.join(OUT, 'height.bin')
    q = np.fromfile(p, '<u2').reshape(meta['rows'], meta['cols'])
    H, moved = level_wells(meta['offset'] + q.astype(np.float64) * meta['scale'], meta)
    if '--cells' in sys.argv:
        for n, i, j, a, b in moved:
            print(f"{n}\t{meta['x0'] + i * meta['res']:.0f}\t{meta['z0'] + j * meta['res']:.0f}\t{a:.2f}\t{b:.2f}")
    if '--dry' in sys.argv or not moved:
        return
    np.round((H - meta['offset']) / meta['scale']).astype('<u2').tofile(p)
    subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')], cwd=ROOT, check=True)


if __name__ == '__main__':
    main()
