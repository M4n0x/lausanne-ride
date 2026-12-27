#!/usr/bin/env python3
"""A flight is no wider than its treads (w19).

    .venv/bin/python -W ignore pipeline/stairs/widths.py <folder with pts.npy, cls.npy, off.npy>        # -> widths.json (1 s), after build.py; then build.py again

survey.py takes the width of the opening, terrace or street beside the treads included where they lie nearly level with them. The game cut its pit that wide, and the
path along the flight fell into it. Here the laser's ground points of 2025 beside the line of every flight are read in strips of 0.25 m: from either edge inwards the strips go
that lie more than OFF from the treads. `widths.json`: { id: [m to the left of the line, m to the right] } of the flights that get narrower; build.py moves their line to the middle."""
import json
import os
import sys

import numpy as np

from survey import ROOT, along, load, points

FILE = os.path.join(ROOT, 'pipeline', 'stairs', 'widths.json')
OFF, ON, SHARE, LEAST, STRIP = 0.5, 0.35, 0.35, 1.0, 0.25    # m off the treads; m that count as on them; share of a strip's points on them; m: no flight narrower; m


def apply(f, m):
    """Flight f with the measured edges m = [left, right]."""
    p, (a, b) = np.array(f['p'], float).reshape(-1, 2), m
    d = np.diff(p, axis=0); u = d / np.hypot(*d.T)[:, None]
    n = np.c_[-u[:, 1], u[:, 0]]                        # to the right (z runs south)
    v = np.array([n[0], *[(q + r) / (1 + q @ r) for q, r in zip(n, n[1:])], n[-1]])
    f['p'], f['w'] = [round(float(c), 2) for c in (p + v * (b - a) / 2).ravel()], round(a + b, 1)


def narrow(rows, w):
    """rows: [place across, median height over the treads, share on them] per strip; the edges left and right."""
    edge = []
    for side in (-1, 1):
        at, gone = w / 2, 0
        for t, h, share in sorted((r for r in rows if r[0] * side > 0), key=lambda r: -r[0] * side):
            if abs(t) > w / 2:
                continue
            if abs(h) > OFF and share < SHARE:
                at, gone = abs(t) - STRIP / 2, gone + 1
            else:
                break
        edge.append(round(at, 2) if gone > 1 else w / 2)
    return edge


def main():
    data, out = load(sys.argv[1]), {}
    S = json.load(open(os.path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json')))
    hand = json.load(open(os.path.join(ROOT, 'pipeline', 'stairs', 'by_hand.json')))['flights']
    old = json.load(open(FILE)) if os.path.exists(FILE) else {}
    for f in S['flights']:
        p = np.array(f['p'], float).reshape(-1, 2)
        if f.get('own') or f.get('fixed') or str(f['id']) in hand or str(f['id']) in old or abs(p[:, 0]).max() > 1240 or abs(p[:, 1]).max() > 1490:
            continue
        Q, K = points(data, p[:, 0].min() - 5, p[:, 1].min() - 5, p[:, 0].max() + 5, p[:, 1].max() + 5)
        Q = Q[K == 2]
        if len(Q) < 20:
            continue
        L, s, t, ok = along(p, Q[:, :2])
        k = ok & (s > 0.6) & (s < L - 0.6) & (np.abs(t) < f['w'] / 2)
        e = Q[k, 2] - np.interp(s[k], f['y'][::2], f['y'][1::2]); t = t[k]
        rows = [(float(a) + STRIP / 2, float(np.median(q)), float(np.mean(np.abs(q) < ON))) for a in np.arange(-f['w'] / 2, f['w'] / 2, STRIP) if len(q := e[(t >= a) & (t < a + STRIP)]) > 2]
        a, b = narrow(rows, f['w'])
        if a + b < f['w'] - 0.3 and a + b >= LEAST:
            out[str(f['id'])] = [a, b]
    # the line they were measured from stays with them: their path in roads.json moves to the middle of the treads (roads/build_roads.py, on_flights)
    survey = json.load(open(os.path.join(ROOT, 'pipeline', 'stairs', 'survey.json'))); ways = {str(w['id']): w['pts'] for w in json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')))['ways']}
    for i in out:
        if i in survey and not survey[i].get('p'):
            survey[i]['p'] = ways[i]
    with open(os.path.join(ROOT, 'pipeline', 'stairs', 'survey.json'), 'w') as g:
        json.dump(survey, g, separators=(',', ':'))
    out.update(old)
    with open(FILE, 'w') as g:
        json.dump(dict(sorted(out.items(), key=lambda q: int(q[0]))), g, separators=(',', ':'))
    print(len(out), 'flights narrower than the survey has them')


if __name__ == '__main__':
    main()
