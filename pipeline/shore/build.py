"""Shore of the lake and basins with an outline -> public/data/shore/shore.json (about 30 KB).

  .venv/bin/python pipeline/shore/build.py        (any time after the ground; needs data-raw/osm and the two half-metre surveys)

traced.json holds what was measured by hand on the aerial photo and the laser survey (README.md). This step adds the outlines of the
fountains from the map, the height of the paving along every edge and that of the terrace along the steps of the long basin.
"""
import json
import math
import os
import sys

import numpy as np
from pyproj import Transformer
from scipy.ndimage import median_filter, gaussian_filter1d

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path[:0] = [os.path.dirname(os.path.abspath(__file__)), os.path.join(ROOT, 'pipeline', 'terrain')]
from shore import TRACED, cheeks, quay_steps, resample  # noqa: E402
from surface import bare, surface  # noqa: E402

LAKE = 372.13
TO = Transformer.from_crs(4326, 2056, always_xy=True)
r2 = lambda v: round(float(v), 2)


def outlines(ids):
    out = {}
    for e in json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))['elements']:
        if e['type'] == 'way' and e['id'] in ids:
            E, N = TO.transform([p['lon'] for p in e['geometry']], [p['lat'] for p in e['geometry']])
            out[e['id']] = np.c_[np.array(E) - 2538250, 1151750 - np.array(N)]
    return out


def right(p):
    g = np.gradient(p, axis=0)
    g /= np.hypot(g[:, 0], g[:, 1])[:, None] + 1e-9
    return np.c_[-g[:, 1], g[:, 0]]


def paving(p, n):
    return median_filter(np.median([bare(p[:, 0] - n[:, 0] * d, p[:, 1] - n[:, 1] * d) for d in (2.5, 3.0, 3.5, 4.0)], axis=0) - LAKE, 5, mode='nearest')


def snap(p, n, w):
    """The edge of the paving is where the survey starts to fall, at most 4.5 m inland and 1 m outside of the line drawn on the photo."""
    level = np.median([bare(p[:, 0] - n[:, 0] * d, p[:, 1] - n[:, 1] * d) for d in (5.0, 6.0, 7.0)], axis=0)
    level = median_filter(level, 9, mode='nearest')
    move = np.full(len(p), -4.5)
    for d in np.arange(-4.5, 1.01, 0.25):                 # walk out as long as it stays level
        ok = (move >= d - 0.26) & (bare(p[:, 0] + n[:, 0] * d, p[:, 1] + n[:, 1] * d) > level - 0.35)
        move[ok] = d
    if np.median(move) >= 1:                             # stones as high as the paving (the moles): as drawn
        move[:] = 0
    move = np.where(move <= -4.4, 0, move)               # no level paving there: as drawn
    move = gaussian_filter1d(median_filter(move, 7, mode='nearest'), 1.5, mode='nearest')
    q = p + n * move[:, None]
    print(f'  edge {p[0].round()} moved {np.median(move):+.1f} m, {move.min():+.1f} to {move.max():+.1f}')
    return q, right(q), r2(w + max(0, -np.median(move)))


def shores():
    out = []
    for s in TRACED['shores']:
        o = {'kind': s['kind'], 'w': s['w'], 'cope': s.get('cope', 0)}
        if s.get('both'):
            o['both'] = 1
        if s.get('ring'):
            o['ring'] = [r2(v) for p in s['ring'] for v in p]
        if s.get('wall'):                                 # the parapet's lake face as measured: [x, z, top over the lake]
            o |= {'wall': s['wall'], 'high': s['high'], 'face': [r2(v) for q in s['pts'] for v in q]}
        p = resample([q[:2] for q in s['pts']], 2.0)
        n = right(p)
        if o['cope'] and not s.get('both'):
            p, n, o['w'] = snap(p, n, s['w'])
        # the paving just inland of the edge; trees and people don't count: the bare ground
        y = np.median([bare(p[:, 0] - n[:, 0] * d, p[:, 1] - n[:, 1] * d) for d in (0.8, 1.2, 1.6, 2.0)], axis=0) - LAKE
        if o['cope']:                                     # its slabs lie level with the paving behind them
            y = np.maximum(y, paving(p, n) - 0.1)
        y = gaussian_filter1d(median_filter(y, 5, mode='nearest'), 1.5, mode='nearest')
        if s.get('wall'):                                 # the paving runs level up to it (laser of 2025): so far under its top
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(np.array(s['pts'])[:, :2], axis=0).T))]
            y = np.interp(np.linspace(0, d[-1], len(p)), d, [q[2] for q in s['pts']]) - s['high']
        o['line'] = [r2(v) for (x, z), h in zip(p, y) for v in (x, z, h)]
        out.append(o)
    return out


