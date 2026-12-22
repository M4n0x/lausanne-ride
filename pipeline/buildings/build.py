"""Buildings pipeline, step 1 (geometry + colours + footprints).

swissBUILDINGS3D 3.0 (LOD2, 2020 sheets) -> clipped, local-frame, classified triangles merged per
250 m chunk (written raw to data-raw/buildings/build/ for step 2, encode.mjs), plus collider
footprints (public/data/buildings/footprints.bin.gz) and meta.json.

Usage (from the repo root):
    .venv/bin/python -I pipeline/buildings/fetch.py
    .venv/bin/python -I pipeline/buildings/build.py
    node pipeline/buildings/encode.mjs
"""
import colorsys
import glob
import gzip
import hashlib
import json
import math
import os
import struct
import sys
import time
from collections import defaultdict

import numpy as np
import pyogrio._geometry as _pg
import pyogrio.raw as ogr
import shapely
import tifffile
from pyproj import Transformer
from shapely.geometry import LineString, MultiPolygon, Polygon, box
from shapely.ops import split

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import wkb  # noqa: E402

# pyogrio does not know GDAL's "Unknown | 25D" / TIN layer types used by multipatch layers.
for _k in (2147483648, -2147483648, 15, 16, 17, 1015, 1016, 1017, 2147483663, 2147483664, 2147483665):
    _pg.GEOMETRY_TYPES.setdefault(_k, 'Unknown')

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'buildings')
OUT_RAW = os.path.join(RAW, 'build')
OUT = os.path.join(ROOT, 'public', 'data', 'buildings')

ORIGIN_E, ORIGIN_N = 2538250, 1151750
XMIN, XMAX, ZMIN, ZMAX = -1250, 1250, -1500, 1500
MARGIN = 30
CHUNK = 250
CCOLS, CROWS = 10, 12

FOOT_CLEAR = 2.5      # wall foot vertices closer than this to the terrain are extended underground
BURY = 1.5            # ... down to (lowest terrain under the footprint) - BURY
PASSAGE_CLEAR = 2.6   # floor parts at least this high above the terrain are open underneath

SKIP_KINDS = {'Unterirdisches Gebaeude'}
NO_COLLIDER_KINDS = {'Offenes Gebaeude', 'Flugdach', 'Treibhaus'}

# kind codes in the colour attribute's 4th byte (kind << 6 | seed)
K_ROOF, K_WALL_WIN, K_WALL, K_STONE = 0, 1, 2, 3

WALL_PALETTE = ['#efe9de', '#d9d1c3', '#c9c1b0', '#e6dccb', '#e9e1d0', '#ddd3c2', '#eadfc6', '#e3d7c9', '#d3cbbd']
STONE = ['#b9ad8f', '#a89c7c', '#b3a685']
OLD_STONE = ['#cfc4aa', '#c6b99c', '#d4c9b0']  # other historic stone buildings (subtle)
ROOF_PALETTE = ['#9c5a3c', '#7d4b35', '#5b5f66', '#8e8b85', '#a7a39a', '#6e6a64', '#74805a', '#8a6a52']


def log(*a):
    print(f'[{time.strftime("%H:%M:%S")}]', *a, flush=True)


def hex_rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], dtype=np.float64)


def h32(s):
    return int(hashlib.md5(s.encode()).hexdigest()[:8], 16)


# ----------------------------------------------------------------------------- terrain
class Terrain:
    def __init__(self):
        meta = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
        raw = np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), dtype='<u2')
        self.cols, self.rows, self.res = meta['cols'], meta['rows'], meta['res']
        self.x0, self.z0 = meta['x0'], meta['z0']
        self.h = (meta['offset'] + raw.astype(np.float64) * meta['scale']).reshape(self.rows, self.cols)

    def height(self, x, z):
        """Vectorised copy of Heightfield.getHeight (NE-SW diagonal triangles)."""
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        gx = np.clip((x - self.x0) / self.res, 0, self.cols - 1)
        gz = np.clip((z - self.z0) / self.res, 0, self.rows - 1)
        i = np.minimum(np.floor(gx).astype(np.int64), self.cols - 2)
        j = np.minimum(np.floor(gz).astype(np.int64), self.rows - 2)
        fx, fz = gx - i, gz - j
        hA = self.h[j, i]
        hB = self.h[j, i + 1]
        hC = self.h[j + 1, i]
        hD = self.h[j + 1, i + 1]
        up = hA + (hB - hA) * fx + (hC - hA) * fz
        dn = hD + (hC - hD) * (1 - fx) + (hB - hD) * (1 - fz)
        return np.where(fx + fz <= 1, up, dn)

    def min_under(self, poly):
        """Lowest terrain under a footprint polygon (grid vertices inside + densified boundary)."""
        minx, minz, maxx, maxz = poly.bounds
        pts = []
        i0 = int(math.floor((minx - self.x0) / self.res))
        i1 = int(math.ceil((maxx - self.x0) / self.res))
        j0 = int(math.floor((minz - self.z0) / self.res))
        j1 = int(math.ceil((maxz - self.z0) / self.res))
        gx = self.x0 + self.res * np.arange(i0, i1 + 1)
        gz = self.z0 + self.res * np.arange(j0, j1 + 1)
        GX, GZ = np.meshgrid(gx, gz)
        inside = shapely.contains_xy(poly, GX.ravel(), GZ.ravel())
        if inside.any():
            pts.append(np.column_stack([GX.ravel()[inside], GZ.ravel()[inside]]))
        b = shapely.segmentize(poly.boundary, 1.0)
        pts.append(shapely.get_coordinates(b))
        p = np.vstack(pts)
        return float(self.height(p[:, 0], p[:, 1]).min())


