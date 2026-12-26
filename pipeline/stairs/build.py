#!/usr/bin/env python3
"""Stairs in the open -> public/data/stairs/stairs.json (format: src/world/stairs/pits.js).

    .venv/bin/python -W ignore pipeline/stairs/build.py

From survey.json (measured, survey.py) and by_hand.json (places the laser cannot show alone), with the ways of roads.json and the tags of OSM.
Runs after build_roads.py. A flight the survey does not show (under a roof, under trees) is left out here: the roads layer goes on drawing
it over the ground as before.
"""
import json
import math
import os
import re
import sys

import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'metro'))
sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'stairs'))
import widths                                          # noqa: E402
RISER = 0.165
PALE, OLD = 0, 1                                       # concrete, dressed stone


def once(pairs):
    """An object of a list made by hand: a flight entered twice would silently replace the first entry (it did: 168244576, w19)."""
    d = dict(pairs)
    assert len(d) == len(pairs), f'entered twice: {sorted(k for k in d if sum(q == k for q, _ in pairs) > 1)}'
    return d


def read(*p):
    with open(os.path.join(ROOT, *p)) as f:
        return json.load(f, object_pairs_hook=once)


def others():
    """Ways whose stairs another layer draws: open metro stairs, the covered Escaliers du Marché, stairs in a hero model"""
    from wells import STAIRWELLS
    ids = {int(i) for w in STAIRWELLS for i in [*w.get('ways', []), *w.get('osm', [])]}
    ids |= {i for f in read('pipeline', 'heroes', 'escaliers.json')['flights'] for i in (f['id'], *f.get('with', []))}
    with open(os.path.join(ROOT, 'src', 'world', 'roads', 'build.js')) as f:
        m = re.search(r'HERO_SURFACES = new Set\(\[([^\]]*)\]', f.read())
    ids |= {int(i) for i in read('pipeline', 'heroes', 'colombes.json')['ways']}      # Sentier des Colombes
    return ids | {int(i) for i in re.findall(r'\d{5,}', m.group(1))}


STEEP = 0.55                                           # rise over run: 16.5 cm on 30 cm; a riser of 17 cm on less than 28 cm is a measuring slip


def gentle(y):
    """The survey sees the edges of a landing half a step off, a short flight between two of them comes out too steep: it gets its length back from what lies flat beside it"""
    y = [list(q) for q in y]
    for _ in range(4):
        for k in range(1, len(y)):
            rise = abs(y[k][1] - y[k - 1][1]); need = rise / STEEP - (y[k][0] - y[k - 1][0])
            if rise < 0.12 or need < 0.01:
                continue
            def room(a, b):                            # how much of the piece from a to b it may take
                return max(0., b[0] - a[0] - max(0.05, abs(b[1] - a[1]) / STEEP))
            r0 = room(y[k - 2], y[k - 1]) if k > 1 else 0.; r1 = room(y[k], y[k + 1]) if k + 1 < len(y) else 0.
            a = min(r0, max(need / 2, need - r1)); b = min(r1, need - a)
            y[k - 1][0] = round(y[k - 1][0] - a, 2); y[k][0] = round(y[k][0] + b, 2)
    return y


def filled(v, y, L):
    """The ground beside a flight without gaps: from its neighbours, else the flight's own level"""
    k = [i for i, a in enumerate(v) if a is not None]
    if not k:
        return None
    return [round(float(np.interp(i, k, [v[q] for q in k])), 2) for i in range(len(v))]


def steps(y, count):
    """How many steps each piece of the profile has: as many as the map says, shared out by height; else risers of RISER"""
    rise = [abs(b[1] - a[1]) if abs(b[1] - a[1]) > max(0.06, 0.1 * (b[0] - a[0])) else 0 for a, b in zip(y, y[1:])]
    total = sum(rise)
    if total < 0.1:
        return [0] * len(rise)
    per = total / count if count and 0.11 < total / count < 0.215 else RISER
    n = [max(1, round(r / per), math.ceil(r / 0.215)) if r else 0 for r in rise]
    return [min(q, max(1, int((b[0] - a[0]) / 0.16))) if q else 0 for q, a, b in zip(n, y, y[1:])]


