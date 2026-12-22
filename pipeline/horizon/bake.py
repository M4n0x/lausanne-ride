"""Bake horizon rasters: ring + far height grids (for build_mesh.mjs) and the two colour textures.

    .venv/bin/python -I pipeline/horizon/bake.py

Inputs  (data-raw/horizon/, see fetch.py): alti/*.tif, image/22/*.jpeg, terrarium/11/*.png, s2/{11,12}/*.jpg
        + public/data/terrain/height.bin (core heightfield, so the ring tucks under it exactly)
Outputs data-raw/horizon/build/{ring_h,far_h}.f32 (+ grids.json)
        public/data/horizon/ring.webp (SWISSIMAGE, warped), far.webp (Sentinel-2, warped)
"""
import glob, json, math, os, sys
import numpy as np
import tifffile
from PIL import Image
from pyproj import Transformer
from scipy import ndimage

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import RING, FAR, CORE, LAKE  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'horizon')
BUILD = os.path.join(RAW, 'build')
OUT = os.path.join(ROOT, 'public', 'data', 'horizon')
OE, ON = 2538250, 1151750
LAKE_DROP = 2.5          # same render-only lake depression as the core terrain
FAR_LAKE = LAKE - 40.0   # far lake bed, deep so the water surface wins the depth test at 10+ km
TEX = 2048
# piecewise-linear texture warps (world metres -> texel), more texels near the core.
# Ring: 2.5 m/px (= source) inside +-2750 m, ~5.4 m/px in the outer band (tensor product, so the
# core's own band can't be compressed: it is shared with the strips east/west/north/south of it).
RING_TEX = 3072
RING_KX = [-5120, -2750, 2750, 5120]
RING_KZ = RING_KX
RING_KP = [0, 436, 2636, 3072]
FAR_K = [-65536, -16384, 16384, 65536]
FAR_KP = [0, 512, 1536, 2048]
TO_WGS = Transformer.from_crs(2056, 4326, always_xy=True)


def grid(spec):
    n = spec['n']
    xs = spec['x0'] + spec['res'] * np.arange(n)
    zs = spec['z0'] + spec['res'] * np.arange(n)
    return np.meshgrid(xs, zs)  # [j, i]


def core_heights():
    meta = json.load(open(os.path.join(ROOT, 'public', 'data', 'terrain', 'meta.json')))
    a = np.fromfile(os.path.join(ROOT, 'public', 'data', 'terrain', 'height.bin'), '<u2').astype(np.float32)
    return meta, (meta['offset'] + a * meta['scale']).reshape(meta['rows'], meta['cols'])


def alti_mosaic():
    files = glob.glob(os.path.join(RAW, 'alti', '*.tif'))
    es = sorted({int(os.path.basename(f).split('_')[0]) for f in files})
    ns = sorted({int(os.path.basename(f).split('_')[1][:-4]) for f in files})
    te0, tn1 = es[0], ns[-1]
    W, H = (es[-1] - te0 + 1) * 500, (tn1 - ns[0] + 1) * 500
    m = np.full((H, W), np.nan, np.float32)
    for f in files:
        e, n = map(int, os.path.basename(f)[:-4].split('_'))
        a = tifffile.imread(f).astype(np.float32)
        a[a < -1000] = np.nan
        m[(tn1 - n) * 500:(tn1 - n) * 500 + 500, (e - te0) * 500:(e - te0) * 500 + 500] = a
    nanm = np.isnan(m)
    if nanm.any():
        print('alti: filling', int(nanm.sum()), 'nodata px with lake level')
        m[nanm] = LAKE
    # pixel centre of m[r, c]: E = te0*1000 + 1 + 2c, N = (tn1+1)*1000 - 1 - 2r
    return m, te0 * 1000 + 1, (tn1 + 1) * 1000 - 1