def ways(out):
    """(w19) The walks and steps along the breakwaters and the steps at the quay's openings, [x0, z0, x1, z1, half width]: no stone is laid on them."""
    E = [np.array(s['line']).reshape(-1, 3)[:, :2] for s in out if s['kind'] == 'riprap']
    E = np.vstack(E)
    r = [[r2(v) for v in (*q['a'], *q['b'], q['w'] / 2)] for q in quay_steps()]
    for w in json.load(open(os.path.join(ROOT, 'public/data/roads/roads.json')))['ways']:
        if w['bridge'] or w['tunnel'] or w.get('area') or w.get('indoor'):
            continue
        p = np.array(w['pts'], float).reshape(-1, 2)
        for a, b in zip(p, p[1:]):
            m, d = (a + b) / 2, b - a
            if np.hypot(*(E - m).T).min() > 12 + np.hypot(*d) / 2:
                continue
            t = np.clip(((E - a) @ d) / max(d @ d, 1e-9), 0, 1)
            if np.hypot(*(E - a - t[:, None] * d).T).min() < 8 + w['width'] / 2:
                r.append([r2(v) for v in (*a, *b, w['width'] / 2)])
    return r


def basin(ring):
    """The long basin of Place de la Navigation: the curved side with the steps, the straight side along the square."""
    B = TRACED['basin']
    ring = ring[:-1]
    k = int(np.argmax(ring[:, 1]))                       # the south-east corner ends the curve
    curve, straight = ring[1:k + 1], np.vstack([ring[k:], ring[:2]])
    c = resample(curve, 1.5)
    for _ in range(3):
        c[1:-1] = c[1:-1] * 0.5 + (c[:-2] + c[2:]) * 0.25
    n = -right(c)                                        # away from the water
    W = B['tread'] * B['treads']
    top = np.median([surface(c[:, 0] + n[:, 0] * (W + d), c[:, 1] + n[:, 1] * (W + d)) for d in (0.2, 0.5, 0.9)], axis=0)
    low = bare(c[:, 0] + n[:, 0] * (W + 0.5), c[:, 1] + n[:, 1] * (W + 0.5))
    top = np.where(top - low > 0.25, low, top)           # a tree, a bridge
    top = gaussian_filter1d(median_filter(top, 7, mode='nearest'), 1.5, mode='nearest') - LAKE
    # drawn 6 cm over the measured level: the 2 m ground under it reaches up to there
    return {'water': r2(B['water'] + 0.06), **{k_: B[k_] for k_ in ('tread', 'treads', 'jets', 'jet', 'spring', 'grate')},
            'curve': [r2(v) for (x, z), (nx, nz), h in zip(c, n, top) for v in (x, z, nx, nz, h)],
            'edge': [r2(v) for p in straight for v in p], 'ways': [b['way'] for b in B['bridges']]}


def main():
    ids = {f['osm'] for f in TRACED['fountains']} | {TRACED['basin']['osm']}
    ring = outlines(ids)
    missing = ids - set(ring)
    if missing:
        raise SystemExit(f'fountains gone from the map: {sorted(missing)}')
    banks = shores()
    out = {'version': 1, 'source': TRACED['source'], 'lake': LAKE,
           'decks': TRACED['decks'], 'shores': banks, 'cheeks': cheeks(), 'ways': ways(banks), 'swim': TRACED['swim'], 'pedalos': TRACED['pedalos'],
           'basin': basin(ring[TRACED['basin']['osm']]), 'labyrinth': TRACED['labyrinth'], 'masts': TRACED['masts'],
           'fountains': [{**f, 'ring': [r2(v) for p in ring[f['osm']][:-1] for v in p]} for f in TRACED['fountains']]}
    os.makedirs(os.path.join(ROOT, 'public/data/shore'), exist_ok=True)
    path = os.path.join(ROOT, 'public/data/shore/shore.json')
    json.dump(out, open(path, 'w'), separators=(',', ':'), ensure_ascii=False)
    kinds = {}
    for s in out['shores']:
        p = np.array(s['line']).reshape(-1, 3)
        kinds[s['kind']] = kinds.get(s['kind'], 0) + float(np.hypot(*np.diff(p[:, :2], axis=0).T).sum())
    print({k: round(v) for k, v in kinds.items()}, 'm;', len(out['decks']), 'decks;', len(out['fountains']) + 1, 'basins;', os.path.getsize(path), 'bytes')


if __name__ == '__main__':
    main()
