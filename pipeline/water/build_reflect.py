"""Reflection proxy for the lake's planar reflection: the core terrain + building blocks in ONE mesh.

The real terrain (120 chunks) and buildings (150 meshes) are far too many draw calls for a second pass,
and the reflection is blurred by waves anyway. This bakes a coarse stand-in:
  - terrain: 12 m grid over the core, heights clamped to >= lake level (nothing under the water),
    colours from the SWISSIMAGE overview (public/data/imagery/overview.webp)
  - buildings: footprints (public/data/buildings/footprints.bin.gz) simplified to ~1 m, walls in
    plaster tones, flat roofs coloured from the orthophoto at the footprint

Output public/data/water/reflect.bin.gz (little endian):
  header  'CMR1', u32 gridCols, u32 gridRows, f32 x0, f32 z0, f32 res, u32 nBuildings
  grid    u16 heights[rows*cols] (h = 300 + v*0.01), u8 rgb[rows*cols*3]  (sRGB)
  per building: u16 n, u16 base, u16 top (300 + v*0.01), u8 wall rgb, u8 roof rgb, i16 x,z * n (0.05 m)
  (walls + earcut roofs are built at runtime, src/world/water/reflection.js)
Run: .venv/bin/python -I pipeline/water/build_reflect.py
"""
import gzip, json, os, struct
import numpy as np
from PIL import Image
from scipy import ndimage
from shapely.geometry import Polygon

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public/data/water')
RES = 12.0


def srgb_to_lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def lin_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055) * 255.0


def main():
    tm = json.load(open(os.path.join(ROOT, 'public/data/terrain/meta.json')))
    lake = tm['lakeLevel']
    h = (tm['offset'] + np.fromfile(os.path.join(ROOT, 'public/data/terrain/height.bin'), '<u2') * tm['scale']).reshape(tm['rows'], tm['cols'])
    ov = json.load(open(os.path.join(ROOT, 'public/data/imagery/overview.json')))
    img = np.asarray(Image.open(os.path.join(ROOT, 'public/data/imagery/overview.webp')).convert('RGB'), np.float32)
    lin = srgb_to_lin(img)
    r = ov['rect']
    mpp = (r['x1'] - r['x0']) / ov['width']
    blur = ndimage.uniform_filter(lin, (int(RES / mpp), int(RES / mpp), 1))

    def colour(x, z):
        c = (np.asarray(x) - r['x0']) / mpp - 0.5
        rr = (np.asarray(z) - r['z0']) / mpp - 0.5
        return np.stack([ndimage.map_coordinates(blur[..., k], [rr, c], order=1, mode='nearest') for k in range(3)], -1)

    # ---- terrain grid
    x0, z0 = tm['x0'], tm['z0']
    xs = np.arange(x0, x0 + (tm['cols'] - 1) * tm['res'] + 1e-3, RES)
    zs = np.arange(z0, z0 + (tm['rows'] - 1) * tm['res'] + 1e-3, RES)
    X, Z = np.meshgrid(xs, zs)
    H = ndimage.map_coordinates(h, [(Z - z0) / tm['res'], (X - x0) / tm['res']], order=1)
    H = np.maximum(H, lake + 0.05)
    C = colour(X, Z)
    gh = np.round((H - 300) / 0.01).astype('<u2')
    gc = lin_to_srgb(C).round().astype(np.uint8)

    # ---- buildings
    b = gzip.decompress(open(os.path.join(ROOT, 'public/data/buildings/footprints.bin.gz'), 'rb').read())
    n = struct.unpack_from('<I', b, 4)[0]
    o = 8
    recs, nb, nv = [], 0, 0
    rng = np.random.default_rng(7)
    plaster = np.array([[0.62, 0.58, 0.50], [0.55, 0.52, 0.46], [0.66, 0.60, 0.48], [0.50, 0.48, 0.44]])
    for _ in range(n):
        _id, y0, y1, m = struct.unpack_from('<IffI', b, o)
        ring = np.frombuffer(b, '<f4', 2 * m, o + 16).reshape(-1, 2)
        o += 16 + 8 * m
        if y1 - y0 < 2.5 or len(ring) < 3:
            continue
        try:
            p = Polygon(ring).buffer(0).simplify(1.0)
        except Exception:
            continue
        if p.is_empty or p.area < 15:
            continue
        if p.geom_type != 'Polygon':
            p = max(p.geoms, key=lambda g: g.area)
        pts = np.array(p.exterior.coords)[:-1]
        if len(pts) < 3:
            continue
        # ground under the building (lowest terrain around it), so walls reach the ground
        base = max(lake, float(np.min(ndimage.map_coordinates(h, [(pts[:, 1] - z0) / tm['res'], (pts[:, 0] - x0) / tm['res']], order=1))) - 0.5)
        top = max(y1, base + 3)
        wall = plaster[rng.integers(len(plaster))] * (0.9 + 0.2 * rng.random())
        cx, cz = p.centroid.x, p.centroid.y
        roof = colour([cx], [cz])[0] * 0.9
        recs.append(struct.pack('<HHH', len(pts), int(round((base - 300) / 0.01)), int(round((top - 300) / 0.01)))
                    + bytes(lin_to_srgb(wall).round().astype(np.uint8)) + bytes(lin_to_srgb(roof).round().astype(np.uint8))
                    + np.round(pts / 0.05).astype('<i2').tobytes())
        nb += 1
        nv += len(pts)
    head = b'CMR1' + struct.pack('<IIfffI', len(xs), len(zs), float(xs[0]), float(zs[0]), RES, nb)
    body = head + gh.tobytes() + gc.tobytes() + b''.join(recs)
    gz = gzip.compress(body, 9, mtime=0)
    open(os.path.join(OUT, 'reflect.bin.gz'), 'wb').write(gz)
    print(f'grid {len(xs)}x{len(zs)}, buildings {nb} ({nv} ring verts), raw {len(body)} B, gz {len(gz)} B')


if __name__ == '__main__':
    main()
