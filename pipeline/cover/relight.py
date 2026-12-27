#!/usr/bin/env python3
"""The colour of yards, car parks and forecourts from the pixels in the sun alone -> pipeline/cover/cover.bin.gz (its colours, nothing else)
and, street by street, public/data/roads/tones.bin.gz (pipeline/roads/tones.py). By hand, about half a minute; then node pipeline/cover/install.mjs

  .venv/bin/python -W ignore pipeline/cover/relight.py [--photo data-raw/swissimage10]

trace.py took the middle value of all pixels that are not black, half shades among them: a fifth of the asphalt was more than 20 % too dark, and a drive drew
itself as a band across its own yard. Here a pixel counts from the brightness of asphalt in the sun on; a piece that lies in the shade altogether has the tone
of the street or drive it lies at, and that one, where it cannot be seen, the tone of its yard."""
import argparse
import gzip
import json
import math
import os
import subprocess
import sys

import numpy as np
import shapely

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'roads'))
import tones                                    # noqa: E402
from pavements import Tones, lin                # noqa: E402

FILE = os.path.join(HERE, 'cover.bin.gz')
ASPHALT, PAVING = 5, 6
ENOUGH, SHARE = 25, .3                          # so many places in the sun, or (a small piece) this share of them and eight at least
USUAL = {ASPHALT: (133, 133, 133), PAVING: (150, 147, 140)}          # nobody sees it and no street is near: the carriageways' median; paving's usual colour


def places(g):
    """points inside a piece, off its edge, at most some 2500"""
    inner = g.buffer(-.35)
    inner = g if inner.is_empty else inner
    x0, z0, x1, z1 = inner.bounds
    step = max(.4, math.sqrt(g.area / 2500))
    X, Z = (q.ravel() for q in np.meshgrid(np.arange(x0 + step / 2, x1, step), np.arange(z0 + step / 2, z1, step)))
    ok = shapely.contains_xy(inner, X, Z) if len(X) else np.zeros(0, bool)
    if not ok.any():
        c = g.representative_point()
        return np.array([c.x]), np.array([c.y])
    return X[ok], Z[ok]


def grey(tone, street):
    """a tone (times the carriageways' median) as the photo would show it"""
    v = tone * street
    return (int(round(255 * (1.055 * v ** (1 / 2.4) - .055))),) * 3


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo', default=os.path.join(ROOT, 'data-raw', 'swissimage10'))
    folder = ap.parse_args().photo
    T = Tones(folder)
    T.street = json.load(open(os.path.join(ROOT, 'pipeline', 'roads', 'pavements.json')))['street']
    raw = bytearray(gzip.open(FILE).read())
    P = int.from_bytes(raw[4:8], 'little')
    pieces, seen, unseen = json.loads(subprocess.run(['node', os.path.join(HERE, 'pieces.mjs'), FILE], stdout=subprocess.PIPE, check=True).stdout), {}, {}
    for k, kind, rings in pieces:
        rr = [np.array(r).reshape(-1, 2) for r in rings]
        g = shapely.Polygon(rr[0], [r for r in rr[1:] if len(r) > 2]).buffer(0)
        if g.is_empty:
            continue
        X, Z = places(g)
        _, _, sun, _ = T.at(X, Z)
        if sun.sum() >= ENOUGH or sun.sum() >= 8 and sun.mean() > SHARE:
            seen[k] = (kind, g, tuple(int(v) for v in np.median(np.nan_to_num(np.asarray(T.photo(X[sun], Z[sun]), float)), 0)))
        else:
            unseen[k] = (kind, g)
    by_piece = [(g, float(lin(np.array(c, float)) @ [.2126, .7152, .0722]) / T.street) for kind, g, c in seen.values() if kind == ASPHALT]
    a, near = tones.measure(folder, by_piece)
    tones.write(a, near)
    new, W = {k: c for k, (_, _, c) in seen.items()}, a.shape[1]
    for k, (kind, g) in unseen.items():
        X, Z = places(g)
        i, j = np.clip(((X + 1250) / 2).astype(int), 0, W - 1), np.clip(((Z + 1500) / 2).astype(int), 0, len(a) - 1)
        at = near[j, i]
        new[k] = grey(float(np.median(a[j, i][at])) / 100, T.street) if kind == ASPHALT and at.any() else USUAL[kind]
    moved = 0
    for k, c in new.items():
        for n in range(3):
            o = 24 + (3 + n) * P + k
            moved += abs(raw[o] - c[n]) > 12 and n == 1
            raw[o] = c[n]
    with open(FILE, 'wb') as f:
        f.write(gzip.compress(bytes(raw), 9, mtime=0))
    print('%d pieces seen in the sun, %d in the shade; %d have another colour now' % (len(seen), len(unseen), moved))
