"""Fetch & fuse real open high-res Alpine DEM, DSM (canopy height), and aerial orthophoto
across the full 152° southern Alpine panorama visible across Lac Léman from Lausanne
(Rochers de Naye -> Montreux -> Grammont -> Cornettes de Bise -> Dents du Midi -> Dent d'Oche ->
Meillerie -> Evian -> Thonon -> Mont Billiat -> Salève).

    .venv/bin/python -I pipeline/horizon/alps_fetch_bake.py

Outputs (cached under data-raw/horizon/alps/):
  - mid_dtm.npy      (4000x2000 float32 @ 15 m/px, x in [-28000, 32000], z in [4000, 34000])
  - mid_canopy.npy   (4000x2000 float32 real DSM-DTM tree height in metres)
  - mid_ortho.png    (4000x2000 RGB fused BD ORTHO + SWISSIMAGE, color-matched across border)
  - mid_detail.png   (4000x2000 16-bit high-pass micro-relief for Cycles bump)
  - mid_concav.png   (4000x2000 16-bit concavity for alpine gully snow)
  - far_ortho.png    (2048x1024 RGB over x in [-65536, 65536], z in [0, 65536] for distant peaks 30-65 km)
  - alps_front_mesh.bin / alps_back_mesh.bin (raw float32/u32 grids for build_alps_mesh.mjs)
  - alps_build.json  (grid specs + depth-peel metadata)

Sources (all free open government data, no API key):
  - IGN Géoplateforme (data.geopf.fr) WMS-R in native Lambert-93 (EPSG:2154, avoids EPSG:3857 stripe bug):
      ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES (RGE ALTI DTM), .HIGHRES.MNS (DSM), ORTHOIMAGERY.ORTHOPHOTOS
  - swisstopo: swissALTI3D, swissSURFACE3D-raster, SWISSIMAGE WMS (EPSG:2056)
  - Existing far_h.f32 (AWS Terrain Tiles z11/z12) & far.webp (Sentinel-2 cloudless) for >30 km far peaks
"""
import io, json, math, os, sys, time
from concurrent.futures import ThreadPoolExecutor, as_completed
import numpy as np
import requests
import tifffile
from PIL import Image
from pyproj import Transformer
from scipy import ndimage

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'horizon')
ALPS_DIR = os.path.join(RAW, 'alps')
CACHE = os.path.join(ALPS_DIR, 'cache')
os.makedirs(CACHE, exist_ok=True)

# Optional warm cache of higher-res 5-6 m hero DTM/DSM/ortho if pre-built externally
HERO_CACHE = os.environ.get('ALPS_HERO_CACHE', '')

UA = {'User-Agent': 'ca-monte-build/0.1'}
OE, ON = 2538250.0, 1151750.0
LAKE = 372.13
EARTH_K = (1.0 - 0.13) / (2.0 * 6371000.0)

# Mid-range high-res Alpine basin covering all front foothills & main peaks (60 km E-W x 30 km N-S @ 15 m/px)
MID = dict(x0=-28000.0, x1=32000.0, z0=4000.0, z1=34000.0, res=15.0, w=4000, h=2000)

# Cylindrical panorama bounds covering full southern Alpine arc across Lake Geneva
PANO = dict(
    origin=[0.0, 460.0, 0.0],
    az_min=94.0, az_max=246.0,   # 152 deg: Rochers de Naye (E) -> Grammont -> Dent d'Oche -> Thonon -> Salève (SW)
    el_min=-2.0, el_max=7.5,     # 9.5 deg vertical
    r_min=10200.0,               # starts cleanly across Lake Geneva (leaves Lavaux & Morges on ring/far!)
    r_split=18600.0,             # Front foothills/shore vs Back high peaks
    r_overlap=1400.0,            # overlap band so ±1.25 km parallax never cracks
)

TO_2154 = Transformer.from_crs(2056, 2154, always_xy=True)
session = requests.Session()


