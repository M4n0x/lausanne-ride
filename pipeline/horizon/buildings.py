"""Low-poly building blocks for the context ring (city continues beyond the core in the flyover).

    .venv/bin/python -I pipeline/horizon/buildings.py      (after bake.py; then build_mesh.mjs)

Input: data-raw/horizon/building.geojson (Overture buildings, fetched with
  .venv/bin/overturemaps download --bbox=6.567,46.467,6.701,46.561 -f geojson --type=building -o data-raw/horizon/building.geojson)
Each footprint whose centroid lies outside the core becomes one box: the minimum rotated rectangle,
scaled to the footprint's area, 4 walls + flat roof = 20 vertices / 10 triangles. Buildings are
written in priority order (big and close to the core first); build_mesh.mjs keeps as many as the
triangle budget allows.
Output: data-raw/horizon/build/bld.bin (12-byte vertices: i16 x*4, i16 z*4, u16 (y-300)*20,
        i8 nx*127, i8 nz*127, u8 r, g, b, pad) — sRGB colours.
"""
import json, math, os, sys
import numpy as np
from shapely.geometry import shape
from shapely import affinity
from pyproj import Transformer
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import RING, CORE, LAKE  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'horizon')
BUILD = os.path.join(RAW, 'build')
OE, ON = 2538250, 1151750
WALLS = ['#efe9de', '#d9d1c3', '#c9c1b0', '#e4dccd', '#d3cbbb']
ROOFS_PITCHED = ['#9c5a3c', '#7d4b35', '#8a5238', '#5b5f66']
ROOFS_FLAT = ['#8d8a84', '#7b7a76', '#9a958c', '#5b5f66']


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def main():
    d = json.load(open(os.path.join(RAW, 'building.geojson')))
    tr = Transformer.from_crs(4326, 2056, always_xy=True)
    ring_h = np.fromfile(os.path.join(BUILD, 'ring_h.f32'), np.float32).reshape(RING['n'], RING['n'])
    rng = np.random.default_rng(7)
    items = []
    for f in d['features']:
        g = shape(f['geometry'])
        if g.geom_type == 'MultiPolygon':
            g = max(g.geoms, key=lambda p: p.area)
        if g.geom_type != 'Polygon':
            continue
        xs, ys = tr.transform(*np.asarray(g.exterior.coords).T)
        from shapely.geometry import Polygon
        p = Polygon(np.c_[xs - OE, ON - ys])
        if not p.is_valid:
            p = p.buffer(0)
            if p.is_empty or p.geom_type != 'Polygon':
                continue
        c = p.centroid
        if CORE['x0'] - 1 <= c.x <= CORE['x1'] + 1 and CORE['z0'] - 1 <= c.y <= CORE['z1'] + 1:
            continue
        if abs(c.x) > RING['x1'] - 150 or abs(c.y) > RING['z1'] - 150:
            continue
        area = p.area
        if area < 60 or f['properties'].get('is_underground'):
            continue
        r = p.minimum_rotated_rectangle
        if r.area <= 0:
            continue
        r = affinity.scale(r, math.sqrt(area / r.area), math.sqrt(area / r.area), origin=c)
        corners = np.asarray(r.exterior.coords)[:4]
        # ring grid sample
        ii = (corners[:, 0] - RING['x0']) / RING['res']; jj = (corners[:, 1] - RING['z0']) / RING['res']
        hs = ndimage.map_coordinates(ring_h, [jj, ii], order=1)
        if hs.min() < LAKE:  # in the lake / harbour
            continue
        pr = f['properties']
        h = pr.get('height')
        if not h and pr.get('num_floors'):
            h = pr['num_floors'] * 3.0 + 1.0
        if not h:
            h = 6.0 if area < 120 else 8.5 if area < 300 else 11.0 if area < 1200 else 14.0
            h *= 0.85 + 0.3 * rng.random()
        h = float(min(max(h, 3.0), 80.0))
        dx = max(CORE['x0'] - c.x, c.x - CORE['x1'], 0); dz = max(CORE['z0'] - c.y, c.y - CORE['z1'], 0)
        dist = math.hypot(dx, dz)
        items.append((area / (1 + dist / 500.0), corners, float(hs.min()) - 1.0, float(hs.max()) + h, area, pr.get('roof_shape')))
    items.sort(key=lambda t: -t[0])
    print('buildings in ring:', len(items))
    V = np.zeros((len(items) * 20, 12), np.uint8)
    for b, (_, cs, y0, y1, area, roof) in enumerate(items):
        # counter-clockwise when seen from above (+y) in x/z: ensure signed area sign
        s = sum(cs[k][0] * cs[(k + 1) % 4][1] - cs[(k + 1) % 4][0] * cs[k][1] for k in range(4))
        if s > 0:
            cs = cs[::-1]
        wall = rgb(WALLS[rng.integers(len(WALLS))])
        flat = (roof == 'flat') or (roof is None and area > 600)
        roofc = rgb((ROOFS_FLAT if flat else ROOFS_PITCHED)[rng.integers(4)])
        verts = []
        for k in range(4):
            a, bb = cs[k], cs[(k + 1) % 4]
            ex, ez = bb[0] - a[0], bb[1] - a[1]
            L = math.hypot(ex, ez) or 1
            nx, nz = ez / L, -ex / L
            mx, mz = (a[0] + bb[0]) / 2 - cs[:, 0].mean(), (a[1] + bb[1]) / 2 - cs[:, 1].mean()
            if nx * mx + nz * mz < 0:  # make it point outward
                nx, nz = -nx, -nz
            for (px, pz, py) in ((a[0], a[1], y0), (bb[0], bb[1], y0), (bb[0], bb[1], y1), (a[0], a[1], y1)):
                verts.append((px, pz, py, nx, nz, wall))
        for k in range(4):
            verts.append((cs[k][0], cs[k][1], y1, 0.0, 0.0, roofc))
        for v, (px, pz, py, nx, nz, col) in enumerate(verts):
            row = V[b * 20 + v]
            row[0:2] = np.frombuffer(np.int16(round(px * 4)).tobytes(), np.uint8)
            row[2:4] = np.frombuffer(np.int16(round(pz * 4)).tobytes(), np.uint8)
            row[4:6] = np.frombuffer(np.uint16(round((py - 300) * 20)).tobytes(), np.uint8)
            row[6] = np.int8(round(nx * 127)).view(np.uint8); row[7] = np.int8(round(nz * 127)).view(np.uint8)
            row[8:11] = col
    V.tofile(os.path.join(BUILD, 'bld.bin'))
    json.dump({'count': len(items)}, open(os.path.join(BUILD, 'bld.json'), 'w'))


if __name__ == '__main__':
    main()
