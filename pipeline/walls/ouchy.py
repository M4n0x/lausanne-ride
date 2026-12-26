"""The stone arch of the Avenue d'Ouchy under the railway (w19): drawn whole by src/world/underpass (measured there, plan.js). build.py makes no tunnel
box for it and leaves no wall in its opening; only the two walls beside its south front are its own. test/underpass.test.js keeps both files together."""
from shapely.geometry import Point, Polygon

WAYS = {274137051, 32270935, 1178052308}
LANES = {274137051: [[-30], [340]]}         # cm right of the way's line: the lane up, the lane down (centre line and kerbs on the photos)
O, U, N = (-109.7, -133.6), (0.735, 0.678), (0.678, -0.735)          # frame: m along the south front, m in from it
OUTLINE = [(14, -4), (43, -4), (41.6, 0.5), (40.2, 5), (38.6, 10), (34.6, 23.5), (34.7, 31.2), (49, 38.6), (52, 40), (52, 43.9), (22, 43.9), (9, 43.9), (9, 41), (9.3, 39), (11.4, 28), (13.8, 20.5),
           (15.3, 15), (16.9, 9.5), (17.3, 0.5), (14, 0.4)]
YS = {274137051: [441.18, 441.10, 440.98, 440.82, 440.58, 440.19], 32270935: [441.10, 441.13], 1178052308: [441.13, 442.18]}   # plan.js floor() at their points


def at(a, i):
    return O[0] + U[0] * a + N[0] * i, O[1] + U[1] * a + N[1] * i


OPENING = Polygon([at(*p) for p in OUTLINE])
# (a, i, ground at the foot, ground on top): the railway's wall along the Rue du Simplon, up to the arch, right under its slab. The slab begins at a = -0.7 (laser
# 2025); the wall of the street ends there (w19, report 96: it ran in behind the slab's end, 1.5 m deep, and one looked into the gap). (The one from the east
# pillar on is `se-75_-101` in southeast_faces.json.)
WALLS = {'ouchy-arche-ouest': [(-3.0, 0.72, 440.2, 446.6), (-0.9, 0.98, 440.2, 446.6), (9.0, 1.0, 440.15, 446.6), (17.35, 1.32, 440.1, 446.6)]}
BESIDE = Polygon([at(*p) for p in [(-2.9, 0.2), (17.5, 0), (17.5, 5.5), (-2.9, 5.5)]])     # what the 2 m grid makes of the same wall
STAYS = set(WALLS) | {'treyblanc'}


def join(spots, exact, fine, levels):
    for name, pts in WALLS.items():
        spots.append((name, [at(a, i) for a, i, _, _ in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(WALLS)
    fine |= set(WALLS)


def clear(walls):
    """No wall in the opening or across it, whatever rule found it there."""
    out, n = [], 0
    for w in walls:
        ok = [w.get('id') in STAYS or OPENING.distance(Point(p)) > 0.6 and not BESIDE.contains(Point(p)) for p in w['pts']]
        if w['k'] in ('portal', 'barrel') or all(ok):
            out.append(w)
            continue
        n += len(ok) - sum(ok)
        for k in range(len(ok)):
            if ok[k] and (k == 0 or not ok[k - 1]):
                e = next((j for j in range(k, len(ok)) if not ok[j]), len(ok))
                if e - k > 1:
                    out.append(dict(w, pts=w['pts'][k:e]))
    print(f"{n} points of walls in the arch of the Avenue d'Ouchy left out")
    return out