def clean(y):
    """A single step between two landings comes out of the survey as two knots at one place (or the wrong way round): it gets the length of a step"""
    y = [list(q) for q in y]
    for k in range(1, len(y)):
        need = min(1.0, max(0.3, abs(y[k][1] - y[k - 1][1]) / 0.6))
        if abs(y[k][1] - y[k - 1][1]) > 0.05 and y[k][0] - y[k - 1][0] < 0.3 and 1 < k < len(y) - 1:
            m = (y[k][0] + y[k - 1][0]) / 2
            y[k - 1][0], y[k][0] = max(y[k - 2][0] + 0.05, m - need / 2), min(y[k + 1][0] - 0.05, m + need / 2)
        elif abs(y[k][1] - y[k - 1][1]) > 0.05 and y[k][0] - y[k - 1][0] < 0.3:     # at an end: the end's own knot goes
            y[k][1] = y[k - 1][1] = y[k - 1][1] if k == len(y) - 1 else y[k][1]
    out = [y[0]]
    for q in y[1:]:
        if q[0] > out[-1][0] + 0.02:
            out.append([round(q[0], 2), q[1]])
    return out


def shut(f):
    """`shut` (bit 1 start, bit 2 end): the foot of a flight that leads to a door or a passage under the terrace. The survey shows the pit's end wall
    up to 2.5 m past the mapped end: the flight is carried on to it, and the ground behind it stays up there."""
    from surface import bare
    p = np.array(f['p']).reshape(-1, 2); bits = 0
    for e, bit in ((0, 1), (-1, 2)):
        y = f['y'][1 if e == 0 else -1]
        g = [f[k][e] for k in 'lr' if k in f]
        if len(g) < 2 or min(g) - y < 1.8 or y > min(f['y'][1::2]) + 0.1:
            continue
        a, b = (p[0], p[1]) if e == 0 else (p[-1], p[-2]); u = (a - b) / np.hypot(*(a - b)); o = np.arange(0, 2.6, 0.1)
        h = bare(a[0] + u[0] * o, a[1] + u[1] * o); k = np.nonzero(h - y > 0.6 * (min(g) - y))[0]
        if not len(k) or np.nanmedian(bare(a[0] + u[0] * (o[k[0]] + np.array([.8, 1.2, 1.6])), a[1] + u[1] * (o[k[0]] + np.array([.8, 1.2, 1.6])))) - y < 0.6 * (min(g) - y):
            continue
        d = max(0.0, float(o[k[0]]) - 0.1); bits |= bit
        if d > 0.15:
            q = a + u * d
            if e == 0:
                f['p'][:2] = [round(float(v), 2) for v in q]; f['y'] = [0, y, *[round(v + d, 2) if i % 2 == 0 else v for i, v in enumerate(f['y'])]]; f['n'] = [0, *f['n']]
            else:
                f['p'][-2:] = [round(float(v), 2) for v in q]; f['y'] += [round(f['y'][-2] + d, 2), y]; f['n'] = [*f['n'], 0]
    if 'sub' in f:
        g = [f[k][-f['sub']] for k in 'lr' if k in f]
        if len(g) == 2 and min(g) - f['y'][1 if f['sub'] == 0 else -1] > 1.8:
            bits |= f['sub'] + 1
    if bits:
        f['shut'] = bits
    return bits


