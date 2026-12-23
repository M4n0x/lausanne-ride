import sys
from PIL import Image
d, out, names = sys.argv[1], sys.argv[2], sys.argv[3:]
ims = [Image.open(f'{d}/{n}.png').resize((800, 450)) for n in names]
s = Image.new('RGB', (1600, 450 * ((len(ims) + 1) // 2)))
for i, im in enumerate(ims): s.paste(im, ((i % 2) * 800, (i // 2) * 450))
s.save(out)
