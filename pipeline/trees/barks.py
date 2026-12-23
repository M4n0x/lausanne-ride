#!/usr/bin/env python3
"""Bark set for the trunks -> public/data/materials/trees-bark: six tileable 512 px barks stacked in one strip
(layer 0 at the top; order = BARK in src/world/trees/geometry.js), packed for one RGBA8 texture array:
  albedo.webp  R = brightness (sqrt), G = hue mix between the bark's two tints (src/world/trees/bark.js), B = 0
  normal.webp  R, G = tangent-space normal x, y (+Y up), B = 0
One tile is TILE_M metres of trunk (bark.js)."""
import json, pathlib
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/materials/trees-bark'
RAW = ROOT / 'data-raw/trees/cc0'
T = 512
rng = np.random.default_rng(5)

def lin(a): return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)

def norm01(a, lo=2, hi=98):
    p, q = np.percentile(a, [lo, hi])
    return np.clip((a - p) / (q - p), 0, 1)

def scan(name, flatten=0.8, contrast=1.0, relief=1.0, hue=None):
    """→ brightness (mean 0.5, linear), hue 0..1, normal xy. `flatten` removes the scan's own light and shade."""
    rgb = lin(np.asarray(Image.open(RAW / name / 'diff.jpg').convert('RGB').resize((T, T), Image.LANCZOS)).astype(np.float32) / 255)
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    big = ndi.gaussian_filter(lum, 45, mode='wrap')
    lum = lum / (big / big.mean()) ** flatten
    lum = lum / lum.mean()
    lum = np.clip(lum, 0.02, None) ** contrast
    # hue: warm (red over green) against green-grey, with the scan's broad moss and stain bands removed
    warm = hue(rgb) if hue else rgb[..., 0] / (rgb[..., 1] + 0.01)
    warm = warm - ndi.gaussian_filter(warm, 45, mode='wrap') * flatten
    n = np.asarray(Image.open(RAW / name / 'nor.jpg').convert('RGB').resize((T, T), Image.LANCZOS)).astype(np.float32) / 127.5 - 1
    return lum / lum.mean() * 0.5, norm01(warm), n[..., :2] * relief

def noise(sy, sx):
    a = ndi.gaussian_filter(rng.standard_normal((T, T)), (sy, sx), mode='wrap')
    return (a - a.mean()) / a.std()

def from_height(h, k):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k
    l = np.sqrt(gx * gx + gy * gy + 1)
    return np.dstack([-gx / l, gy / l])   # rows run downwards, +Y is up

def birch():
    """White paper bark: fine horizontal lenticels, peeling edges, and a few black, diamond-shaped scars."""
    lum = 0.60 + 0.035 * noise(3, 40) + 0.02 * noise(1, 3) + 0.03 * noise(30, 30)
    hue = 0.35 + 0.16 * noise(18, 60)
    h = 0.25 * noise(2, 30)
    y, x = np.mgrid[0:T, 0:T].astype(np.float32)
    wrap = lambda d: (d + T / 2) % T - T / 2
    for _ in range(150):    # lenticels: thin dark dashes, 1-6 cm long
        cx, cy, a, b = rng.uniform(0, T), rng.uniform(0, T), rng.uniform(5, 24) * rng.uniform(.4, 1), rng.uniform(.8, 1.9)
        m = np.clip(1.4 - np.hypot(wrap(x - cx) / a, wrap(y - cy) / b), 0, 1)
        lum = lum * (1 - m * rng.uniform(.35, .75)); h = h - m * 0.6
    ragged = 0.28 * noise(5, 7) + 0.15 * noise(1.5, 2)
    for _ in range(7):      # branch scars: chevrons with rough black edges
        cx, cy, a, b = rng.uniform(0, T), rng.uniform(0, T), rng.uniform(26, 62), rng.uniform(9, 24)
        dx, dy = wrap(x - cx) / a, wrap(y - cy - 0.35 * np.abs(wrap(x - cx))) / b
        m = np.clip((1 - np.abs(dx) - np.abs(dy) + ragged) * 3, 0, 1)
        lum = lum * (1 - m) + m * (0.045 + 0.03 * np.clip(noise(2, 4), -1, 2)); hue = hue * (1 - m) + m * 0.5; h = h + m * (0.8 + 0.6 * noise(2, 3))
    return np.clip(lum, 0.02, 1), np.clip(hue, 0, 1), from_height(ndi.gaussian_filter(h, 0.8, mode='wrap'), 0.45)

LAYERS = [
    ('plane', lambda: scan('japanese_sycamore', .5, 1.25, 1.2, hue=lambda c: c[..., 0] / (c[..., 1] + .01))),
    ('furrow', lambda: scan('bark_brown_02', .95, 1.25, 1.3)),
    ('flaky', lambda: scan('bark_willow_02', .9, 1.05, 1.2)),
    ('birch', birch),
    ('pine', lambda: scan('pine_bark', .7, 1.0, 1.3)),
    ('cedar', lambda: scan('tree_bark_03', .95, 1.35, 1.35)),
]

def main():
    A, N = [], []
    for name, make in LAYERS:
        lum, hue, n = make()
        A.append(np.dstack([np.sqrt(np.clip(lum, 0, 1)), hue, np.zeros_like(lum)]))
        N.append(np.dstack([np.clip(n * 0.5 + 0.5, 0, 1), np.zeros_like(lum)]))
        print(name, 'brightness', lum.mean().round(3), 'hue', hue.mean().round(2), 'normal rms', np.sqrt((n ** 2).mean()).round(2))
    OUT.mkdir(parents=True, exist_ok=True)
    for f, x, q in (('albedo', A, 80), ('normal', N, 72)):
        Image.fromarray((np.concatenate(x) * 255 + .5).astype(np.uint8)).save(OUT / f'{f}.webp', quality=q, method=6)
        print(f, (OUT / f'{f}.webp').stat().st_size, 'bytes')
    (OUT / 'source.json').write_text(json.dumps({'name': 'trees-bark',
        'source': 'packed by pipeline/trees/barks.py from Poly Haven japanese_sycamore, bark_brown_02, bark_willow_02, pine_bark, tree_bark_03 (all CC0); birch bark is ours',
        'url': 'https://polyhaven.com', 'license': 'CC0-1.0', 'author': 'Poly Haven, Ça monte', 'maps': ['albedo', 'normal']}, indent=1))

if __name__ == '__main__':
    main()
