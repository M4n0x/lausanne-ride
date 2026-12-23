#!/usr/bin/env python3
"""Procedural PBR set for the cathedral's walls (our own work, CC0). About 10 s.

  .venv/bin/python pipeline/heroes/textures.py

Writes public/data/materials/heroes-molasse/ (albedo, normal, orm, source.json): Lausanne molasse as the photos show it.
Irregular 0.27-0.42 m courses, grey-green to brown blocks, paler replacement blocks with crisp joints, old blocks eaten
away along their beds, dark crust in patches. The large stains (rain streaks, lichen, damp foot) are not in the tile: the
shader in src/world/heroes/cath-material.js adds them in world space so nothing repeats up a 60 m tower.
Also public/data/materials/heroes-carved/: four rows of Gothic ornament (vine, leaves, figures in niches, fleurons), each
a quarter of the tile high, laid along the arches of the Montfalcon portal and the porch by cathedral.js.
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

N, TILE = 1024, 5.6
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'materials', 'heroes-molasse')
r = np.random.default_rng(1235)


def noise(sx, sy, seed):
    q = np.random.default_rng(seed)
    kx, ky = max(2, round(N / sx)), max(2, round(N / sy))
    b = np.pad(q.standard_normal((ky, kx)), 3, mode='wrap')
    yy, xx = np.mgrid[0:N, 0:N]
    return ndimage.map_coordinates(b, [yy * ky / N + 3, xx * kx / N + 3], order=3).astype(np.float32)


px = N / TILE
lab = np.zeros((N, N), np.int32)
ys = [0.0]
while ys[-1] < N: ys.append(ys[-1] + r.uniform(0.27, 0.42) * px)
ys = np.round(np.array(ys) * N / ys[-1]).astype(int)
k = 0
for i in range(len(ys) - 1):
    xs = [0.0]
    while xs[-1] < N: xs.append(xs[-1] + r.uniform(0.38, 1.05) * px)
    xs = np.array(xs) * N / xs[-1]
    o = r.integers(0, N)
    for j in range(len(xs) - 1):
        lab[ys[i]:ys[i + 1], np.arange(int(round(xs[j])), int(round(xs[j + 1]))) + o - (np.arange(int(round(xs[j])), int(round(xs[j + 1]))) + o >= N) * N] = k
        k += 1
joint = (lab != np.roll(lab, 1, 1)) | (lab != np.roll(lab, 1, 0))
D = ndimage.distance_transform_edt(~np.tile(joint, (3, 3)))[N:2 * N, N:2 * N].astype(np.float32)

kind = r.random(k)                           # < .16 replacement block, > .62 eroded
new, old = (kind < 0.16)[lab], np.clip((kind - 0.55) / 0.45, 0, 1)[lab].astype(np.float32)
tone = r.normal(0, 1, k)[lab].astype(np.float32); hue = r.normal(0, 1, k)[lab].astype(np.float32)
beds = noise(260, 7, 3) * 0.6 + noise(120, 4, 4) * 0.4   # horizontal strata
grain = noise(2.2, 2.2, 5); blotch = noise(70, 50, 6); fine = noise(14, 9, 7); crust = noise(150, 190, 8) + 0.5 * blotch

rounding = np.clip(D / (2.2 + 3.5 * old), 0, 1)
h = rounding * (1.0 - 0.25 * old) + old * (0.34 * np.clip(beds, -1.6, 1.2) + 0.22 * fine) + 0.05 * grain + 0.05 * fine
h = np.where(new, rounding * 1.12 + 0.03 * grain, h)

L = 0.5 * np.exp(0.105 * tone + 0.055 * blotch + 0.03 * grain + 0.045 * fine + old * 0.06 * np.clip(beds, -2, 1.5))
L = np.where(new, L * 1.13, L)
L *= 1 - 0.27 * np.clip(crust - 0.75, 0, 1) * (~new)
rgb = np.stack([L * (1 + 0.022 * hue), L, L * (1 - 0.035 * hue)], -1)
rgb = np.where(new[..., None], rgb * [0.99, 1.0, 1.015], rgb)
j = np.clip(1.5 - D / 1.15, 0, 1)[..., None]
rgb = rgb * (1 - j) + j * (np.where(old > 0.2, 0.30, 0.54)[..., None] * [1.02, 1.0, 0.94])

gy = np.roll(h, -1, 0) - np.roll(h, 1, 0); gx = np.roll(h, -1, 1) - np.roll(h, 1, 1)
S = 0.95
n = np.stack([-gx * S, gy * S, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
cav = np.clip(1 + 1.4 * (h - ndimage.gaussian_filter(h, 7, mode='wrap')), 0.45, 1)
rough = np.clip(0.93 - 0.03 * grain * 0.5 - 0.04 * new, 0.8, 1)

os.makedirs(OUT, exist_ok=True)
srgb = np.where(rgb <= 0.0031308, rgb * 12.92, 1.055 * np.clip(rgb, 0, 1) ** (1 / 2.4) - 0.055)
im = lambda a, s=N: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype('uint8')).resize((s, s), Image.LANCZOS) if s != N else Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype('uint8'))
im(srgb).save(f'{OUT}/albedo.webp', quality=80, method=6)
im(n * 0.5 + 0.5).save(f'{OUT}/normal.webp', quality=66, method=6)
im(np.stack([cav, rough, np.zeros_like(h)], -1), 512).save(f'{OUT}/orm.webp', quality=50, method=6)
mean = [round(float(v), 4) for v in np.clip(rgb, 0, 1).reshape(-1, 3).mean(0)]
json.dump({'name': 'Lausanne molasse ashlar (cathedral)', 'source': 'procedural (pipeline/heroes/textures.py)', 'url': '', 'license': 'CC0-1.0',
           'author': 'ca-monte heroes agent', 'maps': ['albedo', 'normal', 'orm'], 'meanAlbedo': mean, 'tileMetres': TILE}, open(f'{OUT}/source.json', 'w'), indent=1)
print(mean, {f: os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)})


# ---------------------------------------------------------------------------------------------------- carved bands
W, HR = 512, 128
yy, xx = np.mgrid[0:HR, 0:W].astype(np.float32)
q = np.random.default_rng(77)
wrap = lambda d: (d + W / 2) % W - W / 2                       # rows repeat along x


def dome(cx, cy, rx, ry, top, rot=0.0, z=0.0):
    dx, dy = wrap(xx - cx), yy - cy
    a, b = dx * np.cos(rot) + dy * np.sin(rot), -dx * np.sin(rot) + dy * np.cos(rot)
    return np.where((a / rx) ** 2 + (b / ry) ** 2 < 1, z + top * np.sqrt(np.clip(1 - (a / rx) ** 2 - (b / ry) ** 2, 0, 1)), 0)


def leaf(H, cx, cy, size, rot, lobes=5):
    """A crinkled leaf: lobes around a boss, a rib down each lobe."""
    for i in range(lobes):
        t = rot + (i - (lobes - 1) / 2) * 0.78
        s = size * (1 - 0.13 * abs(i - (lobes - 1) / 2))
        x, y = cx + np.cos(t) * s * 0.52, cy + np.sin(t) * s * 0.52
        d = dome(x, y, s * 0.56, s * 0.27, 15, t)
        dx, dy = wrap(xx - x), yy - y
        v = np.abs(-dx * np.sin(t) + dy * np.cos(t))
        H = np.maximum(H, d - 7 * np.exp(-(v / 1.7) ** 2) * (d > 0))
    return np.maximum(H, dome(cx, cy, size * 0.2, size * 0.2, 17))


rows = []
H = np.zeros((HR, W), np.float32)                              # 0 vine
mid = 64 + 25 * np.sin(xx / W * 2 * np.pi * 3)
H = np.maximum(H, np.where(np.abs(yy - mid) < 5, 9 * np.sqrt(np.clip(1 - ((yy - mid) / 5) ** 2, 0, 1)), 0))
for i in range(6):
    up = i % 2 == 0
    H = leaf(H, (i + 0.5) * W / 6, 64 - 6 if up else 64 + 6, 50, -np.pi / 2 if up else np.pi / 2)
    H = np.maximum(H, dome((i + 1) * W / 6 - 8, 100 if up else 28, 9, 9, 14))
rows.append(H)
H = np.zeros((HR, W), np.float32)                              # 1 curling leaves, each over the foot of the next
for i in range(5):
    H = leaf(H, (i + 0.35) * W / 5, 64 + 5 * (-1) ** i, 66, 0.12 * (-1) ** i)
    H = np.maximum(H, dome((i + 0.93) * W / 5, 64, 15, 21, 21))
rows.append(H)
H = np.zeros((HR, W), np.float32)                              # 2 figures standing along the band, under canopies
for i in range(4):                                             # a figure is 128 px long: feet left, head right
    x0 = i * 128
    body = dome(x0 + 45, 64, 47, 25, 16) - 3.2 * (np.cos((yy + 5 * np.sin(xx / 19 + i)) / 2.7) > 0.25) * (np.abs(wrap(xx - x0 - 42)) < 40)
    H = np.maximum(H, body)
    H = np.maximum(H, dome(x0 + 62, 64 + 13, 24, 7, 17, 0.5)); H = np.maximum(H, dome(x0 + 60, 64 - 14, 24, 7, 17, -0.6 if i % 2 else 0.2))
    H = np.maximum(H, dome(x0 + 91, 64 + (i % 2) * 4 - 2, 12.5, 10.5, 19)); H = np.maximum(H, dome(x0 + 87, 64, 12, 14, 12))
    dx = wrap(xx - x0 - 104)
    gab = (dx > 0) & (dx < 22) & (np.abs(yy - 64) < 50 - dx * 1.5)
    H = np.where(gab, np.maximum(H, 20 - 5 * (np.abs(np.abs(yy - 64) - (34 - dx)) < 3)), H)
    for sgn in (-1, 1): H = np.where((np.abs(yy - 64 - sgn * 52) < 6), np.maximum(H, 13 * np.sqrt(np.clip(1 - ((yy - 64 - sgn * 52) / 6) ** 2, 0, 1))), H)
rows.append(H)
H = np.zeros((HR, W), np.float32)                              # 3 square fleurons
for i in range(4):
    c = (i + 0.5) * 128
    for a in range(4):
        t = a * np.pi / 2 + np.pi / 4
        H = leaf(H, c + np.cos(t) * 15, 64 + np.sin(t) * 15, 40, t, 3)
    H = np.maximum(H, dome(c, 64, 13, 13, 24))
rows.append(H)
Hc = np.concatenate(rows[::-1], 0)                             # row 0 at the foot of the image (v = 0)
worn = np.pad(q.standard_normal((66, 66)), 0); worn = ndimage.zoom(worn, W / 66, order=3)[:W, :W]
Hc = ndimage.gaussian_filter(Hc, 0.9, mode='wrap') + 0.7 * worn
ao = np.clip(1 + 0.075 * (Hc - ndimage.gaussian_filter(Hc, 9, mode='wrap')), 0.3, 1.15) * np.clip(0.55 + Hc / 22, 0.5, 1)
gy = np.roll(Hc, -1, 0) - np.roll(Hc, 1, 0); gx = np.roll(Hc, -1, 1) - np.roll(Hc, 1, 1)
n = np.stack([-gx * 0.45, gy * 0.45, np.ones_like(Hc)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
Lc = 0.5 * np.clip(0.5 + 0.62 * ao, 0, 1.2) * (1 + 0.04 * worn)
rgb = np.stack([Lc * 1.01, Lc, Lc * 0.97], -1)
OUT = OUT.replace('heroes-molasse', 'heroes-carved'); os.makedirs(OUT, exist_ok=True)
srgb = 1.055 * np.clip(rgb, 0, 1) ** (1 / 2.4) - 0.055
im(srgb, W).resize((W, W)).save(f'{OUT}/albedo.webp', quality=78, method=6)
im(n * 0.5 + 0.5, W).save(f'{OUT}/normal.webp', quality=72, method=6)
im(np.stack([np.clip(ao, 0, 1), np.full_like(Hc, 0.92), np.zeros_like(Hc)], -1), W).resize((256, 256), Image.LANCZOS).save(f'{OUT}/orm.webp', quality=55, method=6)
mean = [round(float(v), 4) for v in np.clip(rgb, 0, 1).reshape(-1, 3).mean(0)]
json.dump({'name': 'Gothic ornament bands (cathedral)', 'source': 'procedural (pipeline/heroes/textures.py)', 'url': '', 'license': 'CC0-1.0',
           'author': 'ca-monte heroes agent', 'maps': ['albedo', 'normal', 'orm'], 'meanAlbedo': mean, 'tileMetres': 1}, open(f'{OUT}/source.json', 'w'), indent=1)
print(mean, {f: os.path.getsize(f'{OUT}/{f}') for f in os.listdir(OUT)})
