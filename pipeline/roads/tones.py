#!/usr/bin/env python3
"""How pale the asphalt lies, street by street, off the aerial photo -> public/data/roads/tones.bin.gz

  .venv/bin/python -W ignore pipeline/roads/tones.py [--photo data-raw/swissimage10] [--look out.png]        (pipeline/cover/relight.py does it along with the yards)

A street laid last year is nearly black, an old one pale grey: nine in ten lie between 0.7 and 1.5 times the median of all carriageways, and the median is what
the game draws (src/world/roads/index.js TARGET). One byte for each 2 m cell of the terrain's grid: 100 x that ratio. A street is measured
along its line, in the sun, without its cars and white lines, and has one tone from joint to joint (pavements.py `joints`); squares and car parks have the tone
that is most frequent about each cell, so that the cars on them do not count. Where nothing can be seen (trees, tunnels) the next measured piece goes on."""
import argparse
import gzip
import json
import math
import os
import struct
import sys

import numpy as np
import shapely
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pavements import ROOT, Tones, along, joints  # noqa: E402

DATA = os.path.join(ROOT, 'public', 'data')
OUT = os.path.join(DATA, 'roads', 'tones.bin.gz')
STREETS = ['track', 'service', 'busway', 'living_street', 'residential', 'unclassified', 'tertiary_link', 'tertiary', 'secondary_link', 'secondary', 'primary_link', 'primary',
           'trunk_link', 'trunk', 'motorway_link', 'motorway']           # the later one lies on top where two meet
STONE = {'sett', 'cobblestone', 'unhewn_cobblestone', 'paving_stones', 'concrete:plates', 'stone', 'grass_paver', 'gravel', 'fine_gravel', 'compacted', 'pebblestone', 'dirt',
         'ground', 'earth', 'unpaved', 'grass', 'wood', 'metal', 'concrete'}
DARK, PALE = 0.6, 1.65                          # beyond: the rim of a shadow, a white roof
BESIDE = 6                                      # m beside the asphalt: further off nothing asks for a tone
STEP = 4                                        # per cent: finer than this nobody sees


def asphalt_squares(path, shape, x0, z0):
    """the cells under the squares and car parks of asphalt (areas.bin.gz, its format: build_roads.py write_areas)"""
    raw = gzip.open(path).read()
    n, = struct.unpack_from('<i', raw)
    head, at, mask = struct.unpack_from(f'<{3 * n}i', raw, 4), 4 + 12 * n, np.zeros(shape, bool)
    for g in range(n):
        mat, nv, nt = head[3 * g:3 * g + 3]
        v = np.frombuffer(raw, '<i2', 2 * nv, at).reshape(-1, 2) / 20
        at += (4 * nv + 3) & ~3
        t = np.frombuffer(raw, '<u4', 3 * nt, at).reshape(-1, 3)
        at += 12 * nt
        if mat != 1:
            continue
        for p in v[t]:                                                  # (cut at the terrain's grid lines: every triangle lies in one cell)
            c = p.mean(0)
            i, j = int((c[0] - x0) / 2), int((c[1] - z0) / 2)
            if 0 <= i < shape[1] and 0 <= j < shape[0]:
                mask[j, i] = True
    return mask


