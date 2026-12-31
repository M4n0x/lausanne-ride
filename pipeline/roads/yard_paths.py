#!/usr/bin/env python3
"""Where a path is only a line on the map: across yards, forecourts and car parks that are one surface from wall to wall -> pipeline/roads/yard_paths.json

  .venv/bin/python -W ignore pipeline/roads/yard_paths.py [--photo data-raw/swissimage10]        by hand, a quarter of a minute; build_roads.py puts it into render.json

{ way: [[from, to] …] } in metres along the way. The game draws no strip there: the ground's own asphalt or paving is the surface (src/world/roads/build.js).
A stretch counts when the ground cover (pipeline/cover) is hard on the path and on both sides of it, or a pavement or a square of the streets lies there
(beside_paths.mjs, w20), and the photo, in the sun, shows no band: the strip is as pale as what lies beside it. The same for a sidewalk mapped as a line of
its own in the middle of such a surface (w20: 4.6 km of them ran as dark bands over pale pavements); beside a carriageway it is the pavement and stays. Where the photo cannot say (shade, trees, cars) a path of asphalt is taken for a line, one of mapped stone for a real strip."""
import argparse
import json
import math
import os
import subprocess
import sys

import numpy as np
import shapely

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pavements import ROOT, Tones, along  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'yard_paths.json')
COVER = os.path.join(ROOT, 'pipeline', 'cover')
STONE = {'sett', 'cobblestone', 'unhewn_cobblestone', 'paving_stones', 'concrete:plates', 'stone', 'grass_paver', 'stepping_stones'}
LOOSE = {'gravel', 'fine_gravel', 'compacted', 'pebblestone', 'dirt', 'ground', 'earth', 'unpaved', 'grass', 'wood', 'woodchips', 'sand'}
STEP, BAND, LEAST = 0.5, 0.15, 3.0              # m; a band is so much paler or darker (log); m: no shorter stretch
STUB, GAP = 3.0, 4.0                            # m: what is left of a path at its end, or between two such stretches, and no longer than this goes with them
# where the photo of 2023 cannot say: the square of the station was a building site then; in 2020 its west corner was one pavement
GIVEN = {995959770: [[420.0, 442.5]],
         # (w28) Esplanade de Montbenon: gravel, ramp, square and paths are surfaces of their own (pipeline/cover/montbenon.json, report 157)
         333458761: [[0.0, 64.0]], 45780037: [[0.0, 205.0]], 44387879: [[83.5, 136.4]], 607110811: [[0.0, 4.3]], 45779956: [[114.5, 123.1]], 417098230: [[24.5, 27.5]],
         2140000002: [[0.0, 19.6]], 2140000003: [[0.0, 21.5]],      # (w19) over the pale square of the Rue des Fontenailles (OWN_LINKS in build_roads.py)
         329819569: [[5.9, 25.9]], 329819570: [[5.7, 25.7]], 329819571: [[5.8, 25.9]], 329819572: [[5.6, 25.6]], 769095947: [[0.0, 13.6]], 769095951: [[0.0, 13.5]], 769095952: [[0.0, 13.6]], 769095953: [[0.0, 13.6]],      # round the four basins at the Rue du Bugnon
         1006309926: [[0.0, 14.7]], 1006309927: [[0.0, 22.9]], 1224488624: [[0.0, 2.1]],      # (w29) through the halls of the station, which have a stone floor of their own
         345760469: [[0.0, 11.2]], 345760474: [[0.0, 51.1]], 1006309928: [[0.0, 3.9]], 1006309929: [[0.0, 9.9]], 1224441915: [[0.0, 4.6]], 345762368: [[0.0, 14.5]],      # (w30) through its western wing: asphalt from wall to wall
         995955407: [[0.0, 284.4]], 1060440268: [[0.0, 79.0]], 1077688688: [[0.0, 52.3]]}      # (w30) over the museums' square, which is a surface of its own (pipeline/cover/museum-square.json)

# drives across such a surface: the terrace before the Tribunal federal is one from wall to wall, setts in the middle, asphalt with the car parks on both sides (w20, report 148)
DRIVES = {44314699: [[40.0, 206.2]],
          46532141: [[10.0, 103.9]]}      # (w30) the drive over the museums' square: two pale bands lie along it, no kerb


def hard(tree, kinds, x, z):
    """kind of the asphalt or paving at these places, 0 = none (the piece that lies on top, the last one, wins)"""
    out = np.zeros(len(x), int)
    at, piece = tree.query(shapely.points(x, z), predicate='within')
    order = np.argsort(piece)
    out[at[order]] = kinds[piece[order]]
    return out


def length(pts):
    p = np.array(pts).reshape(-1, 2)
    return float(np.hypot(*np.diff(p, axis=0).T).sum())


