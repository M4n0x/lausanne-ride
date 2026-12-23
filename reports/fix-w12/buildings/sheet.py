# sheet.py out.jpg img1 img2 ... : 2-column contact sheet (800x450 tiles)
import sys
from PIL import Image
out, fs = sys.argv[1], sys.argv[2:]
ims = [Image.open(f).convert('RGB').resize((800, 450)) for f in fs]
S = Image.new('RGB', (1600, 450 * ((len(ims) + 1) // 2)))
for i, im in enumerate(ims):
    S.paste(im, ((i % 2) * 800, (i // 2) * 450))
S.save(out, quality=80)
