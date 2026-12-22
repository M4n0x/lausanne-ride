"""Build the ground PBR sets public/data/materials/ground-<name>/ from CC0 downloads in data-raw/ground/.
Owner: terrain/ground agent.  usage: .venv/bin/python -I reports/ground/pipeline/build_materials.py
Every set: albedo.webp (sRGB), normal.webp (OpenGL), orm.webp (AO, rough, metal), source.json.
Maps are made seamless-safe (they already tile) and resized to SIZE; mean albedo is recorded so the
shader can use the texture as detail around the orthophoto colour."""
import json, os
from PIL import Image
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '..', '..', '..'))
RAW = os.path.join(REPO, 'data-raw', 'ground')
OUT = os.path.join(REPO, 'public', 'data', 'materials')
SIZE = int(os.environ.get('SIZE', 1024))
NSIZE = int(os.environ.get('NSIZE', 1024))
OSIZE = int(os.environ.get('OSIZE', 512))

PH = 'https://polyhaven.com/a/'
SETS = [
    # name, kind, id, real size (m), author
    ('grass', 'acg', 'Grass004', 2.0, 'ambientCG (Lennart Demes)'),
    ('soil', 'ph', 'dirt', 2.0, 'Poly Haven'),
    ('gravel', 'ph', 'stadium_limestone_gravel_floor', 2.0, 'Poly Haven'),
    ('forest', 'ph', 'forest_leaves_02', 3.0, 'Poly Haven'),
    ('rock', 'ph', 'rock_face_03', 2.7, 'Poly Haven'),
    ('concrete', 'ph', 'granular_concrete', 2.4, 'Poly Haven'),
    ('asphalt', 'ph', 'asphalt_02', 3.0, 'Poly Haven'),
]

def load(p, mode):
    return Image.open(p).convert(mode)

for name, kind, aid, size_m, author in SETS:
    if kind == 'ph':
        d = os.path.join(RAW, 'ph', aid)
        alb = load(os.path.join(d, 'Diffuse_1k.jpg'), 'RGB')
        nor = load(os.path.join(d, 'nor_gl_1k.jpg'), 'RGB')
        orm = load(os.path.join(d, 'arm_1k.jpg'), 'RGB')
        url = PH + aid
    else:
        d = os.path.join(RAW, 'acg', aid)
        pre = os.path.join(d, f'{aid}_1K-JPG_')
        alb = load(pre + 'Color.jpg', 'RGB')
        nor = load(pre + 'NormalGL.jpg', 'RGB')
        ao = load(pre + 'AmbientOcclusion.jpg', 'L') if os.path.exists(pre + 'AmbientOcclusion.jpg') else Image.new('L', alb.size, 255)
        ro = load(pre + 'Roughness.jpg', 'L')
        # this lawn scan's roughness is very glossy (mean ≈ 0.26): remap to a matte 0.72–0.95 range
        ro = ro.point(lambda v: int(255 * (0.72 + 0.23 * v / 255)))
        orm = Image.merge('RGB', (ao, ro, Image.new('L', alb.size, 0)))
        url = f'https://ambientcg.com/view?id={aid}'
    alb = alb.resize((SIZE, SIZE), Image.LANCZOS)
    nor = nor.resize((NSIZE, NSIZE), Image.LANCZOS)
    orm = orm.resize((OSIZE, OSIZE), Image.LANCZOS)
    o = os.path.join(OUT, f'ground-{name}')
    os.makedirs(o, exist_ok=True)
    alb.save(os.path.join(o, 'albedo.webp'), quality=76, method=6)
    nor.save(os.path.join(o, 'normal.webp'), quality=80, method=6)
    orm.save(os.path.join(o, 'orm.webp'), quality=80, method=6)
    a = np.asarray(alb, dtype=np.float32) / 255.0
    lin = np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4)
    mean = lin.reshape(-1, 3).mean(0)
    src = {
        'name': f'ground-{name}', 'source': f'{author}: {aid}', 'url': url, 'license': 'CC0-1.0',
        'author': author, 'sizeM': size_m, 'meanAlbedoLinear': [round(float(v), 4) for v in mean],
        'note': 'Ground detail layer (src/world/terrain/ground-shader.js); built by reports/ground/pipeline/build_materials.py',
    }
    json.dump(src, open(os.path.join(o, 'source.json'), 'w'), indent=1)
    sz = sum(os.path.getsize(os.path.join(o, f)) for f in os.listdir(o))
    print(f'ground-{name}: {sz/1024:.0f} KB mean {src["meanAlbedoLinear"]}')
