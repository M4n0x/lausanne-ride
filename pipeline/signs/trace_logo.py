#!/usr/bin/env python3
"""A bitmap logo (flat colours) as vector outlines, for logos.mjs:
   .venv/bin/python -I pipeline/signs/trace_logo.py in.png out.svg [--crop x0,y0,x1,y1 in shares] [--colours N] [--drop #rrggbb …]
`--drop`: background colours that are not part of the mark. The outlines are the owner's mark, as the bitmap is: the
file goes into logos/.gitignore, its source into logos/sources.json."""
import argparse
import re

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from shapely.geometry import Polygon

WIDTH = 1400


def rings(field, level=0.5):
    """Closed contours of field >= level (marching squares, linear interpolation)."""
    f = np.pad(field, 1)
    b = f >= level
    code = b[:-1, :-1] * 1 + b[:-1, 1:] * 2 + b[1:, 1:] * 4 + b[1:, :-1] * 8
    seg = {1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)], 5: [(3, 2), (1, 0)], 6: [(0, 2)], 7: [(3, 2)], 8: [(2, 3)],
           9: [(2, 0)], 10: [(0, 3), (2, 1)], 11: [(2, 1)], 12: [(1, 3)], 13: [(1, 0)], 14: [(0, 3)]}
    nxt, pos = {}, {}

    def edge(r, c, e):
        (r0, c0), (r1, c1) = {0: ((r, c), (r, c + 1)), 1: ((r, c + 1), (r + 1, c + 1)), 2: ((r + 1, c), (r + 1, c + 1)),
                              3: ((r, c), (r + 1, c))}[e]
        k = (r0, c0, r1, c1)
        if k not in pos:
            a, z = f[r0, c0], f[r1, c1]
            t = (level - a) / (z - a)
            pos[k] = (c0 + t * (c1 - c0) - 1, r0 + t * (r1 - r0) - 1)
        return k

    for r, c in zip(*np.nonzero((code > 0) & (code < 15))):
        for a, z in seg[int(code[r, c])]:
            nxt.setdefault(edge(r, c, a), []).append(edge(r, c, z))
    out = []
    while nxt:
        k0 = next(iter(nxt))
        k, ring = k0, []
        while k in nxt:
            n = nxt[k].pop()
            if not nxt[k]:
                del nxt[k]
            ring.append(pos[k])
            k = n
        if len(ring) > 7:
            out.append(ring)
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'), ap.add_argument('dst')
    ap.add_argument('--crop'), ap.add_argument('--colours', type=int, default=3), ap.add_argument('--drop', nargs='*', default=[])
    a = ap.parse_args()
    im = Image.open(a.src).convert('RGBA')
    if a.crop:
        s = [float(v) for v in a.crop.split(',')]
        im = im.crop((int(s[0] * im.width), int(s[1] * im.height), int(s[2] * im.width), int(s[3] * im.height)))
    im = im.resize((WIDTH, max(1, round(im.height * WIDTH / im.width))), Image.LANCZOS)
    px = np.asarray(im).astype(float)
    rgb, al = px[..., :3], px[..., 3] / 255
    solid = al > 0.9
    # palette: the most frequent colours that are clearly different from each other
    q = (rgb[solid] // 12).astype(int)
    keys, n = np.unique(q, axis=0, return_counts=True)
    drop = [np.array([int(d.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)], float) for d in a.drop]
    pal = list(drop)
    for i in np.argsort(-n):
        c = np.median(rgb[solid][(q == keys[i]).all(1)], axis=0)
        if all(np.linalg.norm(c - p) > 70 for p in pal):
            pal.append(c)
        if len(pal) == len(drop) + a.colours or n[i] < 0.002 * n.sum():
            break
    near = np.argmin([np.linalg.norm(rgb - p, axis=2) for p in pal], axis=0)
    paths = []
    for k in range(len(drop), len(pal)):
        parts = []
        for ring in rings(gaussian_filter((near == k) * al, 0.8)):
            p = Polygon(ring)
            if p.area < 14:
                continue
            xy = list(p.exterior.simplify(0.35).coords)[:-1]
            parts.append('M' + 'L'.join(f'{x:.1f} {y:.1f}' for x, y in xy) + 'Z')
        if parts:
            hexc = '#%02x%02x%02x' % tuple(int(round(v)) for v in pal[k])
            paths.append(f'<path fill="{hexc}" fill-rule="evenodd" d="{"".join(parts)}"/>')
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {im.width} {im.height}">' + ''.join(paths) + '</svg>\n'
    open(a.dst, 'w').write(re.sub(r'\.0(?=[ LZ])', '', svg))
    print(a.dst.rsplit('/', 1)[-1], len(svg), 'B', [p[13:20] for p in paths])


if __name__ == '__main__':
    main()