# ----------------------------------------------------------------------------- aerial photo
class Aerial:
    """2 m SWISSIMAGE mosaic for roof colour sampling."""

    def __init__(self):
        files = sorted(glob.glob(os.path.join(RAW, 'swissimage', '*_2_2056.tif')))
        self.e0, self.n1 = 2536000, 1154000
        self.res = 2.0
        size = 2000
        self.img = np.zeros((size, size, 3), dtype=np.uint8)
        self.valid = np.zeros((size, size), dtype=bool)
        for f in files:
            tif = tifffile.TiffFile(f)
            page = tif.pages[0]
            tie = page.tags['ModelTiepointTag'].value
            e0, n_top = tie[3], tie[4]
            a = page.asarray()[:, :, :3]
            c0 = int(round((e0 - self.e0) / self.res))
            r0 = int(round((self.n1 - n_top) / self.res))
            h, w = a.shape[:2]
            if c0 < 0 or r0 < 0 or c0 + w > size or r0 + h > size:
                continue
            self.img[r0:r0 + h, c0:c0 + w] = a
            self.valid[r0:r0 + h, c0:c0 + w] = a.sum(axis=2) > 0
        log('aerial tiles', len(files))

    def sample(self, poly_local):
        """Robust median RGB of pixels inside a local-frame polygon; None if no pixel."""
        # local -> LV95: E = x + OE, N = ON - z
        for erode in (1.0, 0.0):
            p = poly_local.buffer(-erode) if erode else poly_local
            if p.is_empty:
                continue
            minx, minz, maxx, maxz = p.bounds
            e_min, e_max = minx + ORIGIN_E, maxx + ORIGIN_E
            n_min, n_max = ORIGIN_N - maxz, ORIGIN_N - minz
            c0 = max(0, int((e_min - self.e0) / self.res))
            c1 = min(self.img.shape[1] - 1, int((e_max - self.e0) / self.res) + 1)
            r0 = max(0, int((self.n1 - n_max) / self.res))
            r1 = min(self.img.shape[0] - 1, int((self.n1 - n_min) / self.res) + 1)
            if c1 < c0 or r1 < r0:
                continue
            cc, rr = np.meshgrid(np.arange(c0, c1 + 1), np.arange(r0, r1 + 1))
            cc, rr = cc.ravel(), rr.ravel()
            pe = self.e0 + (cc + 0.5) * self.res
            pn = self.n1 - (rr + 0.5) * self.res
            inside = shapely.contains_xy(p, pe - ORIGIN_E, ORIGIN_N - pn) & self.valid[rr, cc]
            if inside.sum() >= 3:
                px = self.img[rr[inside], cc[inside]].astype(np.float64)
                lum = px @ np.array([0.299, 0.587, 0.114])
                lo, hi = np.percentile(lum, [20, 92])
                keep = (lum >= lo) & (lum <= hi)
                if keep.sum() >= 2:
                    px = px[keep]
                return np.median(px, axis=0)
        return None


def tasteful_roof(sample, flatness, seed):
    """Pull a sampled roof colour toward the art-direction roof palette."""
    # The 2 m SWISSIMAGE is hazy and very desaturated (median roof saturation ~0.05), so we read it as
    # a classifier (warm tile vs grey vs green, light vs dark) and map onto the art-direction palette.
    terracotta, brown, slate = hex_rgb('#9c5a3c'), hex_rgb('#7d4b35'), hex_rgb('#5b5f66')
    grey, gravel, green = hex_rgb('#8b8882'), hex_rgb('#a6a299'), hex_rgb('#74805a')
    r01 = ((seed * 2654435761) & 0xFFFF) / 0xFFFF
    if sample is None:
        sample = np.array([120, 108, 98]) if flatness < 0.9 else np.array([140, 138, 132])
    h, l, sat = colorsys.rgb_to_hls(*(np.asarray(sample) / 255))
    warm_hue = 1.0 if (h <= 0.12 or h >= 0.95) else (1.0 - min(1.0, (h - 0.12) / 0.04) if h < 0.16 else 0.0)
    w_tile = warm_hue * float(np.clip((sat - 0.03) / 0.06, 0, 1))
    if flatness > 0.97:
        w_tile *= 0.4  # flat roofs are rarely tiled
    w_green = float(np.clip((sat - 0.07) / 0.06, 0, 1)) * (1.0 if 0.17 <= h <= 0.45 else 0.0)
    # tile: lighter/redder -> terracotta, darker -> brown
    tl = float(np.clip((l - 0.36) / 0.2 + (r01 - 0.5) * 0.5, 0, 1))
    tile = brown * (1 - tl) + terracotta * tl
    # grey family by lightness
    if l > 0.52:
        g = gravel * min(1, (l - 0.52) / 0.1) + grey * (1 - min(1, (l - 0.52) / 0.1))
    elif l > 0.38:
        g = grey
    else:
        k = min(1, (0.38 - l) / 0.08)
        g = slate * k + grey * (1 - k)
    target = g * (1 - w_tile) + tile * w_tile
    target = target * (1 - w_green) + green * w_green
    # keep a little of the photo's own brightness variation
    c = target * 0.8 + np.asarray(sample) * 0.2
    c = c * (0.94 + 0.12 * r01)
    hh, ll, ss = colorsys.rgb_to_hls(*np.clip(c / 255, 0, 1))
    ll = min(max(ll, 0.24), 0.64)
    ss = min(ss, 0.40)
    return np.array(colorsys.hls_to_rgb(hh, ll, ss)) * 255


def jitter(rgb, seed, amount=0.035):
    r = ((seed * 2654435761) & 0xFFFFFFFF) / 0xFFFFFFFF
    g = ((seed * 40503 + 12345) & 0xFFFF) / 0xFFFF
    h, l, s = colorsys.rgb_to_hls(*(np.asarray(rgb) / 255))
    l = min(1, max(0, l + (r - 0.5) * 2 * amount))
    h = (h + (g - 0.5) * 0.02) % 1
    return np.array(colorsys.hls_to_rgb(h, l, s)) * 255


# ----------------------------------------------------------------------------- geometry helpers
def to_local(a):
    """(n,3) LV95/LN02 -> local (x, y, z)."""
    return np.column_stack([a[:, 0] - ORIGIN_E, a[:, 2], ORIGIN_N - a[:, 1]])


def triangulate(rings):
    """Polygon rings (local x,y,z) -> (t,3,3) triangles. Triangles pass through."""
    outer = rings[0]
    if len(rings) == 1 and len(outer) == 3:
        return outer[None, :, :]
    import mapbox_earcut as earcut
    pts = np.vstack(rings)
    n = np.zeros(3)
    for r in rings[:1]:
        for i in range(len(r)):
            a, b = r[i], r[(i + 1) % len(r)]
            n += np.cross(a, b)
    ax = int(np.argmax(np.abs(n)))
    keep = [k for k in range(3) if k != ax]
    p2 = pts[:, keep]
    ends = np.cumsum([len(r) for r in rings]).astype(np.uint32)
    idx = earcut.triangulate_float64(p2, ends)
    if len(idx) == 0:
        return np.zeros((0, 3, 3))
    return pts[np.asarray(idx).reshape(-1, 3)]


