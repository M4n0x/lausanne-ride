"""Contact sheet for screenshot checks: sheet.py <dir> <name,name,...> <out.png>"""
import sys
from PIL import Image
d, names, out = sys.argv[1], sys.argv[2].split(','), sys.argv[3]
m = Image.new('RGB', (1280, 360 * ((len(names) + 1) // 2)))
for k, n in enumerate(names):
    m.paste(Image.open(f'{d}/{n}.png').convert('RGB').resize((640, 360)), ((k % 2) * 640, (k // 2) * 360))
m.save(out)
