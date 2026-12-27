#!/usr/bin/env python3
"""The colour of every pitch in the aerial photo of 2023 -> pitch_colours.json {id: {k: [r, g, b], o: the ground outside a tennis court's lines, sun: share}}.

    .venv/bin/python -W ignore pipeline/ground/pitch_colours.py <folder of the swissimage-dop10 tiles>

Medians of what lies in the sun, sRGB as the photo has it: 0.25 m apart, without what lies under a smaller pitch, within 0.3 m of the edge of the lines or
under trees (much darker), then once more within 45 of the first median (cars, people and lines drop out). Where less than a twentieth lies in the sun, or
nothing is brighter than a shadow, there is no entry: the pitch keeps the colour of its kind (build_pitches.py KIND)."""
import json, math, pathlib, sys
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parents[1] / 'tools'), str(HERE.parent / 'roads')]
from importlib import import_module  # noqa: E402
import build_pitches  # noqa: E402

photo = import_module('street-audit').Photo(sys.argv[1]).at
LUM = [.3, .59, .11]


def frame(p, x, z):
    c, s = math.cos(p['a']), math.sin(p['a'])
    return (x - p['c'][0]) * c + (z - p['c'][1]) * s, -(x - p['c'][0]) * s + (z - p['c'][1]) * c


def median(c):
    """the colour in the sun and the share that lies in it"""
    y = c @ LUM
    top = np.percentile(y, 90) if len(y) else 0
    sun = y > .74 * top
    if top < 92 or sun.sum() < 40 or sun.mean() < .05:
        return None, 0
    m = np.median(c[sun], axis=0)
    near = sun & (np.abs(c - m).max(1) < 45)
    return np.median(c[near], axis=0).round().astype(int).tolist(), round(float(sun.mean()), 2)


P, out = build_pitches.pitches(), {}
for n, p in enumerate(P):
    u, v = (q.ravel() for q in np.meshgrid(np.arange(-p['l'] + .4, p['l'] - .3, .25), np.arange(-p['w'] + .4, p['w'] - .3, .25)))
    if p.get('r'):
        k = np.hypot(u, v) < p['l'] - .4
        u, v = u[k], v[k]
    c, s = math.cos(p['a']), math.sin(p['a'])
    x, z = p['c'][0] + u * c - v * s, p['c'][1] + u * s + v * c
    free = np.ones(len(x), bool)
    for q in P[n + 1:]:
        a, b = frame(q, x, z)
        free &= (np.abs(a) > q['l'] + .3) | (np.abs(b) > q['w'] + .3)
    col = np.nan_to_num(np.asarray(photo(x, z), float))
    b = p.get('q', [0, 0, p['l'], p['w']])
    edge = np.maximum(np.abs(u - b[0]) - b[2], np.abs(v - b[1]) - b[3])
    # (the tennis court that is a cage by now: inside and outside as they were in the photo)
    parts = {'k': free & (edge < -.3), 'o': free & (edge > .3)} if p['m'] == 2 or p.get('id') == 44784075 else {'k': free}
    e = {}
    for key, w in parts.items():
        m, sun = median(col[w])
        if m:
            e[key] = m
            e['sun'] = max(sun, e.get('sun', 0))
    if e:
        out[str(p['id'])] = e
    print(p['id'], 'type', p['t'], e)
(HERE / 'pitch_colours.json').write_text('{\n' + ',\n'.join(f'"{k}": {json.dumps(v)}' for k, v in out.items()) + '\n}\n')
print(len(out), 'of', len(P), 'measured')