def planar_groups(T, n, cos_tol=0.9985):
    """Group edge-connected, (nearly) coplanar triangles -> group id per triangle (one id per facade)."""
    m = len(T)
    parent = np.arange(m)

    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    _, vid = np.unique(np.round(T * 100).astype(np.int64).reshape(-1, 3), axis=0, return_inverse=True)
    vid = vid.reshape(m, 3)
    edges = np.concatenate([np.sort(vid[:, [0, 1]], axis=1), np.sort(vid[:, [1, 2]], axis=1), np.sort(vid[:, [2, 0]], axis=1)])
    tri = np.tile(np.arange(m), 3)
    order = np.lexsort((edges[:, 1], edges[:, 0]))
    e, t = edges[order], tri[order]
    same = np.where(np.all(e[1:] == e[:-1], axis=1))[0]
    ok = np.einsum('ij,ij->i', n[t[same]], n[t[same + 1]]) > cos_tol
    for i in same[ok]:
        ra, rb = find(t[i]), find(t[i + 1])
        if ra != rb:
            parent[ra] = rb
    roots = np.array([find(i) for i in range(m)])
    _, inv = np.unique(roots, return_inverse=True)
    inv = inv.ravel()
    # merge groups lying in the same plane but not edge-connected (T-junctions after passage cuts,
    # facades interrupted by a bay): normal sign-canonicalised, offsets within 5 cm
    G = inv.max() + 1
    if G > 1:
        a2 = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1)
        nn = np.zeros((G, 3))
        np.add.at(nn, inv, n * a2[:, None] * np.where(n[:, 0] + 1e-3 * n[:, 2] < 0, -1, 1)[:, None])
        nn /= np.maximum(np.linalg.norm(nn, axis=1), 1e-12)[:, None]
        cen = np.zeros((G, 3))
        np.add.at(cen, inv, T.mean(axis=1) * a2[:, None])
        aw = np.bincount(inv, weights=a2, minlength=G)
        cen /= np.maximum(aw, 1e-12)[:, None]
        d = np.einsum('ij,ij->i', nn, cen)
        gp = np.arange(G)

        def gfind(a):
            while gp[a] != a:
                gp[a] = gp[gp[a]]
                a = gp[a]
            return a
        dots = nn @ nn.T
        for i, j in zip(*np.where(np.triu((dots > 0.9995) & (np.abs(d[:, None] - d[None, :]) < 0.05), 1))):
            ri, rj = gfind(i), gfind(j)
            if ri != rj:
                gp[ri] = rj
        groots = np.array([gfind(i) for i in range(G)])
        _, ginv = np.unique(groots, return_inverse=True)
        inv = ginv.ravel()[inv]
    return inv


def orient_outward(T, C, fp):
    """Consistent winding (three.js: counter-clockwise = front = outside): roofs face up, walls face out
    of the footprint. Lets the renderer use shadowSide = BackSide (no self-shadow acne). Returns flip mask."""
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    l = np.linalg.norm(n, axis=1)
    n = n / np.maximum(l, 1e-12)[:, None]
    kind = (np.asarray(C[:, 3]).astype(np.int64) >> 6)
    flip = (kind == K_ROOF) & (n[:, 1] < -0.05)
    vert = np.abs(n[:, 1]) < 0.7
    if vert.any():
        cen = T[vert].mean(axis=1)
        nxz = n[vert][:, [0, 2]]
        nxz = nxz / np.maximum(np.linalg.norm(nxz, axis=1), 1e-9)[:, None]
        fpb = fp.buffer(0.05)
        out_p = shapely.contains_xy(fpb, cen[:, 0] + 0.3 * nxz[:, 0], cen[:, 2] + 0.3 * nxz[:, 1])
        out_m = shapely.contains_xy(fpb, cen[:, 0] - 0.3 * nxz[:, 0], cen[:, 2] - 0.3 * nxz[:, 1])
        f = np.zeros(len(T), dtype=bool)
        f[np.where(vert)[0]] = out_p & ~out_m   # normal points into the building -> flip
        flip |= f
    return flip


def tri_normals(T):
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0])
    area2 = np.linalg.norm(n, axis=1)
    return n / np.maximum(area2, 1e-12)[:, None], area2 * 0.5


def read_layer(path, layer, fields):
    E0, E1 = ORIGIN_E + XMIN - MARGIN - 200, ORIGIN_E + XMAX + MARGIN + 200
    N0, N1 = ORIGIN_N - ZMAX - MARGIN - 200, ORIGIN_N - ZMIN + MARGIN + 200
    res = ogr.read(path, layer=layer, bbox=(E0, N0, E1, N1), columns=fields)
    meta, geoms, cols = res[0], res[-2], res[-1]
    d = dict(zip(list(meta['fields']), cols))
    out = []
    for i, g in enumerate(geoms):
        polys = wkb.polygons(g)
        if not polys:
            continue
        tris = [triangulate([to_local(r) for r in p]) for p in polys]
        tris = [t for t in tris if len(t)]
        if not tris:
            continue
        out.append(({k: d[k][i] for k in d}, np.concatenate(tris)))
    return out


def in_core(x, z, m=MARGIN):
    return XMIN - m <= x <= XMAX + m and ZMIN - m <= z <= ZMAX + m


def chunk_of(x, z):
    cx = int(math.floor((x - XMIN) / CHUNK))
    cz = int(math.floor((z - ZMIN) / CHUNK))
    return min(CCOLS - 1, max(0, cx)), min(CROWS - 1, max(0, cz))


def poly2d(T):
    """Union of the 2D (x, z) projections of triangles."""
    tri = shapely.polygons(T[:, :, [0, 2]])
    a = shapely.area(tri)
    tri = tri[a > 1e-4]
    if len(tri) == 0:
        return None
    u = shapely.union_all(shapely.buffer(tri, 0.02, join_style='mitre'))
    u = u.buffer(-0.02, join_style='mitre')
    return shapely.make_valid(u) if not u.is_valid else u


def polys_of(g):
    if g is None or g.is_empty:
        return []
    if isinstance(g, Polygon):
        return [g]
    if isinstance(g, MultiPolygon):
        return list(g.geoms)
    return [p for p in getattr(g, 'geoms', []) if isinstance(p, Polygon)]


def split_holes(p):
    """Polygon with holes -> hole-free polygons (cut vertically through each hole)."""
    if not p.interiors:
        return [p]
    h = p.interiors[0]
    cx = shapely.centroid(Polygon(h)).x
    minx, minz, maxx, maxz = p.bounds
    line = LineString([(cx, minz - 1), (cx, maxz + 1)])
    try:
        parts = split(p, line)
    except Exception:
        return [Polygon(p.exterior)]
    out = []
    for q in parts.geoms:
        if q.area > 0.05 and isinstance(q, Polygon):
            out.extend(split_holes(q))
    return out


