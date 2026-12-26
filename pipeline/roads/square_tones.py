#!/usr/bin/env python3
"""The colour of every slab-paved square, from the aerial photo -> pipeline/roads/square_tones.json; build_roads.py puts it on the paving.

  .venv/bin/python pipeline/roads/square_tones.py [--photo data-raw/swissimage10]     measure again (about 20 s)
  .venv/bin/python pipeline/roads/square_tones.py --put                               only colour public/data/roads/areas.bin.gz anew

Stone is not one grey: the Place de la Navigation is cream, the Riponne mid grey. Photo: SWISSIMAGE 10 cm (swisstopo, open data), the
GeoTIFF tiles. A tone counts where at least 200 points lie in the sun; green points are left out (trees, planters).
Albedo = 0.72 x the photo's linear value: old asphalt (sRGB 137 there) is 0.18 in the game.
"""
import argparse
import gzip
import json
import os
import struct
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
TABLE = os.path.join(HERE, 'square_tones.json')
AREAS = os.path.join(ROOT, 'public', 'data', 'roads', 'areas.bin.gz')
SLABS, GAIN, MOST = 2, 0.72, 0.46


def read(raw):
    """areas.bin.gz, unpacked: [(xz in m, triangles)] per material, and where the groups end (build_roads.write_areas)"""
    n = struct.unpack_from('<i', raw)[0]
    off, out = 4 + 12 * n, []
    for g in range(n):
        _, nv, nt = struct.unpack_from('<iii', raw, 4 + 12 * g)
        xz = np.frombuffer(raw, '<i2', nv * 2, off).reshape(-1, 2) / 20
        off += nv * 4
        out.append((xz, np.frombuffer(raw, '<u4', nt * 3, off).reshape(-1, 3)))
        off += nt * 12
    return out, off


def parts(xz, ix, alone=False):
    """number of the connected piece per vertex (alone: as triangulated, not joined with what lies against it)"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    # (the pieces of a square may share an edge without sharing its vertices)
    _, same = (None, np.arange(len(xz))) if alone else np.unique(np.round(xz * 20).astype(np.int64) @ np.array([1 << 20, 1]), return_inverse=True)
    e = same[np.r_[ix[:, [0, 1]], ix[:, [1, 2]]].astype(np.int64)]
    return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(same.max() + 1,) * 2), directed=False)[1][same]


def per_vertex(xz, ix, table=None):
    """uint8 (n, 3): albedo x 255 per vertex of the slabs, 0 where nothing was measured"""
    out = np.zeros((len(xz), 3), np.uint8)
    if not len(ix):
        return out
    table = table if table is not None else json.load(open(TABLE))['slabs']
    lab, one, tri = parts(xz, ix), parts(xz, ix, True), xz[ix]
    a, b, c = tri[:, 0], tri[:, 1], tri[:, 2]
    side = lambda p, q, r: (q[:, 0] - p[:, 0]) * (r[1] - p[:, 1]) - (q[:, 1] - p[:, 1]) * (r[0] - p[:, 0])  # noqa: E731
    # (a small one that has grown together with a large one takes its colour; last those with a seventh number, 1: only that piece, measured by hand)
    for x, z, *rgb in sorted(table, key=lambda r: (len(r), r[5])):
        s = np.stack([side(a, b, (x, z)), side(b, c, (x, z)), side(c, a, (x, z))])
        hit = np.flatnonzero((s >= -1e-6).all(0) | (s <= 1e-6).all(0))
        if len(hit):
            of = one if len(rgb) > 4 else lab
            out[of == of[ix[hit[0], 0]]] = np.clip(np.round(np.array(rgb[:3]) * 255), 1, 255)
    return out


def trailer(xz, ix):
    return b'TON1' + per_vertex(xz, ix).tobytes()


def measure(photo):
    sys.path.insert(0, os.path.join(ROOT, 'tools'))
    from importlib import import_module
    sample = import_module('street-audit').Photo(photo).at
    lin = lambda v: np.where(v <= .04045, v / 12.92, ((v + .055) / 1.055) ** 2.4)  # noqa: E731
    (xz, ix), rng, out = read(gzip.open(AREAS).read())[0][SLABS], np.random.default_rng(1), []
    lab, tri = parts(xz, ix), xz[ix]
    u, v = tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]
    area, piece = np.abs(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0]) / 2, lab[ix[:, 0]]
    for k in range(lab.max() + 1):
        m = np.flatnonzero(piece == k)
        size = area[m].sum()
        if size < 60:
            continue
        t = tri[rng.choice(m, int(min(6000, size * 6)), p=area[m] / size)]
        r, s = np.sqrt(rng.random(len(t)))[:, None], rng.random(len(t))[:, None]
        p = t[:, 0] * (1 - r) + t[:, 1] * r * (1 - s) + t[:, 2] * r * s
        c = np.asarray(sample(p[:, 0], p[:, 1]), float).reshape(len(p), -1)[:, :3]
        p, c = p[2 * c[:, 1] - c[:, 0] - c[:, 2] < 12], c[2 * c[:, 1] - c[:, 0] - c[:, 2] < 12]
        c = lin(c / 255)
        y = c @ [.2126, .7152, .0722]
        sun = y > .13
        if sun.sum() < 200:
            continue
        h, e = np.histogram(np.log(y[sun]), 40)                     # the commonest brightness, not people, tents or shade
        i = np.convolve(h, [1, 2, 3, 2, 1], 'same').argmax()
        own = sun & (np.abs(np.log(np.maximum(y, 1e-6)) - (e[i] + e[i + 1]) / 2) < .22)
        tone = np.minimum(np.median(c[own], 0) * GAIN, MOST)
        big = tri[m[area[m].argmax()]].mean(0)                      # a point that surely lies on it
        out.append([round(float(big[0]), 1), round(float(big[1]), 1), *(round(float(q), 3) for q in tone), round(float(size))])
    out.sort(key=lambda o: -o[5])
    return out


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo', default=os.path.join(ROOT, 'data-raw', 'swissimage10'))
    ap.add_argument('--put', action='store_true')
    a = ap.parse_args()
    if not a.put:
        rows = measure(a.photo) + [r for r in json.load(open(TABLE))['slabs'] if len(r) > 6]
        with open(TABLE, 'w') as f:
            f.write('{"source": "SWISSIMAGE 10 cm, swisstopo; a point on the square (x, z), its albedo (linear r, g, b), m2",\n "slabs": [\n'
                    + ',\n'.join('  ' + json.dumps(r) for r in rows) + '\n]}\n')
        print(len(rows), 'squares;', rows[:4])
    raw = gzip.open(AREAS).read()
    groups, end = read(raw)
    keep = raw[:end + 4 + 2 * len(groups[SLABS][0])]                # up to the angles
    assert keep[end:end + 4] == b'ANG1'
    with open(AREAS, 'wb') as f:
        f.write(gzip.compress(keep + trailer(*groups[SLABS]), 9, mtime=0))
    print(os.path.getsize(AREAS), 'bytes')
