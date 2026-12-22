"""Low-poly building blocks for the context ring (city continues beyond the core in the flyover).

    .venv/bin/python -I pipeline/horizon/buildings.py      (after bake.py; then build_mesh.mjs)

Input: data-raw/horizon/building.geojson (Overture buildings, fetched with
  .venv/bin/overturemaps download --bbox=6.567,46.467,6.701,46.561 -f geojson --type=building -o data-raw/horizon/building.geojson)
Each footprint whose centroid lies outside the core becomes one block: the minimum rotated rectangle,
scaled to the footprint's area, 4 walls + a hipped roof (14 triangles) or a flat roof (10 triangles,
footprints > 600 m² or tagged flat). Flat-shaded: vertices are shared within a face only. Buildings are
written in priority order (big and close to the core first); build_mesh.mjs keeps as many as the
triangle budget allows.
Output: data-raw/horizon/build/bld.bin (12-byte vertices: i16 x*4, i16 z*4, u16 (y-300)*20,
        i8 nx*127, i8 nz*127, u8 r, g, b, pad — sRGB colours), bld_i.bin (u32 indices, wound front-facing),
        bld.json (triangles per building, in priority order).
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
# sRGB colours chosen for real-world albedo (§9): plaster 0.45-0.65, tile roofs ~0.12-0.2, slate ~0.08
WALLS = ['#d4cec2', '#cdc4b2', '#c4baa6', '#d0c6ac', '#bfb8ae', '#c9b99a']
ROOFS_PITCHED = ['#96553c', '#7e4a36', '#8c5a44', '#4e5258', '#6e4a3c']
ROOFS_FLAT = ['#7a7872', '#6c6b66', '#85817a', '#5a5d62']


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
    verts, idx, tris_per = [], [], []

    for _, cs, y0, y1, area, roof in items:
        cx_, cz_ = cs[:, 0].mean(), cs[:, 1].mean()
        wall = rgb(WALLS[rng.integers(len(WALLS))])
        flat = (roof == 'flat') or (roof is None and area > 600)
        roofc = rgb((ROOFS_FLAT if flat else ROOFS_PITCHED)[rng.integers(len(ROOFS_FLAT if flat else ROOFS_PITCHED))])
        faces = []  # (list of (x, y, z) points as a convex polygon, colour, outward hint vector)
        for k in range(4):
            a_, b_ = cs[k], cs[(k + 1) % 4]
            mid = ((a_[0] + b_[0]) / 2 - cx_, 0.0, (a_[1] + b_[1]) / 2 - cz_)
            faces.append(([(a_[0], y0, a_[1]), (b_[0], y0, b_[1]), (b_[0], y1, b_[1]), (a_[0], y1, a_[1])], wall, mid))
        if flat:
            faces.append(([(c[0], y1, c[1]) for c in cs], roofc, (0, 1, 0)))
        else:
            # hipped roof: ridge along the long axis, ends inset by half the width (45° hips in plan)
            e01 = np.hypot(*(cs[1] - cs[0])); e12 = np.hypot(*(cs[2] - cs[1]))
            if e01 >= e12:
                A, B, C, D = cs[0], cs[1], cs[2], cs[3]   # long edges AB, CD
            else:
                A, B, C, D = cs[1], cs[2], cs[3], cs[0]
            W = min(e01, e12); Lg = max(e01, e12)
            rh = min(0.4 * W, 7.0)
            m1 = (A + D) / 2; m2 = (B + C) / 2          # mid-points of the short edges
            u = (m2 - m1) / (np.hypot(*(m2 - m1)) or 1)
            inset = min(W / 2, Lg / 2)
            r1 = m1 + u * inset; r2 = m2 - u * inset
            R1 = (r1[0], y1 + rh, r1[1]); R2 = (r2[0], y1 + rh, r2[1])
            P = lambda c: (c[0], y1, c[1])
            for poly, hint in (([P(A), P(B), R2, R1], (A + B) / 2), ([P(C), P(D), R1, R2], (C + D) / 2),
                               ([P(D), P(A), R1], (D + A) / 2), ([P(B), P(C), R2], (B + C) / 2)):
                faces.append((poly, roofc, (hint[0] - cx_, 0.5, hint[1] - cz_)))
        nt = 0
        for poly, col, hint in faces:
            pts = [np.asarray(q, float) for q in poly]
            n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
            L = np.linalg.norm(n)
            if L < 1e-6:
                continue
            n /= L
            if np.dot(n, hint) < 0:   # wind the face so its normal points outward / up
                pts = pts[::-1]; n = -n
            base = len(verts)
            for q in pts:             # one vertex per face corner (flat shading), fan triangulation
                verts.append((q[0], q[2], q[1], n[0], n[2], col))
            for t in range(1, len(pts) - 1):
                idx.extend((base, base + t, base + t + 1))
                nt += 1
        tris_per.append(nt)
    V = np.zeros((len(verts), 12), np.uint8)
    arr = np.array([(v[0], v[1], v[2], v[3], v[4]) for v in verts])
    V[:, 0:2] = np.round(arr[:, 0] * 4).astype('<i2').view(np.uint8).reshape(-1, 2)
    V[:, 2:4] = np.round(arr[:, 1] * 4).astype('<i2').view(np.uint8).reshape(-1, 2)
    V[:, 4:6] = np.round((arr[:, 2] - 300) * 20).astype('<u2').view(np.uint8).reshape(-1, 2)
    V[:, 6] = np.round(arr[:, 3] * 127).astype(np.int8).view(np.uint8)
    V[:, 7] = np.round(arr[:, 4] * 127).astype(np.int8).view(np.uint8)
    V[:, 8:11] = np.array([v[5] for v in verts], np.uint8)
    V.tofile(os.path.join(BUILD, 'bld.bin'))
    np.asarray(idx, '<u4').tofile(os.path.join(BUILD, 'bld_i.bin'))
    json.dump({'count': len(items), 'trisPer': tris_per}, open(os.path.join(BUILD, 'bld.json'), 'w'))
    print('triangles', sum(tris_per), 'vertices', len(verts))

if __name__ == '__main__':
    main()
