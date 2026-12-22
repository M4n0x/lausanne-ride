#!/usr/bin/env python3
"""Lawns inside paved areas (Wave 6): where the orthophoto shows mown grass at ground level, the roads
layer must not pave over it (Place de la Navigation, Ouchy, Riponne, ...).

SWISSIMAGE 0.25 m (resampled to 0.5 m) greenness x low object height (swissSURFACE3D - swissALTI3D),
restricted to the current paved areas (public/data/roads/areas.bin.gz) -> polygons, cached in
data-raw/roads-real/lawns.json ([[x, z, x, z, ...] exterior rings, local frame]).
build_roads.py subtracts them from the paved squares before triangulating (build_areas).
The same greenness rules as pipeline/grass/build_mask.py, so the grass layer grows there afterwards.

    .venv/bin/python pipeline/roads/lawns.py && .venv/bin/python pipeline/roads/build_roads.py --areas-only
"""
import gzip, json, pathlib, struct, sys
import numpy as np, tifffile
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
import shapely
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'data-raw/roads-real/lawns.json'
RES, W, H = 0.5, 5000, 6000          # 0.5 m grid over x -1250..1250, z -1500..1500 (row 0 = north)
E0, N0 = 2537000, 1153250            # its north-west corner (LV95)
MIN_AREA = 12.0                      # m²: smaller green specks are planters / moss / tree shadows


def mosaic(pattern, res):
    out = np.full((int(3000 / res), int(2500 / res)), np.nan, np.float32)
    for e in (2537, 2538, 2539):
        for n in (1150, 1151, 1152, 1153):
            p = ROOT / pattern.format(e=e, n=n)
            if not p.exists():
                continue
            a = tifffile.imread(p).astype(np.float32)
            a[a < -1000] = np.nan
            col, row = int((e * 1000 - E0) / res), int((N0 - (n + 1) * 1000) / res)
            r0, c0 = max(row, 0), max(col, 0)
            r1, c1 = min(row + a.shape[0], out.shape[0]), min(col + a.shape[1], out.shape[1])
            if r1 > r0 and c1 > c0:
                out[r0:r1, c0:c1] = a[r0 - row:r1 - row, c0 - col:c1 - col]
    return out


def ortho():
    d = ROOT / 'data-raw/swissimage/27'
    m = json.loads((d / 'matrix.json').read_text())
    span, t = m['res'] * m['tile'], m['tile']
    big = Image.new('RGB', ((m['c1'] - m['c0'] + 1) * t, (m['r1'] - m['r0'] + 1) * t))
    for c in range(m['c0'], m['c1'] + 1):
        for r in range(m['r0'], m['r1'] + 1):
            p = d / str(c) / f'{r}.jpeg'
            if p.exists():
                big.paste(Image.open(p), ((c - m['c0']) * t, (r - m['r0']) * t))
    left = (E0 - (m['e0'] + m['c0'] * span)) / m['res']
    top = ((m['n0'] - m['r0'] * span) - N0) / m['res']
    return np.asarray(big.transform((W, H), Image.AFFINE, (RES / m['res'], 0, left, 0, RES / m['res'], top),
                                    Image.BILINEAR)).astype(np.float32)


def px(x, z):
    return ((x + 1250) / RES, (z + 1500) / RES)


def paved_mask():
    buf = (ROOT / 'public/data/roads/areas.bin.gz').read_bytes()
    try:
        buf = gzip.decompress(buf)
    except OSError:
        pass
    img = Image.new('L', (W, H), 0)
    dr = ImageDraw.Draw(img)
    groups = struct.unpack_from('<i', buf, 0)[0]
    heads = [struct.unpack_from('<3i', buf, 4 + g * 12) for g in range(groups)]
    off = 4 + groups * 12
    for _, nv, nt in heads:
        xz = np.frombuffer(buf, '<i2', nv * 2, off).reshape(-1, 2) / 20.0
        off += nv * 4
        off += (-off) % 4
        idx = np.frombuffer(buf, '<u4', nt * 3, off).reshape(-1, 3)
        off += nt * 12
        for tri in idx:
            dr.polygon([px(*xz[k]) for k in tri], fill=1)
    return np.asarray(img, bool)


