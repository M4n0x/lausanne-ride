#!/usr/bin/env python3
"""Canopy height (swissSURFACE3D - swissALTI3D) -> individual trees -> data-raw/trees/lidar.json.
Vegetation is confirmed against SWISSIMAGE; building footprints and bridges are masked out."""
import gzip, json, pathlib, struct
import numpy as np, tifffile
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.spatial import cKDTree
from pyproj import Transformer

ROOT = pathlib.Path(__file__).resolve().parents[2]
RES, W, H = 0.5, 5000, 6000               # 0.5 m grid over x -1250..1250, z -1500..1500
E0, N0 = 2537000, 1153250                 # north-west corner

def mosaic(pattern, res):
    out = np.full((int(3000 / res), int(2500 / res)), np.nan, np.float32)
    for e in (2537, 2538, 2539):
        for n in (1150, 1151, 1152, 1153):
            a = tifffile.imread(ROOT / pattern.format(e=e, n=n)).astype(np.float32)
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
                                    Image.BILINEAR))

def mask_polys(grow=2):
    img = Image.new('1', (W, H), 0)
    d = ImageDraw.Draw(img)
    px = lambda x, z: ((x + 1250) / RES, (z + 1500) / RES)
    buf = gzip.decompress((ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes())
    o = 8
    for _ in range(struct.unpack_from('<I', buf, 4)[0]):
        n = struct.unpack_from('<I', buf, o + 12)[0]
        ring = np.frombuffer(buf, '<f4', 2 * n, o + 16).reshape(-1, 2)
        d.polygon([px(x, z) for x, z in ring], fill=1)
        o += 16 + 8 * n
    for w in json.loads((ROOT / 'public/data/roads/roads.json').read_text())['ways']:
        if w.get('bridge'):
            p = w['pts']
            d.line([px(p[i], p[i + 1]) for i in range(0, len(p), 2)], fill=1, width=int((w['width'] + 2) / RES))
    # hero and green roofs are missing from the game footprints: also mask every Overture/OSM building
    tr = Transformer.from_crs(4326, 2056, always_xy=True)
    def ring_px(r):
        e, n = tr.transform([p[0] for p in r], [p[1] for p in r])
        return [px(a - 2538250, 1151750 - b) for a, b in zip(e, n)]
    for f in json.loads((ROOT / 'data-raw/overture/building.geojson').read_text())['features']:
        g = f['geometry']
        for poly in ([g['coordinates']] if g['type'] == 'Polygon' else g['coordinates'] if g['type'] == 'MultiPolygon' else []):
            own = Image.new('1', (W, H), 0) if len(poly) > 1 else None   # courtyards keep their trees
            if own is None:
                d.polygon(ring_px(poly[0]), fill=1)
                continue
            pts = [ring_px(r) for r in poly]
            x0, y0 = (int(min(v[k] for v in pts[0])) for k in (0, 1))
            x1, y1 = (int(max(v[k] for v in pts[0])) + 2 for k in (0, 1))
            sm = Image.new('1', (x1 - x0, y1 - y0), 0)
            sd = ImageDraw.Draw(sm)
            for i, r in enumerate(pts):
                sd.polygon([(a - x0, b - y0) for a, b in r], fill=0 if i else 1)
            img.paste(1, (x0, y0), sm)
    return ndi.binary_dilation(np.asarray(img, bool), iterations=grow)   # 1 m: eaves, gutters

def split_stands(seg, n, chm):
    """Clipped plane alleys and closed stands show few tops in the LiDAR: cut large flat segments
    into evenly spaced crowns (k-means on their pixels)."""
    rng = np.random.default_rng(7)
    for i, sl in enumerate(ndi.find_objects(seg), start=1):
        if sl is None:
            continue
        m = seg[sl] == i
        area = m.sum() * RES * RES
        h = chm[sl][m]
        if area < 75 or (area < 170 and 1 - h.mean() / max(h.max(), 1) > 0.3):
            continue
        pts = np.argwhere(m).astype(np.float32)
        # typical crown: about 6 m across for a 10 m tree, wider for tall ones
        k = max(2, int(round(area / (20 + 2.0 * min(float(np.median(h)), 22)))))
        c = pts[rng.choice(len(pts), k, replace=False)]
        for _ in range(10):
            lab = cKDTree(c).query(pts)[1]
            cnt = np.bincount(lab, minlength=k)
            keep = cnt > 0
            c[keep] = np.stack([np.bincount(lab, pts[:, a], k)[keep] / cnt[keep] for a in (0, 1)], 1)
        sub = seg[sl]
        ij = pts.astype(int)
        sub[ij[:, 0], ij[:, 1]] = np.where(lab == 0, i, n + lab)
        n += k - 1
    return seg, n

def main():
    dsm = mosaic('data-raw/trees/dsm/swisssurface3d-raster_2025_{e}-{n}_0.5_2056_5728.tif', 0.5)
    dtm2 = mosaic('data-raw/swissalti3d/alti_2_{e}_{n}.tif', 2.0)
    dtm = ndi.zoom(np.nan_to_num(dtm2, nan=372.13), 4, order=1)
    chm = np.nan_to_num(dsm - dtm, nan=0.0)
    rgb = ortho().astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    exg = (2 * g - r - b) / (r + g + b + 1)
    # leaves: greener than grey; sunlit and shaded crowns both qualify
    green = ndi.uniform_filter((exg > 0.035).astype(np.float32), 5) > 0.4
    canopy = (chm > 2.5) & (chm < 45) & green & ~mask_polys()
    canopy = ndi.binary_opening(canopy, structure=np.ones((3, 3)))
    canopy = ndi.binary_closing(canopy, iterations=2) & (chm > 2.0)
    smooth = ndi.gaussian_filter(np.where(canopy, chm, 0), 1.4)
    # crown tops: maxima in a window that grows with height (taller trees have wider crowns)
    peaks = np.zeros_like(canopy)
    for lo, hi, size in ((2.5, 9, 7), (9, 16, 9), (16, 24, 11), (24, 60, 13)):
        yy, xx = np.ogrid[-(size // 2):size // 2 + 1, -(size // 2):size // 2 + 1]
        disk = xx * xx + yy * yy <= (size / 2) ** 2
        peaks |= (smooth >= ndi.maximum_filter(smooth, footprint=disk)) & (smooth >= lo) & (smooth < hi)
    peaks &= canopy
    markers, n = ndi.label(peaks, structure=np.ones((3, 3)))
    print('peaks', n, 'canopy ha', canopy.sum() * RES * RES / 1e4)
    inv = (255 - np.clip(smooth * 6, 0, 254)).astype(np.uint8)
    markers = markers.astype(np.int32)
    markers[~canopy] = -1
    seg = ndi.watershed_ift(inv, markers, structure=np.ones((3, 3)))
    seg[seg < 0] = 0
    seg, n = split_stands(seg, n, chm)
    ids = np.arange(1, n + 1)
    canopy = seg > 0
    area = ndi.sum_labels(canopy, seg, ids) * RES * RES
    top = ndi.maximum(chm, seg, ids)
    mean = ndi.mean(chm, seg, ids)
    cz, cx = np.array(ndi.center_of_mass(canopy, seg, ids)).T
    col = np.stack([ndi.mean(c, seg, ids) for c in (r, g, b)], 1)
    pos = ndi.maximum_position(smooth, seg, ids)
    trees = []
    for i in range(n):
        if area[i] < 5 or not np.isfinite(cx[i]):
            continue
        pz, px = pos[i]
        # trunk under the crown: between the apex and the crown's centre
        x, z = (cx[i] * 0.6 + px * 0.4) * RES - 1250, (cz[i] * 0.6 + pz * 0.4) * RES - 1500
        radius = float(np.sqrt(area[i] / np.pi))
        lum = float(col[i] @ [0.3, 0.6, 0.1])
        peaked = float(1 - mean[i] / max(top[i], 1))
        trees.append([round(float(x), 1), round(float(z), 1), round(float(top[i]), 1), round(radius, 1),
                      round(peaked, 3), round(lum, 1)] + [int(v) for v in col[i]])
    (ROOT / 'data-raw/trees/lidar.json').write_text(json.dumps(trees, separators=(',', ':')))
    print('trees', len(trees))
    # debug overlay (Montbenon + Ouchy)
    for name, (x, z) in {'ouchy': (-450, 850), 'cathedral': (150, -900), 'montbenon': (-500, -650)}.items():
        i0, j0 = int((x - 150 + 1250) / RES), int((z - 150 + 1500) / RES)
        im = Image.fromarray(rgb[j0:j0 + 600, i0:i0 + 600].astype(np.uint8)).resize((1200, 1200))
        d = ImageDraw.Draw(im)
        for t in trees:
            u, v = ((t[0] + 1250) / RES - i0) * 2, ((t[1] + 1500) / RES - j0) * 2
            if 0 <= u < 1200 and 0 <= v < 1200:
                rr = t[3] / RES * 2
                d.ellipse([u - rr, v - rr, u + rr, v + rr], outline=(255, 230, 0))
                d.point((u, v), fill=(255, 0, 0))
        im.save(ROOT / f'reports/trees/lidar_{name}.png')

if __name__ == '__main__':
    main()
