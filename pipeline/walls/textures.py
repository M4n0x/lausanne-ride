#!/usr/bin/env python3
"""The stone of Lausanne's old retaining walls (w20): squared grey stones laid in courses, their faces left rough, flush
joints of grey lime mortar, here and there a stone bleached by lime or a brown one. Drawn, not photographed; the sizes are read
off photos of the walls at the Tunnel de la Barre (courses of 14 to 22 cm, stones of 18 to 45 cm, joints of 1 to 2 cm).

  .venv/bin/python pipeline/walls/textures.py        -> public/data/materials/walls-rubble/

Seamless both ways. A course ends exactly at the upper and lower edge: the shader shifts every repeat sideways
(src/world/walls/material.js), so no stone comes back right above itself.
"""
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'public', 'data', 'materials', 'walls-rubble')
N, TILE = 1024, 2.4                 # px, m
PX = TILE / N
MEAN = 0.205                        # linear mean of the albedo map; the walls' own tones multiply it


def noise(cell, seed, rough=0.55, octaves=4):
    """Seamless fractal noise, about -1..1; `cell` = m of its largest lumps (one number, or (across, up))."""
    r = np.random.default_rng(seed)
    cx, cy = cell if isinstance(cell, tuple) else (cell, cell)
    out, amp, total = np.zeros((N, N), np.float32), 1.0, 0.0
    for _ in range(octaves):
        kx, ky = max(2, round(TILE / cx)), max(2, round(TILE / cy))
        if max(kx, ky) > N // 2:
            break
        base = np.pad(r.standard_normal((ky, kx)).astype(np.float32), 3, mode='wrap')
        y, x = (np.arange(N) + 0.5) * ky / N + 2.5, (np.arange(N) + 0.5) * kx / N + 2.5
        out += amp * ndimage.map_coordinates(base, np.meshgrid(y, x, indexing='ij'), order=3, mode='nearest')
        total += amp * amp
        amp *= rough
        cx, cy = cx / 2.1, cy / 2.1
    return out / (total ** 0.5 * 1.6)


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def courses(r):
    """[(y0, y1, [(x0, x1, y0, y1)])] in m, y downwards: the stones of every course; none ends right over a joint."""
    H = r.uniform(0.145, 0.215, 13)
    Y = np.concatenate([[0], np.cumsum(H)]) * TILE / H.sum()
    stones, before = [], np.array([-9.0])
    for c in range(len(H)):
        best = None
        for _ in range(400):
            w = r.uniform(0.19, 0.45, 40)
            k = int(np.searchsorted(np.cumsum(w), TILE)) + 1
            w = w[:k] * TILE / w[:k].sum()
            x = (np.cumsum(w) + r.uniform(0, TILE)) % TILE
            d = np.abs((x[:, None] - before[None] + TILE / 2) % TILE - TILE / 2).min()
            if best is None or d > best[0]:
                best = (d, np.sort(x))
            if d > 0.055:
                break
        x = best[1]
        before = x
        for a, b in zip(x, np.concatenate([x[1:], [x[0] + TILE]])):
            y0, y1 = Y[c], Y[c + 1]
            if y1 - y0 > 0.17 and r.random() < 0.16:      # two flat ones in the place of one
                m = y0 + (y1 - y0) * r.uniform(0.42, 0.58)
                stones += [(a, b, y0, m), (a, b, m, y1)]
            else:
                stones.append((a, b, y0, y1))
    return stones


