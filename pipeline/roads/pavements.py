#!/usr/bin/env python3
"""What the pavements are made of, and how pale they are -> pipeline/roads/pavements.json; build_roads.py packs it into render.json.

  .venv/bin/python -W ignore pipeline/roads/pavements.py [--photo data-raw/swissimage10]        measure again (about half a minute)
  .venv/bin/python -W ignore pipeline/roads/pavements.py --islands [--photo …]                   the islands alone, after new ones came into the survey

Surface: the map (`footway=sidewalk` beside the street, else `sidewalk:<side>:surface`), then SEEN below (places looked at on the photo), else
asphalt: of the pavements the map knows, 99 % are. The photo alone cannot tell setts from asphalt (both have the same brightness in the sun), but it
can tell gravel from asphalt: single footways without a surface in the map are judged by brightness, warmth and the grass beside them.
Tone: the photo in the sun, without cars and green, against the median of all carriageways (0.20 in the game); one tone from joint to joint.

In the file: `ways`: { way: [left, right] }, each side the stretches from the start of the way on, "<surface><tone><up to m>…", the last without its end:
surface G gravel, P slabs, S setts, none = asphalt; tone a = not measured, b … u = 0.66 … 2.48 times the carriageways, 7 % a step (above p only gravel). `foot`: { way:
the same for a path of its own, and for a drive of gravel }; `guess`: ways without a surface in the map: what the photo shows; `islands`: { "x,z" of the
survey: the same }. The rounded corners are not in it: each is paved like the pavement beside it (`corner_codes`, w20x: both were lists in the survey's order, and a corner
or an island put in later gave all after it the code of their neighbour)."""
import argparse
import json
import math
import os
import re
import sys

import numpy as np
from scipy.spatial import cKDTree

import older

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
TABLE = os.path.join(HERE, 'pavements.json')
ASPHALT, SLABS, SETTS, GRAVEL = '', 'P', 'S', 'G'
OF = {'sett': SETTS, 'cobblestone': SETTS, 'unhewn_cobblestone': SETTS, 'paving_stones': SLABS, 'concrete:plates': SLABS, 'stone': SLABS,
      'grass_paver': SLABS, 'stepping_stones': SLABS, 'gravel': GRAVEL, 'fine_gravel': GRAVEL, 'compacted': GRAVEL, 'pebblestone': GRAVEL}
STEP, MID, LEVELS = 0.07, 7, 20                 # a tone is exp(STEP x (level - MID)) times the carriageways'
LEAST, MOST = math.log(.7), math.log(1.5)       # beyond: an eave, a car, a white line, the rim of a shadow
PALEST = math.log(2.5)                          # gravel: half of it is more than 1.7 times as pale as the carriageways
WALKS = ('footway', 'path', 'pedestrian', 'cycleway')
# read by eye off the photo where the map is silent: { way: (left, right) }, None = as the rule says
SEEN = {
    109810702: (SETTS, SETTS), 5119071: (SETTS, None),                                      # Place de la Cathédrale, Rue Cité-Devant
    44313606: (SETTS, SETTS), 29992432: (SETTS, SETTS), 5118835: (SETTS, None),             # Rue de l'Académie, Rue Marterey
    37042420: (SETTS, SETTS), 591815519: (SETTS, None), 31694005: (SETTS, None),            # Rue Pépinet, Rue de la Grotte
    550675155: (SETTS, None), 238239023: (SETTS, None),                                     # Place Saint-François, at the church
}
# paths of their own, read by eye: { way: as in `foot` }. The map says setts, they are the same small pale pavers as the terrace they cross
PATHS = {339247313: 'Pp', 1024238811: 'Pp'}      # Olympic park, the terrace of the kiosk and the canal (w19)


def lin(c):
    c = c / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def along(P, step):
    """points every `step` m along a line: s, x, z and the unit direction there"""
    P = np.asarray(P, float).reshape(-1, 2)
    D = np.diff(P, axis=0)
    l = np.hypot(*D.T)
    d = np.r_[0, np.cumsum(l)]
    s = np.arange(step / 2, d[-1], step)
    u = (D / (l[:, None] + 1e-9))[np.clip(np.searchsorted(d, s) - 1, 0, len(D) - 1)]
    return s, np.interp(s, d, P[:, 0]), np.interp(s, d, P[:, 1]), u