def bake_ring():
    X, Z = grid(RING)
    m, e0, n0 = alti_mosaic()
    c = (OE + X - e0) / 2.0
    r = (n0 - (ON - Z)) / 2.0
    lakepx = (m <= LAKE + 0.05).astype(np.float32)
    raw = ndimage.map_coordinates(m, [r, c], order=1, mode='nearest')
    smooth = ndimage.map_coordinates(ndimage.uniform_filter(m, 5), [r, c], order=1, mode='nearest')
    lakef = ndimage.map_coordinates(ndimage.uniform_filter(lakepx, 5), [r, c], order=1, mode='nearest')
    # distance outside the core rect (negative inside)
    dx = np.maximum(CORE['x0'] - X, X - CORE['x1'])
    dz = np.maximum(CORE['z0'] - Z, Z - CORE['z1'])
    out = np.hypot(np.maximum(dx, 0), np.maximum(dz, 0))
    inside = np.maximum(dx, dz)  # < 0 inside
    t = np.clip((out - 60) / 90, 0, 1)
    h = raw * (1 - t) + smooth * t
    # lake bed: core's 2.5 m depression at the seam, deeper with distance (depth-buffer precision)
    lk = lakef > 0.5
    h[lk] = LAKE - LAKE_DROP - np.minimum(out[lk] * 0.004, 20.0)
    # inside the core: core display height minus a tuck that grows with depth
    meta, ch = core_heights()
    inn = inside < 0
    ci = (X[inn] - meta['x0']) / meta['res']
    cj = (Z[inn] - meta['z0']) / meta['res']
    hc = ndimage.map_coordinates(ch, [cj, ci], order=1, mode='nearest')
    hc = np.where(hc <= LAKE + 0.05, LAKE - LAKE_DROP, hc)
    depth = -inside[inn]
    h[inn] = hc - np.minimum(0.3 + 0.25 * depth, 8.0)
    print('ring h range', float(h.min()), float(h.max()))
    return h.astype(np.float32)


