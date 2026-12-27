#!/usr/bin/env python3
"""What every wall is made of (w20, after report 129: "wall not matching the rest of the previous wall").

Of 1,209 places where one wall meets another, 237 went from stone to concrete and 488 from greenish to beige stone, wall by wall as a rule or
chance had it. Walls that meet are one wall in the street, so now they share it: `m` = 0 cut blocks, 1 concrete, 2 squared rubble in courses (most
old retaining walls of the city, going by photos of the Tunnel de la Barre, the Riponne and the Rue du Simplon), and `c`, the number their tone is picked by
(numberOf() in src/world/walls/format.js of one of them; the wall it belongs to has none).

By name: CONCRETE and LOOK. The rest is a guess: concrete along roads outside the old town, stone elsewhere; what the larger part of
joined walls would be, all of them are. build.py calls finish(); by hand on the finished file (nothing but `m` and `c` changes):
  .venv/bin/python pipeline/walls/stone.py [--put]"""
import collections
import gzip
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [p for p in (HERE, os.path.join(HERE, '..', 'terrain')) if p not in sys.path]
import corners, flon_sud, grancy, montolivet, north, simplon, southeast, tops, vaults, wall_pack, west  # noqa: E401,E402

BLOCKS, PLAIN, RUBBLE = 0, 1, 2
CONCRETE = grancy.CONCRETE | west.CONCRETE | north.CONCRETE | corners.CONCRETE | southeast.CONCRETE | set(flon_sud.NAMES) | set(montolivet.WALLS) | simplon.CONCRETE \
    | {f"top-{a['name']}.{n}" for a in tops.records() if a.get('stone') is None for n in range(len(a.get('walls', [])))}
# By name. Rubble as on photos: beside the fronts of the Tunnel de la Barre, the ramp and the big stair at the Riponne, the viaduct at the Rue du Simplon. The other names
# are a judgement nobody has checked on a photo: cut blocks for the terraces of the cathedral, the castle and the Palais de Rumine, the abutments of the Pont Bessières and
# the Pont Chauderon and the quay of the Beau-Rivage; rubble for the Grandes-Roches and the ramp of the Valentin
LOOK = {**{n: BLOCKS for n in ('cathedrale-sud', 'cathedrale-ouest', 'eveche-cour', 'chateau-esplanade', 'chateau-parapet', 'chateau-cour', 'chateau-cour-s', 'rumine-terrasse', 'rumine-palier',
                               'bessieres-culee-n', 'bessieres-culee-s', 'bessieres-ne', 'bessieres-no', 'bessieres-se', 'bessieres-so', 'chauderon-culee', 'chauderon-pont',
                               'beau-rivage-west', 'beau-rivage-east')},
        **{n: RUBBLE for n in (*vaults.WALLS, *vaults.DROPS, *simplon.STONE, 'grandes-roches', 'grandes-roches-cour', 'riponne-escalier', 'madeleine-garten', 'madeleine-spielplatz', 'madeleine-rand-n', 'madeleine-rand-s', 'valentin-rampe')}}
ROADS = {'primary', 'secondary', 'tertiary', 'residential', 'service', 'unclassified', 'living_street', 'busway', 'primary_link', 'secondary_link', 'tertiary_link'}
OLD_TOWN = (-450, 350, -1250, -550)             # x0, x1, z0, z1
REACH, OVERLAP = 0.8, 0.3                       # m: an end this near to another wall meets it, where both stand at the same height for so much


def number(w):
    """As numberOf() in src/world/walls/format.js: from its name, or from its place to 6 m."""
    def near(v):
        return math.floor(v / 6 + 0.5)
    h = 2166136261
    for ch in str(w['id']) if w.get('id') is not None else f"{near(w['p'][0])},{near(w['p'][1])}":
        h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    return h % 9973


def known(w):
    if w['k'] in ('portal', 'barrel'):
        return BLOCKS if w.get('a') or w.get('id') in vaults.STONE else PLAIN
    return PLAIN if w.get('id') in CONCRETE else LOOK.get(w.get('id'))


def by_rule(w):
    """Concrete or stone, of a wall nothing is known about."""
    p = w['p']
    k = len(p) // 8 * 4
    x0, x1, z0, z1 = OLD_TOWN
    old = x0 <= p[k] <= x1 and z0 <= p[k + 1] <= z1
    return PLAIN if (w['k'] in ('bank', 'drop') or w.get('id') == 'cliff') and w.get('w') in ROADS and not old else RUBBLE


def area(w):
    p = w['p']
    return sum(math.dist(p[i:i + 2], p[i + 4:i + 6]) * max(0.1, (p[i + 3] - p[i + 2] + p[i + 7] - p[i + 6]) / 2 - 0.4) for i in range(0, len(p) - 4, 4))


