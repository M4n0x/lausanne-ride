#!/usr/bin/env python3
"""Procedural PBR sets for the hero-lakeside models (our own work, CC0).

  .venv/bin/python pipeline/hero-lakeside/textures.py

Writes public/data/materials/hero-lakeside-{rubble,marble,brick}/ (albedo.webp sRGB, normal.webp OpenGL, orm.webp
AO/roughness/metalness, source.json with "maps", "tileMetres" and "meanAlbedo" = the linear mean of the albedo map,
which the layer divides the vertex colours by, so a vertex colour is the real albedo).
- rubble: random rubble masonry (the tuff/limestone base of the Tour Haldimand, the park's retaining walls):
  irregular rounded stones 0.15-0.55 m, deep recessed mortar, pitted surfaces, moss in the joints.
- marble: white marble cladding (Musée Olympique): square 0.9 m panels with fine open joints, soft grey veining,
  per-panel tone, polished-honed roughness.
- brick: the MCBA's pale grey brick (Barozzi Veiga, 2019): 0.24 × 0.068 m bricks in running bond, 12.5 courses to
  the metre, pale flush joints (run: textures.py brick; the tile's two sides differ: PBR.brick in layout.js).
All are neutral (near-grey) so vertex colours give the tone. Seamless tiles.
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage

ROOT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'data', 'materials')
N = 1024


def noise(n, scales, amps, seed=0):
    r = np.random.default_rng(seed)
    out = np.zeros((n, n), np.float32)
    for s, a in zip(scales, amps):
        k = max(2, n // s)
        base = r.standard_normal((k, k)).astype(np.float32)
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
    nx, ny, nz = -gx * strength, gy * strength, np.ones_like(h)
    L = np.sqrt(nx * nx + ny * ny + nz * nz)
    return np.stack([nx / L, ny / L, nz / L], -1) * 0.5 + 0.5


def save(name, alb_lin, nrm, ao, rough, meta):
    d = os.path.join(ROOT, name)
    os.makedirs(d, exist_ok=True)
    a8 = (to_srgb(alb_lin) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a8).save(os.path.join(d, 'albedo.webp'), quality=82, method=6)
    Image.fromarray((np.clip(nrm, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(d, 'normal.webp'), quality=85, method=6)
    orm = np.stack([ao, rough, np.zeros_like(ao)], -1)
    Image.fromarray((np.clip(orm, 0, 1) * 255 + 0.5).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(os.path.join(d, 'orm.webp'), quality=85, method=6)
    # mean of what the GPU sees (decoded sRGB → linear)
    back = np.asarray(Image.open(os.path.join(d, 'albedo.webp')).convert('RGB')).astype(np.float64) / 255
    lin = np.where(back <= 0.04045, back / 12.92, ((back + 0.055) / 1.055) ** 2.4)
    src = {
        'name': meta['name'], 'source': 'procedural (pipeline/hero-lakeside/textures.py)', 'url': '', 'license': 'CC0-1.0',
        'author': 'Ça monte (hero-lakeside agent)', 'maps': ['albedo', 'normal', 'orm'], 'tileMetres': meta['tile'],
        'meanAlbedo': [round(float(v), 4) for v in lin.reshape(-1, 3).mean(0)], 'notes': meta['notes'],
    }
    json.dump(src, open(os.path.join(d, 'source.json'), 'w'), indent=1)
    sz = sum(os.path.getsize(os.path.join(d, f)) for f in os.listdir(d))
    print(name, src['meanAlbedo'], f'{sz} bytes')


def rubble():
    """Voronoi stones (wrap-around) with rounded tops, recessed mortar."""
    tile = 2.0
    r = np.random.default_rng(1825)
    n = N
    # jittered points, denser for smaller stones
    pts = []
    g = 9
    for i in range(g):
        for j in range(g):
            for _ in range(2 if r.random() < 0.55 else 1):
                pts.append(((i + r.random()) / g, (j + r.random()) / g))
    pts = np.array(pts) * n
    # stretch stones horizontally a little (bedded rubble)
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    d1 = np.full((n, n), 1e9, np.float32)
    d2 = np.full((n, n), 1e9, np.float32)
    lab = np.zeros((n, n), np.int32)
    for k, (px, py) in enumerate(pts):
        dx = np.abs(xx - px); dx = np.minimum(dx, n - dx)
        dy = np.abs(yy - py); dy = np.minimum(dy, n - dy)
        d = np.sqrt((dx * 0.8) ** 2 + (dy * 1.15) ** 2)
        m = d < d1
        d2 = np.where(m, d1, np.minimum(d2, d))
        lab = np.where(m, k, lab)
        d1 = np.where(m, d, d1)
    edge = (d2 - d1)  # px to the joint
    wob = noise(n, [64, 16], [3.0, 1.2], 3)
    e = edge + wob
    mortar = np.clip(1 - (e - 4) / 5, 0, 1)  # 1 in the joint
    # stone dome profile + pitting (tuff)
    dome = np.sin(np.clip(e / 34, 0, 1) * np.pi / 2) ** 0.8
    pits = noise(n, [6, 3], [0.5, 0.35], 7)
    pitm = np.clip(-pits - 0.45, 0, 1)
    h = dome * (1 - mortar) * 1.0 + noise(n, [32, 8], [0.12, 0.08], 5) - pitm * 0.25 - mortar * 0.35
    tone = r.uniform(0.82, 1.18, len(pts))[lab]
    warm = r.uniform(-0.04, 0.05, len(pts))[lab]
    base = 0.36 * tone * (1 + noise(n, [48, 12], [0.06, 0.05], 9))
    base = base * (1 - pitm * 0.35) * (0.62 + 0.38 * dome)
    alb = np.stack([base * (1 + warm), base, base * (1 - warm * 1.4)], -1)
    mort = np.array([0.20, 0.19, 0.17])
    moss = np.clip(noise(n, [96, 24], [0.9, 0.4], 11) - 0.6, 0, 1) * mortar
    mortc = mort * (1 - moss[..., None]) + np.array([0.08, 0.10, 0.05]) * moss[..., None]
    alb = alb * (1 - mortar[..., None]) + mortc * mortar[..., None]
    nrm = normal_from_height(h, 9.0)
    ao = np.clip(0.55 + 0.45 * (1 - mortar) * (0.6 + 0.4 * dome) - pitm * 0.2, 0, 1)
    rough = np.clip(0.86 + 0.08 * mortar + noise(n, [16], [0.03], 2), 0, 1)
    save('hero-lakeside-rubble', alb, nrm, ao, rough, {'name': 'Random rubble masonry (Tour Haldimand base, park walls)', 'tile': tile,
         'notes': 'stones 0.15-0.55 m, recessed mortar with moss, pitted tuff-like faces; neutral tone (vertex colours give the stone)'})


def marble():
    tile = 3.6  # 4 × 4 panels of 0.9 m
    n = N
    p = n // 4
    yy, xx = np.mgrid[0:n, 0:n]
    lab = (yy // p) * 4 + (xx // p)
    r = np.random.default_rng(1993)
    gx, gy = xx % p, yy % p
    jd = np.minimum(np.minimum(gx, p - 1 - gx), np.minimum(gy, p - 1 - gy)).astype(np.float32)
    joint = np.clip(1 - (jd - 0.5) / 1.6, 0, 1)
    # veining: warped sine bands, direction per panel
    ang = r.uniform(-0.9, 0.9, 16)[lab]
    w = noise(n, [128, 48], [5.0, 1.5], 21)
    u = (xx * np.cos(ang) + yy * np.sin(ang)) / n * 9 + w * 0.6
    veins = np.clip(1 - np.abs(np.sin(u * np.pi)) * 7, 0, 1) ** 2
    veins2 = np.clip(1 - np.abs(np.sin((u * 2.7 + w * 0.3) * np.pi)) * 12, 0, 1) ** 2 * 0.5
    cloud = noise(n, [96, 32], [0.035, 0.02], 23)
    tone = r.uniform(0.93, 1.03, 16)[lab]
    base = 0.78 * tone * (1 + cloud) - 0.07 * veins - 0.03 * veins2
    alb = np.stack([base * 1.005, base, base * 0.985], -1)
    alb = alb * (1 - joint[..., None] * 0.55)
    h = -joint * 0.6 + noise(n, [8], [0.02], 25)
    nrm = normal_from_height(h, 6.0)
    ao = np.clip(1 - joint * 0.45, 0, 1)
    rough = np.clip(0.32 + 0.1 * veins + 0.4 * joint + noise(n, [24], [0.04], 27), 0, 1)
    save('hero-lakeside-marble', alb, nrm, ao, rough, {'name': 'White marble cladding (Musée Olympique)', 'tile': tile,
         'notes': 'square 0.9 m panels, open joints, soft grey veining; honed finish'})


def brick():
    """Running bond after a frontal photograph of the front (2019), laid flat with its camera: 0.25 m from joint to joint, courses of 0.0801 m, joints 1.2 cm broad, flush, paler than the brick by three quarters
    and here and there smeared over it."""
    per, rows = 12, 36
    tile = [3.0, 2.8836]
    n = N
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    mx, my = tile[0] / n, tile[1] / n                    # metres per pixel
    # the edges of the bricks waver by some millimetres
    wx, wy = noise(n, [24, 8], [0.0011, 0.0008], 41), noise(n, [24, 8], [0.0012, 0.0008], 43)
    X, Y = (xx + 0.5) * mx + wx, (n - yy - 0.5) * my + wy  # up from the lower edge, as the wall's own height
    c, b = tile[1] / rows, tile[0] / per
    row = np.floor(Y / c).astype(np.int32) % rows
    off = (row % 2) * 0.5
    u = X / b + off
    lab = row * per + np.floor(u).astype(np.int32) % per
    gy, gx = (Y / c) % 1.0 * c, (u % 1.0) * b
    edge = np.minimum(np.minimum(gy, c - gy) - 0.0062, np.minimum(gx, b - gx) - 0.0055)  # metres into the brick
    joint = np.clip(0.5 - edge / (1.6 * mx), 0, 1)
    r = np.random.default_rng(2019)
    k = rows * per
    tone = (1.02 + 0.06 * r.standard_normal(k) - 0.12 * (r.random(k) < 0.2)).clip(0.76, 1.18)[lab]
    warm = r.uniform(-0.009, 0.013, k)[lab]
    grain = noise(n, [48, 10, 4], [0.025, 0.035, 0.04], 31)
    base = 0.44 * tone * (1 + grain)
    alb = np.stack([base * (1 + warm), base, base * (1 - warm * 1.2)], -1)
    # mortar: smeared, so that the joint is stronger in one place than in another and a film of it lies on the bricks beside it
    film = np.clip(0.62 + noise(n, [160, 64], [0.26, 0.16], 37), 0.22, 1.0)
    near = np.clip(1 - np.maximum(edge, 0) / 0.012, 0, 1) * 0.22 * film
    cover = np.maximum(joint * (0.35 + 0.65 * film), near)
    mort = np.array([0.79, 0.775, 0.74]) * (1 + 0.5 * grain[..., None])
    alb = alb * (1 - cover[..., None]) + mort * cover[..., None]
    h = 0.5 * np.clip(edge / 0.006, 0, 1) + noise(n, [16, 4], [0.06, 0.05], 33)
    nrm = normal_from_height(h, 2.6)
    ao = np.clip(1 - joint * 0.12, 0, 1)
    rough = np.clip(0.9 + noise(n, [16], [0.03], 35), 0, 1)
    save('hero-lakeside-brick', alb, nrm, ao, rough, {'name': 'Pale grey brick (MCBA, Plateforme 10)', 'tile': tile,
         'notes': '0.24 x 0.068 m bricks in running bond, 12.5 courses to the metre, pale flush joints; neutral tone'})


if __name__ == '__main__':
    import sys
    want = sys.argv[1:] or ['rubble', 'marble', 'brick']
    for k in want:
        globals()[k]()