def gaps(flights, ways):
    """No railing where a bridge spans a flight, nor where a path at about the level of the treads runs on the very edge (`gap`: [side, from s, to s])"""
    from shapely.geometry import LineString, Point
    from shapely.strtree import STRtree
    L = [w for w in ways.values() if not w['tunnel'] and w['kind'] not in ('elevator', 'platform', 'corridor') and len(w['pts']) > 3]
    lines = [LineString(np.reshape(w['pts'], (-1, 2))) for w in L]; tree = STRtree(lines); n = 0
    for f in flights:
        p = np.array(f['p'], float).reshape(-1, 2); d = np.diff(p, axis=0); S = np.r_[0, np.cumsum(np.hypot(*d.T))]; T = S[-1]
        s = np.linspace(0, T, max(2, int(T / 0.25) + 1)); i = np.clip(np.searchsorted(S, s, 'right') - 1, 0, len(d) - 1); u = d[i] / np.hypot(*d[i].T)[:, None]
        c = p[i] + u * (s - S[i])[:, None]; y = np.interp(s, f['y'][::2], f['y'][1::2])
        near = [j for j in tree.query(LineString(p).buffer(f['w'] / 2 + 1.5)) if L[j]['id'] != f['id'] and L[j]['id'] not in f.get('with', [])]
        for side, k in ((-1, 'l'), (1, 'r')):
            g = f.get(k); g = np.interp(s / T, np.linspace(0, 1, len(g)), g) if g else y
            e = c + side * (f['w'] / 2 + 0.12) * np.c_[-u[:, 1], u[:, 0]]
            on = np.array([any(lines[j].distance(Point(q)) < (L[j]['width'] / 2 if L[j]['bridge'] else 0.55) and (L[j]['bridge'] or abs(b - a) < 1.0) for j in near) for q, a, b in zip(e, y, g)])
            for a in np.flatnonzero(on & ~np.r_[False, on[:-1]]):
                b = a
                while b + 1 < len(on) and on[b + 1]:
                    b += 1
                f.setdefault('gap', []).append([side, round(float(max(0, s[a] - .2)), 2), round(float(min(T, s[b] + .2)), 2)]); n += 1
    print(n, 'gaps in railings for bridges and paths on the edge')


