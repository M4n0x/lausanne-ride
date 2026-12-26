#!/usr/bin/env python3
"""The gravel heaps of the Sagrave at Ouchy and what lies in its bins, from the laser survey -> src/world/sagrave/heaps.js (committed; no step of the rebuild)

  .venv/bin/python pipeline/sagrave/heaps.py points.npy     rows x, z, height, class of swissSURFACE3D 2025 (swisstopo, open data) round the yard

Two grids in the yard's own frame (src/world/sagrave/plan.js: u along the quay, v towards the lake), 1 m apart. Every corner takes a low share of the
points within 0.75 m: jibs and grabs over a heap do not count. Where lorries, bins and cranes stand there is no heap."""
import pathlib
import sys

import numpy as np
from scipy import ndimage as ndi

O, U, V = np.array([-1088.1, 560.1]), np.array([.7364, .6766]), np.array([-.6766, .7364])
ABC = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
STEP, NONE = .12, '.'
# u0, v0, u1, v1: vehicles, bins, hopper, cranes, walls, office
KEEP = [(8, 12.4, 18.5, 17), (26, 0, 62, 4.6), (51, 15, 58.5, 24), (60, 15, 72, 19.5), (78, 17, 86, 25), (53, 24.5, 118, 32.6), (44, 40.5, 59, 50), (128, 40.5, 143, 50),
        (27, 41, 34, 50), (146, 40.5, 154.5, 48.2), (64, 0, 110, 13.5), (0, 0, 180, 8.8), (0, 48.6, 180, 60), (96, 18, 104, 24)]


def grid(p, u0, u1, v0, v1, share):
    out = np.full((v1 - v0 + 1, u1 - u0 + 1), np.nan)
    from scipy.spatial import cKDTree
    t = cKDTree(p[:, :2])
    for j in range(out.shape[0]):
        for i in range(out.shape[1]):
            k = t.query_ball_point((u0 + i, v0 + j), .75)
            if len(k) > 4:
                out[j, i] = np.percentile(p[k, 2], share)
    bad = np.isnan(out)
    return out[tuple(ndi.distance_transform_edt(bad, return_distances=False, return_indices=True))]


def code(h, base, on):
    q = np.clip(np.round((h - base) / STEP), 0, len(ABC) - 1).astype(int)
    return [''.join(ABC[q[j, i]] if on[j, i] else NONE for i in range(q.shape[1])) for j in range(q.shape[0])]


def main():
    a = np.load(sys.argv[1], mmap_mode='r')[:, :4]
    d = np.asarray(a[:, :2]) - O
    p = np.c_[d @ U, d @ V, a[:, 2]]
    p = p[(p[:, 0] > -3) & (p[:, 0] < 184) & (p[:, 1] > 5) & (p[:, 1] < 54)]
    g = grid(p, 0, 180, 8, 50, 20)
    uu, vv = np.meshgrid(np.arange(0, 181), np.arange(8, 51))
    mask = np.zeros(g.shape, bool)
    for u0, v0, u1, v1 in KEEP:
        mask |= (uu > u0) & (uu < u1) & (vv > v0) & (vv < v1)
    # the level of the yard: low ground 6 m round, smooth
    low = np.where(mask, np.nan, g)
    low = np.where(np.isnan(low), np.nanmedian(low), low)
    base = ndi.gaussian_filter(ndi.minimum_filter(low, 13), 4)
    on = (g - base > .45) & ~mask
    lab, n = ndi.label(on)
    size = ndi.sum(on, lab, range(1, n + 1))
    on = np.isin(lab, 1 + np.flatnonzero(size >= 14))
    on = ndi.binary_dilation(on) & ~mask                         # one ring more: the foot of the heap, under the ground of the game
    foot = on & ~ndi.binary_erosion(on, border_value=0)
    g = ndi.gaussian_filter(np.where(mask, base, g), .5)
    g = np.where(foot & (g - base < .8), base - .25, g)
    yard = code(g, 372.4, on)
    b = grid(p[(p[:, 0] > 54.2) & (p[:, 0] < 116.7) & (p[:, 1] > 25.7) & (p[:, 1] < 32)], 54, 117, 25, 32, 25)
    bins = code(b, 376.0, np.ones_like(b, bool))
    out = ['// Made by pipeline/sagrave/heaps.py from the laser survey of 2025 (swissSURFACE3D, swisstopo): heights in steps of `step` over `base`, one sign per metre, . = no heap.',
           f"export const ABC = '{ABC}';"]
    for name, u, v, bs, rows in (('YARD', 0, 8, 372.4, yard), ('BINS', 54, 25, 376.0, bins)):
        out.append(f'export const {name} = {{ u: {u}, v: {v}, base: {bs}, step: {STEP}, rows: [')
        out += [f"  '{r}'," for r in rows] + ['] };']
    f = pathlib.Path(__file__).resolve().parents[2] / 'src/world/sagrave/heaps.js'
    f.write_text('\n'.join(out) + '\n')
    print('corners', int(on.sum()), 'highest', round(float(g[on].max()), 1), f.stat().st_size, 'bytes')


main()