def joints(walls):
    """[(i, j, straight)]: the end of wall i stands at wall j; straight: both run the same way there."""
    cell, grid, out = 8.0, collections.defaultdict(list), {}
    free = [w['k'] not in ('portal', 'barrel') and not w.get('g') for w in walls]
    for j, w in enumerate(walls):
        p = w['p']
        for i in range(0, len(p) - 4, 4) if free[j] else ():
            x0, x1, z0, z1 = min(p[i], p[i + 4]) - REACH, max(p[i], p[i + 4]) + REACH, min(p[i + 1], p[i + 5]) - REACH, max(p[i + 1], p[i + 5]) + REACH
            for a in range(math.floor(x0 / cell), math.floor(x1 / cell) + 1):
                for b in range(math.floor(z0 / cell), math.floor(z1 / cell) + 1):
                    grid[a, b].append((j, i))
    for i, w in enumerate(walls):
        p = w['p']
        for e, f in ((0, 4), (len(p) - 4, len(p) - 8)) if free[i] else ():
            x, z, yb, yt = p[e:e + 4]
            L = math.dist(p[e:e + 2], p[f:f + 2]) or 1
            ux, uz = (x - p[f]) / L, (z - p[f + 1]) / L
            for j, k in grid[math.floor(x / cell), math.floor(z / cell)]:
                if j == i:
                    continue
                q = walls[j]['p'][k:k + 8]
                dx, dz = q[4] - q[0], q[5] - q[1]
                L2 = dx * dx + dz * dz or 1
                t = max(0, min(1, ((x - q[0]) * dx + (z - q[1]) * dz) / L2))
                if math.hypot(x - q[0] - dx * t, z - q[1] - dz * t) > REACH or min(yt, q[3] + (q[7] - q[3]) * t) - max(yb, q[2] + (q[6] - q[2]) * t) < OVERLAP:
                    continue
                key = (min(i, j), max(i, j))
                out[key] = out.get(key, False) or abs(ux * dx + uz * dz) / math.sqrt(L2) > 0.9
    return [(i, j, s) for (i, j), s in sorted(out.items())]


def groups(n, pairs):
    par = list(range(n))

    def top(a):
        while par[a] != a:
            par[a] = par[par[a]]
            a = par[a]
        return a
    for i, j in pairs:
        par[top(i)] = top(j)
    g = collections.defaultdict(list)
    for i in range(n):
        g[top(i)].append(i)
    return list(g.values())


def finish(walls):
    """Sets `m` and `c` of every wall, from everything else about them."""
    fix, J = [known(w) for w in walls], joints(walls)
    m = list(fix)
    beside = collections.defaultdict(list)       # of a wall unknown: the known ones it runs straight on from
    for i, j, straight in J:
        for a, b in ((i, j), (j, i)):
            if straight and fix[a] is None and fix[b] is not None:
                beside[a].append(b)
    for g in groups(len(walls), [(i, j) for i, j, _ in J if fix[i] is None and fix[j] is None]):
        if fix[g[0]] is not None:
            continue
        votes = collections.Counter()
        for i in g:
            for b in beside[i]:
                votes[fix[b]] += area(walls[b])
        if not votes:
            for i in g:
                votes[by_rule(walls[i])] += area(walls[i])
        best = min(votes, key=lambda k: (-votes[k], k))
        if best == RUBBLE and not any(beside[i] for i in g):       # one in five of the unknown ones, two in five in the old town, is of cut blocks
            c, (x0, x1, z0, z1), p = min(number(walls[i]) for i in g), OLD_TOWN, walls[g[0]]['p']
            best = BLOCKS if c * 7 % 100 < (40 if x0 <= p[0] <= x1 and z0 <= p[1] <= z1 else 20) else RUBBLE
        for i in g:
            m[i] = best
    for g in groups(len(walls), [(i, j) for i, j, _ in J if m[i] == m[j]]):
        c = min(number(walls[i]) for i in g)
        for i in g:
            walls[i]['m'] = m[i]
            walls[i].pop('c', None)
            if number(walls[i]) != c:            # (a wall that stands alone has its own number: the game knows it)
                walls[i]['c'] = c
    return walls


def main():
    d = json.loads(gzip.decompress(wall_pack.FILE.read_bytes()))
    J = joints(d['walls'])
    before = sum(d['walls'][i]['m'] != d['walls'][j]['m'] for i, j, _ in J)
    finish(d['walls'])
    n = collections.Counter(w['m'] for w in d['walls'])
    a = collections.Counter()
    for w in d['walls']:
        a[w['m']] += area(w)
    print(f"{len(J)} joints, of two materials: {before} -> {sum(d['walls'][i]['m'] != d['walls'][j]['m'] for i, j, _ in J)}; "
          + ', '.join(f'{k}: {n[m]} walls, {a[m]:.0f} m2' for k, m in (('blocks', BLOCKS), ('concrete', PLAIN), ('rubble', RUBBLE))))
    if '--put' in sys.argv:
        wall_pack.write(d)


if __name__ == '__main__':
    main()
