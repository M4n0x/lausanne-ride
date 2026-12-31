#!/usr/bin/env python3
"""Leaf-cluster atlas from CC0 scans: 4 x 3 tiles of 384 px.
Tiles 0-8 = leaf clusters in species order (src/world/trees/format.js), 11 = an opaque patch that wood vertices point at.
Barks: barks.py."""
import json, math, pathlib
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/data/materials/trees-foliage'
RAW = ROOT / 'data-raw/trees/cc0'
T, SS = 384, 3
rng = np.random.default_rng(11)

def rot(pts, a, cx, cy, s):
    c, si = math.cos(a), math.sin(a)
    return [(cx + (x * c - y * si) * s, cy + (x * si + y * c) * s) for x, y in pts]

def scans(n):
    """The single leaves / sprigs of an ambientCG LeafSet, cut out of the atlas by their opacity."""
    d = RAW / f'LeafSet{n}'
    col = np.asarray(Image.open(next(d.glob('*_Color.png'))).convert('RGB'))
    alpha = np.asarray(Image.open(next(d.glob('*_Opacity.png'))).convert('L'))
    lab, count = ndi.label(ndi.binary_dilation(alpha > 100, iterations=3))
    out = []
    for i, sl in enumerate(ndi.find_objects(lab), start=1):
        a = np.where(lab[sl] == i, alpha[sl], 0)
        if (a > 128).sum() < 1500:
            continue
        im = Image.fromarray(np.dstack([col[sl], a]).astype(np.uint8), 'RGBA')
        if im.width > im.height * 1.3:   # sprigs scanned lying down: stand them up (tip first)
            im = im.rotate(90, expand=True)
        out.append(im)
    return out

def stamp(canvas, leaf, x, y, size, angle, k):
    """Paste one scanned leaf, `size` = its length in px, centred at (x, y), brightness k."""
    f = size / max(leaf.size)
    im = leaf.resize((max(2, int(leaf.width * f)), max(2, int(leaf.height * f))), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32)
    a[..., :3] *= k
    im = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA').rotate(angle, expand=True, resample=Image.BICUBIC)
    canvas.alpha_composite(im, (int(x - im.width / 2), int(y - im.height / 2)))

NEEDLES = {'tuft': (46, .5, 1), 'rosette': (15, .2, 7)}      # needles a point, how long (of the cluster), points a twig
NEEDLE = (96, 122, 92)

def compose(im, leaves, kind, count, size):
    S = T * SS
    c = S / 2
    d = ImageDraw.Draw(im)
    pick = lambda: leaves[int(rng.integers(len(leaves)))]
    for i in range(7):   # twigs
        a = i / 7 * 2 * math.pi + rng.uniform(-.3, .3)
        d.line([(c, c), (c + math.cos(a) * S * .34, c + math.sin(a) * S * .34)], fill=(70, 58, 40, 255), width=SS)
    room = .48 - size * .5      # how far from the middle a cluster may begin (of the tile)
    if kind in NEEDLES:         # so that no needle is cut off by the edge of the tile
        n, spread, dots = NEEDLES[kind]
        room = (.49 - size * 1.05 * ((dots > 1) * .5 + spread * 1.1)) / 1.12
    for i in range(count):
        a = rng.uniform(0, 2 * math.pi)
        rr = math.sqrt(rng.uniform(0, 1)) * S * room * (1 + .12 * math.sin(a * 5))
        x, y = c + math.cos(a) * rr, c + math.sin(a) * rr
        k = .55 + .6 * (i / count) * rng.uniform(.8, 1.2)   # earlier leaves lie in the shade of later ones
        ang = -math.degrees(a) - 90 + rng.uniform(-60, 60)
        s = S * size * rng.uniform(.7, 1.05)
        if kind == 'palmate':   # horse chestnut: 6 leaflets around the stalk
            for j in range(6):
                b = math.radians(ang) + j * math.pi / 3
                L = s * (1 - .25 * abs(j - 2.5) / 2.5)
                stamp(im, pick(), x - math.sin(b) * L * .45, y - math.cos(b) * L * .45, L, math.degrees(b), k)
        elif kind == 'fir':
            stamp(im, pick(), x, y, s, math.degrees(math.atan2(-math.cos(a), -math.sin(a))) + rng.uniform(-25, 25), k)
        elif kind in NEEDLES:   # pine: long needles from one point; cedar: a twig with a rosette of short ones every few centimetres
            for j in range(dots):
                q = s * (j / (dots - 1) - .5) if dots > 1 else 0
                px, py = x + math.sin(math.radians(ang)) * q, y + math.cos(math.radians(ang)) * q
                for b in rng.uniform(0, 2 * math.pi, n):
                    L, f = s * spread * rng.uniform(.65, 1.1), k * rng.uniform(.8, 1.2)
                    d.line([(px, py), (px + math.cos(b) * L, py + math.sin(b) * L)], fill=(*(min(255, int(v * f)) for v in NEEDLE), 255), width=SS + 1)
        else:
            stamp(im, pick(), x, y, s, ang, k)