class Tones:
    def __init__(self, folder):
        sys.path.insert(0, os.path.join(ROOT, 'tools'))
        from importlib import import_module
        self.photo, self.street = import_module('street-audit').Photo(folder).at, 1.0

    def at(self, x, z):
        """brightness (linear), warmth, is it bare ground in the sun, is it green"""
        c = np.nan_to_num(np.asarray(self.photo(x, z), float))
        L = lin(c)
        y = L @ [.2126, .7152, .0722]
        green = 2 * c[..., 1] - c[..., 0] - c[..., 2] > 12
        return y, (L[..., 0] - L[..., 2]) / (L.mean(-1) + 1e-6), (y > .11) & (y < .75) & ~green, green & (y > .11)

    def level(self, y):
        return int(np.clip(round(math.log(y / self.street) / STEP) + MID, 1, LEVELS))


def joints(v, n, step, least=8.0, gain=0.028):
    """a profile of log tones v (n: samples behind each) cut where the tone changes for good -> [(from, to, tone or None)] in bins"""
    N, have = len(v), n > 3
    if not have.any():
        return [(0, N, None)]
    w = np.where(have, np.minimum(n, 12), 0) / 12
    x = np.where(have, v, 0)
    W, X, Q = (np.r_[0, np.cumsum(q)] for q in (w, w * x, w * x * x))
    m, best, back = max(1, round(least / step)), np.full(N + 1, np.inf), np.zeros(N + 1, int)
    best[0] = -gain * 8
    for b in range(m if N >= m else N, N + 1):
        a = np.arange(0, b - m + 1) if b > m else np.array([0])
        ww = W[b] - W[a]
        cost = best[a] + (Q[b] - Q[a]) - (X[b] - X[a]) ** 2 / np.maximum(ww, 1e-9) + gain * 8
        k = int(np.argmin(cost))
        best[b], back[b] = cost[k], a[k]
    out, b = [], N
    while b > 0:
        a = back[b]
        q = have[a:b]
        out.append((a, b, float(np.median(np.repeat(v[a:b][q], np.minimum(n[a:b][q], 12).astype(int)))) if q.any() and n[a:b][q].sum() > 25 else None))
        b = a
    return out[::-1]


def text(runs):
    """[(from, to m, surface, level)] -> the packed form"""
    out = []
    for _, b, f, t in runs:
        if out and out[-1][1:] == (f, t):
            out[-1] = (b, f, t)
        else:
            out.append((b, f, t))
    s = ''.join(f'{f}{chr(97 + t)}{round(b, 1):g}' for b, f, t in out)
    return re.sub(r'[\d.]+$', '', s)