def get_cached(url, fname):
    p = os.path.join(CACHE, fname)
    if os.path.exists(p) and os.path.getsize(p) > 500:
        return open(p, 'rb').read()
    for attempt in range(5):
        try:
            r = session.get(url, headers=UA, timeout=60)
            if r.status_code == 200 and len(r.content) > 500:
                open(p + '.part', 'wb').write(r.content)
                os.replace(p + '.part', p)
                return r.content
            if r.status_code in (400, 404):
                return None
        except Exception as e:
            print(f"  retry {attempt+1} {fname}: {e}")
        time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}")


def load_far_base():
    """Load existing far_h.f32 (131 km square @ 64 m, WITH Earth curvature already baked!) and undo curvature."""
    g = json.load(open(os.path.join(RAW, 'build', 'grids.json')))
    F = g['far']
    h = np.fromfile(os.path.join(RAW, 'build', 'far_h.f32'), np.float32).reshape(F['n'], F['n'])
    xs = F['x0'] + F['res'] * np.arange(F['n'], dtype=np.float32)
    zs = F['z0'] + F['res'] * np.arange(F['n'], dtype=np.float32)
    X, Z = np.meshgrid(xs, zs)
    # Undo baked curvature drop for land cells so heights are true m a.s.l. before re-applying curvature uniformly
    land = h > LAKE - 10.0
    h_true = np.where(land, h + EARTH_K * (X * X + Z * Z), LAKE)
    return h_true.astype(np.float32), F, g


def fetch_ign_l93(layer, fmt, ext, tag, x0, x1, z0, z1, px_m=15.0, tile_px=1024):
    """Fetch IGN WMS-R in native Lambert-93 (EPSG:2154) aligned to exact px_m pixels."""
    corners_e = [OE + x0, OE + x1, OE + x0, OE + x1]
    corners_n = [ON - z0, ON - z0, ON - z1, ON - z1]
    lx, ly = TO_2154.transform(corners_e, corners_n)
    span = px_m * tile_px
    gx0 = math.floor((min(lx) - 200) / px_m) * px_m
    gy0 = math.floor((min(ly) - 200) / px_m) * px_m
    tiles_x = math.ceil((max(lx) + 200 - gx0) / span)
    tiles_y = math.ceil((max(ly) + 200 - gy0) / span)
    gy1 = gy0 + tiles_y * span

    jobs = []
    for ty in range(tiles_y):
        for tx in range(tiles_x):
            bx0 = gx0 + tx * span; bx1 = bx0 + span
            by1 = gy1 - ty * span; by0 = by1 - span
            url = (f"https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
                   f"&LAYERS={layer}&STYLES=&CRS=EPSG:2154&BBOX={bx0:.1f},{by0:.1f},{bx1:.1f},{by1:.1f}"
                   f"&WIDTH={tile_px}&HEIGHT={tile_px}&FORMAT={fmt}")
            jobs.append((tx, ty, url, f"ign15_{tag}_{tx}_{ty}.{ext}"))

    mosaic = None
    with ThreadPoolExecutor(max_workers=6) as ex:
        futs = {ex.submit(get_cached, u, fn): (tx, ty) for tx, ty, u, fn in jobs}
        for fut in as_completed(futs):
            tx, ty = futs[fut]
            raw = fut.result()
            if raw is None:
                continue
            if ext == 'tif':
                arr = tifffile.imread(io.BytesIO(raw)).astype(np.float32)
            else:
                arr = np.asarray(Image.open(io.BytesIO(raw)).convert('RGB'), np.float32) / 255.0
            if mosaic is None:
                mosaic = np.full((tiles_y * tile_px, tiles_x * tile_px) + arr.shape[2:],
                                 np.nan if ext == 'tif' else 0.0, np.float32)
            mosaic[ty * tile_px:(ty + 1) * tile_px, tx * tile_px:(tx + 1) * tile_px] = arr

    print(f"IGN L93 {tag}: {tiles_x}x{tiles_y} tiles -> {mosaic.shape}")
    # Resample onto MID grid
    xs = MID['x0'] + (np.arange(MID['w']) + 0.5) * MID['res']
    zs = MID['z0'] + (np.arange(MID['h']) + 0.5) * MID['res']
    X, Z = np.meshgrid(xs, zs)
    px, py = TO_2154.transform(OE + X, ON - Z)
    cc = (px - gx0) / px_m - 0.5
    rr = (gy1 - py) / px_m - 0.5
    if mosaic.ndim == 2:
        nodata = (mosaic < -100) | (mosaic > 6000) | np.isnan(mosaic)
        val = np.where(nodata, 0.0, mosaic)
        valid = (~nodata).astype(np.float32)
        num = ndimage.map_coordinates(val, [rr, cc], order=1, mode='constant', cval=0.0)
        den = ndimage.map_coordinates(valid, [rr, cc], order=1, mode='constant', cval=0.0)
        return np.where(den > 0.95, num / np.maximum(den, 1e-6), np.nan).astype(np.float32)
    else:
        return np.stack([ndimage.map_coordinates(mosaic[..., k], [rr, cc], order=1, mode='constant', cval=0.0) for k in range(3)], -1).astype(np.float32)