def main():
    r = np.random.default_rng(20)
    stones = courses(r)
    yy, xx = np.meshgrid((np.arange(N) + 0.5) * PX, (np.arange(N) + 0.5) * PX, indexing='ij')
    wx, wy = xx + 0.006 * noise(0.16, 1), yy + 0.005 * noise(0.22, 2)     # no edge is quite straight
    fray = 0.0035 * noise(0.035, 3)
    d = np.full((N, N), -1.0, np.float32)                                   # m inside the nearest stone's edge
    who = np.zeros((N, N), np.int32)
    for i, (x0, x1, y0, y1) in enumerate(stones):
        half, lean = r.uniform(0.005, 0.0085, 4), r.uniform(-0.02, 0.02, 4)
        cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
        dx, dy = (wx - cx + TILE / 2) % TILE - TILE / 2, (wy - cy + TILE / 2) % TILE - TILE / 2
        a, b = (x1 - x0) / 2, (y1 - y0) / 2
        e = np.minimum(np.minimum(a - half[0] + lean[0] * dy + dx, a - half[1] + lean[1] * dy - dx),
                       np.minimum(b - half[2] + lean[2] * dx + dy, b - half[3] + lean[3] * dx - dy))
        q = np.maximum(0.018 - np.maximum(e, 0), 0)                         # (rounded corners: both edges near)
        ex, ey = np.minimum(a - half[0] + dx, a - half[1] - dx), np.minimum(b - half[2] + dy, b - half[3] - dy)
        round_ = 0.016 - np.hypot(np.maximum(0.016 - ex, 0), np.maximum(0.016 - ey, 0))
        e = np.where(q > 0, np.minimum(e, round_), e)
        m = e > d
        d[m], who[m] = e[m], i
    d = d + fray
    n = len(stones)
    stone = smooth(-0.0015, 0.0022, d)

    # relief in m: rough faces, a little tilted, standing 2 to 7 mm before the mortar
    out, tx, ty = r.uniform(0.002, 0.007, n), r.normal(0, 0.014, n), r.normal(0, 0.018, n)
    cx, cy = np.array([(s[0] + s[1]) / 2 for s in stones]), np.array([(s[2] + s[3]) / 2 for s in stones])
    dx, dy = (xx - cx[who] + TILE / 2) % TILE - TILE / 2, (yy - cy[who] + TILE / 2) % TILE - TILE / 2
    chip = noise((0.09, 0.05), 4, 0.62, 5)
    face = out[who] + tx[who] * dx + ty[who] * dy + 0.0024 * (np.abs(chip) * 1.5 - 0.6) + 0.0006 * noise(0.014, 5, 0.6, 3)
    face = face * smooth(-0.001, 0.016, d) ** 0.7
    mortar = 0.0018 * noise(0.05, 6, 0.6, 4) - 0.0015 + 0.004 * smooth(0.55, 1.2, noise(0.3, 7))   # smeared over the edges in places
    h = mortar * (1 - stone) + np.maximum(face, mortar * 0.6) * stone

    # colour, linear
    light = np.exp(r.normal(0, 0.27, n))
    kind = r.random(n)
    tint = np.ones((n, 3))
    tint[kind < 0.17] = [1.085, 0.985, 0.90]                                # brown
    tint[(kind >= 0.17) & (kind < 0.45)] = [0.98, 1.0, 1.03]                # bluish
    tint[(kind >= 0.45) & (kind < 0.65)] = [1.025, 1.005, 0.955]
    tint = tint * r.normal(1, 0.007, (n, 3))
    grain = 1 + 0.16 * noise(0.10, 8, 0.7, 5) + 0.10 * noise(0.012, 9, 0.8, 3)
    alb = 0.165 * light[who][..., None] * tint[who] * grain[..., None]
    lime = smooth(0.15, 1.3, noise((0.6, 0.34), 10, 0.62, 5) + 0.75 * (r.random(n)[who] - 0.6)) * (0.45 + 0.55 * smooth(-0.6, 0.6, noise(0.03, 11, 0.8, 4)))
    alb = alb + (np.array([0.40, 0.395, 0.375]) - alb) * (0.62 * lime)[..., None]
    soot = smooth(0.1, 1.0, noise((0.35, 0.6), 12, 0.6, 4))
    alb = alb * (1 - 0.34 * soot)[..., None]
    lay = np.array([0.232, 0.224, 0.203]) * (1 + 0.16 * noise(0.07, 13, 0.7, 4) + 0.10 * noise(0.012, 14, 0.7, 2))[..., None] * (1 - 0.30 * soot)[..., None]
    alb = lay * (1 - stone)[..., None] + alb * stone[..., None]
    low = ndimage.gaussian_filter(h, 5, mode='wrap') - h                    # dirt lies in the hollows
    ao = np.clip(1 - 55 * np.maximum(low, 0), 0.35, 1)
    alb = alb * (0.72 + 0.28 * ao)[..., None]
    alb = np.clip(alb * (MEAN / alb.mean()), 0.012, 0.75)

    gy, gx = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * PX), (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * PX)
    nrm = np.stack([-gx, gy, np.ones_like(h)], -1)                          # OpenGL: +Y up, the rows go down
    nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
    rough = np.clip(0.90 + 0.05 * (1 - stone) - 0.05 * smooth(0, 1, chip) * stone, 0, 1)

    os.makedirs(OUT, exist_ok=True)
    s = np.where(alb <= 0.0031308, alb * 12.92, 1.055 * np.power(alb, 1 / 2.4) - 0.055)
    put = lambda a, size, name, q: Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((size, size), Image.LANCZOS).save(os.path.join(OUT, name), quality=q, method=6)
    put(s, N, 'albedo.webp', 80)
    put(nrm * 0.5 + 0.5, 768, 'normal.webp', 82)
    put(np.stack([ao, rough, np.zeros_like(ao)], -1), 512, 'orm.webp', 80)
    with open(os.path.join(OUT, 'source.json'), 'w') as f:
        json.dump({'name': 'Coursed squared rubble (old retaining walls)', 'source': 'procedural (pipeline/walls/textures.py)', 'url': '', 'license': 'CC0-1.0',
                   'author': 'Lausanne Ride', 'maps': ['albedo', 'normal', 'orm'], 'tileMetres': TILE, 'meanAlbedo': [round(float(alb[..., k].mean()), 4) for k in range(3)],
                   'notes': 'courses of 14-22 cm, stones of 19-45 cm, flush grey mortar; a course ends at the upper and lower edge'}, f, indent=1)
        f.write('\n')
    print(n, 'stones;', {k: os.path.getsize(os.path.join(OUT, k)) // 1024 for k in ('albedo.webp', 'normal.webp', 'orm.webp')}, 'KB')


if __name__ == '__main__':
    main()