def ways_in(flights, ways):
    """Where another path crosses the side of a flight it is open there (`open`: [side, from s, to s]), and no wall stands across a path beside an end
    (`nowing`: [end, side]). Only paths at the level of the treads."""
    from shapely.geometry import LineString
    from shapely.strtree import STRtree
    gaps(flights, ways)
    L = [w for w in ways.values() if not w['bridge'] and not w['tunnel'] and w['kind'] not in ('elevator', 'platform', 'corridor') and len(w['pts']) > 3]
    lines = [LineString(np.reshape(w['pts'], (-1, 2))) for w in L]; tree = STRtree(lines); by = {f['id']: f for f in flights}; n = level_n = 0
    at = {m: w['pts'][2 * k:2 * k + 2] for w in ways.values() for k, m in enumerate(w['nodes'])}
    meet = {f['id']: {m for i in [f['id'], *f.get('with', [])] if i in ways for m in ways[i]['nodes']} for f in flights}
    level = lambda f, s: float(np.interp(s, f['y'][::2], f['y'][1::2]))
    for f in flights:
        p = np.array(f['p'], float).reshape(-1, 2); own = LineString(p); T = own.length; h = f['w'] / 2 + 0.12
        for side in (-1, 1):
            edge = own.offset_curve(side * h)           # (shapely: left is positive, and z runs south: that is our right)
            if edge.is_empty or edge.geom_type != 'LineString':
                continue
            for i in tree.query(edge.buffer(1.0)):
                w = L[i]
                if w['id'] == f['id'] or w['id'] in f.get('with', []):
                    continue
                for q in getattr(edge.intersection(lines[i]), 'geoms', [edge.intersection(lines[i])]):
                    if q.is_empty or q.geom_type != 'Point':
                        continue
                    s = own.project(q); y = level(f, s); g = f.get('r' if side > 0 else 'l'); o = by.get(w['id'])
                    there = level(o, lines[i].project(q) * LineString(np.reshape(o['p'], (-1, 2))).length / lines[i].length) if o else float(np.interp(s / T, np.linspace(0, 1, len(g)), g)) if g else y
                    meets = [n for n in meet[f['id']] & set(w['nodes']) if math.dist(at[n], (q.x, q.y)) < h + 1.5]
                    if abs(there - y) > 0.8 and not meets:
                        continue
                    a = own.interpolate(max(0, s - .2)); b = own.interpolate(min(T, s + .2)); t = np.array([b.x - a.x, b.y - a.y]); t /= np.hypot(*t)
                    k = lines[i].project(q); a, b = lines[i].interpolate(max(0, k - .3)), lines[i].interpolate(k + .3); v = np.array([b.x - a.x, b.y - a.y]); v /= max(1e-6, np.hypot(*v))
                    half = min(2.5, (min(w['width'], 3) / 2 + 0.3) / max(0.3, abs(t[0] * v[1] - t[1] * v[0])))
                    f.setdefault('open', []).append([side, round(max(0, s - half), 2), round(min(T, s + half), 2)]); n += 1
                    if meets and g and len(g) > 1:     # it joins the flight there: the ground beside it is on the level of the treads (the survey may have read a wall or the bank)
                        for c, v in zip(np.linspace(0, T, len(g)), range(len(g))):
                            if abs(c - s) < half + 0.5 * T / (len(g) - 1) and abs(g[v] - level(f, c)) > 0.3:
                                g[v] = round(level(f, c), 2); level_n += 1
        for e in (0, 1):
            a, b = (p[0], p[1]) if e == 0 else (p[-1], p[-2]); u = (a - b) / np.hypot(*(a - b)); r = np.array([-u[1], u[0]]) * (1 if e else -1)
            for side in (-1, 1):
                wing = LineString([a + r * side * (f['w'] / 2 + 0.1), a + r * side * (f['w'] / 2 + 2.6)])
                if any(L[i]['id'] != f['id'] and lines[i].distance(wing) < 0.45 for i in tree.query(wing.buffer(0.5))):
                    f.setdefault('nowing', []).append([e, side])
    print(n, f'times a path joins a flight from the side, {level_n} places beside it set to the level of the treads')


def unhook(p, y):
    """A short first or last piece that runs back over the flight is left out of the line"""
    p = np.array(p, float).reshape(-1, 2); y = [list(q) for q in y]
    for _ in range(2):                                 # (the end, then the start)
        p, L = p[::-1], np.hypot(*np.diff(p, axis=0).T).sum(); y = [[L - s, h] for s, h in y[::-1]]
        if len(p) > 2:
            a, b = p[1] - p[0], p[2] - p[1]; la = np.hypot(*a)
            if la < 0.8 and a @ b < -0.5 * la * np.hypot(*b):
                p = np.delete(p, 1, 0); cut = L - np.hypot(*np.diff(p, axis=0).T).sum()
                y = [[s - cut, h] for s, h in y]; k = [q for q in y if q[0] >= 0]
                y = ([[0.0, float(np.interp(0, *zip(*y)))]] if k[0][0] > 0.01 else []) + k
    return [c for q in p.tolist() for c in q], [[round(s, 2), h] for s, h in y]


def swings(y):
    """Up and down again: no flight, the line runs over something else"""
    d = [b[1] - a[1] for a, b in zip(y, y[1:])]
    return min(sum(q for q in d if q > 0), -sum(q for q in d if q < 0)) > 0.6


