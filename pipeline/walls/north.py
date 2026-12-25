"""Ground, walls and tunnels north of the Place de la Riponne, by hand on the classified laser points of 2025 (w19). build.py joins them to
its own lists (join()); pipeline/roads/build_roads.py and pipeline/buildings/build.py read THROUGH.

Rue des Deux-Marchés (report 43). The street is a straight ramp between two walls and runs on level, 500.5 to 500.4 m, under the walkway
(504.8 m), the shops (508.1 m) and the long building behind them. The survey of 2021 has that walkway and the shops' roof for ground, so the
street climbed 6 m over them inside the passage, and the path from the garden court beside it too. Both are tunnels here, open from end to end.
West of the ramp lie two garden courts at 501.1 m with a roofed gallery round them (OSM 44607537, 504.1 m), whose outer walls stand here.
Its roof is in GALLERIES. The ground itself is in pipeline/terrain/laser25.json (areas 'deux-marches-*').

u runs along the street from the front of the walkway into the passage, v across it to the right (to the east), both in m."""
import json
import os

O, U = (-19.1, -1123.3), (0.4256, -0.9049)


def at(u, v):
    return round(O[0] + u * U[0] - v * U[1], 2), round(O[1] + u * U[1] + v * U[0], 2)


def box(u0, u1, v0, v1):
    return [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]


# Tagged passages whose street runs on level under higher ground.
# wide: opening in m, its middle to the right of the way, how far inside each end the headwall stands, how far it reaches past the opening.
# ends: level, ground on top and height of the opening at each end (the first has the walkway's parapet over it).
# under: the stretch under the building, from and to in u and in v; y: its floor
THROUGH = {
    61454011: dict(wide=(10.8, 0.85, (0.5, 0.45), (0.1, 0.1)), ends=((500.5, 504.85, 3.7), (500.4, 504.6, 3.7)), under=(11.0, 28.5, -4.55, 6.25), y=500.5),
    991748204: dict(wide=(2.6, 0.0, (0.3, 0.6), (0.15, 0.15)), ends=((501.1, 504.85, 2.7), (501.05, 504.6, 2.7)), under=(11.0, 28.5, -29.05, -26.05), y=501.1),      # (the lining is 2.9 m wide outside)
}

# Lines along the face of a wall as (u, v, ground at its foot, ground or edge on top), the low side on the right
WALLS = {
    # the gallery's outer wall: along the square, a way through it, on to the ramp and up beside that to the walkway
    'deux-marches-galerie-o': [(-15.9, -43.4, 501.1, 503.95), (-15.9, -30.0, 501.08, 503.95)],
    'deux-marches-galerie-e': [(-15.9, -27.3, 501.08, 503.95), (-15.9, -4.55, 501.0, 503.95), (-13.0, -4.55, 500.78, 503.95), (-8.0, -4.55, 500.66, 503.95),
                               (0.4, -4.55, 500.55, 503.95)],
    # the terrace east of the ramp (OSM 61453991)
    'deux-marches-terrasse': [(0.4, 6.35, 501.03, 504.75), (-3.0, 6.35, 501.04, 504.72), (-8.0, 6.35, 501.08, 504.68), (-13.0, 6.35, 501.08, 504.34),
                              (-16.5, 6.35, 501.08, 503.95), (-19.5, 6.3, 501.1, 503.5), (-22.2, 5.0, 501.15, 503.2), (-25.5, 4.2, 501.2, 502.88),
                              (-28.5, 2.7, 501.15, 502.6), (-30.5, 1.9, 501.3, 502.4)],
}
# The same in map coordinates (x, z, foot, top), for walls that stood 1 to 3.5 m too far back or too far out, or were a slope: 'cliff' and
# 'street-…' lines follow the 2 m grid and keep clear of the ways, the laser has the face itself. Measured every 2 m along the old line:
# the cut across it with the largest step between the ground points of the 1.2 m on both sides.
MAPPED = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'north_faces.json')))
# ... and those with a parapet on top: they take the place of build.py's own (the stair between two of them was the path's passage)
DROPS = {
    'riponne-terrasse-e': [(0.5, -26.85, 501.1, 504.85), (0.5, -4.65, 501.1, 504.85)],
    'riponne-haut-m': [(5.6, -29.6, 504.85, 508.1), (5.5, -12.0, 504.85, 508.1), (5.3, 3.7, 504.85, 508.1)],
}
ENDS = {'riponne-terrasse-n': at(0.8, -29.8)}      # a line of build.py that ends elsewhere: at the headwall of that path
RAIL = {'deux-marches-terrasse'}                   # a railing stands on them
CONCRETE = set(WALLS)
FREE = {'deux-marches-galerie-o', 'deux-marches-galerie-e'}      # they carry a roof and hold up no ground
MOVED = {61453991}                                 # the mapped lines they replace

