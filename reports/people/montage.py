# Contact sheet of per-head close-ups: python montage.py <dir> <out.png> [label...]
import sys, glob, os
from PIL import Image, ImageDraw
d, out = sys.argv[1], sys.argv[2]
names = ['short', 'long', 'quiff', 'bob', 'bald+beard?', 'pony', 'crop', 'bun', 'afro', 'curly', 'wavy', 'short (elderly)']
tiles = []
for pre in ('hd', 'hb'):
    for i in range(12):
        f = os.path.join(d, f'{pre}-{i:02d}.png')
        if not os.path.exists(f): continue
        im = Image.open(f)
        w, h = im.size
        im = im.crop((w // 2 - 230, h // 2 - 230, w // 2 + 230, h // 2 + 230)).resize((300, 300))
        ImageDraw.Draw(im).text((6, 4), f'{names[i]} {"front" if pre == "hd" else "back"}', fill=(255, 255, 255))
        tiles.append(im)
cols = 6
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (cols * 300, rows * 300))
for k, t in enumerate(tiles): sheet.paste(t, ((k % cols) * 300, (k // cols) * 300))
sheet.save(out)
