# Dev helper: orthophoto crop + footprints + LOD2 roof height contours of a bbox -> PNG.
# .venv/bin/python -I pipeline/hero-ouchy/plan.py x0 z0 x1 z1 out.png [px_per_m]
import sys, json, gzip, struct, math
from PIL import Image, ImageDraw
import numpy as np
x0, z0, x1, z1 = map(float, sys.argv[1:5]); out = sys.argv[5]; S = float(sys.argv[6]) if len(sys.argv) > 6 else 4
root = __file__.rsplit('/pipeline/', 1)[0]
W, H = int((x1 - x0) * S), int((z1 - z0) * S)
img = Image.new('RGB', (W, H))
for cx in range(10):
  for cz in range(12):
    bx0, bz0 = -1250 + 250 * cx - 4, -1500 + 250 * cz - 4
    if bx0 > x1 or bx0 + 258 < x0 or bz0 > z1 or bz0 + 258 < z0: continue
    t = Image.open(f'{root}/public/data/imagery/high/{cx}_{cz}.webp').convert('RGB')
    k = t.width / 258
    t = t.resize((int(258 * S), int(258 * S)))
    img.paste(t, (int((bx0 - x0) * S), int((bz0 - z0) * S)))
d = ImageDraw.Draw(img)
P = lambda x, z: ((x - x0) * S, (z - z0) * S)
buf = gzip.open(f'{root}/public/data/buildings/footprints.bin.gz').read()
n = struct.unpack_from('<I', buf, 4)[0]; o = 8
for _ in range(n):
  bid, ymin, ymax, m = struct.unpack_from('<IffI', buf, o); o += 16
  pts = struct.unpack_from(f'<{2*m}f', buf, o); o += 8 * m
  xs, zs = pts[0::2], pts[1::2]
  cxm, czm = sum(xs) / m, sum(zs) / m
  if not (x0 < cxm < x1 and z0 < czm < z1): continue
  d.polygon([P(xs[i], zs[i]) for i in range(m)], outline=(255, 255, 0))
  d.text(P(cxm, czm), str(bid), fill=(255, 0, 255))
# LOD2 roof edges coloured by height
tris = json.load(open(sys.argv[7])) if len(sys.argv) > 7 else []
for t in tris:
  if t['info'] >> 6 != 0: continue
  v = t['v']
  ys = [p[1] for p in v]
  c = int(min(255, max(0, (sum(ys) / 3 - 375) * 6)))
  d.polygon([P(p[0], p[2]) for p in v], outline=(c, 255 - c, 255))
# grid every 10 m
for gx in range(int(math.ceil(x0 / 10)) * 10, int(x1), 10):
  d.text(P(gx, z0 + 1), str(gx), fill=(255, 255, 255))
for gz in range(int(math.ceil(z0 / 10)) * 10, int(z1), 10):
  d.text(P(x0 + 1, gz), str(gz), fill=(255, 255, 255))
img.save(out)