def free(flights):
    """A side whose level is no ground but the top of a wall or a roof: the bare ground 4 to 6 m out lies 3 m and more lower. That wall stands free
    (`fl`, `fr`), the ground behind it stays as it is."""
    sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'terrain'))
    from surface import bare
    n = 0
    for f in flights:
        p = np.array(f['p']).reshape(-1, 2); d = np.diff(p, axis=0); S = np.r_[0, np.cumsum(np.hypot(*d.T))]
        for k, sd in (('l', -1), ('r', 1)):
            if k not in f:
                continue
            s = np.linspace(0, S[-1], len(f[k])); i = np.clip(np.searchsorted(S, s, 'right') - 1, 0, len(d) - 1); u = d[i] / np.hypot(*d[i].T)[:, None]
            c = p[i] + u * (s - S[i])[:, None]; o = f['w'] / 2 + np.array([4., 5., 6.])
            b = np.array([bare(c[:, 0] - sd * u[:, 1] * a, c[:, 1] + sd * u[:, 0] * a) for a in o])
            y = np.interp(s, f['y'][::2], f['y'][1::2]); g = np.array(f[k])
            if np.mean((g - y > 2.5) & (g - np.nanmedian(b, axis=0) > 3)) > 0.4 or f['id'] in FREE:
                f['f' + k] = 1; n += 1
    print(n, 'sides with a wall that stands free')


FREE = {949415049}                                     # Escalier de Bel-Air: both sides are terraces on houses


