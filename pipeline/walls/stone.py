#!/usr/bin/env python3
"""What every wall is made of (w20, after report 129: "wall not matching the rest of the previous wall").

Of 1,209 places where one wall meets another, 237 went from stone to concrete and 488 from greenish to beige stone, wall by wall as a rule or
chance had it. Walls that meet are one wall in the street, so now they share it: `m` = 0 cut blocks, 1 concrete, 2 squared rubble in courses (most
old retaining walls of the city), and `c`, the number their tone is picked by (numberOf() in src/world/walls/format.js of one of them; the wall it
belongs to has none).

What is known, the surest first:
  looks.json  walls judged by eye on open street photos (w19 stones): what it is, tone and colour over those of the asphalt before it, how green
  CONCRETE, LOOK  by name
The rest follows the nearest wall of looks.json within NEAR m (stone or concrete), and is stone where there is none: of the walls seen, four in five are.
README.md says how often that is right. A record with `only` says nothing about the walls round it. From looks.json come three more keys:
  q  [tone, red, blue], hundredths: how light the wall is over asphalt, its red and blue over its green; shared by walls that meet
  v  1: concrete under plaster or roughcast: no joints between pours, no drain holes
  i  tenths of the face under ivy or creeper (9: all of it); without it, chance has it
build.py calls finish(); by hand on the finished file (nothing but these keys, `m` and `c` changes):
  .venv/bin/python pipeline/walls/stone.py [--put | --check]     --check: how often the rule is right on walls left out"""
import collections
import gzip
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [p for p in (HERE, os.path.join(HERE, '..', 'terrain')) if p not in sys.path]
import corners, flon_sud, grancy, montolivet, north, simplon, southeast, tops, vaults, wall_pack, west, yards  # noqa: E401,E402

BLOCKS, PLAIN, RUBBLE = 0, 1, 2
CONCRETE = grancy.CONCRETE | west.CONCRETE | north.CONCRETE | corners.CONCRETE | southeast.CONCRETE | set(flon_sud.NAMES) | set(montolivet.WALLS) | simplon.CONCRETE | yards.CONCRETE \
    | {f"top-{a['name']}.{n}" for a in tops.records() if a.get('stone') is None for n in range(len(a.get('walls', [])))}
# By name. Rubble as on photos: beside the fronts of the Tunnel de la Barre, the ramp and the big stair at the Riponne, the viaduct at the Rue du Simplon. The other names
# are a judgement nobody has checked on a photo: cut blocks for the terraces of the cathedral, the castle and the Palais de Rumine, the abutments of the Pont Bessières and
# the Pont Chauderon and the quay of the Beau-Rivage; rubble for the Grandes-Roches and the ramp of the Valentin
LOOK = {**{n: BLOCKS for n in ('cathedrale-sud', 'cathedrale-ouest', 'eveche-cour', 'chateau-esplanade', 'chateau-parapet', 'chateau-cour', 'chateau-cour-s', 'rumine-terrasse', 'rumine-palier',
                               'bessieres-culee-n', 'bessieres-culee-s', 'bessieres-ne', 'bessieres-no', 'bessieres-se', 'bessieres-so', 'chauderon-culee', 'chauderon-pont',
                               'beau-rivage-west', 'beau-rivage-east')},
        **{n: RUBBLE for n in (*vaults.WALLS, *vaults.DROPS, *simplon.STONE, 'grandes-roches', 'grandes-roches-cour', 'yard-grandes-roches-cour-n', 'yard-grandes-roches-palier-e', 'grotte-nord', 'riponne-escalier', 'madeleine-garten', 'madeleine-spielplatz', 'madeleine-rand-n', 'madeleine-rand-s', 'valentin-rampe')}}