def fetch_swissimage_wms(x0, x1, z0, z1, out_w, out_h, tag):
    """Fetch SWISSIMAGE RGB via swisstopo WMS in exact EPSG:2056 (2x1 tiles max <= 2048px)."""
    cols = 2 if out_w > 1800 else 1
    rows = 2 if out_h > 1800 else 1
    out = np.zeros((out_h, out_w, 3), np.float32)
    for r in range(rows):
        y0_px = r * (out_h // rows)
        y1_px = out_h if r == rows - 1 else (r + 1) * (out_h // rows)
        ph = y1_px - y0_px
        # z0 is north (top), z1 is south (bottom); LV95 N = ON - z
        n_top = ON - (z0 + (z1 - z0) * (y0_px / out_h))
        n_bot = ON - (z0 + (z1 - z0) * (y1_px / out_h))
        for c in range(cols):
            x0_px = c * (out_w // cols)
            x1_px = out_w if c == cols - 1 else (c + 1) * (out_w // cols)
            pw = x1_px - x0_px
            e_left = OE + x0 + (x1 - x0) * (x0_px / out_w)
            e_right = OE + x0 + (x1 - x0) * (x1_px / out_w)
            url = (f"https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap"
                   f"&LAYERS=ch.swisstopo.swissimage&STYLES=&CRS=EPSG:2056"
                   f"&BBOX={e_left:.1f},{n_bot:.1f},{e_right:.1f},{n_top:.1f}"
                   f"&WIDTH={pw}&HEIGHT={ph}&FORMAT=image/jpeg")
            raw = get_cached(url, f"sw_{tag}_{c}_{r}_{pw}x{ph}.jpg")
            im = Image.open(io.BytesIO(raw)).convert('RGB')
            if im.size != (pw, ph):
                im = im.resize((pw, ph), Image.Resampling.LANCZOS)
            out[y0_px:y1_px, x0_px:x1_px] = np.asarray(im, np.float32) / 255.0
    return out


def sample_far_onto(far_h, F, X, Z):
    ci = (X - F['x0']) / F['res']
    cj = (Z - F['z0']) / F['res']
    return ndimage.map_coordinates(far_h, [cj, ci], order=1, mode='nearest').astype(np.float32)


def sample_far_webp(far_rgb, g, X, Z):
    """Sample existing public/data/horizon/far.webp (piecewise-linear warped Sentinel-2) at local (X, Z)."""
    ft = g['farTex']
    sz = ft['size']
    ci = np.interp(X, ft['k'], ft['kp']) - 0.5
    cj = np.interp(Z, ft['k'], ft['kp']) - 0.5
    return np.stack([ndimage.map_coordinates(far_rgb[..., k], [cj, ci], order=1, mode='nearest') for k in range(3)], -1).astype(np.float32)


def build_layer_mesh(dtm_mid, canopy_mid, far_h, F, layer_kind):
    """Build lightweight curved 3D projection mesh in polar (az, r) coordinates covering PANO!
    Polar grid guarantees uniform screen-space silhouette sharpness at EVERY distance (10.5 km to 65 km)
    and exact radial depth-peel separation between Front and Back layers!
    """
    az0, az1 = PANO['az_min'] - 1.5, PANO['az_max'] + 1.5
    if layer_kind == 'front':
        # Radial range: 10.0 km -> 19.3 km (fine radial spacing on foothills & shoreline!)
        r_min, r_max = PANO['r_min'] - 300.0, PANO['r_split'] + PANO['r_overlap'] * 0.5
        n_az, n_r = 260, 72   # ~37k tris!
        rs = np.linspace(r_min, r_max, n_r, dtype=np.float32)
        canopy_lift = 30.0
    else:
        # Back high Alps: 17.2 km -> 65.0 km (quadratic spacing: dense on 18-30 km peaks, sparser at 65 km!)
        r_min, r_max = PANO['r_split'] - PANO['r_overlap'], 64800.0
        n_az, n_r = 260, 88   # ~45k tris!
        t = np.linspace(0.0, 1.0, n_r, dtype=np.float32)
        rs = r_min + (r_max - r_min) * (t ** 1.45)
        canopy_lift = 18.0

    azs = np.radians(np.linspace(az0, az1, n_az, dtype=np.float32))
    AZ, R = np.meshgrid(azs, rs)  # [n_r, n_az]
    X = R * np.sin(AZ)
    Z = -R * np.cos(AZ)

    # Sample height: prefer high-res mid_dtm inside MID bounds, fallback to far_h outside
    in_mid = (X >= MID['x0'] + 50) & (X <= MID['x1'] - 50) & (Z >= MID['z0'] + 50) & (Z <= MID['z1'] - 50)
    ci = (X - MID['x0']) / MID['res'] - 0.5
    cj = (Z - MID['z0']) / MID['res'] - 0.5
    # Peak-preserving 3x3 max blend so mesh never shaves summits!
    dtm_max = ndimage.maximum_filter(dtm_mid, size=5)
    h_m = ndimage.map_coordinates(dtm_mid, [cj, ci], order=1, mode='nearest')
    h_mx = ndimage.map_coordinates(dtm_max, [cj, ci], order=1, mode='nearest')
    pw = np.clip((h_m - 750.0) / 600.0, 0.0, 0.45)
    h_mid = h_m * (1.0 - pw) + h_mx * pw
    c_mid = ndimage.map_coordinates(canopy_mid, [cj, ci], order=1, mode='nearest')

    h_far = sample_far_onto(far_h, F, X, Z)
    Y_raw = np.where(in_mid, h_mid, h_far)
    C_raw = np.where(in_mid, c_mid, np.where((Y_raw > 390) & (Y_raw < 1700), 12.0, 0.0))

    # Exclude north-shore Lavaux land cleanly by dropping faces (never creating artificial cliff skirts!):
    # Front layer = south shore across Lake Geneva only (Z >= 9500 m -> zero cut through Lavaux/Vevey!)
    # Back layer = all distant peaks beyond r_split (17.2+ km), excluding only north-shore Mont-Pèlerin (Z < 4500 & X < 19000)
    lake_cell = Y_raw <= LAKE + 0.9
    if layer_kind == 'front':
        excluded = (Z < 9500.0)
    else:
        excluded = (Z < 4500.0) & (X < 19000.0)

    # Add canopy-envelope lift on forested land ridges so 3D spruce silhouettes in RGBA never clip!
    lift = np.where((~lake_cell) & (~excluded) & (C_raw > 3.0) & (Y_raw < 1900.0), canopy_lift, 0.0)
    # Slight ridge headroom (+15 m above 1400 m) for displaced high peaks
    lift += np.where((~lake_cell) & (~excluded) & (Y_raw > 1400.0), 15.0, 0.0)

    # Apply exact Lausanne Ride Earth curvature drop (only real lake cells drop below water!)
    d2 = X * X + Z * Z
    Y = np.where(lake_cell, LAKE - 45.0, np.maximum(Y_raw + lift - EARTH_K * d2, np.minimum(Y_raw, LAKE + 0.4)))

    # Build triangles, dropping pure-lake and excluded-north-shore triangles cleanly (no cliff skirt!)
    jj, ii = np.mgrid[0:n_r - 1, 0:n_az - 1]
    a = (jj * n_az + ii).ravel()
    b = (jj * n_az + ii + 1).ravel()
    c = ((jj + 1) * n_az + ii).ravel()
    d = ((jj + 1) * n_az + ii + 1).ravel()
    lk = lake_cell.ravel()
    ex = excluded.ravel()

    X1, Z1 = X.ravel(), Z.ravel()
    def keep_tris(v0, v1, v2):
        # Keep if at least 1 vertex is land AND none are in the excluded north-shore Lavaux area!
        ok = ((~lk[v0]) | (~lk[v1]) | (~lk[v2])) & (~ex[v0]) & (~ex[v1]) & (~ex[v2])
        v0, v1, v2 = v0[ok], v1[ok], v2[ok]
        # Guarantee +y normal: cross(p1-p0, p2-p0).y = (z1-z0)*(x2-x0) - (x1-x0)*(z2-z0) > 0
        ny = (Z1[v1] - Z1[v0]) * (X1[v2] - X1[v0]) - (X1[v1] - X1[v0]) * (Z1[v2] - Z1[v0])
        flip = ny < 0
        w1 = np.where(flip, v2, v1)
        w2 = np.where(flip, v1, v2)
        return np.stack([v0, w1, w2], axis=-1)

    t1 = keep_tris(a, b, c)
    t2 = keep_tris(b, d, c)
    tris = np.concatenate([t1, t2], axis=0).astype(np.uint32)

    # Compact to only referenced vertices
    used = np.unique(tris)
    remap = np.full(X1.size, -1, dtype=np.int32)
    remap[used] = np.arange(used.size, dtype=np.int32)
    idx = remap[tris].astype(np.uint32).ravel()
    pos = np.stack([X1[used], Y.ravel()[used], Z1[used]], axis=-1).astype(np.float32)
    print(f"Mesh alps_{layer_kind}: {pos.shape[0]} verts, {idx.size//3} tris (y: {pos[:,1].min():.0f}..{pos[:,1].max():.0f}m)")
    return pos, idx


def main():
    t0 = time.time()
    print("=== Loading existing far DEM + Sentinel-2 base ===")
    far_h, F, grids = load_far_base()
    far_webp = np.asarray(Image.open(os.path.join(ROOT, 'public', 'data', 'horizon', 'far.webp')).convert('RGB'), np.float32) / 255.0

    # 1. Fetch IGN France 15 m/px native Lambert-93 across full French Chablais & Thonon/Evian/Billiat
    print("=== Fetching IGN France 15 m/px Lambert-93 DTM, DSM, and BD ORTHO (west/south Chablais) ===")
    ign_dtm = fetch_ign_l93('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES', 'image/geotiff', 'tif', 'dtm',
                            MID['x0'], 16000.0, 10000.0, MID['z1'], px_m=15.0)
    ign_dsm = fetch_ign_l93('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES.MNS', 'image/geotiff', 'tif', 'dsm',
                            MID['x0'], 16000.0, 10000.0, MID['z1'], px_m=15.0)
    ign_ortho = fetch_ign_l93('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg', 'jpg', 'ortho',
                              MID['x0'], 16000.0, 10000.0, MID['z1'], px_m=15.0)

    # 2. Fetch SWISSIMAGE WMS over Swiss East Alps (Montreux, Rochers de Naye, Grammont, Port-Valais, Rhone valley)
    print("=== Fetching SWISSIMAGE WMS over Swiss Alps (east & Valais) ===")
    sw_x0 = 8000.0
    sw_c0 = int((sw_x0 - MID['x0']) / MID['res'])
    sw_w = MID['w'] - sw_c0
    sw_ortho = fetch_swissimage_wms(MID['x0'] + sw_c0 * MID['res'], MID['x1'], MID['z0'], MID['z1'], sw_w, MID['h'], 'mid_ch')

    # 3. Sample far_h & far_webp across MID as baseline fallback (for Swiss Valais/Rochers de Naye & lake)
    xs = MID['x0'] + (np.arange(MID['w']) + 0.5) * MID['res']
    zs = MID['z0'] + (np.arange(MID['h']) + 0.5) * MID['res']
    X, Z = np.meshgrid(xs, zs)
    dtm_base = sample_far_onto(far_h, F, X, Z)
    ortho_base = sample_far_webp(far_webp, grids, X, Z)

    # Fuse IGN DTM where valid, else far_h
    has_ign = ~np.isnan(ign_dtm)
    dtm = np.where(has_ign, ign_dtm, dtm_base).astype(np.float32)

    # Real IGN canopy height where valid
    has_ign_dsm = has_ign & (~np.isnan(ign_dsm))
    canopy = np.where(has_ign_dsm, np.clip(ign_dsm - ign_dtm, 0.0, 45.0), np.nan).astype(np.float32)

    # Fuse ortho: IGN BD ORTHO in France, color-matched SWISSIMAGE in Switzerland!
    ortho = ortho_base.copy()
    # Conservative median-ratio color match SWISSIMAGE -> IGN BD ORTHO (prevents blowing out bright
    # alpine meadows on Rochers de Naye / Montreux into neon green!)
    ov = has_ign[:, sw_c0:] & (dtm[:, sw_c0:] > 400.0) & (sw_ortho.mean(-1) > 0.05) & (ign_ortho[:, sw_c0:].mean(-1) > 0.05)
    if ov.sum() > 2000:
        med_s = np.median(sw_ortho[ov], axis=0)
        med_i = np.median(ign_ortho[:, sw_c0:][ov], axis=0)
        gain = np.clip(med_i / np.maximum(med_s, 0.05), 0.65, 1.05)
        sw_matched = np.clip(sw_ortho * gain, 0.0, 1.0)
        # Mildly cool & tone down high-altitude bright summer grass on west-facing Swiss slopes
        lum_s = sw_matched @ np.array([0.2126, 0.7152, 0.0722], np.float32)
        sw_matched = np.clip((lum_s[..., None] + (sw_matched - lum_s[..., None]) * 0.76) * 0.84, 0.0, 1.0)
        print("Matched Swiss east SWISSIMAGE to IGN BD ORTHO (gain=", np.round(gain, 3).tolist(), ")")
    else:
        sw_matched = sw_ortho * 0.80
    # Put SWISSIMAGE on east Swiss side (where it's non-white/non-black valid land), then feather IGN over France
    sw_valid = (sw_ortho.mean(-1) > 0.02) & (sw_ortho.mean(-1) < 0.99)
    ortho[:, sw_c0:] = np.where(sw_valid[..., None], sw_matched, ortho[:, sw_c0:])
    ign_valid = has_ign & (ign_ortho.mean(-1) > 0.02)
    w_ign = ndimage.gaussian_filter(ign_valid.astype(np.float32), sigma=4.0)
    ortho = ortho * (1.0 - w_ign[..., None]) + ign_ortho * w_ign[..., None]

    # 4. Splice in our ultra-crisp 6 m Hero Chablais/Grammont dataset (5 m IGN + 2 m swisstopo + 0.5 m DSM!) if cached
    if os.path.exists(os.path.join(HERO_CACHE, 'dtm.npy')):
        print("=== Splicing 6 m Hero Chablais/Grammont DTM, DSM canopy & ortho ===")
        hm = json.load(open(os.path.join(HERO_CACHE, 'meta.json')))
        h_dtm = np.load(os.path.join(HERO_CACHE, 'dtm.npy'))
        h_can = np.load(os.path.join(HERO_CACHE, 'canopy.npy'))
        h_ort = np.asarray(Image.open(os.path.join(HERO_CACHE, 'ortho.png')).convert('RGB'), np.float32) / 255.0
        # Map MID pixels that fall inside HERO bbox
        in_h = (X >= hm['x0'] + 30) & (X <= hm['x1'] - 30) & (Z >= hm['z0'] + 30) & (Z <= hm['z1'] - 30)
        hi = (X - hm['x0']) / hm['res'] - 0.5
        hj = (Z - hm['z0']) / hm['res'] - 0.5
        # Soft 15px border feather
        w_h = ndimage.gaussian_filter(in_h.astype(np.float32), sigma=5.0)
        # Pre-filter 6m -> 15m slightly to avoid aliasing
        hd_s = ndimage.gaussian_filter(h_dtm, sigma=1.0)
        hc_s = ndimage.gaussian_filter(h_can, sigma=1.0)
        d_sam = ndimage.map_coordinates(hd_s, [hj, hi], order=1, mode='nearest')
        c_sam = ndimage.map_coordinates(hc_s, [hj, hi], order=1, mode='nearest')
        o_sam = np.stack([ndimage.map_coordinates(ndimage.gaussian_filter(h_ort[..., k], sigma=0.8), [hj, hi], order=1, mode='nearest') for k in range(3)], -1)
        dtm = dtm * (1.0 - w_h) + d_sam * w_h
        canopy = np.where(w_h > 0.5, c_sam, canopy)
        ortho = ortho * (1.0 - w_h[..., None]) + o_sam * w_h[..., None]

    # 5. Estimate realistic conifer forest canopy on Swiss east slopes (Montreux / Rochers de Naye / Valais) where DSM is NaN!
    # Dark green ortho vegetation below treeline (395-1720 m) on moderate slopes (< 42 deg)
    dz_y, dx_y = np.gradient(dtm, MID['res'], MID['res'])
    slope_tan = np.hypot(dx_y, dz_y)
    lum = ortho.mean(-1)
    green_ex = ortho[..., 1] - 0.5 * (ortho[..., 0] + ortho[..., 2])
    # Forest in SWISSIMAGE is dark & green-biased (lum 0.04..0.28, green_ex > 0.005)
    est_forest = (dtm > 395.0) & (dtm < 1740.0) & (slope_tan < 0.92) & (lum < 0.30) & (green_ex > 0.002)
    est_can = ndimage.gaussian_filter(est_forest.astype(np.float32), sigma=1.2) * 18.0
    canopy = np.where(np.isnan(canopy), est_can, canopy).astype(np.float32)

    # Remove urban towns near lakeshore from forest canopy mask
    is_urban = (dtm < 650.0) & (green_ex < 0.012) & (lum > 0.24)
    canopy = np.where(is_urban, 0.0, canopy)

    # 6. Compute high-pass micro-relief + multi-scale concavity for Cycles cliffs & gully snow!
    smooth = ndimage.gaussian_filter(dtm, sigma=2.5)
    detail = np.clip((dtm - smooth) / 45.0 + 0.5, 0.0, 1.0)
    lap_f = ndimage.gaussian_filter(dtm, sigma=3.0) - dtm
    lap_m = ndimage.gaussian_filter(dtm, sigma=12.0) - dtm
    concav = np.clip(0.5 + lap_f * 0.035 + lap_m * 0.010, 0.0, 1.0)

    # 7. Also build a clean far-ortho texture (2048x1024 over x in [-65536, 65536], z in [0, 65536])
    #    fusing SWISSIMAGE WMS over Dents du Midi / Valais with existing far.webp!
    print("=== Preparing far Valais/Dents du Midi ortho (30-65 km peaks) ===")
    fw, fh = 2048, 1024
    fxs = np.linspace(-65536.0, 65536.0, fw, dtype=np.float32)
    fzs = np.linspace(0.0, 65536.0, fh, dtype=np.float32)
    FX, FZ = np.meshgrid(fxs, fzs)
    far_o = sample_far_webp(far_webp, grids, FX, FZ)
    # Enhance Valais Alps (x in [10000, 65000], z in [15000, 62000]) with crisp SWISSIMAGE WMS!
    val_sw = fetch_swissimage_wms(10000.0, 65000.0, 15000.0, 62000.0, 1024, 1024, 'valais_far')
    vc0 = int((10000.0 + 65536.0) / 131072.0 * fw)
    vc1 = int((65000.0 + 65536.0) / 131072.0 * fw)
    vr0 = int(15000.0 / 65536.0 * fh)
    vr1 = int(62000.0 / 65536.0 * fh)
    val_res = np.asarray(Image.fromarray((val_sw * 255 + 0.5).astype(np.uint8)).resize((vc1 - vc0, vr1 - vr0), Image.Resampling.LANCZOS), np.float32) / 255.0
    # Also tone down bright ortho alpine grass/scree on far Valais slopes so they sit naturally in golden hour
    val_res = np.clip(val_res * 0.78, 0.0, 1.0)
    lum_v = val_res @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    val_res = np.clip(lum_v[..., None] + (val_res - lum_v[..., None]) * 0.78, 0.0, 1.0)
    vmask = (val_res.mean(-1) > 0.03) & (val_res.mean(-1) < 0.98)
    far_o[vr0:vr1, vc0:vc1] = np.where(vmask[..., None], val_res, far_o[vr0:vr1, vc0:vc1])

    # 8. Build lightweight 3D projection meshes (Front + Back) for build_alps_mesh.mjs
    print("=== Building 3D projection meshes (Front + Back) ===")
    f_pos, f_idx = build_layer_mesh(dtm, canopy, far_h, F, 'front')
    b_pos, b_idx = build_layer_mesh(dtm, canopy, far_h, F, 'back')

    np.save(os.path.join(ALPS_DIR, 'mid_dtm.npy'), dtm)
    np.save(os.path.join(ALPS_DIR, 'mid_canopy.npy'), canopy)
    Image.fromarray((np.clip(ortho, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(ALPS_DIR, 'mid_ortho.png'))
    Image.fromarray((detail * 65535.0 + 0.5).astype(np.uint16)).save(os.path.join(ALPS_DIR, 'mid_detail.png'))
    Image.fromarray((concav * 65535.0 + 0.5).astype(np.uint16)).save(os.path.join(ALPS_DIR, 'mid_concav.png'))
    Image.fromarray((np.clip(far_o, 0, 1) * 255 + 0.5).astype(np.uint8)).save(os.path.join(ALPS_DIR, 'far_ortho.png'))

    f_pos.tofile(os.path.join(ALPS_DIR, 'front_pos.f32'))
    f_idx.tofile(os.path.join(ALPS_DIR, 'front_idx.u32'))
    b_pos.tofile(os.path.join(ALPS_DIR, 'back_pos.f32'))
    b_idx.tofile(os.path.join(ALPS_DIR, 'back_idx.u32'))

    info = dict(
        mid=MID, pano=PANO, lake=LAKE, earthK=EARTH_K,
        front=dict(verts=int(f_pos.shape[0]), tris=int(f_idx.size // 3)),
        back=dict(verts=int(b_pos.shape[0]), tris=int(b_idx.size // 3)),
    )
    json.dump(info, open(os.path.join(ALPS_DIR, 'alps_build.json'), 'w'), indent=2)
    print(f"\nFull 152° Alpine dataset complete in {time.time() - t0:.1f}s!")
    print(f"  mid_dtm: min={dtm.min():.1f}m max={dtm.max():.1f}m | canopy>3m: {100*(canopy>3).mean():.1f}%")


if __name__ == '__main__':
    main()
