#!/usr/bin/env python3
"""The state every `rebuild.sh ground` starts from, whatever the last run left (w19).

Walls are looked for on the ground of the last bake, and the ground steps at the walls of the last run. Started from what lay there, two runs
over the same sources gave two grounds: spots moved from run to run, and one lucky or unlucky run stayed. So the first step puts back the
survey with its fixes (height.bin, and the ground before the walls), and takes the walls away; the rounds of rebuild.sh find them again.

The ground also needs what is built after it: outlines of houses, the start lines of the bike stations, parked cars, trees at the water. Those
follow the ground in their turn. Taken from the last run, ground and outlines chased each other: every run gave the other one of two grounds,
3,300 corners apart, up to 17 m beside some houses and walls. So `start/` holds one state of them, and every run starts from it.

  .venv/bin/python pipeline/terrain/start.py                        # puts the start state in place (first step of rebuild.sh ground)
  .venv/bin/python pipeline/terrain/start.py --take 250,-742,40 ..  # after a change of houses, stations or parking: takes them from public/data as
                                                                    # last built into start/, within 40 m of (250, -742); then rebuild once more
  .venv/bin/python pipeline/terrain/start.py --take all             # everything: the ground may then settle in the other state here and there"""
import gzip
import json
import os
import shutil
import struct
import sys

import numpy as np
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from condition_corridors import ORIG, OUT, ROOT, load_height

sys.path.insert(0, os.path.join(ROOT, 'pipeline', 'walls'))
import wall_pack  # noqa: E402

START = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'start')
DATA = os.path.join(ROOT, 'public', 'data')
HOUSES, DOCKS, CARS, TREES = 'buildings/footprints.bin.gz', 'docks/docks.json', 'traffic/parked.json', 'trees/trees.bin.gz'
FIRM = 2753     # houses up to this number keep it from build to build
CUTS = os.path.join(ROOT, 'pipeline', 'buildings', 'collider_patches.json')


def held(f):
    return os.path.join(START, os.path.basename(f))


def rings(path):
    """[(id, y0, y1, n, bytes of the ring)] of a footprints.bin.gz."""
    b, out = gzip.decompress(open(path, 'rb').read()), []
    o = 8
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        i, y0, y1, n = struct.unpack_from('<IffI', b, o)
        out.append((i, y0, y1, n, b[o + 16:o + 16 + 8 * n]))
        o += 16 + 8 * n
    return out


def ring(g):
    return np.asarray(g.exterior.coords[:-1], '<f4').tobytes()


def write_rings(path, rows):
    b = b'CMF1' + struct.pack('<I', len(rows)) + b''.join(struct.pack('<IffI', *r[:4]) + r[4] for r in rows)
    with open(path, 'wb') as f:
        f.write(gzip.compress(b, 9, mtime=0))


def shapes(rows):
    """Outline of every house: {id: shape}."""
    by = {}
    for r in rows:
        g = Polygon(np.frombuffer(r[4], '<f4').reshape(-1, 2))
        by.setdefault(r[0], []).append(g if g.is_valid else g.buffer(0))
    return {i: unary_union(g) for i, g in by.items()}


def stand(now, start):
    """What the ground is built for where a hand-made house has taken the place of the survey's outline ("stands" in collider_patches.json): {id: shape}.
    The house is still there, only its walls come from elsewhere; without this the ground would lose it with the next --take."""
    by = {}
    for p in json.load(open(CUTS))['patches']:
        if p.get('stands') and p['building'] in now and p['building'] in start:
            i = p['building']
            by[i] = by.get(i, Point(0, 0).buffer(0)).union(start[i].intersection(Polygon(p['ring'])).difference(now[i]))
    return by


def unlike(now, start):
    """Houses whose outline is another one than the ground is built for (more than the few m2 by which it follows the ground): [(m2, x, z)]."""
    a, b = shapes(now), shapes(start)
    more, out = stand(a, b), []
    for i in (a.keys() | b.keys()):
        if i <= FIRM:
            g, h = a.get(i, Point(0, 0)).union(more.get(i, Point(0, 0))), b.get(i, Point(0, 0))
            d = g.symmetric_difference(h).area
            if d > 150 and d > 0.06 * max(g.area, h.area):
                c = (g if g.area else h).centroid
                out.append((round(d), round(c.x), round(c.y)))
    return sorted(out, reverse=True)