def merc_px(lon, lat, z):
    n = 2 ** z * 256
    return (lon + 180) / 360 * n, (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n


def mosaic_tiles(folder, z, ext, decode):
    files = glob.glob(os.path.join(folder, f'*.{ext}'))
    xs = sorted({int(os.path.basename(f).split('_')[0]) for f in files})
    ys = sorted({int(os.path.basename(f).split('_')[1].split('.')[0]) for f in files})
    x0, y0 = xs[0], ys[0]
    first = decode(files[0])
    m = np.zeros(((ys[-1] - y0 + 1) * 256, (xs[-1] - x0 + 1) * 256) + first.shape[2:], np.float32)
    for f in files:
        x, y = map(int, os.path.basename(f).split('.')[0].split('_'))
        m[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = decode(f)
    return m, x0 * 256, y0 * 256


def terrarium(f):
    a = np.asarray(Image.open(f).convert('RGB')).astype(np.float32)
    return a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768


def lonlat(X, Z):
    return TO_WGS.transform(OE + X, ON - Z)


def bake_far(ring_h):
    X, Z = grid(FAR)
    lon, lat = lonlat(X, Z)
    dem, px0, py0 = mosaic_tiles(os.path.join(RAW, 'terrarium', '11'), 11, 'png', terrarium)
    px, py = merc_px(lon, lat, 11)
    h = ndimage.map_coordinates(dem, [py - py0 - 0.5, px - px0 - 0.5], order=1, mode='nearest')
    print('far raw range', float(h.min()), float(h.max()))
    # Alps at zoom 12 (~26 m): per 64 m cell, a peak-preserving mix of the 3x3 sub-samples' mean and max
    # (plain bilinear at 52 m shaved 40-120 m off the summits)
    z12dir = os.path.join(RAW, 'terrarium', '12')
    if glob.glob(os.path.join(z12dir, '*.png')):
        dem12, qx0, qy0 = mosaic_tiles(z12dir, 12, 'png', terrarium)
        subs = []
        for oz in (-21.3, 0, 21.3):
            for ox in (-21.3, 0, 21.3):
                lo2, la2 = lonlat(X + ox, Z + oz)
                px2, py2 = merc_px(lo2, la2, 12)
                cc, rr = px2 - qx0 - 0.5, py2 - qy0 - 0.5
                subs.append(ndimage.map_coordinates(dem12, [rr, cc], order=1, mode='nearest'))
        subs = np.stack(subs)
        h12 = np.maximum(subs[4], 0.5 * subs.mean(0) + 0.5 * subs.max(0))
        px2, py2 = merc_px(lon, lat, 12)
        cc, rr = px2 - qx0, py2 - qy0
        m = 3000.0 / 26.0  # blend over ~3 km inside the z12 coverage
        w = np.clip(np.minimum.reduce([cc, rr, dem12.shape[1] - cc, dem12.shape[0] - rr]) / m, 0, 1)
        h = h * (1 - w) + h12 * w
        print('far z12 merged, max', float(h.max()))
    # lake: the DEM has the lake surface (~372). Mask = flat low cells connected to the core lake.
    low = h < LAKE + 1.2
    lab, _ = ndimage.label(low)
    j0 = int((1200 - FAR['z0']) / FAR['res']); i0 = int((0 - FAR['x0']) / FAR['res'])  # a lake point S of Ouchy
    lake = lab == lab[j0, i0]
    print('far lake cells', int(lake.sum()), 'lake label at probe', lab[j0, i0], 'h', float(h[j0, i0]))
    lake = ndimage.binary_opening(lake, iterations=1)
    # earth curvature + refraction (k = 0.13) relative to the core; land never sinks below the shore
    d = np.hypot(X, Z)
    drop = d * d / (2 * 6371000.0) * (1 - 0.13)
    land = np.maximum(h - drop, np.minimum(h, LAKE + 0.6))
    h = np.where(lake, FAR_LAKE, land)
    # ring area: copy ring heights (consistency at the seam), lower everything strictly inside
    rx0, rx1, rz0, rz1 = RING['x0'], RING['x1'], RING['z0'], RING['z1']
    inr = (X >= rx0) & (X <= rx1) & (Z >= rz0) & (Z <= rz1)
    ri = (X[inr] - rx0) / RING['res']; rj = (Z[inr] - rz0) / RING['res']
    hr = ndimage.map_coordinates(ring_h, [rj, ri], order=1, mode='nearest')
    strict = (X[inr] > rx0) & (X[inr] < rx1) & (Z[inr] > rz0) & (Z[inr] < rz1)
    h[inr] = np.where(strict, hr - 15.0, hr - 0.3)
    print('far h range', float(h.min()), float(h.max()))
    return h.astype(np.float32), lake


def warp(kp, kw, n=TEX):
    return np.interp(np.arange(n) + 0.5, kp, kw)


def grade(a, sat, contrast, lift, warm):
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    a = lum[..., None] + (a - lum[..., None]) * sat
    a = 0.5 + (a - 0.5) * contrast + lift
    return np.clip(a * np.array(warm, np.float32), 0, 1)


def bake_ring_tex():
    mt = json.load(open(os.path.join(RAW, 'image', 'matrix.json')))
    span = mt['res'] * mt['tile']
    cols, rows = mt['c1'] - mt['c0'] + 1, mt['r1'] - mt['r0'] + 1
    m = np.zeros((rows * 256, cols * 256, 3), np.float32)
    for r in range(rows):
        for c in range(cols):
            p = os.path.join(RAW, 'image', str(mt['level']), f"{mt['c0'] + c}_{mt['r0'] + r}.jpeg")
            m[r * 256:(r + 1) * 256, c * 256:(c + 1) * 256] = np.asarray(Image.open(p).convert('RGB'), np.float32) / 255
    E0 = mt['e0'] + mt['c0'] * span
    N0 = mt['n0'] - mt['r0'] * span
    xs, zs = warp(RING_KP, RING_KX, RING_TEX), warp(RING_KP, RING_KZ, RING_TEX)
    X, Z = np.meshgrid(xs, zs)
    cc = (OE + X - E0) / mt['res'] - 0.5
    rr = (N0 - (ON - Z)) / mt['res'] - 0.5
    # pre-blur a little where the texture is coarser than the source (avoid aliasing)
    src = ndimage.gaussian_filter(m, (0.5, 0.5, 0))
    out = np.stack([ndimage.map_coordinates(src[..., k], [rr, cc], order=1, mode='nearest') for k in range(3)], -1)
    out = grade(out, 0.82, 0.88, 0.015, [1.025, 1.0, 0.965])
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'ring.webp'), 'WEBP', quality=72, method=6)
    return out, X, Z