LOOKS = json.load(open(os.path.join(HERE, 'looks.json')))
WHAT = {'rubble': RUBBLE, 'blocks': BLOCKS, 'concrete': PLAIN, 'render': PLAIN}     # (the others say nothing about the stone: 'green' all over, 'none': no wall on the photo)
NEAR = 100                                      # m
IN_BLOCKS = 14                                  # per cent of the stone walls seen are of cut blocks
# lightness over that of the asphalt (what is usual, by material) and how far a measured one is believed: stone walls differ by 24 % (sd of the logarithm), two photos of one
# by 29 %; concrete and painted plaster, from white to black, by more (a guess: few were measured)
USUAL, WITHIN = {BLOCKS: 1.0, PLAIN: 1.4, RUBBLE: 1.2}, 0.29 ** 2
BETWEEN = {'rubble': 0.24 ** 2, 'blocks': 0.24 ** 2, 'concrete': 0.4 ** 2, 'render': 0.6 ** 2}
HUE = {BLOCKS: (1.01, 0.93), PLAIN: (1.0, 0.98), RUBBLE: (1.01, 0.92)}
REACH, OVERLAP = 0.8, 0.3                       # m: an end this near to another wall meets it, where both stand at the same height for so much


def number(w):
    """As numberOf() in src/world/walls/format.js: from its name, or from its place to 6 m."""
    def near(v):
        return math.floor(v / 6 + 0.5)
    h = 2166136261
    for ch in str(w['id']) if w.get('id') is not None else f"{near(w['p'][0])},{near(w['p'][1])}":
        h = ((h ^ ord(ch)) * 16777619) & 0xffffffff
    return h % 9973


def named(w):
    if w['k'] in ('portal', 'barrel'):
        return BLOCKS if w.get('a') or w.get('id') in vaults.STONE else PLAIN
    return PLAIN if w.get('id') in CONCRETE else LOOK.get(w.get('id'))


def off(w, x, z):
    """m from a place to the nearest point of a wall's line."""
    p, best = w['p'], 1e9
    for i in range(0, len(p) - 4, 4):
        dx, dz = p[i + 4] - p[i], p[i + 5] - p[i + 1]
        t = max(0, min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz or 1)))
        best = min(best, math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t))
    return best


def seen(walls, looks=None):
    """{wall: its record of looks.json}: found by its place (the numbers and even the names of walls change from build to build)."""
    out = {}
    for r in LOOKS if looks is None else looks:
        x, z = r['at']
        near = [(off(w, x, z), i) for i, w in enumerate(walls) if abs(w['p'][0] - x) < 250 and abs(w['p'][1] - z) < 250 and w['k'] not in ('portal', 'barrel') and not w.get('g')]
        same = [q for q in near if r.get('id') is not None and str(walls[q[1]].get('id')) == str(r['id']) and q[0] < 6]
        d, i = min(same or near, default=(1e9, -1))
        if (same or d < 1.2) and (i not in out or r['sure'] > out[i]['sure']):
            out[i] = r
    return out


def middle(w):
    k = len(w['p']) // 8 * 4
    return w['p'][k:k + 2] if len(w['p']) > 8 else [(w['p'][0] + w['p'][4]) / 2, (w['p'][1] + w['p'][5]) / 2]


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


def finish(walls, looks=None):
    """Sets `m`, `c`, `q`, `v` and `i` of every wall, from everything else about them."""
    S, J = seen(walls, looks), joints(walls)
    photo = {i: WHAT[r['what']] for i, r in S.items() if r['sure'] and r['what'] in WHAT}
    fix = [photo.get(i, named(w)) for i, w in enumerate(walls)]
    m = list(fix)
    beside, corner = collections.defaultdict(list), collections.defaultdict(list)       # of a wall unknown: the known ones it runs straight on from, and those it meets at a corner
    for i, j, straight in J:
        for a, b in ((i, j), (j, i)):
            if fix[a] is None and fix[b] is not None:
                (beside if straight else corner)[a].append(b)
    spots = [(*middle(walls[i]), v) for i, v in sorted(photo.items()) if not S[i].get('only')]        # (`only`: a wall of its own kind, no hint what stands round it)
    for g in groups(len(walls), [(i, j) for i, j, _ in J if fix[i] is None and fix[j] is None]):
        if fix[g[0]] is not None:
            continue
        votes = collections.Counter()
        for by in (beside, corner):
            for i in g if not votes else ():
                for b in by[i]:
                    votes[fix[b]] += area(walls[b])
        if not votes:                            # judged, but not for sure: better than a guess
            for i in g:
                if i in S and S[i]['what'] in WHAT:
                    votes[WHAT[S[i]['what']]] += area(walls[i])
        if votes:
            best = min(votes, key=lambda k: (-votes[k], k))
        else:
            for i in g:
                x, z = middle(walls[i])
                d, v = min(((math.hypot(x - a, z - b), v) for a, b, v in spots), default=(1e9, RUBBLE))
                votes[PLAIN if d < NEAR and v == PLAIN else RUBBLE] += area(walls[i])
            best = min(votes, key=lambda k: (-votes[k], -k))
            if best == RUBBLE and min(number(walls[i]) for i in g) * 7 % 100 < IN_BLOCKS:
                best = BLOCKS
        for i in g:
            m[i] = best
    for g in groups(len(walls), [(i, j) for i, j, _ in J if m[i] == m[j]]):
        c, q = min(number(walls[i]) for i in g), shade(m[g[0]], [S[i] for i in g if i in S and S[i]['sure'] and 'tone' in S[i]])
        for i in g:
            for k in 'cqvi':
                walls[i].pop(k, None)
            walls[i]['m'] = m[i]
            if number(walls[i]) != c:            # (a wall that stands alone has its own number: the game knows it)
                walls[i]['c'] = c
            if q:
                walls[i]['q'] = q
    for i, r in S.items():
        if r['sure'] and r['what'] == 'render':
            walls[i]['v'] = 1
        if r['sure'] and r['what'] != 'none':
            walls[i]['i'] = round(r['green'] * 10)
    return walls