def measure(folder, pieces=()):
    """pieces: [(outline, tone)] of asphalt beside the streets, seen in the sun: where a drive cannot be seen, its yard says what it is like"""
    meta = json.load(open(os.path.join(DATA, 'terrain', 'meta.json')))
    W, H, x0, z0 = meta['cols'], meta['rows'], meta['x0'] - 1, meta['z0'] - 1
    T = Tones(folder)
    T.street = json.load(open(os.path.join(ROOT, 'pipeline', 'roads', 'pavements.json')))['street']
    ways = [w for w in json.load(open(os.path.join(DATA, 'roads', 'roads.json')))['ways'] if w['kind'] in STREETS and w.get('surface') not in STONE and not w.get('area')]
    tone, rank, drawn, seen, metres = np.zeros((H, W)), np.full((H, W), -1.0), np.zeros((H, W), bool), 0, 0
    for w in sorted(ways, key=lambda w: STREETS.index(w['kind'])):
        s, x, z, u = along(w['pts'], 1.0)
        if len(s) < 3 or w['tunnel']:
            continue
        left = right = np.full(len(s), w['width'] / 2)
        if w.get('e'):
            e = np.array(w['e'], float).reshape(-1, 5)
            left, right = (np.interp(s * 10, e[:, 0], e[:, c]) / 100 for c in (1, 2))
        f = np.linspace(.12, .88, 9)[:, None]
        t = f * (left + right) - left
        X, Z = x - u[:, 1] * t, z + u[:, 0] * t
        q, _, sun, _ = T.at(X, Z)
        q2, _, sun2, _ = T.at(X + .5 * u[:, 0], Z + .5 * u[:, 1])
        q, sun = np.r_[q, q2], np.r_[sun, sun2]
        N = -(-len(s) // 2)
        v, c = np.zeros(N), np.zeros(N)
        for k in range(N):
            g = q[:, 2 * k:2 * k + 2][sun[:, 2 * k:2 * k + 2]]
            c[k] = len(g) if len(g) > .4 * 2 * 9 * (min(len(s), 2 * k + 2) - 2 * k) else 0          # (the rim of a shadow is no tone)
            v[k] = math.log(np.median(g) / T.street) if len(g) else 0
        runs = [(a * 2, b * 2, math.exp(m)) for a, b, m in joints(v, c, 2, least=14) if m is not None and DARK < math.exp(m) < PALE]
        metres += s[-1]
        seen += sum(min(len(s), b) - a for a, b, _ in runs)
        r = [min(runs, key=lambda q: max(q[0] - k, k - q[1] + 1, 0))[2] if runs else None for k in range(len(s))]
        # its cells: on the carriageway and a little beside it; the nearer to the middle of a street the surer
        order = STREETS.index(w['kind']) + (20 if w['bridge'] or (w.get('layer') or 0) > 0 else 0)
        for k in range(len(s)):
            hw = max(left[k], right[k]) + 1.5
            i = np.arange(max(0, int((x[k] - hw - x0) / 2)), min(W, int((x[k] + hw - x0) / 2) + 1))
            j = np.arange(max(0, int((z[k] - hw - z0) / 2)), min(H, int((z[k] + hw - z0) / 2) + 1))
            if not len(i) or not len(j):
                continue
            dx, dz = x0 + 2 * i[None] + 1 - x[k], z0 + 2 * j[:, None] + 1 - z[k]
            d = np.hypot(dx, dz)
            here = order + 1 - np.minimum(d / hw, 1)
            part = np.ix_(j, i)
            drawn[part] |= d < hw
            if not runs:
                continue
            take = (d < hw) & (here > rank[part])
            tone[part] = np.where(take, r[k], tone[part])
            rank[part] = np.where(take, here, rank[part])

    # squares and car parks: the most frequent tone within 7 m
    lots = asphalt_squares(os.path.join(DATA, 'roads', 'areas.bin.gz'), (H, W), x0, z0) & (rank < 0)
    J, I = np.nonzero(lots)
    off = np.array([(a, b) for a in (.25, .75, 1.25, 1.75) for b in (.25, .75, 1.25, 1.75)])
    q, _, sun, _ = T.at(x0 + 2 * I[:, None] + off[None, :, 0], z0 + 2 * J[:, None] + off[None, :, 1])
    B = 26
    k = np.floor((np.log(np.maximum(q, 1e-3) / T.street) - math.log(.5)) / .06).astype(int)
    ok = sun & (k >= 0) & (k < B)
    bars = np.zeros((B, H, W), np.float32)
    np.add.at(bars, (k[ok], np.repeat(J, 16).reshape(-1, 16)[ok], np.repeat(I, 16).reshape(-1, 16)[ok]), 1)
    bars = ndimage.uniform_filter(bars, (3, 7, 7), mode='constant')
    best, sure = bars.argmax(0), bars.sum(0) * 147 > 60 * 3
    there = lots & sure & (best > 0) & (best < B - 1)
    m = .5 * np.exp((best + .5) * .06)
    m[~there] = np.nan
    m = calm(m, there)
    ok = there & (m > DARK) & (m < PALE)
    tone[ok] = m[ok]
    known = (rank >= 0) | ok
    for g, t in pieces:
        x1, z1, x2, z2 = g.bounds
        i, j = np.arange(max(0, int((x1 - x0) / 2)), min(W, int((x2 - x0) / 2) + 1)), np.arange(max(0, int((z1 - z0) / 2)), min(H, int((z2 - z0) / 2) + 1))
        if DARK < t < PALE and len(i) and len(j):
            part = np.ix_(j, i)
            take = shapely.contains_xy(g, x0 + 2 * i[None] + 1, z0 + 2 * j[:, None] + 1) & ~known[part]
            tone[part] = np.where(take, t, tone[part])
            known[part] |= take

    # beside the streets the next tone goes on, so that every corner and mouth has one; a street nobody can see takes the nearest, at 60 m the usual one
    d, (jj, ii) = ndimage.distance_transform_edt(~known, return_indices=True)
    out = 1 + (tone[jj, ii] - 1) * np.clip((60 - 2 * d) / 45, 0, 1)
    need = ndimage.distance_transform_edt(~(known | drawn | lots)) * 2 < BESIDE
    out = np.where(need, 100 + STEP * np.round(100 * (out - 1) / STEP), 0).astype(np.uint8)
    print('%d streets, %.1f km, %.0f %% of it seen; %d of %d cells of squares and car parks' % (len(ways), metres / 1000, 100 * seen / metres, ok.sum(), lots.sum()))
    return out, need


def calm(m, there):
    """a 5 x 5 median over the cells that have a tone"""
    pad = np.pad(m, 2, constant_values=np.nan)
    J, I = np.nonzero(there)
    win = np.stack([pad[J + a, I + b] for a in range(5) for b in range(5)])
    out = m.copy()
    out[J, I] = np.nanmedian(win, 0)
    return out


def pack(a, need):
    """each row as the difference to the one above; where no asphalt is near the row above goes on (nothing asks there, and it packs to nothing)"""
    a = a.copy()
    for j in range(len(a)):
        gap = ~need[j]
        a[j][gap] = a[j - 1][gap] if j else 100
    d = np.diff(a.astype(np.int16), axis=0, prepend=0).astype(np.uint8)
    return gzip.compress(struct.pack('<2i', a.shape[1], a.shape[0]) + d.tobytes(), 9, mtime=0)


def write(a, need, look=None):
    b, v = pack(a, need), a[need]
    with open(OUT, 'wb') as f:
        f.write(b)
    print('%d KB; 10 / 50 / 90 %%: %s' % (len(b) // 1024, np.percentile(v, (10, 50, 90)) / 100))
    if look:
        from PIL import Image
        Image.fromarray(np.where(need, np.clip((a.astype(float) - 50) * 2, 0, 255), 40).astype(np.uint8)).save(look)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo', default=os.path.join(ROOT, 'data-raw', 'swissimage10'))
    ap.add_argument('--look')
    o = ap.parse_args()
    write(*measure(o.photo), o.look)
