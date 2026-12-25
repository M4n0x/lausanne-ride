"""The scraps of ground left between carriageways that meet (w19): two streets that join at a flat angle, each drawn between its own kerbs, leave a triangle
between them where the bare ground showed, a rough patch in the middle of the junction (Chemin de Beau-Rivage at the Avenue des Oscherins). Some 60 of them are
smaller than BIG; on the aerial photo not one of them is green or a bed. Larger ones are often lawns: they stay. A traffic island is not a gap."""
import collections

import numpy as np
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

import street

BIG, SCRAP = 9.0, 3.0        # m2, m


def pavements(c):
    """the pavements of a surveyed street, but not the scraps shorter than SCRAP: those the game leaves out (build.js dropScraps)"""
    q, out = np.unique(np.r_[np.arange(0, c.L, 0.5), c.L]), []
    for side in (-1, 1):
        on = np.r_[False, c.pavement(q, side) > 0.05, False]
        for a, b in zip(np.nonzero(on[1:] & ~on[:-1])[0], np.nonzero(~on[1:] & on[:-1])[0] - 1):
            if q[b] - q[a] < SCRAP:
                continue
            s = q[a:b + 1]
            k, p = c.kerb(s, side), c.pavement(s, side)
            g = Polygon(np.r_[np.c_[c.point(s, side * (k - 0.05))], np.c_[c.point(s, side * (k + p + 0.05))][::-1]])
            out.append(g if g.is_valid else g.buffer(0))
    return out


def reach(g):
    q = np.array(g.convex_hull.exterior.coords)
    return float(np.hypot(*(q[:, None] - q[None]).transpose(2, 0, 1)).max())


def wedges(ways, motor, islands=()):
    """ways as in build_roads (x, z, width, e, nodes); islands: [(x, z, reach)]. The gaps as polygons."""
    parts, walks, met, half, at = [], [], collections.Counter(), {}, {}
    for w in ways:
        if w['kind'] not in motor or w.get('hidden') or w.get('bridge') or w.get('tunnel') or w.get('area') or len(w['nodes']) < 2:
            continue
        line = list(zip(w['x'], w['z']))
        if LineString(line).length < 0.5:
            continue
        c = street.Section(line, w['width'], w.get('e'))
        parts.append(c.carriageway(0.05))
        if c.measured:
            walks += pavements(c)
        for k, n in enumerate(w['nodes']):
            met[n] += 1 if 0 < k < len(w['nodes']) - 1 else 0.5
            half[n] = max(half.get(n, 0), min(c.at(c.cum[k])[:2]) if c.measured else w['width'] / 2)
            at[n] = line[k]
    lanes = unary_union(parts)               # (what a lane across it leaves of a pavement is a scrap too)
    walks = [p for g in walks for h in [g.difference(lanes)] for p in getattr(h, 'geoms', [h]) if p.area > 0 and reach(p) >= SCRAP]
    discs = [Point(at[n]).buffer(half[n]) for n, d in met.items() if d >= 1.5]
    isles = [Point(x, z).buffer(r) for x, z, r in islands]
    out = []
    for u in (unary_union(parts + walks + more) for more in (discs, [])):      # (at a junction the game may draw a disc, or none: build.js leaves out those nobody turns at)
        gaps = [Polygon(r) for g in getattr(u, 'geoms', [u]) for r in g.interiors]
        out += [g for g in gaps if 0.1 < g.area < BIG and not any(i.intersects(g) for i in isles)]
    u = unary_union([g.buffer(0.1, join_style='mitre') for g in out])
    return list(getattr(u, 'geoms', [u]))
