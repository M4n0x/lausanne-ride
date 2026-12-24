"""The walls whose line is known without this ground (w15): OSM retaining walls, the ones build.py places by hand (SPOTS,
SPOT_DROPS) and, apart, the headwalls of the tunnel mouths. Used by condition_corridors.py. Owner: terrain.

A path a metre off a wall's face shares its 2 m cell with the ground on the other side. Read from the grid it runs half
way up the face, and the 2-D slope limit then joins the two levels into one bank (Place de la Riponne: the edge of the
4 m terrace was a slope 15 m wide). With the wall's line given, a way reads, writes and is smoothed on its own side only.
Behind a tunnel's headwall the street in front still sets the first cells (its ground would climb to the hill at the
mouth), but not those of a path that runs above the mouth.
Detected walls are not used: they follow this ground, so the two would chase each other from bake to bake.
"""
import gzip
import json
import pathlib

import numpy as np
import shapely
from shapely.geometry import LineString

ROOT = pathlib.Path(__file__).resolve().parents[2]
CLEAR = 2.9        # m from the face where the 2 m grid shows that side's own level (one cell diagonal + 0.07)
AGAINST = 1.0      # m from a face where the survey may already climb it
CROSSING = 6.0     # m: a way that goes through the wall (a stair, a gate) reads its own line this close to it


class FixedWalls:
    def __init__(self, path=ROOT / 'public/data/walls/walls.json.gz'):
        walls = json.loads(gzip.decompress(path.read_bytes()))['walls'] if path.exists() else []
        line = lambda w: LineString([(w['p'][k], w['p'][k + 1]) for k in range(0, len(w['p']), 4)])
        known = [w for w in walls if w['k'] in ('osm', 'drop') and w.get('id') not in (None, 'cliff') and not w.get('nt') and len(w['p']) >= 8]
        self.lines = [line(w) for w in known]
        self.tree = shapely.STRtree(self.lines)
        # an abutment (w17) parts the ground too, but the street starts at it: it runs beside the others only
        self.beside = [line(w) for w in known if not w.get('u')]
        self.near = shapely.STRtree(self.beside)
        self.mouths = shapely.STRtree([line(w) for w in walls if w['k'] == 'portal'])

    def across(self, x, z, cx, cz, mouths=False):
        """Which of the segments (x, z) - (cx, cz) cross a wall (mouths: a tunnel's headwall instead)."""
        tree = self.mouths if mouths else self.tree
        x, z, cx, cz = (np.broadcast_to(np.asarray(v, float), np.shape(x)).ravel() for v in (x, z, cx, cz))
        out = np.zeros(len(x), bool)
        if len(tree.geometries) and len(x):
            seg = shapely.linestrings(np.stack([np.stack([x, z], -1), np.stack([cx, cz], -1)], 1))
            out[np.unique(tree.query(seg, predicate='intersects')[0])] = True
        return out

    def gap(self, x, z):
        """Distance of the points to the nearest wall."""
        p = shapely.points(x, z)
        return shapely.distance(p, self.near.geometries.take(self.near.nearest(p.ravel())).reshape(p.shape))

    def edges(self, grid):
        """[(vertex j, i, dj, di)]: the grid's edges (8 neighbours) that cross a wall or a headwall, both ways round. (Headwalls since
        w17: across the car park's mouth at the Riponne the street's 500.7 m and the terrace's 504.2 m met on a diagonal, under the
        limit there, and the pavement above the mouth rose in a ridge.)"""
        near = set()
        for line in [*self.lines, *self.mouths.geometries]:
            for s in np.arange(0.0, line.length + 0.5, 0.5):
                p = line.interpolate(min(s, line.length))
                i, j = int((p.x - grid.x0) // grid.res), int((p.y - grid.z0) // grid.res)
                near.update((b, a) for b in range(j - 1, j + 3) for a in range(i - 1, i + 3) if 0 <= b < grid.rows and 0 <= a < grid.cols)
        if not near:
            return np.zeros((0, 4), int)
        V = np.array(sorted(near)); out = []
        for dj, di in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
            x, z = grid.x0 + V[:, 1] * grid.res, grid.z0 + V[:, 0] * grid.res
            x1, z1 = x + di * grid.res, z + dj * grid.res
            c = self.across(x, z, x1, z1) | self.across(x, z, x1, z1, mouths=True)
            out.append(np.column_stack([V[c], np.full(c.sum(), dj), np.full(c.sum(), di)]))
        return np.concatenate(out)

    def own_side(self, pts, x, z, X, Z):
        """Where a way's cross-sections (X, Z, a row per sample x, z of its centre line pts) read the ground: points closer
        than CLEAR to a wall's face move off it, to the way's side. Returns X, Z (new) and the rows that changed."""
        way = LineString(pts)
        X, Z, hit = X.copy(), Z.copy(), np.zeros(len(x), bool)
        reach = np.abs(np.hypot(X[:, -1] - X[:, 0], Z[:, -1] - Z[:, 0])).max() / 2 + CLEAR
        for k in self.near.query(way.buffer(reach)):
            line = self.beside[k]
            C = shapely.points(x, z)
            dc = shapely.distance(line, C)
            rows = dc < reach
            if way.intersects(line):
                gate = way.intersection(line)
                rows &= shapely.distance(gate, C) > CROSSING
            if not rows.any():
                continue
            P = shapely.points(X[rows], Z[rows])
            s = shapely.line_locate_point(line, P)
            inner = (s > 0.3) & (s < line.length - 0.3)          # beside the wall, not beyond its ends
            q = shapely.line_interpolate_point(line, s); qx, qz = shapely.get_x(q), shapely.get_y(q)
            # the wall's normal at q, towards the way's centre line
            a = shapely.line_interpolate_point(line, np.maximum(s - 0.5, 0)); b = shapely.line_interpolate_point(line, np.minimum(s + 0.5, line.length))
            tx, tz = shapely.get_x(b) - shapely.get_x(a), shapely.get_y(b) - shapely.get_y(a)
            L = np.hypot(tx, tz) + 1e-9
            nx, nz = -tz / L, tx / L
            side = np.sign((x[rows][:, None] - qx) * nx + (z[rows][:, None] - qz) * nz)
            off = ((X[rows] - qx) * nx + (Z[rows] - qz) * nz) * side   # + on the way's side
            move = inner & (off < CLEAR)
            if not move.any():
                continue
            X[rows] = np.where(move, qx + nx * side * CLEAR, X[rows]); Z[rows] = np.where(move, qz + nz * side * CLEAR, Z[rows])
            hit[np.nonzero(rows)[0][move.any(axis=1)]] = True
        # on a strip between two walls, off the one face is behind the other (the terrace path beside its stair, Riponne: it read
        # the stair's floor, 3 m down). Those points read the way's own line
        r = np.nonzero(hit)[0]
        if len(r):
            cx, cz = x[r][:, None], z[r][:, None]
            other = self.across(X[r], Z[r], cx, cz).reshape(len(r), -1)
            # ...or right against its face (w16, the stair below the Avenue Benjamin-Constant, 2.5 m between its walls: 1.9 m too high)
            other |= self.gap(X[r], Z[r]) < np.minimum(self.gap(cx, cz), AGAINST)
            X[r], Z[r] = np.where(other, cx, X[r]), np.where(other, cz, Z[r])
        return X, Z, hit