# ----------------------------------------------------------------------------- OSM
def osm_data():
    d = json.load(open(os.path.join(ROOT, 'data-raw/osm/osm.json')))
    tr = Transformer.from_crs('EPSG:4326', 'EPSG:2056', always_xy=True)

    def line(geom):
        lon = np.array([p['lon'] for p in geom])
        lat = np.array([p['lat'] for p in geom])
        e, n = tr.transform(lon, lat)
        return np.column_stack([e - ORIGIN_E, ORIGIN_N - n])

    buildings, passages = [], []
    for el in d['elements']:
        t = el.get('tags', {})
        if el['type'] == 'way' and 'geometry' in el:
            hw = t.get('highway')
            if hw and (t.get('tunnel') == 'building_passage' or t.get('covered') == 'yes') \
                    and hw not in ('construction', 'proposed', 'elevator', 'platform'):
                passages.append({'id': el['id'], 'kind': hw, 'tags': t, 'pts': line(el['geometry'])})
            if 'building' in t and len(el['geometry']) >= 4:
                pts = line(el['geometry'])
                pg = Polygon(pts)
                if not pg.is_valid:
                    pg = pg.buffer(0)
                buildings.append({'id': f"way/{el['id']}", 'tags': t, 'poly': pg})
        elif el['type'] == 'relation' and 'building' in t:
            outers = [line(m['geometry']) for m in el.get('members', []) if m.get('role') == 'outer' and m.get('geometry')]
            inners = [line(m['geometry']) for m in el.get('members', []) if m.get('role') == 'inner' and m.get('geometry')]
            try:
                pg = shapely.union_all([Polygon(o) for o in outers if len(o) >= 4])
                for i in inners:
                    if len(i) >= 4:
                        pg = pg.difference(Polygon(i))
                buildings.append({'id': f"relation/{el['id']}", 'tags': t, 'poly': pg.buffer(0)})
            except Exception:
                pass
    return buildings, passages


PASSAGE_WIDTH = {'footway': 2.5, 'path': 2.0, 'steps': 2.5, 'cycleway': 2.5, 'pedestrian': 4.0, 'service': 4.0,
                 'residential': 6.0, 'living_street': 5.0, 'tertiary': 7.0, 'secondary': 8.0, 'primary': 9.0,
                 'unclassified': 5.0, 'track': 3.0, 'corridor': 2.5}


def cut_walls(T, cuts):
    """Open building passages in the render mesh: remove the part of every vertical wall triangle that
    lies inside a passage corridor (2D polygon) below the passage ceiling. cuts: [(poly2d, top_y)]."""
    import mapbox_earcut as earcut
    n, _ = tri_normals(T)
    keep = np.ones(len(T), dtype=bool)
    new = []
    for k in np.where(np.abs(n[:, 1]) < 0.3)[0]:
        tri = T[k]
        nxz = n[k, [0, 2]]
        nl = np.linalg.norm(nxz)
        if nl < 1e-6:
            continue
        nxz = nxz / nl
        tx, tz = -nxz[1], nxz[0]
        sv = tri[:, 0] * tx + tri[:, 2] * tz
        dv = float(np.mean(tri[:, 0] * nxz[0] + tri[:, 2] * nxz[1]))
        ymin = tri[:, 1].min()
        line = LineString([((sv.min() - 0.5) * tx + dv * nxz[0], (sv.min() - 0.5) * tz + dv * nxz[1]),
                           ((sv.max() + 0.5) * tx + dv * nxz[0], (sv.max() + 0.5) * tz + dv * nxz[1])])
        holes = []
        for poly, top in cuts:
            if ymin >= top:
                continue
            seg = line.intersection(poly.buffer(0.05))
            for gseg in getattr(seg, 'geoms', [seg]):
                if gseg.is_empty or gseg.length < 0.05:
                    continue
                c = np.asarray(gseg.coords)
                ss = c[:, 0] * tx + c[:, 1] * tz
                holes.append(box(ss.min(), ymin - 10, ss.max(), top))
        if not holes:
            continue
        tp = Polygon(np.column_stack([sv, tri[:, 1]]))
        if not tp.is_valid or tp.area < 1e-6:
            continue
        rest = tp.difference(shapely.union_all(holes))
        if abs(rest.area - tp.area) < 1e-6:
            continue
        keep[k] = False
        for q in polys_of(rest):
            if q.area < 1e-4:
                continue
            rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32))
            if len(idx) == 0:
                continue
            P = np.column_stack([v2[:, 0] * tx + dv * nxz[0], v2[:, 1], v2[:, 0] * tz + dv * nxz[1]])
            new.append(P[np.asarray(idx).reshape(-1, 3)])
    out = T[keep]
    if new:
        out = np.concatenate([out] + new)
    return out


def passage_shell(fp, cuts, bottom):
    """Side walls + ceiling of the passages through a footprint (the tunnel lining)."""
    import mapbox_earcut as earcut
    tris = []
    for poly, top in cuts:
        inter = fp.intersection(poly)
        for q in polys_of(inter):
            # side walls: corridor edges inside the footprint (not on its outline)
            inner = q.boundary.difference(fp.boundary.buffer(0.08))
            for ln in getattr(inner, 'geoms', [inner]):
                if ln.is_empty or ln.geom_type != 'LineString':
                    continue
                c = np.asarray(ln.coords)
                for i in range(len(c) - 1):
                    a, b2 = c[i], c[i + 1]
                    if np.hypot(*(b2 - a)) < 0.05:
                        continue
                    A0, B0, A1, B1 = [a[0], bottom, a[1]], [b2[0], bottom, b2[1]], [a[0], top, a[1]], [b2[0], top, b2[1]]
                    tris += [[A0, B0, B1], [A0, B1, A1]]
            rings = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings]).astype(np.uint32))
            if len(idx):
                P = np.column_stack([v2[:, 0], np.full(len(v2), top), v2[:, 1]])
                tris += P[np.asarray(idx).reshape(-1, 3)].tolist()
    return np.asarray(tris, dtype=np.float64).reshape(-1, 3, 3)


def passage_corridor(p):
    pts = p['pts']
    if len(pts) < 2:
        return None
    try:
        w = float(str(p['tags'].get('width', '')).replace('m', '').strip())
    except ValueError:
        w = PASSAGE_WIDTH.get(p['kind'], 3.0)
    w = max(w, 2.0) + 1.0
    # extend both ends by 2 m so the corridor exits the footprint cleanly
    a = pts.copy()
    for (i, j) in ((0, 1), (-1, -2)):
        d = a[i] - a[j]
        l = np.hypot(*d)
        if l > 1e-6:
            a[i] = a[i] + d / l * 2.0
    return LineString(a).buffer(w / 2, cap_style='flat', join_style='round')


DEFAULT_HEIGHT = {'house': 7.5, 'detached': 7.5, 'semidetached_house': 7.5, 'terrace': 9, 'garage': 3, 'garages': 3,
                  'shed': 3, 'kiosk': 3.5, 'hut': 3, 'carport': 3, 'service': 4, 'industrial': 8, 'warehouse': 8,
                  'apartments': 14, 'residential': 12, 'commercial': 12, 'office': 15, 'retail': 8, 'hotel': 15,
                  'hospital': 18, 'school': 12, 'university': 14, 'civic': 10, 'public': 10, 'train_station': 10,
                  'church': 15, 'transportation': 6, 'container': 3}
SKIP_OSM = {'roof', 'construction', 'no', 'ruins', 'proposed', 'demolished', 'carport', 'bridge', 'canopy'}


