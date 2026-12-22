#!/usr/bin/env python3
"""Reality check: real photo (left) next to the game frame (right), one row per view.

  1. node tools/shot.mjs --url "http://127.0.0.1:<PORT>/?skipIntro&nohud" \
       --views reports/realism/ref-views-fov.json --outdir reports/<you>/ref --size 1600x1067
  2. .venv/bin/python tools/ref-pairs.py reports/<you>/ref reports/<you>/pairs.png [name ...]

Photos live in reports/realism/ref/<name>.jpg (git-ignored, Wikimedia Commons; see
reports/realism/research.md for authors and licences). Views: reports/realism/ref-views.json
(ref-views-fov.json = the same with a 50° vertical field of view, closer to the photos).
"""
import os
import sys

from PIL import Image, ImageDraw

game_dir, out = sys.argv[1], sys.argv[2]
names = sys.argv[3:] or sorted(os.path.splitext(f)[0] for f in os.listdir(game_dir) if f.endswith('.png'))
W, H = 760, 507


def fit(im):
    r = max(W / im.width, H / im.height)
    im = im.resize((int(im.width * r + 0.5), int(im.height * r + 0.5)), Image.LANCZOS)
    x0, y0 = (im.width - W) // 2, (im.height - H) // 2
    return im.crop((x0, y0, x0 + W, y0 + H))


rows = []
for n in names:
    ref, game = f'reports/realism/ref/{n}.jpg', os.path.join(game_dir, f'{n}.png')
    if os.path.exists(ref) and os.path.exists(game):
        rows.append((n, fit(Image.open(ref).convert('RGB')), fit(Image.open(game).convert('RGB'))))
if not rows:
    sys.exit('no pairs found')
sheet = Image.new('RGB', (2 * W + 10, len(rows) * (H + 24)), (15, 15, 15))
d = ImageDraw.Draw(sheet)
for i, (n, a, b) in enumerate(rows):
    y = i * (H + 24)
    d.text((6, y + 5), f'{n}: real photo (left) | game (right)', fill=(255, 255, 255))
    sheet.paste(a, (0, y + 24))
    sheet.paste(b, (W + 10, y + 24))
sheet.save(out)
print(out, len(rows), 'pairs')