def take(places):
    """Houses, stations and cars within r of the places [(x, z, r)] as last built -> start/ (None: all files as they are)."""
    os.makedirs(START, exist_ok=True)
    if places is None:
        for f in (HOUSES, DOCKS, CARS, TREES):
            shutil.copyfile(os.path.join(DATA, f), held(f))
        return
    near = lambda g: any(g.distance(Point(x, z)) <= r for x, z, r in places)      # noqa: E731
    old, new = rings(held(HOUSES)), rings(os.path.join(DATA, HOUSES))
    go, come = ({i for i, g in shapes(q).items() if near(g)} for q in (old, new))
    more = stand(shapes(new), shapes(old))
    foot = {}
    for r in new:
        foot[r[0]] = min(foot.get(r[0], r[1]), r[1])
    # (storeys on columns are no house to the ground: built for them, it rose to the first floor inside the house on columns, Rue Caroline 11)
    whole = [(i, *next(r[1:3] for r in old if r[0] == i), ring(g)) for i, s in more.items() if i in come for g in getattr(s, 'geoms', [s]) if g.area > 1]
    write_rings(held(HOUSES), [r for r in old if r[0] not in go] + [r for r in new if r[0] in come and r[1] < foot[r[0]] + 3] +
                [(i, y0, y1, len(b) // 8, b) for i, y0, y1, b in whole])
    a, b = json.load(open(held(DOCKS))), json.load(open(os.path.join(DATA, DOCKS)))
    fresh = {d['id']: d for d in b['docks']}
    a['docks'] = [fresh.get(d['id'], d) if near(Point(d['x'], d['z'])) else d for d in a['docks']] + \
                 [d for d in b['docks'] if d['id'] not in {q['id'] for q in a['docks']}]
    json.dump(a, open(held(DOCKS), 'w'), separators=(',', ':'), ensure_ascii=False)
    a, b = json.load(open(held(CARS))), json.load(open(os.path.join(DATA, CARS)))
    rows = lambda c: [c[k:k + 4] for k in range(0, len(c), 4)]                     # noqa: E731
    a['cars'] = [v for r in [q for q in rows(a['cars']) if not near(Point(q[0] / 10, q[1] / 10))] +
                 [q for q in rows(b['cars']) if near(Point(q[0] / 10, q[1] / 10))] for v in r]
    json.dump(a, open(held(CARS), 'w'), separators=(',', ':'), ensure_ascii=False)
    print(f'taken: {len(come)} houses (were {len(go)}), stations and cars within reach of {len(places)} places')


if __name__ == '__main__':
    if not os.path.exists(ORIG):
        raise SystemExit(f'{os.path.relpath(ORIG, ROOT)} is missing: run bake_heightfield.py first')
    if '--take' in sys.argv:
        q = sys.argv[sys.argv.index('--take') + 1:]
        take(None if q == ['all'] else [tuple(map(float, s.split(','))) for s in q])
        raise SystemExit
    meta, H, _ = load_height()
    q = np.clip(np.round((H - meta['offset']) / meta['scale']), 0, 65535).astype('<u2')
    q.tofile(os.path.join(OUT, 'height.bin'))
    q.tofile(os.path.join(ROOT, 'data-raw', 'terrain', 'height.pre-walls.bin'))
    wall_pack.write({'version': 1, 'source': '', 'walls': []}, os.path.join(ROOT, 'public', 'data', 'walls', 'walls.json.gz'))
    other = unlike(rings(os.path.join(DATA, HOUSES)), rings(held(HOUSES)))
    for f in (HOUSES, DOCKS, CARS, TREES):
        shutil.copyfile(held(f), os.path.join(DATA, f))
    print('ground: the survey with its fixes; no walls; houses, stations, cars and trees of start/')
    for m2, x, z in other:
        print(f'  a house last built is another one than the ground is built for: ({x}, {z}), {m2} m2 (start.py --take {x},{z},30)')