# Trails steeper than the ground's limit for a way (0.28): way -> its own (0.33 measured over 12 m). The one north of the Place du Tunnel lay 1.2 m deep in a trench
# (46880919: the lane of a yard at 528.2 m that runs into a house and comes out on the street behind it at 532.8: it climbs under the house)
GRADES = {333979510: 0.42, 46880919: 0.9}

# Lanes mapped partly under those walls, moved to the middle between them (node -> x, z) and as wide as there is room
NODES = {3788043902: (118.2, -1221.0), 766910692: (-2.9, -1436.0), 1444679800: (-10.5, -1445.7)}
LANES = {375436471: 2.4, 61427082: 2.4, 47008038: 2.8}

# roofs on posts that no source of the buildings has: outline, underside and top
GALLERIES = {'way/44607537': ([at(*p) for p in ((-15.9, -43.5), (-15.9, -4.3), (0.3, -4.3), (0.3, -11.8), (-12.6, -11.9), (-12.5, -25.6), (0.3, -25.5),
                                                (0.3, -31.3), (-12.5, -31.3), (-12.5, -43.4))], 503.85, 504.15)}


def gallery(x, z):
    """Is (x, z) under one of these roofs?"""
    from shapely.geometry import Point, Polygon
    return any(Polygon(g[0]).contains(Point(x, z)) for g in GALLERIES.values())


def join(spots, drops, exact, fine, levels, moved):
    """Adds the walls to the lists of build.py."""
    for name, end in ENDS.items():
        k = next(i for i, (n, _) in enumerate(drops) if n == name)
        drops[k] = (name, drops[k][1][:-1] + [end])
    drops[:] = [d for d in drops if d[0] not in DROPS]
    for table, to in ((WALLS, spots), (DROPS, drops)):
        for name, pts in table.items():
            to.append((name, [at(*p[:2]) for p in pts]))
            levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
        exact |= set(table)
        fine |= set(table)
    for name, pts in MAPPED.items():
        spots.append((name, [p[:2] for p in pts]))
        levels[name] = (tuple(p[2] for p in pts), tuple(p[3] for p in pts))
    exact |= set(MAPPED)
    fine |= set(MAPPED)
    moved |= MOVED


def off_passages(walls):
    """No wall read from the survey (id None, 'cliff' or 'street-…') inside a passage that runs on level under higher ground (THROUGH):
    the survey has a step there, the house over it, and a wall of 4 m stood across the street."""
    import numpy as np
    import shapely
    inside = shapely.union_all([shapely.Polygon(box(0.8, b + 3.0, c + 0.3, d - 0.3)) for _, b, c, d in (t['under'] for t in THROUGH.values())])
    survey = lambda w: w['k'] not in ('portal', 'barrel') and (w.get('id') in (None, 'cliff') or str(w.get('id')).startswith('street-'))
    return [w for w in walls if not (survey(w) and len(w['pts']) > 1 and shapely.LineString(np.asarray(w['pts'], float)[:, :2]).intersects(inside))]


class Floor:
    """The ground as a passage under a building has it: level where a street runs through under higher ground (THROUGH)."""

    def __init__(self, terrain):
        self.terrain = terrain

    def __getattr__(self, name):
        return getattr(self.terrain, name)

    def height(self, x, z):
        import numpy as np
        y = np.array(self.terrain.height(x, z), float)
        dx, dz = np.asarray(x, float) - O[0], np.asarray(z, float) - O[1]
        u, v = dx * U[0] + dz * U[1], dz * U[0] - dx * U[1]
        for t in THROUGH.values():
            a, b, c, d = t['under']
            y = np.where((u > a - 0.6) & (u < b + 0.6) & (v > c - 0.6) & (v < d + 0.6), t['y'], y)
        return y


def sheet(ring, y):
    """A level roof over an outline: triangles (n, 3, 3), facing up."""
    import mapbox_earcut
    import numpy as np
    p = np.asarray(ring, float)
    T = p[np.asarray(mapbox_earcut.triangulate_float64(p, np.array([len(p)], np.uint32))).reshape(-1, 3)]
    e, f = T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]
    T[e[:, 1] * f[:, 0] - e[:, 0] * f[:, 1] < 0] = T[e[:, 1] * f[:, 0] - e[:, 0] * f[:, 1] < 0][:, ::-1]
    return np.stack([T[..., 0], np.full(T.shape[:2], y), T[..., 1]], -1)


def corridor(way):
    """The opening of a passage in THROUGH: its line and width, or None."""
    t = THROUGH.get(way)
    if not t:
        return None
    a, b, c, d = t['under']
    return [at(a, (c + d) / 2), at(b, (c + d) / 2)], d - c