def vectorise(mask):
    """Boolean 0.5 m grid -> shapely polygons (row runs merged, then smoothed)."""
    lab, n = ndi.label(mask)
    polys = []
    for sl_i, sl in enumerate(ndi.find_objects(lab)):
        sub = lab[sl] == sl_i + 1
        if sub.sum() * RES * RES < MIN_AREA:
            continue
        boxes = []
        for r in range(sub.shape[0]):
            row = sub[r]
            d = np.diff(np.concatenate([[0], row.astype(np.int8), [0]]))
            for a, b in zip(np.where(d == 1)[0], np.where(d == -1)[0]):
                x0 = -1250 + (sl[1].start + a) * RES; x1 = -1250 + (sl[1].start + b) * RES
                z0 = -1500 + (sl[0].start + r) * RES; z1 = z0 + RES
                boxes.append(box(x0, z0, x1, z1))
        g = unary_union(boxes).buffer(0.4).buffer(-0.4).simplify(0.3)
        for p in getattr(g, 'geoms', [g]):
            if p.geom_type == 'Polygon' and p.area >= MIN_AREA:
                polys.append(Polygon(p.exterior))
    return polys


def main():
    print('paved areas...')
    paved = paved_mask()
    if OUT.exists():  # areas.bin.gz already has the previous cut: keep those holes as candidates (idempotent)
        img = Image.fromarray(paved.astype(np.uint8))
        dr = ImageDraw.Draw(img)
        for ring in json.loads(OUT.read_text())['lawns']:
            dr.polygon([px(ring[i], ring[i + 1]) for i in range(0, len(ring), 2)], fill=1)
        paved = np.asarray(img, bool)
    print('ortho...')
    rgb = ortho()
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    print('dsm/dtm...')
    dsm = mosaic('data-raw/trees/dsm/swisssurface3d-raster_2025_{e}-{n}_0.5_2056_5728.tif', 0.5)
    dtm2 = mosaic('data-raw/swissalti3d/alti_2_{e}_{n}.tif', 2.0)
    dtm = ndi.zoom(np.nan_to_num(dtm2, nan=372.13), 4, order=1)
    chm = np.nan_to_num(dsm - dtm, nan=0.0)
    s = r + g + b + 1
    exg = ndi.uniform_filter((2 * g - r - b) / s, 3)
    mx = np.maximum(np.maximum(r, g), b); mn = np.minimum(np.minimum(r, g), b)
    sat = (mx - mn) / np.maximum(mx, 1)
    lum = 0.3 * r + 0.6 * g + 0.1 * b
    # stricter than the grass mask: only clearly green, saturated, ground-level, smooth surfaces
    veg = (exg > 0.05) & (sat > 0.14) & (lum < 225)
    dsm_f = np.nan_to_num(dsm, nan=372.13)
    rough = np.sqrt(np.maximum(ndi.uniform_filter(dsm_f ** 2, 5) - ndi.uniform_filter(dsm_f, 5) ** 2, 0))
    low = (chm < 0.6) & (rough < 0.15)
    lawn = veg & low & paved
    lawn = ndi.binary_opening(lawn, iterations=2)       # no single pixels / thin tree shadows
    lawn = ndi.binary_closing(lawn, iterations=2)
    print('vectorise...')
    polys = vectorise(lawn & paved)
    area = sum(p.area for p in polys)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({'source': 'SWISSIMAGE, swissSURFACE3D, swissALTI3D (c) swisstopo',
                               'lawns': [[round(v, 2) for xy in p.exterior.coords for v in xy] for p in polys]}))
    big = sorted(polys, key=lambda p: -p.area)[:12]
    print(f'{len(polys)} lawns, {area:.0f} m² of paving removed; largest:',
          [(round(p.centroid.x), round(p.centroid.y), round(p.area)) for p in big])


if __name__ == '__main__':
    main()