def measure(folder):
    ways = json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')))['ways']
    osm = {e['id']: e.get('tags', {}) for e in older.elements(json.load(open(os.path.join(ROOT, 'data-raw', 'osm', 'osm.json')))['elements']) if e['type'] == 'way'}
    survey, T = json.load(open(os.path.join(HERE, 'street_survey.json'))), Tones(folder)
    ours = json.load(open(TABLE))['guess'] if os.path.exists(TABLE) else {}      # (build_roads.py puts those into roads.json; a guess once made stays: the rule's line moves a little with every way)
    said = lambda w: osm.get(w['id'], {}).get('footway:surface') or osm.get(w['id'], {}).get('surface')    # noqa: E731
    streets = [w for w in ways if w.get('e') and not w['bridge'] and not w['tunnel']]
    walks = [w for w in ways if w['kind'] in WALKS and w.get('footway') != 'crossing' and not w['bridge'] and not w['tunnel'] and not w.get('area')]

    # the carriageways' median, and the mapped pavements as points with a direction
    y = []
    for w in streets:
        s, x, z, u = along(w['pts'], 4)
        for t in (-1.3, 1.3):
            q, _, sun, _ = T.at(x - u[:, 1] * t, z + u[:, 0] * t)
            y.append(q[sun])
    T.street = float(np.median(np.concatenate(y)))
    pts, of = [], []
    for w in walks:
        s, x, z, u = along(w['pts'], .5)
        pts.append(np.c_[x, z, u])
        of += [(said(w), w.get('footway') == 'sidewalk')] * len(s)
    pts = np.concatenate(pts)
    tree = cKDTree(pts[:, :2])

    out, metres = {'street': round(T.street, 4), 'ways': {}, 'foot': {}, 'guess': {}}, {}
    for w in streets:
        e = np.array(w['e'], float).reshape(-1, 5)
        tags, sides = osm.get(w['id'], {}), []
        for n, (side, name) in enumerate(((-1, 'left'), (1, 'right'))):
            s, x, z, u = along(w['pts'], 1.0)
            kerb, wide = (np.interp(s * 10, e[:, 0], e[:, c + n]) / 100 for c in (1, 3))
            has = wide > .3
            if has.sum() < 1:
                sides.append('')
                continue
            f = np.linspace(.2, .85, 7)[:, None]
            t = side * (kerb + .15 + np.maximum(0, wide - .15) * f)
            X, Z = x - u[:, 1] * t, z + u[:, 0] * t
            q, _, sun, _ = T.at(X, Z)
            q2, _, sun2, _ = T.at(X + .4 * u[:, 0], Z + .4 * u[:, 1])
            q, sun = np.r_[q, q2], np.r_[sun, sun2] & has
            # 2 m bins
            B = 2
            N = -(-len(s) // B)
            v, c = np.zeros(N), np.zeros(N)
            for k in range(N):
                g = q[:, k * B:(k + 1) * B][sun[:, k * B:(k + 1) * B]]
                c[k] = len(g) if len(g) > .4 * 2 * 7 * has[k * B:(k + 1) * B].sum() else 0      # (the rim of a shadow is no tone)
                v[k] = math.log(np.median(g) / T.street) if len(g) else 0
            tone = np.empty(len(s), object)
            for a, b, m in joints(v, c, B):
                tone[a * B:b * B] = m if m is not None and LEAST < m < MOST else None
            # the surface, metre by metre
            d, i = tree.query(np.c_[X[3], Z[3]], k=10, distance_upper_bound=3.0)
            surf, silent = [], tags.get(f'sidewalk:{name}:surface') or tags.get('sidewalk:both:surface')
            for k in range(len(s)):
                hit = None
                for dd, j in zip(d[k], i[k]):
                    if np.isfinite(dd) and abs(pts[j, 2:] @ u[k]) > .85 and (hit is None or of[j][1] and not hit[1]):
                        hit = of[j]
                m = hit and hit[0] or silent
                surf.append(OF.get(m, ASPHALT) if m else SEEN.get(w['id'], (None, None))[n] or ASPHALT)
            # (no stretch under 8 m: the mapped line ends a little before the next begins)
            k = 0
            while k < len(s):
                b = k
                while b < len(s) and surf[b] == surf[k]:
                    b += 1
                if b - k < 8 and k and has.sum() > 8:
                    surf[k:b] = [surf[k - 1]] * (b - k)
                k = b
            cut = [0] + [k for k in range(1, len(s)) if surf[k] != surf[k - 1] or tone[k] != tone[k - 1]] + [len(s)]
            runs = []
            for a, b in zip(cut[:-1], cut[1:]):
                if not has[a:b].any():
                    continue
                runs.append((a, b, surf[a], T.level(T.street * math.exp(tone[a])) if tone[a] is not None else 0))
                metres[surf[a]] = metres.get(surf[a], 0) + float(wide[a:b][has[a:b]].sum())
            # a gap in the sun takes the tone of what it lies against
            known = [r[3] for r in runs if r[3]]
            for k, r in enumerate(runs):
                if not r[3] and known:
                    near = [runs[j][3] for j in (k - 1, k + 1) if 0 <= j < len(runs) and runs[j][3] and runs[j][2] == r[2]]
                    if near and r[1] - r[0] < 40:
                        runs[k] = (*r[:3], near[0])
            # no piece under 4 m where another lies against it: it takes the tone, else all, of the longer neighbour
            k = 0
            while k < len(runs):
                a, b, m, t = runs[k]
                near = [j for j in (k - 1, k + 1) if 0 <= j < len(runs) and (runs[j][1] == a or runs[j][0] == b)]
                if b - a < 4 and near:
                    j = max(near, key=lambda j: (runs[j][2] == m, runs[j][1] - runs[j][0]))
                    runs[j] = (min(a, runs[j][0]), max(b, runs[j][1]), *runs[j][2:])
                    del runs[k]
                    k = 0
                else:
                    k += 1
            # nor a tone of its own under 15 m between two that are more like each other: the rim of a shadow
            k = 1
            while k < len(runs) - 1:
                (a, _, m, t), (p, q, m1, t1), (_, b, m2, t2) = runs[k - 1:k + 2]
                if q - p < 15 and m == m1 == m2 and t and t2 and abs(t - t2) < min(abs(t - t1), abs(t2 - t1)):
                    runs[k - 1:k + 2] = [(a, p, m, t), (p, b, m, t2)]
                else:
                    k += 1
            # (one step of tone is no joint)
            k = 1
            while k < len(runs):
                (a, b, m, t), (_, b2, m2, t2) = runs[k - 1], runs[k]
                if m == m2 and (t == t2 or t and t2 and abs(t - t2) <= 1):
                    runs[k - 1:k + 1] = [(a, b2, m, t if b - a >= b2 - b else t2)]
                else:
                    k += 1
            # a joint of tone alone goes to the nearest bend of the kerb or the street within 5 m: a row of corners stands there already
            P = np.asarray(w['pts'], float).reshape(-1, 2)
            bends = np.r_[e[1:-1, 0] / 10, np.cumsum(np.hypot(*np.diff(P, axis=0).T))[:-1]]
            for k in range(1, len(runs)):
                (a, b, m, t), (_, b2, m2, t2) = runs[k - 1], runs[k]
                if m == m2 and len(bends):
                    c = bends[np.abs(bends - b).argmin()]
                    if abs(c - b) < 5 and a + 3 < c < b2 - 3:
                        runs[k - 1], runs[k] = (a, float(c), m, t), (float(c), b2, m2, t2)
            sides.append(text(runs))
        if any(sides):
            out['ways'][str(w['id'])] = sides

    # paths of their own
    F = []
    drives = [w for w in ways if w['kind'] in ('service', 'track') and OF.get(w.get('surface')) == GRAVEL and not w['bridge'] and not w['tunnel'] and not w.get('area')]
    for w in walks + drives:
        s, x, z, u = along(w['pts'], .5)
        if not len(s):
            continue
        t = np.array([-.25, -.1, .1, .25])[:, None] * w['width']
        y, warm, sun, green = T.at(x - u[:, 1] * t, z + u[:, 0] * t)
        lit = sun.sum() + green.sum()
        F.append((w, said(w) or (None if str(w['id']) in ours else w['surface']), float(np.median(y[sun])) if sun.sum() > 10 else None, float(np.median(warm[sun])) if sun.sum() > 10 else 0, green.sum() / max(1, lit), float(s[-1])))
    feat = lambda r: [math.log(r[2] / .25), r[3], min(r[4], .6)]    # noqa: E731
    known = [r for r in F[:len(F) - len(drives)] if r[2]]
    A, G = (np.array([feat(r) for r in known if OF.get(r[1], ASPHALT if r[1] == 'asphalt' else None) == k]) for k in (ASPHALT, GRAVEL))
    pull = np.linalg.solve(np.cov(A.T) + np.cov(G.T), G.mean(0) - A.mean(0))
    line = float(np.percentile(A @ pull, 89))
    print('gravel rule: right for %.0f %% of the asphalt, %.0f %% of the gravel' % (100 * (A @ pull < line).mean(), 100 * (G @ pull >= line).mean()))
    for w, m, y, *_ , length in (r for r in F):
        r = (w, m, y, *_, length)
        if not m and w['kind'] == 'footway':
            m = 'fine_gravel' if (ours[str(w['id'])] == GRAVEL if str(w['id']) in ours else y and w.get('footway') != 'sidewalk' and np.dot(feat(r), pull) >= line) else 'asphalt'
            out['guess'][str(w['id'])] = GRAVEL if m == 'fine_gravel' else 'A'
        if y and LEAST < math.log(y / T.street) < (PALEST if OF.get(m) == GRAVEL else MOST):
            out['foot'][str(w['id'])] = OF.get(m, ASPHALT) + chr(97 + T.level(y))

    out['islands'] = isle_codes(T, ways, said, survey['islands'])
    out['foot'].update({str(k): v for k, v in PATHS.items()})
    return out, metres


def place(q):
    """the name of an island of the survey in the table"""
    return f'{q[1]:g},{q[2]:g}'


def isle_codes(T, ways, said, survey):
    """{ "x,z": code }: the surface of a mapped island within 2 m, the tone of the photo"""
    isles, out = [(np.array(w['pts'], float).reshape(-1, 2).mean(0), said(w)) for w in ways if w.get('footway') == 'traffic_island' and said(w)], {}
    tree = cKDTree(np.array([p for p, _ in isles]))
    for q in survey:
        _, x, z, ux, uz, wide, long = q[:7]
        b, a = np.meshgrid(np.linspace(-.5, .5, max(3, int(long / .2))) * (long - .8) + (0 if len(q) > 7 else long / 2), np.linspace(-.5, .5, 5) * max(.2, wide - .7))
        y, _, sun, _ = T.at(x - uz * a + ux * b, z + ux * a + uz * b)
        m = 0 if len(q) > 7 else long / 2
        d, i = tree.query([x + ux * m, z + uz * m])
        out[place(q)] = (OF.get(isles[i][1], ASPHALT) if d < 2.5 + long / 2 else ASPHALT) + (chr(97 + T.level(float(np.median(y[sun])))) if sun.sum() > 12 and LEAST < math.log(np.median(y[sun]) / T.street) < MOST else 'a')
    return out


def corner_codes(recs, made, corners):
    """A rounded corner is paved like the pavement next to it. recs: ways of roads.json; made: `ways` of the table; corners: those of the survey -> [code]"""
    at, codes = [], []
    for w in recs:
        if w['bridge'] or w['tunnel'] or not w.get('e'):
            continue
        e, (s, x, z, u) = np.array(w['e'], float).reshape(-1, 5), along(w['pts'], 1.0)
        for n, side in enumerate((-1, 1)):
            kerb, wide = (np.interp(s * 10, e[:, 0], e[:, c + n]) / 100 for c in (1, 3))
            t, a = side * (kerb + wide / 2), 0
            for f, tone, to in re.findall(r'([PSG]?)([a-u])([\d.]*)', made.get(str(w['id']), ('', ''))[n] or 'a'):
                b = float(to) if to else math.inf
                on = (wide > .3) & (s >= a) & (s < b)
                at.append(np.c_[x - u[:, 1] * t, z + u[:, 0] * t][on])
                codes += [f + tone] * int(on.sum())
                a = b
    tree, out = cKDTree(np.concatenate(at)), []
    for _, x, z, ax, az, bx, bz, r in (c[:8] for c in corners):
        l = math.hypot(ax + bx, az + bz) or 1
        d, i = tree.query([x + (ax + bx) / l * 1.5, z + (az + bz) / l * 1.5])
        out.append(codes[i] if d < r + 14 else 'a')
    return out


def surfaces():
    """{ way: what a way without a surface in the map is made of }"""
    return {int(k): 'fine_gravel' if v == GRAVEL else 'asphalt' for k, v in json.load(open(TABLE))['guess'].items()}


def packed(recs):
    """The part of render.json that src/world/roads/pavement.js reads; recs: ways of roads.json. What is as usual is left out."""
    d, by = json.load(open(TABLE)), {str(w['id']): w for w in recs}
    usual = lambda c: c == 'a' or len(c) == 1 and abs(ord(c) - 97 - MID - 1) <= 2    # noqa: E731
    bridged = {w['id'] for w in recs if w['bridge']}
    survey = json.load(open(os.path.join(HERE, 'street_survey.json')))
    foot = {k: c for k, c in d['foot'].items() if k in by and c != GRAVEL + 'a' and not usual(c)}
    return {'ways': {k: v for k, v in d['ways'].items() if k in by and any(s not in ('', 'a') for s in v)}, 'foot': foot,
            'corners': ' '.join(corner_codes(recs, d['ways'], survey['corners'])), 'islands': ' '.join([d['islands'].get(place(q), 'a') for q in survey['islands'] if q[0] not in bridged]
                                                         + [q['paved'] for q in json.load(open(os.path.join(HERE, 'roundabouts.json')))['islands'] if 'paved' in q])}


def islands_alone(T):
    """the islands measured against the carriageways' tone the table has"""
    ways = json.load(open(os.path.join(ROOT, 'public', 'data', 'roads', 'roads.json')))['ways']
    osm = {e['id']: e.get('tags', {}) for e in older.elements(json.load(open(os.path.join(ROOT, 'data-raw', 'osm', 'osm.json')))['elements']) if e['type'] == 'way'}
    T.street = json.load(open(TABLE))['street']
    return isle_codes(T, ways, lambda w: osm.get(w['id'], {}).get('footway:surface') or osm.get(w['id'], {}).get('surface'), json.load(open(os.path.join(HERE, 'street_survey.json')))['islands'])


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--photo', default=os.path.join(ROOT, 'data-raw', 'swissimage10'))
    ap.add_argument('--islands', action='store_true')
    a = ap.parse_args()
    if a.islands:
        got, m2 = {**json.load(open(TABLE)), 'islands': islands_alone(Tones(a.photo))}, {}
    else:
        got, m2 = measure(a.photo)
    with open(TABLE, 'w') as fh:
        json.dump(got, fh, separators=(',', ':'))
        fh.write('\n')
    print('street', got['street'], 'm2 of strips:', {k or 'asphalt': round(v) for k, v in m2.items()}, os.path.getsize(TABLE), 'bytes')
