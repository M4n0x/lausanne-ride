"""Surveyed deck lines (deck_survey.json, written by deck_survey.py) put into the street network.

The solver in build_roads.bridge_heights() draws a deck straight between its ends and reads a free end off the ground.
A footbridge that ends at a house, a lift or a stair tower has no ground there: it came out as a ramp into the valley.
Ways in deck_survey.json take their line from the survey instead, end to end, and this module keeps the network honest:
a way on the ground far below a deck's node gets a node of its own.
"""
import json
import math
import os

import numpy as np

import deck_west

HERE = os.path.dirname(os.path.abspath(__file__))
DECKS = {int(k): v for k, v in json.load(open(os.path.join(HERE, 'deck_survey.json')))['decks'].items()}
NODE = 9_300_000_000_000        # + way id * 100 + k: vertices of a surveyed line that are not OSM nodes
GROUND_NODE = 9_000_000_000_000  # + node id: the ground under a deck's node (as in build_roads.main)
UPPER_NODE = 9_400_000_000_000   # + node id: a second deck over the first one's node
REST_ID = 2_100_000_000          # + k: the part of a split way that lies on the ground
# mapped as a bridge, inside a building: the hall of the lift at the end of the Passerelle Lucy-Dutoit
DROP = {864114865} | deck_west.DROP
DECKS.update(deck_west.DECKS)       # (placed by hand)
LEVEL_DY, LEVEL_REACH = 2.5, 12.0  # a ground way that stays this far off the deck's level for so many metres is another level


def ashore(e, start, end):
    """A deck's record e without the metres at its start and end where the mapped bridge lies on the ground already, past the wall it starts
    from (w19). `land`: the mapped ends (x, z, node), up to which the way goes on along the ground."""
    P, land = [list(p) for p in e['pts']], [None, None]
    for side, cut in enumerate((start, end)):
        if not cut:
            continue
        Q = P[::-1] if side else P
        land[side] = [Q[0][0], Q[0][1], Q[0][3]]
        while cut >= (L := math.dist(Q[0][:2], Q[1][:2])) - 0.3:
            cut -= L
            Q = Q[1:]
        cut = max(cut, 0)
        Q = [[round(a + (b - a) * cut / L, k) for a, b, k in zip(Q[0][:3], Q[1][:3], (1, 1, 2))] + [0]] + Q[1:] if cut else [Q[0][:3] + [0]] + Q[1:]
        P = Q[::-1] if side else Q
    return {**e, 'pts': P, 'land': land}


def geometry(ways):
    """Plan lines, before the ways are classified. Shared nodes take the other ways with them."""
    out, moved, k = [], {}, 0
    for w in ways:
        wid = w['osm']['id']
        if wid in DROP:
            continue
        out.append(w)
        d = DECKS.get(wid)
        if not d:
            continue
        P = d['pts']
        if d.get('split'):          # the way goes on along the ground behind its last deck node
            i = w['nodes'].index(P[-1][3])
            tags = {t: v for t, v in w['tags'].items() if t not in ('bridge', 'layer')}
            out.append({**w, 'osm': {**w['osm'], 'id': REST_ID + k}, 'tags': tags, 'nodes': w['nodes'][i:],
                        'x': w['x'][i:].copy(), 'z': w['z'][i:].copy(), 'closed': False})
            k += 1
        w['x'], w['z'] = np.array([p[0] for p in P]), np.array([p[1] for p in P])
        w['nodes'] = [p[3] or NODE + wid * 100 + j for j, p in enumerate(P)]
        w['survey'] = [float(p[2]) for p in P]
        w['closed'] = False
        for side, q in enumerate(d.get('land', ())):       # ... or before its first one
            if q:
                n, (a, b) = w['nodes'][-side], P[-side][:2]
                tags = {t: v for t, v in w['tags'].items() if t not in ('bridge', 'layer', 'bridge:structure')}
                rest = {**w, 'osm': {**w['osm'], 'id': REST_ID + k, 'tags': tags}, 'tags': tags, 'nodes': [n, q[2]], 'x': np.array([a, q[0]]), 'z': np.array([b, q[1]]), 'closed': False}
                out.append({t: v for t, v in rest.items() if t != 'survey'})
                k += 1
        for p in (*P, *((q[0], q[1], 0, q[2]) for q in d.get('land', ()) if q)):
            if p[3]:
                moved[p[3]] = (p[0], p[1])
    for w in out:
        if w.get('survey'):
            continue
        for j, n in enumerate(w['nodes']):
            if n in moved:
                w['x'][j], w['z'][j] = moved[n]
    return out


def separate(ways, hf, report):
    """Levels apart: a ground way (or a second deck) at another height than the surveyed deck keeps its place in plan and
    gets a node of its own, so that no route climbs from one to the other."""
    deck_y, shared = {}, set()
    split = []
    for w in ways:
        if w.get('survey'):
            for j, (n, y) in enumerate(zip(w['nodes'], w['survey'])):
                if n in deck_y and abs(deck_y[n] - y) > 1.0:
                    w['nodes'][j] = UPPER_NODE + n
                    split.append([w['osm']['id'], n])
                else:
                    deck_y.setdefault(n, y)
        elif w['bridge']:
            shared.update(w['nodes'])

    def off(w, j, y):
        best = abs(float(hf.h(w['x'][j], w['z'][j])) - y)
        for st in (-1, 1):
            s, i = 0.0, j
            while 0 <= i + st < len(w['nodes']) and s < LEVEL_REACH:
                x0, z0, x1, z1 = w['x'][i], w['z'][i], w['x'][i + st], w['z'][i + st]
                L = math.hypot(x1 - x0, z1 - z0)
                for t in np.arange(1.0, min(L, LEVEL_REACH - s) + 1e-6, 1.0):
                    best = min(best, abs(float(hf.h(x0 + (x1 - x0) * t / L, z0 + (z1 - z0) * t / L)) - y))
                s, i = s + L, i + st
        return best

    for w in ways:
        if w['bridge'] or w.get('survey'):
            continue
        for j, n in enumerate(w['nodes']):
            if n in deck_y and n not in shared and off(w, j, deck_y[n]) > LEVEL_DY:
                w['nodes'] = list(w['nodes'])
                w['nodes'][j] = GROUND_NODE + n
                split.append([w['osm']['id'], n])
    report['surveySplit'] = split
    print('surveyed decks:', sum(1 for w in ways if w.get('survey')), 'levels taken apart:', split)
