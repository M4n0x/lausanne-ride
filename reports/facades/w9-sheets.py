# before | after sheets for the w9 QA findings: reports/facades/w9/sheets/<id>.png and grouped pages
import json, os, sys
from PIL import Image, ImageDraw
W = os.environ.get('QA_W', 'w9')
R = f'reports/facades/{W}'
os.makedirs(f'{R}/sheets', exist_ok=True)
qa = {f['id']: f for v in json.load(open(f'reports/visual-qa/{W}/by-owner.json')).values() for f in v}
ids = sorted(f[:-4] for f in os.listdir(f'{R}/after') if f.endswith('.png') and not f.startswith('_'))
tiles = []
for i in ids:
    b = qa.get(i, {}).get('image') or ''          # the QA shot itself (same view as the after cam)
    if not os.path.exists(b):
        b = f'{R}/before/{i}.png'
    im = Image.new('RGB', (1280, 380), 'black')
    if os.path.exists(b):
        im.paste(Image.open(b).convert('RGB').resize((640, 360)), (0, 20))
    im.paste(Image.open(f'{R}/after/{i}.png').convert('RGB').resize((640, 360)), (640, 20))
    ImageDraw.Draw(im).text((4, 4), f'{i}  before | after', fill='white')
    im.save(f'{R}/sheets/{i}.png')
    tiles.append(im)
for k in range(0, len(tiles), 3):
    pg = Image.new('RGB', (1280, 1140), 'black')
    for j, t in enumerate(tiles[k:k + 3]):
        pg.paste(t, (0, j * 380))
    pg.save(f'{R}/sheets/page-{k // 3:02d}.png')
print(len(ids), ids)
