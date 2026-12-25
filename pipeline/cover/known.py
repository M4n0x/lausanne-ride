#!/usr/bin/env python3
"""What the map and the game already know about the ground, on the 0.25 m grid of features.py -> COVER_WORK/{drawn,built,wet,osm}.u8

drawn  1 street, pavement, path (surfaces.mjs)     square  1 paved square, before lawns are cut out     built  1 houses, 2 walls, 3 tracks
wet    1 lake and basins                                          osm    class of the smallest mapped area (CODES)
top    height over the ground of what stands there, dm
"""
import gzip, json, os, pathlib, struct, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'pipeline/grass'))
from build_mask import osm_polygons                            # noqa: E402

RES, W, H = .25, 10000, 12000
WORK = os.environ.get('COVER_WORK', '')
px = lambda x, z: ((x + 1250) / RES - .5, (z + 1500) / RES - .5)
CODES = dict(none=0, grass=1, park=2, garden=3, rough=4, wood=5, bed=6, loose=7, asphalt=8, paving=9, play=10, pitch=11, sport=12, rail=13, site=14, pool=15)
LOOSE = {'gravel', 'fine_gravel', 'compacted', 'sand', 'pebblestone', 'clay', 'dirt', 'unpaved'}
STONES = {'paving_stones', 'sett', 'concrete', 'concrete:plates', 'paved', 'cobblestone', 'wood', 'unhewn_cobblestone'}


def code(t):
    lu, le, na, am, su = (t.get(k) for k in ('landuse', 'leisure', 'natural', 'amenity', 'surface'))
    layer = str(t.get('layer', '0'))
    if t.get('parking') in ('underground', 'multi-storey', 'rooftop') or t.get('location') == 'underground' or t.get('building') or (layer.lstrip('-').isdigit() and int(layer) < 0):
        return 0
    if le == 'swimming_pool' or na == 'water' or am == 'fountain': return CODES['pool']
    if le == 'track' or (le == 'pitch' and (su not in (None, 'grass') or t.get('sport') in ('tennis', 'basketball', 'boules', 'multi'))): return CODES['sport']
    if le == 'pitch': return CODES['pitch']
    if lu == 'railway': return CODES['rail']
    if lu == 'construction': return CODES['site']
    if su in LOOSE and (lu or le or na or am or t.get('highway')): return CODES['loose']
    if su in STONES and (lu or le or na or am or t.get('highway')): return CODES['paving']
    if su == 'asphalt' or am in ('parking', 'motorcycle_parking'): return CODES['asphalt'] if su in (None, 'asphalt') else 0
    if lu == 'flowerbed': return CODES['bed']
    if le == 'playground': return CODES['play']
    if lu in ('grass', 'village_green') or su == 'grass': return CODES['grass']
    if le == 'garden': return CODES['garden']
    if le == 'park' or lu in ('recreation_ground', 'cemetery'): return CODES['park']
    if lu in ('meadow', 'allotments', 'vineyard', 'farmland', 'greenfield') or na in ('grassland', 'heath'): return CODES['rough']
    if lu == 'forest' or na in ('wood', 'scrub'): return CODES['wood']
    return 0


def triangles(name, d):
    t = np.fromfile(f'{WORK}/{name}.bin', '<f4').reshape(-1, 3, 2)
    q = np.stack([(t[..., 0] + 1250) / RES - .5, (t[..., 1] + 1500) / RES - .5], -1).reshape(-1, 6)
    for r in q.tolist():
        d.polygon(r, fill=1)


def drawn():
    img = Image.new('L', (W, H)); triangles('surfaces', ImageDraw.Draw(img))
    return np.asarray(img)


def square():
    """The paved squares as they are before the lawns are cut out of them."""
    img = Image.new('L', (W, H)); d = ImageDraw.Draw(img); triangles('squares', d)
    f = ROOT / 'data-raw/roads-real/lawns.json'
    if f.exists():
        for r in json.loads(f.read_text())['lawns']:
            d.polygon([px(r[i], r[i + 1]) for i in range(0, len(r), 2)], fill=1)
    f = pathlib.Path(__file__).with_name('lawns.json')
    if f.exists():
        cut = json.loads(f.read_text())
        for g in cut['lawns'] + cut.get('beds', []):
            d.polygon([px(g[0][i], g[0][i + 1]) for i in range(0, len(g[0]), 2)], fill=1)
    return np.asarray(img)


