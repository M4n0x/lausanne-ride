#!/usr/bin/env python3
"""Procedural PBR sets for the Place Saint-François hero models (our own work, CC0).

  .venv/bin/python pipeline/hero-stfrancois/textures.py

Writes public/data/materials/hero-stfrancois-{ashlar,molasse,slate}/ (albedo.webp sRGB, normal.webp OpenGL,
orm.webp AO/roughness/metalness, source.json with "maps" and "meanAlbedo" = linear mean of the albedo map, which
the layer divides the vertex colours by). Tiles are seamless; texel scale is given in source.json ("tileMetres").
- ashlar: limestone ashlar, 0.5 m courses, blocks 0.8-1.6 m, fine joints, tooled surface, per-block tone
- molasse: grey-green molasse sandstone ashlar, irregular courses 0.32-0.48 m, yellowish and grey blocks, weathering
- slate: rectangular natural slates, 0.115 m exposure, 0.24 m wide, staggered, blue-grey with variation
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'materials')
rng = np.random.default_rng(1903)


def noise(n, scales, amps, seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32)
    for s, a in zip(scales, amps):
        k = max(2, n // s)
        base = r.standard_normal((k, k)).astype(np.float32)
        # seamless: wrap-pad then zoom
        big = ndimage.zoom(np.pad(base, 2, mode='wrap'), n / k, order=3)
        o = int(2 * n / k)
        out += a * big[o:o + n, o:o + n]
    return out


def to_srgb(lin):
    lin = np.clip(lin, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * np.power(lin, 1 / 2.4) - 0.055)


def normal_from_height(h, strength):
    gy, gx = np.gradient(np.pad(h, 1, mode='wrap'))
    gx, gy = gx[1:-1, 1:-1], gy[1:-1, 1:-1]
    nx, ny, nz = -gx * strength, gy * strength, np.ones_like(h)  # OpenGL: +Y up (image rows go down)
    L = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / L, ny / L, nz / L], -1) * 0.5 + 0.5


def blocks(n, courses, lengths, seed, jitter_course=0.0):
    """Label image of staggered blocks: rows of variable height, blocks of variable length (seamless)."""
    r = np.random.default_rng(seed)
    lab = np.zeros((n, n), np.int32)
    edge = np.zeros((n, n), np.float32)  # distance to the nearest joint (px)
    ys = [0]
    while ys[-1] < n:
        ys.append(ys[-1] + courses * (1 + jitter_course * (r.random() * 2 - 1)))
    ys = np.array(ys) * n / ys[-1]  # scale rows to fit exactly (seamless vertically)
    bid = 0
    yy = np.arange(n)
    for i in range(len(ys) - 1):
        y0, y1 = int(round(ys[i])), int(round(ys[i + 1]))
        xs = [r.random() * lengths[1]]
        while xs[-1] < xs[0] + n:
            xs.append(xs[-1] + lengths[0] + r.random() * (lengths[1] - lengths[0]))
        span = xs[-1] - xs[0]
        xs = [xs[0] + (x - xs[0]) * n / span for x in xs]  # exact wrap
        for j in range(len(xs) - 1):
            a, b = xs[j], xs[j + 1]
            cols = (np.arange(int(np.floor(a)), int(np.ceil(b)))) % n
            lab[y0:y1, cols] = bid
            bid += 1
    # joint distance
    jx = lab != np.roll(lab, 1, 1)
    jy = lab != np.roll(lab, 1, 0)
    joints = jx | jy
    edge = ndimage.distance_transform_edt(~joints).astype(np.float32)
    return lab, edge, bid


def save(name, alb_lin, nrm, ao, rough, meta):
    d = os.path.join(ROOT, name)
    os.makedirs(d, exist_ok=True)
    a8 = (to_srgb(alb_lin) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a8).save(os.path.join(d, 'albedo.webp'), quality=82, method=6)
    Image.fromarray((np.clip(nrm, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(d, 'normal.webp'), quality=85, method=6)
    orm = np.stack([ao, rough, np.zeros_like(ao)], -1)
    Image.fromarray((np.clip(orm, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(d, 'orm.webp'), quality=85, method=6)
    lin = np.power((a8.astype(np.float32) / 255 + 0.055) / 1.055, 2.4)
    mean = [round(float(lin[..., k].mean()), 4) for k in range(3)]
    src = {'name': meta['name'], 'source': 'procedural (pipeline/hero-stfrancois/textures.py)', 'url': '', 'license': 'CC0-1.0',
           'author': 'ca-monte hero-stfrancois agent', 'maps': ['albedo', 'normal', 'orm'], 'meanAlbedo': mean,
           'tileMetres': meta['tile'], 'notes': meta['notes']}
    json.dump(src, open(os.path.join(d, 'source.json'), 'w'), indent=1)
    size = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d))
    print(name, 'mean', mean, 'bytes', size)


def ashlar():
    n, tile = 1024, 3.0
    px = n / tile
    lab, edge, nb = blocks(n, 0.5 * px, (0.8 * px, 1.6 * px), 11)
    tone = rng.normal(0, 0.045, nb + 1).astype(np.float32)[lab]
    grain = noise(n, [256, 64, 16, 4], [0.05, 0.035, 0.03, 0.02], 2)
    stain = noise(n, [3, 2], [0.06, 0.04], 3)
    base = 0.5 * (1 + tone + grain + stain)
    joint = np.clip(edge / 2.2, 0, 1)
    alb = base * (0.72 + 0.28 * joint)
    alb3 = np.stack([alb * 1.0, alb * 0.985, alb * 0.95], -1)
    # height: flat faces with a small chamfer, tooled micro-relief
    h = np.minimum(edge, 4.0) / 4.0 * 1.0 + noise(n, [64, 16, 4], [0.05, 0.08, 0.06], 4)
    nrm = normal_from_height(h, 2.2)
    ao = 0.55 + 0.45 * np.clip(edge / 3.0, 0, 1)
    rough = np.clip(0.82 + noise(n, [32, 8], [0.05, 0.03], 5), 0, 1)
    save('hero-stfrancois-ashlar', alb3, nrm, ao, rough, {'name': 'Limestone ashlar (Place Saint-François palaces)', 'tile': tile,
         'notes': '0.5 m courses, 0.8-1.6 m blocks, neutral albedo (vertex colours give the real limestone tone)'})


def molasse():
    n, tile = 1024, 3.0
    px = n / tile
    lab, edge, nb = blocks(n, 0.4 * px, (0.5 * px, 1.15 * px), 21, jitter_course=0.2)
    r = np.random.default_rng(5)
    tone = r.normal(0, 0.06, nb + 1).astype(np.float32)
    warm = (r.random(nb + 1) < 0.22).astype(np.float32) * r.uniform(0.04, 0.12, nb + 1)  # yellowish blocks
    tone_i, warm_i = tone[lab], warm[lab]
    grain = noise(n, [128, 32, 8, 3], [0.06, 0.05, 0.04, 0.03], 6)
    weather = noise(n, [4, 2], [0.07, 0.05], 7)
    base = 0.5 * (1 + tone_i + grain + weather)
    joint = np.clip(edge / 2.5, 0, 1)
    alb = base * (0.7 + 0.3 * joint)
    alb3 = np.stack([alb * (1 + warm_i * 1.2), alb * (1 + warm_i * 0.7), alb * (1 - warm_i * 0.6)], -1)
    # sandstone erodes: rounded block edges, pitted faces
    h = np.minimum(edge, 6.0) / 6.0 + noise(n, [32, 8, 3], [0.12, 0.1, 0.08], 8)
    nrm = normal_from_height(h, 2.6)
    ao = 0.5 + 0.5 * np.clip(edge / 4.0, 0, 1)
    rough = np.clip(0.9 + noise(n, [16], [0.04], 9), 0, 1)
    save('hero-stfrancois-molasse', alb3, nrm, ao, rough, {'name': 'Molasse sandstone ashlar (Église Saint-François)', 'tile': tile,
         'notes': 'irregular 0.32-0.48 m courses, 0.5-1.15 m blocks, ~22% yellowish blocks; neutral grey-green comes from vertex colours'})


def slate():
    n, tile = 1024, 2.0
    px = n / tile
    exp = 0.115 * px
    rows = int(round(n / exp)); exp = n / rows
    w = 0.24 * px
    cols = int(round(n / w)); w = n / cols
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    row = np.floor(yy / exp).astype(np.int32)
    off = (row % 2) * 0.5 * w
    col = np.floor(((xx + off) % n) / w).astype(np.int32)
    sid = row * (cols + 1) + col
    r = np.random.default_rng(12)
    tone = r.normal(0, 0.07, sid.max() + 1).astype(np.float32)[sid]
    fy = (yy % exp) / exp  # 0 at the top of the visible part, 1 at the slate's lower edge (image rows go down)
    fx = ((xx + off) % w) / w
    grain = noise(n, [64, 16, 4], [0.04, 0.04, 0.03], 13)
    base = 0.5 * (1 + tone + grain)
    gap = np.clip(np.minimum(fx, 1 - fx) * w / 1.2, 0, 1)
    edge_dark = 1 - 0.35 * np.clip((fy - 0.88) / 0.12, 0, 1)
    alb = base * (0.6 + 0.4 * gap) * edge_dark
    alb3 = np.stack([alb * 0.96, alb * 0.99, alb * 1.06], -1)
    h = fy * 1.0 + noise(n, [16, 4], [0.05, 0.04], 14)  # each course thickens towards its lower edge
    h = h - 0.6 * (1 - gap)
    nrm = normal_from_height(h * 3.0, 1.2)
    ao = np.clip(0.55 + 0.45 * np.minimum(1, (1 - fy) * 4 + 0.2) * (0.6 + 0.4 * gap), 0, 1)
    rough = np.clip(0.62 + noise(n, [8], [0.06], 15) + 0.1 * tone, 0, 1)
    save('hero-stfrancois-slate', alb3, nrm, ao, rough, {'name': 'Natural slate roofing (Place Saint-François mansards)', 'tile': tile,
         'notes': '0.115 m exposure, 0.24 m wide slates, half-bond; v runs up the slope'})


if __name__ == '__main__':
    ashlar(); molasse(); slate()
