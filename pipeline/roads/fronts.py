"""Mapped lines that run along a house, or a little inside its outline, moved out of the wall (w19).

A pavement or path is often mapped on the front itself, and the outline of swissBUILDINGS3D is the edge of the roof: 300 lines
came to lie up to 1.2 m inside a house, and the houses were cut open for them. Which fronts are walls is measured
(pipeline/buildings/overhangs.json, `closed`: the 2025 laser saw no ground under the edge). The house stays, the line moves."""
import json
import os

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import nearest_points, substring

FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'buildings', 'overhangs.json')
CLEAR = 0.75        # m from the wall to the line: the bike is 0.45 m to either side
DEEP = 2.7          # m a line may be moved out of a house; what lies deeper goes through it
NODE = 9_300_000_000_000
KEEP = {130073027,     # the covered walk of the arcade house on the Place de la Riponne: it runs behind the arches (src/world/hero-palud/arcade.js); moved out, it went through a pier and round the corner
        1376744348,   # inside the station Ouchy-Olympique, up to its door
        363725084,    # Terrasse Jean-Monnet: a deck with a railing, the front below is not its edge
        1493604426}   # 0.75 m between the railing of the Escaliers du Marché and the corner of a house: by hand (build_roads.RESHAPE)


def _polygons(rings):
    return shapely.union_all([Polygon(r).buffer(0) for r in rings]) if rings else Polygon()


def houses():
    """The houses beside the closed fronts, whole (footprints.bin.gz may still be from before they were closed)."""
    return [_polygons(r['house']) for r in json.load(open(FILE))['closed']]


def _out(p, house, near):
    """The place for point `p`: CLEAR metres off the house, or in the middle where a neighbour stands closer than that."""
    rim = house.buffer(CLEAR, join_style='mitre', mitre_limit=2).boundary
    q = rim.interpolate(rim.project(p))
    if near.is_empty or near.distance(q) >= CLEAR:
        return q
    a, b = nearest_points(house, q)[0], nearest_points(near, q)[0]
    m = Point((a.x + b.x) / 2, (a.y + b.y) / 2)
    return q if near.touches(a) or a.distance(b) < 0.9 or house.distance(m) < 0.3 else m


def _round(a, b, grown):
    """Corners of `grown` (the house and its CLEAR metres) on the shorter way round, where the stretch a-b runs into it."""
    ln = LineString([a, b])
    cut = ln.intersection(grown)
    if cut.is_empty or cut.length < 0.3:
        return []
    s = sorted(ln.project(Point(c)) for c in shapely.get_coordinates(cut))
    ring = max(getattr(grown, 'geoms', [grown]), key=lambda g: g.intersection(ln).length).exterior
    f, t = ring.project(ln.interpolate(s[0])), ring.project(ln.interpolate(s[-1]))
    lo, hi = min(f, t), max(f, t)
    arc = substring(ring, lo, hi)
    if ring.length - (hi - lo) < hi - lo:
        arc = LineString(list(substring(ring, hi, ring.length).coords) + list(substring(ring, 0, lo).coords)[1:])
        f, t = t, f
    if arc.geom_type != 'LineString' or arc.length > 2 * cut.length + 3:        # no way round: it goes through
        return []
    c = list(arc.simplify(0.15).coords)[1:-1]
    return c if f <= t else c[::-1]


def clear(ways, records=None, measured=()):
    """measured: ids of ways whose line belongs to a measured section (street_survey.json): they and their nodes stay."""
    if records is None:
        records = json.load(open(FILE))['closed']
    by_id = {}
    for r in records:
        house = _polygons(r['house'])
        near = _polygons(r['near']).difference(house.buffer(0.05))
        for i in r['ways']:
            by_id.setdefault(i, []).append((house, near, house.buffer(CLEAR, join_style='mitre', mitre_limit=2)))
    # (a way with heights of its own lies in a model, src/world/heroes; a measured street keeps its line, unless a wall stands on it: the measure is then that of the neighbour's side)
    walled = lambda w: sum(h.intersection(LineString(list(zip(w['x'], w['z'])))).length for h, _n, _g in by_id.get(w['osm']['id'], ())) > 0.8
    stay = lambda w: w.get('survey') or 'own_ys' in w or w['osm']['id'] in KEEP or w['osm']['id'] in measured and not walled(w)
    held = {n for w in ways if stay(w) for n in w['nodes']}
    todo = [w for w in ways if w['osm']['id'] in by_id and not stay(w)]
    # A way that is mapped as a passage through the house keeps its line, and so do its ends: moved out of the wall, the pavement went round the
    # corner of the Vieux-Lausanne and its arch was gone.
    through = lambda w: w['osm']['tags'].get('tunnel') == 'building_passage'
    held |= {n for w in todo if through(w) for n in w['nodes']}
    todo = [w for w in todo if not through(w)]
    moved, k = {}, 0
    for _ in range(2):                                  # (twice: moved off one house, into the next one's reach)
        for w in todo:
            for j, n in enumerate(w['nodes']):
                p = Point(w['x'][j], w['z'][j])
                for house, near, _g in by_id[w['osm']['id']] if n not in held else ():
                    if house.distance(p) < CLEAR - 0.05 and house.boundary.distance(p) < DEEP:
                        p = _out(p, house, near)
                        moved[n] = (round(p.x, 1), round(p.y, 1))
        for w in ways:                                  # the same place for every way that shares a node
            for j, n in enumerate(w['nodes']):
                if n in moved:
                    w['x'][j], w['z'][j] = moved[n]
    for w in todo:                                      # then the stretches between the nodes, round the corners of the house
        for house, near, grown in by_id[w['osm']['id']]:
            j = 0
            while j + 1 < len(w['nodes']):
                a, b = (Point(w['x'][i], w['z'][i]) for i in (j, j + 1))
                j += 1
                for q in () if max(house.intersection(p).area for p in (a.buffer(0.3), b.buffer(0.3))) > 0.2 else _round(a, b, grown.buffer(-0.1, join_style='mitre')):
                    q = _out(Point(q), house, near)
                    w['nodes'] = [*w['nodes'][:j], NODE + k, *w['nodes'][j:]]
                    w['x'], w['z'] = np.insert(w['x'], j, round(q.x, 1)), np.insert(w['z'], j, round(q.y, 1))
                    j, k = j + 1, k + 1
    print(f'fronts: {len(moved)} nodes of {len(todo)} ways moved out of walls, {k} corners added')
    return ways
