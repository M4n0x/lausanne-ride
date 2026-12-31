"""Gaps in a step of the ground (w19): a wall ends, a few metres further the next one goes on or a house stands, and the laser of 2025 shows the step running on between them. The 2 m grid
let the ground fall there in steep triangles. gap_faces.json holds the missing pieces: each goes on from the end of a wall (`a`; `e`: 1 its last point, 0 its first) over the points
`p` (x, z, ground at the foot, ground on top) and up to the end of the next wall (`to`), best first (`g`). `walls`: steps beside the end of a stair where no wall ended, walls of their own. `drop`: ends where a wall would stand in the way (doors, pavements, a traffic light).
build.py lengthens the walls at its very end (close()), so nothing else moves; `build.py --gaps` does it on the file as it is (once: on walls that have the pieces already it finds no ends).

  .venv/bin/python -W ignore pipeline/walls/gaps.py <folder with pts.npy, cls.npy, off.npy> <houses.json: [[x, z, x, z ...] ...]>      # measures, adds what is new (a minute); on walls without the pieces

The laser's points are sorted by cells of 5 m from (-1260, -1510), 504 in a row. measure() follows the step from every end of a wall near a way, cut by cut, round corners too; a cut counts from LEAST_STEP.
Not every measured piece is worth its triangles (README, "Gaps between two walls"): the README says how the ones in the file were chosen."""
import json
import math
import pathlib
import sys

import numpy as np

from even import zigzag

FILE = pathlib.Path(__file__).with_name('gap_faces.json')
LEAST_STEP, NEAR_WAY = 0.9, 20.0                # m: a step; from a way
SNAP, COPING, PARAPET, BURIED = 1.5, 0.12, 1.0, 0.4
MOVE = 0.6                                      # m a point may be moved off a way
EVEN = 0.4                                      # m: a coping that near the height of its neighbour goes on level with it
UNBENT, KINK, CROOKED = 0.45, 0.2, 0.0146       # m a point may lie off the joined wall; off a wall as it was; share of all walls that may run back and forth (test: 0.015)
BEND, RISE = 0.35, 0.3                           # m: smaller bends and steps of a piece are left out

# walls with one level top all round, held by tests of their own: they end where they end
LEVEL = ('cathedrale-', 'ficelle', 'montbenon-parking', 'top-mudac', 'treyblanc-parking', 'theatre-', 'derriere-bourg')


def thin(walls, flat=0.05, top=0.1, foot=0.15):
    """Points that lie on the line between their neighbours go (m aside, in the top, in the foot): 12 triangles each, which the pieces below need. The test's limit for all walls holds."""
    n = 0
    for w in walls:
        if w['k'] in ('portal', 'barrel') or w.get('u') or w.get('h') or str(w.get('id')).startswith(LEVEL):
            continue
        P = np.array(w['p'], float).reshape(-1, 4)
        keep, a = [0], 0
        for i in range(2, len(P)):
            if off_line(P[a], P[i], P[a + 1:i], (flat, top, foot)):
                a = i - 1
                keep.append(a)
        keep.append(len(P) - 1)
        if len(keep) < len(P) and hooks(P[keep]) <= hooks(P):
            n += len(P) - len(keep)
            w['p'] = [v for k in keep for v in w['p'][4 * k:4 * k + 4]]
            if isinstance(w.get('b'), list):
                w['b'] = [min(w['b'][a:b + 1]) for a, b in zip(keep, keep[1:])] + [w['b'][-1]]
        if crooked(w['p']) > 0.1:                # small kinks of the walls as they were: a real corner between two walls needs their room
            P = [w['p'][i:i + 4] for i in range(0, len(w['p']), 4)]
            keep = unbent(P, set(range(len(P))), 0, KINK)
            if hooks([P[i] for i in keep]) > hooks(P):
                continue
            n += len(P) - len(keep)
            if isinstance(w.get('b'), list):
                w['b'] = [w['b'][i] for i in keep]
            w['p'] = [v for i in keep for v in P[i]]
    print(f'gaps: {n} points on a straight line left out')
    return walls


