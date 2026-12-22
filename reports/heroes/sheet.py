# Contact sheet: python sheet.py out.png a.png b.png ... (2 columns, 800x450 tiles)
import sys
from PIL import Image
out, names = sys.argv[1], sys.argv[2:]
rows = (len(names) + 1) // 2
W = Image.new('RGB', (1600, 450 * rows))
for i, n in enumerate(names): W.paste(Image.open(n).convert('RGB').resize((800, 450)), ((i % 2) * 800, (i // 2) * 450))
W.save(out)
