"""Two walls that should meet leave a slit (w20, report 137: the low sun shone through one of 30 cm, a bright stripe over the front of the underpass, the street and the wall
beyond). At the very end of the build an end that misses another wall by a few decimetres goes on to it: a short way it moves, further it gets a piece more. Only where both stand
over the same ground (low side on the same hand), the line does not fold back on itself and nothing passes between the two.

  .venv/bin/python -W ignore pipeline/walls/welds.py [walls.json.gz]      # only counts what is left (nothing is written)"""
import gzip
import json
import math
import pathlib
import sys

from gaps import EVEN, LEVEL, crooked, hooks

SLIT, STAND = (0.05, 0.8), 1.0      # m: so far two walls miss each other; so high both stand side by side
MOVE, PIECE = 0.35, 1.2             # m: an end so near moves, when its last piece is this long
AHEAD, FOLD = 0.3, -0.5             # cosines: another wall's middle must lie before the end; two ends that meet turn by less than 120 degrees
CORNER = 0.12                       # m: a point this near to the new line may go; one farther off is a corner of the wall and stays
CELL = 8.0


def solid(w):
    return w['k'] != 'barrel' and not w.get('g') and not w.get('nt')


def cells(walls):
    """Segments (wall, first number of its point) by squares of CELL metres."""
    grid = {}
    for n, w in enumerate(walls):
        p = w['p']
        for i in range(0, len(p) - 4, 4) if solid(w) else ():
            for a in range(int(min(p[i], p[i + 4]) // CELL), int(max(p[i], p[i + 4]) // CELL) + 1):
                for b in range(int(min(p[i + 1], p[i + 5]) // CELL), int(max(p[i + 1], p[i + 5]) // CELL) + 1):
                    grid.setdefault((a, b), []).append((n, i))
    return grid


def nearest(walls, grid, n, x, z, foot, top):
    """→ (distance, wall, segment, share of it, [x, z, foot, top] there) of the wall nearest to an end of wall n, of those that stand beside it for STAND metres, or None."""
    best = None
    for a in range(int(x // CELL) - 1, int(x // CELL) + 2):
        for b in range(int(z // CELL) - 1, int(z // CELL) + 2):
            for k, i in grid.get((a, b), ()):
                if k == n:
                    continue
                p = walls[k]['p'][i:i + 8]
                ex, ez = p[4] - p[0], p[5] - p[1]
                s = max(0.0, min(1.0, ((x - p[0]) * ex + (z - p[1]) * ez) / (ex * ex + ez * ez or 1.0)))
                q = [p[j] + (p[j + 4] - p[j]) * s for j in range(4)]
                d = math.hypot(q[0] - x, q[1] - z)
                if (best is None or d < best[0]) and min(top, q[3]) - max(foot, q[2]) - 0.4 >= STAND:
                    best = d, k, i, s, q
    return best


def away(p, end):
    """Unit vector along a wall from one of its ends into it."""
    k, j = (len(p) - 4, len(p) - 8) if end else (0, 4)
    dx, dz = p[j] - p[k], p[j + 1] - p[k + 1]
    d = math.hypot(dx, dz) or 1.0
    return dx / d, dz / d


def joint(walls, grid, n, end):
    """→ [x, z, foot, top] up to which this end should go on, and the end (wall, 0 | 1) it meets there if it is one; or None."""
    w = walls[n]
    p = w['p']
    k = len(p) - 4 if end else 0
    x, z, foot, top = p[k:k + 4]
    if top - foot - 0.4 < STAND:
        return None
    hit = nearest(walls, grid, n, x, z, foot, top)
    if not hit or not SLIT[0] < hit[0] < SLIT[1]:
        return None
    d, m, i, s, q = hit
    o = walls[m]
    ux, uz = (-v for v in away(p, end))                            # out of this wall
    e = next((e for e in (0, 1) if math.dist(o['p'][-4:-2] if e else o['p'][:2], (x, z)) < min(d + 0.25, SLIT[1])), None)
    if e is not None:
        vx, vz = away(o['p'], e)
        if (w['s'] if end else -w['s']) != (-o['s'] if e else o['s']) or ux * vx + uz * vz < FOLD:
            return None
        q = list(o['p'][-4:] if e else o['p'][:4])
    elif (q[0] - x) * ux + (q[1] - z) * uz < AHEAD * d:
        return None
    return [q[0], q[1], min(foot, max(q[2], foot - 0.6)), q[3] if abs(q[3] - top) < EVEN else top], (m, e)


def beside(p, a, b):
    """m from point p to the piece from a to b."""
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1.0)))
    return math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1])


def ways_to(p, q, end):
    """The wall p with its end at q, best first: the end moved there, a piece more, the end moved without the point before it."""
    P = [p[i:i + 4] for i in range(0, len(p), 4)]
    P = P if end else P[::-1]
    d, last = math.dist(P[-1][:2], q[:2]), math.dist(P[-1][:2], P[-2][:2])
    ways = [(P[:-1] + [q], 0)] if last >= PIECE + max(0.0, d - MOVE) else []
    ways = ways + [(P + [q], 1)] if d <= MOVE else [(P + [q], 1)] + ways
    if len(P) > 2 and last < PIECE and beside(P[-2], P[-3], q) < CORNER:
        ways.append((P[:-2] + [q], -1))
    return [([v for e in (W if end else W[::-1]) for v in e], more) for W, more in ways]


def weld(walls, taken=None, trodden=None):
    """Lengthens the finished walls (records with `p`). taken(p, q): no wall may stand between the two; trodden(q): that place is part of a way's surface."""
    count = {0: 0, 1: 0, -1: 0}
    for _ in range(2):                                             # (the second round takes the ends whose neighbour went elsewhere in the first)
        old, met, moved = [dict(w) for w in walls], set(), set()   # (aims are the walls as they were; of two ends that meet one goes to the other)
        grid = cells(old)
        for n, w in enumerate(walls):
            if not solid(w) or w['k'] == 'portal' or w.get('u') or w.get('h') or str(w.get('id')).startswith(LEVEL):
                continue
            for end in (0, 1):
                if (w.get('x') or (0, 0))[end] or (n, end) in met:  # (a way passes there: ease_ends)
                    continue
                q, other = joint(old, grid, n, end) or (None, None)
                p = w['p']
                k = len(p) - 4 if end else 0
                if not q or other in moved or taken and taken(tuple(p[k:k + 2]), tuple(q[:2])) or trodden and trodden(tuple(q[:2])):
                    continue
                was = hooks(p), crooked(p) + 0.1                   # (it must not run back and forth more than before)
                new = next(((P, m) for P, m in ways_to(p, [round(float(v), 2) for v in q], end) if hooks(P) <= was[0] and crooked(P) <= was[1]), None)
                if not new:
                    continue
                w['p'], more = new
                met.add(other)
                moved.add((n, end))
                count[more] += 1
                if isinstance(w.get('b'), list) and more:
                    b = w['b'] if end else w['b'][::-1]
                    b = b + b[-1:] if more > 0 else b[:-1]
                    w['b'] = b if end else b[::-1]
    print(f"welds: {count[0] + count[-1]} ends of walls moved to the next wall, {count[1]} got a short piece more, {len(slits(walls))} still miss one")
    return walls


def slits(walls):
    """The ends that still miss another wall: [(id, end, x, z, m)]."""
    grid, out = cells(walls), []
    for n, w in enumerate(walls):
        if solid(w) and w['k'] != 'portal':
            for end in (0, 1):
                q, _ = joint(walls, grid, n, end) or (None, None)
                if q:
                    x, z = w['p'][-4:-2] if end else w['p'][:2]
                    out.append((w.get('id'), end, x, z, round(math.dist((x, z), q[:2]), 2)))
    return out


if __name__ == '__main__':
    F = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parents[2] / 'public/data/walls/walls.json.gz'
    S = slits(json.loads(gzip.decompress(F.read_bytes()))['walls'])
    print(len(S), 'ends miss another wall by', *SLIT, 'm')
    for q in sorted(S, key=lambda q: -q[4])[:int(sys.argv[2]) if len(sys.argv) > 2 else 12]:
        print('  ', *q)