def shade(m, seen):
    """[tone, red, blue] of joined walls in hundredths, from what was measured on them: the fewer photos, the nearer to what is usual."""
    n = sum(r['n'] for r in seen)
    if not n:
        return None
    between = max(BETWEEN[r['what']] for r in seen)
    w = n * between / (n * between + WITHIN)
    return [round(100 * math.exp((1 - w) * math.log(u) + w * sum(r['n'] * math.log(r[k]) for r in seen) / n)) for k, u in (('tone', USUAL[m]), ('red', HUE[m][0]), ('blue', HUE[m][1]))]


def check(walls):
    """How often the rule finds stone or concrete right, on every wall of looks.json that is sure, its own record and those of the walls joined to it left out."""
    S = {i: r for i, r in seen(walls).items() if r['sure'] and r['what'] in WHAT}
    G = groups(len(walls), [(i, j) for i, j, _ in joints(walls)])
    n = collections.Counter()
    for g in G:
        mine = [i for i in g if i in S]
        if not mine:
            continue
        out = finish([dict(w, id=None) if i in g and named(w) is not None and w['k'] not in ('portal', 'barrel') else dict(w) for i, w in enumerate(walls)], [r for r in LOOKS if not any(r is S[i] for i in mine)])
        for i in mine:
            n[WHAT[S[i]['what']] == PLAIN, out[i]['m'] == PLAIN] += 1
    print(f"left out one after the other: {sum(n.values())} walls, right {(n[False, False] + n[True, True]) / sum(n.values()):.0%}; stone {n[False, False]} of {n[False, False] + n[False, True]}, concrete {n[True, True]} of {n[True, True] + n[True, False]}")


def main():
    d = json.loads(gzip.decompress(wall_pack.FILE.read_bytes()))
    J = joints(d['walls'])
    if '--check' in sys.argv:
        return check(d['walls'])
    before = sum(d['walls'][i]['m'] != d['walls'][j]['m'] for i, j, _ in J)
    finish(d['walls'])
    n = collections.Counter(w['m'] for w in d['walls'])
    a = collections.Counter()
    for w in d['walls']:
        a[w['m']] += area(w)
    print(f"{len(J)} joints, of two materials: {before} -> {sum(d['walls'][i]['m'] != d['walls'][j]['m'] for i, j, _ in J)}; "
          + ', '.join(f'{k}: {n[m]} walls, {a[m]:.0f} m2' for k, m in (('blocks', BLOCKS), ('concrete', PLAIN), ('rubble', RUBBLE)))
          + f"; seen {len(seen(d['walls']))} of {len(LOOKS)}, toned {sum('q' in w for w in d['walls'])}, rendered {sum('v' in w for w in d['walls'])}")
    if '--put' in sys.argv:
        wall_pack.write(d)


if __name__ == '__main__':
    main()
