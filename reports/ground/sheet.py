import sys
from PIL import Image
# usage: sheet.py out.png a.png b.png ...  (2 columns, half size)
out, files = sys.argv[1], sys.argv[2:]
ims = [Image.open(f).convert('RGB').resize((640, 360)) for f in files]
rows = (len(ims) + 1) // 2
S = Image.new('RGB', (1280, 360 * rows))
for k, im in enumerate(ims): S.paste(im, ((k % 2) * 640, (k // 2) * 360))
S.save(out)
