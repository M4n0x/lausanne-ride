"""No retaining wall in the opening of a stair (w19): the part of a wall that lies over a flight, or on the ring of a round well, is taken out; the flight
brings its own sides (src/world/stairs/mesh.js). A wall that a model draws (`h`) stays whole: it only parts the ground, and beyond the ends of the
opening nothing else did (report 155: the terrace's ground sloped down to the yard before the masonry under the stairs). Called by pipeline/walls/build.py at its end, or alone with `--stairs`."""
import json
import math
import os

import numpy as np
from shapely.geometry import LineString, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
ROOM, RING, BEFORE = 0.22, 1.9, 0.6   # m beside the treads; m round a well's opening; m before an end
CHEEK = 0.6                           # m beside the treads of a flight built by hand: its cheek, which the search for walls takes for one


def wells():
    with open(os.path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json')) as f:
        return json.load(f)['wells']


def openings():
    p = os.path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json')
    if not os.path.exists(p):
        return []
    with open(p) as f:
        S = json.load(f)
    out = []
    for f in S['flights']:
        if f.get('fixed'):
            continue
        p = np.array(f['p'], float).reshape(-1, 2); out.append(LineString(p).buffer(f['w'] / 2 + ROOM, cap_style='flat', join_style='mitre'))
        for a, b, bit in ((p[0], p[1], 1), (p[-1], p[-2], 2)):      # and the way on to it
            if not f.get('shut', 0) & bit:
                out.append(LineString([a - (a - b) / np.hypot(*(a - b)) * 0.05, a + (a - b) / np.hypot(*(a - b)) * BEFORE]).buffer(f['w'] / 2 - 0.1, cap_style='flat'))
    return out + [Point(w['x'], w['z']).buffer(w['r'] + RING) for w in S['wells']]


def cheeks():
    p = os.path.join(ROOT, 'public', 'data', 'stairs', 'stairs.json')
    if not os.path.exists(p):
        return []
    with open(p) as f:
        return [LineString(np.reshape(q['p'], (-1, 2))).buffer(q['w'] / 2 + CHEEK, cap_style='flat', join_style='mitre') for q in json.load(f)['flights'] if q.get('fixed')]


STUB = 0.4         # m


def without_stubs(p, pits, tree):
    """p ([x, z, foot, top] in a row) without a last leg of a hand's length that turns round a corner at the opening of a stair: what is left where a wall was cut or
    moved off the steps (the line turned back on itself by 0.3 m beside the stairs of Chauderon)."""
    P = np.array(p, float).reshape(-1, 4)
    for _ in (0, 1):
        while len(P) > 2:
            u, v = P[1, :2] - P[0, :2], P[2, :2] - P[1, :2]
            if np.hypot(*u) >= STUB or u @ v >= 0.5 * np.hypot(*u) * np.hypot(*v) or not any(pits[i].distance(Point(P[0, :2])) < 0.6 for i in tree.query(Point(P[0, :2]).buffer(0.6))):
                break
            P = P[1:]
        P = P[::-1]
    return p if len(P) * 4 == len(p) else [round(float(v), 2) for v in P.ravel()]


def found(w):
    """a wall of a rule, none mapped, measured or placed by hand"""
    return w.get('id') is None or str(w['id']).startswith(('street-', 'cliff'))


def clear(d):
    pits = openings(); tree = STRtree(pits) if pits else None; hand = cheeks()
    if not pits:
        return d
    at = d.get('gone', []); taken = {g[0] for g in at}
    nums = [i for i in range(len(d['walls']) + len(at)) if i not in taken]
    walls, more, gone, cut = [], [], [], 0
    for n, w in zip(nums, d['walls']):
        P = np.array(w['p'], float).reshape(-1, 4); keep = None
        if (w.get('nt') or w['k'] in ('bank', 'drop')) and any(np.hypot(P[:, 0] - o['x'], P[:, 1] - o['z']).min() < 9 for o in wells()):
            cut += 1; gone.append([n, w.get('m', 0)]); continue      # guards and banks round the crater the survey makes of it
        if w['k'] not in ('portal', 'barrel') and not w.get('o') and not w.get('h') and len(P) > 1:      # (`o` ends in the air over the flight: walls/build.py OPEN_BELOW)
            L = LineString(P[:, :2]); hit = [pits[i] for i in tree.query(L) if pits[i].intersection(L).length > 0.02] + [q for q in hand if found(w) and q.intersection(L).length > 0.02]
            if hit:
                left = L.difference(unary_union(hit)); S = np.r_[0, np.cumsum(np.hypot(*np.diff(P[:, :2], axis=0).T))]; keep = []
                for g in getattr(left, 'geoms', [left]):
                    if g.is_empty or g.length < 0.5:
                        continue
                    s0, s1 = sorted((L.project(Point(g.coords[0])), L.project(Point(g.coords[-1]))))
                    s = np.r_[s0, S[(S > s0 + 0.05) & (S < s1 - 0.05)], s1]
                    x = [w.get('x', (0, 0))[0] if s0 < 0.05 else 0, w.get('x', (0, 0))[1] if s1 > L.length - 0.05 else 0]    # (an end made here is not eased)
                    keep.append(([round(float(np.interp(q, S, P[:, c])), 2) for q in s for c in range(4)], x))
        if keep is None:
            walls.append(w); continue
        cut += 1
        if not keep:
            if not w.get('g'):
                gone.append([n, w.get('m', 0)])
            continue
        for k, (p, x) in enumerate(sorted(keep, key=lambda q: len(q[0]), reverse=True)):
            v = {**{a: b for a, b in w.items() if a != 'x'}, 'p': p, **({'x': x} if any(x) else {})}
            if isinstance(w.get('b'), list):
                v['b'] = max(w['b'])
            (walls if k == 0 else more).append(v)
    print(f'{cut} walls cut or taken out where stairs lie, {len(more)} parted')
    return {**d, 'gone': sorted(at + gone), 'walls': [w if w['k'] in ('portal', 'barrel') else {**w, 'p': without_stubs(w['p'], pits, tree)} for w in walls + more]}