# species order: target mean leaf colour (sRGB) = olive / blue-green, linear albedo about 0.08-0.11
LEAVES = [('010', 'leaf', (92, 108, 66), 200, .11), ('004', 'leaf', (84, 106, 64), 300, .085), ('014', 'palmate', (70, 92, 54), 70, .115),
          ('010', 'leaf', (82, 102, 60), 230, .095), ('001', 'leaf', (102, 118, 74), 290, .068), ('004', 'leaf', (90, 110, 68), 290, .072),
          ('019', 'fir', (52, 74, 56), 170, .2), ('019', 'tuft', (70, 90, 68), 145, .15), ('019', 'rosette', (70, 90, 69), 145, .17)]

def leaf_tile(spec):
    n, kind, target, count, size = spec
    im = Image.new('RGBA', (T * SS, T * SS), (0, 0, 0, 0))
    compose(im, scans(n), kind, count, size)
    a = np.asarray(im.resize((T, T), Image.LANCZOS)).astype(np.float32)
    solid = a[..., 3] > 128
    a[..., :3] = np.clip(a[..., :3] * (np.array(target) / a[..., :3][solid].mean(0)), 0, 255)
    # the per-channel gain that greens the leaves turns brown twigs and stalks violet: keep wood olive-brown
    # (w23: not the bluish ones of the conifers: that rule had painted the tips of the cedars' twigs brown, and the tree looked like camouflage)
    wood = a[..., 1] < (a[..., 0] if n == '019' else np.maximum(a[..., 0], a[..., 2])) * 1.04
    lum = a[..., :3] @ np.array([0.3, 0.55, 0.15])
    a[..., :3] = np.where(wood[..., None], lum[..., None] * np.array([1.08, 1.0, 0.68]), a[..., :3])
    return finish(a)

def finish(a):
    # bleed leaf colour into the transparent texels so mipmaps have no dark fringe
    idx = ndi.distance_transform_edt(~(a[..., 3] > 128), return_distances=False, return_indices=True)
    a[..., :3] = a[..., :3][idx[0], idx[1]]
    return Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGBA')

def main():
    tiles = [leaf_tile(spec) for spec in LEAVES]
    tiles += [Image.new('RGBA', (T, T), (80, 104, 48, 0))] * 2 + [Image.new('RGBA', (T, T), (80, 104, 48, 255))]
    atlas = Image.new('RGBA', (4 * T, 3 * T), (80, 104, 48, 0))
    for i, t in enumerate(tiles):
        atlas.paste(t, ((i % 4) * T, (i // 4) * T))
    OUT.mkdir(parents=True, exist_ok=True)
    atlas.save(OUT / 'albedo.webp', quality=82, alpha_quality=80, method=6, exact=True)
    (OUT / 'source.json').write_text(json.dumps({'name': 'trees-foliage', 'source': 'composed by pipeline/trees/textures.py from ambientCG LeafSet001/004/010/014/019 (all CC0)',
        'url': 'https://ambientcg.com', 'license': 'CC0-1.0', 'author': 'ambientCG, Ça monte',
        'maps': ['albedo']}, indent=1))  # src/core/pbr.js only requests the maps listed here
    print((OUT / 'albedo.webp').stat().st_size, 'bytes')

if __name__ == '__main__':
    main()