def main():
    from survey import CHAINS
    survey, hand = read('pipeline', 'stairs', 'survey.json'), read('pipeline', 'stairs', 'by_hand.json')
    ways = {w['id']: w for w in read('public', 'data', 'roads', 'roads.json')['ways']}
    osm = {e['id']: e.get('tags', {}) for e in read('data-raw', 'osm', 'osm.json')['elements'] if e['type'] == 'way'}
    measured = read('pipeline', 'roads', 'street_survey.json').get('paths', {})
    sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'shore'))
    from shore import quay_flights
    quay = quay_flights()                              # the steps at the openings of the quay's parapet (w19, report 67): two are in the map
    skip, flights, why = others() | set(hand['skip']) | {f['id'] for f in quay} | {i for f in hand['flights'].values() for i in f.get('with', [])}, [], {}
    for i, v in survey.items():
        i = int(i); w = ways.get(i)
        if not w or i in skip or str(i) in hand['flights'] or w['bridge'] or w['tunnel']:
            continue
        tags, chain = osm.get(i, {}), CHAINS.get(i, [])
        count = w.get('stepCount') if not chain else None
        if 'y' not in v or tags.get('indoor') == 'yes' or tags.get('covered') == 'yes' or tags.get('conveying'):
            why[i] = 'not seen'; continue
        y = clean(v['y']); climb = max(q[1] for q in y) - min(q[1] for q in y)
        if climb < 0.12 or (count and climb < 0.45 * count * 0.16):
            why[i] = 'level in the survey'; continue
        if climb / v['L'] > 1.1 or max(abs(b[1] - a[1]) / max(0.05, b[0] - a[0]) for a, b in zip(y, y[1:]) if abs(b[1] - a[1]) > 0.4 or b[0] - a[0] > 0.3) > 1.6 or swings(y):
            why[i] = 'too steep to be a flight'; continue
        p = v.get('p') or [c for q in [i, *chain] for c in (ways[q]['pts'] if q == i else ways[q]['pts'][2:])]
        if len(p) > 4:
            p, y = unhook(p, y)
        m = measured.get(str(i)); m = m[0] if isinstance(m, list) else m
        width = m if m and not chain else v['w'] if 1.1 <= v.get('w', 0) <= 9 else w['width']
        f = dict(id=i, p=[round(c, 2) for c in p], w=round(width, 1), y=[c for q in y for c in q], n=steps(y, count),
                 m=OLD if tags.get('surface') in ('sett', 'stone', 'rock', 'cobblestone', 'unhewn_cobblestone') else PALE)
        if chain:
            f['with'] = chain
        f['y'] = [c for q in gentle(y) for c in q]
        for k in 'lr':
            g = filled(v[k], y, v['L'])
            if g:
                f[k] = g
            t = v['t' + k]                             # a parapet: the top beside the treads over the ground and over the treads
            if g and (q := [a for a, b, s in zip(t, g, np.linspace(0, v['L'], len(g))) if a is not None
                            and 0.5 < a - max(b, np.interp(s, [c[0] for c in y], [c[1] for c in y])) < 1.6]) and len(q) > 0.6 * len(g):
                f['p' + k] = 1
        left, right = tags.get('handrail:left'), tags.get('handrail:right')
        f['h'] = (1 if left == 'yes' or (tags.get('handrail') == 'yes' and left != 'no') else 0) | (2 if right == 'yes' or (tags.get('handrail') == 'yes' and right != 'no' and width > 1.6) else 0)
        if np.abs(p).reshape(-1, 2).max(0)[0] > 1249 or np.abs(p).reshape(-1, 2).max(0)[1] > 1499:
            why[i] = 'past the edge of the map'; continue
        flights.append({k: q for k, q in f.items() if q not in (0, None) or k in 'mh'})
    subways = {w['nodes'][e]: w['id'] for w in ways.values() if w['tunnel'] and w['kind'] in ('footway', 'path', 'pedestrian', 'cycleway') for e in (0, -1)}
    for f in flights:                                  # the end at a subway: the opening in its end wall stays free
        w = ways[f['id']]
        for e in (0, -1):
            if not f.get('with') and w['nodes'][e] in subways and f['y'][1 if e == 0 else -1] < max(f['y'][1], f['y'][-1]) - 1.5:
                f['sub'] = 0 if e == 0 else 1
    narrow = read('pipeline', 'stairs', 'widths.json')   # treads narrower than the opening the survey took for them (widths.py)
    for f in flights:
        if str(f['id']) in narrow:
            widths.apply(f, narrow[str(f['id'])])
    near = read('pipeline', 'stairs', 'sides.json')      # the ground right beside them, at the width they have now (survey.py --sides)
    for f in flights:
        v = near.get(str(f['id'])); L = f['y'][-2]
        if v and v['w'] == f['w'] and len(v['p']) == len(f['p']) and np.abs(np.subtract(v['p'], f['p'])).max() < 0.05:
            for k in 'lr':
                if f.get(k) and any(a is not None for a in v[k]):
                    # (as before: what was not seen there, and a drop of more than a storey's half, whose wall stands a little further out)
                    f[k] = [round(float(a if a is not None and abs(a - b) < 1.5 else b), 2) for a, b in zip(v[k], np.interp(np.linspace(0, L, len(v[k])), np.linspace(0, L, len(f[k])), f[k]))]
    for f in flights:                                  # single places beside a flight where the survey took the yard below for its side: [side, first, last value, level]
        for k, i, j, h in hand.get('sides', {}).get(str(f['id']), {}).get('set', []):
            f[k][i:j + 1] = [h] * (j + 1 - i)
    free(flights)
    print('pits that end at a wall:', [f['id'] for f in flights if not f.get('with') and shut(f)])
    flights += [dict(f, id=int(i)) for i, f in hand['flights'].items()]
    # the covered Escaliers du Marché: opening and levels here, all that is to be seen of them in src/world/heroes/escaliers.js
    flights += [dict({k: v for k, v in f.items() if k not in ('name', 'walls', 'hand')}, own=1, m=OLD, h=0) for f in read('pipeline', 'heroes', 'escaliers.json')['flights']]
    flights += quay
    ways_in([f for f in flights if not f.get('fixed')], ways)
    out = dict(flights=flights, wells=hand['wells'], solids=[{k: v for k, v in o.items() if k != 'why'} for o in hand['solids']])
    os.makedirs(os.path.join(ROOT, 'public', 'data', 'stairs'), exist_ok=True)
    p = os.path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json')
    with open(p, 'w') as f:
        json.dump(out, f, separators=(',', ':'))
    n = {}
    for q in why.values():
        n[q] = n.get(q, 0) + 1
    print(f"{len(flights)} flights, {len(out['wells'])} wells, {os.path.getsize(p) // 1024} KB; left to the roads layer: {n}; steps {sum(sum(f['n']) for f in flights)}")


if __name__ == '__main__':
    main()
