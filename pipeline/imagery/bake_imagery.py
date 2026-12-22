"""Bake per-chunk aerial textures + overview + alignment proof from cached SWISSIMAGE WMTS tiles.

    .venv/bin/python -I pipeline/imagery/bake_imagery.py [--format webp] [--hi-q 72] [--lo-q 80]
    .venv/bin/python -I pipeline/imagery/bake_imagery.py --atlas-only     # only low-atlas/ + manifest.lowAtlas

Outputs (public/data/imagery/):
  low/<cx>_<cz>.webp    256 px  (~1.0 m/px) per chunk, all loaded at start
  high/<cx>_<cz>.webp   1024 px (~0.25 m/px) per chunk, streamed
  overview.webp         whole core area, north up (+ overview.json with world rect)
  low-atlas/<k>.webp    the same 256 px low-res tiles packed ATLAS_ROWS chunk rows per image (4 requests
                        instead of 120; tile (cx, cz) at column cx, row cz % ATLAS_ROWS of atlas cz // ATLAS_ROWS)
  manifest.json         grid, margin, sizes, formats, byte counts
Each chunk image covers geo.chunkBounds(cx,cz) expanded by MARGIN m on every side.
Row 0 = north edge (rect.z0), column 0 = west edge (rect.x0).
Report: reports/imagery/alignment.png (low mosaic 50/50 with data-raw/terrain_preview.png).
"""
import argparse, json, os, time
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'swissimage')
OUT = os.path.join(ROOT, 'public', 'data', 'imagery')
REP = os.path.join(ROOT, 'reports', 'imagery')

ORIGIN_E, ORIGIN_N = 2538250, 1151750          # CONFIG.origin
X_MIN, Z_MIN, CHUNK, COLS, ROWS = -1250, -1500, 250, 10, 12
MARGIN = 4.0                                   # metres beyond chunk lines on every side
LOW_PX, HIGH_PX = 256, 1024
ATLAS_ROWS = 3                                 # chunk rows per low-res atlas (10 x 3 tiles = 2560 x 768 px)


def build_mosaic(level):
    tm = json.load(open(os.path.join(RAW, str(level), 'matrix.json')))
    t = tm['tile']
    nc, nr = tm['c1'] - tm['c0'] + 1, tm['r1'] - tm['r0'] + 1
    mos = np.zeros((nr * t, nc * t, 3), np.uint8)
    for r in range(tm['r0'], tm['r1'] + 1):
        for c in range(tm['c0'], tm['c1'] + 1):
            im = Image.open(os.path.join(RAW, str(level), str(c), f'{r}.jpeg')).convert('RGB')
            y, x = (r - tm['r0']) * t, (c - tm['c0']) * t
            mos[y:y + t, x:x + t] = np.asarray(im)
    span = tm['res'] * t
    # LV95 of the mosaic's top-left pixel corner, and metres per pixel
    geo = dict(e0=tm['e0'] + tm['c0'] * span, n0=tm['n0'] - tm['r0'] * span, res=tm['res'])
    return Image.fromarray(mos), geo


def crop(mos, geo, x0, z0, x1, z1, w, h):
    """Resample the local rect [x0,x1]x[z0,z1] (north-up) into a w x h image (pixel-edge aligned)."""
    e0, e1 = x0 + ORIGIN_E, x1 + ORIGIN_E
    n_top, n_bot = ORIGIN_N - z0, ORIGIN_N - z1
    box = ((e0 - geo['e0']) / geo['res'], (geo['n0'] - n_top) / geo['res'],
           (e1 - geo['e0']) / geo['res'], (geo['n0'] - n_bot) / geo['res'])
    assert box[0] >= 0 and box[1] >= 0 and box[2] <= mos.width and box[3] <= mos.height, box
    return mos.resize((w, h), Image.LANCZOS, box=box, reducing_gap=3.0)


def grade(im):
    """ARCHITECTURE §9: slightly lower contrast and saturation, warm-neutral."""
    a = np.asarray(im).astype(np.float32) / 255.0
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    a = lum[..., None] + (a - lum[..., None]) * 0.82          # saturation -18 %
    a = 0.5 + (a - 0.5) * 0.88 + 0.015                        # contrast -12 %, a touch lifted
    a *= np.array([1.025, 1.0, 0.965], np.float32)            # warm-neutral
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def save(im, path, fmt, q):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    if fmt == 'webp':
        im.save(path, 'WEBP', quality=q, method=6)
    else:
        im.save(path, 'JPEG', quality=q, optimize=True, progressive=False, subsampling='4:2:0')
    return os.path.getsize(path)


