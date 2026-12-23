#!/usr/bin/env python3
"""Photographed clouds → public/data/clouds/fair.webp (cloud cover + cloud brightness, no sky).

Source: Poly Haven "Kloofendal 48d Partly Cloudy (Pure Sky)" by Greg Zaal and Jarod Guest, CC0-1.0,
https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky (8K .hdr, ~75 MB, not kept in the repository).

    .venv/bin/python -I pipeline/clouds/build_sky.py <folder>/kloofendal_48d_partly_cloudy_puresky_8k.hdr public/data/clouds

Steps
  1. clear sky: a smooth function of the height above the horizon and the angle to the sun, fitted to the bluest pixels
  2. every pixel is  (1 - a) * sky + a * brightness * white;  red and blue give two equations for a and brightness
  3. the sun's own glow on the clouds (angle to the photo's sun) is divided out: the game adds it around its own sun
  4. azimuth is measured from the sun, so the game only has to turn the picture to its own sun
Picture: grey, WIDTH x 2*ROWS. Upper half = cover (horizon at the top edge, zenith in the middle), lower half =
brightness mirrored (horizon at the bottom edge). Row r of ROWS ↔ height E0 + (90 - E0) * ((r + .5) / ROWS) ** POW
degrees; the same numbers go to fair.json, which src/world/clouds reads its constants from in the test.
"""
import json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage

WIDTH, ROWS, E0, POW = 4096, 896, -1.0, 1.5
BMAX = 2.0            # stored brightness = sqrt(b / BMAX), b = 1 for a sunlit white cloud away from the sun
SRC_W, SRC_H = 8192, 4096
QUALITY = 62

src, out = Path(sys.argv[1]), Path(sys.argv[2])
rows_src = 2176
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(src), '-vf', f'crop={SRC_W}:{rows_src}:0:0',
                      '-pix_fmt', 'gbrpf32le', '-f', 'rawvideo', '-'], check=True, capture_output=True).stdout
g, b, r = np.frombuffer(raw, '<f4').reshape(3, rows_src, SRC_W)
rgb = np.stack([r, g, b]).astype(np.float32)

iy, ix = np.unravel_index(np.argmax(r), r.shape)
sun_el, sun_u = np.radians(90 - (iy + .5) / SRC_H * 180), (ix + .5) / SRC_W

# output grid (azimuth from the sun, clockwise seen from above as in the source picture)
t = (np.arange(ROWS) + .5) / ROWS
el = np.radians(E0 + (90 - E0) * t ** POW)
az = (np.arange(WIDTH) + .5) / WIDTH * 2 * np.pi
px = (sun_u + az / (2 * np.pi)) % 1 * SRC_W - .5
py = (90 - np.degrees(el)) / 180 * SRC_H - .5
# antialias: blur along rows / columns by the reduction factor before sampling
img = np.stack([ndimage.gaussian_filter(np.minimum(c, 30), (.8, .8), mode=('nearest', 'wrap')) for c in rgb])
PY, PX = np.meshgrid(py, px, indexing='ij')
I = np.stack([ndimage.map_coordinates(c, [PY, PX], order=1, mode='grid-wrap') for c in img])
EL, AZ = np.meshgrid(el, az, indexing='ij')
cosg = np.sin(EL) * np.sin(sun_el) + np.cos(EL) * np.cos(sun_el) * np.cos(AZ)
gam = np.arccos(np.clip(cosg, -1, 1))

# 1. clear sky ------------------------------------------------------------------------------------------------
s = np.sin(np.maximum(EL, 0))
basis = np.stack([np.ones_like(s), s, s ** 2, s ** 3, np.exp(-s / .05), np.exp(-s / .18), cosg, cosg ** 2,
                  np.exp(-gam / .08), np.exp(-gam / .25), np.exp(-gam / .7), s * cosg, np.exp(-s / .18) * cosg])
sub = (slice(None, None, 6), slice(None, None, 10))
B = basis[(slice(None),) + sub].reshape(len(basis), -1).T
Ls = np.log(np.maximum(I[(slice(None),) + sub].reshape(3, -1), 1e-4))
wt = np.cos(EL[sub]).ravel() * (np.degrees(gam[sub]).ravel() > 3)
ratio = Ls[0] - Ls[2]                    # log red/blue: lowest in the clear sky
def quantile_fit(y, q, it=60):           # smooth lower envelope (asymmetric least squares)
    w = wt.copy()
    for _ in range(it):
        A = B * w[:, None]
        k = np.linalg.solve(A.T @ B + 1e-3 * np.eye(B.shape[1]), A.T @ y)
        w = wt * np.where(y > B @ k, q, 1 - q)
    return k
k_ratio = quantile_fit(ratio, .02)
clear = ratio < B @ k_ratio + .16
fit = lambda y: np.linalg.solve((B * (wt * clear)[:, None]).T @ B + 1e-3 * np.eye(B.shape[1]), (B * (wt * clear)[:, None]).T @ y)
S = np.stack([np.exp(np.tensordot(fit(Ls[c]), basis, 1)) for c in range(3)])