def joined(runs, m, firm, end):
    """The stretches with the scraps between them and at the path's ends, where hard ground lies under all of a scrap (w20: about 500 of them were left
    lying on pavements and squares as dark patches of a metre or two; over a lawn such a scrap is the way across it and stays)."""
    out = []
    for a, b in sorted(runs):
        s = out[-1][1] if out else 0.0
        between = firm[(m > s) & (m < a)]
        if a - s <= (GAP if out else STUB) and between.all():
            a = s
        if out and a <= s:
            out[-1][1] = max(b, s)
        else:
            out.append([a, b])
    if out and end - out[-1][1] <= STUB and firm[m > out[-1][1]].all():
        out[-1][1] = math.ceil(end * 10) / 10
    return [[round(a, 1), round(b, 1)] for a, b in out]


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo', default=os.path.join(ROOT, 'data-raw', 'swissimage10'))
    T = Tones(ap.parse_args().photo)
    raw = subprocess.run(['node', os.path.join(COVER, 'pieces.mjs'), os.path.join(ROOT, 'public', 'data', 'terrain', 'cover.bin.gz')], stdout=subprocess.PIPE, check=True).stdout
    shapes, kinds = [], []
    for _, kind, rings in json.loads(raw):
        rr = [np.array(r).reshape(-1, 2) for r in rings]
        shapes.append(shapely.Polygon(rr[0], [r for r in rr[1:] if len(r) > 2]).buffer(0))
        kinds.append(kind)
    tree, kinds = shapely.STRtree(shapes), np.array(kinds)
    out, metres, left, paths = {}, 0, 0, []
    for w in json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')))['ways']:
        if w['kind'] not in ('footway', 'path', 'cycleway', 'pedestrian') or w['bridge'] or w['tunnel'] or w.get('area') or w.get('footway') == 'crossing' or w.get('surface') in LOOSE:
            continue
        a = along(w['pts'], STEP)
        if len(a[0]) >= LEAST / STEP:
            paths.append((w, w['width'] / 2 + .8, *a))
    ask = {str(w['id']): np.round(np.c_[x, z, u, np.full(len(x), o)], 3).ravel().tolist() for w, o, m, x, z, u in paths}
    streets = json.loads(subprocess.run(['node', os.path.join(HERE, 'beside_paths.mjs')], input=json.dumps(ask).encode(), stdout=subprocess.PIPE, check=True).stdout)
    for w, o, m, x, z, u in paths:
        s, own = w.get('surface'), 'spl' if w.get('footway') == 'sidewalk' else 'spla'
        k = [(hard(tree, kinds, x - u[:, 1] * t, z + u[:, 0] * t) > 0) & (at != 'a') | np.isin(at, list(own))
             for t, at in zip((0, o, -o), (np.array(list(q)) for q in streets[str(w['id'])]))]
        yard = k[0] & k[1] & k[2]
        if not yard.any():
            continue
        look = lambda ts: [a[:2] + (a[2],) for a in [T.at(x - u[:, 1] * np.array(ts)[:, None], z + u[:, 0] * np.array(ts)[:, None])]][0]    # noqa: E731
        q, _, sun = look([-.3 * w['width'], -.1 * w['width'], .1 * w['width'], .3 * w['width']])
        q2, _, sun2 = look([w['width'] / 2 + d for d in (.4, .7, 1.0, 1.3)] + [-w['width'] / 2 - d for d in (.4, .7, 1.0, 1.3)])
        line = np.zeros(len(m), bool)
        for i in np.nonzero(yard)[0]:
            n = slice(max(0, i - 8), i + 9)                             # 4 m to either side
            a, b = q[:, n][sun[:, n]], [q2[r, n][sun2[r, n]] for r in (slice(0, 4), slice(4, 8))]
            b = [np.median(v) for v in b if len(v) > 15]
            # (one side is enough, w20: along a street the other is often the gutter, a hedge or the foot of a house)
            line[i] = min(abs(math.log(np.median(a) / v)) for v in b) < BAND if len(a) > 15 and b else s not in STONE
        i, runs = 0, []
        while i < len(m):
            if not line[i]:
                i += 1
                continue
            a = i
            while i < len(m) and (line[i] or line[i:i + 4].any()):      # (a car or a lamp's shadow is no band)
                i += 1
            if (i - a) * STEP >= LEAST:
                runs.append([round(float(m[a] - STEP / 2), 1), round(float(m[i - 1] + STEP / 2), 1)])
        metres += yard.sum() * STEP
        firm = (hard(tree, kinds, x, z) > 0) | (np.array(list(streets[str(w['id'])][0])) != '.')
        firm |= sum((hard(tree, kinds, x + dx, z + dz) > 0).astype(int) for dx, dz in ((1.5, 0), (-1.5, 0), (0, 1.5), (0, -1.5))) > 2      # (a tree's pit is no lawn)
        runs = joined(runs + GIVEN.get(w['id'], []), m, firm, length(w['pts']))
        if runs:
            out[str(w['id'])] = runs
            left += sum(b - a for a, b in runs)
    out.update({str(k): v for k, v in DRIVES.items()})
    with open(OUT, 'w') as f:
        f.write('{\n' + ',\n'.join(f'"{k}":{json.dumps(v, separators=(",", ":"))}' for k, v in out.items()) + '\n}\n')
    print('%d paths, %d m of them on one surface with what lies beside them, of %d m over hard ground' % (len(out), left, metres))
