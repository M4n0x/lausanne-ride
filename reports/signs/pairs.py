#!/usr/bin/env python3
"""Photo pairs: game frame (reports/signs/final) next to the reference photo (reports/signs/ref, git-ignored).
  .venv/bin/python reports/signs/pairs.py  ->  reports/signs/pairs/<name>.png + reports/signs/pairs/sheet-<n>.png"""
import os
from PIL import Image, ImageDraw

D = os.path.dirname(os.path.abspath(__file__))
PAIRS = [('s-Migros-7-16', 'migros-1'), ('s-Coop-5-16', 'coop-4'), ('s-CoopPronto-14', 'coop-pronto-1'),
         ('s-Denner-14', 'denner-1'), ('s-Manor-14', 'manor-1'), ('s-Amavita-9', 'pharmacy-1'),
         ('s-BanqueCantonale-12', 'bcv-1'), ('s-UBS-12', 'ubs-1'), ('s-Poste-10', 'post-1'), ('s-kkiosk-8', 'kkiosk-1'),
         ('s-PathéFlon-14', 'pathe-1'), ('s-LausannePalace-14', 'lausanne-palace-2'), ('s-RoyalSavoy-45', 'royal-savoy-1'),
         ('s-Angleterre-18', 'angleterre-1'), ('s-ChâteaudOuchy-30', 'chateau-ouchy-1'), ('s-BeauRivage-40', 'beau-rivage-3'),
         ('bourg', 'rue-de-bourg-1'), ('stfrancois', 'rue-st-francois-1'), ('centrale', 'rue-centrale-1'),
         ('navigation', 'place-navigation-1')]
os.makedirs(f'{D}/pairs', exist_ok=True)
rows = []
for game, ref in PAIRS:
    g, r = f'{D}/final/{game}.png', f'{D}/ref/{ref}.jpg'
    if not (os.path.exists(g) and os.path.exists(r)):
        print('missing', game, ref)
        continue
    a = Image.open(g).convert('RGB').resize((640, 360))
    b = Image.open(r).convert('RGB')
    b = b.resize((int(b.width * 360 / b.height), 360))
    b = b.crop(((b.width - 640) // 2, 0, (b.width - 640) // 2 + 640, 360)) if b.width > 640 else b
    im = Image.new('RGB', (1280, 360), (20, 20, 20))
    im.paste(a, (0, 0))
    im.paste(b, (640 + (640 - b.width) // 2, 0))
    ImageDraw.Draw(im).text((8, 6), f'game: {game}   |   photo: {ref}', fill=(255, 255, 0))
    im.save(f'{D}/pairs/{game}.png')
    rows.append(im)
for k in range(0, len(rows), 5):
    S = Image.new('RGB', (1280, 360 * len(rows[k:k + 5])))
    for i, im in enumerate(rows[k:k + 5]):
        S.paste(im, (0, i * 360))
    S.save(f'{D}/pairs/sheet-{k // 5 + 1}.png')
print(len(rows), 'pairs')
