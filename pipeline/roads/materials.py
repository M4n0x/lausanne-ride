"""Road surface PBR sets (Wave 5) -> public/data/materials/road-<name>/ (src/core/pbr.js layout).

Sources: Poly Haven (CC0), 1k JPG maps downloaded to data-raw/roads-real/<asset>/ :
  <asset>_diff_1k.jpg (albedo), <asset>_nor_gl_1k.jpg (OpenGL normal), <asset>_arm_1k.jpg (AO/rough/metal).
Run:  .venv/bin/python pipeline/roads/materials.py [set names, default all]
Download (once, polite, User-Agent ca-monte-build/0.1):
  https://api.polyhaven.com/files/<asset>  ->  Diffuse/nor_gl/arm  ['1k']['jpg']['url']
"""
import json
import os
import sys

from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'roads-real')
OUT = os.path.join(ROOT, 'public', 'data', 'materials')

# set name -> (Poly Haven asset, map size px, real tile size m, authors)
SETS = {
    'road-asphalt': ('asphalt_01', 1024),
    'road-setts': ('cobblestone_floor_08', 1024),
    'road-pavers': ('concrete_pavement', 1024),
    'road-granite': ('granite_tile', 1024),
    'road-gravel': ('gravel_floor', 512),
    'road-wood': ('old_planks_02', 512),
    # Wave 6: bridges (Grand-Pont: Meillerie limestone rubble ashlar; Pont Chauderon: Melan concrete arches)
    'road-ashlar': ('castle_wall_slates', 1024),
    'road-concrete': ('concrete_wall_008', 1024),
    # QA w11 flon-14: Grand-Pont / Chauderon piers in dressed ashlar (road-ashlar stays: hero-ouchy uses it as rubble)
    'road-dressed': ('sandstone_blocks_08', 1024),
}
# albedo saturation kept per set (1 = as shot): the sandstone is yellower than the grey-beige Grand-Pont stone
SATURATION = {'road-dressed': 0.45}


def main():
    total = 0
    only = set(sys.argv[1:])
    for name, (asset, px) in SETS.items():
        if only and name not in only:
            continue
        src = os.path.join(RAW, asset)
        info = json.load(open(os.path.join(src, 'info.json')))
        dst = os.path.join(OUT, name)
        os.makedirs(dst, exist_ok=True)
        alb = Image.open(os.path.join(src, f'{asset}_diff_1k.jpg')).convert('RGB').resize((px, px), Image.LANCZOS)
        nor = Image.open(os.path.join(src, f'{asset}_nor_gl_1k.jpg')).convert('RGB').resize((px, px), Image.LANCZOS)
        arm = Image.open(os.path.join(src, f'{asset}_arm_1k.jpg')).convert('RGB').resize((px, px), Image.LANCZOS)
        if name in SATURATION:
            from PIL import ImageEnhance
            alb = ImageEnhance.Color(alb).enhance(SATURATION[name])
        alb.save(os.path.join(dst, 'albedo.webp'), 'WEBP', quality=80, method=6)
        nor.save(os.path.join(dst, 'normal.webp'), 'WEBP', quality=82, method=6)
        arm.save(os.path.join(dst, 'orm.webp'), 'WEBP', quality=78, method=6)
        dims = info.get('dimensions') or [0, 0]
        source = {
            'name': info.get('name', asset),
            'source': 'Poly Haven',
            'url': f'https://polyhaven.com/a/{asset}',
            'license': 'CC0-1.0',
            'author': ', '.join(info.get('authors', {}).keys()),
            'tileMetres': round(dims[0] / 1000, 3),
            'maps': {'albedo': 'diff_1k', 'normal': 'nor_gl_1k', 'orm': 'arm_1k (AO, roughness, metalness)'},
            'size': px,
        }
        json.dump(source, open(os.path.join(dst, 'source.json'), 'w'), indent=1)
        b = sum(os.path.getsize(os.path.join(dst, f)) for f in os.listdir(dst))
        total += b
        print(f'{name:14s} {asset:22s} {px:5d}px {b / 1e6:5.2f} MB  tile {source["tileMetres"]} m')
    print(f'total {total / 1e6:.2f} MB')
    return 0


if __name__ == '__main__':
    sys.exit(main())