def off_line(a, b, Q, most):
    """Is one of the points Q further than `most` (aside, top, foot) from the straight wall a-b?"""
    u = b[:2] - a[:2]
    L = float(np.hypot(*u)) or 1.0
    t = (Q[:, :2] - a[:2]) @ u / L / L
    across = np.abs((Q[:, 0] - a[0]) * u[1] - (Q[:, 1] - a[1]) * u[0]) / L
    on = a + (b - a) * t[:, None]
    return bool(np.any((across > most[0]) | (t < 0) | (t > 1) | (np.abs(on[:, 3] - Q[:, 3]) > most[1]) | (np.abs(on[:, 2] - Q[:, 2]) > most[2])))


def fewest(P):
    """The points a piece needs, first and last included."""
    P = np.array(P, float)
    keep, a = [0], 0
    while a < len(P) - 1:
        b = next(b for b in range(len(P) - 1, a, -1) if b == a + 1 or not off_line(P[a], P[b], P[a + 1:b], (BEND, RISE, 0.5)))
        keep.append(b)
        a = b
    return [[round(float(v), 2) for v in P[k]] for k in keep]


def close(walls, off_way=None, taken=None):
    """Lengthens the finished walls (records with `p`) by the measured pieces. off_way(q) -> the point beside the way it lies on; taken(p, q): no wall may stand between the two."""
    thin(walls)
    n, metres, left, lost = 0, 0.0, 0, []
    lines = [np.reshape(w['p'], (-1, 4)) for w in walls if not w.get('g')]      # (a line behind a house's own front is not seen: the edge of the pit of the Alpha-Palmiers, 58 m of corners, took the room of eight pieces, w20)
    room = CROOKED * sum(float(np.hypot(*np.diff(P[:, :2], axis=0).T).sum()) for P in lines) - sum(crooked(P) for P in lines)
    for q in json.loads(FILE.read_text())['pieces']:
        ax, az = q['a']
        best = None
        for w in walls:
            if w['k'] in ('portal', 'barrel') or w.get('nt') or w.get('h') or w.get('u'):
                continue
            for end in ((0, 1) if q.get('e') is None or w['s'] != q.get('s', w['s']) else (q['e'],)):
                k = len(w['p']) - 4 if end else 0
                d = math.hypot(w['p'][k] - ax, w['p'][k + 1] - az)
                if d < (best[0] if best else SNAP):
                    best = d, w, end, k
        if not best or str(best[1].get('id')).startswith(LEVEL) or shut(walls, best[1], q):
            lost.append(q['a'])
            continue
        d, w, end, k = best
        lift = PARAPET if w['k'] == 'drop' else COPING
        more, (px, pz), level = [], w['p'][k:k + 2], w['p'][k + 3]
        for x, z, foot, top in q['p']:
            if off_way:
                m = off_way((x, z))
                if math.dist(m, (x, z)) > MOVE:
                    break
                x, z = m
            if taken and taken((px, pz), (x, z)):
                break
            if math.hypot(x - px, z - pz) > 0.25:
                high = max(top + lift, foot + 0.6)
                level = level if abs(high - level) < EVEN else high
                more.append([x, z, foot - BURIED, level])
                px, pz = x, z
        else:
            if q.get('to'):                      # up to the end of the next wall, wherever that is today
                e = near_end(walls, w, q['to'])
                if e and not (taken and taken((px, pz), e[:2])):
                    if more and math.dist(more[-1][:2], e[:2]) < 0.6:
                        more.pop()
                    more.append(list(e))
        line = [w['p'][k:k + 4]] + more
        back = w['p'][-8:-4] if end else w['p'][4:8]
        while len(line) > 1 and turns_back(back, line[0], line[1]):      # (its first points beside the wall itself)
            line.pop(1)
        if len(line) < 2:
            continue
        more = no_hooks(back, fewest(line))[1:]
        if not more:
            continue
        length = sum(math.dist(a[:2], b[:2]) for a, b in zip([w['p'][k:k + 2]] + more, more))
        b = w['b'] if isinstance(w.get('b'), list) else [w.get('b', 0)] * (len(w['p']) // 4)
        old, m, was = [w['p'][i:i + 4] for i in range(0, len(w['p']), 4)], len(more), crooked(w['p'])
        P, B = (old + more, b + [b[-1]] * m) if end else (more[::-1] + old, [b[0]] * m + b)
        keep = unbent(P, set(range(len(old) - 3, len(P))) if end else set(range(m + 3)), was)
        if hooks([P[i] for i in keep]) > hooks(old):
            left += 1
            continue
        more_so = crooked([P[i] for i in keep]) - was
        if more_so > max(room, 0.6):
            left += 1
            continue
        room -= more_so
        w['p'], w['b'] = [v for i in keep for v in P[i]], [B[i] for i in keep]
        x = list(w.get('x', (0, 0)))
        x[end] = 0
        if isinstance(w.get('r'), list) and not end:      # railings are noted in metres from the start
            w['r'] = [[u + length if u > 0.05 else 0, v + length] for u, v in w['r']]
        w.pop('x', None)
        if any(x):
            w['x'] = x
        n += 1
        metres += length
    new = [own_wall(q['id'], p) for q in json.loads(FILE.read_text()).get('walls', []) for p in free(q['p'], taken, off_way)]
    walls += new
    print(f'gaps: {len(new)} walls of their own beside stairs')
    print(f'gaps: {n} walls carried on, {metres:.0f} m' + (f'; {len(lost)} have no end or are shut' if lost else '') + (f'; {left} would make a wall crooked' if left else ''))
    return walls


def free(P, taken, off_way=None):
    """The longest part of the line P on which a wall may stand (tried every 0.4 m; up to MOVE aside, off a way), as a list of at most one line."""
    fine = [P[0]]
    for a, b in zip(P, P[1:]):
        n = max(1, round(math.dist(a[:2], b[:2]) / 0.4))
        fine += [[u + (v - u) * i / n for u, v in zip(a, b)] for i in range(1, n + 1)]
    if off_way:
        fine = [[*off_way(tuple(p[:2])), *p[2:]] if math.dist(off_way(tuple(p[:2])), p[:2]) <= MOVE else None for p in fine]
    runs = [[]]
    for b in fine:
        a = runs[-1][-1] if runs[-1] else None
        if b is None:
            runs.append([])
        elif a and taken and taken(a[:2], b[:2]):
            runs.append([b])
        else:
            runs[-1].append(b)
    best = max(runs, key=len)
    return [fewest(best)] if len(best) > 2 else []


def own_wall(key, P):
    """The record of a step beside the end of a stair at which no wall ended (`walls` in gap_faces.json; low side on the right of the order of its points)."""
    p = [v for x, z, foot, top in P for v in (round(x, 2), round(z, 2), round(foot - BURIED, 2), round(max(top + COPING, foot + 0.6), 2))]
    return {'k': 'osm', 's': 1, 'id': f'stair-{key}', 'm': 0, 'p': p, 'b': [0] * len(P)}


def turns_back(a, b, c):
    u, v = np.subtract(b[:2], a[:2]), np.subtract(c[:2], b[:2])
    return float(u @ v) < -0.35 * float(np.hypot(*u) * np.hypot(*v))


def no_hooks(back, line):
    """The line without the points at which it turns back on itself (where a piece meets the end of the next wall a little beside it)."""
    k = 1
    while k < len(line) - 1:
        if turns_back(line[k - 1], line[k], line[k + 1]):
            line.pop(k)
            k = max(k - 1, 1)
        else:
            k += 1
    while len(line) > 1 and turns_back(back, line[0], line[1]):
        line.pop(1)
    return line


def hooks(P):
    """How often the line turns back on itself (test/walls.test.js)."""
    d = np.diff(np.reshape(P, (-1, 4))[:, :2], axis=0)
    l = np.hypot(*d.T)
    return int(np.sum((np.minimum(l[:-1], l[1:]) < 2.5) & ((d[:-1] * d[1:]).sum(1) < -0.6 * l[:-1] * l[1:])))


def crooked(P):
    return sum(b - a for a, b in zigzag(np.reshape(P, (-1, 4))[:, :2]))


def unbent(P, new, before, most=UNBENT):
    """The joined line P (points [x, z, base, top]; `new`: numbers of the points at the joint and after it) without the points that make it run back and forth more than the
    wall did before; none of them lies more than `most` from the line that is left."""
    full, keep = np.array(P, float), list(range(len(P)))
    while (now := crooked(full[keep])) > before + 0.1:
        best = None
        for i in range(1, len(keep) - 1):
            if keep[i] in new:
                rest = keep[:i] + keep[i + 1:]
                a, b = keep[i - 1], keep[i + 1]
                if not off_line(full[a], full[b], full[a + 1:b], (most, 0.6, 1.0) if most == UNBENT else (most, 0.2, 0.3)):
                    z = crooked(full[rest])
                    if z < now - 0.1 and (best is None or z < best[0]):
                        best = z, rest
        if best is None:
            break
        keep = best[1]
    return keep


def near_end(walls, own, to):
    best = None
    for w in walls:
        if w['k'] in ('portal', 'barrel') or w.get('nt'):
            continue
        for k in (0, len(w['p']) - 4):
            d = math.hypot(w['p'][k] - to[0], w['p'][k + 1] - to[1])
            if d < (best[0] if best else 1.0):
                best = d, w['p'][k:k + 4]
    return best and best[1]


def shut(walls, own, q):
    """Does a wall stand on the piece already?"""
    if len(q['p']) < 2:
        return False
    x, z = q['p'][len(q['p']) // 2][:2]
    for w in walls:
        P = w['p']
        if w is own or w['k'] == 'barrel' or abs(P[0] - x) > 200 or abs(P[1] - z) > 200:
            continue
        for k in range(0, len(P) - 4, 4):
            dx, dz = P[k + 4] - P[k], P[k + 5] - P[k + 1]
            t = min(1, max(0, ((x - P[k]) * dx + (z - P[k + 1]) * dz) / (dx * dx + dz * dz or 1)))
            if math.hypot(x - P[k] - t * dx, z - P[k + 1] - t * dz) < 0.45:
                return True
    return False


def save(d):
    FILE.write_text(json.dumps({k: v for k, v in d.items() if k != 'pieces'}, separators=(',', ':'))[:-1] + ',"pieces":[\n' + ',\n'.join(json.dumps(q, separators=(',', ':')) for q in d['pieces']) + '\n]}\n')


def laser(folder):
    P, K, O = (np.load(f'{folder}/{n}.npy', mmap_mode='r') for n in ('pts', 'cls', 'off'))

    def box(x0, x1, z0, z1):
        out = []
        for j in range(int((z0 + 1510) // 5), int((z1 + 1510) // 5) + 1):
            a, b = O[j * 504 + int((x0 + 1260) // 5)], O[j * 504 + int((x1 + 1260) // 5) + 1]
            p = np.asarray(P[a:b], float)
            out.append(p[(np.asarray(K[a:b]) == 2) & (p[:, 0] > x0) & (p[:, 0] < x1) & (p[:, 1] > z0) & (p[:, 1] < z1)])
        return np.concatenate(out)
    return box


TURNS = np.radians([0, 12, -12, 25, -25, 40, -40, 60, -60, 90, -90, 115, -115])
STEP, FAR, JOIN = 0.5, 9.0, 5.0                 # m between two cuts; longest piece; longest straight one


def ends_of(walls):
    """Every end of a wall that holds up ground: (wall, end, point, direction it runs in, +1 or -1: the low side on the right of that direction or on the left)."""
    for w in walls:
        if w['k'] in ('portal', 'barrel') or w.get('nt') or w.get('h') or w.get('u') or w.get('g') or str(w.get('id')).startswith(LEVEL):
            continue
        P = np.array(w['p'], float).reshape(-1, 4)
        for end in (0, 1):
            e, o = (P[-1], P[-2]) if end else (P[0], P[1])
            t = e[:2] - o[:2]
            yield w, end, e, t / (np.hypot(*t) + 1e-9), w['s'] * (1 if end else -1)


def cut(p, q, t, low):
    """The largest step across the direction t at q: (height, m to the low side, foot, top). None: too few points."""
    n = np.array([-t[1], t[0]]) * low
    s, d = (p[:, :2] - q) @ t, (p[:, :2] - q) @ n
    k = np.abs(s) < 0.35
    d, y = d[k], p[k, 2]
    best = None
    for o in (0.0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.6, -0.6):
        lo, hi = y[(d > o + 0.05) & (d < o + 0.65)], y[(d < o - 0.05) & (d > o - 0.65)]
        if len(lo) > 1 and len(hi) > 1:
            a, b = float(np.median(lo)), float(np.median(hi))
            if best is None or b - a - abs(o) * 0.5 > best[0] - abs(best[1]) * 0.5:
                best = b - a, o, a, b
    return best


def follow(p, e, t, low, stop):
    """From the end e of a wall the step the points show, cut by cut, round corners too: [(x, z, foot, top)], and what it ends at. stop(a, b) -> (point, kind) of what stands in the way."""
    out, q, end = [], e[:2].copy(), None
    while len(out) * STEP < FAR:
        best = None
        for far in (STEP, 2 * STEP, 3 * STEP):       # (one or two cuts with too few points do not end a wall)
            for a in TURNS:
                if (out or far > STEP) and abs(a) > (1.6 if far == STEP else 0.8):
                    continue
                c, s = math.cos(a), math.sin(a)
                u = np.array([t[0] * c - t[1] * s, t[0] * s + t[1] * c])
                r = cut(p, q + u * far, u, low)
                if r and r[0] >= LEAST_STEP:
                    score = min(r[0], 2.5) - 0.45 * abs(a)
                    if best is None or score > best[0]:
                        n = np.array([-u[1], u[0]]) * low
                        best = score, u, q + u * far + n * r[1], r
            if best:
                break
        if best is None:
            break
        _, u, z, r = best
        hit = stop(q, z)
        if hit is not None:
            end = hit
            break
        if len(out) > 2 and min(math.dist(z, o[:2]) for o in out[:-1]) < 0.6:
            break
        out.append([float(z[0]), float(z[1]), r[2], r[3]])
        v = z - (np.array(out[-3][:2]) if len(out) > 2 else e[:2])
        q, t = z, v / (np.hypot(*v) + 1e-9)
    return out, end


def straight(p, e, low, ends, houses):
    """The straight way from the end e to the end of another wall or to a house, where the points show the step on most of it: ([(x, z, foot, top)], (point, kind)) or None."""
    from shapely import Point
    from shapely.ops import nearest_points
    aims = [(list(c), 'to') for c in ends] + [(list(nearest_points(h, Point(e[:2]))[0].coords[0]), 'at') for h in houses]
    for c, kind in sorted(aims, key=lambda a: math.dist(a[0], e[:2])):
        L = math.dist(c, e[:2])
        if not 0.4 < L < JOIN:
            continue
        u = np.subtract(c, e[:2]) / L
        r = [cut(p, e[:2] + u * s, u, low) for s in np.arange(0.35, L, 0.35)]
        r = [q for q in r if q and q[0] >= LEAST_STEP]
        if len(r) >= 0.6 * len(np.arange(0.35, L, 0.35)):
            m = e[:2] + u * L / 2
            return [[float(m[0]), float(m[1]), float(np.median([q[2] for q in r])), float(np.median([q[3] for q in r]))]], (c, kind)
    return None


def measure(folder, walls, houses, ways):
    """→ pieces: from every end of a wall near a way the step the laser of 2025 shows, as far as it runs on."""
    from shapely import LineString, Point, STRtree
    box, out = laser(folder), []
    lines = [LineString(np.reshape(w['p'], (-1, 4))[:, :2]) for w in walls]
    tree, htree, wtree = STRtree(lines), STRtree(houses), STRtree(ways)
    for w, end, e, t, low in ends_of(walls):
        x, z = e[:2]
        here = Point(x, z)
        if abs(x) > 1235 or abs(z) > 1485 or e[3] - e[2] < 1.2 or not len(wtree.query(here, 'dwithin', NEAR_WAY)) or len(htree.query(here, 'dwithin', 0.25)):
            continue
        own = next(i for i, v in enumerate(walls) if v is w)
        if any(i != own for i in tree.query(here, 'dwithin', 0.3)):
            continue
        body = LineString(np.reshape(w['p'], (-1, 4))[:, :2])
        body = body.difference(here.buffer(0.9))

        def stop(a, b):
            g = LineString([a, b])
            for i in tree.query(g, 'dwithin', 0.45):
                if i != own:
                    P = np.reshape(walls[i]['p'], (-1, 4))
                    for c in (P[0], P[-1]):
                        if math.dist(c[:2], a) < 1.4:
                            return [float(c[0]), float(c[1])], 'to'
                    c = lines[i].interpolate(lines[i].project(Point(b)))
                    return [c.x, c.y], 'at'
            for i in htree.query(g, 'intersects'):
                c = g.intersection(houses[i]).centroid
                return [c.x, c.y], 'at'
            if not body.is_empty and body.distance(g) < 0.35:
                return [0, 0], 'back'
            return None
        P, hit = follow(box(x - FAR - 1, x + FAR + 1, z - FAR - 1, z + FAR + 1), e, t, low, stop)
        if not hit or hit[1] == 'back':
            join = straight(box(x - 6, x + 6, z - 6, z + 6), e, low, [c for i in tree.query(here, 'dwithin', JOIN) for P_ in [np.reshape(walls[i]['p'], (-1, 4))] for c in (P_[0][:2].tolist(), P_[-1][:2].tolist())],
                            [houses[i] for i in htree.query(here, 'dwithin', JOIN)])
            if join and len(P) * STEP < 2 * math.dist(join[1][0], e[:2]):
                P, hit = join
        if hit and hit[1] == 'back' or not P and not (hit and 0.3 < math.dist(hit[0], e[:2])):
            continue
        q = {'a': [round(float(x), 2), round(float(z), 2)], 'e': end}
        if hit and hit[1] == 'to':
            q['to'] = [round(v, 2) for v in hit[0]]
        elif hit:
            last = P[-1][2:] if P else [float(e[2]) + BURIED, float(e[3]) - (PARAPET if w['k'] == 'drop' else COPING)]
            P = P + [[*hit[0], *last]]
        q['p'] = fewest([[x, z, *(P[0][2:] if P else (0, 0))], *P])[1:] if P else []
        if P or 'to' in q:
            out.append(q)
    return out


if __name__ == '__main__':
    import gzip
    from shapely import LineString, Polygon
    folder, houses = sys.argv[1:3]
    root = pathlib.Path(__file__).resolve().parents[2]
    d = json.loads(FILE.read_text()) if FILE.exists() else {'source': 'swissSURFACE3D 2025 (c) swisstopo, ground points', 'drop': [], 'pieces': []}
    walls = json.loads(gzip.open(root / 'public/data/walls/walls.json.gz').read())['walls']
    ways = [LineString(np.reshape(w['pts'], (-1, 2))) for w in json.loads((root / 'public/data/roads/roads.json').read_text())['ways'] if not w.get('tunnel') and len(w['pts']) > 3]
    new = measure(folder, walls, [Polygon(np.reshape(r, (-1, 2))).buffer(0) for r in json.loads(pathlib.Path(houses).read_text()) if len(r) > 5], ways)
    have = [q['a'] for q in d['pieces']] + d['drop']
    new = [q for q in new if all(math.dist(q['a'], h) > 0.05 for h in have)]
    d['pieces'] += new
    save(d)
    print(len(new), 'new pieces,', len(d['pieces']), 'in the file')
