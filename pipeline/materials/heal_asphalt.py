#!/usr/bin/env python3
"""Takes the cracks out of the asphalt of yards and pavements (public/data/materials/ground-asphalt, Poly Haven asphalt_02, CC0).

    .venv/bin/python pipeline/materials/heal_asphalt.py <folder with the original albedo, normal, orm .webp> [--show mask.png]

The scan has one crack from edge to edge and some shorter ones; repeated every 3 m they drew black parallel lines over every pavement and yard of the town (w20).
A crack is what is much darker than its surroundings and long. Each is covered by a piece of the same scan from beside it, in all three maps alike, with a soft
edge and the brightness of its new place. By hand, once: the healed maps are in the repository.
"""
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy import ndimage as nd

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data', 'materials', 'ground-asphalt')
WIDE, SOFT = 9, 4       # px (1024 = 3 m): so far beyond the dark line it is replaced; the soft edge


def blur(a, s):
    return nd.gaussian_filter(a, s, mode='wrap')


def main():
    src = sys.argv[1]
    maps = {k: np.asarray(Image.open(os.path.join(src, k + '.webp')).convert('RGB')).astype(float) for k in ('albedo', 'normal', 'orm')}
    g = maps['albedo'].mean(2)
    dark = blur(g, 1.6) < 0.80 * blur(g, 40)
    # (the scan wraps: labels are made on three by three copies, and the middle one is kept)
    big = nd.binary_closing(np.tile(dark, (3, 3)), np.ones((9, 9)))
    lab, n = nd.label(big, np.ones((3, 3)))
    box = nd.find_objects(lab)
    long = np.array([False] + [max(b[0].stop - b[0].start, b[1].stop - b[1].start) > 42 for b in box])
    N = g.shape[0]
    crack = long[lab][N:2 * N, N:2 * N]
    mask = nd.binary_dilation(np.tile(crack, (3, 3)), iterations=WIDE)[N:2 * N, N:2 * N]
    if '--show' in sys.argv:
        Image.fromarray((mask * 255).astype('uint8')).save(sys.argv[sys.argv.index('--show') + 1])
    # one shift for all: the one that brings the fewest cracks along; what is still covered takes a second one
    out, todo = {k: v.copy() for k, v in maps.items()}, mask.copy()
    part = {k: N // len(v) for k, v in maps.items()}                                # (normal and orm are half as large)
    # the brightness of the surroundings, measured without the cracks
    near = {f: 1. - blur(nd.binary_dilation(mask, iterations=8).astype(float), 3).reshape(N // f, f, N // f, f).mean((1, 3)) + 1e-3 for f in set(part.values())}
    base = {k: np.dstack([blur(v[..., c] * near[part[k]], 34 / part[k]) / blur(near[part[k]], 34 / part[k]) for c in range(3)]) for k, v in maps.items()}
    for _ in range(4):
        if not todo.any():
            break
        best = min(((np.roll(mask, (dy, dx), (0, 1)) & todo).sum(), dy, dx) for dx in range(60, N - 60, 24) for dy in range(0, N, 128))
        free = todo & ~np.roll(mask, best[1:], (0, 1))
        w = np.clip(blur(nd.binary_dilation(free, iterations=SOFT).astype(float), SOFT) * 1.6, 0, 1)
        w = np.where(free, np.maximum(w, 0.999), w * ~todo)[..., None]
        for k, f in part.items():
            by, wk = (best[1] // f, best[2] // f), w.reshape(N // f, f, N // f, f, 1).mean((1, 3))
            there = np.roll(maps[k], by, (0, 1)) - np.roll(base[k], by, (0, 1)) + base[k]
            out[k] = out[k] * (1 - wk) + there * wk
        todo &= ~free
        print('moved by', best[1:], 'left', int(todo.sum()))
    # a stripe of dirt along a crack would be seen again every 3 m: most of the slow changes of brightness go
    q = out['albedo'].mean(2)
    out['albedo'] *= (np.clip(q.mean() / blur(q, 26), 0.8, 1.25) ** 0.75)[..., None]
    n = out['normal'] / 127.5 - 1
    out['normal'] = (n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-6) + 1) * 127.5
    for k, q in (('albedo', 77), ('normal', 84), ('orm', 84)):
        Image.fromarray(np.clip(np.round(out[k]), 0, 255).astype('uint8')).save(os.path.join(OUT, k + '.webp'), quality=q, method=6)
        print(k, os.path.getsize(os.path.join(OUT, k + '.webp')))
    lin = np.where(out['albedo'] / 255 <= 0.04045, out['albedo'] / 255 / 12.92, ((out['albedo'] / 255 + 0.055) / 1.055) ** 2.4).reshape(-1, 3).mean(0)
    p = os.path.join(OUT, 'source.json')
    with open(p) as f:
        d = json.load(f)
    d['meanAlbedoLinear'] = [round(float(v), 4) for v in lin]
    d['note'] = 'Ground detail layer (src/world/terrain/ground-shader.js); its cracks healed by pipeline/materials/heal_asphalt.py'
    with open(p, 'w') as f:
        json.dump(d, f, indent=1)
        f.write('\n')
    print('mean', d['meanAlbedoLinear'])


if __name__ == '__main__':
    main()