def built():
    img = Image.new('L', (W, H)); d = ImageDraw.Draw(img)
    rail = json.loads(gzip.decompress((ROOT / 'public/data/rail/rail.json.gz').read_bytes()))
    for t in rail.get('tracks', []):
        q = np.cumsum(np.array(t['p'][:len(t['p']) // 3 * 3], float).reshape(-1, 3), 0) / 100
        d.line([px(x, z) for x, z, _ in q], fill=3, width=int(3.2 / RES))
    for line in json.loads((ROOT / 'public/data/metro/metro.json').read_text())['lines']:
        for t in line['tracks']:
            q, f = np.array(t['pts']).reshape(-1, 3), t['flags']
            for i in range(len(f) - 1):
                if f[i] & 1 and not f[i] & 2 and f[i + 1] & 1:
                    d.line([px(*q[i, :2]), px(*q[i + 1, :2])], fill=3, width=int(3.2 / RES))
    buf = gzip.decompress((ROOT / 'public/data/buildings/footprints.bin.gz').read_bytes()); o = 8
    for _ in range(struct.unpack_from('<I', buf, 4)[0]):
        n = struct.unpack_from('<I', buf, o + 12)[0]
        d.polygon([px(x, z) for x, z in np.frombuffer(buf, '<f4', 2 * n, o + 16).reshape(-1, 2)], fill=1)
        o += 16 + 8 * n
    return np.asarray(img)


def wet():
    m = json.loads((ROOT / 'public/data/water/meta.json').read_text())
    a = np.frombuffer(gzip.decompress((ROOT / 'public/data/water/mask.bin.gz').read_bytes()), np.uint8)
    sd = (a.reshape(m['rows'], m['cols']).astype(np.float32) - m['encoding']['offset']) / m['encoding']['scale']
    xs, zs = -1250 + RES * (np.arange(W) + .5), -1500 + RES * (np.arange(H) + .5)
    gi, gj = np.clip((xs - m['x0']) / m['res'], 0, m['cols'] - 1.001), np.clip((zs - m['z0']) / m['res'], 0, m['rows'] - 1.001)
    i, j = gi.astype(int), gj.astype(int); fi, fj = (gi - i).astype(np.float32), (gj - j).astype(np.float32)[:, None]
    out = np.zeros((H, W), np.uint8)
    for k in range(0, H, 1000):                                 # in bands: bilinear by hand, little memory
        J, F = j[k:k + 1000], fj[k:k + 1000]
        top = sd[J][:, i] * (1 - fi) + sd[J][:, i + 1] * fi
        bot = sd[J + 1][:, i] * (1 - fi) + sd[J + 1][:, i + 1] * fi
        out[k:k + 1000] = top * (1 - F) + bot * F > 0
    return out


def osm():
    img = Image.new('L', (W, H)); d = ImageDraw.Draw(img); order = []
    for t, rings, holes in osm_polygons():
        c = code(t)
        if c:
            area = sum(abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) for r in rings) / 2
            order.append((-area, c, rings, holes))
    for _, c, rings, holes in sorted(order, key=lambda o: o[0]):
        one = Image.new('L', (W, H)) if holes else None
        if holes:
            e = ImageDraw.Draw(one)
            for r in rings: e.polygon([px(*p) for p in r], fill=1)
            for r in holes: e.polygon([px(*p) for p in r], fill=0)
            img.paste(c, (0, 0), one.point(lambda v: v * 255))
        else:
            for r in rings: d.polygon([px(*p) for p in r], fill=c)
    return np.asarray(img)


def top():
    """Height over the ground of what stands there (trees, hedges, cars), dm: the surface of 2025 less the bare ground."""
    from PIL import Image as I
    I.MAX_IMAGE_PIXELS = None
    a = {}
    for name in ('trees/dsm/swisssurface3d-raster_2025_{}-{}_0.5_2056_5728.tif', 'swissalti3d/alti_0.5_{}_{}.tif'):
        out = np.full((H // 2, W // 2), np.nan, np.float32)
        for e in range(2537, 2540):
            for n in range(1150, 1154):
                f = ROOT / 'data-raw' / name.format(e, n)
                if not f.exists():
                    continue
                t = np.array(I.open(f), np.float32); t[t < 0] = np.nan
                c, r = (e * 1000 - 2537000) * 2, (1153250 - (n + 1) * 1000) * 2
                r0, r1, c0, c1 = max(r, 0), min(r + 2000, H // 2), max(c, 0), min(c + 2000, W // 2)
                if r1 > r0 and c1 > c0:
                    out[r0:r1, c0:c1] = t[r0 - r:r1 - r, c0 - c:c1 - c]
        a[len(a)] = out
    h = np.clip(np.nan_to_num(a[0] - a[1]) * 10, 0, 255).astype(np.uint8)
    return np.repeat(np.repeat(h, 2, 0), 2, 1)


if __name__ == '__main__':
    for name in sys.argv[1:] or ('drawn', 'square', 'built', 'wet', 'osm', 'top'):
        a = globals()[name]()
        a.tofile(f'{WORK}/{name}.u8')
        print(name, {int(k): round(float(v) / 16e4, 2) for k, v in list(zip(*np.unique(a, return_counts=True)))[:16]}, 'ha')