def write_atlases(low_tiles, ext, q):
    """Pack the low-res tiles (dict (cx, cz) -> PIL image, LOW_PX square) into ROWS / ATLAS_ROWS atlases.
    Tiles sit on a 256 px grid, a multiple of the 16 px VP8 macroblock, so each tile encodes like on its own."""
    files, total = [], 0
    for k in range((ROWS + ATLAS_ROWS - 1) // ATLAS_ROWS):
        nrows = min(ATLAS_ROWS, ROWS - k * ATLAS_ROWS)
        at = Image.new('RGB', (COLS * LOW_PX, nrows * LOW_PX))
        for r in range(nrows):
            for cx in range(COLS):
                at.paste(low_tiles[(cx, k * ATLAS_ROWS + r)], (cx * LOW_PX, r * LOW_PX))
        rel = f'low-atlas/{k}.{ext}'
        total += save(at, os.path.join(OUT, rel), ext, q)
        files.append(f'imagery/{rel}')
    return {'px': LOW_PX, 'cols': COLS, 'rowsPerAtlas': ATLAS_ROWS, 'files': files, 'bytes': total}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--level', type=int, default=27)
    ap.add_argument('--format', default='webp', choices=['webp', 'jpg'])
    ap.add_argument('--hi-q', type=int, default=80)
    ap.add_argument('--lo-q', type=int, default=80)
    ap.add_argument('--skip-high', action='store_true')
    ap.add_argument('--atlas-only', action='store_true', help='only (re)write low-atlas/ and manifest.lowAtlas')
    a = ap.parse_args()
    ext = a.format
    t0 = time.time()
    mos, geo = build_mosaic(a.level)
    print(f'mosaic {mos.size} {time.time()-t0:.1f}s', flush=True)

    if a.atlas_only:
        low_tiles = {}
        for cz in range(ROWS):
            for cx in range(COLS):
                x0, z0 = X_MIN + cx * CHUNK - MARGIN, Z_MIN + cz * CHUNK - MARGIN
                low_tiles[(cx, cz)] = grade(crop(mos, geo, x0, z0, x0 + CHUNK + 2 * MARGIN, z0 + CHUNK + 2 * MARGIN, LOW_PX, LOW_PX))
        mpath = os.path.join(OUT, 'manifest.json')
        manifest = json.load(open(mpath))
        manifest['lowAtlas'] = write_atlases(low_tiles, ext, a.lo_q)
        json.dump(manifest, open(mpath, 'w'), indent=1)
        print('atlas', manifest['lowAtlas'], f'{time.time()-t0:.0f}s')
        return

    sizes = {'low': 0, 'high': 0}
    low_tiles = {}
    for cz in range(ROWS):
        for cx in range(COLS):
            x0, z0 = X_MIN + cx * CHUNK - MARGIN, Z_MIN + cz * CHUNK - MARGIN
            x1, z1 = x0 + CHUNK + 2 * MARGIN, z0 + CHUNK + 2 * MARGIN
            sets = [('low', LOW_PX, a.lo_q)] + ([] if a.skip_high else [('high', HIGH_PX, a.hi_q)])
            for name, px, q in sets:
                im = grade(crop(mos, geo, x0, z0, x1, z1, px, px))
                if name == 'low':
                    low_tiles[(cx, cz)] = im
                sizes[name] += save(im, os.path.join(OUT, name, f'{cx}_{cz}.{ext}'), ext, q)
        print(f'  row {cz} {sizes} {time.time()-t0:.0f}s', flush=True)

    # Overview: exact core area, 1600 x 1920 (1.5625 m/px), north up.
    ov = grade(crop(mos, geo, -1250, -1500, 1250, 1500, 1600, 1920))
    ov_bytes = save(ov, os.path.join(OUT, f'overview.{ext}'), ext, 80)
    json.dump({'url': f'imagery/overview.{ext}', 'width': 1600, 'height': 1920,
               'rect': {'x0': -1250, 'z0': -1500, 'x1': 1250, 'z1': 1500},
               'note': 'row 0 = north (z0), column 0 = west (x0)'},
              open(os.path.join(OUT, 'overview.json'), 'w'), indent=1)

    manifest = {'version': 1, 'format': ext, 'cols': COLS, 'rows': ROWS, 'chunk': CHUNK,
                'xMin': X_MIN, 'zMin': Z_MIN, 'margin': MARGIN,
                'low': {'px': LOW_PX, 'path': f'imagery/low/{{cx}}_{{cz}}.{ext}', 'bytes': sizes['low']},
                'high': {'px': HIGH_PX, 'path': f'imagery/high/{{cx}}_{{cz}}.{ext}', 'bytes': sizes['high']},
                'lowAtlas': write_atlases(low_tiles, ext, a.lo_q),
                'overview': {'path': f'imagery/overview.{ext}', 'bytes': ov_bytes},
                'source': 'SWISSIMAGE (WMTS 2056_28 level %d, %.2f m/px), (c) swisstopo' % (a.level, geo['res'])}
    json.dump(manifest, open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1)

    # Alignment proof: low-res mosaic at 2 m/px over the hillshade (both cover x,z in [-1250,1250]x[-1500,1500]).
    os.makedirs(REP, exist_ok=True)
    low = Image.new('RGB', (COLS * 250, ROWS * 250))
    for cz in range(ROWS):
        for cx in range(COLS):
            im = Image.open(os.path.join(OUT, 'low', f'{cx}_{cz}.{ext}')).convert('RGB')
            s = LOW_PX / (CHUNK + 2 * MARGIN)
            m = MARGIN * s
            im = im.resize((250, 250), Image.LANCZOS, box=(m, m, LOW_PX - m, LOW_PX - m))
            low.paste(im, (cx * 250, cz * 250))
    low = low.resize((1250, 1500), Image.LANCZOS)
    hs = Image.open(os.path.join(ROOT, 'data-raw', 'terrain_preview.png')).convert('RGB')
    Image.blend(low, hs, 0.5).save(os.path.join(REP, 'alignment.png'))
    low.save(os.path.join(REP, 'low_mosaic.png'))
    print('sizes', sizes, 'overview', ov_bytes, f'{time.time()-t0:.0f}s')


if __name__ == '__main__':
    main()