def _num(v):
    try:
        return float(str(v).split(';')[0].replace('m', '').strip())
    except (TypeError, ValueError):
        return None


def walls_from_roof(fp, R, gmin):
    """Vertical walls from a roof's 2D outline down to gmin (top follows the roof's lowest edge height)."""
    import mapbox_earcut as earcut
    V = R.reshape(-1, 3)
    walls = []
    floors = []
    for q in polys_of(fp):
        q = q.simplify(0.05, preserve_topology=True)
        for ring in [q.exterior] + list(q.interiors):
            pts = np.asarray(ring.coords)[:-1]
            tops = []
            for p in pts:
                d = (V[:, 0] - p[0]) ** 2 + (V[:, 2] - p[1]) ** 2
                near = d <= d.min() + 0.01
                tops.append(float(V[near, 1].min()))
            for i in range(len(pts)):
                j = (i + 1) % len(pts)
                a, b2 = pts[i], pts[j]
                A0, B0 = [a[0], gmin, a[1]], [b2[0], gmin, b2[1]]
                A1, B1 = [a[0], tops[i], a[1]], [b2[0], tops[j], b2[1]]
                walls += [[A0, B0, B1], [A0, B1, A1]]
        rings2 = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
        v2 = np.vstack(rings2)
        idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings2]).astype(np.uint32))
        if len(idx):
            floors.append(np.column_stack([v2[:, 0], np.full(len(v2), gmin), v2[:, 1]])[np.asarray(idx).reshape(-1, 3)])
    return np.asarray(walls, dtype=np.float64).reshape(-1, 3, 3), (np.concatenate(floors) if floors else None)


def fill_from_osm(osm_b, all_b, terrain):
    fps = [b['fp'] for b in all_b]
    tree = shapely.STRtree(fps)
    out = []
    for o in osm_b:
        t = o['tags']
        p = o['poly']
        if p.is_empty or p.area < 25 or t.get('building') in SKIP_OSM:
            continue
        if t.get('location') in ('underground', 'roof') or str(t.get('layer', '0')).startswith('-') \
                or t.get('building:part') or t.get('disused:building') or t.get('demolished:building'):
            continue
        c = p.centroid
        if not in_core(c.x, c.y):
            continue
        hits = tree.query(p, predicate='intersects')
        cov = sum(fps[h].intersection(p).area for h in hits) if len(hits) else 0.0
        if cov > 0.2 * p.area:
            continue
        g = p
        for h in hits:
            g = g.difference(fps[h].buffer(0.3))
        for q in polys_of(g):
            if q.area < 25 or q.minimum_rotated_rectangle.length < 4:
                continue
            q = q.simplify(0.2, preserve_topology=True)
            h = _num(t.get('height'))
            if h is None:
                lv = _num(t.get('building:levels'))
                h = lv * 3.1 + 1.0 if lv else DEFAULT_HEIGHT.get(t.get('building'), 9.0)
            h = float(min(max(h, 2.5), 80))
            gmin = terrain.min_under(q)
            ring_pts = shapely.get_coordinates(shapely.segmentize(q.exterior, 3.0))
            gmean = float(np.mean(terrain.height(ring_pts[:, 0], ring_pts[:, 1])))
            top = gmean + h
            walls = []
            for ring in [q.exterior] + list(q.interiors):
                pts = np.asarray(ring.coords)[:-1]
                for i in range(len(pts)):
                    a, b2 = pts[i], pts[(i + 1) % len(pts)]
                    A0, B0 = [a[0], gmin, a[1]], [b2[0], gmin, b2[1]]
                    A1, B1 = [a[0], top, a[1]], [b2[0], top, b2[1]]
                    walls += [[A0, B0, B1], [A0, B1, A1]]
            import mapbox_earcut as earcut
            rings2 = [np.asarray(q.exterior.coords)[:-1]] + [np.asarray(r.coords)[:-1] for r in q.interiors]
            v2 = np.vstack(rings2)
            idx = earcut.triangulate_float64(v2, np.cumsum([len(r) for r in rings2]).astype(np.uint32))
            roof = np.column_stack([v2[:, 0], np.full(len(v2), top), v2[:, 1]])[np.asarray(idx).reshape(-1, 3)]
            floor = roof.copy()
            floor[:, :, 1] = gmin
            uid = f"osm:{o['id']}:{len(out)}"
            out.append({'uuid': uid, 'kind': f"osm:{t.get('building')}", 'fp': q, 'walls': np.asarray(walls, dtype=np.float64),
                        'floor': floor, 'roofs': [(uid, roof, q)], 'name': t.get('name'), 'style': 'plain', 'osm': o['id']})
    return out