def bake_far_tex(ring_rgb, lake):
    s2 = {}
    for z in (11, 12):
        s2[z] = mosaic_tiles(os.path.join(RAW, 's2', str(z)), z, 'jpg', lambda f: np.asarray(Image.open(f).convert('RGB'), np.float32) / 255)
    ws = warp(FAR_KP, FAR_K)
    X, Z = np.meshgrid(ws, ws)
    lon, lat = lonlat(X, Z)
    out = np.zeros(X.shape + (3,), np.float32)
    for z in (11, 12):
        m, px0, py0 = s2[z]
        px, py = merc_px(lon, lat, z)
        cc, rr = px - px0 - 0.5, py - py0 - 0.5
        ok = (cc >= 0) & (rr >= 0) & (cc <= m.shape[1] - 1) & (rr <= m.shape[0] - 1)
        for k in range(3):
            out[..., k] = np.where(ok, ndimage.map_coordinates(m[..., k], [rr, cc], order=1, mode='nearest'), out[..., k])
    # colour-match Sentinel-2 to the graded SWISSIMAGE ring over the ring's land area
    rx, rz = warp(RING_KP, RING_KX, RING_TEX), warp(RING_KP, RING_KZ, RING_TEX)
    RX, RZ = np.meshgrid(rx[::8], rz[::8])
    ring_s = ring_rgb[::8, ::8]
    fi = np.interp(RX, FAR_K, FAR_KP) - 0.5
    fj = np.interp(RZ, FAR_K, FAR_KP) - 0.5
    far_s = np.stack([ndimage.map_coordinates(out[..., k], [fj, fi], order=1) for k in range(3)], -1)
    landm = (np.abs(RX) > 1400) | (np.abs(RZ) > 1700)
    landm &= ring_s.mean(-1) > 0.18  # skip the dark lake
    lo, hi = np.percentile(far_s[landm], [5, 95], axis=0), np.percentile(ring_s[landm], [5, 95], axis=0)
    gain = (hi[1] - hi[0]) / np.maximum(lo[1] - lo[0], 1e-3)  # per-channel p5..p95 match
    out = (out - lo[0]) * gain + hi[0]
    print('s2 -> swissimage match: far p5/p95', lo.tolist(), 'ring p5/p95', hi.tolist())
    out = grade(np.clip(out, 0, 1), 0.85, 1.0, 0.0, [1, 1, 1])  # Sentinel-2 greens are loud
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(os.path.join(OUT, 'far.webp'), 'WEBP', quality=70, method=6)


def main():
    os.makedirs(BUILD, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    ring_h = bake_ring()
    far_h, lake = bake_far(ring_h)
    ring_h.tofile(os.path.join(BUILD, 'ring_h.f32'))
    far_h.tofile(os.path.join(BUILD, 'far_h.f32'))
    json.dump(dict(ring=RING, far=FAR, core=CORE, lake=LAKE,
                   ringTex=dict(kx=RING_KX, kz=RING_KZ, kp=RING_KP, size=RING_TEX),
                   farTex=dict(k=FAR_K, kp=FAR_KP, size=TEX)),
              open(os.path.join(BUILD, 'grids.json'), 'w'), indent=1)
    ring_rgb, _, _ = bake_ring_tex()
    bake_far_tex(ring_rgb, lake)
    for f in sorted(os.listdir(OUT)):
        print(f, os.path.getsize(os.path.join(OUT, f)))


if __name__ == '__main__':
    main()
