#!/usr/bin/env python3
"""CC0 ambientCG sets -> public/data/materials/props-*/ (512 px, graded). Downloads cache: data-raw/props/tex/."""
import io, json, pathlib, urllib.request, zipfile
import numpy as np
from PIL import Image

ROOT = pathlib.Path(__file__).resolve().parents[2]
CACHE = ROOT / 'data-raw/props/tex'
# set: (asset, saturation, linear mean albedo target (rgb))
SETS = {
    'props-wood': ('Planks023A', 0.8, (0.23, 0.13, 0.066)),
    'props-limestone': ('Concrete034', 0.5, (0.40, 0.37, 0.31)),
    'props-molasse': ('Bricks112B', 0.3, (0.27, 0.27, 0.21)),
}


def to_linear(a):
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)


def to_srgb(a):
    return np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055)


for name, (asset, sat, target) in SETS.items():
    zp = CACHE / f'{asset}.zip'
    if not zp.exists():
        CACHE.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(f'https://ambientcg.com/get?file={asset}_1K-JPG.zip', headers={'User-Agent': 'ca-monte-build/0.1'})
        zp.write_bytes(urllib.request.urlopen(req).read())
    with zipfile.ZipFile(zp) as z:
        read = lambda kind: Image.open(io.BytesIO(z.read(f'{asset}_1K-JPG_{kind}.jpg'))).convert('RGB').resize((512, 512), Image.LANCZOS)
        col, nor = read('Color'), read('NormalGL')
    a = to_linear(np.asarray(col, np.float32) / 255)
    lum = a @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    a = lum[..., None] + (a - lum[..., None]) * sat
    a *= np.array(target, np.float32) / a.reshape(-1, 3).mean(0)
    out = ROOT / 'public/data/materials' / name
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray((to_srgb(a.clip(0, 1)) * 255 + 0.5).astype(np.uint8)).save(out / 'albedo.webp', quality=82)
    nor.save(out / 'normal.webp', quality=85)
    (out / 'source.json').write_text(json.dumps(dict(name=asset, source='ambientCG', url=f'https://ambientcg.com/view?id={asset}', license='CC0-1.0', author='Lennart Demes'), indent=1))
    print(name, sum(f.stat().st_size for f in out.iterdir()))