# ----------------------------------------------------------------------------- main
def main():
    t0 = time.time()
    os.makedirs(OUT_RAW, exist_ok=True)
    os.makedirs(OUT, exist_ok=True)
    terrain = Terrain()
    aerial = Aerial()

    sheets = sorted(glob.glob(os.path.join(RAW, 'gdb', '*', '*.gdb')))
    walls, roofs, floors = {}, {}, {}
    attrs = {}
    for p in sheets:
        for layer, store in (('Wall', walls), ('Roof', roofs), ('Floor', floors)):
            fields = ['UUID', 'OBJEKTART'] + (['DACH_MAX', 'DACH_MIN'] if layer == 'Roof' else [])
            for a, T in read_layer(p, layer, fields):
                u = a['UUID']
                if a['OBJEKTART'] in SKIP_KINDS:
                    continue
                if u in store:
                    continue  # duplicate across sheets
                store[u] = T
                attrs.setdefault(u, a)
        log('read', os.path.basename(p), len(walls), len(roofs), len(floors))

    # ---- buildings = Wall/Floor UUIDs; clip by footprint centroid
    buildings = []
    for u in set(walls) | set(floors):
        F = floors.get(u)
        W = walls.get(u)
        fp = poly2d(F) if F is not None else None
        if fp is None or fp.is_empty:
            src = roofs.get(u)
            fp = poly2d(src) if src is not None else None
        if fp is None or fp.is_empty:
            continue
        c = fp.centroid
        if not in_core(c.x, c.y):
            continue
        buildings.append({'uuid': u, 'kind': attrs[u]['OBJEKTART'], 'fp': fp, 'walls': W, 'floor': F, 'roofs': []})
    buildings.sort(key=lambda b: (round(b['fp'].centroid.y), round(b['fp'].centroid.x)))
    by_uuid = {b['uuid']: i for i, b in enumerate(buildings)}
    log('buildings in core', len(buildings))

    # ---- roofs: by UUID, else the building containing the roof centroid, else standalone canopy
    tree = shapely.STRtree([b['fp'] for b in buildings])
    canopies = []
    for u, T in roofs.items():
        rp = poly2d(T)
        if rp is None or rp.is_empty:
            continue
        c = rp.representative_point()
        if u in by_uuid:
            buildings[by_uuid[u]]['roofs'].append((u, T, rp))
            continue
        if not in_core(c.x, c.y):
            continue
        hits = tree.query(c, predicate='within')
        if len(hits):
            buildings[int(hits[0])]['roofs'].append((u, T, rp))
        else:
            canopies.append({'uuid': u, 'kind': attrs[u]['OBJEKTART'], 'fp': rp, 'roofs': [(u, T, rp)], 'walls': None, 'floor': None})
    # roofs without walls that sit high above the ground (buildings under construction, wall features
    # outside the clip) get walls extruded from the roof outline down into the terrain
    walled = 0
    for cnp in canopies:
        T_ = cnp['roofs'][0][1]
        c_ = cnp['fp'].centroid
        clr = float(T_[:, :, 1].min() - terrain.height(c_.x, c_.y))
        if clr > 6 or (clr > 3.5 and cnp['kind'] not in ('Flugdach', 'Offenes Gebaeude', 'Treibhaus')):
            W_, F_ = walls_from_roof(cnp['fp'], T_, terrain.min_under(cnp['fp']))
            if len(W_):
                cnp['walls'], cnp['floor'] = W_, F_
                walled += 1
    log('canopies', len(canopies), 'given walls', walled)

    # ---- OSM: landmarks / names / passages
    osm_b, osm_pass = osm_data()
    osm_tree = shapely.STRtree([o['poly'] for o in osm_b])
    landmark_ids = {}
    notable = []
    for b in buildings + canopies:
        b['name'] = None
        b['style'] = 'plain'
    all_b = buildings + canopies
    fps = [b['fp'] for b in all_b]
    fp_tree = shapely.STRtree(fps)
    for o in osm_b:
        t = o['tags']
        name = t.get('name')
        if not name or o['poly'].is_empty:
            continue
        hist = t.get('historic') or t.get('heritage') or t.get('amenity') == 'place_of_worship' or t.get('tourism') == 'attraction' \
            or t.get('building') in ('church', 'cathedral', 'castle', 'chapel', 'public', 'civic', 'museum', 'government')
        if not hist and not t.get('wikidata'):
            continue
        hits = fp_tree.query(o['poly'], predicate='intersects')
        best = None
        for h in hits:
            inter = fps[h].intersection(o['poly']).area
            if inter > 0.4 * min(fps[h].area, o['poly'].area) and (best is None or inter > best[1]):
                best = (h, inter)
        matched = [int(h) for h in hits if fps[h].intersection(o['poly']).area > 0.5 * fps[h].area]
        if best is not None and int(best[0]) not in matched:
            matched.append(int(best[0]))
        if not matched:
            continue
        is_star = ('Cathédrale' in name) or ('Saint-Maire' in name)
        for h in matched:
            b = all_b[h]
            b['name'] = b['name'] or name
            if is_star:
                b['style'] = 'stone'
            elif hist and b['style'] == 'plain' and (t.get('historic') or t.get('building') in ('church', 'castle', 'chapel', 'cathedral')):
                b['style'] = 'oldstone'
        c = o['poly'].centroid
        notable.append({'name': name, 'osm': o['id'], 'x': round(c.x, 1), 'z': round(c.y, 1), 'ids': matched,
                        'landmark': is_star})
    log('notable', len(notable), 'stone', sum(b['style'] == 'stone' for b in all_b))

    # ---- fill: OSM buildings missing from the 2020 swisstopo data (mostly built since), extruded
    filled = fill_from_osm(osm_b, all_b, terrain)
    all_b.extend(filled)
    log('osm fill buildings', len(filled), 'area', round(sum(b['fp'].area for b in filled)))
    for f in sorted(filled, key=lambda b: -b['fp'].area)[:25]:
        c = f['fp'].centroid
        log('   fill', f['osm'], f['kind'], f['name'], round(f['fp'].area), round(c.x), round(c.y))

    # ---- per building processing
    chunks = defaultdict(lambda: {'T': [], 'C': [], 'U': []})
    rings_out = []
    stats = defaultdict(int)
    floating = []
    wall_rgb_cache = {}
    passage_polys, pass_ids, pass_kinds = [], [], []
    for p_ in osm_pass:
        c_ = passage_corridor(p_)
        if c_ is not None and not c_.is_empty:
            passage_polys.append(c_)
            pass_ids.append(p_['id'])
            pass_kinds.append(p_['kind'])
    pass_tree = shapely.STRtree(passage_polys) if passage_polys else None
    passage_hits = []

    for bi, b in enumerate(all_b):
        fp = b['fp']
        gmin = terrain.min_under(fp)
        seed = h32(b['uuid'])
        s6 = seed & 63
        tri_list, col_list, u_list = [], [], []
        # colours
        if b['style'] == 'stone':
            wall_base = [hex_rgb(h) for h in STONE]
        elif b['style'] == 'oldstone':
            wall_base = [hex_rgb(h) for h in OLD_STONE]
        else:
            wall_base = [jitter(hex_rgb(WALL_PALETTE[seed % len(WALL_PALETTE)]), seed >> 8)]
        wall_kind_win = K_STONE if b['style'] in ('stone', 'oldstone') else K_WALL_WIN
        wall_kind_plain = K_STONE if b['style'] in ('stone', 'oldstone') else K_WALL
        bheight_top = gmin

        # building passages (OSM tunnel=building_passage / covered=yes) through this footprint
        cuts, cut_ids = [], set()
        if pass_tree is not None and b['walls'] is not None and b['kind'] not in NO_COLLIDER_KINDS:
            allroof = np.concatenate([rT for (_, rT, _) in b['roofs']]) if b['roofs'] else np.zeros((0, 3, 3))
            rc = allroof.mean(axis=1) if len(allroof) else np.zeros((0, 3))
            for h in pass_tree.query(fp, predicate='intersects'):
                cp = passage_polys[int(h)]
                inter = fp.intersection(cp)
                if inter.area < 0.5:
                    continue
                # lowest roof over the corridor (not the lowest roof of the whole building)
                over = shapely.contains_xy(inter.buffer(1.0), rc[:, 0], rc[:, 2]) if len(rc) else np.zeros(0, bool)
                roof_min = float(allroof[over][:, :, 1].min()) if over.any() else 1e9
                pts = shapely.get_coordinates(shapely.segmentize(inter.boundary, 1.0))
                gmax = float(terrain.height(pts[:, 0], pts[:, 1]).max())
                top = min(gmax + 3.6, roof_min - 0.3)
                if top > gmax + 2.2:
                    cuts.append((cp, top))
                    cut_ids.add(int(h))
        b['cuts'] = cuts

        # walls
        if b['walls'] is not None:
            T = b['walls'].copy()
            # foot vertices: match floor vertices (same position) and near the terrain
            V = T.reshape(-1, 3)
            ter = terrain.height(V[:, 0], V[:, 2])
            if b['floor'] is not None:
                fv = b['floor'].reshape(-1, 3)
                keys = set(map(tuple, np.round(fv * 20).astype(np.int64)))
                isfloor = np.array([tuple(k) in keys for k in np.round(V * 20).astype(np.int64)])
            else:
                isfloor = V[:, 1] <= V[:, 1].min() + 0.05
            foot = isfloor & (V[:, 1] < ter + FOOT_CLEAR)
            high_foot = isfloor & ~foot
            if high_foot.any():
                stats['high_foot_vertices'] += int(high_foot.sum())
            newy = min(gmin - BURY, float(V[foot, 1].min()) if foot.any() else gmin - BURY)
            V[foot, 1] = np.minimum(V[foot, 1], newy)
            T = V.reshape(-1, 3, 3)
            if cuts:
                n0 = len(T)
                T = cut_walls(T, cuts)
                stats['passage_wall_tris_changed'] += abs(len(T) - n0)
                shell = passage_shell(fp, cuts, newy)
                if len(shell):
                    tri_list.append(shell)
                    u_list.append(np.zeros((len(shell), 3)))
                    sc = np.repeat((wall_base[0] * 0.62)[None, :], len(shell), axis=0)
                    col_list.append(np.column_stack([sc, np.full(len(shell), wall_kind_plain << 6 | s6)]))
                    stats['passages_rendered'] += len(cuts)
            n, area = tri_normals(T)
            ok = area > 1e-4
            T, n, area = T[ok], n[ok], area[ok]
            # window flag per wall plane (grouped by normal + offset)
            inv = planar_groups(T, n)
            plane_area = np.bincount(inv.ravel(), weights=area)
            tri_h = T[:, :, 1].max(axis=1) - T[:, :, 1].min(axis=1)
            plane_h = np.zeros(len(plane_area))
            np.maximum.at(plane_h, inv.ravel(), tri_h)
            vertical = np.abs(n[:, 1]) < 0.3
            win = vertical & (plane_area[inv.ravel()] >= 14) & (plane_h[inv.ravel()] >= 3.5)
            kinds = np.where(win, wall_kind_win, wall_kind_plain)
            if len(wall_base) > 1:
                pid = inv.ravel()
                cols = np.array([wall_base[(h32(f'{seed}:{p}') % len(wall_base))] for p in range(len(plane_area))])[pid]
                cols = cols * (0.96 + 0.08 * ((pid * 2654435761 % 97) / 97.0))[:, None]
            else:
                cols = np.repeat(wall_base[0][None, :], len(T), axis=0)
            # underside faces (overhangs, passage ceilings) slightly darker
            cols = np.where((n[:, 1] < -0.5)[:, None], cols * 0.8, cols)
            # wall coordinate u (metres along the wall plane, from the plane's first vertex) for the
            # window shader: exact and continuous per facade, stored in the spare 4th position component
            pid = inv.ravel()
            nsum = np.zeros((len(plane_area), 2))
            np.add.at(nsum, pid, n[:, [0, 2]] * area[:, None])
            nl = np.linalg.norm(nsum, axis=1)
            tan = np.column_stack([-nsum[:, 1], nsum[:, 0]]) / np.maximum(nl, 1e-9)[:, None]
            ur = T[:, :, 0] * tan[pid, 0][:, None] + T[:, :, 2] * tan[pid, 1][:, None]
            u0 = np.full(len(plane_area), np.inf)
            np.minimum.at(u0, pid, ur.min(axis=1))
            U = np.clip(ur - u0[pid][:, None], 0, 650)
            U[~vertical] = 0
            tri_list.append(T)
            u_list.append(U)
            col_list.append(np.column_stack([np.clip(cols, 0, 255), (kinds << 6 | s6)]))
            bheight_top = max(bheight_top, float(T[:, :, 1].max()))
            stats['wall_tris'] += len(T)

        # elevated floor parts: render (visible from below) + open for colliders
        elevated = None
        if b['floor'] is not None:
            F = b['floor']
            Fv = F.reshape(-1, 3)
            clear = (Fv[:, 1] - terrain.height(Fv[:, 0], Fv[:, 2])).reshape(-1, 3)
            cen = F.mean(axis=1)
            cclear = cen[:, 1] - terrain.height(cen[:, 0], cen[:, 2])
            el = (clear.min(axis=1) >= PASSAGE_CLEAR - 0.6) & (cclear >= PASSAGE_CLEAR)
            if el.any():
                E = F[el]
                tri_list.append(E)
                u_list.append(np.zeros((len(E), 3)))
                cols = np.repeat((wall_base[0] * 0.72)[None, :], len(E), axis=0)
                col_list.append(np.column_stack([cols, np.full(len(E), wall_kind_plain << 6 | s6)]))
                ep = poly2d(E)
                if ep is not None and not ep.is_empty:
                    ep = ep.buffer(-0.8).buffer(0.8)
                    if not ep.is_empty and ep.area >= 6:
                        elevated = ep
                        stats['elevated_floor_area'] += ep.area
                        stats['buildings_with_elevated_floor'] += 1

        # roofs
        roof_top = gmin
        for (ru, T, rp) in b['roofs']:
            n, area = tri_normals(T)
            ok = area > 1e-4
            T, n, area = T[ok], n[ok], area[ok]
            if not len(T):
                continue
            flat = float(np.sum(np.abs(n[:, 1]) * area) / max(area.sum(), 1e-6))
            if b['style'] == 'stone':
                samp = aerial.sample(rp)
                rc = tasteful_roof(samp, flat, seed)
            else:
                rc = tasteful_roof(aerial.sample(rp), flat, seed)
            vertical = np.abs(n[:, 1]) < 0.2
            cols = np.where(vertical[:, None], wall_base[0][None, :], rc[None, :])
            kinds = np.where(vertical, wall_kind_plain, K_ROOF)
            # subtle per-slope variation
            slope_id = np.round(np.arctan2(n[:, 0], n[:, 2]) * 4).astype(np.int64)
            cols = cols * (0.97 + 0.06 * (((slope_id * 7919 + seed) % 13) / 13.0))[:, None]
            tri_list.append(T)
            u_list.append(np.zeros((len(T), 3)))
            col_list.append(np.column_stack([np.clip(cols, 0, 255), (kinds << 6 | s6)]))
            roof_top = max(roof_top, float(T[:, :, 1].max()))
            stats['roof_tris'] += len(T)

        if not tri_list:
            continue
        T = np.concatenate(tri_list)
        C = np.concatenate(col_list)
        flip = orient_outward(T, C, fp)
        T[flip] = T[flip][:, [0, 2, 1]]
        stats['flipped_tris'] += int(flip.sum())
        Uc = np.concatenate(u_list)
        Uc[flip] = Uc[flip][:, [0, 2, 1]]
        top = max(roof_top, bheight_top)
        c = fp.centroid
        ck = chunk_of(c.x, c.y)
        chunks[ck]['T'].append(T)
        chunks[ck]['C'].append(C)
        chunks[ck]['U'].append(Uc)
        b['top'] = top
        b['gmin'] = gmin
        b['chunk'] = ck

        # floating check (after burying): lowest wall vertex vs terrain at the footprint
        if b['walls'] is not None:
            lowest = float(T[:, :, 1].min())
            if lowest > gmin + 0.5:
                floating.append((b['uuid'], round(c.x), round(c.y), round(lowest - gmin, 1)))

        # collider footprint
        if b['walls'] is None or b['kind'] in NO_COLLIDER_KINDS:
            continue
        g = fp.simplify(0.1, preserve_topology=True)
        if elevated is not None:
            g = g.difference(elevated)
        if pass_tree is not None:
            for h in pass_tree.query(g, predicate='intersects'):
                cut = passage_polys[int(h)]
                before = g.area
                inter = g.intersection(cut)
                g = g.difference(cut)
                if before - g.area > 0.5:
                    ic = inter.centroid
                    opening = int(h) in cut_ids or bool(elevated is not None and elevated.buffer(0.5).intersection(inter).area > 0.3 * inter.area)
                    passage_hits.append({'building': bi, 'osm': f"way/{pass_ids[int(h)]}", 'kind': pass_kinds[int(h)],
                                         'x': round(ic.x, 1), 'z': round(ic.y, 1), 'area': round(before - g.area, 1),
                                         'opening3d': opening})
        for p in polys_of(g):
            if p.area < 2.0:
                continue
            for q0 in split_holes(p):
                q0 = q0.simplify(0.05, preserve_topology=True)
                parts = [q0] if q0.is_valid else [Polygon(x.exterior) for x in polys_of(shapely.make_valid(q0))]
                for q in parts:
                    if not isinstance(q, Polygon) or q.area < 1.0 or not q.is_valid:
                        continue
                    ring = np.asarray(q.exterior.coords)[:-1]
                    if len(ring) < 3:
                        continue
                    rings_out.append((bi, gmin - 2.0, top, ring))
        stats['buildings_with_collider'] += 1

    log('chunks', len(chunks), 'rings', len(rings_out), dict(stats))
    log('floating buildings (lowest wall above ground min + 0.5 m):', len(floating), floating[:10])

    # ---- write raw chunk meshes for encode.mjs (welded, f32 positions, u8 colours, u32 indices)
    index = []
    raw_path = os.path.join(OUT_RAW, 'chunks.bin')
    total_tris = 0
    with open(raw_path, 'wb') as f:
        off = 0
        for (cx, cz) in sorted(chunks, key=lambda k: (k[1], k[0])):
            T = np.concatenate(chunks[(cx, cz)]['T'])
            C = np.concatenate(chunks[(cx, cz)]['C'])
            Uu = np.concatenate(chunks[(cx, cz)]['U']).reshape(-1, 1)
            V = T.reshape(-1, 3)
            Cv = np.repeat(np.clip(np.round(C), 0, 255).astype(np.uint8), 3, axis=0)
            q = np.round(V * 100).astype(np.int64)
            key = np.column_stack([q, np.round(Uu * 100).astype(np.int64), Cv.astype(np.int64)])
            uniq, inv = np.unique(key, axis=0, return_inverse=True)
            inv = inv.ravel().astype(np.uint32)
            pos = (uniq[:, :4] / 100.0).astype(np.float32)   # x, y, z, u
            col = uniq[:, 4:].astype(np.uint8)
            idx = inv.reshape(-1, 3)
            good = (idx[:, 0] != idx[:, 1]) & (idx[:, 1] != idx[:, 2]) & (idx[:, 0] != idx[:, 2])
            idx = idx[good].ravel()
            blobs = [pos.tobytes(), col.tobytes(), idx.astype(np.uint32).tobytes()]
            entry = {'cx': cx, 'cz': cz, 'verts': len(pos), 'tris': len(idx) // 3,
                     'pos': [off, len(blobs[0])], 'col': [off + len(blobs[0]), len(blobs[1])],
                     'idx': [off + len(blobs[0]) + len(blobs[1]), len(blobs[2])]}
            for bl in blobs:
                f.write(bl)
                off += len(bl)
            index.append(entry)
            total_tris += entry['tris']
    json.dump({'chunks': index}, open(os.path.join(OUT_RAW, 'chunks.json'), 'w'))
    log('raw chunks written', len(index), 'tris', total_tris)

    # ---- footprints.bin.gz : 'CMF1' u32 count, then per ring: u32 id, f32 yMin, f32 yMax, u32 n, n*(f32 x, f32 z)
    buf = bytearray(b'CMF1')
    buf += struct.pack('<I', len(rings_out))
    for (bi, ymin, ymax, ring) in rings_out:
        buf += struct.pack('<IffI', bi, ymin, ymax, len(ring))
        buf += np.asarray(ring, dtype='<f4').tobytes()
    with gzip.open(os.path.join(OUT, 'footprints.bin.gz'), 'wb', compresslevel=9) as f:
        f.write(bytes(buf))

    # ---- meta.json (geometry sizes are filled in by encode.mjs)
    stars = {}
    for n_ in notable:
        if n_['landmark']:
            stars.setdefault(n_['name'], n_)
    meta = {
        'version': 1,
        'source': 'swisstopo swissBUILDINGS3D 3.0 (2020, LOD2) + SWISSIMAGE 2 m roof colours; names (c) OpenStreetMap contributors',
        'buildings': len(buildings), 'canopies': len(canopies),
        'colliderRings': len(rings_out),
        'triangles': total_tris,
        'stats': {k: (round(v, 1) if isinstance(v, float) else v) for k, v in stats.items()},
        'floating': len(floating),
        'osmFilled': len(filled),
        'passagesCut': len(passage_hits),
        'passagesWith3dOpening': sum(1 for p_ in passage_hits if p_['opening3d']),
        'passages': passage_hits,
        'osmPassageWays': len(osm_pass),
        'landmarks': [{'name': s['name'], 'x': s['x'], 'z': s['z'], 'ids': s['ids'],
                       'top': round(max(all_b[i].get('top', 0) for i in s['ids']), 1)} for s in stars.values()],
        'notable': [{'name': n_['name'], 'x': n_['x'], 'z': n_['z'], 'ids': n_['ids'],
                     'top': round(max(all_b[i].get('top', 0) for i in n_['ids']), 1)} for n_ in notable],
    }
    json.dump(meta, open(os.path.join(OUT_RAW, 'meta.partial.json'), 'w'), ensure_ascii=False, indent=1)
    # debug dump of footprints for reports
    log('done in', round(time.time() - t0, 1), 's')


if __name__ == '__main__':
    main()
