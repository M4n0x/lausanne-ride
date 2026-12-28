#!/usr/bin/env python3
"""Ground under the tram on the Rue de Genève (w20).

    .venv/bin/python pipeline/terrain/tram_bed.py [--dry]

Last step of condition_corridors.py, and runnable on its own on the shipped height.bin (a second run leaves the bed as it is and eases the lanes beside it once more).
The laser of 2025 flew over the building site: trenches and heaps of up to a metre where the bed of the tracks lies today, and the rails went up and down
with them. A track cannot do that. So the two tracks get one bed: level lengthwise as far as the ground of 50 m of street says (heaps and holes do not count),
hardly tilted, and beyond its edge the ground runs into that of the lanes over EASE metres. Tracks in x and z come from the map (metro.json).
"""
import json
import os
import subprocess
import sys

import numpy as np
import shapely
from shapely.geometry import LineString

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'data', 'terrain')
HALF = 1.75        # m from the middle of a track to the edge of the slab
FULL = 2.0         # m beyond the edge: the corners of every triangle that reaches under the slab
EASE = 3.0         # m from there on back to the ground as it is
SPAN = 26.0        # m of street before and after that say how high the bed lies
TILT = 0.02        # m per m at most, across
DEEP = 1.2         # m: what lies farther off is another level (a ramp, a yard behind a wall)


def tracks():
    with open(os.path.join(ROOT, 'public', 'data', 'metro', 'metro.json')) as f:
        line = next(q for q in json.load(f)['lines'] if q['id'] == 't5')
    for t in line['tracks']:
        p = np.asarray(t['pts'], float).reshape(-1, 3)
        ok = (np.abs(p[:, 0]) < 1255) & (np.abs(p[:, 1]) < 1505) & np.array([bool(f & 1) and not f & 6 for f in t['flags']])
        k = np.flatnonzero(ok)
        if len(k) > 1:
            yield p[k[0]:k[-1] + 1, :2]


def lay(H, meta, log=print):
    """The height field H (rows, cols) with one even bed under the two tracks."""
    H = H.copy()
    res, x0, z0 = meta['res'], meta['x0'], meta['z0']
    T = [LineString(p) for p in tracks()]
    bed = shapely.union_all([t.buffer(HALF, cap_style='flat') for t in T]).buffer(1.2).buffer(-1.2)
    main = max(T, key=lambda t: t.length)
    a, b, c, d = bed.buffer(FULL + EASE + res).bounds
    i0, i1 = max(0, int((a - x0) // res)), min(H.shape[1], int((c - x0) // res) + 2)
    j0, j1 = max(0, int((b - z0) // res)), min(H.shape[0], int((d - z0) // res) + 2)
    X, Z = np.meshgrid(x0 + res * np.arange(i0, i1), z0 + res * np.arange(j0, j1))
    P = shapely.points(X, Z)
    off = shapely.distance(bed, P)
    near = off <= FULL + EASE
    p, h, off = P[near], H[j0:j1, i0:i1][near], off[near]
    # along the street and across it, from the middle between the tracks
    s = shapely.line_locate_point(main, p)
    q0, q1 = shapely.line_interpolate_point(main, np.clip(s - 1, 0, main.length)), shapely.line_interpolate_point(main, np.clip(s + 1, 0, main.length))
    tx, tz = shapely.get_x(q1) - shapely.get_x(q0), shapely.get_y(q1) - shapely.get_y(q0)
    l = np.hypot(tx, tz)
    on = shapely.line_interpolate_point(main, s)
    u = ((shapely.get_x(p) - shapely.get_x(on)) * -tz + (shapely.get_y(p) - shapely.get_y(on)) * tx) / l
    u -= np.median(u[off == 0])
    at = np.arange(0, main.length + 1, 1.0)
    mid, tilt = np.zeros(len(at)), np.zeros(len(at))
    for k, s0 in enumerate(at):
        m = np.abs(s - s0) < SPAN
        e, v = s[m] - s0, u[m]
        A = np.c_[np.ones(m.sum()), e / SPAN, (e / SPAN) ** 2, v]
        w0 = (1 - (np.abs(e) / SPAN) ** 3) ** 3 * np.where(off[m] <= 0.5, 1.0, 0.5)
        w = w0
        for _ in range(12):
            r = np.sqrt(w)[:, None]
            f = np.linalg.lstsq(np.r_[A * r, [[0, 0, 0, 6.0]]], np.r_[h[m] * r[:, 0], 0.0], rcond=None)[0]
            g = h[m] - A @ f
            w = w0 * np.clip(1 - (g / 0.45) ** 2, 0, 1) ** 2 + 1e-6
        mid[k], tilt[k] = f[0], np.clip(f[3], -TILT, TILT)
    core = np.exp(-0.5 * (np.arange(-12, 13) / 5.0) ** 2)
    core /= core.sum()
    mid = np.interp(at, at, mid) - np.polyval(line := np.polyfit(at, mid, 1), at)       # (smoothed without its slope: the ends stay where they are)
    mid = np.convolve(np.pad(mid, 12, 'edge'), core, 'valid') + np.polyval(line, at)
    tilt = np.convolve(np.pad(tilt, 12, 'edge'), core, 'valid')
    want = np.interp(s, at, mid) + np.interp(s, at, tilt) * u
    w = np.clip(1 - (off - FULL) / EASE, 0, 1)
    w = w * w * (3 - 2 * w)
    w[(np.abs(want - h) > DEEP) & (off > 0.5)] = 0
    new = h + (want - h) * w
    H[j0:j1, i0:i1][near] = new
    log(f'bed of the tram: {int((np.abs(new - h) >= 0.02).sum())} corners, {float((new - h).min()):+.2f} to {float((new - h).max()):+.2f} m')
    return H


def main():
    with open(os.path.join(OUT, 'meta.json')) as f:
        meta = json.load(f)
    H = meta['offset'] + np.fromfile(os.path.join(OUT, 'height.bin'), '<u2').reshape(meta['rows'], meta['cols']) * meta['scale']
    N = lay(H, meta)
    if '--dry' in sys.argv:
        return
    np.clip(np.round((N - meta['offset']) / meta['scale']), 0, 65535).astype('<u2').tofile(os.path.join(OUT, 'height.bin'))
    subprocess.run(['node', os.path.join(ROOT, 'pipeline', 'terrain', 'encode_height.mjs')], check=True)


if __name__ == '__main__':
    main()