# 2. cover and brightness --------------------------------------------------------------------------------------
lum = I.mean(0)
band = (np.degrees(EL) > 8) & (np.degrees(EL) < 45) & (np.degrees(gam) > 25)
top = band & (lum > np.percentile(lum[band], 97))
white = np.median(I[:, top], axis=1)     # colour and level of a sunlit cloud
X, Y, sx, sy = I[0] / white[0], I[2] / white[2], S[0] / white[0], S[2] / white[2]
D = np.maximum(sy - sx, .02)
a = np.clip(1 - (Y - X) / D, 0, 1)
a = np.clip((a - .10) / .82, 0, 1)       # the sky fit is good to a few percent: no veil over the clear sky
c = np.where(a > .02, (X - (1 - a) * sx) / np.maximum(a, .02), 0)
c = np.clip(c, 0, 8)
def spread(v, w):                         # brightness of the solid cloud, carried outwards into thin edges and clear sky
    res, known = v * w, w
    for sig in (2, 6, 20, 70):
        n2, d2 = (ndimage.gaussian_filter(q, sig, mode=('nearest', 'wrap')) for q in (v * w, w))
        fill = n2 / np.maximum(d2, 1e-6)
        res, known = res + fill * (1 - known) * np.clip(d2 / .05, 0, 1), known + (1 - known) * np.clip(d2 / .05, 0, 1)
    return res / np.maximum(known, 1e-3)
gd = np.degrees(gam)
solid = np.clip((a - .55) / .3, 0, 1) * (gd > 3)
solid = ndimage.minimum_filter(solid, 3, mode=('nearest', 'wrap'))
c = spread(c, solid)
# cover again, now with a brightness that cannot run away at the edges (least squares over the three channels)
W = white[:, None, None]
dC = c * W - S
a = np.clip((dC * (I - S)).sum(0) / np.maximum((dC ** 2).sum(0), 1e-3), 0, 1)
bluer = np.log(np.maximum(I[0], 1e-4) / np.maximum(I[2], 1e-4)) - np.log(S[0] / S[2])
a = np.clip((a - .07) / .85, 0, 1) * np.clip((bluer - .02) / .1, 0, 1)
a *= 1 - np.exp(-(gd / 5.) ** 2)         # the disc and its glare are not a cloud
a *= np.clip((np.degrees(EL) - 1) / 4., 0, 1) ** 1.2
# the one cloud just below the photo's sun has a retouched hole in it: leave it out
half = WIDTH // 2
labels, _ = ndimage.label(np.roll(a, half, 1) > .04)   # rolled: the cloud lies across the picture's edge
spot = labels[np.argmin(abs(np.degrees(el) - 23)), half + int(8 / 360 * WIDTH):half + int(24 / 360 * WIDTH)]
bad = np.roll(labels == np.bincount(spot[spot > 0]).argmax(), -half, 1)
a *= 1 - np.clip(4 * ndimage.gaussian_filter(bad.astype(np.float32), 6, mode=('nearest', 'wrap')), 0, 1)

# 3. glow around the photo's sun -------------------------------------------------------------------------------
edges = np.array([4, 8, 12, 17, 23, 30, 40, 55, 75, 100, 130, 180.])
mid, med = [], []
for lo, hi in zip(edges[:-1], edges[1:]):
    m = (gd >= lo) & (gd < hi) & (a > .6) & (np.degrees(EL) > 6)
    if m.sum() > 500: mid.append((lo + hi) / 2); med.append(np.percentile(c[m], 75))
glow = np.interp(gd, mid, ndimage.gaussian_filter1d(np.array(med), .8, mode='nearest'))
bright = c / glow
bright = np.clip(bright, 0, BMAX)

A8 = np.round(255 * a).astype(np.uint8)
B8 = np.round(255 * np.sqrt(bright / BMAX)).astype(np.uint8)
out.mkdir(parents=True, exist_ok=True)
sheet = Image.fromarray(np.vstack([A8, B8[::-1]]))
sheet.save(out / 'fair.webp', quality=QUALITY, method=6)
json.dump({'name': 'Kloofendal 48d Partly Cloudy (Pure Sky)', 'source': 'Poly Haven', 'license': 'CC0-1.0',
           'url': 'https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky', 'author': 'Greg Zaal, Jarod Guest',
           'made': 'pipeline/clouds/build_sky.py: cloud cover and brightness only, the sky itself is removed',
           'file': 'fair.webp', 'width': WIDTH, 'rows': ROWS, 'e0': E0, 'pow': POW, 'bmax': BMAX,
           'sunElevation': round(float(np.degrees(sun_el)), 2)}, open(out / 'fair.json', 'w'), indent=1)
print('sun', np.degrees(sun_el), 'white', white, 'cover', a.mean(), 'glow', dict(zip(np.round(mid), np.round(med, 2))))
print('bytes', (out / 'fair.webp').stat().st_size)
if len(sys.argv) > 3:  # check picture: cover, brightness, model sky, source
    gm = lambda v: (255 * np.clip(v, 0, 1) ** (1 / 2.2)).astype(np.uint8)
    st = np.vstack([np.repeat(A8[::-1, :, None], 3, 2), np.repeat(gm(bright[::-1, :, None] / 1.4), 3, 2),
                    gm(np.moveaxis(S, 0, 2)[::-1]), gm(np.moveaxis(I, 0, 2)[::-1] / 1.2)])
    Image.fromarray(st).resize((1600, st.shape[0] * 1600 // WIDTH)).save(sys.argv[3])
