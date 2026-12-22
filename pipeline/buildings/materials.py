"""Facade / roof PBR sets (ambientCG, CC0) -> public/data/materials/<set>/ in the src/core/pbr.js layout.

    .venv/bin/python -I pipeline/buildings/materials.py      (downloads are cached in data-raw/facades/)

albedo.webp (sRGB), normal.webp (OpenGL), orm.webp (R = AO, G = roughness, B = metalness), source.json.
"""
import io, json, os, urllib.request, zipfile
from PIL import Image

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
RAW = os.path.join(ROOT, 'data-raw', 'facades')
OUT = os.path.join(ROOT, 'public', 'data', 'materials')
SETS = {   # name: (ambientCG id, description, real size of one texture repeat in metres)
    'facade-plaster': ('Plaster001', 'Plaster001 (ambientCG)', 2.5),
    'facade-molasse': ('Plaster007', 'Plaster007 (ambientCG), used as weathered sandstone grain under procedural ashlar', 2.0),
    'roof-tiles': ('RoofingTiles014A', 'RoofingTiles014A (ambientCG), normal/roughness for roof close-ups', 2.0),
}
PX = 1024


def fetch(aid):
    d = os.path.join(RAW, aid)
    if not os.path.isdir(d):
        req = urllib.request.Request(f'https://ambientcg.com/get?file={aid}_1K-JPG.zip', headers={'User-Agent': 'ca-monte-build/0.1'})
        z = zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(req, timeout=120).read()))
        os.makedirs(d)
        z.extractall(d)
    return d


def main():
    for name, (aid, desc, size) in SETS.items():
        d = fetch(aid)
        f = lambda k: os.path.join(d, f'{aid}_1K-JPG_{k}.jpg')
        out = os.path.join(OUT, name)
        os.makedirs(out, exist_ok=True)
        alb = Image.open(f('Color')).convert('RGB').resize((PX, PX), Image.LANCZOS)
        alb.save(os.path.join(out, 'albedo.webp'), quality=82, method=6)
        import numpy as np
        mean = ((np.asarray(alb, dtype=np.float64) / 255.0) ** 2.2).reshape(-1, 3).mean(axis=0)
        Image.open(f('NormalGL')).convert('RGB').resize((PX, PX), Image.LANCZOS).save(os.path.join(out, 'normal.webp'), quality=86, method=6)
        rough = Image.open(f('Roughness')).convert('L').resize((PX, PX), Image.LANCZOS)
        ao = Image.open(f('AmbientOcclusion')).convert('L').resize((PX, PX), Image.LANCZOS) if os.path.exists(f('AmbientOcclusion')) \
            else Image.new('L', (PX, PX), 255)
        Image.merge('RGB', (ao, rough, Image.new('L', (PX, PX), 0))).save(os.path.join(out, 'orm.webp'), quality=86, method=6)
        json.dump({'name': desc, 'source': 'ambientCG', 'url': f'https://ambientcg.com/view?id={aid}', 'license': 'CC0-1.0',
                   'author': 'Lennart Demes (ambientCG)', 'sizeM': size,
                   'meanAlbedoLinear': [round(float(x), 4) for x in mean]}, open(os.path.join(out, 'source.json'), 'w'), indent=1)
        print(name, sum(os.path.getsize(os.path.join(out, x)) for x in os.listdir(out)))


if __name__ == '__main__':
    main()
